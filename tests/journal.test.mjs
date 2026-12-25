import test from "node:test";
import assert from "node:assert/strict";
import { toHtml, toPages } from "../tools/markdown.mjs";
import { content, drops, json } from "./helpers.mjs";

const journal = await json("packs/_source/style-over-all-2070/style-over-all-in-2070.json");
const html = journal.pages.map((p) => p.text.content).join("\n");
const plain = html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&");

test("the converter covers what the supplement uses", () => {
  assert.equal(toHtml("A **b** & *c*"), "<p>A <strong>b</strong> &amp; <em>c</em></p>");
  assert.equal(toHtml("| A | B |\n|---|---|\n| 1 | 2 |"), "<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>");
  assert.equal(toHtml("THE LIST\n\n- a\n- b"), "<h3>THE LIST</h3><ul><li>a</li><li>b</li></ul>");
  assert.deepEqual(toPages("# T\n\nx\n\n## ONE\n// TAG\n\ny\n\n## TWO\n\nz", { skip: ["TWO"] }), [{ name: "ONE", html: "<p>x</p><p><em>TAG</em></p><p>y</p>" }]);
});

test("no Markdown is left in the journal, and every page has its own id", () => {
  assert.doesNotMatch(plain, /\*\*|^\s*\||\{\{|undefined/m);
  assert.equal(new Set(journal.pages.map((p) => p._id)).size, journal.pages.length);
});

test("the supplement names every district, venue, faction and piece, at its price", async () => {
  const { custom } = await content();
  for (const d of Object.values(custom.districts)) assert.ok(plain.includes(d.name), d.name);
  for (const g of Object.values(custom.gates)) assert.ok(plain.includes(g.name), g.name);
  for (const f of Object.values(custom.factions)) assert.ok(plain.includes(f.label), f.label);
  for (const drop of await drops()) for (const it of drop.items) {
    const label = drop.brands[it.brand]?.label;
    const name = label ? it.name.replace(`${label} `, "") : it.name;
    const price = it.price ? `${it.price.toLocaleString("en-US")}eb` : "Free";
    const at = html.indexOf(`<strong>${name.replace(/&/g, "&amp;")}</strong>`);
    assert.ok(at >= 0, name);
    assert.ok(html.slice(at, at + 140).includes(`${price})`), `${name} should be ${price}`);
  }
});
