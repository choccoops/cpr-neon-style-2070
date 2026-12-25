import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { ROOT, NCSOA_DIR, loadSoa } from "../tools/sources.mjs";

export { ROOT };
export const json = async (file) => JSON.parse(await readFile(path.join(ROOT, file), "utf8"));
export const content = () => json("content/night-city-2070.json");
export async function drops() {
  const files = (await readdir(path.join(ROOT, "drops-src"))).filter((f) => f.endsWith(".json")).sort();
  return Promise.all(files.map((f) => json(`drops-src/${f}`)));
}
/** Tests that need Style Over All's own code skip, saying so, when it isn't beside us. */
export const soa = NCSOA_DIR ? {} : { skip: "Night City: Style Over All not found (set NCSOA_DIR)" };
export const soaSeeds = async () => {
  const [f, d, g, b, constants] = await Promise.all(["config/factions", "config/districts", "config/scene-gates", "config/brands", "constants"].map((n) => loadSoa(`scripts/${n}.mjs`)));
  return { factions: f.default.FACTIONS, archetypes: f.default.FACTION_ARCHETYPES, districts: d.default, gates: g.default.gates, brands: b.default.BRANDS, constants };
};
