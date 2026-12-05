#!/usr/bin/env python3
"""รวมภาพอ้างอิง 4 ภาพของแต่ละโซนเป็นภาพเดียว (แนบใน ChatGPT บนมือถือได้ง่าย) — V2-R101
ผัง 2×2: บนซ้าย = สไตล์ · บนขวา = ผังเดินได้/ชน · ล่างซ้าย = ชนิดสิ่งกีดขวาง · ล่างขวา = บรรยากาศเดิม
ผล: docs/prompts/ref/pack_<zone>.png (1536 × 1024) · รัน: python3 tools/make_open_packs.py"""
import os, sys
from PIL import Image, ImageDraw
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from design_open_zones import THEMES
REF = os.path.join(ROOT, 'docs/prompts/ref')
for z in THEMES:
    files = ['style_open_field.jpg', 'zone_%s_open_mask.png' % z, 'zone_%s_open_guide.png' % z, 'zone_%s_now.jpg' % z]
    labels = ['1 STYLE', '2 LAYOUT (green walk / red block / yellow exit)', '3 OBSTACLE TYPES', '4 MOOD ONLY']
    sheet = Image.new('RGB', (1536, 1024), (0, 0, 0)); d = ImageDraw.Draw(sheet)
    for i, (f, lab) in enumerate(zip(files, labels)):
        im = Image.open(os.path.join(REF, f)).convert('RGB').resize((766, 510), Image.NEAREST if 'open_' in f else Image.LANCZOS)
        x, y = (i % 2) * 770, (i // 2) * 514
        sheet.paste(im, (x, y)); d.rectangle([x, y, x + 8 * len(lab) + 10, y + 18], fill=(0, 0, 0)); d.text((x + 5, y + 4), lab, fill=(255, 255, 0))
    sheet.save(os.path.join(REF, 'pack_%s.png' % z), optimize=True)
    print('pack_%s.png' % z)
