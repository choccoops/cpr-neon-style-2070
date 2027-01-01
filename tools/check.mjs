// Pre-release checks (`npm run check`): every script parses, every JSON file is valid, every NEONSTYLE.* key the code
// and templates use exists in lang/en.json (and none is left over), and every file module.json names is there.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { ROOT } from "./sources.mjs";
import { stoppableArrows } from "./stoppable.mjs";

let failed = 0;
const fail = (msg) => { failed++; console.error(`x ${msg}`); };
async function files(dir, ext) {
  const at = path.join(ROOT, dir);
  if (!existsSync(at)) return [];
  return (await readdir(at, { withFileTypes: true, recursive: true })).filter((e) => e.isFile() && e.name.endsWith(ext)).map((e) => path.join(e.parentPath ?? e.path, e.name));
}

const scripts = [...await files("scripts", ".js"), ...await files("tools", ".mjs")];
for (const file of scripts) {
  try { execFileSync(process.execPath, ["--check", file], { stdio: "pipe" }); } catch (err) { fail(`${path.relative(ROOT, file)}: ${err.stderr?.toString().trim()}`); }
  for (const { line, hook } of stoppableArrows(await readFile(file, "utf8"))) fail(`${path.relative(ROOT, file)}:${line}: a ${hook} handler without braces can stop the hook for everyone: add braces`);
}
const json = [path.join(ROOT, "module.json"), ...(await Promise.all(["lang", "content", "drops-src", "packs/_source"].map((d) => files(d, ".json")))).flat()];
for (const file of json) {
  try { JSON.parse(await readFile(file, "utf8")); } catch (err) { fail(`${path.relative(ROOT, file)}: ${err.message}`); }
}

const flat = (obj, p = "") => Object.entries(obj).flatMap(([k, v]) => (v && typeof v === "object" ? flat(v, `${p}${k}.`) : [`${p}${k}`]));
const defined = new Set(flat(JSON.parse(await readFile(path.join(ROOT, "lang/en.json"), "utf8"))));
const used = new Set();
for (const file of [...await files("scripts", ".js"), ...await files("templates", ".hbs")]) {
  for (const [key] of (await readFile(file, "utf8")).matchAll(/NEONSTYLE\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
    used.add(key);
    if (!defined.has(key)) fail(`lang/en.json is missing ${key}`);
  }
}
for (const key of defined) if (!used.has(key)) fail(`lang/en.json has ${key}, which nothing uses`);

const manifest = JSON.parse(await readFile(path.join(ROOT, "module.json"), "utf8"));
for (const file of [...manifest.esmodules, ...manifest.styles, ...manifest.languages.map((l) => l.path), manifest.readme, manifest.changelog, manifest.license, ...manifest.packs.map((p) => p.path.replace("packs/", "packs/_source/"))]) {
  if (!existsSync(path.join(ROOT, file))) fail(`module.json names ${file}, which isn't there`);
}

console.log(`${scripts.length} scripts, ${json.length} JSON files, ${used.size} localization keys checked`);
if (failed) { console.error(`${failed} problem(s)`); process.exit(1); }
