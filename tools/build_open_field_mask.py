#!/usr/bin/env python3
"""ผังชนของทุ่งมอนสเตอร์แบบเปิดโล่ง จากภาพที่เจ้าของทำด้วย ChatGPT (V2-R96)

ภาพ: assets/maps_src/field.png (ภาพ A ที่เจ้าของส่งมา 2026-12-05, 1536 × 1024)
วิธี: นับพิกเซล "สิ่งกีดขวาง" ในแต่ละช่อง 32 × 32 — เงาเข้มของต้นไม้ หินสีเทา น้ำ
      ช่องที่มีสิ่งกีดขวาง ≥ OBST เป็นช่องชน · เก็บเฉพาะพื้นที่ที่เดินต่อถึงทางออก · แก้ด้วยมือใน FIX
      ย้ายจุดเกิดมอนสเตอร์ที่ตกบนช่องชนไปช่องเดินได้ที่ใกล้ที่สุด (ห่างสิ่งกีดขวาง ≥ 1 ช่อง)
ผล:  assets/maps/field.mask.txt · assets/maps_src/field_spawns.json · docs/evidence/field_r96_mask.png
รัน: python3 tools/build_open_field_mask.py
"""
import json, os, sys
from collections import deque
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T, COLS, ROWS = 32, 48, 32
OBST = .22
EXITS = [(0, 15), (0, 16)]   # ทางดินในภาพชนขอบซ้ายที่แถว 15–16
SPAWNS = [('หมาป่า', 8, 6, 3), ('หมูป่า', 5, 12, 3), ('กระต่ายมีเขา', 12, 18, 2), ('ก็อบลิน', 10, 25, 2), ('เสือ', 27, 12, 1),
          ('หมีเขา', 41, 14, 1), ('โกเลมหิน', 32, 3, 1), ('กระทิงผี', 23, 23, 1), ('วิญญาณไม้', 40, 26, 1)]
START = (2, 15)
FIX = {}   # {(x, y): '.' หรือ '#'} แก้ด้วยมือหลังตรวจภาพ


def obstacle(p):
    r, g, b = p
    l = .3 * r + .59 * g + .11 * b
    mx, mn = max(p), min(p)
    if l < 95:                                  # เงา/ใบไม้เข้ม/ลำต้น/ขอบหิน
        return True
    if b > r + 40 and b > g - 30:               # น้ำ
        return True
    if (mx - mn) < 45 and l < 215:              # หินสีเทา/ขาวหม่น
        return True
    return False


def build():
    img = Image.open(os.path.join(ROOT, 'assets/maps_src/field.png')).convert('RGB').resize((COLS * T, ROWS * T))
    px = img.load()
    m = []
    for y in range(ROWS):
        row = []
        for x in range(COLS):
            k = t = 0
            for j in range(1, T, 3):
                for i in range(1, T, 3):
                    t += 1; k += obstacle(px[x * T + i, y * T + j])
            row.append('#' if k / t >= OBST else '.')
        m.append(row)
    for (x, y), c in FIX.items():
        m[y][x] = c
    for x, y in EXITS:
        m[y][x] = 'E'
    seen = {EXITS[0]}; q = deque([EXITS[0]])
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < COLS and 0 <= ny < ROWS and (nx, ny) not in seen and m[ny][nx] != '#':
                seen.add((nx, ny)); q.append((nx, ny))
    for y in range(ROWS):
        for x in range(COLS):
            if m[y][x] != '#' and (x, y) not in seen:
                m[y][x] = '#'
    assert START in seen, 'จุดเริ่มต้องเดินถึง'
    # จุดเกิดมอนสเตอร์: ช่องเดินได้ที่ใกล้ที่สุด และรอบ ๆ (3×3) เดินได้ทั้งหมด
    good = lambda x, y: all(0 <= x + a < COLS and 0 <= y + b < ROWS and m[y + b][x + a] != '#' for a in (-1, 0, 1) for b in (-1, 0, 1))
    spawns, moved = [], []
    for ty, x0, y0, n in SPAWNS:
        best = min((c for c in seen if good(*c)), key=lambda c: (c[0] - x0) ** 2 + (c[1] - y0) ** 2)
        if best != (x0, y0):
            moved.append((ty, (x0, y0), best))
        spawns.append({'type': ty, 'tx': best[0], 'ty': best[1], 'count': n})
    rows = [''.join(r) for r in m]
    return img, rows, spawns, moved


def main():
    img, rows, spawns, moved = build()
    open(os.path.join(ROOT, 'assets/maps/field.mask.txt'), 'w', encoding='utf-8').write('\n'.join(rows) + '\n')
    json.dump(spawns, open(os.path.join(ROOT, 'assets/maps_src/field_spawns.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    im = img.convert('RGBA'); ov = Image.new('RGBA', im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    for y, r in enumerate(rows):
        for x, c in enumerate(r):
            if c == '#':
                d.rectangle([x * T, y * T, x * T + T - 1, y * T + T - 1], fill=(230, 40, 40, 100))
            elif c == 'E':
                d.rectangle([x * T, y * T, x * T + T - 1, y * T + T - 1], outline=(250, 220, 60, 255), width=4)
    for s in spawns:
        x, y = s['tx'], s['ty']; d.ellipse([x * T + 2, y * T + 2, x * T + 30, y * T + 30], outline=(255, 255, 0, 255), width=4)
    im.alpha_composite(ov); im.convert('RGB').save(os.path.join(ROOT, 'docs/evidence/field_r96_mask.png'))
    walk = sum(c != '#' for r in rows for c in r)
    print('เดินได้ %d%%' % (walk * 100 // (COLS * ROWS)), '| ย้ายจุดเกิด', moved)


if __name__ == '__main__':
    main()
