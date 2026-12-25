/** Builds the 2070 content pack from the mapping, Neon Hub's data and the Combat Manager's map. Pure. */
import {
  S, SHARES, SHARE_SCALE, LIKE_SCALE, FACTIONS, ARCHETYPE_TEXT, NORMS, DISTRICTS, NEUTRAL, PARIAH, VENUES, BRANDS
} from "./mapping.mjs";

export const PACK_ID = "night-city-2070";
const round = (n) => Math.round(n * 1000) / 1000;
const uniq = (list) => [...new Set(list)];

/** Neon Hub faction id → Style Over All key. */
export const HUB_TO_KEY = Object.fromEntries(Object.entries(FACTIONS).filter(([, f]) => f.hub).map(([k, f]) => [f.hub, k]));

/** A faction's 2070 style shares: Hub's if it has a look for them, else from the order the mapping lists them. */
export function sharesOf(f, fashion) {
  const hub = f.hub ? fashion.FACTION_LOOKS[f.hub]?.styles : null;
  return hub ?? Object.fromEntries(f.styles.map((s, i) => [S[s], SHARES[f.styles.length][i]]));
}

function buildFactions({ fashion, factions }) {
  const hubById = Object.fromEntries(factions.map((f) => [f.id, f]));
  const out = {};
  for (const [key, f] of Object.entries(FACTIONS)) {
    const styleModifiers = {};
    for (const [style, share] of Object.entries(sharesOf(f, fashion))) styleModifiers[fashion.CLASSIC[style]] = round(share * SHARE_SCALE);
    const hubRivals = (hubById[f.hub]?.rivals ?? []).map((id) => HUB_TO_KEY[id] ?? `?${id}`);
    out[key] = {
      label: f.label,
      archetype: f.archetype,
      rivals: uniq([...hubRivals, ...(f.rivals ?? [])]),
      allies: uniq(f.allies ?? []),
      styleModifiers,
      ...(f.chrome ? { chromeOverride: f.chrome } : {}),
      disguiseDifficulty: f.dd,
      palette: f.palette,
      identifiers: f.look,
      description: f.description,
      signature: {
        motifs: f.sign.motifs ?? [],
        pieces: f.sign.pieces ?? [],
        brands: f.sign.brands ?? [],
        chrome: f.sign.chrome ?? [],
        notes: f.proposed ? "Colours are this pack's proposal; the books don't give them." : ""
      },
      homebrew: true
    };
  }
  return out;
}

function buildDistricts({ fashion, city }, factions) {
  const out = {};
  const badlands = Object.fromEntries(city.outside.map((o) => [o.name, o]));
  for (const [id, m] of Object.entries(DISTRICTS)) {
    const hub = fashion.district(id) ?? (m.from ? { ...fashion.district(m.from), controllers: m.controllers } : null);
    if (!hub) throw new Error(`Neon Hub has no district "${id}"`);
    const tz = city.districts.find((d) => d.code === m.ncm) ?? badlands[m.ncm];
    if (!tz) throw new Error(`The Combat Manager has no district "${m.ncm}" (${id})`);
    const modifiers = {};
    for (const [classic, style] of Object.entries(fashion.FOLD)) modifiers[classic] = (hub.likes[style] ?? 0) * LIKE_SCALE;
    const controlling = uniq([...hub.controllers.map((c) => HUB_TO_KEY[c] ?? `?${c}`), ...(m.controlling ?? [])]);
    const friendly = uniq([
      ...controlling.flatMap((k) => factions[k]?.allies ?? []), ...(m.friendly ?? []),
      ...(NEUTRAL.notIn.includes(hub.zone) ? [] : [NEUTRAL.faction])
    ]).filter((k) => !controlling.includes(k));
    // A rival of the people who run the place is unwelcome, unless they share the turf or are somebody's friend there.
    const hostile = uniq([...controlling.flatMap((k) => factions[k]?.rivals ?? []), PARIAH])
      .filter((k) => !controlling.includes(k) && !friendly.includes(k));
    const rules = fashion.rulesOf(hub);
    const exceptions = [];
    if (hub.arms && rules.arms === "discreet" && fashion.ZONES[hub.zone].arms === "forbidden") exceptions.push("Exception here: a discreet weapon is overlooked.");
    if (hub.chrome && hub.chrome !== fashion.ZONES[hub.zone].chrome) exceptions.push("Exception here: nobody minds whether your chrome shows.");
    out[m.key] = {
      name: m.from ? tz.name : hub.name,
      type: m.type,
      ...(m.register != null ? { register: m.register } : {}),
      factions: { controlling, friendly, hostile },
      modifiers,
      flavorText: { good: m.good, bad: m.bad },
      palette: m.palette,
      statModifiers: { repWeight: 1, coolWeight: 1, groomingWeight: 1 },
      securityCode: { level: tz.sc, responder: tz.provider, intensity: tz.intensity },
      streetRules: [...NORMS[hub.zone], ...exceptions],
      homebrew: true
    };
  }
  return out;
}

const CHROME = { any: null, tolerated: "tolerated", preferred: "preferred", required: "required", hidden: "banned" };
/** visible, concealed, and what to tell the GM. */
const WEAPONS = {
  tolerated: ["tolerated", "allowed", "Weapons are fine."],
  holstered: ["tolerated", "allowed", "Weapons stay holstered."],
  discreet: ["banned", "allowed", "Keep weapons out of sight."],
  checked: ["banned", "tolerated", "Weapons are checked at the door."],
  banned: ["banned", "banned", "No weapons."]
};

function buildVenues({ fashion, city }) {
  const districtByCode = Object.fromEntries(Object.values(DISTRICTS).map((d) => [d.ncm, d.key]));
  const out = {};
  for (const [key, v] of Object.entries(VENUES)) {
    const place = typeof v.at === "number" ? city.places.find((p) => p.n === v.at) : null;
    if (typeof v.at === "number" && !place) throw new Error(`The Combat Manager has no map place ${v.at} (${v.name})`);
    const district = v.district ?? (place ? districtByCode[place.district] : v.at);
    const [visible, concealed, note] = WEAPONS[v.weapons];
    const sc = place?.sc ?? city.districts.find((d) => districtByCode[d.code] === district)?.sc ?? null;
    out[key] = {
      name: v.name,
      icon: v.icon,
      description: place?.text ?? "Barriers, floodlights and a very slow queue.",
      district,
      criteria: {
        minStyleScore: null, maxStyleScore: null, minTier: null,
        requiredStyles: [], bannedStyles: (v.banned ?? []).map((s) => fashion.CLASSIC[S[s]]),
        factionCheck: v.mustRead ?? null, hostileFactions: v.hostile ?? [], hostileTypes: [],
        visibleChromePolicy: CHROME[v.chrome], visibleWeaponsPolicy: visible, concealedWeaponsPolicy: concealed,
        minVisibleChrome: null, maxVisibleChrome: null,
        dressCode: v.code, ...(v.formality != null ? { formality: v.formality } : {}),
        ...(v.likes ? { likesVibe: v.likes } : {}), ...(v.dislikes ? { dislikesVibe: v.dislikes } : {}),
        minCool: null, minRep: v.minRep ?? null, maxRep: null, minGrooming: null, minWS: null,
        notes: [sc != null ? `Security Code ${sc}.` : "", place?.guard ? `Guards: ${place.guard}.` : "", note,
          v.watch ? `Staff or regulars notice signs of: ${v.watch.map((k) => FACTIONS[k].label).join(", ")}.` : ""].filter(Boolean).join(" ")
      },
      homebrew: true
    };
  }
  return out;
}

function buildBrands({ fashion }) {
  return Object.fromEntries(Object.entries(BRANDS).map(([key, b]) => [key, {
    label: b.label, tier: b.tier,
    styleAffinity: Object.fromEntries(Object.entries(b.styles).map(([s, n]) => [fashion.CLASSIC[S[s]], n])),
    districtAffinity: b.districts ?? {},
    heatProfile: b.heat ?? 2,
    recognition: b.recognition ?? "known",
    counterfeit: { exists: Boolean(b.fakes?.length), replicaTiers: b.fakes ?? [] },
    vibe: b.vibe, motto: "", lore: b.lore, signaturePieces: [], homebrew: true
  }]));
}

/** The whole pack. `own` is what tools/sources.mjs loadOwn() returns. */
export function buildContent(own, { release }) {
  const factions = buildFactions(own);
  return {
    format: "ncsoa-content-pack",
    version: 1,
    id: PACK_ID,
    name: "Night City 2070",
    release,
    note: "The Free City's gangs, crews, corporations, districts and doors. Unofficial fan content for a private campaign.",
    custom: {
      factions,
      districts: buildDistricts(own, factions),
      gates: buildVenues(own),
      brands: buildBrands(own),
      archetypes: Object.fromEntries(Object.entries(ARCHETYPE_TEXT).map(([k, description]) => [k, { description }]))
    },
    shops: [], trends: [], uniforms: [], items: []
  };
}
