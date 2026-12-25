/** 2070 mode's Foundry side: reads and writes Style Over All's settings around mode-core.js. GM only. */
import { MODULE_ID, SOA_ID, RECORD, SOA_SETTINGS, LEGACY_PACKS, LASTING_BRANDS, isGenericVenue } from "./constants.js";
import { PACKS } from "./packs.js";
import { enter, leave, refresh, hideList } from "./mode-core.js";

const soa = () => game.modules.get(SOA_ID)?.api ?? null;
const setting = (key) => game.settings.get(MODULE_ID, key);
const L = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

/** Style Over All's built-in keys. Read from its own files, because the live lists already leave out what's hidden. */
async function builtInKeys() {
  const load = async (name) => (await import(foundry.utils.getRoute(`modules/${SOA_ID}/scripts/config/${name}.mjs`))).default;
  const [factions, districts, gates, brands] = await Promise.all(["factions", "districts", "scene-gates", "brands"].map(load));
  const keys = {
    factions: Object.keys(factions?.FACTIONS ?? {}), districts: Object.keys(districts ?? {}),
    gates: Object.keys(gates?.gates ?? {}), brands: Object.keys(brands?.BRANDS ?? {}),
    archetypes: Object.keys(factions?.FACTION_ARCHETYPES ?? {})
  };
  // A new version of Style Over All that keeps these somewhere else must not leave 2045 half hidden.
  const missing = Object.keys(keys).filter((k) => !keys[k].length);
  if (missing.length) throw new Error(L("NEONSTYLE.Mode.NoBuiltIns", { missing: missing.join(", ") }));
  return keys;
}

async function ourPacks() {
  return Promise.all(PACKS.map(async (p) => {
    const res = await fetch(foundry.utils.getRoute(`modules/${MODULE_ID}/${p.file}`), { cache: "no-cache" });
    if (!res.ok) throw new Error(L("NEONSTYLE.Mode.NoPack", { file: p.file }));
    return res.json();
  }));
}

function readState() {
  const get = (key) => foundry.utils.deepClone(soa().DataStore.get(key));
  return {
    custom: get(SOA_SETTINGS.custom) ?? {},
    shops: get(SOA_SETTINGS.shops)?.shops ?? [],
    trends: get(SOA_SETTINGS.trends)?.trends ?? [],
    uniforms: get(SOA_SETTINGS.uniforms)?.uniforms ?? [],
    comments: get(SOA_SETTINGS.comments)
  };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Write only what changed: each write redraws every open Style Over All window. */
async function writeState(next, now = readState()) {
  const { DataStore } = soa();
  for (const list of ["shops", "trends", "uniforms"]) {
    if (!same(next[list], now[list])) await DataStore.set(SOA_SETTINGS[list], { [list]: next[list] });
  }
  if (next.comments && !same(next.comments, now.comments)) await DataStore.set(SOA_SETTINGS.comments, next.comments);
  if (!same(next.custom, now.custom)) await DataStore.set(SOA_SETTINGS.custom, next.custom);
}

const storedComments = () => game.settings.storage.get("world")?.find?.((s) => s.key === `${SOA_ID}.${SOA_SETTINGS.comments}`) ?? null;

function guard() {
  if (!game.user.isGM) throw new Error(L("NEONSTYLE.Mode.GMOnly"));
  if (!Mode2070.ready) throw new Error(L("NEONSTYLE.Mode.NoSoa"));
}

export const Mode2070 = {
  /** Both halves are in place: Style Over All is active and ready to be written to. */
  get ready() {
    return Boolean(soa()?.DataStore);
  },

  /** @returns {{ on: boolean, stale: boolean, at: string|null, hidden: object, placed: object, carried: number }} */
  status() {
    const stored = setting(RECORD);
    const record = stored?.on ? stored.record : null;
    const count = (map) => Object.fromEntries(Object.entries(map ?? {}).map(([k, v]) => [k, v.length]));
    return {
      on: Boolean(record),
      stale: Boolean(record) && PACKS.some((p) => record.releases[p.id] !== p.release),
      at: stored?.at ?? null,
      hidden: count(record?.hidden),
      placed: count(record?.placed),
      carried: Object.values(stored?.carried ?? {}).reduce((n, m) => n + Object.keys(m ?? {}).length, 0)
    };
  },

  /** Turn it on, or bring an active mode up to date with this release and the current options. */
  async enable() {
    guard();
    const stored = setting(RECORD) ?? {};
    const [builtins, packs] = await Promise.all([builtInKeys(), ourPacks()]);
    const ctx = {
      builtins, packs, legacyPacks: LEGACY_PACKS,
      carried: stored.on ? {} : stored.carried, // while the mode is on, those edits are already in place
      hide: hideList(builtins, {
        genericVenues: setting("keepGenericVenues"), brands2045: setting("keep2045Brands"),
        isGeneric: isGenericVenue, lasting: LASTING_BRANDS
      })
    };
    const now = readState();
    const { state, record, kept } = stored.on ? refresh(now, stored.record, ctx) : enter(now, ctx);
    // The record goes first: if anything after this fails, "off" still knows how to put 2045 back.
    await game.settings.set(MODULE_ID, RECORD, {
      on: true, at: new Date().toISOString(), record, carried: stored.carried ?? {},
      commentsWereStored: stored.on ? stored.commentsWereStored : Boolean(storedComments())
    });
    await writeState(state, now);
    return { kept };
  },

  /** Turn it off: 2045 comes back as it was, and the GM's 2070 edits wait for next time. */
  async disable() {
    guard();
    const stored = setting(RECORD);
    if (!stored?.on) return { kept: [] };
    const now = readState();
    const { state, carried, kept } = leave(now, stored.record);
    await writeState(state, now);
    // A feed nobody had saved goes back to Style Over All's own, so its updates keep arriving.
    if (!stored.commentsWereStored && !kept.includes("comments")) await storedComments()?.delete();
    await game.settings.set(MODULE_ID, RECORD, { on: false, at: new Date().toISOString(), record: null, carried });
    return { kept };
  },

  /** The safety net: put back exactly what was there before, dropping every change made since. */
  async restoreBackup() {
    guard();
    const stored = setting(RECORD);
    if (!stored?.on) return;
    await writeState(stored.record.backup);
    if (!stored.commentsWereStored) await storedComments()?.delete();
    await game.settings.set(MODULE_ID, RECORD, { on: false, at: new Date().toISOString(), record: null, carried: stored.carried ?? {} });
  }
};
