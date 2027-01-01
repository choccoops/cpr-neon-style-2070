# Neon Style 2070: Style Over All in the Free City

Brings **Night City: Style Over All** into the 2070 setting. Style Over All reads what a character is wearing:
whether it fits the district, whose colors it is, whether the door will open. Out of the box it knows the Night City
of 2045. This module teaches it 2070.

Unofficial fan content, made for a private campaign.

| Requirement | Version |
| --- | --- |
| Foundry VTT | V13 |
| Cyberpunk RED - CORE | 0.93 (built against 0.93.2 source) |
| Night City: Style Over All | 0.2.0 or later (built against 0.2.3) |

Neon Hub, Neon Market and Neon Combat Manager are recommended, not required.

## What's in it

- **Content:** 42 factions and crews, 20 districts, 43 venues with door rules, 6 labels.
- **Clothing Drops 2070** (compendium): 67 pieces, in *Loudmouth: Rooftop Season* (9) and *Free City Basics 2070* (58).
- **Clothing Drop Tables 2070** (compendium): *What's left on the rack* and *What's in the bag?*
- **Style Over All in 2070** (compendium): the rulebook supplement as a journal.
- 9 shops, 4 uniforms and 2 trends for Style Over All's own shop and trend screens (trends start switched off).

## Set up (GM)

1. Unzip into `Data/modules/cpr-neon-style-2070/` and enable the module.
2. Open *Configure Settings*, find **Neon Style 2070**, and click **Open 2070 mode**.
3. Click **Go to 2070**.

### 2070 mode

Turning it on:

- hides Style Over All's built-in 2045 factions, districts, venues and labels,
- sets its *Streets of 2045* pack aside, if you imported it,
- takes the lines that name 2045 out of the street feed,
- brings in this module's content and both drops.

Factions and districts you made yourself are never touched. If one of yours shares a key with one of ours, yours wins
and the window says so.

**Back to 2045** puts everything back as it was. Changes you made to 2070 entries are kept and return when you turn the
mode on again. **Restore backup** is the safety net: it restores the exact settings from before, and drops anything
changed since.

Two settings soften it: *Keep generic venues* and *Keep 2045 labels*. After changing one while the mode is on, open the
window and press **Update**. Press it after updating the module too.

If you'd rather have 2070 beside 2045 than instead of it, leave the mode off and import the three packs from Style Over
All's *Config Data* tab.

## Which module does what

Style Over All reads the clothes: +1 to Conversation, Persuasion, Bribery and Trading when a look fits, and an Acting
roll for disguises. Neon Hub keeps the consequences: Street Cred, Standing, Heat and shopping. From Neon
Hub 1.44.0 the two share a table: with Style Over All active, Hub shows its +1 instead of its own district bonus and
leaves disguises to it. With an older Hub, use one module's bonus or the other's, not both.

Every piece carries both modules' data, so it works in Hub's Fashion window as well.

## Prices

From the Item Compendium's 2070 table. Accessories (gloves, scarves, belts, patches, masks) cost the style's Hats price.
One-piece garments cost its Top plus its Bottoms.

## For macros

```js
const { api } = game.modules.get("cpr-neon-style-2070");
api.openMode();              // the window
api.status();                // { on, stale, at, hidden, placed, carried }
await api.enable();          // GM only
await api.disable();
await api.restoreBackup();
```

## Building

Needs Node 22 and, beside this folder, `neonredlanding`, `neoncombatmanager` and a copy of Style Over All's source
(paths can be set with `NEONHUB_DIR`, `NCM_DIR` and `NCSOA_DIR`).

| Command | What it does |
| --- | --- |
| `npm run gen:content` | Rebuilds `content/night-city-2070.json` from Hub, the Combat Manager and `tools/mapping.mjs` |
| `npm run build:drops` | Checks `drops-src/` with Style Over All's checker, builds items, tables, icons and content |
| `npm run gen:journal` | Turns the rulebook supplement into the journal |
| `npm run build:packs` | Compiles `packs/_source` (needs `npm ci`) |
| `node tools/hub-backfill.mjs` | Lists the style data Neon Hub's own 92 pieces need; `--write` adds it to Hub's source |
| `npm test`, `npm run check` | Tests and release checks. `tests/upstream.test.mjs` starts Style Over All itself on a stand-in for Foundry and feeds it everything here |

Colors, rivals, door rules and district text are in `tools/mapping.mjs`. Never change a piece's `key` in `drops-src/`:
its item id is made from it.

## License

The code is MIT. Names from Cyberpunk, Cyberpunk RED and Cyberpunk 2077 belong to their owners and aren't covered: see
[LICENSE](LICENSE).
