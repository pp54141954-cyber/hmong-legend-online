# ชุดคำสั่งภาพ "ของชิ้นใหญ่ประจำหมู่บ้าน" (สำหรับ ChatGPT) — V2-R84

เป้าหมาย: เพิ่มวัตถุใหญ่ 3–5 เท่าของตัวละครเป็นจุดสังเกตของแผนที่ ให้ความละเอียดพิกเซลเท่ากับตัวละครของเรา
แก้ปัญหา "พื้นหยาบ ตัวละครละเอียด" และ "ไม่มีความลึก" (ดูการวิเคราะห์ใน `docs/design-inspiration.md`)

สถานะ: **ออกแบบแล้ว** — รอเจ้าของสร้างภาพแล้วส่งกลับ (ภาพใหม่ทุกภาพต้องได้รับอนุมัติก่อนใส่ในเกม)

## วิธีใช้

1. ทำทีละชุด แนบภาพอ้างอิงตัวละคร `docs/prompts/ref/male_walk_384x496.png` ทุกครั้ง (ให้ ChatGPT เทียบขนาดพิกเซลและเส้นขอบ)
2. คัดลอก "กติกาทั่วไป" + Prompt ของชุดนั้นไปวาง
3. ส่งภาพ PNG กลับมาพร้อมบอกชื่อชุด เช่น "L1 ต้นไม้ศักดิ์สิทธิ์" — ผมจะตัดพื้นขาว ย่อขนาด ทำผังชน และส่งภาพในเกมให้ดูก่อนใส่จริง

## กติกาทั่วไป (แนบทุกครั้ง)

```
Original artwork only. Do not copy or imitate any object, map, logo or style of any existing commercial game.
Top-down 3/4 view pixel art for a mobile RPG, matching the attached reference character exactly:
same pixel size, same dark outline thickness, same soft shading, same color saturation.
In the reference, the character body is about 105 pixels tall. Draw the object at that same pixel scale.
Light comes from the top-left. Keep the Hmong mountain-village theme (wood, thatch, bamboo, woven cloth,
embroidered bands in red, pink, white and gold, silver ornaments).
One single object, centered, the bottom of the object touching the bottom edge area (leave 8 px margin).
NO text, NO letters, NO numbers, NO watermark, NO ground tiles, NO grass under the object,
NO cast shadow on the ground, NO glow, NO frame. Plain solid white background. PNG at the exact size given.
```

## ชุดภาพ

| ชุด | วัตถุ | ไฟล์ส่งมอบ | ขนาด (px) | สูงกี่เท่าของตัวละคร |
| --- | --- | --- | --- | --- |
| L1 | ต้นไม้ศักดิ์สิทธิ์กลางหมู่บ้าน | `lm_spirit_tree.png` | 448 × 512 | ~4.5 |
| L2 | บ้านไม้ม้งหลังคามุงหญ้าคา | `lm_house_hmong.png` | 512 × 448 | ~3.5 |
| L3 | ยุ้งข้าวยกพื้น | `lm_granary.png` | 288 × 352 | ~3 |
| L4 | ประตูหมู่บ้านไม้ไผ่ ห้อยผ้าปัก | `lm_gate.png` | 448 × 384 | ~3.5 |
| L5 | กลุ่มหินผามีมอส | `lm_rock_spires.png` | 320 × 448 | ~4 |
| L6 | กอไผ่ใหญ่ | `lm_bamboo_clump.png` | 256 × 416 | ~3.5 |
| L7 | ของประดับชิ้นเล็ก 6 ชิ้น (แผ่นเดียว) | `lm_props_sheet.png` | 768 × 128 | ~1 |
| G1 (เลือกทำ) | พื้นหญ้าต่อกันได้ | `ground_grass_tile.png` | 512 × 512 | — |

### Prompt L1 — ต้นไม้ศักดิ์สิทธิ์
```
A huge old village guardian tree: thick twisted trunk with exposed roots, wide dense round canopy in deep green,
a few red and white embroidered cloth strips and small silver bells tied around the trunk as offerings.
The canopy must be clearly separated from the trunk base (the character will walk behind the canopy).
Canvas 448 x 512 px.
```

### Prompt L2 — บ้านไม้ม้ง
```
A traditional-inspired Hmong mountain house: walls of vertical wooden planks, a low wooden door in the front
center, a steep thick thatched grass roof with a ridge, a small embroidered cloth hanging beside the door,
a bundle of dried corn hanging under the eave. Front view slightly from above (3/4 top-down).
Canvas 512 x 448 px.
```

### Prompt L3 — ยุ้งข้าว
```
A small rice granary raised on four wooden stilts with a short wooden ladder, plank walls,
a thatched roof. Canvas 288 x 352 px.
```

### Prompt L4 — ประตูหมู่บ้าน
```
A village entrance gate made of two thick bamboo posts and a bamboo crossbeam, decorated with hanging
embroidered cloth banners in red, white and gold with geometric Hmong-style patterns (no letters),
small silver coin ornaments dangling. The opening in the middle is wide enough for two characters.
Canvas 448 x 384 px.
```

### Prompt L5 — หินผา
```
A cluster of three tall grey mountain rock spires of different heights, with green moss and small ferns
on the ledges, cracks and layered stone texture. Canvas 320 x 448 px.
```

### Prompt L6 — กอไผ่
```
A dense clump of tall green bamboo stalks growing from one base, leaves at the top leaning slightly,
a few yellow dry leaves. Canvas 256 x 416 px.
```

### Prompt L7 — ของประดับ 6 ชิ้น
```
A sprite sheet of 6 small village props in one row, each centered in its own 128 x 128 cell with empty space
between them: 1) a woven bamboo back-basket, 2) a wooden water barrel, 3) a stack of firewood,
4) a wooden rice mortar with a long pestle, 5) a small wooden rack with an embroidered cloth drying on it,
6) a small woven chicken coop. Canvas 768 x 128 px.
```

### Prompt G1 — พื้นหญ้า (เลือกทำ)
```
A seamless tileable top-down grass ground texture: short soft grass in calm medium green, very low contrast,
a few tiny darker tufts and tiny pebbles scattered randomly, no flowers, no paths, no objects.
The left/right and top/bottom edges must tile perfectly. Same pixel size as the reference character.
Canvas 512 x 512 px, full-bleed (no white background).
```

## ขั้นตอนหลังได้ภาพ (ผมทำ)

1. บันทึกที่มาใน `docs/ASSETS.md` (ภาพจาก ChatGPT ตามคำสั่งเจ้าของ)
2. ตัดพื้นขาว ย่อเป็นขนาดในโลกเกม (ตัวละครสูง ~57 px ในโลก → ต้นไม้ L1 สูง ~240 px)
3. วางเป็นวัตถุแยกชั้นในแผนที่ (แบบเดียวกับ `Z.objs` / `drawObj`) — ผังชนเฉพาะ "ฐาน" ของวัตถุ ส่วนบนไม่ชน
   ผู้เล่นจึงเดินไปหลังยอดไม้/หลังคาได้และถูกบัง (ความลึก)
4. เพิ่มเงาวงรีจางใต้วัตถุด้วยโค้ด (ภาพต้นฉบับไม่มีเงา)
5. ส่งภาพเทียบในเกมให้เจ้าของอนุมัติ แล้วรันชุดทดสอบทั้งหมด
