#!/usr/bin/env python3
"""เขียนชุดคำสั่ง ChatGPT สำหรับผังทุ่งกว้างทุกโซน (V2-R101) จาก THEMES ใน tools/design_open_zones.py
ผล: docs/prompts/open_zones_chatgpt.md · รัน: python3 tools/write_open_prompts.py"""
import json, os, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from design_open_zones import THEMES, KIND, EDGE, world
info = world()
NAMES = {'rock': 'GREY', 'tree': 'GREEN (mid-dark)', 'water': 'BLUE', 'bamboo': 'YELLOW-GREEN', 'jungle': 'VERY DARK TEAL-GREEN',
         'ore': 'LIGHT CYAN', 'wood': 'BROWN', 'snow': 'WHITE'}
EDGE_NAME = {'forest': 'DARK GREEN', 'bamboo': 'OLIVE GREEN', 'jungle': 'VERY DARK GREEN', 'cliff': 'DARK GREY-BROWN', 'rockwall': 'DARK GREY-BROWN'}
out = ["""# ชุดคำสั่งภาพ "ทุ่งกว้าง" ทุกโซน (สำหรับ ChatGPT) — V2-R101

เจ้าของสั่ง 2026-12-05: เปลี่ยนทุกโซนเป็นทุ่งกว้าง · คงหมู่บ้านกางเขาไว้ · เหมืองแยก 6 โซนเหมือนเดิม
ผังสร้างโดย `python3 tools/design_open_zones.py` (คงทางออก จุดลงจากโซนอื่น จุดเกิดมอนสเตอร์ และบอสไว้ทุกจุด) · ภาพรวม: `docs/prompts/ref/open_zones_overview.png`

สถานะ: **ออกแบบแล้ว** — รอเจ้าของสร้างภาพ (ทำทีละโซน ส่งกลับพร้อมบอกชื่อโซน เช่น "field2")

## วิธีใช้ (ทุกโซนเหมือนกัน)

1. เปิดแชทใหม่ใน ChatGPT แนบภาพ 4 ภาพตามลำดับ:
   1. `docs/prompts/ref/style_open_field.jpg` — สไตล์ (ทุ่งมอนสเตอร์ที่เจ้าของอนุมัติแล้ว)
   2. `docs/prompts/ref/zone_<โซน>_open_mask.png` — ผังเดินได้/ชน
   3. `docs/prompts/ref/zone_<โซน>_open_guide.png` — ชนิดสิ่งกีดขวางแต่ละกลุ่ม
   4. `docs/prompts/ref/zone_<โซน>_now.jpg` — บรรยากาศเดิมของโซน
2. คัดลอก Prompt ของโซนนั้นทั้งก้อนไปวาง
3. ส่งภาพ PNG 1536 × 1024 กลับมา — ภาพไม่จำเป็นต้องตรงผังทุกช่อง ผมทำผังชนจากตัวภาพเอง (แบบทุ่งมอนสเตอร์) แต่ทางออกกรอบเหลืองต้องอยู่ตำแหน่งเดิม

| ลำดับ | โซน | ชื่อในเกม | เดินได้ (ผัง) | ทางออก | บอส |
| --- | --- | --- | --- | --- | --- |
"""]
for i, z in enumerate(THEMES, 1):
    rows = json.load(open(os.path.join(ROOT, 'assets/maps_src', z + '_open.mask.json')))
    walk = sum(c != '#' for r in rows for c in r) * 100 // (48 * 32)
    out.append('| %d | `%s` | %s | %d%% | %d | %d |\n' % (i, z, info[z]['name'], walk, len(info[z]['exits']), len(info[z]['bosses'])))
for z, (kinds, edge, ground, mood) in THEMES.items():
    inner = any(0 < e['x'] < 47 and 0 < e['y'] < 31 for e in info[z]['exits'])
    legend = '\n'.join('%s = %s,' % (NAMES[k], KIND[k][1]) for k, _ in kinds)
    exit_line = ('Yellow boxes are exits. Exits on the map border must be a clear path running off the edge. '
                 'Exits inside the map must be a clearly visible stone stairway, tunnel mouth or glowing portal stone exactly on the yellow box, reachable by the open ground around it.'
                 if inner else 'Yellow boxes on the map border are exits and must be a clear path running off the edge at exactly that position.')
    out.append("""
## `%s` — %s

แนบ: `style_open_field.jpg` · `zone_%s_open_mask.png` · `zone_%s_open_guide.png` · `zone_%s_now.jpg`

```
Original artwork only. Do not copy or imitate any existing commercial game's maps, tiles, objects or style.
Create a new top-down three-quarter view pixel-art map for a mobile RPG set in the northern mountains of a Hmong-themed world:
%s. Canvas exactly 1536 x 1024 px, full-bleed, no border.

Image 1 is the style reference: match its crisp pixel art, pixel density, dark outlines, saturated colors, soft top-lit shading
and its OPEN layout: most of the map is calm open ground where many players can walk freely in any direction.
Image 2 is the walkable layout (48 x 32 cells of 32 px): GREEN = open walkable ground, RED = obstacles. Follow it closely.
Image 3 shows what each obstacle group is:
%s
%s around the border = %s (the map boundary),
CREAM = a winding walkable dirt trail.
%s
Keep open ground low-contrast with only tiny scattered details (pebbles, grass tufts, small flowers) and nothing that looks like an obstacle.
Obstacles sit only on RED cells and look solid and tall. Image 4 shows the current mood of this area for colors and atmosphere only; do not follow its layout.

NO text, NO letters, NO numbers, NO grid lines, NO UI, NO minimap, NO characters, NO monsters, NO arrows.
Output one PNG, 1536 x 1024.
```
""" % (z, info[z]['name'], z, z, z, mood, legend, EDGE_NAME[edge], EDGE[edge][1], exit_line))
out.append("""
## ส่งภาพกลับมาแล้วผมจะทำ (ต่อโซน)

1. ทำผังชนจากตัวภาพ (แบบ `tools/build_open_field_mask.py`) ตรวจว่าทางออก จุดลง จุดเกิด และบอส เดินถึง — ย้ายจุดเกิดที่ตกบนสิ่งกีดขวางไปพื้นที่ใกล้สุด
2. ใส่ลงสำเนาเกม ส่งภาพในเกมจริงให้อนุมัติ
3. อนุมัติแล้วใส่ลงเกมจริง (สำรองไฟล์ก่อน) รันชุดทดสอบทั้งหมด
""")
open(os.path.join(ROOT, 'docs/prompts/open_zones_chatgpt.md'), 'w', encoding='utf-8').write(''.join(out))
print('เขียน docs/prompts/open_zones_chatgpt.md', len(THEMES), 'โซน')
