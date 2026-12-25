/**
 * 2070 mode, as plain data in and plain data out (no Foundry), so it can be tested.
 *
 * Style Over All keeps a world's own content in one overlay over its built-ins: an entry adds or edits, null hides.
 * Its pack import can add but can't hide, so this does both: it lifts 2045 out, puts 2070 in, and keeps a record that
 * lets `leave` put everything back, including edits the GM made to either side in the meantime.
 *
 * state:  { custom, shops, trends, uniforms, comments }   Style Over All's settings
 * record: what `enter` set aside; stored in our own world setting
 */
import { LEGACY_LINE } from "./constants.js";

const REGISTRIES = ["factions", "districts", "gates", "brands", "archetypes"];
const LISTS = ["shops", "trends", "uniforms"];
const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const copy = (v) => (v === undefined ? undefined : structuredClone(v));
const has = (o, k) => Object.prototype.hasOwnProperty.call(o ?? {}, k);

/** The street feed without its 2045 lines. A list is never emptied: a pool with nothing left in it stays as it was. */
export function dropLegacyLines(value) {
  if (Array.isArray(value)) {
    const kept = value.filter((v) => !LEGACY_LINE.test(typeof v === "string" ? v : v?.text ?? ""));
    return kept.length ? kept.map((v) => (isObj(v) ? { ...v } : v)) : copy(value);
  }
  if (isObj(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, dropLegacyLines(v)]));
  return value;
}

/**
 * Switch 2070 on.
 * @param {object} state
 * @param {object} ctx
 * @param {{ factions: string[], districts: string[], gates: string[], brands: string[] }} ctx.hide  built-in keys to hide
 * @param {string[]} ctx.builtins.<registry>   every built-in key (to tell an edit of a built-in from homebrew)
 * @param {object[]} ctx.packs                 our content packs
 * @param {string[]} ctx.legacyPacks           pack ids to set aside
 * @param {object} [ctx.carried]               the GM's own 2070 edits from the last time the mode was on
 * @returns {{ state: object, record: object, kept: string[] }} kept: entries of the GM's that won over ours
 */
export function enter(state, { hide, builtins, packs, legacyPacks = [], carried = {} }) {
  const out = copy(state);
  out.custom ??= {};
  const ours = new Set(packs.map((p) => p.id));
  const away = new Set([...ours, ...legacyPacks]);
  const record = { version: 1, releases: Object.fromEntries(packs.map((p) => [p.id, p.release])), backup: copy(state), aside: {}, lists: {}, packs: {}, placed: {}, hidden: {}, comments: null };
  const kept = [];

  for (const reg of REGISTRIES) {
    const map = (out.custom[reg] ??= {});
    const aside = (record.aside[reg] = {});
    // 2045 packs, and earlier imports of ours.
    for (const [key, entry] of Object.entries(map)) if (away.has(entry?._pack)) { aside[key] = entry; delete map[key]; }

    const placed = (record.placed[reg] = []);
    for (const pack of packs) {
      for (const [key, entry] of Object.entries(pack.custom?.[reg] ?? {})) {
        if (!isObj(entry)) continue;
        if (has(map, key) && !placed.includes(key)) {
          // The GM's edit of a 2045 built-in goes in the drawer with it. Their own homebrew stays, and wins.
          if (!builtins[reg]?.includes(key)) { kept.push(`${reg}.${key}`); continue; }
          aside[key] = map[key];
        }
        map[key] = { ...copy(entry), _pack: pack.id };
        if (!placed.includes(key)) placed.push(key);
      }
    }

    const hidden = (record.hidden[reg] = []);
    for (const key of hide[reg] ?? []) {
      if (placed.includes(key) || map[key] === null) continue;
      if (has(map, key)) aside[key] = map[key];
      map[key] = null;
      hidden.push(key);
    }
    for (const [key, entry] of Object.entries(carried?.[reg] ?? {})) if (placed.includes(key)) map[key] = copy(entry);
  }

  const meta = { ...(out.custom._packs ?? {}) };
  for (const id of away) if (meta[id]) { record.packs[id] = meta[id]; delete meta[id]; }
  for (const p of packs) meta[p.id] = { name: p.name, note: p.note ?? "", release: p.release ?? null, counts: countsOf(p) };
  out.custom._packs = meta;

  for (const list of LISTS) {
    const before = out[list] ?? [];
    record.lists[list] = before.map((entry, at) => ({ at, entry })).filter(({ entry }) => away.has(entry?._pack));
    const mine = before.filter((entry) => !away.has(entry?._pack));
    const add = [];
    for (const p of packs) for (const entry of p[list] ?? []) {
      if (mine.some((e) => e?.id === entry.id)) kept.push(`${list}.${entry.id}`);
      else add.push({ ...copy(entry), _pack: p.id });
    }
    out[list] = [...mine, ...add];
  }

  if (out.comments) out.comments = dropLegacyLines(out.comments);
  return { state: out, record, kept };
}

function countsOf(p) {
  const c = {};
  for (const r of REGISTRIES) c[r] = Object.keys(p.custom?.[r] ?? {}).length;
  for (const l of [...LISTS, "items"]) c[l] = (p[l] ?? []).length;
  return c;
}

/**
 * Switch 2070 off: take out what `enter` put in and put back what it set aside.
 * @returns {{ state: object, carried: object, kept: string[] }}
 *   carried: the GM's edits to 2070 entries, to bring back next time; kept: 2045 entries they changed meanwhile
 */
export function leave(state, record) {
  const out = copy(state);
  out.custom ??= {};
  const ours = new Set(Object.keys(record.releases));
  const carried = {};
  const kept = [];

  for (const reg of REGISTRIES) {
    const map = (out.custom[reg] ??= {});
    carried[reg] = {};
    for (const key of record.placed[reg] ?? []) {
      // Saving an entry in Style Over All drops the pack tag: that's how we know the GM changed it. Null is a change too.
      if (has(map, key) && !ours.has(map[key]?._pack)) carried[reg][key] = map[key];
      delete map[key];
    }
    for (const [key, entry] of Object.entries(map)) if (ours.has(entry?._pack)) delete map[key];
    for (const key of record.hidden[reg] ?? []) if (map[key] === null) delete map[key];
    for (const [key, entry] of Object.entries(record.aside[reg] ?? {})) {
      if (has(map, key)) kept.push(`${reg}.${key}`);
      else map[key] = copy(entry);
    }
    if (record.backup?.custom?.[reg] === undefined && !Object.keys(map).length) delete out.custom[reg];
  }

  const meta = { ...(out.custom._packs ?? {}) };
  for (const id of ours) delete meta[id];
  Object.assign(meta, copy(record.packs));
  if (record.backup?.custom?._packs === undefined && !Object.keys(meta).length) delete out.custom._packs;
  else out.custom._packs = meta;

  for (const list of LISTS) {
    const now = (out[list] ?? []).filter((entry) => !ours.has(entry?._pack));
    for (const { at, entry } of record.lists[list] ?? []) {
      if (now.some((e) => e?.id === entry.id)) kept.push(`${list}.${entry.id}`);
      else now.splice(Math.min(at, now.length), 0, copy(entry));
    }
    out[list] = now;
  }

  // The street feed goes back whole, unless the GM rewrote it while the mode was on.
  const before = record.backup?.comments;
  if (before && JSON.stringify(out.comments) === JSON.stringify(dropLegacyLines(before))) out.comments = copy(before);
  else if (before) kept.push("comments");
  return { state: out, carried, kept };
}

/** Update an active mode (a new release of ours, or changed options): off and on again, keeping the GM's edits. */
export function refresh(state, record, ctx) {
  const off = leave(state, record);
  const on = enter(off.state, { ...ctx, carried: mergeCarried(ctx.carried, off.carried) });
  return { ...on, kept: [...new Set([...off.kept, ...on.kept])] };
}

const mergeCarried = (a = {}, b = {}) => Object.fromEntries(REGISTRIES.map((r) => [r, { ...(a?.[r] ?? {}), ...(b?.[r] ?? {}) }]));

/** Which built-ins to hide, from the GM's options. */
export function hideList(builtins, { genericVenues = false, brands2045 = false, isGeneric = () => false, lasting = [] } = {}) {
  return {
    factions: builtins.factions,
    districts: builtins.districts,
    gates: genericVenues ? builtins.gates.filter((k) => !isGeneric(k)) : builtins.gates,
    brands: brands2045 ? [] : builtins.brands.filter((k) => !lasting.includes(k)),
    archetypes: []
  };
}
