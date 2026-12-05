#!/usr/bin/env python3
"""เปิดช่องทางดินที่เห็นในภาพแต่ผังชนปิดไว้ (V2-R93)

โซนถ้ำ 6 โซนตัดมาจากภาพใหญ่แผ่นเดียว ทางดินที่ "เป็นของโซนข้างเคียง" ในภาพเดิมจึงถูกปิดทั้งที่ผู้เล่นเห็นเป็นถนน
เครื่องมือนี้ขยายพื้นที่เดินได้ออกไปตามช่องที่เป็นทางดิน (สีทางดิน ≥ THR ของช่อง) ที่ต่อจากพื้นที่เดินได้เดิมเท่านั้น
(ไม่เปิดเกาะทางดินที่ไม่ต่อกัน ไม่แตะช่องน้ำ/ทางออก ไม่ปิดช่องใดเพิ่ม)

โหมด open-preview / open-apply (V2-R94): นับหญ้าโล่งด้วย → แผนที่เปิดโล่งเดินได้กว้าง
รัน: python3 tools/open_road_cells.py preview <zone ...>   → docs/evidence/roads_<zone>.png (ฟ้า = ช่องที่จะเปิด)
     python3 tools/open_road_cells.py apply <zone ...>     → assets/maps/<zone>.mask.txt
     แล้ว python3 tools/embed_maps.py && node tools/extract-shared.js
"""
import os, sys
from collections import deque
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from build_clean_masks import is_dirt, is_lawn  # noqa: E402

T, COLS, ROWS = 32, 48, 32
THR = .6
# ช่องที่สีคล้ายทางดินแต่ไม่ใช่ทาง (ตรวจจากภาพ preview ด้วยตา) — (x0, y0, x1, y1) รวมขอบ
DENY = {
    'mine_station': [(36, 15, 47, 21), (42, 9, 44, 13)],  # หลังคาไม้ของโรงรถแร่ · หินริมทาง
    'mine_tunnel': [(17, 27, 24, 29), (34, 22, 36, 24)],  # หญ้าบนหน้าผา
}


LAWN = False   # โหมด open (V2-R94): นับหญ้าโล่งสีสว่างเป็นพื้นเดินได้ด้วย (แบบแผนที่เปิดโล่ง)


def frac(img, x, y):
    px = img.load(); n = k = 0
    for j in range(2, T, 3):
        for i in range(2, T, 3):
            p = px[x * T + i, y * T + j]
            n += 1; k += is_dirt(p) or (LAWN and is_lawn(p))
    return k / n


def grow(zone):
    mask = [list(r) for r in open(os.path.join(ROOT, 'assets/maps', zone + '.mask.txt'), encoding='utf-8').read().split()]
    img = Image.open(os.path.join(ROOT, 'game/maps', zone + '.webp')).convert('RGB').resize((COLS * T, ROWS * T))
    walk = lambda c: c in '.E'
    q = deque((x, y) for y in range(ROWS) for x in range(COLS) if walk(mask[y][x]))
    added = []
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < COLS and 0 <= ny < ROWS and mask[ny][nx] == '#' and frac(img, nx, ny) >= THR \
                    and not any(a <= nx <= c and b <= ny <= d for a, b, c, d in DENY.get(zone, [])):
                mask[ny][nx] = '.'; added.append((nx, ny)); q.append((nx, ny))
    return mask, added, img


def preview(zone, mask, added, img):
    im = img.convert('RGBA'); ov = Image.new('RGBA', im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    A = set(added)
    for y in range(ROWS):
        for x in range(COLS):
            r = [x * T, y * T, x * T + T - 1, y * T + T - 1]
            if (x, y) in A:
                d.rectangle(r, fill=(0, 220, 255, 120), outline=(0, 255, 255, 255))
            elif mask[y][x] == '#':
                d.rectangle(r, fill=(0, 0, 0, 120))
    im.alpha_composite(ov)
    out = os.path.join(ROOT, 'docs/evidence', ('open_%s.png' if LAWN else 'roads_%s.png') % zone)
    im.convert('RGB').resize((COLS * T * 2 // 3, ROWS * T * 2 // 3)).save(out)
    return out


def main():
    global LAWN
    mode, zones = sys.argv[1], sys.argv[2:]
    if mode.startswith('open-'):
        LAWN = True; mode = mode[5:]
    for z in zones:
        mask, added, img = grow(z)
        if mode == 'preview':
            w1 = sum(c in '.E' for r in mask for c in r); w0 = w1 - len(added)
            print(z, 'จะเปิด', len(added), 'ช่อง · เดินได้ %d%% → %d%%' % (w0 * 100 // (COLS * ROWS), w1 * 100 // (COLS * ROWS)), '→', os.path.relpath(preview(z, mask, added, img), ROOT))
        elif mode == 'apply':
            open(os.path.join(ROOT, 'assets/maps', z + '.mask.txt'), 'w', encoding='utf-8').write('\n'.join(''.join(r) for r in mask) + '\n')
            print(z, 'เปิดแล้ว', len(added), 'ช่อง')


if __name__ == '__main__':
    main()
