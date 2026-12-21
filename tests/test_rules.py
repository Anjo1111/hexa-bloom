#!/usr/bin/env python3
"""Rule checks inside the built page: merging, clearing, chains, determinism, frozen
fields and presents, colour goals, undo/hint counters, the level generator for levels
1-80, and fuzz tests on random boards (every resolve must end and keep every tile that
is not cleared; blocked fields never hold tiles).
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

  // ---- v2: frozen fields and presents ----
  const line3 = [[1], [0, 2], [1]];
  st = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0], []];
  let bl = [null, null, { kind: 'ice', hp: 1 }];
  r = HB.resolveBoard(st, line3, 1, bl);
  out.push(['a clear next to a frozen field melts it', r.cleared === 10 && bl[2] === null && r.events.some((e) => e.type === 'open' && e.cell === 2 && e.kind === 'ice')]);
  st = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0], []];
  bl = [null, null, { kind: 'gift', hp: 2 }];
  r = HB.resolveBoard(st, line3, 1, bl);
  const firstHit = bl[2] && bl[2].hp === 1 && r.events.some((e) => e.type === 'hit' && e.cell === 2);
  st = [[1, 1, 1, 1, 1], [1, 1, 1, 1, 1], []];
  r = HB.resolveBoard(st, line3, 1, bl);
  out.push(['a present opens after the second clear next to it', firstHit && bl[2] === null && r.events.some((e) => e.type === 'open' && e.kind === 'gift')]);
  const line4 = [[1], [0, 2], [1, 3], [2]];
  st = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [], []];
  bl = [null, null, null, { kind: 'ice', hp: 1 }];
  r = HB.resolveBoard(st, line4, 1, bl);
  out.push(['a clear further away leaves a frozen field alone', r.cleared === 10 && bl[3] && bl[3].hp === 1 && !r.events.some((e) => e.type !== 'move' && e.type !== 'clear')]);
  st = [[], [2]];
  bl = [{ kind: 'ice', hp: 1 }, null];
  out.push(['a blocked field is not free, and a board with only blocked gaps is full',
    !HB.isFree(st, bl, 0) && HB.boardIsFull(st, bl) && !HB.boardIsFull([[], [2]], [null, null])]);

  // a present that opens gives one extra undo
  let g = HB.newGame(2, 0);
  g.stacks = g.stacks.map(() => []);
  g.blocks = g.blocks.map(() => null);
  const a0 = g.board.neighbors.findIndex((n) => n.length >= 3);
  const k0 = g.board.neighbors[a0][0], b0 = g.board.neighbors[a0][1];
  g.blocks[k0] = { kind: 'gift', hp: 1 };
  g.stacks[b0] = [0, 0, 0, 0, 0];
  g.tray[0] = [0, 0, 0, 0, 0];
  const undosBefore = g.undos;
  const mv = HB.applyMove(g, 0, a0);
  out.push(['an opened present adds an undo', mv.gifts === 1 && g.undos === undosBefore + 1 && g.blocks[k0] === null && g.moves === 1]);

  // colour goals
  g = HB.newGame(9, 0);
  const [c1, c2] = g.goals.map((x) => x.c);
  g.clearedBy = [0, 0, 0, 0, 0, 0, 0];
  g.clearedBy[c1] = 99; g.clearedBy[c2] = g.goals[1].n - 1;
  const notYet = !HB.levelDone(g);
  g.clearedBy[c2] += 1;
  out.push(['colour goals: done only when every goal colour is cleared', notYet && HB.levelDone(g) && c1 !== c2]);
  out.push(['every level starts with 3 undos and 3 hints', [1, 6, 9, 15, 33].every((lv) => { const x = HB.newGame(lv, 0); return x.undos === 3 && x.hints === 3; })]);

  // star targets
  const tg = HB.starTargets(12, 0);
  out.push(['star targets: three stars need fewer moves than two', tg.three > 0 && tg.three < tg.two && HB.starsFor(tg.three, tg) === 3 && HB.starsFor(tg.two, tg) === 2 && HB.starsFor(tg.two + 1, tg) === 1]);

  // ---- the level generator, levels 1-80 ----
  const problems = [];
  for (let lv = 1; lv <= 80; lv++) {
    for (let at = 0; at < 3; at++) {
      const x = HB.newGame(lv, at);
      const p = x.params;
      const nBlocks = x.blocks.filter(Boolean).length;
      const want = lv === 1 && at === 0 ? 0 : (p.ice || 0) + (p.gifts || 0);
      if (nBlocks !== want) problems.push(lv + ': ' + nBlocks + ' blocks, want ' + want);
      if (x.blocks.some((b, i) => b && x.stacks[i].length)) problems.push(lv + ': a block holds tiles');
      const free = x.stacks.filter((s, i) => HB.isFree(x.stacks, x.blocks, i)).length;
      if (free < 6) problems.push(lv + ': only ' + free + ' free cells');
      for (const s of x.tray) {
        if (!s || s.length < 1 || s.length > p.max || s.some((c) => c < 0 || c >= p.colors)) problems.push(lv + ': bad tray stack ' + JSON.stringify(s));
      }
      if (x.stacks.some((s) => s.some((c) => c < 0 || c >= p.colors))) problems.push(lv + ': bad colour on the board');
      if (x.goals) {
        const cs = x.goals.map((y) => y.c);
        if (new Set(cs).size !== cs.length || cs.some((c) => c >= p.colors)) problems.push(lv + ': bad goals');
      }
    }
  }
  out.push(['levels 1-80 (3 attempts each) are dealt correctly', !problems.length, problems.slice(0, 3).join('; ')]);

  // ---- fuzz with blocked fields ----
  ok = true;
  let opened = 0;
  for (let i = 0; i < 4000 && ok; i++) {
    const x = HB.newGame(1 + rnd(60), rnd(5));
    const stacks = x.stacks.map(() => Array.from({ length: rnd(7) }, () => rnd(3)));
    const blocks = stacks.map((s, j) => (!s.length && rnd(3) === 0 ? { kind: rnd(2) ? 'ice' : 'gift', hp: 1 + rnd(2) } : null));
    for (let j = 0; j < stacks.length; j++) if (blocks[j]) stacks[j] = [];
    const total = stacks.reduce((s, y) => s + y.length, 0);
    const res = HB.resolveBoard(stacks, x.board.neighbors, rnd(stacks.length), blocks);
    const after = stacks.reduce((s, y) => s + y.length, 0);
    if (total - after !== res.cleared || res.events.length > 2000) ok = false;
    if (blocks.some((b, j) => b && (stacks[j].length || b.hp < 1 || b.hp > 2))) ok = false;
    opened += res.events.filter((e) => e.type === 'open').length;
  }
  out.push(['4000 random boards with blocked fields: tiles kept, blocks never hold tiles', ok, opened + ' fields opened']);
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
