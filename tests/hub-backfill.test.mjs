import test from "node:test";
import assert from "node:assert/strict";
import { loadSoa } from "../tools/sources.mjs";
import { PIECES, hubItems, styleDataFor } from "../tools/hub-backfill.mjs";
import { content, soa, soaSeeds } from "./helpers.mjs";

const items = (await hubItems()).map(({ item }) => item);
const { factions } = (await content()).custom;

test("the backfill has one row for each of Neon Hub's fashion items, and no spares", () => {
  assert.deepEqual(items.map((i) => i.name).sort(), Object.keys(PIECES).sort());
});

test("faction points go to the piece's own faction, and only marked pieces have them", () => {
  for (const item of items) {
    const { faction } = styleDataFor(item);
    assert.equal(Boolean(faction), Boolean(item.flags["cpr-neon-hub"].fashion.faction), item.name);
    for (const k of Object.keys(faction ?? {})) assert.ok(factions[k], `${item.name}: ${k}`);
  }
});

test("slots are Style Over All's, and marked pieces read as their faction", soa, async () => {
  const { affiliationRead } = await loadSoa("scripts/engine/affiliation.mjs");
  const { getTunables } = await loadSoa("scripts/config/tunables.mjs");
  const S = await soaSeeds();
  const T = getTunables();
  for (const item of items) {
    const sd = styleDataFor(item);
    assert.ok(S.constants.SC_SLOTS.includes(sd.scSlot), `${item.name}: ${sd.scSlot}`);
    if (!sd.faction) continue;
    const [key] = Object.entries(sd.faction).sort((a, b) => b[1] - a[1])[0];
    const f = factions[key];
    const marked = { id: "a", name: item.name, text: item.system.description.value.replace(/<[^>]+>/g, " "), garment: sd.scSlot, style: item.system.style, colors: [sd.colors.primary, sd.colors.accent], brand: null, factions: sd.faction };
    const plain = { id: "b", name: "Plain piece", text: "", garment: "socks", style: "genericChic", colors: [f.palette[0]], brand: null, factions: {} };
    const { read } = affiliationRead({ pieces: [marked, plain], types: [{ key: f.archetype, confidence: 80 }], factions, archetypeDefs: S.archetypes, colorTunables: T.color }, T);
    assert.ok(read.includes(key), `${item.name} should read as ${f.label}, read: ${read}`);
  }
});
