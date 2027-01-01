/** Style Over All's own code, started from its real entry point, taking in everything this module ships. */
import test from "node:test";
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { ROOT, json, soa } from "./helpers.mjs";
import { boot, makeActor, ourClothes } from "./upstream-world.mjs";
import { PACKS } from "../scripts/packs.js";
import { LASTING_BRANDS, isGenericVenue } from "../scripts/constants.js";
import { MODULE_ID, ITEMS_PACK } from "../tools/drops-lib.mjs";

const packs = await Promise.all(PACKS.map((p) => json(p.file)));
const REGISTRIES = { factions: (c) => c.factions.FACTIONS, districts: (c) => c.districts, gates: (c) => c.sceneGates.gates, brands: (c) => c.brands.BRANDS };
const shipped = (reg) => Object.assign({}, ...packs.map((p) => p.custom[reg] ?? {}));
const clothes = async () => ourClothes(ITEMS_PACK, await readdir(path.join(ROOT, "packs/_source", ITEMS_PACK)));
const sorted = (o) => Object.keys(o).sort();
/** Everything Style Over All made of our entry, minus what it adds: our pack tag, and a taste borrowed for venues without one. */
const asShipped = (reg, e) => {
  const { _pack, ...rest } = structuredClone(e);
  if (reg === "gates" && rest.criteria.tasteFrom) Object.assign(rest.criteria, { likesVibe: null, dislikesVibe: null }), delete rest.criteria.tasteFrom;
  return rest;
};
const assertLive = (cfg, label) => {
  for (const [reg, map] of Object.entries(REGISTRIES)) for (const [key, entry] of Object.entries(shipped(reg))) {
    assert.ok(map(cfg)[key], `${label}: ${reg}.${key} was dropped`);
    const want = structuredClone(entry);
    if (reg === "gates" && !Array.isArray(want.criteria.likesVibe) && !Array.isArray(want.criteria.dislikesVibe)) Object.assign(want.criteria, { likesVibe: null, dislikesVibe: null });
    assert.deepEqual(asShipped(reg, map(cfg)[key]), want, `${label}: ${reg}.${key} changed on the way in`);
  }
};

test("both modules start, and all three packs are on offer", soa, async () => {
  const w = await boot();
  assert.deepEqual(w.warnings, []);
  const offers = w.registry.packOffers(w.io.importedPacks()).filter((p) => p.module === MODULE_ID);
  assert.deepEqual(offers.map((p) => [p.id, p.release, p.imported]), PACKS.map((p) => [p.id, p.release, false]));
  for (const o of offers) assert.equal((await (await fetch(o.path)).json()).id, o.id, o.path);
});

test("importing from Config Data: nothing skipped, nothing changed, and removing takes it all out", soa, async () => {
  const w = await boot();
  const before = structuredClone(w.api.getEngineConfig());
  for (const pack of packs) {
    const r = await w.io.importPack(pack);
    assert.deepEqual([r.ok, r.errors, r.warnings, r.skipped], [true, [], [], []], pack.id);
  }
  assertLive(w.api.getEngineConfig(), "import");
  for (const [list, get] of [["shops", w.shops.getShops], ["trends", w.trends.getTrends], ["uniforms", w.uniforms.getUniforms]]) {
    const ids = get().map((e) => e.id);
    for (const e of packs.flatMap((p) => p[list] ?? [])) assert.ok(ids.includes(e.id), `${list}.${e.id}`);
  }
  for (const pack of packs) await w.io.removePack(pack.id);
  assert.deepEqual(w.api.getEngineConfig(), before);
});

test("2070 mode through Style Over All's own settings: only 2070 is left, and 2045 comes back untouched", soa, async () => {
  const w = await boot();
  const before = structuredClone(w.api.getEngineConfig());
  const feed = structuredClone(w.api.DataStore.get("comments"));
  const { kept } = await w.ours.enable();
  assert.deepEqual(kept, []);
  const cfg = w.api.getEngineConfig();
  assertLive(cfg, "2070 mode");
  assert.deepEqual(sorted(REGISTRIES.factions(cfg)), sorted(shipped("factions")));
  assert.deepEqual(sorted(REGISTRIES.districts(cfg)), sorted(shipped("districts")));
  assert.deepEqual(sorted(REGISTRIES.gates(cfg)), sorted(shipped("gates")));
  assert.deepEqual(sorted(REGISTRIES.brands(cfg)), [...new Set([...sorted(shipped("brands")), ...LASTING_BRANDS])].sort());
  assert.ok(Object.keys(REGISTRIES.gates(before)).some(isGenericVenue), "generic_ still marks Style Over All's yearless venues");
  assert.deepEqual(w.io.importedPacks().map((p) => p.id).sort(), PACKS.map((p) => p.id).sort());
  await w.ours.disable();
  assert.deepEqual(w.api.getEngineConfig(), before);
  assert.deepEqual(w.api.DataStore.get("comments"), feed);
});

test("restoring the backup gives Style Over All its 2045 back too, later changes dropped", soa, async () => {
  const w = await boot();
  const before = structuredClone(w.api.getEngineConfig());
  const feed = structuredClone(w.api.DataStore.get("comments"));
  await w.ours.enable();
  const custom = structuredClone(w.api.DataStore.get("customContent"));
  custom.districts.later = { ...Object.values(custom.districts)[0], label: "Added in 2070" };
  await w.api.DataStore.set("customContent", custom);
  await w.ours.restoreBackup();
  assert.deepEqual(w.api.getEngineConfig(), before);
  assert.deepEqual(w.api.DataStore.get("comments"), feed);
  assert.equal(w.ours.status().on, false);
});

test("every piece, worn: read by the whole pipeline, in every district and at every door", soa, async () => {
  const w = await boot();
  await w.ours.enable();
  const { STYLE_KEYS, SC_SLOTS, VIBE_TAGS, FITS, GARMENT_PATTERNS, GARMENT_MATERIALS, GARMENT_PRINTS } = w.constants;
  const cfg = w.api.getEngineConfig();
  const all = await clothes();
  assert.equal(all.length, 67);
  for (const item of all) {
    const sd = item.flags["night-city-style-over-all"].styleData;
    assert.ok(STYLE_KEYS.includes(item.system.style) && SC_SLOTS.includes(sd.scSlot), item.name);
    for (const [v, list] of [[sd.fit, FITS], [sd.pattern, [...GARMENT_PATTERNS, "none"]], [sd.material, [...GARMENT_MATERIALS, "none"]], [sd.print, GARMENT_PRINTS]]) assert.ok(v === undefined || list.includes(v), `${item.name}: ${v}`);
    for (const t of Object.keys(sd.vibe ?? {})) assert.ok(VIBE_TAGS.includes(t), `${item.name}: ${t}`);
    for (const f of Object.keys(sd.faction ?? {})) assert.ok(cfg.factions.FACTIONS[f], `${item.name}: faction ${f}`);
    if (sd.brand) assert.ok(cfg.brands.BRANDS[sd.brand], `${item.name}: brand ${sd.brand}`);
    const s = w.api.getStyleSummary(makeActor([item]), { district: "KABUKI", gate: "lizzies_bar" });
    assert.deepEqual([s.pieces.length, s.pieces[0]?.slot, s.pieces[0]?.brand], [1, sd.scSlot, sd.brand ?? item.system.brand ?? null], item.name);
  }
  const actor = makeActor(all.slice(0, 5));
  for (const district of Object.keys(cfg.districts)) assert.equal(w.api.getStyleSummary(actor, { district, gate: null }).context.district.key, district);
  for (const gate of Object.keys(cfg.sceneGates.gates)) assert.match(w.api.getStyleSummary(actor, { district: null, gate }).door.status, /^(green|yellow|red)$/, gate);
  await w.ours.disable();
});

test("every shop has something to sell, without Neon Hub", soa, async () => {
  const w = await boot();
  const all = await clothes();
  game.packs.set(`${MODULE_ID}.${ITEMS_PACK}`, { documentName: "Item", getDocuments: async () => all });
  for (const shop of packs.flatMap((p) => p.shops ?? [])) {
    const { entries, missing } = await w.shops.resolveShopStock(shop);
    assert.ok(entries.length, shop.name);
    assert.deepEqual(missing, []);
  }
  game.packs.clear();
});
