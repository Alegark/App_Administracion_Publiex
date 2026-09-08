import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { buildCatalogImport } from "./catalog-migration.mjs";
import { readSnapshot } from "./create-manifest.mjs";

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (!argument.startsWith("--")) {
      positional.push(argument);
      continue;
    }
    const key = argument.slice(2);
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) throw new Error(`Falta valor para --${key}.`);
    flags[key] = value;
    index += 1;
  }
  return { positional, flags };
}

function readUInt24LE(buffer, offset) {
  return buffer[offset] | (buffer[offset + 1] << 8) | (buffer[offset + 2] << 16);
}

function dimensionsFromBuffer(buffer, mimeType) {
  if (mimeType === "image/png" && buffer.toString("ascii", 1, 4) === "PNG") {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }
  if (mimeType === "image/jpeg" && buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buffer.length) {
      if (buffer[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = buffer[offset + 1];
      offset += 2;
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      const length = buffer.readUInt16BE(offset);
      if (length < 2 || offset + length > buffer.length) break;
      const isFrameMarker =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isFrameMarker) {
        return {
          width: buffer.readUInt16BE(offset + 5),
          height: buffer.readUInt16BE(offset + 3),
        };
      }
      offset += length;
    }
  }
  if (mimeType === "image/webp" && buffer.toString("ascii", 0, 4) === "RIFF") {
    const chunk = buffer.toString("ascii", 12, 16);
    if (chunk === "VP8X") {
      return { width: 1 + readUInt24LE(buffer, 24), height: 1 + readUInt24LE(buffer, 27) };
    }
    if (chunk === "VP8 ") {
      return { width: buffer.readUInt16LE(26), height: buffer.readUInt16LE(28) };
    }
    if (chunk === "VP8L" && buffer[20] === 0x2f) {
      const width = 1 + (buffer[21] | (buffer[22] << 8) | ((buffer[23] & 0x3f) << 16));
      const height =
        1 +
        ((buffer[24] << 10) | ((buffer[23] & 0xc0) << 2) | (buffer[22] >> 6)) +
        ((buffer[25] & 0x0f) << 14);
      return { width, height };
    }
  }
  throw new Error(`No se pudieron leer dimensiones de ${mimeType}.`);
}

async function enrichMediaManifest(mediaManifestPath) {
  const mediaManifest = JSON.parse(await readFile(mediaManifestPath, "utf8"));
  if (!Array.isArray(mediaManifest.objects))
    throw new TypeError("media-manifest.objects debe ser un arreglo.");
  const objects = [];
  for (const entry of mediaManifest.objects) {
    const localPath = resolve(entry.local_path);
    const bytes = await readFile(localPath);
    const checksum = createHash("sha256").update(bytes).digest("hex");
    if (bytes.byteLength !== entry.size_bytes || checksum !== entry.checksum_sha256) {
      throw new Error(`El binario local no coincide con el manifest: ${entry.name}.`);
    }
    const dimensions = dimensionsFromBuffer(bytes, entry.mime_type ?? entry.expected_mime_type);
    objects.push({
      ...entry,
      size_bytes: bytes.byteLength,
      checksum_sha256: checksum,
      mime_type: entry.mime_type ?? entry.expected_mime_type,
      width: dimensions.width,
      height: dimensions.height,
      local_path: localPath,
    });
  }
  return { ...mediaManifest, objects };
}

function outputInsideSnapshot(snapshotDirectory, outputPath) {
  const root = resolve(snapshotDirectory);
  const target = resolve(outputPath);
  const relativePath = relative(root, target);
  if (
    !relativePath ||
    relativePath === ".." ||
    relativePath.startsWith(`..${sep}`) ||
    isAbsolute(relativePath)
  ) {
    throw new Error("La salida debe permanecer dentro del directorio del snapshot.");
  }
  return target;
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const snapshotDirectory = resolve(positional[0] ?? "migration-staging/snapshot-2026-09-08-live");
  const mediaManifestPath = resolve(
    flags["media-manifest"] ?? "migration-staging/supabase-media-2026-09-08/media-manifest.json",
  );
  const snapshot = await readSnapshot(snapshotDirectory);
  const sourceManifest = JSON.parse(
    await readFile(resolve(snapshotDirectory, "manifest.json"), "utf8"),
  );
  const mediaManifest = await enrichMediaManifest(mediaManifestPath);
  const imported = buildCatalogImport(
    { ...snapshot, captured_at_utc: sourceManifest.captured_at_utc },
    mediaManifest,
    {
      bucketScope: flags.scope ?? "staging-private",
      sourcePrefix: flags.prefix ?? "migration-20260908",
    },
  );
  const outputPath = outputInsideSnapshot(
    snapshotDirectory,
    flags.output
      ? isAbsolute(flags.output)
        ? flags.output
        : resolve(snapshotDirectory, flags.output)
      : resolve(snapshotDirectory, "catalog-import.json"),
  );
  const mappingPath = outputInsideSnapshot(
    snapshotDirectory,
    flags.mapping
      ? isAbsolute(flags.mapping)
        ? flags.mapping
        : resolve(snapshotDirectory, flags.mapping)
      : resolve(snapshotDirectory, "media-mapping.json"),
  );
  await writeFile(outputPath, `${JSON.stringify(imported, null, 2)}\n`, "utf8");
  await writeFile(
    mappingPath,
    `${JSON.stringify(
      {
        schema_version: 1,
        source: imported.source,
        target: imported.target,
        objects: imported.media_mapping,
      },
      null,
    )}\n`,
    "utf8",
  );
  console.log(
    JSON.stringify({ output: outputPath, mapping: mappingPath, counts: imported.counts }, null, 2),
  );
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  await main();
}

export { dimensionsFromBuffer, enrichMediaManifest };
