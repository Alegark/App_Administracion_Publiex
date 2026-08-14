import { readFile, readdir } from "node:fs/promises";
import { extname, join, resolve } from "node:path";

const dist = resolve(process.cwd(), "apps/admin-ui/dist");
const forbidden = [
  "TURSO_AUTH_TOKEN",
  "TURSO_DATABASE_URL",
  "ACCESS_AUD",
  "ACCESS_TEAM_DOMAIN",
  "AWS_SECRET_ACCESS_KEY",
  "R2_ACCESS_KEY",
];

async function filesBelow(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const path = join(directory, entry.name);
      return entry.isDirectory() ? filesBelow(path) : [path];
    }),
  );
  return nested.flat();
}

const files = (await filesBelow(dist)).filter((path) =>
  [".html", ".js", ".css", ".json"].includes(extname(path)),
);

for (const path of files) {
  const content = await readFile(path, "utf8");
  for (const marker of forbidden) {
    if (content.includes(marker)) throw new Error(`Se encontró ${marker} en ${path}`);
  }
}

console.log(`Browser bundle verified: ${files.length} files without secret markers.`);
