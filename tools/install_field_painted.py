#!/usr/bin/env python3
"""เปลี่ยนทุ่งมอนสเตอร์ (field) เป็นแผนที่ภาพวาดแบบเปิดโล่ง (V2-R96)

ใช้ผลจาก tools/build_open_field_mask.py (assets/maps/field.mask.txt, assets/maps_src/field_spawns.json)
แทนรายการ ZONES.field ในเกม (ผังวาดด้วยโค้ด) ด้วยรายการแบบภาพวาด เหมือน field2 — ทางออกซ้ายแถว 15–16 ไปทุ่งน้ำตก
แล้วเรียก tools/embed_maps.py --with-field (ฝังผังช่อง + MAP_ART พร้อมรุ่นไฟล์)
รัน: python3 tools/install_field_painted.py [--game-dir <สำเนาเกม>]   แล้ว node tools/extract-shared.js (เมื่อเป็นเกมจริง)
"""
import json, os, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
gd = sys.argv[sys.argv.index('--game-dir') + 1] if '--game-dir' in sys.argv else os.path.join(ROOT, 'game')
p = os.path.join(gd, 'index.html'); s = open(p, encoding='utf-8').read()
i = s.index(" field:{name:'ทุ่งมอนสเตอร์'"); j = s.index('start:[', i); j = s.index(']}', j) + 2
sp = json.load(open(os.path.join(ROOT, 'assets/maps_src/field_spawns.json'), encoding='utf-8'))
spawns = ','.join("{type:'%s',tx:%d,ty:%d,count:%d}" % (x['type'], x['tx'], x['ty'], x['count']) for x in sp)
entry = (" field:{name:'ทุ่งมอนสเตอร์',painted:'field',safe:()=>false,treeEdge:0,treeIn:0,sakura:0,keepTrees:1,\n"
         "  layout(A){A.mask(MAP_MASKS.field)},border(){},stairs:[],\n"
         "  exits:[{x:0,y:15,w:1,h:2,to:'field2',tx:45,ty:23,label:'ทุ่งน้ำตก'}],\n"
         "  objects(){},\n"
         "  spawns:[" + spawns + "],\n"
         "  start:[2.5*T,15.5*T]}")
s = s[:i] + entry + s[j:]
open(p, 'w', encoding='utf-8').write(s)
subprocess.run([sys.executable, os.path.join(ROOT, 'tools/embed_maps.py'), '--with-field', '--game-dir', gd], check=True)
print('ติดตั้ง field แบบภาพวาดลง', gd)
