#!/usr/bin/env python3
"""ผังแผนที่แบบ "เปิดโล่ง" (V2-R94) — พื้นเดินได้ส่วนใหญ่ สิ่งกีดขวางเป็นกลุ่ม ๆ แบบวิดีโอตัวอย่างของเจ้าของ

ผังเป็นตาราง 48 × 32 ช่อง (ช่องละ 32 px = ภาพ 1536 × 1024) ใช้ส่งให้ ChatGPT วาดภาพตาม แล้วใช้เป็นผังชนของเกม
คงทางออก จุดเกิด และจุดเกิดมอนสเตอร์ของโซนเดิมไว้ (เว้นรอบจุดเกิดมอนสเตอร์โล่งรัศมี 3 ช่อง)

ผล:
  assets/maps_src/<zone>_open.mask.json         ผังชน ('.' เดินได้ '#' ชน 'E' ทางออก)
  docs/prompts/ref/zone_<zone>_open_mask.png      ผังแบบเดียวกับชุดคำสั่งเดิม: เขียว = เดินได้ · แดง = ชน · กรอบเหลือง = ทางออก
  docs/prompts/ref/zone_<zone>_open_guide.png     ผังบอกชนิดสิ่งกีดขวาง: เทา = หิน · เขียวเข้ม = ต้นไม้ · ฟ้า = น้ำ · ครีม = ทางดิน (เดินได้)
รัน: python3 tools/design_open_layout.py field
"""
import json, math, os, sys
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from zone_mask_ref import cells_layer, exits_layer, T, COLS, ROWS, W, H  # noqa: E402

# กลุ่มสิ่งกีดขวาง: (ชนิด, ศูนย์กลาง x, y, รัศมี x, รัศมี y)
LAYOUTS = {
    'field': dict(
        exits=[(0, 14, 1, 2)],
        start=(2, 15),
        spawns=[(8, 6), (5, 12), (12, 18), (10, 25), (27, 12), (41, 14), (32, 3), (23, 23), (40, 26)],
        blobs=[('rock', 17, 8, 2.6, 2.0), ('tree', 20, 16, 2.2, 1.8), ('water', 33, 19, 4.2, 2.4),
               ('rock', 44, 7, 2.4, 2.2), ('tree', 4, 27, 2.2, 1.8), ('rock', 30, 27, 2.0, 1.6),
               ('tree', 16, 28, 2.0, 1.4), ('rock', 36, 9, 1.8, 1.5), ('tree', 24, 4, 2.2, 1.6),
               ('rock', 12, 12, 1.4, 1.2), ('tree', 45, 21, 1.6, 2.2), ('rock', 26, 18, 1.2, 1.0)],
        paths=[[(0, 15), (8, 15), (16, 13), (24, 13), (34, 14), (46, 15)], [(24, 13), (23, 19), (23, 25)]],
    ),
}
COL = {'rock': (150, 150, 150), 'tree': (40, 110, 50), 'water': (70, 150, 230), 'edge': (30, 80, 40)}


def build(zone):
    L = LAYOUTS[zone]
    kind = [[None] * COLS for _ in range(ROWS)]
    # ขอบแผนที่: แนวป่าหนา 1–3 ช่อง เป็นคลื่นนุ่ม ๆ (ไม่เป็นฟันเลื่อย)
    th = lambda u, ph: max(1, min(3, round(1.9 + .9 * math.sin(u * .42 + ph) + .5 * math.sin(u * 1.1 + ph * 2))))
    for y in range(ROWS):
        for x in range(COLS):
            if y < th(x, 0) or y >= ROWS - th(x, 2) or x < th(y, 4) or x >= COLS - th(y, 6):
                kind[y][x] = 'edge'
    for k, cx, cy, rx, ry in L['blobs']:
        for y in range(ROWS):
            for x in range(COLS):
                wob = 1 + .18 * math.sin(x * 2.1 + y * 1.3)
                if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= wob:
                    kind[y][x] = k
    # เว้นโล่ง: รอบจุดเกิดมอนสเตอร์ จุดเริ่ม และทางออก
    clear = [(sx, sy, 3) for sx, sy in L['spawns']] + [(L['start'][0], L['start'][1], 2)]
    for ex, ey, ew, eh in L['exits']:
        clear += [(ex + i, ey + j, 2) for i in range(ew) for j in range(eh)]
    for cx, cy, r in clear:
        for y in range(max(0, cy - r), min(ROWS, cy + r + 1)):
            for x in range(max(0, cx - r), min(COLS, cx + r + 1)):
                if kind[y][x] != 'edge' or (x, y) in [(ex + i, ey + j) for ex, ey, ew, eh in L['exits'] for i in range(ew) for j in range(eh)] \
                        or min(x, y, COLS - 1 - x, ROWS - 1 - y) > 0:
                    kind[y][x] = None
    # ทางดิน (เดินได้ ใช้บอกทางในภาพ)
    path = set()
    for pts in L['paths']:
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            n = max(abs(bx - ax), abs(by - ay)) * 2
            for i in range(n + 1):
                px, py = round(ax + (bx - ax) * i / n), round(ay + (by - ay) * i / n)
                for dy in (0, 1):
                    if 0 <= py + dy < ROWS and (kind[py + dy][px] is None or (kind[py + dy][px] == 'edge' and 0 < px < COLS - 1 and 0 < py + dy < ROWS - 1)):
                        kind[py + dy][px] = None; path.add((px, py + dy))
    exits = {(ex + i, ey + j) for ex, ey, ew, eh in L['exits'] for i in range(ew) for j in range(eh)}
    mask = [''.join('E' if (x, y) in exits else ('.' if kind[y][x] is None else '#') for x in range(COLS)) for y in range(ROWS)]
    return mask, kind, path


def check(zone, mask):
    from collections import deque
    L = LAYOUTS[zone]
    s = L['start']; seen = {s}; q = deque([s])
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < COLS and 0 <= ny < ROWS and (nx, ny) not in seen and mask[ny][nx] != '#':
                seen.add((nx, ny)); q.append((nx, ny))
    return seen


def prune(zone, mask, kind):
    """ช่องเดินได้ที่เดินไปไม่ถึงจากจุดเริ่ม (หลุมเล็กในแนวขอบ) → ป่า · จุดเกิดมอนสเตอร์และทางออกต้องเดินถึง"""
    seen = check(zone, mask); L = LAYOUTS[zone]
    rows = [list(r) for r in mask]
    for y in range(ROWS):
        for x in range(COLS):
            if rows[y][x] == '.' and (x, y) not in seen:
                rows[y][x] = '#'; kind[y][x] = 'edge'
    mask = [''.join(r) for r in rows]
    assert all((x, y) in seen for x, y in L['spawns']), 'จุดเกิดมอนสเตอร์ต้องเดินถึง'
    assert all((ex, ey) in seen for ex, ey, ew, eh in L['exits']), 'ทางออกต้องเดินถึง'
    return mask, sum(c != '#' for r in mask for c in r) * 100 / (COLS * ROWS)


def main():
    zone = sys.argv[1] if len(sys.argv) > 1 else 'field'
    mask, kind, path = build(zone)
    mask, pct = prune(zone, mask, kind)
    json.dump(mask, open(os.path.join(ROOT, 'assets/maps_src', zone + '_open.mask.json'), 'w', encoding='utf-8'))
    ref = os.path.join(ROOT, 'docs/prompts/ref')
    ex = LAYOUTS[zone]['exits']
    im = Image.new('RGBA', (W, H), (255, 255, 255, 255))
    im = Image.alpha_composite(im, cells_layer(mask, True)); im = Image.alpha_composite(im, exits_layer(ex, True))
    im.convert('RGB').save(os.path.join(ref, 'zone_%s_open_mask.png' % zone), optimize=True)
    g = Image.new('RGB', (W, H), (132, 196, 92)); d = ImageDraw.Draw(g)
    for y in range(ROWS):
        for x in range(COLS):
            c = COL.get(kind[y][x]) if kind[y][x] else ((222, 196, 140) if (x, y) in path else None)
            if c:
                d.rectangle([x * T, y * T, x * T + T - 1, y * T + T - 1], fill=c)
    g = Image.alpha_composite(g.convert('RGBA'), exits_layer(ex, True)).convert('RGB')
    g.save(os.path.join(ref, 'zone_%s_open_guide.png' % zone), optimize=True)
    print(zone, 'เดินได้ %.0f%%' % pct, '| ทางออก', len(ex), '| จุดเกิดมอนสเตอร์', len(LAYOUTS[zone]['spawns']))


if __name__ == '__main__':
    main()
