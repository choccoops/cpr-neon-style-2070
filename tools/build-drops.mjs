/**
 * `npm run build:drops`: check drops-src/*.json with Style Over All's rules and write the clothing, tables, icons and
 * content packs. `-- --check` only checks. Then `npm run build:packs` compiles packs/_source.
 */
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT, NCSOA_DIR, loadSoa } from "./sources.mjs";
import { PACK_ID } from "./content-lib.mjs";
import { buildOurDrop, ITEMS_PACK, TABLES_PACK } from "./drops-lib.mjs";

const json = async (file) => JSON.parse(await readFile(path.join(ROOT, file), "utf8"));
const setting = await json(`content/${PACK_ID}.json`);
const brands = (await loadSoa("scripts/config/brands.mjs")).default.BRANDS;
const iconSvg = (kind) => readFileSync(path.join(NCSOA_DIR, "icons/garments-detailed", `${kind}.svg`), "utf8");

const files = (await readdir(path.join(ROOT, "drops-src"))).filter((f) => f.endsWith(".json")).sort();
const built = [];
let failed = false;
for (const [i, file] of files.entries()) {
  const drop = await json(`drops-src/${file}`);
  const out = await buildOurDrop(drop, { iconSvg, knownBrands: { ...brands, ...setting.custom.brands }, factions: setting.custom.factions, sort: (i + 1) * 100 });
  for (const w of out.check.warnings) console.warn(`  ! ${file}: ${w}`);
  for (const e of out.check.errors) console.error(`  x ${file}: ${e}`);
  if (!out.check.ok) failed = true;
  else {
    console.log(`${drop.id} ${drop.release}: ${out.items.length} pieces, ${Object.keys(drop.brands).length} brand(s), ${drop.shops.length} shop(s), table ${out.table.formula}`);
    built.push({ drop, out });
  }
}
if (failed) process.exit(1);
if (process.argv.includes("--check")) process.exit(0);

const write = async (file, data) => {
  const to = path.join(ROOT, file);
  await mkdir(path.dirname(to), { recursive: true });
  await writeFile(to, typeof data === "string" ? data : `${JSON.stringify(data, null, 2)}\n`);
};
// Fresh each time, so a removed piece leaves nothing behind.
for (const dir of [`packs/_source/${ITEMS_PACK}`, `packs/_source/${TABLES_PACK}`, "ncsoa-icons"]) await rm(path.join(ROOT, dir), { recursive: true, force: true });
for (const { drop, out } of built) {
  await write(`packs/_source/${ITEMS_PACK}/_folder_${drop.id}.json`, out.folder);
  for (const [i, doc] of out.items.entries()) await write(`packs/_source/${ITEMS_PACK}/item_${drop.items[i].key}_${doc._id}.json`, doc);
  await write(`packs/_source/${TABLES_PACK}/table_${drop.id}.json`, out.table);
  for (const icon of out.icons) await write(`ncsoa-icons/${icon.file}`, icon.svg);
  await write(`content/${drop.id}.json`, out.contentPack);
}
const offers = [
  { id: PACK_ID, name: setting.name, release: setting.release, note: setting.note, file: `content/${PACK_ID}.json`, icon: "fa-city" },
  ...built.map(({ out }) => out.offer)
];
await write("scripts/packs.js", `// Written by npm run build:drops (tools/build-drops.mjs). Don't edit.\nexport const PACKS = ${JSON.stringify(offers, null, 2)};\n`);
