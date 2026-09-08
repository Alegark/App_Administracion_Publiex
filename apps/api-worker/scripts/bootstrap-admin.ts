import { bootstrapOwnerAdmin } from "../src/internal-auth.ts";
import { createTursoExecutor } from "../src/turso-executor.ts";

const target = "publiex-admin-staging-v2";
const requestedTarget =
  process.argv.find((arg) => arg.startsWith("--target="))?.slice("--target=".length) ?? target;
if (requestedTarget !== target) throw new Error(`Destino no permitido. Usa --target=${target}.`);

const accessSub = process.argv
  .find((arg) => arg.startsWith("--access-sub="))
  ?.slice(13)
  ?.trim();
const displayName = process.argv
  .find((arg) => arg.startsWith("--display-name="))
  ?.slice(15)
  ?.trim();
const emailSnapshot = process.argv
  .find((arg) => arg.startsWith("--email="))
  ?.slice("--email=".length)
  .trim();
if (!accessSub || !displayName) {
  throw new Error(
    "Uso: pnpm --filter @publiex/api-worker bootstrap:staging -- --access-sub=<sub> --display-name=<nombre> [--email=<correo>]",
  );
}

const url = process.env.TURSO_DATABASE_URL;
const token = process.env.TURSO_AUTH_TOKEN;
if (!url || !token) throw new Error("Faltan TURSO_DATABASE_URL y TURSO_AUTH_TOKEN.");
const hostname = new URL(url).hostname;
if (!hostname.startsWith(`${target}-`)) {
  throw new Error(`TURSO_DATABASE_URL no apunta a ${target}.`);
}

const result = await bootstrapOwnerAdmin(createTursoExecutor(url, token), {
  accessSub,
  displayName,
  emailSnapshot: emailSnapshot || null,
});
console.log(JSON.stringify({ target, role: "owner_admin", ...result }));
