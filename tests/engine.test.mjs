/** How 2070 reads through Style Over All's own engine: the design's test outfits, and one look per faction. */
import test from "node:test";
import assert from "node:assert/strict";
import { loadSoa } from "../tools/sources.mjs";
import { FACTIONS } from "../tools/mapping.mjs";
import { content, drops, soa, soaSeeds } from "./helpers.mjs";

const { factions, districts, gates } = (await content()).custom;
const items = (await drops()).flatMap((d) => d.items);
const piece = (it) => ({
  id: it.key, name: it.name, text: it.description.replace(/<[^>]+>/g, " "), garment: it.slot, style: it.style,
  colors: [it.colors.primary, it.colors.accent], brand: it.brand ?? null, factions: it.styleData?.faction ?? {}
});
const stylesOf = (list) => list.reduce((m, it) => ({ ...m, [it.style]: (m[it.style] ?? 0) + 1 }), {});
const wearing = (...keys) => keys.map((k) => items.find((i) => i.key === k) ?? assert.fail(`no piece ${k}`));

test("four outfits against the districts", soa, async () => {
  const { districtStyleFit } = await loadSoa("scripts/engine/districts.mjs");
  const { getTunables } = await loadSoa("scripts/config/tunables.mjs");
  const { styleFitsAt, styleOutAt } = getTunables().red.fit;
  const read = (outfit, d) => {
    const { currentScore } = districtStyleFit(stylesOf(outfit), districts[d]);
    return currentScore >= styleFitsAt ? "fits" : currentScore <= styleOutAt ? "stands out" : "even";
  };
  const suit = wearing("minutes-shirt", "pressed-trouser", "lobby-boot", "standing-collar-coat");
  const loud = wearing("static-tee", "drop-crotch-cargos", "jump-platforms", "echo-jacket");
  const salvage = wearing("banner-shirt", "patched-trousers", "odd-boots", "sail-coat");
  const road = wearing("tire-tread-jacket", "saddle-trousers", "shemagh", "dust-coat");
  assert.deepEqual(
    [[suit, "CORPORATE_PLAZA"], [suit, "VISTA_DEL_REY"], [loud, "KABUKI"], [loud, "NORTH_OAK"], [salvage, "COASTVIEW"], [salvage, "CORPORATE_PLAZA"], [road, "BADLANDS"], [road, "NORTH_OAK"]].map(([o, d]) => `${d}: ${read(o, d)}`),
    ["CORPORATE_PLAZA: fits", "VISTA_DEL_REY: stands out", "KABUKI: fits", "NORTH_OAK: stands out", "COASTVIEW: fits", "CORPORATE_PLAZA: stands out", "BADLANDS: fits", "NORTH_OAK: stands out"]);
});

test("each faction's colours plus its first sign read as that faction and no other", soa, async () => {
  const { affiliationRead } = await loadSoa("scripts/engine/affiliation.mjs");
  const { getTunables } = await loadSoa("scripts/config/tunables.mjs");
  const S = await soaSeeds();
  const T = getTunables();
  for (const [key, f] of Object.entries(factions)) {
    const [a, b] = f.palette;
    const plain = (n, color) => ({ id: `${n}`, name: "Plain piece", text: "", garment: n ? "pants" : "shirt", style: "genericChic", colors: [color], brand: null, factions: {} });
    const read = (pieces) => affiliationRead({ pieces, types: [{ key: f.archetype, confidence: 80 }], factions, archetypeDefs: S.archetypes, colorTunables: T.color }, T);
    assert.deepEqual(read([plain(0, a), plain(1, b)]).read, [], `${key}: colours alone must not be a read`);
    const [motif] = f.signature.motifs;
    if (!motif) { assert.equal(key, "max_tac"); continue; }
    assert.deepEqual(read([{ ...plain(0, a), name: `Shirt with ${motif}` }, plain(1, b)]).read, [key], key);
  }
});

test("our faction pieces read as their faction, or its patron", soa, async () => {
  const { affiliationRead } = await loadSoa("scripts/engine/affiliation.mjs");
  const { getTunables } = await loadSoa("scripts/config/tunables.mjs");
  const S = await soaSeeds();
  const T = getTunables();
  for (const it of items.filter((i) => i.styleData?.faction)) {
    const [key] = Object.entries(it.styleData.faction).sort((x, y) => y[1] - x[1])[0];
    const f = factions[key];
    const filler = { id: "x", name: "Plain piece", text: "", garment: "pants", style: "genericChic", colors: [f.palette[0]], brand: null, factions: {} };
    const { read } = affiliationRead({ pieces: [piece(it), filler], types: [{ key: f.archetype, confidence: 80 }], factions, archetypeDefs: S.archetypes, colorTunables: T.color }, T);
    assert.ok(read.includes(key), `${it.name} should read as ${f.label}, read: ${read}`);
    const allowed = new Set([key, ...f.allies, ...Object.keys(it.styleData.faction)]);
    assert.deepEqual(read.filter((k) => !allowed.has(k)), [], it.name);
  }
});

test("unmarked pieces read as nobody", soa, async () => {
  const { affiliationRead } = await loadSoa("scripts/engine/affiliation.mjs");
  const { getTunables } = await loadSoa("scripts/config/tunables.mjs");
  const S = await soaSeeds();
  const T = getTunables();
  const types = [...new Set(Object.values(factions).map((f) => f.archetype))];
  const plain = items.filter((i) => i.brand && i.brand !== "loudmouth");
  for (const brand of new Set(plain.map((i) => i.brand))) for (const t of types) {
    const { read } = affiliationRead({ pieces: plain.filter((i) => i.brand === brand).map(piece), types: [{ key: t, confidence: 80 }], factions, archetypeDefs: S.archetypes, colorTunables: T.color }, T);
    assert.deepEqual(read, [], `all of ${brand}, as ${t}`);
  }
});

test("uniforms: a suit in the right colour isn't one, the marked piece makes it one", soa, async () => {
  const { matchSoftUniform } = await loadSoa("scripts/engine/uniforms.mjs");
  const { uniforms } = (await drops()).find((d) => d.uniforms.length);
  for (const u of uniforms) {
    const key = u.group.key;
    const grade = (n, points) => matchSoftUniform({ collected: { styles: { businesswear: n } }, cyberwareData: {}, scMods: { factions: { [key]: points } }, signature: u.soft }).grade;
    assert.equal(grade(4, 0), "none", u.id);
    assert.equal(grade(3, 55), "full", u.id);
    assert.notEqual(grade(1, 55), "full", u.id);
  }
});

test("doors: Lizzie's turns Claws away, Ho-Oh turns the Mox away, Totentanz wants chrome", soa, async () => {
  const { evaluateGate } = await loadSoa("scripts/engine/scene-gate.mjs");
  const at = (gate, { read = [], chrome = 0, rep = 0, formality = 2, styles = {}, weapons = 0 } = {}) => evaluateGate({
    criteria: gates[gate].criteria, factions,
    tokenData: { styleScore: 300, tier: { number: 5, grade: "A" }, styles, weapons: { visible: Array(weapons).fill("gun"), concealed: [] }, visibleChromeCount: chrome, archetypes: [], affiliation: { active: true, read }, formality: { register: formality }, socialStats: { cool: 6, personalGrooming: 6, wardrobeAndStyle: 6, reputation: rep } }
  }).status;
  assert.equal(at("lizzies_bar", { read: ["tyger_claws"] }), "red");
  assert.equal(at("lizzies_bar", { read: ["g4"] }), "green");
  assert.equal(at("ho_oh", { read: ["the_mox"], formality: 3 }), "red");
  assert.equal(at("totentanz"), "yellow");
  assert.equal(at("totentanz", { chrome: 2 }), "green");
  assert.equal(at("afterlife", { rep: 1 }), "red");
  assert.equal(at("afterlife", { rep: 4 }), "green");
  assert.equal(at("afterlife", { rep: 4, styles: { gangColors: 1 } }), "red");
  assert.equal(at("embers", { formality: 1 }), "red");
  assert.equal(at("toms_diner", { formality: 1, weapons: 1 }), "red");
  assert.equal(at("the_armory", { read: ["sixth_street"] }), "green");
});

test("every faction in the mapping made it into the pack", () => assert.deepEqual(Object.keys(factions), Object.keys(FACTIONS)));
