#!/usr/bin/env python3
"""สร้างแผนที่หมู่บ้านกางเขา (village2) จากชุดกระเบื้อง Kenney Tiny Town (CC0)

- ผังชน (มาสก์) คำนวณจากชนิดกระเบื้องที่วางจริง: ต้นไม้ พุ่มไม้ หิน กำแพง หลังคา รั้ว = ปิดทาง; หญ้า ทาง ลาน = เดินได้
- ใช้แม่แบบผังเดิม (assets/maps_src/village2_r74_mask.json) เพื่อให้ทางออกด้านล่างและจุดเกิดยังอยู่ที่เดิม
- ลานกลางหมู่บ้านและพื้นที่เริ่มต้นถูกล็อกให้เดินได้เสมอ, ตรวจว่าจุดเกิด ร้านค้า และทางออกเชื่อมถึงกัน
- ผลลัพธ์กำหนดได้แน่นอน (seed เดียวกัน) ทุกครั้งที่รัน

รัน: python3 tools/build_village2_tinytown.py            (เขียนไฟล์ใน assets/maps_src)
     python3 tools/build_village2_tinytown.py --style r84                 (แบบจัดผังใหม่ V2-R84)
     python3 tools/build_village2_tinytown.py --style r84 --install --game-dir <สำเนาเกม>   (ดูตัวอย่างโดยไม่แตะเกมจริง)
     python3 tools/build_village2_tinytown.py --install  (คัดลอกเข้า game/maps และฝังผังชนใน game/index.html)
"""
import json, os, random, shutil, sys
from collections import Counter, deque
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TILES = os.path.join(ROOT, 'assets/third_party/kenney-tiny-town/Tiles')
SRC = os.path.join(ROOT, 'assets/maps_src')
W, H = 48, 32
EXITS = [(x, 31) for x in range(23, 28)]        # ทางออกไป field2 (ต้องคงไว้)
START, NPC, LANDING = (24, 20), (22, 22), (25, 29)
PLAZA_BOX = [(x, y) for y in range(13, 19) for x in range(20, 29)]   # ลานกลางหมู่บ้าน (เดินได้เสมอ)
WALK = {'GRASS', 'FLOWER', 'PATH', 'PLAZA'}
GREEN = [4, 5, 16, 28, 6, 7, 8, 18, 19, 20, 30, 31, 32]
AUTUMN = [9, 11, 15, 27, 21, 22, 23, 33, 34, 35, 10]
ROLE_TILES = {'GRASS': [0, 0, 0, 1], 'FLOWER': [2, 2, 17, 29], 'PATH': [25, 25, 40, 41, 42], 'PLAZA': [43],
              'ROCK': [92, 111, 112, 113, 114, 126], 'WALL': [72, 73, 75], 'ROOF': [52, 53, 54], 'FENCE': [44, 45, 46]}
POLY = [(24, 31), (25, 29), (24, 25), (24, 20)]   # เส้นทางหลักจากทางออกถึงจุดเกิด


def build(out_dir):
    template = json.load(open(os.path.join(SRC, 'village2_r74_mask.json'), encoding='utf-8'))
    walk_old = [[c != '#' for c in row] for row in template]
    rng = random.Random(751)
    centers = [(rng.randrange(W), rng.randrange(H), i % 2) for i in range(7)]

    def palette_at(x, y):
        best = min(centers, key=lambda c: (c[0] - x) ** 2 + (c[1] - y) ** 2)
        return GREEN if best[2] == 0 else AUTUMN

    def near_poly(x, y, r=1):
        for (ax, ay), (bx, by) in zip(POLY, POLY[1:]):
            for t in range(0, 101, 4):
                px, py = ax + (bx - ax) * t / 100, ay + (by - ay) * t / 100
                if abs(px - x) <= r and abs(py - y) <= r:
                    return True
        return False

    def reach(grid, start=START):
        seen = {start}; q = deque([start])
        while q:
            cx, cy = q.popleft()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = cx + dx, cy + dy
                if 0 <= nx < W and 0 <= ny < H and (nx, ny) not in seen and grid[ny][nx] in WALK:
                    seen.add((nx, ny)); q.append((nx, ny))
        return seen

    def ok(grid):
        r = reach(grid)
        return all(e in r for e in EXITS) and LANDING in r and NPC in r

    def near_key(x, y, d):
        if near_poly(x, y, d):
            return True
        return max(abs(x - START[0]), abs(y - START[1])) <= 3 or max(abs(x - NPC[0]), abs(y - NPC[1])) <= 2

    role = [[None] * W for _ in range(H)]
    for y in range(H):
        for x in range(W):
            if not walk_old[y][x]:
                role[y][x] = 'ROCK' if rng.random() < 0.05 else ('TREE' if rng.random() < 0.6 else 'BUSH')
    for y in range(H):
        for x in range(W):
            if (x, y) in PLAZA_BOX:
                role[y][x] = 'PLAZA' if max(abs(x - START[0]), abs(y - START[1])) <= 2 else 'GRASS'
                continue
            if not walk_old[y][x]:
                continue
            if (x, y) in EXITS or near_poly(x, y, 1):
                role[y][x] = 'PATH'
            elif max(abs(x - START[0]), abs(y - START[1])) <= 2:
                role[y][x] = 'PLAZA'
            else:
                role[y][x] = 'FLOWER' if rng.random() < 0.05 else 'GRASS'
    assert ok(role), 'ผังเริ่มต้นต้องเชื่อมถึงกัน'
    houses = 0
    for y in range(2, H - 4):
        for x in range(2, W - 4):
            if houses >= 6:
                break
            cells = [(x + i, y + j) for i in range(3) for j in range(2)]
            if any((cx, cy) in PLAZA_BOX for cx, cy in cells):
                continue
            if not all(walk_old[cy][cx] and role[cy][cx] in ('GRASS', 'FLOWER') and not near_key(cx, cy, 3) for cx, cy in cells):
                continue
            prev = [role[cy][cx] for cx, cy in cells]
            for cx, cy in cells:
                role[cy][cx] = 'ROOF' if cy == y else 'WALL'
            if ok(role):
                houses += 1
            else:
                for (cx, cy), p in zip(cells, prev):
                    role[cy][cx] = p
    cands = [(x, y) for y in range(H) for x in range(W)
             if walk_old[y][x] and role[y][x] in ('GRASS', 'FLOWER') and not near_key(x, y, 2) and (x, y) not in PLAZA_BOX]
    rng.shuffle(cands)
    for (x, y) in cands:
        if rng.random() > 0.10:
            continue
        prev = role[y][x]
        role[y][x] = rng.choice(['TREE', 'BUSH'])
        if not ok(role):
            role[y][x] = prev

    cache = {}
    def tile(i):
        if i not in cache:
            cache[i] = Image.open(os.path.join(TILES, 'tile_%04d.png' % i)).convert('RGBA').resize((32, 32), Image.NEAREST)
        return cache[i]
    img = Image.new('RGBA', (W * 32, H * 32), (0, 0, 0, 255))
    for y in range(H):
        for x in range(W):
            r = role[y][x]; px = (x * 32, y * 32)
            if r in ('TREE', 'BUSH'):
                img.alpha_composite(tile(0), px); img.alpha_composite(tile(rng.choice(palette_at(x, y))), px)
            elif r in ('ROCK', 'WALL', 'ROOF', 'FENCE', 'FLOWER'):
                img.alpha_composite(tile(0), px); img.alpha_composite(tile(rng.choice(ROLE_TILES[r])), px)
            else:
                img.alpha_composite(tile(rng.choice(ROLE_TILES[r])), px)
    os.makedirs(out_dir, exist_ok=True)
    img.convert('RGB').save(os.path.join(out_dir, 'village2_tinytown.png'))
    mask = [''.join('E' if (x, y) in EXITS else ('.' if role[y][x] in WALK else '#') for x in range(W)) for y in range(H)]
    json.dump(mask, open(os.path.join(out_dir, 'village2_tinytown.mask.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print('ตึก', houses, '| ต้นไม้เพิ่ม', 'ตามกติกา', '| ลานเดินได้:', all(role[y][x] in WALK for x, y in PLAZA_BOX))
    print('กระเบื้องแต่ละชนิด:', dict(Counter(r for row in role for r in row)))
    return mask


# ---------------------------------------------------------------------------
# แบบ r84 (V2-R84): จัดผังใหม่ตามหลัก "กลุ่มใหญ่ ริมแมพ กลางโล่ง พื้นเรียบ สีน้อย"
# - กระเบื้องป่า 6–8/18–20/30–32 เป็นชุด 3×3 ที่ต่อกันเป็นผืนป่า → เลือกชิ้นตามเพื่อนบ้าน (ขอบ มุม กลาง)
#   (แบบเดิมสุ่มชิ้นเดี่ยว ๆ ทีละช่อง จึงเห็นใบไม้ขาด ๆ เป็นตารางหมากรุก)
# - ทางดินใช้ชุด 3×3 (12–14/24–26/36–38) แบบเดียวกัน กว้าง 3 ช่อง เชื่อมจุดสำคัญ
# - ผังชนใหม่ "เดินได้มากกว่าหรือเท่าเดิม" ในส่วนที่เดินถึงได้: ลบเกาะต้นไม้เล็กกลางแมพ ลบรอยหยักขอบป่า
#   ช่องที่เดินถึงไม่ได้อยู่แล้ว (หลุมเล็ก ๆ ในป่า) กลายเป็นป่า
# - โทนเขียวเป็นหลัก ป่าใบไม้ร่วงเป็นจุดเน้นมุมเดียว บ้าน 4×3 ช่อง (ใหญ่ขึ้น) 3–4 หลังรอบลาน
FOREST_G = {'tl': 6, 't': 7, 'tr': 8, 'l': 18, 'c': 19, 'r': 20, 'bl': 30, 'b': 31, 'br': 32, 'one': [16, 28, 4]}
FOREST_A = {'tl': 9, 't': 10, 'tr': 11, 'l': 21, 'c': 22, 'r': 23, 'bl': 33, 'b': 34, 'br': 35, 'one': [15, 27, 3]}
DIRT = {'tl': 12, 't': 13, 'tr': 14, 'l': 24, 'c': 25, 'r': 26, 'bl': 36, 'b': 37, 'br': 38}
AUTUMN_AT, AUTUMN_R = (41, 9), 5            # จุดเน้นป่าใบไม้ร่วง (มุมขวาบน)
ROADS = [POLY,                                # ทางหลัก ทางออกล่าง → จุดเกิด
         [(24, 20), (22, 22)],                # ไปร้านค้า (NPC)
         [(21, 17), (16, 20), (10, 23), (0, 24)],   # ไปทางออกด้านซ้าย
         [(27, 16), (33, 17), (39, 17)]]      # ไปด้านขวาของหมู่บ้าน
HOUSE = [[52, 53, 53, 54], [64, 65, 65, 66], [72, 73, 74, 75]]   # หลังคา 2 แถว + ผนังมีประตู (ช่องที่ 3)
PROPS = [104, 93, 94]                         # บ่อน้ำ กองฟาง รังผึ้ง (กั้นทางเดิน)


def build_r84(out_dir):
    template = json.load(open(os.path.join(SRC, 'village2_r74_mask.json'), encoding='utf-8'))
    walk = [[c != '#' for c in row] for row in template]
    rng = random.Random(84)
    inb = lambda x, y: 0 <= x < W and 0 <= y < H

    def comps(pred):
        seen, out = set(), []
        for y in range(H):
            for x in range(W):
                if (x, y) in seen or not pred(x, y):
                    continue
                c, q = [], deque([(x, y)]); seen.add((x, y))
                while q:
                    cx, cy = q.popleft(); c.append((cx, cy))
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        nx, ny = cx + dx, cy + dy
                        if inb(nx, ny) and (nx, ny) not in seen and pred(nx, ny):
                            seen.add((nx, ny)); q.append((nx, ny))
                out.append(c)
        return out

    def reach(grid_walk, start=START):
        seen = {start}; q = deque([start])
        while q:
            cx, cy = q.popleft()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = cx + dx, cy + dy
                if inb(nx, ny) and (nx, ny) not in seen and grid_walk[ny][nx]:
                    seen.add((nx, ny)); q.append((nx, ny))
        return seen

    reach0 = reach(walk)
    # 1) ลบเกาะสิ่งกีดขวางเล็ก (≤ 8 ช่อง ไม่ติดขอบแมพ) → ลานโล่ง
    for c in comps(lambda x, y: not walk[y][x]):
        if len(c) <= 8 and not any(x in (0, W - 1) or y in (0, H - 1) for x, y in c):
            for x, y in c:
                walk[y][x] = True
    # 2) ลบรอยหยักขอบป่า: ช่องป่าที่ล้อมด้วยทางเดิน ≥ 5 จาก 8 ทิศ → ทางเดิน (ทำ 2 รอบ)
    for _ in range(2):
        flip = [(x, y) for y in range(1, H - 1) for x in range(1, W - 1) if not walk[y][x]
                and sum(walk[y + dy][x + dx] for dx in (-1, 0, 1) for dy in (-1, 0, 1) if dx or dy) >= 5]
        for x, y in flip:
            walk[y][x] = True
    # 3) ช่องที่เดินถึงไม่ได้ (เดิมก็ถึงไม่ได้) → ป่า; ทางออกคงเดิม
    r = reach(walk)
    for y in range(H):
        for x in range(W):
            if walk[y][x] and (x, y) not in r and (x, y) not in reach0:
                walk[y][x] = False
    r = reach(walk)
    assert all(p in r for p in reach0), 'ช่องที่เคยเดินถึงต้องยังเดินถึงได้'

    role = [['GRASS' if walk[y][x] else 'FOREST' for x in range(W)] for y in range(H)]
    # 4) ทางดินกว้าง 3 ช่อง + ลานหินรอบจุดเกิด
    def mark_road(pts):
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            n = max(abs(bx - ax), abs(by - ay)) * 3 + 1
            for k in range(n + 1):
                px, py = round(ax + (bx - ax) * k / n), round(ay + (by - ay) * k / n)
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        if inb(px + dx, py + dy) and walk[py + dy][px + dx]:
                            role[py + dy][px + dx] = 'PATH'
    for rd in ROADS:
        mark_road(rd)
    for x, y in EXITS:
        role[y][x] = 'PATH'
    for y in range(H):
        for x in range(W):
            if walk[y][x] and max(abs(x - START[0]), abs(y - START[1])) <= 2:
                role[y][x] = 'PLAZA'

    def walk_of(rl):
        return [[rl[y][x] in WALK for x in range(W)] for y in range(H)]
    def ok(rl):
        rr = reach(walk_of(rl))
        return all(p in rr for p in EXITS) and LANDING in rr and NPC in rr and START in rr
    key = lambda x, y: max(abs(x - START[0]), abs(y - START[1])) <= 3 or max(abs(x - NPC[0]), abs(y - NPC[1])) <= 2

    # 5) บ้าน 4×3 รอบลาน (ใกล้ลานก่อน) ประตูหันลง ช่องหน้าประตูต้องเดินได้
    spots = sorted(((x, y) for y in range(1, H - 4) for x in range(1, W - 5)),
                   key=lambda p: (p[0] + 1.5 - START[0]) ** 2 + (p[1] + 1 - START[1]) ** 2)
    houses, placed = 0, []
    for x, y in spots:
        if houses >= 4:
            break
        cells = [(x + i, y + j) for j in range(3) for i in range(4)]
        if any(role[cy][cx] != 'GRASS' or key(cx, cy) or (cx, cy) in PLAZA_BOX for cx, cy in cells):
            continue
        if any(abs(x - hx) < 6 and abs(y - hy) < 5 for hx, hy in placed):
            continue
        front = (x + 2, y + 3)
        if not inb(*front) or role[front[1]][front[0]] not in WALK:
            continue
        prev = [role[cy][cx] for cx, cy in cells]
        for k, (cx, cy) in enumerate(cells):
            role[cy][cx] = ('HOUSE', HOUSE[k // 4][k % 4])
        if ok(role):
            houses += 1; placed.append((x, y))
        else:
            for (cx, cy), pv in zip(cells, prev):
                role[cy][cx] = pv
    # 6) ของประดับ 1 ช่อง (กั้นทาง) ข้างบ้าน/ลาน
    props = 0
    for x, y in spots:
        if props >= len(PROPS):
            break
        if role[y][x] != 'GRASS' or key(x, y) or (x, y) in PLAZA_BOX:   # ลานกลางต้องเดินได้ทั้งลาน (smoke-test)
            continue
        nb = [role[y + dy][x + dx] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)) if inb(x + dx, y + dy)]
        if not any(isinstance(v, tuple) and v[0] == 'HOUSE' for v in nb):   # วางชิดบ้านเท่านั้น ไม่เกะกะลาน/NPC
            continue
        role[y][x] = ('PROP', PROPS[props])
        if ok(role):
            props += 1
        else:
            role[y][x] = 'GRASS'
    assert ok(role), 'ผังต้องเชื่อมถึงทางออก จุดเกิด และร้านค้า'

    # 7) วาด
    cache = {}
    def tile(i):
        if i not in cache:
            cache[i] = Image.open(os.path.join(TILES, 'tile_%04d.png' % i)).convert('RGBA').resize((32, 32), Image.NEAREST)
        return cache[i]
    def piece(x, y, same, S):
        n = same(x, y - 1); s_ = same(x, y + 1); w = same(x - 1, y); e = same(x + 1, y)
        if (not w and not e) or (not n and not s_):
            return None
        v = 't' if not n else ('b' if not s_ else '')
        h = 'l' if not w else ('r' if not e else '')
        return S[(v + h) or 'c'] if (v + h) in S or not (v + h) else S['c']
    forest = lambda x, y: (not inb(x, y)) or role[y][x] == 'FOREST'
    path = lambda x, y: inb(x, y) and role[y][x] in ('PATH', 'PLAZA')
    img = Image.new('RGBA', (W * 32, H * 32), (0, 0, 0, 255))
    for y in range(H):
        for x in range(W):
            px = (x * 32, y * 32); rl = role[y][x]
            img.alpha_composite(tile(0), px)
            if rl == 'GRASS':
                v = rng.random()
                if v < .08: img.alpha_composite(tile(1), px)
                elif v < .1: img.alpha_composite(tile(2), px)
            elif rl == 'FOREST':
                S = FOREST_A if (x - AUTUMN_AT[0]) ** 2 + (y - AUTUMN_AT[1]) ** 2 <= AUTUMN_R ** 2 else FOREST_G
                t = piece(x, y, forest, S)
                img.alpha_composite(tile(t if t is not None else rng.choice(S['one'])), px)
            elif rl == 'PATH':
                t = piece(x, y, path, DIRT)
                img.alpha_composite(tile(t if t is not None else 25), px)
            elif rl == 'PLAZA':
                img.alpha_composite(tile(43), px)
            elif isinstance(rl, tuple):
                img.alpha_composite(tile(rl[1]), px)
    os.makedirs(out_dir, exist_ok=True)
    img.convert('RGB').save(os.path.join(out_dir, 'village2_r84.png'))
    mask = [''.join('E' if (x, y) in EXITS else ('.' if role[y][x] in WALK else '#') for x in range(W)) for y in range(H)]
    json.dump(mask, open(os.path.join(out_dir, 'village2_r84.mask.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    nw0 = sum(c != '#' for row in template for c in row); nw1 = sum(c != '#' for row in mask for c in row)
    print('r84: บ้าน', houses, '| ของประดับ', props, '| ช่องเดินได้', nw0, '→', nw1)
    return mask


def install(mask, png='village2_tinytown.png', backup='village2_before_tinytown.webp', game_dir=None):
    gd = game_dir or os.path.join(ROOT, 'game')
    game = os.path.join(gd, 'maps/village2.webp')
    if backup and not os.path.exists(os.path.join(SRC, backup)):   # ไม่ทับไฟล์สำรองเดิมเมื่อรันซ้ำ
        shutil.copy(game, os.path.join(SRC, backup))
    Image.open(os.path.join(SRC, png)).convert('RGB').save(game, 'WEBP', lossless=True, method=6)
    path = os.path.join(gd, 'index.html')
    s = open(path, encoding='utf-8').read()
    key = '"village2":['
    assert s.count(key) == 1, 'ไม่พบผังชนของ village2 ใน game/index.html'
    i = s.index(key) + len(key) - 1
    j = s.index(']', i)
    s = s[:i] + json.dumps(mask, ensure_ascii=False) + s[j + 1:]
    # V2-R85: ต่อรุ่นไฟล์ (?v=แฮช) ให้ภาพแผนที่ — เครื่องที่แคชภาพเก่าจะดึงภาพใหม่ทันที (ผังชนเปลี่ยนพร้อมภาพ)
    import hashlib, re
    v = hashlib.sha1(open(game, 'rb').read()).hexdigest()[:10]
    s, n = re.subn(r'"village2":"maps/village2\.webp(\?v=[0-9a-f]+)?"', '"village2":"maps/village2.webp?v=%s"' % v, s, count=1)
    assert n == 1, 'ไม่พบ MAP_ART ของ village2'
    open(path, 'w', encoding='utf-8').write(s)
    print('ติดตั้งแล้ว: game/maps/village2.webp และผังชนใน game/index.html (ต้องรัน node tools/extract-shared.js ต่อ)')


if __name__ == '__main__':
    out = SRC
    if '--out' in sys.argv:
        out = sys.argv[sys.argv.index('--out') + 1]
    r84 = '--style' in sys.argv and sys.argv[sys.argv.index('--style') + 1] == 'r84'
    mask = build_r84(out) if r84 else build(out)
    gdir = sys.argv[sys.argv.index('--game-dir') + 1] if '--game-dir' in sys.argv else None   # ติดตั้งลงสำเนาเกมเพื่อดูตัวอย่าง
    if '--install' in sys.argv:
        install(mask, *(('village2_r84.png', None if gdir else 'village2_before_r84.webp') if r84 else ()), game_dir=gdir)
