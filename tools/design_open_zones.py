#!/usr/bin/env python3
"""ออกแบบผังทุ่งกว้างให้หลายโซนอัตโนมัติ (V2-R101) — ต่อยอดจาก tools/design_open_layout.py (ทุ่งมอนสเตอร์)

อ่านจากเกม (shared/world.js): ทางออก · จุดลงจากโซนอื่น · จุดเกิดมอนสเตอร์ · บอส · จุดเริ่ม แล้วคงไว้ทั้งหมด
ผัง: ทางดินเชื่อมทุกทางออกกับลานกลาง → กลุ่มสิ่งกีดขวางตามธีมของโซน (ไม่ทับทาง/จุดสำคัญ) → แนวขอบรอบแผนที่
ตรวจ: ทุกจุดสำคัญต้องเดินถึงกัน · ช่องเดินได้ที่ไปไม่ถึงจะกลายเป็นสิ่งกีดขวาง · ผลเหมือนเดิมทุกครั้ง (seed ตามชื่อโซน)

ผลต่อโซน:
  assets/maps_src/<zone>_open.mask.json        ผังที่วางแผนไว้ ('.' เดินได้ '#' ชน 'E' ทางออก)
  docs/prompts/ref/zone_<zone>_open_mask.png     เขียว = เดินได้ · แดง = ชน · กรอบเหลือง = ทางออก
  docs/prompts/ref/zone_<zone>_open_guide.png    สีบอกชนิดสิ่งกีดขวาง (ดู KIND) · กรอบเหลือง = ทางออก
  docs/prompts/ref/open_zones_overview.png       ภาพรวมทุกโซน
รัน: python3 tools/design_open_zones.py [zone ...]   (ไม่ระบุ = ทุกโซนใน THEMES)
"""
import json, math, os, random, subprocess, sys
from collections import deque
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from zone_mask_ref import cells_layer, exits_layer, T, COLS, ROWS, W, H  # noqa: E402

# ชนิดสิ่งกีดขวาง: สีในภาพนำทาง · คำบรรยายภาษาอังกฤษสำหรับชุดคำสั่ง
KIND = {
    'tree': ((40, 110, 50), 'groves of 3-6 broadleaf trees with dense canopies'),
    'rock': ((150, 150, 150), 'clusters of tall mossy rock spires and boulders'),
    'water': ((70, 150, 230), 'a small pond or stream pool with a rocky rim and reeds'),
    'bamboo': ((175, 205, 80), 'dense clumps of tall green bamboo'),
    'jungle': ((20, 90, 60), 'clumps of large jungle trees with vines and giant leaves'),
    'ore': ((120, 210, 225), 'piles of ore rock with glowing blue crystals'),
    'wood': ((150, 100, 55), 'wooden mining structures: sheds, crates, ore carts on short rail pieces, scaffolding'),
    'snow': ((235, 240, 248), 'snow-capped rock outcrops and icy boulders'),
}
# ธีม: (ชนิดสิ่งกีดขวางกับน้ำหนัก, ขอบ, สีพื้น, คำบรรยายพื้น/บรรยากาศ)
THEMES = {
    'field2': ([('tree', 3), ('rock', 3), ('water', 1)], 'forest', (132, 196, 92),
               'a sunny open meadow with short grass and wildflowers; a waterfall may appear inside the forest edge at the top'),
    'bamboo': ([('bamboo', 4), ('rock', 2)], 'bamboo', (140, 190, 95),
               'a wide grassy clearing inside a bamboo valley, light mist, soft green tones'),
    'rainforest': ([('jungle', 4), ('water', 2), ('rock', 1)], 'jungle', (110, 175, 80),
                   'a wide rainforest clearing with lush ground cover and small streams, warm humid light'),
    'peak': ([('rock', 3), ('snow', 2)], 'cliff', (150, 185, 120),
             'a wide alpine plateau on a mountain top with short tough grass and stones; a sea of clouds beyond the cliff edge'),
    'mine_camp': ([('wood', 3), ('rock', 2), ('ore', 1)], 'rockwall', (178, 160, 122),
                  'a wide open mining camp yard of packed earth and gravel'),
    'mine_tunnel': ([('rock', 3), ('ore', 2), ('wood', 1)], 'rockwall', (165, 150, 120),
                    'a wide rocky yard in front of mine tunnels, packed earth and gravel, torch light'),
    'mine_plaza': ([('rock', 3), ('ore', 2)], 'rockwall', (176, 168, 150),
                   'a wide stone-paved plaza in the middle of a mine, cracked stone tiles and gravel'),
    'mine_river': ([('water', 2), ('rock', 3), ('ore', 1)], 'rockwall', (170, 160, 125),
                   'a wide gravel riverbank inside a mine with small clear water pools'),
    'mine_station': ([('wood', 3), ('ore', 2), ('rock', 1)], 'rockwall', (178, 160, 122),
                     'a wide ore-cart station yard of packed earth; rails only inside obstacle areas'),
    'mine_cliff': ([('rock', 4), ('ore', 1)], 'cliff', (165, 155, 130),
                   'a wide windy rocky ledge high on a cliff, gravel ground'),
}
EDGE = {'forest': ((30, 80, 40), 'dense forest'), 'bamboo': ((80, 125, 45), 'dense bamboo forest'),
        'jungle': ((15, 60, 35), 'dense jungle'), 'cliff': ((95, 90, 85), 'cliff edge and rock wall'),
        'rockwall': ((85, 75, 70), 'solid mine rock wall')}


def world():
    js = ("const W=require('./shared/world.js');const o={};for(const[k,z]of Object.entries(W.ZONES)){"
          "o[k]={name:z.name,exits:z.exits||[],spawns:(z.spawns||[]).map(s=>[s.tx,s.ty]),start:z.start?[Math.floor(z.start[0]/W.T),Math.floor(z.start[1]/W.T)]:null,"
          "bosses:(W.CFG.bosses[k]||[]).map(b=>[b.tx,b.ty]),land:[]}}"
          "for(const[k,z]of Object.entries(W.ZONES))for(const e of z.exits||[])if(o[e.to])o[e.to].land.push([e.tx,e.ty]);"
          "process.stdout.write(JSON.stringify(o))")
    return json.loads(subprocess.check_output(['node', '-e', js], cwd=ROOT))


def build(zone, info):
    kinds, edge, ground, _ = THEMES[zone]
    rng = random.Random('open-' + zone)
    kind = [[None] * COLS for _ in range(ROWS)]
    exits = {(e['x'] + i, e['y'] + j) for e in info['exits'] for i in range(e['w']) for j in range(e['h'])}
    keep = [(x, y, 3) for x, y in info['spawns']] + [(x, y, 4) for x, y in info['bosses']] + \
           [(x, y, 2) for x, y in exits] + [(x, y, 2) for x, y in info['land']] + ([(*info['start'], 2)] if info['start'] else [])
    keep = [(min(COLS - 1, max(0, x)), min(ROWS - 1, max(0, y)), r) for x, y, r in keep]
    # ขอบแผนที่หนา 1–3 ช่อง แบบคลื่น
    ph = rng.random() * 6
    th = lambda u, k: max(1, min(3, round(1.9 + .9 * math.sin(u * .42 + ph + k) + .5 * math.sin(u * 1.1 + ph * 2 + k))))
    for y in range(ROWS):
        for x in range(COLS):
            if y < th(x, 0) or y >= ROWS - th(x, 2) or x < th(y, 4) or x >= COLS - th(y, 6):
                kind[y][x] = 'edge'
    # ทางดิน: จากทุกทางออก/จุดลง ไปยังลานกลาง (กลางจุดเกิดมอนสเตอร์ หรือกลางแผนที่)
    pts = info['spawns'] or [(COLS // 2, ROWS // 2)]
    hub = (round(sum(p[0] for p in pts) / len(pts)), round(sum(p[1] for p in pts) / len(pts)))
    hub = (min(COLS - 5, max(4, hub[0])), min(ROWS - 5, max(4, hub[1])))
    path = set()
    # รวมทางออก/จุดลงที่อยู่ใกล้กัน (≤ 4 ช่อง) เป็นกลุ่มเดียว → ทางดินเส้นเดียวต่อกลุ่ม · ทางโค้งแบบเส้นทางธรรมชาติ (เบซิเยร์)
    ends = sorted({(min(COLS - 1, max(0, x)), min(ROWS - 1, max(0, y))) for x, y in list(exits) + [tuple(p) for p in info['land']]})
    groups = []
    for pnt in ends:
        g = next((g for g in groups if any(abs(pnt[0] - q[0]) + abs(pnt[1] - q[1]) <= 4 for q in g)), None)
        (g.append(pnt) if g else groups.append([pnt]))
    def mark(x, y, w):
        for dx in range(w):
            for dy in range(w):
                qx, qy = x + dx, y + dy
                if 0 <= qx < COLS and 0 <= qy < ROWS:
                    path.add((qx, qy))
    for g in groups:
        for (ex, ey) in g:                      # ช่องย่อยในกลุ่มต่อเข้ากับจุดแรกของกลุ่ม
            ax, ay = g[0]
            for t in range(0, 11):
                mark(round(ex + (ax - ex) * t / 10), round(ey + (ay - ey) * t / 10), 1)
        sx, sy = g[0]; hx, hy = hub
        mx, my = (sx + hx) / 2, (sy + hy) / 2
        nx, ny = -(hy - sy), (hx - sx); L = math.hypot(nx, ny) or 1
        bend = rng.uniform(-.35, .35) * math.hypot(hx - sx, hy - sy)
        cx, cy = mx + nx / L * bend, my + ny / L * bend
        n = int(math.hypot(hx - sx, hy - sy) * 3) + 2
        for k in range(n + 1):
            t = k / n
            x = (1 - t) ** 2 * sx + 2 * (1 - t) * t * cx + t * t * hx
            y = (1 - t) ** 2 * sy + 2 * (1 - t) * t * cy + t * t * hy
            mark(int(round(x)), int(round(y)), 2)
    for x, y in path:
        if kind[y][x] == 'edge' and not (x in (0, COLS - 1) or y in (0, ROWS - 1)) or (x, y) in exits:
            kind[y][x] = None
    # จุดสำคัญโล่ง
    for cx, cy, r in keep:
        for y in range(max(1, cy - r), min(ROWS - 1, cy + r + 1)):
            for x in range(max(1, cx - r), min(COLS - 1, cx + r + 1)):
                kind[y][x] = None
    for x, y in list(exits) + [(min(COLS - 1, max(0, x)), min(ROWS - 1, max(0, y))) for x, y in info['land']]:
        kind[y][x] = None   # ทางออก/จุดลงที่อยู่บนขอบแผนที่ต้องเปิด (ทางดินต่อเข้ามาแล้ว)
    # กลุ่มสิ่งกีดขวาง
    bag = [k for k, w in kinds for _ in range(w)]
    placed, tries = 0, 0
    while placed < 13 and tries < 4000:
        tries += 1
        k = rng.choice(bag); rx = rng.uniform(1.4, 3.0); ry = rng.uniform(1.2, 2.4)
        if k == 'water':
            rx, ry = rx * 1.2, ry * 1.1
        cx, cy = rng.uniform(4, COLS - 5), rng.uniform(4, ROWS - 5)
        cells = [(x, y) for y in range(ROWS) for x in range(COLS)
                 if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 + .18 * math.sin(x * 2.1 + y * 1.3)]
        if not cells or any(kind[y][x] not in (None,) for x, y in cells):
            continue
        if any((x, y) in path for x, y in cells):
            continue
        if any(math.hypot(x - kx, y - ky) <= r + 1 for x, y in cells for kx, ky, r in keep):
            continue
        # เว้นระยะจากกลุ่มอื่น ≥ 2 ช่อง
        if any(kind[y + dy][x + dx] not in (None, 'edge') for x, y in cells for dx in (-2, -1, 0, 1, 2) for dy in (-2, -1, 0, 1, 2)
               if 0 <= x + dx < COLS and 0 <= y + dy < ROWS):
            continue
        for x, y in cells:
            kind[y][x] = k
        placed += 1
    mask = [['E' if (x, y) in exits else ('.' if kind[y][x] is None else '#') for x in range(COLS)] for y in range(ROWS)]
    # ทุกช่องเดินได้ต้องต่อถึงกัน (เริ่มจากทางออกแรก)
    s0 = sorted(exits)[0]
    seen = {s0}; q = deque([s0])
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < COLS and 0 <= ny < ROWS and (nx, ny) not in seen and mask[ny][nx] != '#':
                seen.add((nx, ny)); q.append((nx, ny))
    for y in range(ROWS):
        for x in range(COLS):
            if mask[y][x] != '#' and (x, y) not in seen:
                mask[y][x] = '#'; kind[y][x] = 'edge'
    must = list(exits) + [tuple(p) for p in info['spawns']] + [tuple(p) for p in info['bosses']] + \
        [(min(COLS - 1, max(0, x)), min(ROWS - 1, max(0, y))) for x, y in info['land']]
    miss = [p for p in must if p not in seen]
    assert not miss, (zone, 'จุดสำคัญเดินไม่ถึง', miss)
    rows = [''.join(r) for r in mask]
    return rows, kind, path, placed


def draw(zone, rows, kind, path, info):
    kinds, edge, ground, _ = THEMES[zone]
    ex = [(e['x'], e['y'], e['w'], e['h']) for e in info['exits']]
    ref = os.path.join(ROOT, 'docs/prompts/ref')
    im = Image.new('RGBA', (W, H), (255, 255, 255, 255))
    im = Image.alpha_composite(im, cells_layer(rows, True)); im = Image.alpha_composite(im, exits_layer(ex, True))
    im.convert('RGB').save(os.path.join(ref, 'zone_%s_open_mask.png' % zone), optimize=True)
    g = Image.new('RGB', (W, H), ground); d = ImageDraw.Draw(g)
    for y in range(ROWS):
        for x in range(COLS):
            k = kind[y][x]
            c = EDGE[edge][0] if k == 'edge' else KIND[k][0] if k else ((222, 196, 140) if (x, y) in path else None)
            if c:
                d.rectangle([x * T, y * T, x * T + T - 1, y * T + T - 1], fill=c)
    g = Image.alpha_composite(g.convert('RGBA'), exits_layer(ex, True)).convert('RGB')
    g.save(os.path.join(ref, 'zone_%s_open_guide.png' % zone), optimize=True)
    return g


def main():
    info = world()
    zones = sys.argv[1:] or list(THEMES)
    tiles = []
    for z in zones:
        rows, kind, path, placed = build(z, info[z])
        json.dump(rows, open(os.path.join(ROOT, 'assets/maps_src', z + '_open.mask.json'), 'w', encoding='utf-8'))
        g = draw(z, rows, kind, path, info[z])
        walk = sum(c != '#' for r in rows for c in r) * 100 // (COLS * ROWS)
        print('%-13s เดินได้ %d%% · กลุ่มสิ่งกีดขวาง %d · ทางออก %d · จุดเกิด %d · บอส %d' % (z, walk, placed, len(info[z]['exits']), len(info[z]['spawns']), len(info[z]['bosses'])))
        tiles.append((z, info[z]['name'], walk, g))
    if len(tiles) > 1:
        tw, th_ = 384, 256
        sheet = Image.new('RGB', (4 * (tw + 10) + 10, ((len(tiles) + 3) // 4) * (th_ + 34) + 10), (20, 24, 22)); d = ImageDraw.Draw(sheet)
        for i, (z, name, walk, g) in enumerate(tiles):
            x, y = 10 + (i % 4) * (tw + 10), 10 + (i // 4) * (th_ + 34)
            sheet.paste(g.resize((tw, th_)), (x, y)); d.text((x, y + th_ + 6), '%s  walk %d%%' % (z, walk), fill=(255, 255, 255))
        sheet.save(os.path.join(ROOT, 'docs/prompts/ref/open_zones_overview.png'))


if __name__ == '__main__':
    main()
