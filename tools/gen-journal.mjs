// Turn the rulebook supplement into the journal in packs/_source (`npm run gen:journal`; `-- --check` only compares).
// The supplement lives with the rulebooks, outside this module: set RULEBOOKS_DIR if they aren't at ../../rulebooks.
// Without it, the journal already in packs/_source is kept as it is.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { ROOT } from "./sources.mjs";
import { toPages } from "./markdown.mjs";

const source = path.join(process.env.RULEBOOKS_DIR ?? path.join(ROOT, "../../rulebooks"), "supplements/style-over-all-2070.md");
const file = path.join(ROOT, "packs/_source/style-over-all-2070/style-over-all-in-2070.json");
if (!existsSync(source)) {
  console.log("supplement not found; the journal in packs/_source is unchanged");
  process.exit(0);
}

const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const id = (s) => [...createHash("sha256").update(`cpr-neon-style-2070:${s}`).digest()].slice(0, 16).map((b) => CHARS[b % CHARS.length]).join("");
const jid = id("journal");
const pages = toPages(await readFile(source, "utf8"), { skip: ["CHANGES TO OTHER CHAPTERS"] }); // an editor's list, not for play
const journal = {
  _id: jid, _key: `!journal!${jid}`, name: "Style Over All in 2070", folder: null, sort: 0, ownership: { default: 0 }, flags: {},
  pages: pages.map(({ name, html }, i) => {
    const pid = id(`page:${name}`);
    return {
      _id: pid, _key: `!journal.pages!${jid}.${pid}`, name, type: "text", title: { show: true, level: 1 },
      text: { content: html, format: 1, markdown: null }, sort: (i + 1) * 100000, ownership: { default: -1 }, flags: {},
      src: null, image: {}, video: { controls: true, volume: 0.5 }, system: {}
    };
  })
};
const text = `${JSON.stringify(journal, null, 2)}\n`;
if (process.argv.includes("--check")) {
  if (!existsSync(file) || (await readFile(file, "utf8")) !== text) {
    console.error("the journal is out of date: run npm run gen:journal");
    process.exit(1);
  }
} else {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, text);
}
console.log(`journal: ${pages.length} pages`);
