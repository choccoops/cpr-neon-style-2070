import { MODULE_ID, TEMPLATE_PATH } from "./constants.js";
import { Mode2070 } from "./mode.js";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const L = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

/** The 2070 mode window: what it does, whether it's on, and one button to change that. */
export class Mode2070App extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "neon-style-2070-mode",
    classes: ["neon-style-2070"],
    window: { title: "NEONSTYLE.Mode.Title", icon: "fa-solid fa-city" },
    position: { width: 480, height: "auto" },
    actions: {
      enable: Mode2070App.#onEnable,
      disable: Mode2070App.#onDisable,
      restore: Mode2070App.#onRestore
    }
  };

  static PARTS = { main: { template: `${TEMPLATE_PATH}/mode.hbs` } };

  async _prepareContext() {
    const s = Mode2070.status();
    const total = (map, keys) => keys.reduce((n, k) => n + (map[k] ?? 0), 0);
    return {
      ...s,
      ready: Mode2070.ready,
      since: s.at ? new Date(s.at).toLocaleString(game.i18n.lang) : null,
      hiddenText: L("NEONSTYLE.Mode.HiddenCount", { count: total(s.hidden, ["factions", "districts", "gates", "brands"]) }),
      placedText: L("NEONSTYLE.Mode.PlacedCount", { factions: s.placed.factions ?? 0, districts: s.placed.districts ?? 0, venues: s.placed.gates ?? 0, brands: s.placed.brands ?? 0 }),
      carriedText: s.carried ? L("NEONSTYLE.Mode.Carried", { count: s.carried }) : null
    };
  }

  /** Run one change with the buttons locked, then say how it went. */
  async #run(work, done) {
    for (const b of this.element.querySelectorAll("button[data-action]")) b.disabled = true;
    try {
      const { kept = [] } = (await work()) ?? {};
      ui.notifications.info(L(done));
      if (kept.length) ui.notifications.warn(L("NEONSTYLE.Mode.Kept", { list: kept.slice(0, 8).join(", "), count: kept.length }), { permanent: true });
    } catch (err) {
      console.error(`${MODULE_ID} |`, err);
      ui.notifications.error(err.message);
    }
    return this.render();
  }

  static #onEnable() {
    return this.#run(() => Mode2070.enable(), "NEONSTYLE.Mode.DoneOn");
  }

  static #onDisable() {
    return this.#run(() => Mode2070.disable(), "NEONSTYLE.Mode.DoneOff");
  }

  static async #onRestore() {
    const yes = await DialogV2.confirm({
      window: { title: "NEONSTYLE.Mode.Restore" },
      content: `<p>${L("NEONSTYLE.Mode.RestoreConfirm")}</p>`,
      rejectClose: false
    });
    if (yes) return this.#run(() => Mode2070.restoreBackup(), "NEONSTYLE.Mode.DoneOff");
  }
}
