import { copyFile, readFile, readdir, stat, writeFile } from "node:fs/promises";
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
const pageName = chunkNames.find((name) => /^page-[A-Za-z0-9_-]+\.js$/.test(name));
const cssDir = path.join(clientDir, "_next/static/css");
const cssNames = await readdir(cssDir);
const cssName = cssNames.find((name) => /^index\.[A-Za-z0-9_-]+\.css$/.test(name));

if (!layoutName || !prefetchName || !pageName || !cssName || !(await stat(entryPath)).isFile()) {
  throw new Error("Não foi possível identificar os chunks atuais para a compatibilidade do Worker.");
}

const aliases = [
  ["index-DqFSkfWE.js", entryName],
  ["layout-segment-context-veH9q2T0.js", layoutName],
  ["app-route-prefetch-policy-CB_Qt3ZP.js", prefetchName],
  ["page-C3blZy6w.js", pageName],
  ["index.yASglaRC.css", cssName, cssDir],
];

for (const [alias, current, sourceDir = chunksDir] of aliases) {
  const destinationDir = sourceDir;
  if (alias === current) {
    const bytes = await readFile(path.join(sourceDir, current));
    await writeFile(path.join(destinationDir, alias), bytes);
  } else {
    await copyFile(path.join(sourceDir, current), path.join(destinationDir, alias));
  }
  console.log(`Compatibilidade Worker: ${alias} → ${current}`);
}
