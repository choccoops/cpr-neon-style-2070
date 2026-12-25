import test from "node:test";
import assert from "node:assert/strict";
import { loadOwn, loadSoa } from "../tools/sources.mjs";
import { buildContent, HUB_TO_KEY } from "../tools/content-lib.mjs";
import { DISTRICTS, FACTIONS, VENUES, NORMS } from "../tools/mapping.mjs";
import { content, json, drops, soa, soaSeeds } from "./helpers.mjs";

const own = await loadOwn();
const pack = await content();
const { factions, districts, gates, brands, archetypes } = pack.custom;
const allDrops = await drops();

test("the committed content is what the generator writes", async () => {
  const { version } = await json("module.json");
  assert.deepEqual(pack, buildContent(own, { release: version }));
});

test("every Neon Hub district is mapped, plus Laguna Bend", () => {
  for (const d of own.fashion.DISTRICTS) assert.ok(DISTRICTS[d.id], `Hub district ${d.id} isn't mapped`);
  assert.equal(Object.keys(districts).length, own.fashion.DISTRICTS.length + (own.fashion.district("laguna-bend") ? 0 : 1));
  assert.deepEqual(districts.LAGUNA_BEND.modifiers, districts.BADLANDS.modifiers);
  assert.deepEqual(districts.LAGUNA_BEND.factions.controlling, []);
});

test("every Combat Manager district is used exactly once", () => {
  const used = Object.values(DISTRICTS).map((d) => d.ncm).filter((c) => c.length === 1).sort();
  assert.deepEqual(used, own.city.districts.map((d) => d.code).sort());
});

test("every Neon Hub faction, and every faction look, is mapped", () => {
  for (const id of new Set([...own.factions.map((f) => f.id), ...Object.keys(own.fashion.FACTION_LOOKS)])) assert.ok(HUB_TO_KEY[id], `Hub faction ${id} isn't mapped`);
});

test("every 2070 style has a CPR heir and every CPR style reaches the districts", () => {
  for (const s of own.fashion.STYLES) assert.ok(own.fashion.CLASSIC[s], s);
  for (const [key, d] of Object.entries(districts)) assert.deepEqual(Object.keys(d.modifiers).sort(), Object.keys(own.fashion.FOLD).sort(), key);
});

test("district numbers: likes times five, Security Code from the map", () => {
  assert.equal(districts.KABUKI.modifiers.asiaPop, 15);
  assert.equal(districts.CORPORATE_PLAZA.modifiers.bagLadyChic, -15);
  for (const m of Object.values(DISTRICTS)) {
    const tz = own.city.districts.find((d) => d.code === m.ncm) ?? own.city.outside.find((o) => o.name === m.ncm);
    assert.equal(districts[m.key].securityCode.level, tz.sc, m.key);
  }
  for (const d of own.fashion.DISTRICTS) assert.ok(NORMS[d.zone], `no dress norm for ${d.zone}`);
});

test("no dangling references", () => {
  const known = (keys, where) => { for (const k of keys) assert.ok(factions[k], `${where}: unknown faction ${k}`); };
  for (const [k, f] of Object.entries(factions)) { known([...f.rivals, ...f.allies], k); assert.ok(!f.rivals.includes(k)); assert.deepEqual(f.rivals.filter((r) => f.allies.includes(r)), [], k); }
  for (const [k, d] of Object.entries(districts)) {
    known(Object.values(d.factions).flat(), k);
    const all = Object.values(d.factions).flat();
    assert.equal(new Set(all).size, all.length, `${k}: a faction is on two sides`);
  }
  for (const [k, g] of Object.entries(gates)) {
    assert.ok(districts[g.district], `${k}: unknown district ${g.district}`);
    known([...g.criteria.hostileFactions, ...(g.criteria.factionCheck ? [g.criteria.factionCheck] : [])], k);
  }
  const labels = { ...brands, ...Object.assign({}, ...allDrops.map((d) => d.brands)) };
  for (const [k, b] of Object.entries(labels)) for (const d of Object.keys(b.districtAffinity ?? {})) assert.ok(districts[d], `${k}: unknown district ${d}`);
  for (const drop of allDrops) {
    for (const u of drop.uniforms) known([u.group.key, ...u.soft.factionGear], u.id);
    for (const it of drop.items) {
      known(Object.keys(it.styleData?.faction ?? {}), it.key);
      if (it.hubFaction) assert.ok(HUB_TO_KEY[it.hubFaction], `${it.key}: unknown Hub faction ${it.hubFaction}`);
    }
    for (const s of drop.shops) for (const b of s.stock.query.brands) assert.ok(labels[b], `${s.id}: unknown brand ${b}`);
  }
});

test("venues take their district from the map, or say why not", () => {
  for (const [k, v] of Object.entries(VENUES)) {
    if (typeof v.at === "number") assert.ok(own.city.places.some((p) => p.n === v.at), k);
    else assert.ok(districts[v.at], k);
  }
  assert.equal(gates.afterlife.district, "LITTLE_CHINA");
  assert.equal(gates.aldecaldo_camp.district, "BADLANDS");
});

test("clothes alone never pass someone off as MaxTac", () => {
  const s = factions.max_tac.signature;
  assert.deepEqual([s.motifs, s.pieces, s.brands, s.chrome], [[], [], [], []]);
  for (const drop of allDrops) for (const it of drop.items) assert.equal(it.styleData?.faction?.max_tac, undefined, it.key);
});

test("every key exists in Style Over All", soa, async () => {
  const S = await soaSeeds();
  const C = S.constants;
  const { REGISTRIES, normalizeFactionList } = await loadSoa("scripts/services/registry-overlay.mjs");
  const { validatePack } = await loadSoa("scripts/services/content-pack.mjs");
  assert.deepEqual(Object.keys(pack.custom).sort(), Object.keys(REGISTRIES).sort());
  assert.deepEqual(validatePack(pack), { ...validatePack(pack), ok: true, errors: [], warnings: [] });
  // Keys Style Over All renames or retires would quietly vanish from rival and friend lists.
  assert.deepEqual(normalizeFactionList(Object.keys(factions)), Object.keys(factions));
  for (const [k, f] of Object.entries(factions)) {
    assert.ok(S.archetypes[f.archetype], `${k}: archetype ${f.archetype}`);
    for (const s of Object.keys(f.styleModifiers)) assert.ok(C.STYLE_KEYS.includes(s), `${k}: ${s}`);
    for (const p of f.signature.pieces) { assert.ok(C.SC_SLOTS.includes(p.garment), `${k}: ${p.garment}`); assert.ok(C.STYLE_KEYS.includes(p.style)); }
    if (f.chromeOverride) assert.ok(["visible_chrome", "hidden_chrome", "fashionware", "bioware", "borgware", "display_chrome", "combat_chrome"].includes(f.chromeOverride), k);
    assert.ok(f.disguiseDifficulty >= 1 && f.disguiseDifficulty <= 5);
  }
  for (const k of Object.keys(archetypes)) assert.ok(S.archetypes[k], `archetype ${k}`);
  const types = new Set(Object.values(S.districts).map((d) => d.type));
  for (const [k, d] of Object.entries(districts)) assert.ok(types.has(d.type), `${k}: type ${d.type}`);
  for (const [k, g] of Object.entries(gates)) {
    for (const v of [...(g.criteria.likesVibe ?? []), ...(g.criteria.dislikesVibe ?? [])]) assert.ok(C.VIBE_TAGS.includes(v), `${k}: tone ${v}`);
    for (const s of g.criteria.bannedStyles) assert.ok(C.STYLE_KEYS.includes(s), k);
  }
  for (const [k, b] of Object.entries(brands)) { assert.ok(C.BRAND_TIERS.includes(b.tier), k); assert.ok(C.BRAND_RECOGNITION.includes(b.recognition), k); }
});
