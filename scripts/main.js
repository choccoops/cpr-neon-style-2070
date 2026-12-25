import { MODULE_ID, SOA_ID, RECORD } from "./constants.js";
import { PACKS } from "./packs.js";
import { Mode2070 } from "./mode.js";
import { Mode2070App } from "./mode-app.js";

Hooks.once("init", () => {
  const world = (key, data) => game.settings.register(MODULE_ID, key, { scope: "world", ...data });
  world(RECORD, { config: false, type: Object, default: {} });
  world("offered", { config: false, type: Boolean, default: false });

  game.settings.registerMenu(MODULE_ID, "mode", {
    name: "NEONSTYLE.Settings.Mode.Name",
    label: "NEONSTYLE.Settings.Mode.Label",
    hint: "NEONSTYLE.Settings.Mode.Hint",
    icon: "fa-solid fa-city",
    type: Mode2070App,
    restricted: true
  });
  world("keepGenericVenues", {
    name: "NEONSTYLE.Settings.KeepGenericVenues.Name",
    hint: "NEONSTYLE.Settings.KeepGenericVenues.Hint",
    config: true, type: Boolean, default: false
  });
  world("keep2045Brands", {
    name: "NEONSTYLE.Settings.Keep2045Brands.Name",
    hint: "NEONSTYLE.Settings.Keep2045Brands.Hint",
    config: true, type: Boolean, default: false
  });

  game.modules.get(MODULE_ID).api = {
    status: () => Mode2070.status(),
    enable: () => Mode2070.enable(),
    disable: () => Mode2070.disable(),
    restoreBackup: () => Mode2070.restoreBackup(),
    openMode: () => new Mode2070App().render({ force: true })
  };
});

// List our packs in Style Over All's Config Data tab too, for a GM who wants 2070 beside 2045 instead of in its place.
Hooks.once("styleCheckerRegisterPacks", (api) => {
  for (const p of PACKS) api.registerContentPack({ ...p, module: MODULE_ID });
});

// Tell the GM once that the mode exists. Never switch a world over unasked.
Hooks.once("ready", async () => {
  if (game.user !== game.users.activeGM || !game.modules.get(SOA_ID)?.active) return;
  const { on, stale } = Mode2070.status();
  if (stale) ui.notifications.info("NEONSTYLE.Mode.Stale", { localize: true });
  else if (!on && !game.settings.get(MODULE_ID, "offered")) {
    ui.notifications.info("NEONSTYLE.Mode.Offer", { localize: true, permanent: true });
    await game.settings.set(MODULE_ID, "offered", true);
  }
});
