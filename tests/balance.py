#!/usr/bin/env python3
"""Level balance report: plays every level with three bots in headless Chromium and
prints how often each wins. greedy = always the hint move; casual = hint move 60%,
second best 25%, any move 15%; random = any stack on any free cell.
Run after `python build.py`:  python tests/balance.py [first] [last] [runs]
"""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

DOCS = Path(__file__).resolve().parent.parent / 'docs'


def main():
    first, last, runs = (int(a) for a in (sys.argv[1:4] + ['1', '60', '60'][len(sys.argv[1:4]):]))
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        page.add_init_script("localStorage.setItem('hexa-bloom-save-v1', JSON.stringify({greeted: true}))")
        page.goto((DOCS / 'index.html').as_uri())
        page.wait_for_function('window.HB')
        rows = page.evaluate(f'HB.balanceReport({first}, {last}, {runs})')
        browser.close()
    print(f'{"level":>5} {"board":<12} {"colors":>6} {"goal":>9} {"ice":>4} {"gifts":>5} {"greedy":>7} {"casual":>7} {"random":>7} {"moves":>6}')
    for r in rows:
        print(f'{r["level"]:>5} {r["shape"]:<12} {r["colors"]:>6} {r["goal"]:>9} {r["ice"]:>4} {r["gifts"]:>5} {r["greedy"]:>6}% {r["casual"]:>6}% {r["random"]:>6}% {r["moves"]:>6}')


if __name__ == '__main__':
    main()
