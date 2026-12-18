# Hexa Bloom v1: design notes

A calm hex-stacking puzzle, built as a Christmas present for Anjo's mother. Version 1 was built on 2026-12-18. It runs as an installable web app (an icon on the iPhone home screen, full screen, works offline) and as a single HTML file in claude.ai for previewing.

## How to play
- Three stacks of coloured hexagons wait in the tray. Drag one onto a free cell, or tap it and then tap a cell.
- A dragged stack lands in the cell under the finger or mouse pointer. Over a free cell it snaps onto that cell, so what you see is where it lands; elsewhere a finger carries it a little above the fingertip so it stays visible (changed 2026-12-18 after Anjo's test: before, it floated above the pointer and landed one cell higher).
- Neighbouring stacks with the same top colour slide together. Ten or more of one colour on top disappear.
- Clear the goal number of tiles (progress bar) to finish the level. New stacks come when all three are placed.
- There is no timer and there are no lives. The level only ends early when every cell is full; then Undo or Try again.
- Help: unlimited Undo (last 50 moves, kept across restarts), a Hint button (shows the best move with a moving dot), and a short tutorial on level 1 that explains placing, merging and clearing.

## Rules in detail (`src/rules.js`)
| Situation after a stack lands | What happens |
|---|---|
| Two or more neighbours have the same top colour | They all pour their top tiles of that colour into the stack in the middle |
| Exactly one neighbour matches | The tiles go to the single-colour stack; if both or neither are single-colour, to the one with more tiles of that colour; on a tie, to the stack that just landed |
| A stack ends with 10 or more tiles of one colour | Those tiles disappear |
| A move or a clear uncovers a new top colour | The check repeats, so chains happen |

The logic finishes a move instantly and returns a list of events; the animation replays them tile by tile (`src/anim.js`). `tests/test_rules.py` checks these cases and resolves 5,000 random boards: every resolve ends and no tile is lost.

## Levels (`src/levels.js`)
| Lever | Effect |
|---|---|
| Board shape | 18 to 30 cells (`src/hex.js`, drawn as text masks) |
| Colours | 3 (levels 1-3), 4 (4-6), 5 (7-15), 6 (16-35), 7 (36+) |
| Goal | 30 tiles on level 1, rising to about 130; every fifth level is a shorter breather |
| Stack size and colour bands | 2-4 tiles with one colour at first, later up to 6 tiles with up to 3 colours |
| Help | Chance that a new stack's top colour matches a stack on the board with a free cell next to it. Extra help when the board is nearly full |
| Level 1 | Scripted so the first move always shows a merge |

Balance (`tests/balance.py`, 30 games per level, 2026-12-18): a bot that always takes the hint move wins 97-100% of levels 1-40, a "casual" bot (hint move 60%, second best 25%, any move 15%) 87-100%, and random play wins nearly everything up to level 8, 30-100% between levels 9 and 35, and 3-20% from level 36. So thinking always wins and careless play starts to fail in the teens. A level takes 10 moves at first and 30-45 later. If she finds it too easy, the levers above make it steeper.

## Personal gift features (`src/gift.js`)
- **Greeting card:** shown once on the first start, later again from the gift album on the home screen.
- **Presents:** after every 3rd level a wrapped present wiggles in the win screen; she taps it, the lid flies off, and one of Anjo's messages appears, with a photo if there is one. All opened presents stay in the gift album.
- **Photos:** added on her phone under Settings, Add photos. They are shrunk to 1400 px and stored only on that phone (IndexedDB). Present 1 shows photo 1, and so on. They never go into the code or onto the website.
- **Texts:** edited in `src/gift.js`, then `python build.py`. The current texts are drafts. Note: texts in `gift.js` become part of the public website's code; photos do not.

## Looks (`src/themes.js`)
| Look | Background | Progress art on the home screen |
|---|---|---|
| Christmas (default 1 Dec to 6 Jan) | Night blue with falling snow, snow on the tray | A Christmas tree: one ornament per finished level (40 spots), then little lights; the star lights up after level 1 |
| Meadow | Warm light pastel | A flower garden: one flower per level (64 spots) |
| Dusk | Deep violet with fireflies | Night garden |
| Paper | Calm off-white, flat tiles | Flower garden |

Colours are ordered so the first three (used in levels 1-3) are the easiest to tell apart. The interface follows the phone's language (German or English) and can be switched in Settings.

## The app (PWA)
- **Install on iPhone:** open the site in Safari, Share, Add to Home Screen. It then opens full screen from its own icon, edge to edge under the notch, with no browser bars.
- **Hosting:** public repo `Anjo1111/hexa-bloom`, GitHub Pages from `main` /docs: https://anjo1111.github.io/hexa-bloom/
- **Offline and updates:** `sw.js` caches the app on the first visit and serves it from the cache. Every build writes a new cache name, so a release is a new service worker; the app reloads into it the next time she is on the home screen.
- **Saves:** progress, settings and the running level are saved after every move (localStorage), and the app asks the browser to keep its storage.
- **Sound:** soft synthesized sounds (no files); on iPhone they follow the silent switch.
- **Haptics:** light taps through the iOS 18 switch method in Safari; full haptics need the App Store build.
- **Icons:** `tools/make_icons.py` draws the icon (a flower of hex stacks on a starry night) and renders the sizes with Playwright.

## Making it a real App Store app later
The same code can be wrapped with Capacitor (`npm i @capacitor/core @capacitor/cli @capacitor/ios`, `npx cap init`, `npx cap add ios`, web directory `docs`). `src/haptics.js` already uses the native Haptics plugin when it is present. Building needs a Mac (or a cloud Mac such as Codemagic or a GitHub macOS runner) and an Apple Developer account ($99 a year) to install it through TestFlight.

## Tests run for v1 (2026-12-18)
- **`tests/test_app.py`** on a 390x844 iPhone emulation with real touch events, German locale: 29/29 checks passed. Greeting card, German interface, Christmas default, tutorial, touch drag and mouse drag land in the cell under the pointer, tap to select and tap to place, the first merge (4 + 3 = 7), undo, hint, resume after a reload, levels 1-3 played to the end by touch, win sheet, photo upload, present with photo and message, 3 ornaments on the tree, gift album, full board sheet with undo, all four looks, English, service worker control, offline start, no console errors.
- **`tests/test_rules.py`:** 6/6 checks (the rule cases above, same game for the same level and attempt, 5,000 random boards; longest chain 38 events).
- **`tests/balance.py`:** the balance table above.
- **Drawing speed:** median 1.0 ms per frame (90th percentile 1.9 ms) for a board with 157 tiles at 3x pixel density in headless Chrome without a GPU. The board only redraws while something moves; snow runs on its own layer at 30 fps.
- **Not tested here:** a real iPhone (install, haptics, sound, Safari font rendering). That is the next check.

## Files
- `src/`: i18n.js (texts), rng.js (seeded random), hex.js (board shapes), rules.js (merging and clearing), levels.js (levels, stacks), hint.js (hint and balance bots), store.js (saves, photos), audio.js, haptics.js, themes.js (looks), gift.js (personal texts), render.js (board drawing), anim.js (animations, snow), ui.js (screens and sheets), game.js (game flow, touch), main.js (start-up), style.css, index.template.html, sw.template.js, manifest.webmanifest.
- `build.py`: writes `docs/` (the app for GitHub Pages) and `build/artifact.html` (single file for claude.ai). `python build.py --serve` also serves it at http://localhost:8000.
- `tools/make_icons.py`, `assets/icons/`.
- `tests/test_app.py`, `tests/test_rules.py`, `tests/balance.py` (need Python with Playwright: `pip install playwright`, `playwright install chromium`).
