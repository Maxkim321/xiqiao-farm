"""收集 src 中的全部文字 + 常用符号，子集化字体为 woff2。
运行：python scripts/subset_fonts.py
源字体在 fonts_src/（Fusion Pixel 12px zh_hans woff2 与 LXGW WenKai Regular ttf，均为 OFL 1.1）
"""
import glob
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

chars = set()
for f in glob.glob('src/**/*.js', recursive=True) + glob.glob('ui-demo/**/*.js', recursive=True) + glob.glob('ui-kit/**/*.js', recursive=True) + ['index.html', 'ui-demo/index.html', 'ui-kit/showcase.html']:
    try:
        chars |= set(open(f, encoding='utf-8').read())
    except Exception:
        pass
chars |= set(''.join(chr(c) for c in range(32, 127)))
chars |= set('×·→←↑↓✓✦…—「」《》【】（）！？，。：；、“”‘’～＋－%℃°•●○★☆♪♫▶◀▲▼¥')
chars = {c for c in chars if c not in '\r\n\t'}
txt = ''.join(sorted(chars))
os.makedirs('public/fonts', exist_ok=True)
open('public/fonts/glyphs.txt', 'w', encoding='utf-8').write(txt)
print('glyphs:', len(txt))

jobs = [
    ('fonts_src/fusion12/fusion-pixel-12px-proportional-zh_hans.ttf.woff2', 'public/fonts/fusion12-sub.woff2'),
    ('fonts_src/LXGWWenKai-Regular.ttf', 'public/fonts/wenkai-sub.woff2'),
]
for src, out in jobs:
    if not os.path.exists(src):
        print('missing source font:', src)
        sys.exit(1)
    cmd = [sys.executable, '-m', 'fontTools.subset', src, '--text-file=public/fonts/glyphs.txt',
           '--flavor=woff2', '--output-file=' + out]
    r = subprocess.run(cmd, capture_output=True, text=True)
    print(out, '->', os.path.getsize(out) if os.path.exists(out) else 'FAILED', 'bytes')
    if r.returncode != 0:
        print(r.stderr[-800:])
        sys.exit(1)
