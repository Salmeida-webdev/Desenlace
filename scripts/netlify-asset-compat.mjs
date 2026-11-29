import { copyFile, readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";

const clientDir = path.resolve("dist/client");
const chunksDir = path.join(clientDir, "_next/static/chunks");
const entryManifest = JSON.parse(
  await readFile(path.join(clientDir, "vinext-client-entry-manifest.json"), "utf8"),
);
const entryPath = path.join(clientDir, entryManifest.appBrowserEntry);
const entryName = path.basename(entryPath);
const entrySource = await readFile(entryPath, "utf8");
const layoutName = entrySource.match(/layout-segment-context-[A-Za-z0-9_-]+\.js/)?.[0];
const chunkNames = await readdir(chunksDir);
const prefetchName = chunkNames.find((name) => /^app-route-prefetch-policy-[A-Za-z0-9_-]+\.js$/.test(name));

if (!layoutName || !prefetchName || !(await stat(entryPath)).isFile()) {
  throw new Error("Não foi possível identificar os chunks atuais para a compatibilidade do Worker.");
}

const aliases = [
  ["index-DqFSkfWE.js", entryName],
  ["layout-segment-context-veH9q2T0.js", layoutName],
  ["app-route-prefetch-policy-CB_Qt3ZP.js", prefetchName],
];

for (const [alias, current] of aliases) {
  if (alias === current) continue;
  await copyFile(path.join(chunksDir, current), path.join(chunksDir, alias));
  console.log(`Compatibilidade Worker: ${alias} → ${current}`);
}
