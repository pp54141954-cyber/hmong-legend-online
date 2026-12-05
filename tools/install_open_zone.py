#!/usr/bin/env python3
"""ใส่โซนทุ่งกว้างจากภาพ AI ลงเกม (V2-R102)

ใช้ผลจาก tools/build_open_zone_mask.py apply <zone>:
  assets/maps/<zone>_open.mask.txt · assets/maps_src/<zone>_open_spawns.json · assets/maps_src/<zone>_open.png
แก้ ZONES.<zone> ในเกม: ตำแหน่งทางออก (คงปลายทาง/ป้าย) · จุดเกิดมอนสเตอร์ · จุดเริ่ม · ใส่ open:1
แก้จุดลงของโซนอื่นที่เดินเข้ามาโซนนี้ แล้วเรียก tools/embed_maps.py (เห็น open:1 → ใช้ภาพ/ผังชน _open)
รัน: python3 tools/install_open_zone.py field2 --game-dir <สำเนาเกม>   (ดูก่อน)
     python3 tools/install_open_zone.py field2 && node tools/extract-shared.js   (หลังเจ้าของอนุมัติ)
"""
import json, os, re, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from build_open_zone_mask import CONF  # noqa: E402

zone = sys.argv[1]
gd = sys.argv[sys.argv.index('--game-dir') + 1] if '--game-dir' in sys.argv else os.path.join(ROOT, 'game')
p = os.path.join(gd, 'index.html'); s = open(p, encoding='utf-8').read()
data = json.load(open(os.path.join(ROOT, 'assets/maps_src', zone + '_open_spawns.json'), encoding='utf-8'))


def block(s, z):
    i = s.index('\n %s:{name:' % z) + 1
    m = re.compile(r'\n [a-z0-9_]+:\{name:').search(s, i + 3)
    return i, (m.start() + 1 if m else s.index('\n};', i))


i, j = block(s, zone); b = s[i:j]
if 'open:1,' not in b:
    b = b.replace("painted:'%s'," % zone, "painted:'%s',open:1," % zone, 1)
ex = re.search(r'exits:\[(.*?)\],\n', b)
items = re.findall(r'\{x:\d+,y:\d+,w:\d+,h:\d+,(.*?)\}', ex.group(1))
assert len(items) == len(CONF[zone]['exits']), ('จำนวนทางออกไม่ตรง', len(items))
new = ','.join('{x:%d,y:%d,w:%d,h:%d,%s}' % (x, y, w, h, rest) for (x, y, w, h), rest in zip(CONF[zone]['exits'], items))
b = b[:ex.start(1)] + new + b[ex.end(1):]
sp = ','.join("{type:'%s',tx:%d,ty:%d,count:%d}" % (x['type'], x['tx'], x['ty'], x['count']) for x in data['spawns'])
b = re.sub(r'spawns:\[.*?\],\n', lambda m: 'spawns:[' + sp + '],\n', b, count=1, flags=re.S)
sx, sy = data['land']['_start']
b = re.sub(r'start:\[[^\]]*\]', 'start:[%.1f*T,%.1f*T]' % (sx + .5, sy + .5), b, count=1)
s = s[:i] + b + s[j:]
for src, (tx, ty) in data['land'].items():
    if src == '_start':
        continue
    i, j = block(s, src)
    b2, n = re.subn(r"(to:'%s',)tx:\d+,ty:\d+" % zone, lambda m: m.group(1) + 'tx:%d,ty:%d' % (tx, ty), s[i:j])
    assert n, ('ไม่พบทางเข้าจาก', src)
    s = s[:i] + b2 + s[j:]
open(p, 'w', encoding='utf-8').write(s)
subprocess.run([sys.executable, os.path.join(ROOT, 'tools/embed_maps.py'), '--game-dir', gd], check=True)
print('ใส่', zone, 'แบบทุ่งกว้างลง', gd)
