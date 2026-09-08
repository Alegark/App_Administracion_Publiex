import { createHash } from "node:crypto";
import { mkdtemp, readFile, readFile as readBytes, rm, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const BUCKET = "publiex-admin-staging-private";
const MAX_BATCH_SIZE = 25;
const WRANGLER = resolve("apps/api-worker/node_modules/.bin/wrangler.CMD");
const WRANGLER_CONFIG = resolve("apps/api-worker/wrangler.jsonc");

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
    if (key === "apply" || key === "help") {
      flags[key] = true;
      continue;
    }
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) throw new Error(`Falta valor para --${key}.`);
    flags[key] = value;
    index += 1;
  }
  return { positional, flags };
}

function asLimit(value) {
  const limit = value === undefined ? MAX_BATCH_SIZE : Number(value);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_BATCH_SIZE) {
    throw new RangeError(`El lote debe ser un entero entre 1 y ${MAX_BATCH_SIZE}.`);
  }
  return limit;
}

function runWrangler(args) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(WRANGLER, args, { cwd: process.cwd(), shell: true });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolvePromise();
      else reject(new Error(`Wrangler fallo (${code}): ${stderr.trim().slice(-500)}`));
    });
  });
}

function verifyBytes(bytes, expected) {
  const checksum = createHash("sha256").update(bytes).digest("hex");
  if (bytes.byteLength !== expected.size_bytes || checksum !== expected.checksum_sha256) {
    throw new Error(`El binario verificado no coincide: ${expected.r2_key}.`);
  }
}

async function uploadAndVerify(entry, mediaRoot, tempDirectory) {
  const localPath = resolve(mediaRoot, entry.relative_local_path);
  const bytes = await readBytes(localPath);
  verifyBytes(bytes, entry);
  const objectPath = `${BUCKET}/${entry.r2_key}`;
  await runWrangler([
    "--config",
    WRANGLER_CONFIG,
    "r2",
    "object",
    "put",
    objectPath,
    "--file",
    localPath,
    "--content-type",
    entry.mime_type,
    "--remote",
    "--force",
  ]);
  const downloadedPath = join(tempDirectory, `${entry.media_id}.bin`);
  await runWrangler([
    "--config",
    WRANGLER_CONFIG,
    "r2",
    "object",
    "get",
    objectPath,
    "--file",
    downloadedPath,
    "--remote",
  ]);
  const downloaded = await readBytes(downloadedPath);
  verifyBytes(downloaded, entry);
  return {
    r2_key: entry.r2_key,
    size_bytes: entry.size_bytes,
    checksum_sha256: entry.checksum_sha256,
    status: "verified",
  };
}

function usage() {
  return [
    "Uso:",
    "  node scripts/export-inventory/upload-r2-staging.mjs <catalog-import.json> [--apply --media-root <ruta> --batch <1-25> --report <ruta>]",
    "",
    "Sin --apply solo genera un plan local. --apply escribe exclusivamente bajo el prefijo migration-YYYYMMDD del bucket staging privado.",
  ].join("\n");
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  if (flags.help) {
    console.log(usage());
    return;
  }
  const catalogPath = resolve(
    positional[0] ?? "migration-staging/snapshot-2026-09-08-live/catalog-import.json",
  );
  const catalog = JSON.parse(await readFile(catalogPath, "utf8"));
  if (catalog.target?.bucket_scope !== "staging-private") {
    throw new Error("El uploader solo admite bucket_scope=staging-private.");
  }
  const entries = catalog.media_mapping;
  if (!Array.isArray(entries) || entries.length === 0) throw new Error("Falta media_mapping.");
  if (
    entries.some(
      (entry) =>
        !String(entry.r2_key).startsWith(`${entry.bucket_id}/${catalog.target.source_prefix}/`),
    )
  ) {
    throw new Error("Hay una clave R2 fuera del prefijo de migracion esperado.");
  }
  const limit = asLimit(flags.batch);
  const batches = Math.ceil(entries.length / limit);
  const reportPath = resolve(
    flags.report ?? join(resolve(catalogPath, ".."), "r2-upload-report.json"),
  );
  const baseReport = {
    schema_version: 1,
    bucket: BUCKET,
    source_prefix: catalog.target.source_prefix,
    mode: flags.apply ? "apply" : "plan-only",
    writes_remote: Boolean(flags.apply),
    batches,
    objects: [],
  };
  if (!flags.apply) {
    await writeFile(reportPath, `${JSON.stringify(baseReport, null, 2)}\n`, "utf8");
    console.log(JSON.stringify({ ...baseReport, operations: entries.length }, null, 2));
    return;
  }

  const mediaRoot = resolve(flags["media-root"] ?? "migration-staging/supabase-media-2026-09-08");
  const tempDirectory = await mkdtemp(join(tmpdir(), "publiex-r2-verify-"));
  const report = { ...baseReport, objects: [] };
  try {
    for (let index = 0; index < entries.length; index += 1) {
      const entry = entries[index];
      const verified = await uploadAndVerify(entry, mediaRoot, tempDirectory);
      report.objects.push(verified);
      if ((index + 1) % limit === 0 || index + 1 === entries.length) {
        console.log(`R2 staging verificado: ${index + 1}/${entries.length}`);
      }
      await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    }
  } finally {
    await rm(tempDirectory, { recursive: true, force: true });
  }
  console.log(
    JSON.stringify({ report: reportPath, objects: report.objects.length, batches }, null, 2),
  );
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  await main();
}
