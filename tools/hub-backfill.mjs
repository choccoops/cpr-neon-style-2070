// Give Neon Hub's 92 fashion items the data Style Over All reads: slot, colors and faction.
//   node tools/hub-backfill.mjs            lists what would change and changes nothing
//   node tools/hub-backfill.mjs --write    edits <Neon Hub>/packs/_source/fashion-2070 in place
// Run it from Neon Hub's side of the work, then rebuild that module's packs. Everything else on an item is left alone,
// and a piece that already has Style Over All data keeps it. Region, layer and coverage come from the slot by default.
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { HUB_DIR } from "./sources.mjs";
import { HUB_TO_KEY } from "./content-lib.mjs";

const SOA = "night-city-style-over-all";
const HUB = "cpr-neon-hub";
/** Points a marked piece carries when the table below doesn't say. The same middle grade the drops use. */
const DEFAULT_POINTS = 40;

/** Item name: [slot, main color, accent, faction points if not the default]. */
export const PIECES = {
  "Aldecaldo Clan Ring": ["ring", "#8c8c8c", "#b8472a"],
  "Aldecaldo Family Jacket": ["jacket", "#8a6a45", "#b8472a", { aldecaldos: 55 }],
  "Animated Iris Lenses": ["contacts", "#7b2cbf", "#38bdf8"],
  "Arasaka Staff Shirt": ["shirt", "#f2f2f2", "#c8102e"],
  "Arasaka Staff Suit Jacket": ["jacket", "#111111", "#c8102e", { arasaka: 55 }],
  "Asymmetric Fedora": ["hat", "#2a2622", "#c7a24a"],
  "Bespoke Jewelry": ["necklace", "#e8eaed", "#c7a24a"],
  "Biotechnica Field Coat": ["coat", "#e8eaed", "#3fae5a", { biotechnica: 55 }],
  "Black Dog Field Jacket": ["jacket", "#4b5340", "#111111", { barghest: 55 }],
  "Bone-Paint Riding Jacket": ["jacket", "#111111", "#e6e6e6", { badlands_wraiths: 55 }],
  "Chrome-Trim Bomber": ["jacket", "#ff2a6d", "#c0c4c8"],
  "Clear Field Lenses": ["contacts", "#e5e7eb", "#38bdf8"],
  "Colors Tank": ["undershirt", "#111111", "#8c1c13"],
  "Couture Frames": ["glasses", "#111111", "#c7a24a"],
  "Couture Trousers": ["pants", "#f4f1ea", "#0f1430"],
  "Cracked Mirrorshades": ["mirrorshades", "#8c8c8c", "#1a1a1a"],
  "Crew Chain": ["chain", "#c0c4c8", "#111111"],
  "Crew Glasses": ["glasses", "#8c1c13", "#111111"],
  "Crew Joggers": ["pants", "#111111", "#8c1c13"],
  "Crew Shades": ["mirrorshades", "#8c1c13", "#111111"],
  "Crew Snapback": ["hat", "#111111", "#8c1c13"],
  "Crew-Color Lenses": ["contacts", "#8c1c13", "#111111"],
  "Cut-Flag NUSA Fatigues": ["shirt", "#4b5340", "#6b7050"],
  "Designer Bodysuit": ["shirt", "#0f1430", "#c7a24a"], // sold and worn as a top (500eb), so it's read as one
  "Designer Headpiece": ["hat", "#c7a24a", "#f4f1ea"],
  "Designer Iris Lenses": ["contacts", "#c7a24a", "#0f1430"],
  "Dust Goggles": ["mirrorshades", "#6b4a2f", "#e0a030"],
  "Embroidered Saints Shirt": ["shirt", "#8e1b3a", "#d4a53a"],
  "Etched-Plate Vest": ["vest", "#8c8c8c", "#cc0000", { maelstrom: 55 }],
  "Family Road Jacket": ["jacket", "#6b4a2f", "#8a6a45"],
  "Family Tokens": ["necklace", "#8c8c8c", "#8a6a45"],
  "Found-Object Charms": ["charm", "#8c8c8c", "#8a4b2a"],
  "Frameless Specs": ["glasses", "#e5e7eb", "#9aa0a6"],
  "Glare Lenses": ["contacts", "#6b4a2f", "#e0a030"],
  "Glitter Lenses": ["contacts", "#ff8ad8", "#f2f2f2"],
  "Glow-Stitch Jeans": ["pants", "#1f3a93", "#05d9e8"],
  "Gradient Aviators": ["mirrorshades", "#d4a53a", "#f2f2f2"],
  "Heart-Frame Glasses": ["glasses", "#ff5fa2", "#f2f2f2"],
  "Holo-Print Tee": ["shirt", "#05d9e8", "#ffe14d"],
  "Kang Tao Liaison Coat": ["coat", "#0b6e4f", "#d4a53a", { kang_tao: 55 }],
  "Kimen-Gumi Oni Mask": ["mask", "#c8102e", "#111111", { kimen_gumi: 55, tyger_claws: 20 }],
  "Knit Watch Cap": ["hat", "#3a4252", "#1a1a1a"],
  "Label Mirrorshades": ["mirrorshades", "#111111", "#e5e7eb"],
  "Label Overcoat": ["coat", "#2a2622", "#c7a24a"],
  "Lazarus Contractor Jacket": ["jacket", "#9aa0a6", "#2b2f36"],
  "Light-Up Platforms": ["shoes", "#f2f2f2", "#ff2a6d"],
  "Lizzie's Patch Punk Jacket": ["jacket", "#111111", "#ff3fa4", { the_mox: 55 }],
  "Mandarin-Collar Silk Shirt": ["shirt", "#7b2cbf", "#05d9e8"],
  "Militech Duty Top": ["undershirt", "#4b5340", "#1c1f26"],
  "Militech Field Jacket": ["jacket", "#4b5340", "#d6b35a", { militech: 55 }],
  "Mirror-Finish Loafers": ["shoes", "#c0c4c8", "#111111"],
  "Mismatched Cargo Pants": ["pants", "#6b7050", "#6b4a2f"],
  "NCPD Duty Jacket": ["jacket", "#1f3a93", "#d1d5db", { ncpd: 55 }],
  "NCPD Uniform Shirt": ["shirt", "#1f3a93", "#d1d5db"],
  "Neon Tyger Jacket": ["jacket", "#111111", "#ff0033", { tyger_claws: 55 }],
  "Neon Wraparounds": ["mirrorshades", "#1a1a1a", "#05d9e8"],
  "Neon-Lined Duster": ["coat", "#111111", "#ff2a6d"],
  "Night Corp Blazer": ["jacket", "#1b2a6b", "#9fb4ff"],
  "Novelty Beanie": ["hat", "#ffe14d", "#ff2a6d"],
  "Old Glory Bandana": ["hat", "#b22234", "#3c3b6e"],
  "Pack Gym Tank": ["undershirt", "#6b3f1d", "#1a1a1a"],
  "Pack-Name Chain": ["chain", "#c9a26b", "#1a1a1a"],
  "Patched Colors Jacket": ["jacket", "#111111", "#8c1c13"],
  "Patched Thermal Layers": ["undershirt", "#9aa0a6", "#6b5b45"],
  "Peaked Cap": ["hat", "#1c1f26", "#9aa0a6"],
  "Petrochem Hi-Vis Overcoat": ["coat", "#e07b00", "#f2f2f2", { petrochem: 55 }],
  "Plain Shirt with a Veve Inside": ["shirt", "#1f3d36", "#c9b48a", { voodoo_boys: 20 }],
  "Plastic Bling": ["chain", "#ffe14d", "#ff2a6d"],
  "Polarized Road Glasses": ["glasses", "#6b4a2f", "#1a1a1a"],
  "Polished Duty Boots": ["boots", "#111111", "#3a4252"],
  "Pressed Utility Trousers": ["pants", "#3a4252", "#1c1f26"],
  "Red-Optic Visor": ["mirrorshades", "#cc0000", "#1a1a1a"],
  "Reinforced Riding Pants": ["pants", "#2a2622", "#8a6a45"],
  "Retro-Futurist Frames": ["glasses", "#f2f2f2", "#e07b00"],
  "Road-Worn Work Shirt": ["shirt", "#8a6a45", "#c9b48a"],
  "Runway Boots": ["boots", "#f4f1ea", "#111111"],
  "Santa Muerte Gold Chain": ["necklace", "#d4a53a", "#f2f2f2"],
  "Secondhand Tinted Lenses": ["contacts", "#6b7050", "#8c8c8c"],
  "Service Pin & Signet": ["pin", "#c0c4c8", "#1c1f26"],
  "Smart-Metal Cuffs": ["wristband", "#c0c4c8", "#d4a53a"],
  "Steel-Toe Riding Boots": ["boots", "#2a2622", "#8c8c8c"],
  "Street Kicks": ["shoes", "#111111", "#8c1c13"],
  "Structured Command Coat": ["coat", "#1c1f26", "#9aa0a6"],
  "Tactical-Cut Shirt": ["shirt", "#3a4252", "#1c1f26"],
  "Tailored Iridescent Slacks": ["pants", "#1b2a6b", "#7b2cbf"],
  "Taped Sneakers": ["shoes", "#9aa0a6", "#c0c4c8"],
  "Taped-Up Specs": ["glasses", "#1a1a1a", "#e6e6e6"],
  "Tarp Poncho": ["cloak", "#6b6f73", "#4b5340"],
  "Unit-Patch Surplus Jacket": ["jacket", "#6b7050", "#b22234", { sixth_street: 55 }],
  "Very Good Boots": ["boots", "#111111", "#ff3fa4"],
  "Visor Shades": ["mirrorshades", "#111111", "#3a4252"],
  "Wide-Brim Road Hat": ["hat", "#8a6a45", "#2a2622"]
};

/** The Style Over All data for one Hub item; null when the table has no row for it. */
export function styleDataFor(item) {
  const row = PIECES[item.name];
  if (!row) return null;
  const [scSlot, primary, accent, points] = row;
  const hubFaction = item.flags?.[HUB]?.fashion?.faction;
  if (hubFaction && !HUB_TO_KEY[hubFaction]) throw new Error(`${item.name}: Hub faction ${hubFaction} isn't mapped`);
  const faction = points ?? (hubFaction ? { [HUB_TO_KEY[hubFaction]]: DEFAULT_POINTS } : null);
  return { schema: 3, _source: "pack", scSlot, colors: { primary, accent }, ...(faction ? { faction } : {}) };
}

export async function hubItems() {
  const dir = path.join(HUB_DIR, "packs/_source/fashion-2070");
  const out = [];
  for (const file of (await readdir(dir)).filter((f) => f.endsWith(".json")).sort()) {
    const text = await readFile(path.join(dir, file), "utf8");
    const item = JSON.parse(text);
    if (item.type === "clothing") out.push({ file: path.join(dir, file), text, item });
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const write = process.argv.includes("--write");
  let changed = 0;
  for (const { file, text, item } of await hubItems()) {
    const styleData = styleDataFor(item);
    if (!styleData) { console.error(`no row for "${item.name}"`); process.exitCode = 1; continue; }
    if (item.flags?.[SOA]?.styleData) continue;
    item.flags = { ...item.flags, [SOA]: { styleData } };
    changed++;
    if (write) await writeFile(file, JSON.stringify(item, null, 2) + (text.endsWith("\n") ? "\n" : ""));
    else console.log(`${item.name}: ${styleData.scSlot}${styleData.faction ? ` ${JSON.stringify(styleData.faction)}` : ""}`);
  }
  console.log(write ? `${changed} items updated` : `${changed} items would change (nothing written; add --write)`);
}
