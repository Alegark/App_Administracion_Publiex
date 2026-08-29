import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { applyMigrations, planMigrations, type Migration } from "../src/migrate.ts";
import { createTursoExecutor } from "../src/turso-executor.ts";

const target = "publiex-admin-staging-v2";
const migrationsDir = fileURLToPath(new URL("../turso/migrations", import.meta.url));
const migrations: Migration[] = readdirSync(migrationsDir)
  .filter((name) => name.endsWith(".sql"))
  .sort()
  .map((name) => ({
    version: name.slice(0, 4),
    sql: readFileSync(path.join(migrationsDir, name), "utf8"),
  }));

const apply = process.argv.includes("--apply");
const requestedTarget =
  process.argv.find((arg) => arg.startsWith("--target="))?.slice("--target=".length) ?? target;
if (requestedTarget !== target) throw new Error(`Destino no permitido. Usa --target=${target}.`);

const url = process.env.TURSO_DATABASE_URL;
const token = process.env.TURSO_AUTH_TOKEN;
if (!url || !token) throw new Error("Faltan TURSO_DATABASE_URL y TURSO_AUTH_TOKEN.");
const hostname = new URL(url).hostname;
if (!hostname.startsWith(`${target}-`))
  throw new Error(`TURSO_DATABASE_URL no apunta a ${target}.`);

const executor = createTursoExecutor(url, token);
const plan = await planMigrations(executor, migrations);
console.log(
  JSON.stringify({
    target,
    mode: apply ? "apply" : "plan",
    applied: plan.applied,
    pending: plan.pending,
  }),
);
if (apply) await applyMigrations(executor, migrations);
