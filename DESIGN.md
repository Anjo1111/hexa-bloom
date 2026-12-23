# Hexa Bloom: design notes (v2.0.1)

A calm hex-stacking puzzle, built as a Christmas present for Anjo's mother. Version 1 was built on 2026-12-18, version 2 on 2026-12-21. It runs as an installable web app (an icon on the iPhone home screen, full screen, works offline) and as a single HTML file in claude.ai for previewing.

## What changed in v2.0.1 (2026-12-23, review by a newer model)
Reproduced or measured in v2.0 first, except HB7 and the interruption part of HB10 (from sources and the code). `tests/test_fixes.py` holds the checks; 19 of its 27 fail on v2.0.

| ID | Before | Now |
|---|---|---|
| HB1 | A present that was not opened on the win sheet (Start tapped, app closed, home button right after the win) could only be reached by replaying the level | It waits: badge on Gifts, wrapped in the album, offered again on the next win. Messages and photos added later reach her too, whatever level she is on |
| HB2 | Numbers on the tiles had a contrast of 2.2 to 3.2 to 1; stacks in the tray had none | White numbers with a dark outline, also on the tray and on the stack in the hand |
| HB3 | The marked field of a hint vanished at the first touch or after 4 seconds, and asking again cost another hint | It stays lit until a stack is placed or undone (30 s at most); the same position is free |
| HB4 | A second finger on the tray (a resting thumb) took over the drag | It is ignored |
| HB5 | A turned phone showed a tiny board and a home screen without the Play button (iPhones ignore `orientation` in the manifest) | A note asks to turn the phone back |
| HB6 | White text on the red-gold buttons: 4.2 down to 1.6 to 1 | New button colours `--btn` and `--badge` in all looks, at least 4.1 to 1; grey texts in Meadow and Paper darker |
| HB7 | The vibration switch did nothing on iPhones from iOS 26.5 (Apple closed the hidden-switch trick) | The switch shows only where the device can vibrate |
| HB8 | Any touch ended the running animation at once | Animations go on while she drags the next stack; only placing it, undo or hint ends them |
| HB9 | "Weihnachten" did not fit its tile in Settings; long sheets hid their close button on small phones | Two rows of looks, the close button stays in view |
| HB10 | Sounds peaked at -20 to -30 dBFS; after an interruption ('interrupted' on iPhones) they could stay off | About 9 dB louder with a limiter; every touch wakes the sound up |
| HB11 | Undo still worked in the second after the winning move | It does not |
| HB12 | A sheet closed within two frames of opening stayed on screen with dead buttons | It closes |
| HB13 | The page with the personal texts could be indexed by search engines | `noindex` |
| HB14 | "Start" (home) on the win sheet read like "start the next level"; "ein Zurück extra" | "Zum Baum" or "Zum Garten"; "Zug zurücknehmen" |
| HB15 | A faint "+10" could stay on the board after a clear, because the last frame was not drawn | One more frame is drawn when the effects end |

## What changed in v2
| Area | v1 | v2 |
|---|---|---|
| Dragging | Target = the cell under the fingertip, while the stack was drawn 0.9 cells higher; the top row needed a near-perfect aim | You aim with the stack you see. It snaps to the nearest free cell within 1.45 cells (it stays put until another cell is 0.3 cells closer), with a click and a light tap. Let go away from the board and it glides back to the tray |
| Pace | Each move had to finish before the next | About 30% faster animations, moves can overlap, and grabbing a stack finishes running animations at once |
| Difficulty | 3-7 colours, rising goals, unlimited undo | Frozen fields (level 6), colour goals (9), presents (15), 6 new board shapes, a heart board every 10th level, 3 undos and 3 hints per level, 1-3 stars per level |
| Screen | Level, progress bar | Undo and hint counters, a star meter, goal chips per colour, a start card for every level, a card that explains each new rule once, stars on the win sheet and the home screen |
| Graphics | Flat painted tiles | Glossy "candy" tiles (cached sprites; Paper stays flat), a raised board, light bursts on clears, ice shards, an opening present, "+1 undo" and combo texts. Christmas colour 7 is caramel instead of white, which looked like a frozen field |
| Menus | Play, gifts, settings | A row of four labelled buttons on the home screen: Gifts, Levels (all levels with stars, replay any finished level), Stats (time played, levels, stars, tiles, moves, best combo, days, presents, frozen fields, gifts), Settings |

## How to play
- Three stacks of coloured hexagons wait in the tray. Drag one onto a free cell, or tap it and then tap a cell.
- Under a finger the dragged stack floats 0.9 cells above the fingertip, so the finger never hides it, and you aim with that stack. With a mouse the pointer aims. Near a free cell the stack snaps onto it, so what you see is where it lands (first fix 2026-12-18 after Anjo's mouse test; v2 fix 2026-12-21 after his note that the top row needed a perfect aim).
- Neighbouring stacks with the same top colour slide together. Ten or more of one colour on top disappear.
- Clear the goal to finish the level: a number of tiles of any colour, or from level 9 on some levels a number of tiles of two or three given colours (chips at the top). New stacks come when all three are placed.
- Frozen fields (from level 6) and presents (from level 15) block a cell. A clear right next to a frozen field melts it; a present needs two clears next to it and then gives one extra undo.
- There is no timer and there are no lives. The level only ends early when every cell is full; then Undo or Try again.
- Help per level: 3 undos (plus one per opened present) and 3 hints (the best move, shown with a moving dot). Level 1 has a short tutorial. Each new rule is explained once on a card.
- Stars: 3 stars when she needs no more than 2 moves more than the hint bot, 2 stars up to 35% more (plus 2), otherwise 1. The star meter at the top shows the current stars; the Levels button on the home screen shows the total. In bot tests a "casual" player earns 3 stars in 63% of won levels, 2 in 34%, 1 in 3%: stars are generous on purpose.
- Levels overview: every level up to the next ten, with its stars, the level to play next, locks, heart boards and Anjo's presents still waiting. Any finished level can be played again: progress, ornaments and presents are never lost or given twice, Try again restarts the replayed level, and Next goes to the level after it. Starting another level gives up a started one only after asking (from 3 moves).
- Stats: time is counted only while a level is on screen, the app is visible and there was a touch in the last 2 minutes.

## Rules in detail (`src/rules.js`)
| Situation after a stack lands | What happens |
|---|---|
| Two or more neighbours have the same top colour | They all pour their top tiles of that colour into the stack in the middle |
| Exactly one neighbour matches | The tiles go to the single-colour stack; if both or neither are single-colour, to the one with more tiles of that colour; on a tie, to the stack that just landed |
| A stack ends with 10 or more tiles of one colour | Those tiles disappear |
| A move or a clear uncovers a new top colour | The check repeats, so chains happen |
| A clear happens next to a frozen field | The field melts and is free (1 hit) |
| A clear happens next to a present | The bow comes off (hit 1); the second clear opens it, the cell is free and she gets one more undo |
| A cell is blocked | Nothing can be placed there and tiles never move into it; a board whose only gaps are blocked is full |

The logic finishes a move instantly and returns a list of events; the animation replays them tile by tile (`src/anim.js`). `tests/test_rules.py` checks these cases, deals levels 1-80 three times each, and resolves 5,000 random boards plus 4,000 boards with blocked fields: every resolve ends, no tile is lost, and blocked fields never hold tiles.

## Levels (`src/levels.js`)
| Lever | Effect |
|---|---|
| Board shape | 16 to 25 cells (`src/hex.js`, drawn as text masks): hexagon, ring, gem, hourglass, tree, arch, crown, heart, tall and wide boards |
| Colours | 3 (levels 1-3), 4 (4-7), 5 (8-15), 5-6 (16-34), 6-7 (35+); seven colours only on the three roomiest boards |
| Goal | 30 tiles on level 1, 60-90 in the teens, up to about 110; colour goals on levels 9, 11, 13, 16, 18 and every second level from 22 |
| New rules | Frozen fields from level 6, colour goals from 9, presents from 15; each is introduced on an easier level |
| Heart board | Every tenth level (10, 20, ...), with the note "A heart, just for you" |
| Stack size and colour bands | 2-4 tiles with one colour at first, later up to 6 tiles with up to 3 colours |
| Help | Chance that a new stack's top colour matches a stack on the board with a free cell next to it |
| Level 1 | Scripted so the first move always shows a merge |

Levels 1-20 are a hand-made table; from level 21 they are generated (every fifth level is a breather with one colour fewer, except the heart levels).

**Balance** (`tests/balance.py`, 60 games per level, 2026-12-21). greedy = always the hint move; casual = hint move 60%, second best 25%, any move 15%; random = any stack on any free cell.

| Levels | Colours | Greedy wins | Casual wins | Random wins | Moves per level |
|---|---|---|---|---|---|
| 1-5 | 3-4 | 100% | 100% | 100% | 9-18 |
| 6-10 | 4-5 | 100% | 98-100% | 53-83% (mean 68%) | 20-35 |
| 11-20 | 5-6 | 95-100% | 87-100% | 35-68% (mean 42%) | 23-41 |
| 21-40 | 5-7 | 90-100% | 80-100% | 15-55% (mean 29%) | 19-41 |
| 41-60 | 6-7 | 93-100% | 75-100% (mean 93%) | 8-45% (mean 19%) | 27-47 |

Against the targets set for v2: careful play always wins (greedy at least 90% everywhere); careless play wins less and less (random about 10-25% from level 21 on, as planned). Levels 6-20 are a little easier than planned (target for random play 40-60% on 6-10 and 20-40% on 11-20), because the levels that introduce a rule (6, 9, 15) were kept gentle.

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

Tiles are drawn once per colour, size and style and then reused (`View.sprites`). Four tile styles exist: soft, candy, crystal, flat. Anjo left the choice to Claude (2026-12-21): candy gloss for Christmas, Meadow and Dusk (most like the games she knows, and the colours stay strong), flat for Paper. Crystal looked festive but paler, which makes colours harder to tell apart.

Colours are ordered so the first three (used in levels 1-3) are the easiest to tell apart. The interface follows the phone's language (German or English) and can be switched in Settings.

## The app (PWA)
- **Install on iPhone:** open the site in Safari, Share, Add to Home Screen. It then opens full screen from its own icon, edge to edge under the notch, with no browser bars.
- **Hosting:** public repo `Anjo1111/hexa-bloom`, GitHub Pages from `main` /docs: https://anjo1111.github.io/hexa-bloom/
- **Offline and updates:** `sw.js` caches the app on the first visit and serves it from the cache. Every build writes a new cache name, so a release is a new service worker; the app reloads into it the next time she is on the home screen.
- **Saves:** progress, settings and the running level are saved after every move (localStorage), and the app asks the browser to keep its storage.
- **Sound:** soft synthesized sounds (no files); on iPhone they follow the silent switch.
- **Haptics:** none in a web app on iPhones (Safari has no vibration API, and the hidden-switch trick ended with iOS 26.5); they need the App Store build. Android phones vibrate.
- **Icons:** `tools/make_icons.py` draws the icon (a flower of hex stacks on a starry night) and renders the sizes with Playwright.

## Making it a real App Store app later
The same code can be wrapped with Capacitor (`npm i @capacitor/core @capacitor/cli @capacitor/ios`, `npx cap init`, `npx cap add ios`, web directory `docs`). `src/haptics.js` already uses the native Haptics plugin when it is present. Building needs a Mac (or a cloud Mac such as Codemagic or a GitHub macOS runner) and an Apple Developer account ($99 a year) to install it through TestFlight.

## Tests run for v2.0.1 (2026-12-23)
- **`tests/test_fixes.py`** in Chrome and in WebKit 26.6, the engine family of the iPhone: 54/54 checks. The same checks on v2.0: 8/27.
- `test_app.py` 43/43, `test_rules.py` 16/16, `test_drag.py` 1,890/1,890 and 32/32, `playthrough.py` levels 1-100 won with 3 retries and no errors, as with v2.0.
- WebKit: levels 1-40 of v2.0 and 1-20 of v2.0.1 played through without errors; a 12-megapixel photo with a rotation flag is stored and shown upright.
- **Not tested here:** a real iPhone (feel, heat, sound by ear).

## Tests run for v2 (2026-12-21)
- **`tests/playthrough.py`** (whole game from a fresh install, 390x844, German): a bot taking the hint move played levels 1-100 through every screen (greeting, tutorial, rule cards at 6, 9 and 15, win sheets, Anjo's 6 presents at levels 3-18, the full-board sheet and Try again). All 100 won, 3 needed a second try (76, 87, 95), no script errors, no stuck screen. Levels 1-3 and 41 ran in real time (about 1.2 s per move with every animation); one frame of the board takes 0.4 ms to draw (median, max 0.8). Afterwards: stats, the level overview, a locked level, replaying level 2 with Try again, and progress kept after the replay: all passed. Thumbnails of every board: `tests/out/playthrough-boards.jpg`.
- Bugs this run found and fixed: (1) a stack placed while still sliding into the tray left its slide-in animation running forever, so the board kept redrawing at 60 fps (battery); same for a drop whose stack poured away; (2) after a fast-forward, cleared tiles hung in the air until their turn; (3) the last level's start card and confetti showed over the next level; (4) a rule card could open after the first move; (5) a sheet opened after a scrolled sheet kept the old scroll position, so its title was cut off on small phones; (6) Try again and Next went to the newest level instead of the one being played.
- **`tests/test_app.py`** (390x844 iPhone emulation, real touch events, German locale): 43/43 checks passed. Adds to the v1 checks: undo and hint counters, resume keeps counters and moves, stars on the win sheet, the full-board sheet with the undos left, dimmed buttons that explain themselves when nothing is left, the cards for frozen fields, colour goals and presents (each shown once), frozen fields and presents on the board, goal chips, the heart board with its note, total stars on the home screen.
- **`tests/test_drag.py`:** on empty boards of five shapes, every cell aimed at from nine points over the cell, by finger and by mouse, with jitter at the end: 1,890/1,890 drags hit the aimed cell, none flickered; the whole top row also from 0.75 cells above the board: 25/25. Real CDP drags released over the cell: 32/32. With one free cell left, the edge of a full neighbour finds it and its centre does not.
- **`tests/test_rules.py`:** 16/16 checks (v1 rules, frozen fields, presents and the extra undo, blocked cells, colour goals, counters, star targets, levels 1-80 dealt correctly, 5,000 random boards, 4,000 boards with blocked fields).
- **`tests/balance.py`:** the balance table above.
- **Not tested here:** a real iPhone (install, haptics, sound, Safari font rendering, the feel of the drag). That is the next check.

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
- `tests/test_app.py`, `tests/test_drag.py`, `tests/test_rules.py`, `tests/test_fixes.py`, `tests/playthrough.py`, `tests/balance.py` (need Python with Playwright: `pip install playwright`, `playwright install chromium webkit`).
