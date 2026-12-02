import { access, readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = process.cwd();
const requiredPaths = [
  "AGENTS.md",
  "README.md",
  "ROADMAP.md",
  "SPECS.md",
  "docs/STYLE.md",
  "Cargo.toml",
  "package.json",
  "apps/admin-ui/package.json",
  "apps/admin-ui/src/main.tsx",
  "apps/admin-ui/src-tauri/tauri.conf.json",
  "apps/api-worker/package.json",
  "apps/api-worker/src/index.ts",
  "apps/api-worker/wrangler.jsonc",
  "crates/publiex-core/Cargo.toml",
  "crates/publiex-db/Cargo.toml",
  "crates/publiex-server/Cargo.toml",
  "packages/api-contract/package.json",
  "packages/domain/package.json",
  "packages/ui/package.json",
  "docs/architecture/README.md",
  "docs/tasks/T-001-audit-current-publiex.md",
];

for (const path of requiredPaths) {
  await access(resolve(root, path));
}

const agents = await readFile(resolve(root, "AGENTS.md"), "utf8");
for (const source of ["SPECS.md", "docs/STYLE.md", "ROADMAP.md"]) {
  if (!agents.includes(source)) {
    throw new Error(`AGENTS.md must reference ${source}`);
  }
}

// The root template is staging-only. Keep it aligned with the guarded
// migration target without reading or validating any real .env secret.
const envExample = await readFile(resolve(root, ".env.example"), "utf8");
if (!envExample.includes("TURSO_DATABASE_URL=libsql://publiex-admin-staging-v2")) {
  throw new Error(".env.example must point to the isolated publiex-admin-staging-v2 database");
}

console.log(`Scaffold verified: ${requiredPaths.length} required paths present.`);
