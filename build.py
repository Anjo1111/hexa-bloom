#!/usr/bin/env python3
"""Builds Hexa Bloom from src/.

Writes
  docs/                  the installable app for GitHub Pages (index.html, sw.js,
                         manifest.webmanifest, icons/)
  build/artifact.html    one self-contained file to play inside claude.ai

Usage
  python build.py            build
  python build.py --serve    build, then serve docs/ at http://localhost:8000
"""
import hashlib
import http.server
import json
import re
import shutil
import sys
from functools import partial
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / 'src'
VERSION = '2.0.2'

# Order matters only for code that runs at load time; everything else is functions.
JS_ORDER = [
    'i18n.js', 'rng.js', 'hex.js', 'rules.js', 'levels.js', 'hint.js', 'store.js',
    'audio.js', 'haptics.js', 'themes.js', 'gift.js', 'render.js', 'anim.js', 'ui.js',
    'game.js', 'main.js',
]


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)


def page(js, css, artifact):
    tpl = (SRC / 'index.template.html').read_text(encoding='utf-8')
    info = json.dumps({'version': VERSION, 'artifact': artifact})
    script = '(function () {\n"use strict";\nwindow.HB_BUILD = ' + info + ';\n' + js + '\n})();'
    html = tpl.replace('/*CSS*/', css).replace('/*JS*/', script)
    if artifact:
        html = re.sub(r'<!--PWA-->.*?<!--/PWA-->\n?', '', html, flags=re.S)
    else:
        html = html.replace('<!--PWA-->\n', '').replace('<!--/PWA-->\n', '')
    return html


def build():
    js = '\n'.join('// ===== ' + name + ' =====\n' + (SRC / name).read_text(encoding='utf-8') for name in JS_ORDER)
    if '</script' in js.lower():
        sys.exit('A source file contains "</script", which would break the page.')
    css = (SRC / 'style.css').read_text(encoding='utf-8')

    docs = ROOT / 'docs'
    index = page(js, css, artifact=False)
    write(docs / 'index.html', index)
    manifest = (SRC / 'manifest.webmanifest').read_text(encoding='utf-8')
    json.loads(manifest)  # fail early on a broken manifest
    write(docs / 'manifest.webmanifest', manifest)
    digest = hashlib.sha256((index + manifest).encode('utf-8'))
    (docs / 'icons').mkdir(parents=True, exist_ok=True)
    for icon in sorted((ROOT / 'assets' / 'icons').glob('*.png')):
        shutil.copy2(icon, docs / 'icons' / icon.name)
        digest.update(icon.read_bytes())
    version = VERSION + '-' + digest.hexdigest()[:10]
    write(docs / 'sw.js', (SRC / 'sw.template.js').read_text(encoding='utf-8').replace('__VERSION__', version))
    write(docs / '.nojekyll', '')
    write(ROOT / 'build' / 'artifact.html', page(js, css, artifact=True))
    size = (docs / 'index.html').stat().st_size // 1024
    print(f'Hexa Bloom {version}: docs/index.html {size} KB, build/artifact.html written')


def serve():
    handler = partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT / 'docs'))
    print('Serving docs/ at http://localhost:8000  (Ctrl+C to stop)')
    http.server.ThreadingHTTPServer(('', 8000), handler).serve_forever()


if __name__ == '__main__':
    build()
    if '--serve' in sys.argv:
        serve()
