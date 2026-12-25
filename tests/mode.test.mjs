import test from "node:test";
import assert from "node:assert/strict";
import { enter, leave, refresh, hideList, dropLegacyLines } from "../scripts/mode-core.js";
import { LEGACY_PACKS, LEGACY_LINE, LASTING_BRANDS, isGenericVenue } from "../scripts/constants.js";
import { PACKS } from "../scripts/packs.js";
import { loadSoa } from "../tools/sources.mjs";
import { json, soa, soaSeeds } from "./helpers.mjs";

const packs = await Promise.all(PACKS.map((p) => json(p.file)));
const keysOf = (S) => Object.fromEntries(["factions", "districts", "gates", "brands", "archetypes"].map((r) => [r, Object.keys(S[r])]));
const options = { isGeneric: isGenericVenue, lasting: LASTING_BRANDS };
const EMPTY = { factions: {}, districts: {}, gates: {}, brands: {}, archetypes: {} };

/** A small stand-in for Style Over All's built-ins, so these run without it. */
const mini = { factions: ["arasaka", "gold_dragons", "tyger_claws"], districts: ["KABUKI", "HOT_ZONE"], gates: ["afterlife", "tyger_dojo", "generic_dive_bar"], brands: ["ofuda", "kiroshi"], archetypes: ["gang_booster"] };
const ctx = (extra = {}, opts = {}) => ({ hide: hideList(mini, { ...options, ...opts }), builtins: mini, packs, legacyPacks: LEGACY_PACKS, ...extra });
const world = () => ({
  custom: structuredClone({
    ...EMPTY,
    factions: { arasaka: { label: "My Arasaka" }, my_gang: { label: "Mine", homebrew: true }, iron_x: { label: "X", homebrew: true, _pack: "nc2045-public" }, gold_dragons: null },
    districts: { HOT_ZONE: { name: "Hotter Zone" } },
    _packs: { "nc2045-public": { name: "Streets of 2045" }, other: { name: "Other" } }
  }),
  shops: [{ id: "a" }, { id: "old", _pack: "nc2045-public" }, { id: "b" }], trends: [], uniforms: [{ id: "u" }],
  comments: { organic: [{ text: "Bold move, 2045." }, { text: "Hello." }], only: [{ text: "NCCS?" }], names: ["Reckoner_Doom", "Ok"], n: 3 }
});

test("round trip: off puts back exactly what on found", () => {
  const before = world();
  const { state, record } = enter(before, ctx());
  assert.notDeepEqual(state, before);
  const off = leave(state, record);
  assert.deepEqual(off.state, before);
  assert.deepEqual(off.kept, []);
  assert.ok(Object.values(off.carried).every((m) => !Object.keys(m).length));
});

test("round trip on a world that never touched Style Over All", () => {
  for (const custom of [{}, structuredClone(EMPTY)]) {
    const before = { custom, shops: [], trends: [], uniforms: [], comments: undefined };
    const { state, record } = enter(before, ctx());
    assert.deepEqual(leave(state, record).state, before);
  }
});

test("the record survives being saved as JSON", () => {
  const before = world();
  const { state, record } = enter(before, ctx());
  assert.deepEqual(leave(JSON.parse(JSON.stringify(state)), JSON.parse(JSON.stringify(record))).state, before);
});

test("on: 2045 is hidden, 2070 is in, the GM's homebrew stays", () => {
  const { state: { custom, shops, uniforms } } = enter(world(), ctx());
  assert.equal(custom.factions.gold_dragons, null);
  assert.equal(custom.districts.HOT_ZONE, null);
  assert.equal(custom.gates.tyger_dojo, null);
  assert.equal(custom.gates.generic_dive_bar, null);
  assert.equal(custom.factions.iron_x, undefined);
  assert.equal(custom._packs["nc2045-public"], undefined);
  assert.equal(custom.factions.my_gang.label, "Mine");
  assert.equal(custom.factions.arasaka._pack, "night-city-2070");
  assert.ok(custom.factions.the_mox && custom.brands.loudmouth && custom.brands.quorum);
  assert.equal(custom.brands.ofuda, null);
  assert.equal(custom.brands.kiroshi, undefined);
  assert.deepEqual(shops.slice(0, 2).map((s) => s.id), ["a", "b"]);
  assert.equal(shops.length, 2 + 9);
  assert.equal(uniforms.length, 1 + 4);
});

test("options: generic venues and 2045 labels can stay", () => {
  const { state: { custom } } = enter(world(), ctx({}, { genericVenues: true, brands2045: true }));
  assert.equal("generic_dive_bar" in custom.gates, false);
  assert.equal(custom.gates.tyger_dojo, null);
  assert.equal("ofuda" in custom.brands, false);
});

test("a homebrew entry of the GM's that shares a 2070 key wins, and is reported", () => {
  const before = world();
  before.custom.factions.the_mox = { label: "My Mox", homebrew: true };
  const { state, record, kept } = enter(before, ctx());
  assert.equal(state.custom.factions.the_mox.label, "My Mox");
  assert.deepEqual(kept, ["factions.the_mox"]);
  assert.deepEqual(leave(state, record).state, before);
});

test("edits to 2070 entries leave with 2070 and come back with it", () => {
  const before = world();
  const on = enter(before, ctx());
  on.state.custom.factions.the_mox = { label: "The Mox, Ltd", homebrew: true }; // a save drops the pack tag
  on.state.custom.factions.usagi = null;
  on.state.custom.factions.new_crew = { label: "New", homebrew: true };
  const off = leave(on.state, on.record);
  assert.deepEqual(off.state.custom.factions, { ...before.custom.factions, new_crew: { label: "New", homebrew: true } });
  const again = enter(off.state, ctx({ carried: off.carried }));
  assert.equal(again.state.custom.factions.the_mox.label, "The Mox, Ltd");
  assert.equal(again.state.custom.factions.usagi, null);
});

test("a 2045 entry the GM brought back while the mode was on is left as they made it", () => {
  const on = enter(world(), ctx());
  on.state.custom.districts.HOT_ZONE = { name: "Still Hot" };
  const off = leave(on.state, on.record);
  assert.equal(off.state.custom.districts.HOT_ZONE.name, "Still Hot");
  assert.deepEqual(off.kept, ["districts.HOT_ZONE"]);
});

test("update: same mode, new options, and off still finds the original world", () => {
  const before = world();
  const on = enter(before, ctx());
  on.state.custom.factions.g4 = { label: "G5", homebrew: true };
  const next = refresh(on.state, on.record, ctx({}, { genericVenues: true }));
  assert.equal("generic_dive_bar" in next.state.custom.gates, false);
  assert.equal(next.state.custom.factions.g4.label, "G5");
  assert.deepEqual(leave(next.state, next.record).state, before);
});

test("importing our packs by hand first doesn't leave copies behind", () => {
  const before = world();
  before.custom.factions.the_mox = { ...packs[0].custom.factions.the_mox, _pack: "night-city-2070", label: "Old release" };
  const { state, record } = enter(before, ctx());
  assert.equal(state.custom.factions.the_mox.label, "The Mox");
  assert.deepEqual(leave(state, record).state, before);
});

test("the street feed loses its 2045 lines, but no list is emptied", () => {
  const out = dropLegacyLines(world().comments);
  assert.deepEqual(out, { organic: [{ text: "Hello." }], only: [{ text: "NCCS?" }], names: ["Ok"], n: 3 });
});

test("against Style Over All's real built-ins: nothing from 2045 is left", soa, async () => {
  const S = await soaSeeds();
  const builtins = keysOf(S);
  const comments = (await loadSoa("scripts/config/comments.mjs")).default;
  const { buildRegistries } = await loadSoa("scripts/services/registry-overlay.mjs");
  const { mergePackIntoCustom } = await loadSoa("scripts/services/content-pack.mjs");
  const { readFile } = await import("node:fs/promises");
  const { NCSOA_DIR } = await import("../tools/sources.mjs");
  const streets = JSON.parse(await readFile(`${NCSOA_DIR}/content/streets-of-2045.json`, "utf8"));
  const before = { custom: mergePackIntoCustom(EMPTY, streets).custom, shops: streets.shops.map((s) => ({ ...s, _pack: streets.id })), trends: [], uniforms: streets.uniforms.map((s) => ({ ...s, _pack: streets.id })), comments };

  const on = enter(before, { hide: hideList(builtins, options), builtins, packs, legacyPacks: LEGACY_PACKS });
  const seeds = {
    factions: { FACTIONS: S.factions, FACTION_ARCHETYPES: S.archetypes }, districts: S.districts, sceneGates: { gates: S.gates }, brands: { BRANDS: S.brands }
  };
  const live = buildRegistries(seeds, on.state.custom);
  const ours = packs[0].custom;
  assert.deepEqual(Object.keys(live.factions.FACTIONS).sort(), Object.keys(ours.factions).sort());
  assert.deepEqual(Object.keys(live.districts).sort(), Object.keys(ours.districts).sort());
  assert.deepEqual(Object.keys(live.sceneGates.gates).sort(), Object.keys(ours.gates).sort());
  assert.equal(live.factions.FACTIONS.arasaka.label, "Arasaka");
  assert.equal(live.factions.FACTIONS.maelstrom.costOverride, undefined, "a remapped faction keeps nothing of its 2045 self");
  const old = /Gold Dragons?|Eastern Tigers?|Rat Kings|Iron Sights|Reckoners?|Red Chrome|Raffen|Bozos|Hot Zone|Time of the Red|2045|NCCS/;
  for (const [k, a] of Object.entries(live.factions.FACTION_ARCHETYPES)) assert.doesNotMatch(`${a.label} ${a.description ?? ""}`, old, `type ${k}`);
  assert.equal(LEGACY_LINE.test(JSON.stringify(on.state.comments)), false, "a 2045 line is left in the street feed");

  assert.deepEqual(leave(on.state, on.record).state, before);
});
