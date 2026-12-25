export const MODULE_ID = "cpr-neon-style-2070";
export const SOA_ID = "night-city-style-over-all";
export const TEMPLATE_PATH = `modules/${MODULE_ID}/templates`;

/** Our hidden world setting: what 2070 mode set aside, and how to put it back. Null while the mode is off. */
export const RECORD = "modeRecord";

/** Style Over All's own world settings that 2070 mode writes (through its DataStore). */
export const SOA_SETTINGS = { custom: "customContent", shops: "shops", trends: "trends", uniforms: "uniforms", comments: "comments" };

/** Style Over All content packs that bring 2045 back in: set aside while the mode is on. */
export const LEGACY_PACKS = ["nc2045-public"];

/** Built-in labels that still trade in 2070. The others are 2045 houses with 2045 addresses. */
export const LASTING_BRANDS = ["kiroshi", "militech", "arasaka"];

/** Built-in venues that belong to no year: "Dive Bar", "Ripperdoc". Hidden by default, kept if the GM asks. */
export const isGenericVenue = (key) => key.startsWith("generic_");

/** Street-feed lines that name 2045 gangs, places or the date. */
export const LEGACY_LINE = /\b(2045|time of the red|nccs|iron sights|hot zone|exec zone|old japantown|reckoners?|inquisitors?|raffen|toecutters?|piranhas?|albino alligators?|eurotrashers?|bozos?)\b|_2045|reckoner_/i;
