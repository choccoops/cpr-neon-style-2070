/**
 * Where the build finds the other modules. Each can be moved with an environment variable; by default they sit
 * beside this one, as they do in Foundry's Data/modules (or in reference/ in the project folder).
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const first = (env, options) => {
  const all = [process.env[env], ...options.map((o) => path.resolve(ROOT, o))].filter(Boolean);
  return all.find((p) => existsSync(path.join(p, "module.json"))) ?? null;
};

export const HUB_DIR = first("NEONHUB_DIR", ["../cpr-neon-hub", "../neonredlanding"]);
export const NCM_DIR = first("NCM_DIR", ["../cpr-neon-combat-manager", "../neoncombatmanager"]);
export const NCSOA_DIR = first("NCSOA_DIR", ["../night-city-style-over-all", "../../reference/night-city-style-over-all"]);

const need = (dir, name, env) => {
  if (!dir) throw new Error(`Can't find ${name}. Put it beside this module, or set ${env}.`);
  return dir;
};
const load = (dir, file) => import(pathToFileURL(path.join(dir, file)).href);

/** Neon Hub's fashion and faction data, and the Combat Manager's city map. Pure data modules: nothing runs Foundry. */
export async function loadOwn() {
  const hub = need(HUB_DIR, "Neon Hub", "NEONHUB_DIR");
  const ncm = need(NCM_DIR, "Neon Combat Manager", "NCM_DIR");
  const [fashion, cred, map] = await Promise.all([
    load(hub, "scripts/fashion/fashion-data.js"), load(hub, "scripts/cred/cred-data.js"), load(ncm, "scripts/hub/data.js")
  ]);
  return { fashion, factions: cred.DEFAULT_FACTIONS, city: map.NC2070 };
}

/** Load one of Style Over All's own files. */
export const loadSoa = (file) => load(need(NCSOA_DIR, "Night City: Style Over All", "NCSOA_DIR"), file);
