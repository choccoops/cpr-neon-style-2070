/** `npm run gen:content`: write content/night-city-2070.json. `-- --check` only says whether it's up to date. */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { ROOT, loadOwn } from "./sources.mjs";
import { buildContent, PACK_ID } from "./content-lib.mjs";

const { version } = JSON.parse(await readFile(path.join(ROOT, "module.json"), "utf8"));
const file = path.join(ROOT, "content", `${PACK_ID}.json`);
const text = `${JSON.stringify(buildContent(await loadOwn(), { release: version }), null, 2)}\n`;
if (process.argv.includes("--check")) {
  const same = (await readFile(file, "utf8").catch(() => "")) === text;
  console.log(same ? "content is up to date" : "content is out of date: run npm run gen:content");
  process.exit(same ? 0 : 1);
}
await writeFile(file, text);
const { custom } = JSON.parse(text);
console.log(`wrote ${path.relative(ROOT, file)}: ${Object.entries(custom).map(([k, v]) => `${Object.keys(v).length} ${k}`).join(", ")}`);
