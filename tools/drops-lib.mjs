/**
 * Builds our clothing drops with Style Over All's own drop library (its tools/drops/drop-lib.mjs, MIT), then makes
 * them ours: that library has its add-on's module id written into icon paths and roll tables, so those are rewritten
 * here, each item gets Neon Hub's 2070 style flag, and the tables are the design's, not one line per item.
 *
 * Extra fields our sources carry, which Style Over All's checker ignores:
 *   item.style2070   the 2070 style (Neon Hub's key); item.style is its classic heir
 *   item.hubFaction  Neon Hub's faction id, where Hub has that faction
 *   drop.table2070   { name, formula, description, results: [{ range, key | text, note }] }
 */
import { loadSoa } from "./sources.mjs";

export const MODULE_ID = "cpr-neon-style-2070";
export const HUB_ID = "cpr-neon-hub";
export const ITEMS_PACK = "clothing-drops-2070";
export const TABLES_PACK = "clothing-tables-2070";
export const SOURCE_BOOK = "Style Over All in 2070";

const stamp = (doc, key) => ({ ...doc, _key: key });

/**
 * @param {object} drop       a drop source
 * @param {object} opts
 * @param {(kind: string) => string} opts.iconSvg  reads a garment icon of Style Over All's
 * @param {object} opts.knownBrands  brands that exist outside the drop
 * @param {object} opts.factions     factions the drop may name
 */
export async function buildOurDrop(drop, { iconSvg, knownBrands = {}, factions = {}, sort = 0 }) {
  const lib = await loadSoa("tools/drops/drop-lib.mjs");
  const check = lib.validateDrop(drop, { knownBrands });
  if (!check.ok) return { check };
  const built = lib.buildDrop(drop, { iconSvg, knownBrands, sort });
  const packCheck = lib.checkContentPack(built.contentPack, factions);

  const iconPath = (key) => `modules/${MODULE_ID}/ncsoa-icons/${drop.id}/${key}.svg`;
  const byKey = {};
  const items = built.items.map((doc, i) => {
    const src = drop.items[i];
    byKey[src.key] = {
      ...doc,
      img: iconPath(src.key),
      system: { ...doc.system, sources: [{ book: SOURCE_BOOK, page: 0 }] }, // RED 0.93 keeps a list of sources
      flags: { ...doc.flags, [HUB_ID]: { fashion: { style: src.style2070, ...(src.hubFaction ? { faction: src.hubFaction } : {}) } } }
    };
    return byKey[src.key];
  });

  const t = drop.table2070;
  const tableId = built.table._id;
  const table = {
    ...built.table,
    name: t.name, description: `<p>${t.description}</p>`, formula: t.formula, img: "icons/svg/d20-black.svg",
    results: t.results.map((r) => {
      const item = r.key ? byKey[r.key] : null;
      if (r.key && !item) throw new Error(`${drop.id}: table result names an unknown piece "${r.key}"`);
      const _id = lib.stableId(drop.id, "table2070", String(r.range[0]));
      // Foundry V13's shape: a document result carries a uuid; a text result carries its text in the description.
      return stamp({
        _id, type: item ? "document" : "text", name: item?.name ?? "", img: item?.img ?? "icons/svg/d20-black.svg",
        description: item ? (r.note ?? "") : r.text,
        ...(item ? { documentUuid: `Compendium.${MODULE_ID}.${ITEMS_PACK}.Item.${item._id}` } : {}),
        weight: r.range[1] - r.range[0] + 1, range: r.range, drawn: false, flags: {}
      }, `!tables.results!${tableId}.${_id}`);
    })
  };
  return {
    check: { ...check, warnings: [...check.warnings, ...packCheck.warnings], ok: packCheck.ok, errors: packCheck.errors },
    folder: built.folder, items, table, icons: built.icons, contentPack: built.contentPack,
    offer: { id: drop.id, name: drop.name, release: drop.release, note: drop.note, file: `content/${drop.id}.json`, icon: "fa-shirt" }
  };
}
