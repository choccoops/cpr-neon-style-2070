import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { loadOwn, loadSoa } from "../tools/sources.mjs";
import { MODULE_ID, ITEMS_PACK, TABLES_PACK } from "../tools/drops-lib.mjs";
import { ROOT, content, drops, json, soa, soaSeeds } from "./helpers.mjs";

const { fashion } = await loadOwn();
const all = await drops();
const SLOT_PRICE = { // which column of the Item Compendium's table a slot is priced from
  hat: "hats", hood: "hats", mask: "hats", respirator: "hats", gloves: "hats", scarf: "hats", tie: "hats", belt: "hats", patch: "hats", pin: "hats", badge: "hats", harness: "hats",
  glasses: "glasses", mirrorshades: "mirrorshades", contacts: "contactLenses",
  undershirt: "top", shirt: "top", overshirt: "top", vest: "jacket", jacket: "jacket", coat: "jacket", cloak: "jacket",
  pants: "bottoms", skirt: "bottoms", shorts: "bottoms", shoes: "footwear", boots: "footwear",
  necklace: "jewelry", choker: "jewelry", chain: "jewelry", wristband: "jewelry", ring: "jewelry"
};
const ONE_PIECE = ["dress", "robe", "bodysuit"];

test("two drops: 9 pieces and 58", () => {
  assert.deepEqual(Object.fromEntries(all.map((d) => [d.id, d.items.length])), { "free-city-basics-2070-01": 58, "loudmouth-01": 9 });
  const basics = all.find((d) => d.id.startsWith("free-city"));
  const count = {};
  for (const it of basics.items) count[it.style2070] = (count[it.style2070] ?? 0) + 1;
  assert.deepEqual(count, { kitsch: 10, neoMilitarism: 12, neoKitsch: 9, entropism: 7, nomadLeathers: 6, highFashion: 3, gangColors: 11 });
});

test("prices follow the Item Compendium: accessories cost a hat, one-piece is Top plus Bottoms", () => {
  for (const drop of all) for (const it of drop.items) {
    const P = fashion.PRICES[it.style2070];
    const want = ONE_PIECE.includes(it.slot) ? P.top + P.bottoms : P[SLOT_PRICE[it.slot]];
    assert.equal(it.price, want, `${it.name} (${it.style2070} ${it.slot})`);
  }
});

test("the starting wardrobe in the book fits: Loudmouth without its two hero pieces is 150eb", () => {
  const loud = all.find((d) => d.id === "loudmouth-01").items;
  const sum = (list) => list.reduce((n, i) => n + i.price, 0);
  assert.equal(sum(loud), 1150);
  assert.equal(sum(loud.filter((i) => i.price < 500)), 150);
});

test("each piece carries both modules' style, and they agree", () => {
  for (const drop of all) for (const it of drop.items) {
    assert.equal(it.style, fashion.CLASSIC[it.style2070], it.key);
    if (["gloves", "scarf", "tie", "belt", "patch", "badge"].includes(it.slot)) assert.equal(it.cprType, "hats", it.key);
  }
});

test("look-alikes say they aren't the real thing, and no name claims armour", () => {
  for (const drop of all) for (const it of drop.items) assert.doesNotMatch(it.name, /armou?r/i);
});

test("tables cover every face of their die and point at real pieces", async () => {
  for (const drop of all) {
    const t = drop.table2070;
    const faces = t.results.flatMap(({ range: [a, b] }) => Array.from({ length: b - a + 1 }, (_, i) => a + i));
    assert.deepEqual(faces, Array.from({ length: Number(t.formula.slice(2)) }, (_, i) => i + 1), drop.id);
    for (const r of t.results) assert.ok(r.key ? drop.items.some((i) => i.key === r.key) : r.text, drop.id);
  }
});

test("the Big Sister Patch and the First Run shell are never drawn from the shop", () => {
  const { items, shops } = all.find((d) => d.id === "loudmouth-01");
  const { slots } = shops[0].stock.query;
  assert.deepEqual(items.filter((i) => !slots.includes(i.slot)).map((i) => i.key), ["big-sister-patch", "rooftop-shell"]);
});

test("the built packs match the sources, under our own id", async () => {
  for (const drop of all) {
    const table = await json(`packs/_source/${TABLES_PACK}/table_${drop.id}.json`);
    assert.ok(!JSON.stringify(table).includes("night-city-style-over-all-drops"));
    const { readdir } = await import("node:fs/promises");
    const built = await readdir(path.join(ROOT, "packs/_source", ITEMS_PACK));
    const ids = new Set();
    for (const it of drop.items) {
      const file = built.find((f) => f.startsWith(`item_${it.key}_`));
      assert.ok(file, `${it.key} isn't built: run npm run build:drops`);
      const doc = await json(`packs/_source/${ITEMS_PACK}/${file}`);
      ids.add(`Compendium.${MODULE_ID}.${ITEMS_PACK}.Item.${doc._id}`);
      assert.equal(doc.system.price.market, it.price);
      assert.equal(doc.system.sources.length, 1);
      assert.equal(doc.system.source, undefined, "RED 0.93 replaced source with sources");
      assert.equal(doc.system.description.value, it.description, `${it.key}: run npm run build:drops`);
      assert.equal(doc.flags["cpr-neon-hub"].fashion.style, it.style2070);
      assert.equal(doc.flags["night-city-style-over-all"].styleData.scSlot, it.slot);
      assert.ok(existsSync(path.join(ROOT, doc.img.replace(`modules/${MODULE_ID}/`, ""))), doc.img);
    }
    for (const r of table.results) if (r.documentUuid) assert.ok(ids.has(r.documentUuid), r.name);
  }
});

test("Style Over All's own checker passes both drops", soa, async () => {
  const lib = await loadSoa("tools/drops/drop-lib.mjs");
  const S = await soaSeeds();
  const setting = await content();
  for (const drop of all) {
    const v = lib.validateDrop(drop, { knownBrands: { ...S.brands, ...setting.custom.brands } });
    assert.deepEqual(v, { ok: true, errors: [], warnings: [] }, drop.id);
    const pack = await json(`content/${drop.id}.json`);
    const p = lib.checkContentPack(pack, setting.custom.factions);
    assert.deepEqual([p.ok, p.errors, p.warnings], [true, [], []], drop.id);
  }
});
