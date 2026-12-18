#!/usr/bin/env python3
"""Rule checks inside the built page: merging, clearing, chains, determinism, and a fuzz
test on random boards (every resolve must end and keep every tile that is not cleared).
Run after `python build.py`:  python tests/test_rules.py
"""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

DOCS = Path(__file__).resolve().parent.parent / 'docs'

CHECKS = r"""() => {
  const out = [];
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // line of three cells: 0 - 1 - 2
  const line = [[1], [0, 2], [1]];
  let st = [[0, 0, 0], [0, 0], [0, 0]];
  HB.resolveBoard(st, line, 1);
  out.push(['two matching neighbours pour into the middle', eq(st, [[], [0, 0, 0, 0, 0, 0, 0], []])]);
  st = [[1, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0], []];
  let r = HB.resolveBoard(st, [[1], [0], []], 1);
  out.push(['ten of a colour clear', r.cleared === 10 && eq(st, [[1], [], []])]);
  st = [[2, 2, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [2, 2, 2]];
  r = HB.resolveBoard(st, [[1, 2], [0], [0]], 1);
  out.push(['a clear uncovers a colour that merges again', r.cleared === 10 && eq(st, [[], [], [2, 2, 2, 2, 2]])]);
  st = [[0, 0], [0, 0, 0, 0]];
  HB.resolveBoard(st, [[1], [0]], 0);
  out.push(['one match goes to the bigger single-colour stack', eq(st, [[], [0, 0, 0, 0, 0, 0]])]);
  const a = HB.newGame(9, 3), b = HB.newGame(9, 3);
  out.push(['same level and attempt deal the same game', eq(a.stacks, b.stacks) && eq(a.tray, b.tray)]);
  // fuzz
  let ok = true, worst = 0;
  let seed = 12345;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) >>> 0; return seed % n; };
  for (let i = 0; i < 5000 && ok; i++) {
    const g = HB.newGame(1 + rnd(40), rnd(5));
    const stacks = g.stacks.map(() => Array.from({ length: rnd(7) }, () => rnd(3)));
    const total = stacks.reduce((s, x) => s + x.length, 0);
    const res = HB.resolveBoard(stacks, g.board.neighbors, rnd(stacks.length));
    const after = stacks.reduce((s, x) => s + x.length, 0);
    if (total - after !== res.cleared || res.events.length > 2000) ok = false;
    worst = Math.max(worst, res.events.length);
  }
  out.push(['5000 random boards: every resolve ends and keeps its tiles', ok, 'longest chain ' + worst + ' events']);
  return out;
}"""


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        page.add_init_script("localStorage.setItem('hexa-bloom-save-v1', JSON.stringify({greeted: true}))")
        page.goto((DOCS / 'index.html').as_uri())
        page.wait_for_function('window.HB')
        results = page.evaluate(CHECKS)
        browser.close()
    failed = 0
    for name, ok, *detail in results:
        print(('PASS ' if ok else 'FAIL ') + name + (f'  ({detail[0]})' if detail else ''))
        failed += not ok
    print(f'\n{len(results) - failed}/{len(results)} checks passed')
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
