#!/usr/bin/env python3
"""Drag precision test: does a stack land where the player aims it?

Part A (every cell, fast): on an empty board of five shapes, each cell is aimed at
from nine points spread over the cell, and the top row also from above the board.
The drag is replayed in the page step by step from the tray to the aim, exactly as
the move handler does it, for a finger (the player aims with the visible stack,
which floats 0.9 cells above the finger) and for a mouse (the pointer aims).
A small jitter at the end checks that the target does not flicker.

Part B (real input): real touch and mouse drags with CDP on two shapes, released
over the aimed cell; the stack must be placed in that cell. Covers the whole top row.

Run after `python build.py`:  python tests/test_drag.py
"""
import functools
import http.server
import json
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / 'docs'
OUT = Path(__file__).resolve().parent / 'out'
LEVELS = {'hex19': 2, 'hourglass17': 7, 'heart20': 10, 'tall24': 28, 'rect25': 38}
OFFSETS = [(0, 0), (-0.45, 0), (0.45, 0), (0, -0.35), (0, 0.35), (-0.3, -0.25), (0.3, -0.25), (-0.3, 0.25), (0.3, 0.25)]
ABOVE = -0.75  # top row: aimed this far above the cell centre (in cell sizes)

SIMULATE = """(args) => {
  const g = HB.Play.g, L = HB.View.L, s = L.s;
  const start = { x: L.slots[0].x, y: L.slots[0].y - L.tth * 2 };
  // the highest cell of each column is the top row
  const cols = new Map();
  L.cells.forEach((c, i) => { const k = Math.round(c.x); if (!cols.has(k) || c.y < L.cells[cols.get(k)].y) cols.set(k, i); });
  const top = new Set(cols.values());
  const out = [];
  const drag = (ax, ay, touch) => {
    const fx = ax, fy = touch ? ay + 0.9 * s : ay;
    const d = { x: start.x, y: start.y, touch, target: -1 };
    for (let k = 1; k <= 10; k++) {
      d.x = start.x + (fx - start.x) * k / 10; d.y = start.y + (fy - start.y) * k / 10;
      d.target = HB.snapTarget(g, d);
    }
    const settled = d.target;
    let flicker = false;
    for (const [jx, jy] of [[3, 0], [-3, 2], [0, -3], [2, 3], [0, 0]]) {
      d.x = fx + jx; d.y = fy + jy;
      d.target = HB.snapTarget(g, d);
      if (d.target !== settled) flicker = true;
    }
    return { target: d.target, flicker };
  };
  L.cells.forEach((c, i) => {
    for (const [dx, dy] of args.offsets) {
      for (const touch of [true, false]) {
        const r = drag(c.x + dx * s, c.y + dy * s, touch);
        out.push({ cell: i, top: top.has(i), touch, kind: 'over cell', got: r.target, flicker: r.flicker });
      }
    }
    if (top.has(i)) {
      const r = drag(c.x, c.y + args.above * s, true);
      out.push({ cell: i, top: true, touch: true, kind: 'above board', got: r.target, flicker: r.flicker });
    }
  });
  return { rows: out, top: [...top] };
}"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def touch(cdp, kind, x=None, y=None):
    points = [] if kind == 'touchEnd' else [{'x': x, 'y': y}]
    cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': points})


def open_level(page, level):
    page.evaluate(f"""() => {{
        HB.App.save.tutorialDone = true; HB.App.save.level = {level}; HB.App.save.game = null;
        HB.startLevel({level});
    }}""")
    page.wait_for_timeout(700)
    if page.evaluate("!document.getElementById('modal').hidden"):
        page.click('[data-action=ok]')
        page.wait_for_timeout(300)
    page.evaluate('window.__tray = HB.Play.g.tray.map(s => s.slice())')
    reset_board(page)
    page.wait_for_timeout(600)


def reset_board(page):
    page.evaluate("""() => { const g = HB.Play.g;
        g.stacks = g.stacks.map(() => []); g.blocks = g.blocks.map(() => null);
        g.tray = window.__tray.map(s => s.slice()); HB.Play.history = []; HB.Play.state = 'play';
        HB.Play.display = HB.makeDisplay(g); HB.View.dirty = true; }""")


def wait_idle(page):
    page.wait_for_function('window.HB && HB.idle()', timeout=5000)


def main():
    if not (DOCS / 'index.html').exists():
        sys.exit('Run python build.py first.')
    OUT.mkdir(exist_ok=True)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(DOCS)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://localhost:{srv.server_address[1]}/'
    report = {'simulated': {}, 'real': {}}
    misses = []
    errors = []
    ok = True
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True,
                                  has_touch=True, locale='de-DE')
        page = ctx.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        cdp = ctx.new_cdp_session(page)
        page.goto(url)
        page.wait_for_selector('#modal.open')
        page.click('[data-action=ok]')
        page.wait_for_timeout(400)

        # ---- Part A: every cell, replayed in the page ----
        hits = drags = 0
        for shape, level in LEVELS.items():
            open_level(page, level)
            res = page.evaluate(SIMULATE, {'offsets': OFFSETS, 'above': ABOVE})
            rows = res['rows']
            groups = {}
            for r in rows:
                key = ('touch' if r['touch'] else 'mouse') + (' top row' if r['top'] and r['kind'] == 'over cell' else '') + (' above board' if r['kind'] == 'above board' else '')
                g = groups.setdefault(key, [0, 0])
                good = r['got'] == r['cell'] and not r['flicker']
                g[0] += good
                g[1] += 1
                if not good:
                    misses.append(dict(r, shape=shape))
            for key in list(groups):
                if 'top row' in key or 'above' in key:
                    continue
            report['simulated'][shape] = {k: f'{v[0]}/{v[1]}' for k, v in sorted(groups.items())}
            hits += sum(v[0] for k, v in groups.items() if k in ('touch', 'mouse', 'touch top row', 'mouse top row'))
            drags += sum(v[1] for k, v in groups.items() if k in ('touch', 'mouse', 'touch top row', 'mouse top row'))
            above = groups.get('touch above board', [1, 1])
            if above[0] < above[1]:
                ok = False
            print(shape, report['simulated'][shape], flush=True)
        rate = hits / drags
        report['simulated_rate'] = round(rate, 4)
        print(f'Part A: {hits}/{drags} aimed drags hit the aimed cell ({100 * rate:.1f}%)', flush=True)
        if rate < 0.99:
            ok = False

        # ---- Part B: real touch and mouse drags, released ----
        for shape in ('hex19', 'tall24'):
            open_level(page, LEVELS[shape])
            info = page.evaluate("""() => { const L = HB.View.L, s = L.slots[0];
                const cols = new Map(); L.cells.forEach((c, i) => { const k = Math.round(c.x); if (!cols.has(k) || c.y < L.cells[cols.get(k)].y) cols.set(k, i); });
                return { s: L.s, cells: L.cells, start: [s.x, s.y - L.tth * 2], top: [...cols.values()] } }""")
            s = info['s']
            sx, sy = info['start']
            n = len(info['cells'])
            picks = sorted(set(info['top']) | {n // 3, n // 2, n - 1})
            res = {'touch': [0, 0], 'mouse': [0, 0]}
            for i in picks:
                c = info['cells'][i]
                for how, (dx, dy) in (('touch', (0.25, -0.2)), ('mouse', (-0.25, 0.2))):
                    reset_board(page)
                    wait_idle(page)
                    ax, ay = c['x'] + dx * s, c['y'] + dy * s
                    if how == 'touch':
                        fx, fy = ax, ay + 0.9 * s
                        touch(cdp, 'touchStart', sx, sy)
                        for k in range(1, 9):
                            touch(cdp, 'touchMove', sx + (fx - sx) * k / 8, sy + (fy - sy) * k / 8)
                        touch(cdp, 'touchEnd')
                    else:
                        page.mouse.move(sx, sy)
                        page.mouse.down()
                        page.mouse.move(ax, ay, steps=8)
                        page.mouse.up()
                    page.wait_for_timeout(60)
                    got = page.evaluate('HB.Play.history.length ? HB.Play.lastCell : -1')
                    res[how][0] += got == i
                    res[how][1] += 1
                    if got != i:
                        misses.append({'shape': shape, 'cell': i, 'how': how + ' (real)', 'got': got})
            report['real'][shape] = {k: f'{v[0]}/{v[1]}' for k, v in res.items()}
            print(shape, 'real drags', report['real'][shape], flush=True)
            if any(v[0] < v[1] for v in res.values()):
                ok = False

        # ---- the magnet: one free cell left; the edge of a full neighbour finds it, its centre does not ----
        open_level(page, 2)
        res = page.evaluate("""() => { const g = HB.Play.g, L = HB.View.L;
            const free = 9; g.stacks = g.stacks.map((s, i) => i === free ? [] : [0, 1]); HB.Play.display = HB.makeDisplay(g);
            const nb = g.board.neighbors[free][0]; const a = L.cells[free], b = L.cells[nb];
            const near = HB.snapTarget(g, { x: b.x + (a.x - b.x) * 0.3, y: b.y + (a.y - b.y) * 0.3, touch: false, target: -1 });
            const centre = HB.snapTarget(g, { x: b.x, y: b.y, touch: false, target: -1 });
            return { near, centre, free } }""")
        report['magnet'] = res
        print('magnet', res, flush=True)
        if res['near'] != res['free'] or res['centre'] != -1:
            ok = False
        page.screenshot(path=str(OUT / 'drag-magnet.png'))
        browser.close()
    srv.shutdown()
    if errors:
        ok = False
    report['misses'] = misses[:60]
    report['errors'] = errors[:5]
    (OUT / 'drag-precision.json').write_text(json.dumps(report, indent=1), encoding='utf-8')
    print(f'{len(misses)} misses; ' + ('PASS' if ok else 'FAIL'))
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
