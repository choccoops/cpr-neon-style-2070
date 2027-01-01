/**
 * Boots Style Over All's real entry point (scripts/main.mjs) and then ours in Node, over a stand-in for Foundry.
 * Only Foundry is faked: settings, hooks and documents. Everything that reads our content is Style Over All's own code.
 */
import path from "node:path";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { NCSOA_DIR, loadSoa } from "../tools/sources.mjs";
import { MODULE_ID, SOA_ID } from "../scripts/constants.js";
import { ROOT, json } from "./helpers.mjs";

const clone = (v) => (v === undefined ? undefined : structuredClone(v));
const walk = (o, p) => p.split(".").reduce((x, k) => x?.[k], o);
class Collection extends Map {
  get contents() { return [...this.values()]; }
  filter(fn) { return this.contents.filter(fn); }
  find(fn) { return this.contents.find(fn); }
  map(fn) { return this.contents.map(fn); }
  some(fn) { return this.contents.some(fn); }
  getName(name) { return this.find((d) => d.name === name); }
  [Symbol.iterator]() { return this.values(); }
}

/** An item as Foundry hands it to a module: its source data plus the document methods Style Over All calls. */
export const makeItem = (data, extra = {}) => ({
  ...clone(data), id: data._id, effects: [], ...extra,
  getFlag(scope, key) { return walk(this.flags?.[scope], key); },
  toObject() { return clone({ _id: data._id, name: this.name, type: this.type, img: this.img, system: this.system, flags: this.flags }); }
});

let people = 0;
/** A new person each time: Style Over All remembers what it read on someone until Foundry says they changed. */
export function makeActor(items, { cool = 6, reputation = 4 } = {}) {
  const worn = new Collection(items.map((i) => [i.id, { ...i, system: { ...i.system, equipped: "equipped" } }]));
  const id = `pc${++people}`;
  return {
    id, uuid: `Actor.${id}`, name: "Test", type: "character", documentName: "Actor", flags: {}, effects: [], items: worn,
    system: { stats: { cool: { value: cool }, emp: { value: 5, max: 5 } }, reputation: { value: reputation }, derivedStats: { hp: { value: 40, max: 40 }, humanity: { value: 50, max: 50 } } },
    getFlag() { return undefined; }
  };
}

let booted = null;
/** Node keeps one copy of each script, so the world boots once and the tests share it. */
export const boot = () => (booted ??= start());

async function start() {
  const hooks = new Map();
  const warnings = [];
  const warn = console.warn, error = console.error, log = console.log;
  console.warn = console.error = (...a) => { warnings.push(a.map(String).join(" ")); };
  console.log = () => {};

  globalThis.Hooks = {
    events: {},
    on: (name, fn) => { hooks.set(name, [...(hooks.get(name) ?? []), fn]); },
    once: (name, fn) => Hooks.on(name, fn),
    callAll: (name, ...args) => { for (const fn of hooks.get(name) ?? []) fn(...args); }
  };
  const fire = async (name, ...args) => { for (const fn of hooks.get(name) ?? []) await fn(...args); };

  class Window { static get defaultOptions() { return {}; } render() { return this; } }
  Object.assign(globalThis, { Application: Window, FormApplication: Window, Dialog: Window });
  const defs = new Map(), saved = new Map();
  const full = (m, k) => `${m}.${k}`;
  const settings = {
    register: (m, k, def) => { if (defs.has(full(m, k))) throw new Error(`${full(m, k)} registered twice`); defs.set(full(m, k), def); },
    registerMenu() {},
    get: (m, k) => {
      if (!defs.has(full(m, k))) throw new Error(`"${full(m, k)}" is not a registered game setting`);
      return saved.has(full(m, k)) ? clone(saved.get(full(m, k))) : defs.get(full(m, k)).default;
    },
    // World settings are stored as JSON.
    set: async (m, k, v) => { if (!defs.has(full(m, k))) throw new Error(`${full(m, k)} isn't registered`); saved.set(full(m, k), JSON.parse(JSON.stringify(v))); return v; },
    storage: new Map([["world", { getSetting: (key) => (saved.has(key) ? { key } : undefined), find: (fn) => [...saved.keys()].map((key) => ({ key, delete: async () => saved.delete(key) })).find(fn) }]])
  };
  const gm = { id: "gm", isGM: true, active: true };
  const items = new Collection(), folders = new Collection();
  let seq = 0;
  globalThis.game = {
    system: { id: "cyberpunk-red-core" }, release: { generation: 13 }, world: { id: "test" }, user: gm,
    users: Object.assign(new Collection([["gm", gm]]), { activeGM: gm }),
    i18n: { lang: "en", localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}` },
    modules: new Map([SOA_ID, MODULE_ID].map((id) => [id, { id, active: true, version: "0", title: id }])),
    actors: new Collection(), items, folders, packs: new Collection(), journal: new Collection(), scenes: null, settings
  };
  globalThis.ui = { windows: {}, notifications: { info() {}, warn() {}, error: (m) => warnings.push(String(m)) } };
  globalThis.canvas = { tokens: { placeables: [] } };
  globalThis.document = { body: { classList: { toggle() {} } } };
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  globalThis.Folder = { create: async (d) => { const f = { ...d, id: `f${++seq}`, getFlag: (s, k) => d.flags?.[s]?.[k] }; folders.set(f.id, f); return f; } };
  globalThis.JournalEntry = { create: async (d) => d };
  globalThis.Item = { createDocuments: async (list) => list.map((d) => { const i = makeItem({ ...d, _id: `i${++seq}` }); items.set(i.id, i); return i; }), updateDocuments: async (l) => l };
  const route = (p) => {
    for (const [id, dir] of [[SOA_ID, NCSOA_DIR], [MODULE_ID, ROOT]]) if (p.startsWith(`modules/${id}/`)) return path.join(dir, p.slice(`modules/${id}/`.length));
    throw new Error(`no such route: ${p}`);
  };
  globalThis.foundry = {
    utils: {
      deepClone: clone,
      getRoute: (p) => (p.startsWith(`modules/${SOA_ID}/`) ? pathToFileURL(route(p)).href : p),
      getProperty: walk,
      setProperty: (o, p, v) => { const k = p.split("."); const last = k.pop(); k.reduce((x, n) => (x[n] ??= {}), o)[last] = v; return true; }
    },
    applications: { api: { ApplicationV2: class {}, HandlebarsApplicationMixin: (B) => class extends B {}, DialogV2: class {} }, handlebars: { loadTemplates: async () => {}, renderTemplate: async () => "" }, instances: new Map() }
  };
  globalThis.fetch = async (p) => { const text = await readFile(route(p), "utf8"); return { ok: true, text: async () => text, json: async () => JSON.parse(text) }; };
  globalThis.fromUuid = async () => null;
  globalThis.fromUuidSync = () => null;

  // Dependencies load first, as in Foundry.
  await loadSoa("scripts/main.mjs");
  await import("../scripts/main.js");
  await fire("init");
  await fire("setup");
  await fire("ready");
  console.warn = warn; console.error = error; console.log = log;

  const [io, registry, config, shops, trends, uniforms, constants] = await Promise.all([
    "services/content-pack-io", "services/content-pack-registry", "services/engine-config", "services/shops", "services/trends", "services/uniforms", "constants"
  ].map((n) => loadSoa(`scripts/${n}.mjs`)));
  const api = game.modules.get(SOA_ID).api;
  return { api, ours: game.modules.get(MODULE_ID).api, io, registry, config, shops, trends, uniforms, constants, saved, warnings };
}

/** Our built clothing, as the compendium would give it. */
export async function ourClothes(pack, files) {
  const docs = await Promise.all(files.map((f) => json(`packs/_source/${pack}/${f}`)));
  return docs.filter((d) => d.type === "clothing").map((d) => makeItem(d, { pack: `${MODULE_ID}.${pack}`, uuid: `Compendium.${MODULE_ID}.${pack}.Item.${d._id}` }));
}
