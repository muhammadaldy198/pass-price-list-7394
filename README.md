# When the Mountain Calls: The ASCII Roguelike

[![bounty](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounties/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/muhammadaldy198/pass-price-list-7394/rank.svg)](https://make.fun/bounties/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/muhammadaldy198/pass-price-list-7394/reward.svg)](https://make.fun/bounties/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

Entry for the make.fun bounty [When the Mountain Calls: The ASCII Roguelike](https://make.fun/bounties/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890).

A turn-based ASCII roguelike set on a seeded mountain pass. Every move has a price, and the game shows the price before you pay it.

## How to play

Open `game/index.html` through any static server (`npx serve game` or similar) in desktop Chrome. Nothing loads from the network.

- `WASD` / arrows: move one tile, one turn. Walk into a beast to duel it.
- `1`-`4`: play a duel row. `TAB` swaps row 4 between the gear verbs you own.
- `.`: wait (+2 STA, +1 HP when no beast is near).
- `R`: restart this seed. `N`: new seed. `?seed=N` in the URL picks a seed (default 1844).
- Mouse: click a duel row, or a tile next to you.

You start in region 1, the meadow. The seed's single quest sits in region 7, 8 or 9, and the TRUE CLUE in the quest strip names the region. Finish the quest, then walk back out through the region 1 exit.

## Systems

- **The pass**: nine regions in a chain, meadow first, summit last, with the seven between shuffled per seed (pinewood, scree, glacier, cave, ridge, pools, ashfield). Each region is a 16x11 grid where every cell has a glyph: contour marks by height (`. : / \ ^ A`), pines `T`, rock `#`, ice `=`, scree `%`, brush `"`, springs `~`, drops `v`, and a winding trail from the west exit to the east exit.
- **Quest**: one per seed: recover a relic guarded by a warden, break a curse totem, or drive out the Grey Maw. The clue is always true.
- **Gear gates**: ICE AXE opens the CLIFF BAND, CRAMPONS the ICEFALL, ROPE the CHASM, LANTERN the DARK DROP, CLOAK the ASH STORM. Each gate is a wall across its region with one free opening for the gear holder and one ALT ledge that anyone can cross for a fixed price, such as `ALT FREE-CLIMB: -5 HP`. Gear lies in side pockets of earlier regions. You decide whether the detour is worth it or whether you pay the price later.
- **Duels**: the heart of the game. Each beast has an intent cycle (POUNCE then MAUL, SPIT then BITE, CHARGE then GRAZE...). The duel panel shows INTENT and THEN, and four rows with the exact DEAL, TAKE and STA of each card:
  1. CUT: big damage, but you take the full hit unless it kills first.
  2. BRACE-STEP: small damage, -2 to the hit, +2 STA, and a step to safer ground (brush halves spit, ice makes you slip).
  3. SHOVE: tiny damage, but the beast moves one tile and the terrain decides the rest: ice slides it out of reach (+2 per tile), scree tumbles it (+3, no attack), a drop kills it with no loot, rock slams it (+2), brush halves its hit.
  4. The gear verb: ANCHOR (axe, -3 hit, no knock), KICK (crampons, shove +3, no slip), LASSO (rope, cancels the intent), FLARE (lantern, blinds), VANISH (cloak, leave the duel and lose the loot). With no gear the row is FEINT, which dodges a heavy intent and is punished by a light one.
  The panel numbers come from `resolveCard()` in `combat.js`, the same function that plays the turn. In the dark cave without a lantern the intent shows as `???`.
- **Return**: the quest triggers an avalanche. One trail column becomes rubble (`### SEALED`, red X on the region strip), a green `^ NEW ROUTE` opens around it, every beast between you and the trailhead is ENRAGED (+4 HP, FRENZY intent), and fresh ones arrive. The objective becomes "reach the REGION 1 exit".
- **Outcome**: death (HP 0) ends the run. Either way the outcome screen shows VICTORY or DEATH over an ASCII mountain, with a run report: seed, quest, regions, turns, kills, gear, gates crossed by gear or by ALT, cards played and the route.

## Tests

`node test_game.mjs` checks the rules in Node, with no browser. The last run printed:

- determinism: the same seed gives the same pass and the same bot run
- 200 seeds: nine chained regions, each crossable; 1000 gates, each with an ALT route and its gear in an earlier region that can be reached without gear
- 200 seeds: exactly one quest in region 7-9 with a true clue (relic 59, curse 70, beast 71)
- forecast == resolver: 21,498 beast x card x terrain outcomes, plus 160 game-loop plays that match their panel row
- no dominant card: each of the four rows is strictly the best-priced card in some sampled duel (CUT 1190, BRACE-STEP 1559, SHOVE 804, row 4 368)
- return phase: 200 seeds seal the old trail, open a crossable new route and enrage beasts
- death ends the run with a DEATH outcome
- the scripted bot wins seed 1844 (344 turns, all nine regions and back) and 83 of 100 other seeds

## Files

| file | job |
| --- | --- |
| `game/index.html` | the page and the 1280x720 canvas |
| `game/src/rng.js` | mulberry32 seeded randomness |
| `game/src/world.js` | generates the nine regions, trail, gates, gear pockets, spawns; the avalanche carve |
| `game/src/quest.js` | the seed's quest, its true clue, the avalanche plan |
| `game/src/gear.js` | gear, the gates they open, ALT prices, gear verbs |
| `game/src/beasts.js` | bestiary and intent cycles, enraging |
| `game/src/combat.js` | the duel resolver: forecast and play from one function |
| `game/src/game.js` | run state, turns, movement, duels, quest, return, death, victory |
| `game/src/autopilot.js` | scripted bot used by the tests and the screenshot staging |
| `game/src/canvas.js` | layout, palette and text helpers |
| `game/src/render.js` | banner, quest strip, region strip, ASCII map, gear bar, footer |
| `game/src/panels.js` | duel panel, region brief, "the pass has changed", outcome screen |
| `game/src/art.js` | ASCII portraits, mountain, credits line |
| `game/src/input.js` | keyboard and mouse |
| `game/src/shots.js` | stages `?shot=1..4` with the real rules |
| `game/src/main.js` | browser entry |
| `main.ts` | copies game/ and screenshots/ and writes dossier.json |
| `test_game.mjs` | rules tests (`node test_game.mjs`) |
| `take-screenshots.mjs` | Playwright capture of the four shots |

## Screenshots

`node take-screenshots.mjs` serves `game/` locally and captures four staged states of seed 1844. Each state is reached by the autopilot playing the real rules:

1. `1-cover.jpg`: an ordinary duel with a CRAG RAM in region 5. Its intent is CHARGE 6 +KNOCK, and there is scree behind it, so SHOVE tumbles it for 0 damage taken, while CUT costs 6 HP.
2. `2-gate.jpg`: the ICEFALL in region 7, reached without CRAMPONS. The panel shows the choice between going back to region 5 for them or paying `ALT FREE-CLIMB: -5 HP`.
3. `3-return.jpg`: the return journey beside the avalanche debris, with THE PASS HAS CHANGED panel and enraged beasts on the map.
4. `4-outcome.jpg`: VICTORY with the run report.

## Credits

All ASCII art, code and design are original to this entry. There are no external assets and no third-party game code. The credits line `Original ASCII art & code, no external assets` is drawn on every screen. `vendor/makefun-game.ts` is make.fun's kit library, used unchanged by `main.ts`.

Bounty page: https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890

License: MIT (see `LICENSE`).
