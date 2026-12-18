#!/usr/bin/env python3
"""Draws the app icon (a flower of hex stacks) as SVG and renders the PNG sizes with
Playwright's Chromium. Output: assets/icons/*.png. Run: python tools/make_icons.py
"""
import math
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'icons'
TILT = 0.78
COLORS = ['#E63946', '#3D8BFF', '#2DB36F', '#A57BFF', '#FF7AB6', '#FF9F43']
GOLD = '#F4C430'


def mix(hex_color, other, t):
    a = [int(hex_color[i:i + 2], 16) for i in (1, 3, 5)]
    b = [int(other[i:i + 2], 16) for i in (1, 3, 5)]
    return '#' + ''.join(f'{round(x + (y - x) * t):02x}' for x, y in zip(a, b))


def corners(cx, cy, r):
    return [(cx + r * math.cos(math.pi / 3 * i), cy + r * math.sin(math.pi / 3 * i) * TILT) for i in range(6)]


def pts(points):
    return ' '.join(f'{x:.1f},{y:.1f}' for x, y in points)


def stack(cx, cy, r, th, color, n):
    out = []
    side = mix(color, '#141028', 0.3)
    for i in range(n):
        top = cy - (i + 1) * th
        c = corners(cx, top, r)
        band = [c[0], c[1], c[2], c[3], (c[3][0], c[3][1] + th), (c[2][0], c[2][1] + th), (c[1][0], c[1][1] + th), (c[0][0], c[0][1] + th)]
        out.append(f'<polygon points="{pts(band)}" fill="{side}"/>')
    top = cy - n * th
    c = corners(cx, top, r)
    out.append(f'<polygon points="{pts(c)}" fill="{color}"/>')
    g = corners(cx, top, r * 0.9)
    out.append(f'<polyline points="{pts([g[3], g[4], g[5], g[0]])}" fill="none" stroke="{mix(color, "#ffffff", 0.55)}" stroke-opacity=".5" stroke-width="{r * 0.07:.1f}" stroke-linejoin="round"/>')
    return out


def icon_svg(size, pad):
    s = size
    inner = s * (1 - 2 * pad)
    r = inner * 0.145
    th = r * 0.24
    cx, cy = s / 2, s / 2 + inner * 0.07
    dist = r * 1.95
    items = [(cx, cy, GOLD, 4)]
    for i in range(6):
        a = math.pi / 3 * i + math.pi / 6
        items.append((cx + math.cos(a) * dist, cy + math.sin(a) * dist * TILT, COLORS[i], 2 if i % 2 else 3))
    items.sort(key=lambda it: it[1])
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{s}" height="{s}" viewBox="0 0 {s} {s}">',
             '<defs><radialGradient id="bg" cx="50%" cy="35%" r="75%"><stop offset="0" stop-color="#2B4B86"/><stop offset="1" stop-color="#0D1E3C"/></radialGradient>',
             '<radialGradient id="sh" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#000" stop-opacity=".35"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>',
             f'<rect width="{s}" height="{s}" fill="url(#bg)"/>']
    # a few snow sparkles
    for i, (fx, fy, fr) in enumerate([(.16, .18, .010), (.82, .14, .008), (.72, .30, .006), (.26, .80, .007), (.88, .74, .009), (.12, .56, .006), (.55, .10, .006)]):
        parts.append(f'<circle cx="{fx * s:.1f}" cy="{fy * s:.1f}" r="{fr * s:.1f}" fill="#fff" opacity=".8"/>')
    parts.append(f'<ellipse cx="{cx:.1f}" cy="{cy + r * 0.5:.1f}" rx="{dist + r * 1.3:.1f}" ry="{(dist + r * 1.3) * TILT * 0.8:.1f}" fill="url(#sh)"/>')
    for x, y, color, n in items:
        parts.extend(stack(x, y, r, th, color, n))
    parts.append('</svg>')
    return ''.join(parts)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    targets = [('apple-touch-icon.png', 180, 0.06), ('icon-192.png', 192, 0.06), ('icon-512.png', 512, 0.06),
               ('maskable-512.png', 512, 0.14), ('icon-1024.png', 1024, 0.06)]
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        for name, size, pad in targets:
            page.set_viewport_size({'width': size, 'height': size})
            page.set_content(f'<html><body style="margin:0">{icon_svg(size, pad)}</body></html>')
            page.screenshot(path=str(OUT / name), clip={'x': 0, 'y': 0, 'width': size, 'height': size})
            print('wrote', name)
        browser.close()


if __name__ == '__main__':
    main()
