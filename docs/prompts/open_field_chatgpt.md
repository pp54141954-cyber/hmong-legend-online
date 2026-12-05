# ชุดคำสั่งภาพ "ทุ่งมอนสเตอร์แบบเปิดโล่ง" (สำหรับ ChatGPT) — V2-R94

เป้าหมาย: ให้เดินได้อิสระทุกทิศบนลานกว้าง (ตามวิดีโอตัวอย่างที่เจ้าของส่งมา 2026-12-05) แทนทางแคบระหว่างหน้าผา
โซนนำร่อง: **ทุ่งมอนสเตอร์ (`field`)** — อยู่ในเส้นทางหลัก (ออกทางขวาของทุ่งน้ำตก) และยังเป็นแผนที่วาดด้วยโค้ดรุ่นแรก

สถานะ: **ออกแบบแล้ว** — รอเจ้าของสร้างภาพแล้วส่งกลับ (ภาพใหม่ต้องได้รับอนุมัติก่อนใส่ในเกม)

## ผังที่ออกแบบไว้

- เดินได้ **73%** ของแผนที่ (เดิมในโซนภาพวาดอื่น 19–37%) · สิ่งกีดขวางเป็นกลุ่ม ๆ 12 กลุ่ม + แนวป่ารอบขอบ
- คงของเดิม: ทางออกซ้ายไปทุ่งน้ำตก (ช่อง x 0, y 14–15) · จุดเริ่ม · จุดเกิดมอนสเตอร์ 9 จุด (เว้นโล่งรอบละ 3 ช่อง)
- สร้างซ้ำได้: `python3 tools/design_open_layout.py field` (แก้ตำแหน่งกลุ่มสิ่งกีดขวางใน `LAYOUTS` ได้)

## ภาพที่แนบทุกครั้ง (4 ภาพ ตามลำดับนี้)

| ลำดับ | ไฟล์ | ใช้ทำอะไร |
| --- | --- | --- |
| 1 | `docs/prompts/ref/style_field2.jpg` | สไตล์ภาพ (ภาพทุ่งน้ำตกของเกมเรา — ให้ทั้งโลกดูเป็นชุดเดียวกัน) |
| 2 | `docs/prompts/ref/zone_field_open_mask.png` | ผังที่ต้องตรงทุกช่อง · เขียว = เดินได้ · แดง = ชน · กรอบเหลือง = ทางออก |
| 3 | `docs/prompts/ref/zone_field_open_guide.png` | บอกว่าสิ่งกีดขวางแต่ละกลุ่มเป็นอะไร · เทา = หิน · เขียวเข้ม = ต้นไม้ · ฟ้า = สระน้ำ · เขียวเข้มมากรอบขอบ = แนวป่า · ครีม = ทางดิน |
| 4 | `docs/prompts/ref/zone_field_now.jpg` | หน้าตาทุ่งตอนนี้ (ดูบรรยากาศเท่านั้น ไม่ต้องตามผังนี้) |

ไม่ต้องแนบภาพจากเกมอื่น — ใช้ภาพของเราเป็นต้นแบบสไตล์ เพื่อไม่ให้ภาพออกมาเหมือนเกมอื่น

## Prompt (คัดลอกทั้งก้อน)

```
Original artwork only. Do not copy or imitate any existing commercial game's maps, tiles, objects or style.
Create a new top-down three-quarter view pixel-art map for a mobile RPG: a wide, OPEN monster-hunting meadow
in the northern mountains of a Hmong-themed world. Canvas exactly 1536 x 1024 px, full-bleed, no border.

Image 1 is the style reference: match its crisp pixel art, pixel density, dark outlines, bright saturated greens,
warm cream dirt paths with darker edges, grey stone with moss, soft top-lit shading. Same camera angle.

Image 2 is the exact walkable layout (48 x 32 cells, each cell 32 x 32 px) and must be followed cell by cell:
GREEN cells = open walkable ground (short grass meadow, or dirt where image 3 shows cream).
RED cells = obstacles. The yellow box on the left edge is the exit and must be a clear dirt path to the edge.
Image 3 tells what each obstacle group is: GREY = clusters of tall mossy rock spires and boulders,
DARK GREEN blobs = groves of 3-6 trees with dense canopies, BLUE = a small pond with reeds and a rocky rim,
VERY DARK GREEN around the border = dense forest edge (the map boundary), CREAM = winding dirt trail (walkable).

Most of the map is open grass where many players can walk freely in any direction. Keep the open ground calm and
low-contrast: short grass with tiny scattered flowers, pebbles and grass tufts, no tall plants, no fences, no
buildings, no props that look like obstacles on GREEN cells. Obstacles must sit only on RED cells and should look
solid and tall (rocks and trees rise up to 2-3 cells above their base).
Image 4 shows the current look of this zone for mood only; do not follow its layout.

NO text, NO letters, NO numbers, NO grid lines, NO UI, NO minimap, NO characters, NO monsters, NO arrows.
Output one PNG, 1536 x 1024.
```

## ส่งภาพกลับมาแล้วผมจะทำ

1. ตรวจขนาดและซ้อนผังทับภาพ (`python3 tools/zone_mask_ref.py check` แบบเดียวกับโซนอื่น) — ส่งภาพตรวจให้ดูว่าหิน/ต้นไม้อยู่บนช่องแดงจริง
2. ปรับผังชนตามภาพที่ได้ (บางช่องที่ภาพวาดไม่ตรงผัง) แล้วใส่ลงสำเนาเกม ถ่ายภาพในเกมจริงให้เจ้าของอนุมัติ
3. อนุมัติแล้ว: เปลี่ยน `field` เป็นโซนภาพวาด (`MAP_ART` + ผังชน + `shared/world.js`) สำรองไฟล์เกมก่อน รันชุดทดสอบทั้งหมด
4. ถ้าเจ้าของชอบ: ใช้ `tools/design_open_layout.py` ออกแบบผังเปิดโล่งให้โซนล่ามอนสเตอร์อื่นต่อ
