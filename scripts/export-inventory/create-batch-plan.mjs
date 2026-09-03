import { access, readFile, writeFile } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { readSnapshot } from "./create-manifest.mjs";

export const ALLOWED_BUCKETS = new Set(["products", "banners"]);
export const MAX_BATCH_SIZE = 25;
export const DEFAULT_BATCH_SIZE = 5;

function asObject(value, name) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(`${name} debe ser un objeto JSON.`);
  }
  return value;
}

function asNonEmptyString(value, name) {
  if (typeof value !== "string" || !value.trim()) {
    throw new TypeError(`${name} debe ser texto no vacío.`);
  }
  return value.trim();
}

function normalizedChecksum(value, name) {
  const checksum = asNonEmptyString(value, name).toLowerCase();
  if (!/^[a-f0-9]{64}$/u.test(checksum)) {
    throw new TypeError(`${name} debe ser un SHA-256 hexadecimal de 64 caracteres.`);
  }
  return checksum;
}

function normalizeSourceName(value, name) {
  const sourceName = asNonEmptyString(value, name);
  if (
    sourceName.includes("\\") ||
    sourceName.split("/").some((segment) => !segment || segment === "." || segment === "..")
  ) {
    throw new TypeError(`${name} contiene una ruta de Storage inválida.`);
  }
  return sourceName;
}

function normalizeTargetKey(value, bucketId, name) {
  const targetKey = asNonEmptyString(value, name);
  const segments = targetKey.split("/");
  if (
    targetKey.includes("\\") ||
    targetKey.includes("?") ||
    targetKey.includes("#") ||
    segments.some((segment) => !segment || segment === "." || segment === "..") ||
    segments[0] !== bucketId
  ) {
    throw new TypeError(
      `${name} debe usar una clave relativa segura bajo ${bucketId}/, sin URL ni traversal.`,
    );
  }
  return targetKey;
}

function sourceIdentity(bucketId, name) {
  return `${bucketId}/${name}`;
}

function sourceSizeBytes(storageObject, identity) {
  const metadata = asObject(storageObject.metadata ?? {}, `metadata de ${identity}`);
  const value = metadata.size ?? metadata.contentLength;
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new TypeError(`El objeto ${identity} no tiene un tamaño entero válido.`);
  }
  return value;
}

function sourceMimeType(storageObject, identity) {
  const metadata = asObject(storageObject.metadata ?? {}, `metadata de ${identity}`);
  return typeof metadata.mimetype === "string" && metadata.mimetype.trim()
    ? metadata.mimetype.trim()
    : null;
}

function normalizeLimit(value) {
  const limit = value === undefined ? DEFAULT_BATCH_SIZE : Number(value);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_BATCH_SIZE) {
    throw new RangeError(`El lote debe ser un entero entre 1 y ${MAX_BATCH_SIZE}.`);
  }
  return limit;
}

function normalizeBucket(value) {
  if (value === undefined) return null;
  const bucket = asNonEmptyString(value, "bucket");
  if (!ALLOWED_BUCKETS.has(bucket)) {
    throw new RangeError(`bucket debe ser uno de: ${[...ALLOWED_BUCKETS].join(", ")}.`);
  }
  return bucket;
}

function normalizeStagingScope(value) {
  const scope = asNonEmptyString(value, "target.bucket_scope");
  if (!/staging/i.test(scope) || /production|prod/i.test(scope)) {
    throw new Error("El plan local solo puede apuntar a un scope de staging, nunca a producción.");
  }
  return scope;
}

function normalizeSourceMetadata(source = {}) {
  const value = asObject(source, "source");
  return {
    provider: asNonEmptyString(value.provider, "source.provider"),
    project_id: asNonEmptyString(value.project_id, "source.project_id"),
    captured_at_utc: asNonEmptyString(value.captured_at_utc, "source.captured_at_utc"),
  };
}

function mappingEntries(value) {
  const entries = Array.isArray(value) ? value : asObject(value, "mapping").objects;
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new TypeError("mapping debe contener un arreglo no vacío de objects.");
  }
  return entries;
}

/**
 * Builds a deterministic, plan-only batch from an inventory and an explicit
 * source-to-R2 mapping. It never downloads, uploads, mutates Turso, or calls
 * Cloudflare. The mapping is intentionally required so this helper cannot
 * invent legacy-to-new IDs or a production key policy.
 */
export function buildBatchPlan({ storageObjects, mapping, source, bucketScope, limit, bucket }) {
  if (!Array.isArray(storageObjects)) {
    throw new TypeError("storageObjects debe ser un arreglo.");
  }
  const targetScope = normalizeStagingScope(bucketScope);
  const sourceMetadata = normalizeSourceMetadata(source);
  const batchLimit = normalizeLimit(limit);
  const bucketFilter = normalizeBucket(bucket);
  const inventory = new Map();

  for (const [index, storageObject] of storageObjects.entries()) {
    const value = asObject(storageObject, `storageObjects[${index}]`);
    const bucketId = asNonEmptyString(value.bucket_id, `storageObjects[${index}].bucket_id`);
    if (!ALLOWED_BUCKETS.has(bucketId)) continue;
    const name = normalizeSourceName(value.name, `storageObjects[${index}].name`);
    const identity = sourceIdentity(bucketId, name);
    if (inventory.has(identity)) throw new Error(`Objeto de Storage duplicado: ${identity}.`);
    inventory.set(identity, value);
  }

  const seenSources = new Set();
  const seenTargets = new Set();
  const candidates = mappingEntries(mapping).map((entry, index) => {
    const value = asObject(entry, `mapping.objects[${index}]`);
    const bucketId = asNonEmptyString(value.bucket_id, `mapping.objects[${index}].bucket_id`);
    if (!ALLOWED_BUCKETS.has(bucketId)) {
      throw new RangeError(`mapping.objects[${index}].bucket_id no está permitido.`);
    }
    if (bucketFilter && bucketFilter !== bucketId) return null;

    const name = normalizeSourceName(value.name, `mapping.objects[${index}].name`);
    const identity = sourceIdentity(bucketId, name);
    if (seenSources.has(identity)) throw new Error(`Fuente repetida en el mapping: ${identity}.`);
    seenSources.add(identity);

    const targetKey = normalizeTargetKey(
      value.r2_key,
      bucketId,
      `mapping.objects[${index}].r2_key`,
    );
    if (seenTargets.has(targetKey))
      throw new Error(`Clave R2 repetida en el mapping: ${targetKey}.`);
    seenTargets.add(targetKey);

    const storageObject = inventory.get(identity);
    if (!storageObject) throw new Error(`El objeto ${identity} no existe en el inventario.`);
    const sizeBytes = sourceSizeBytes(storageObject, identity);
    if (value.size_bytes !== undefined && value.size_bytes !== sizeBytes) {
      throw new Error(`El tamaño declarado no coincide para ${identity}.`);
    }

    return {
      source: { bucket_id: bucketId, name },
      destination: { bucket_scope: targetScope, r2_key: targetKey },
      expected: {
        size_bytes: sizeBytes,
        mime_type: sourceMimeType(storageObject, identity),
        checksum_sha256: normalizedChecksum(
          value.checksum_sha256,
          `mapping.objects[${index}].checksum_sha256`,
        ),
        source_etag:
          typeof storageObject.metadata?.eTag === "string" ? storageObject.metadata.eTag : null,
      },
    };
  });

  const ordered = candidates
    .filter((candidate) => candidate !== null)
    .sort((left, right) => {
      const leftId = sourceIdentity(left.source.bucket_id, left.source.name);
      const rightId = sourceIdentity(right.source.bucket_id, right.source.name);
      return leftId.localeCompare(rightId);
    });
  const operations = ordered.slice(0, batchLimit);

  return {
    schema_version: 1,
    mode: "plan-only",
    writes_remote: false,
    requires_operational_approval: true,
    source: sourceMetadata,
    target: { bucket_scope: targetScope },
    batch: {
      requested_limit: batchLimit,
      mapping_candidates: ordered.length,
      operations: operations.length,
      remaining_candidates: Math.max(0, ordered.length - operations.length),
    },
    operations,
    notes: [
      "El plan no descarga ni sube binarios y no escribe Turso/R2.",
      "La clave R2 y el checksum deben haber sido revisados antes de ejecutar una copia externa.",
      "Conservar Supabase como rollback hasta comparar conteos, bytes y SHA-256.",
    ],
  };
}

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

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
    if (key === "help" || key === "force") {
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

function usage() {
  return [
    "Uso:",
    "  node scripts/export-inventory/create-batch-plan.mjs <snapshot> --mapping <mapping.json> --scope <staging-scope> [opciones]",
    "",
    "Opciones:",
    "  --mapping <ruta>       JSON con objects: bucket_id, name, r2_key y checksum_sha256.",
    "  --scope <scope>        Scope R2 de staging; se rechazan producción y prod.",
    `  --limit <1-${MAX_BATCH_SIZE}>       Máximo de operaciones; por defecto ${DEFAULT_BATCH_SIZE}.`,
    "  --bucket <products|banners> Filtra un bucket de origen.",
    "  --output <ruta>        Escribe el plan dentro del snapshot.",
    "  --force                Permite reemplazar la salida existente.",
  ].join("\n");
}

function assertOutputInsideSnapshot(snapshotDirectory, outputPath) {
  const root = resolve(snapshotDirectory);
  const target = resolve(outputPath);
  const relativePath = relative(root, target);
  if (
    !relativePath ||
    relativePath === ".." ||
    relativePath.startsWith(`..${sep}`) ||
    isAbsolute(relativePath)
  ) {
    throw new Error("Las salidas deben permanecer dentro del directorio del snapshot.");
  }
  return target;
}

async function writeJsonOutput(path, value, force) {
  if (!force) {
    try {
      await access(path);
      throw new Error(`${path} ya existe; usa --force para reemplazarlo.`);
    } catch (error) {
      if (!(error && typeof error === "object" && "code" in error && error.code === "ENOENT")) {
        throw error;
      }
    }
  }
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  if (flags.help) {
    console.log(usage());
    return;
  }
  const snapshotDirectory = resolve(positional[0] ?? "migration-staging/snapshot-2026-08-13");
  const mappingPath = flags.mapping ? resolve(flags.mapping) : null;
  if (!mappingPath) throw new Error("Debes proporcionar --mapping con una asignación explícita.");
  if (!flags.scope) throw new Error("Debes proporcionar --scope de staging explícito.");

  const [snapshot, manifest, mapping] = await Promise.all([
    readSnapshot(snapshotDirectory),
    readJson(resolve(snapshotDirectory, "manifest.json")),
    readJson(mappingPath),
  ]);
  const plan = buildBatchPlan({
    storageObjects: snapshot.storageObjects,
    mapping,
    source: {
      ...manifest.source,
      captured_at_utc: manifest.captured_at_utc,
    },
    bucketScope: flags.scope,
    limit: flags.limit,
    bucket: flags.bucket,
  });

  if (flags.output) {
    const outputPath = assertOutputInsideSnapshot(
      snapshotDirectory,
      isAbsolute(flags.output) ? flags.output : resolve(snapshotDirectory, flags.output),
    );
    await writeJsonOutput(outputPath, plan, Boolean(flags.force));
  }
  console.log(JSON.stringify(plan, null, 2));
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  await main();
}
