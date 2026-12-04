#!/usr/bin/env python3
"""กลับไปใช้ภาพวาดหมู่บ้านกางเขา (village2) ที่เกมใช้ก่อน V2-R76 (V2-R87 — เจ้าของเลือกแนวทาง ข.)

- ภาพ: assets/maps_src/village2_painted_r75.webp (กู้จาก git commit a434ae4^) คัดลอกไบต์ตรง ไม่บีบอัดซ้ำ
- ผังชน: assets/maps_src/village2_painted_r75.mask.json (ผังเดิมที่ใช้คู่กับภาพนี้)
- ย้าย NPC ให้ยืนในจุดที่ภาพวาดไว้: ป้าขายของ → หน้าแผงร้านค้าขวาลาน · ช่างตีเหล็ก → หน้าระเบียงบ้านซ้ายลาน
- ใส่รุ่นไฟล์ ?v=<แฮช> ให้ภาพแผนที่ (มือถือที่แคชภาพเก่าจะโหลดใหม่)

รัน: python3 tools/install_village2_painted.py                       (ติดตั้งลงเกมจริง ต้องรัน node tools/extract-shared.js ต่อ)
     python3 tools/install_village2_painted.py --game-dir <สำเนาเกม>  (ดูตัวอย่างโดยไม่แตะเกมจริง)
"""
import hashlib, json, os, re, shutil, sys
from collections import deque

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets/maps_src')
IMG, MASK = 'village2_painted_r75.webp', 'village2_painted_r75.mask.json'
NPC_POS = {'shop2': (35.9, 15.6), 'smith2': (13.4, 18.8)}   # ช่อง (tx, ty) ในภาพวาด
START = (24, 20)


def check(mask):
    """ทุก NPC และทางออกต้องอยู่บนช่องเดินได้ และเดินถึงจากจุดเกิด"""
    W, H = len(mask[0]), len(mask)
    seen = {START}; q = deque([START])
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < W and 0 <= ny < H and (nx, ny) not in seen and mask[ny][nx] != '#':
                seen.add((nx, ny)); q.append((nx, ny))
    exits = [(x, y) for y in range(H) for x in range(W) if mask[y][x] == 'E']
    assert exits and all(e in seen for e in exits), 'ทางออกต้องเดินถึงจากจุดเกิด'
    for k, (tx, ty) in NPC_POS.items():
        assert (int(tx), int(ty)) in seen, k + ' ต้องยืนบนช่องที่เดินถึง'
    return len(seen)


def main():
    gd = sys.argv[sys.argv.index('--game-dir') + 1] if '--game-dir' in sys.argv else os.path.join(ROOT, 'game')
    mask = json.load(open(os.path.join(SRC, MASK), encoding='utf-8'))
    n = check(mask)
    dst = os.path.join(gd, 'maps/village2.webp')
    shutil.copyfile(os.path.join(SRC, IMG), dst)
    v = hashlib.sha1(open(dst, 'rb').read()).hexdigest()[:10]
    p = os.path.join(gd, 'index.html'); s = open(p, encoding='utf-8').read()
    key = '"village2":['
    assert s.count(key) == 1, 'ไม่พบผังชนของ village2'
    i = s.index(key) + len(key) - 1; j = s.index(']', i)
    s = s[:i] + json.dumps(mask, ensure_ascii=False) + s[j + 1:]
    s, k = re.subn(r'"village2":"maps/village2\.webp(\?v=[0-9a-f]+)?"', '"village2":"maps/village2.webp?v=%s"' % v, s, count=1)
    assert k == 1, 'ไม่พบ MAP_ART ของ village2'
    for nid, (tx, ty) in NPC_POS.items():
        s, k = re.subn(r"(id:'%s',[^}]*?tx:)[0-9.]+,ty:[0-9.]+" % nid, lambda m: m.group(1) + '%g,ty:%g' % (tx, ty), s, count=1)
        assert k == 1, 'ไม่พบตำแหน่ง NPC ' + nid
    open(p, 'w', encoding='utf-8').write(s)
    print('ติดตั้งภาพวาด village2 ลง', gd, '| ช่องเดินถึงได้', n, '| NPC', NPC_POS, '| v', v)


if __name__ == '__main__':
    main()
