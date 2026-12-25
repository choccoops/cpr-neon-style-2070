/** mode.js against a stand-in for Foundry's settings: what gets written, in what order, and what comes back. */
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { NCSOA_DIR } from "../tools/sources.mjs";
import { MODULE_ID, SOA_ID } from "../scripts/constants.js";
import { ROOT, soa } from "./helpers.mjs";

function world({ comments = null, failOn = null } = {}) {
  const own = { modeRecord: {}, keepGenericVenues: false, keep2045Brands: false };
  const defaults = { customContent: {}, shops: { shops: [] }, trends: { trends: [] }, uniforms: { uniforms: [] }, comments: { organic: [{ text: "Bold move, 2045." }, { text: "Hello." }] } };
  const saved = new Map(comments ? [["comments", comments]] : []);
  const writes = [];
  const DataStore = {
    get: (key) => saved.get(key) ?? defaults[key],
    set: async (key, value) => { if (key === failOn) throw new Error("disk full"); writes.push(key); saved.set(key, structuredClone(value)); }
  };
  globalThis.game = {
    user: { isGM: true },
    i18n: { localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}` },
    modules: new Map([[SOA_ID, { active: true, api: { DataStore } }]]),
    settings: {
      get: (_m, key) => own[key],
      set: async (m, key, value) => { assert.equal(m, MODULE_ID); writes.push(`own:${key}`); own[key] = structuredClone(value); },
      storage: new Map([["world", { find: (fn) => [...saved.keys()].map((key) => ({ key: `${SOA_ID}.${key}`, delete: async () => saved.delete(key) })).find(fn) }]])
    }
  };
  globalThis.foundry = { utils: {
    deepClone: (v) => structuredClone(v),
    getRoute: (p) => p.startsWith(`modules/${SOA_ID}/`) ? pathToFileURL(path.join(NCSOA_DIR, p.slice(`modules/${SOA_ID}/`.length))).href : p
  } };
  globalThis.fetch = async (p) => ({ ok: true, json: async () => JSON.parse(await readFile(path.join(ROOT, p.slice(`modules/${MODULE_ID}/`.length)), "utf8")) });
  return { own, saved, writes, DataStore };
}
const { Mode2070 } = NCSOA_DIR ? await import("../scripts/mode.js") : {};

test("on, then off, on an untouched world", soa, async () => {
  const w = world();
  const { kept } = await Mode2070.enable();
  assert.deepEqual(kept, []);
  assert.equal(w.writes[0], "own:modeRecord", "the way back is saved before anything changes");
  assert.ok(w.writes.includes("customContent"), w.writes.join());
  const s = Mode2070.status();
  assert.deepEqual([s.on, s.stale, s.placed.factions, s.placed.districts, s.placed.gates], [true, false, 42, 20, 43]);
  assert.ok(s.hidden.factions > 0 && s.hidden.districts > 0);
  assert.deepEqual(w.saved.get("comments").organic, [{ text: "Hello." }]);
  await Mode2070.disable();
  assert.deepEqual(w.saved.get("customContent"), {});
  assert.equal(w.saved.has("comments"), false, "an unsaved feed goes back to Style Over All's own");
  assert.equal(Mode2070.status().on, false);
});

test("a feed the GM wrote comes back word for word", soa, async () => {
  const comments = { organic: [{ text: "Mine, 2045." }, { text: "Also mine." }] };
  const w = world({ comments });
  await Mode2070.enable();
  await Mode2070.disable();
  assert.deepEqual(w.saved.get("comments"), comments);
});

test("a write that fails halfway can still be undone", soa, async () => {
  const w = world({ failOn: "customContent" });
  await assert.rejects(Mode2070.enable(), /disk full/);
  assert.equal(Mode2070.status().on, true);
  await Mode2070.disable();
  assert.deepEqual(w.DataStore.get("shops"), { shops: [] });
});

test("restore backup drops later changes; players can't touch any of it", soa, async () => {
  const w = world();
  await Mode2070.enable();
  w.saved.get("customContent").factions.extra = { label: "Extra", homebrew: true };
  await Mode2070.restoreBackup();
  assert.deepEqual(w.saved.get("customContent"), {});
  game.user.isGM = false;
  await assert.rejects(Mode2070.enable(), /GMOnly/);
});
