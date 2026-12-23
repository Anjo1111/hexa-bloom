# Hexa Bloom

A calm hex-stacking puzzle for the phone. Drag stacks of coloured hexagons onto the board: neighbours with the same top colour slide together, and ten of one colour disappear. Later levels add frozen fields, colour goals and presents. No timer, no lives, no ads; 3 undos and 3 hints per level, and 1-3 stars.

**Play:** https://anjo1111.github.io/hexa-bloom/

**Install on an iPhone:** open the link in Safari, tap Share, then Add to Home Screen. It opens full screen from its own icon and works offline.

## Build
- Source in `src/`, built with `python build.py` into `docs/` (served by GitHub Pages from `main` /docs) and `build/artifact.html` (single file, not in git).
- `python build.py --serve` serves `docs/` at http://localhost:8000.
- Tests (Python with Playwright): `python tests/test_app.py`, `python tests/test_drag.py`, `python tests/test_rules.py`, `python tests/test_fixes.py`, `python tests/playthrough.py`, `python tests/balance.py`.

Design notes, rules, levels and test results: [DESIGN.md](DESIGN.md).
