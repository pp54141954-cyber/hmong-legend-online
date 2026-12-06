#!/usr/bin/env python3
"""ผังชนของโซนทุ่งกว้างจากภาพ AI (V2-R103) — ต่อยอด build_open_field_mask.py ให้ใช้ได้ทุกโซน

ภาพ: assets/maps_src/<zone>_open.png (1536 × 1024 — field2 สร้างด้วย Canva 2026-12-05)
วิธี: นับพิกเซลสิ่งกีดขวางต่อช่อง 32 × 32 (เงาเข้ม/หินเทา/น้ำ) · ช่อง ≥ OBST = ชน · แก้มือใน FIX/OPEN
      เก็บเฉพาะพื้นที่ที่เดินถึงจากทางออกแรก · ทางออก/จุดลง/จุดเกิดมอนสเตอร์ ย้ายไปช่องเดินได้ที่ใกล้สุด
ผล:  assets/maps/<zone>_open.mask.txt (เฉพาะ apply) · assets/maps_src/<zone>_open_spawns.json · docs/evidence/<zone>_open_mask.png
รัน: python3 tools/build_open_zone_mask.py preview field2   → ดูภาพตรวจก่อน
     python3 tools/build_open_zone_mask.py apply field2     → เขียนผังชน แล้วใส่เกมด้วย tools/install_open_zone.py
"""
import json, os, sys
from collections import deque
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T, COLS, ROWS = 32, 48, 32
MISS = []

# ต่อโซน: exits = ช่องทางออกในภาพ (ทางดินชนขอบ/ประตู) ตามลำดับ exits ของเกม · land = จุดลงจากโซนอื่น
#          box = สี่เหลี่ยมบังคับชน (x0,y0,x1,y1) · open = สี่เหลี่ยมบังคับเดินได้
#          despeckle = ลบช่องชนเดี่ยวกลางลาน · land = จุดลงที่กำหนดเอง {โซนต้นทาง/_start: (x,y)} · spawn = ตำแหน่งที่ต้องการของจุดเกิดลำดับที่ i
CONF = {
    'field2': dict(
        obst=.22,
        exits=[(29, 31, 2, 1), (47, 9, 1, 2), (8, 3, 2, 1), (26, 5, 2, 1)],   # village2 · field · ลำธารเหมือง · bamboo
        open=[(29, 26, 30, 31), (43, 10, 46, 10), (46, 9, 47, 9), (8, 4, 9, 5), (26, 6, 27, 6)],  # ทางล่าง · ทางขวา · ปากถ้ำ · บันไดประตูหิน
        box=[],
        land={'field': (45, 10), 'village2': (29, 28), '_start': (29, 28)},   # หน้าทางออกขวา · บนทางดินล่าง
        spawn={0: (27, 23)},   # กระต่ายตัวแรก: ห่างจุดเริ่ม ~5 ช่อง (เดิมห่าง 5 ช่อง)
    ),
    'bamboo': dict(
        obst=.22,
        exits=[(0, 10, 1, 1), (47, 10, 1, 1)],                                   # field2 · rainforest
        open=[(0, 10, 2, 10), (45, 10, 47, 10), (46, 9, 47, 9)],                 # ทางดินชนขอบซ้าย/ขวา
        box=[],
        land={'field2': (2, 10), 'rainforest': (45, 10), '_start': (2, 10)},
        despeckle=True,
    ),
    'rainforest': dict(   # ฤดูร้อน (V2-R106)
        obst=.22,
        exits=[(0, 9, 1, 1), (0, 19, 1, 1), (47, 11, 1, 1), (47, 22, 1, 1)],   # bamboo ×2 · mine_camp ×2
        open=[(0, 9, 2, 9), (0, 19, 2, 19), (45, 11, 47, 11), (45, 22, 47, 22)],
        box=[],
        land={'bamboo': (2, 9), 'mine_camp': (45, 11), '_start': (2, 9)},
        despeckle=True,
    ),
}


def obstacle(p):
    r, g, b = p
    l = .3 * r + .59 * g + .11 * b
    if l < 95:                                  # เงา ใบไม้เข้ม ลำต้น ขอบหิน
        return True
    if b > r + 40 and b > g - 30:               # น้ำ
        return True
    if (max(p) - min(p)) < 45 and l < 215:      # หินสีเทา
        return True
    return False


def frac(px, x, y):
    k = t = 0
    for j in range(1, T, 3):
        for i in range(1, T, 3):
            t += 1; k += obstacle(px[x * T + i, y * T + j])
    return k / t


def build(zone, spawns, lands):
    C = CONF[zone]
    img = Image.open(os.path.join(ROOT, 'assets/maps_src', zone + '_open.png')).convert('RGB').resize((COLS * T, ROWS * T))
    px = img.load()
    m = [['#' if frac(px, x, y) >= C['obst'] else '.' for x in range(COLS)] for y in range(ROWS)]
    if C.get('despeckle'):   # ช่องชนเดี่ยว ๆ กลางลานหญ้า (ก้อนกรวด/ดอกไม้) → เดินได้: รอบข้าง 8 ช่องเดินได้ ≥ 7
        sp_ = [(x, y) for y in range(1, ROWS - 1) for x in range(1, COLS - 1) if m[y][x] == '#'
               and sum(m[y + j][x + i] == '.' for i in (-1, 0, 1) for j in (-1, 0, 1) if i or j) >= 7]
        for x, y in sp_: m[y][x] = '.'
    for x0, y0, x1, y1 in C['box']:
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1): m[y][x] = '#'
    for x0, y0, x1, y1 in C['open']:
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1): m[y][x] = '.'
    ex = [(x + i, y + j) for x, y, w, h in C['exits'] for i in range(w) for j in range(h)]
    for x, y in ex: m[y][x] = 'E'
    seen = {ex[0]}; q = deque([ex[0]])
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < COLS and 0 <= ny < ROWS and (nx, ny) not in seen and m[ny][nx] != '#':
                seen.add((nx, ny)); q.append((nx, ny))
    for y in range(ROWS):
        for x in range(COLS):
            if m[y][x] != '#' and (x, y) not in seen: m[y][x] = '#'
    miss = [e for e in ex if e not in seen]
    MISS[:] = miss
    if miss: print('!! ทางออกเดินไม่ถึง', miss)
    good = lambda x, y, r: all(0 <= x + a < COLS and 0 <= y + b < ROWS and m[y + b][x + a] == '.' for a in range(-r, r + 1) for b in range(-r, r + 1))
    near = lambda x0, y0, r: min((c for c in seen if good(c[0], c[1], r)), key=lambda c: (c[0] - x0) ** 2 + (c[1] - y0) ** 2)
    want = [C.get('spawn', {}).get(i, (s['tx'], s['ty'])) for i, s in enumerate(spawns)]
    sp = [dict(s, tx=near(*w, 1)[0], ty=near(*w, 1)[1]) for s, w in zip(spawns, want)]
    ld = {k: (C.get('land', {})[k] if k in C.get('land', {}) else near(x, y, 1)) for k, (x, y) in lands.items()}
    for k, (x, y) in ld.items(): assert m[y][x] == '.' and (x, y) in seen, ('จุดลงต้องเดินได้', k)
    return img, [''.join(r) for r in m], sp, ld


def game_info(zone):
    import subprocess
    js = ("const W=require('./shared/world.js');const z=W.ZONES[%r];const L={};"
          "for(const[k,o]of Object.entries(W.ZONES))for(const e of o.exits||[])if(e.to===%r)L[k]=[e.tx,e.ty];"
          "process.stdout.write(JSON.stringify({bosses:(W.CFG.bosses[%r]||[]).map(b=>[b.tx,b.ty]),spawns:z.spawns,exits:z.exits,start:[Math.floor(z.start[0]/W.T),Math.floor(z.start[1]/W.T)],land:L}))") % (zone, zone, zone)
    return json.loads(subprocess.check_output(['node', '-e', js], cwd=ROOT))


def main():
    mode, zone = sys.argv[1], sys.argv[2]
    G = game_info(zone)
    lands = dict(G['land']); lands['_start'] = G['start']
    img, rows, sp, ld = build(zone, G['spawns'], lands)
    bad = [b for b in G['bosses'] if any(rows[b[1] + j][b[0] + i] == '#' for i in (-1, 0, 1) for j in (-1, 0, 1))]
    if bad: print('!! บอสยืนติดช่องชน', bad); MISS.extend(bad)
    im = img.convert('RGBA'); ov = Image.new('RGBA', im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    for y, r in enumerate(rows):
        for x, c in enumerate(r):
            b = [x * T, y * T, x * T + T - 1, y * T + T - 1]
            if c == '#': d.rectangle(b, fill=(230, 40, 40, 95))
            elif c == 'E': d.rectangle(b, outline=(250, 220, 60, 255), width=4)
    for s in sp:
        x, y = s['tx'], s['ty']; d.ellipse([x * T + 3, y * T + 3, x * T + 29, y * T + 29], outline=(255, 255, 0, 255), width=4)
    for k, (x, y) in ld.items():
        d.rectangle([x * T + 6, y * T + 6, x * T + 26, y * T + 26], outline=(0, 200, 255, 255), width=4)
    for i in range(0, COLS, 4): d.text((i * T + 2, 2), str(i), fill=(255, 255, 255, 255))
    for j in range(0, ROWS, 4): d.text((2, j * T + 2), str(j), fill=(255, 255, 255, 255))
    im.alpha_composite(ov)
    os.makedirs(os.path.join(ROOT, 'docs/evidence'), exist_ok=True)
    out = os.path.join(ROOT, 'docs/evidence', zone + '_open_mask.png'); im.convert('RGB').save(out)
    walk = sum(c != '#' for r in rows for c in r)
    json.dump({'spawns': sp, 'land': ld}, open(os.path.join(ROOT, 'assets/maps_src', zone + '_open_spawns.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print(zone, 'เดินได้ %d%%' % (walk * 100 // (COLS * ROWS)), '| จุดลง', ld, '→', os.path.relpath(out, ROOT))
    if mode == 'apply':
        assert not MISS, 'ทางออกเดินไม่ถึง %s' % MISS
        open(os.path.join(ROOT, 'assets/maps', zone + '_open.mask.txt'), 'w', encoding='utf-8').write('\n'.join(rows) + '\n')
        print('เขียน assets/maps/%s_open.mask.txt แล้ว (ใส่เกมด้วย tools/install_open_zone.py)' % zone)


if __name__ == '__main__':
    main()
