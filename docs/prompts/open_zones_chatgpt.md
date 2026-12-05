# ชุดคำสั่งภาพ "ทุ่งกว้าง" ทุกโซน (สำหรับ ChatGPT) — V2-R101

เจ้าของสั่ง 2026-12-05: เปลี่ยนทุกโซนเป็นทุ่งกว้าง · คงหมู่บ้านกางเขาไว้ · เหมืองแยก 6 โซนเหมือนเดิม
ผังสร้างโดย `python3 tools/design_open_zones.py` (คงทางออก จุดลงจากโซนอื่น จุดเกิดมอนสเตอร์ และบอสไว้ทุกจุด) · ภาพรวม: `docs/prompts/ref/open_zones_overview.png`

สถานะ: **ออกแบบแล้ว** — รอเจ้าของสร้างภาพ (ทำทีละโซน ส่งกลับพร้อมบอกชื่อโซน เช่น "field2")

## วิธีใช้แบบง่าย (มือถือ) — แนบภาพเดียว

1. บันทึกภาพ `docs/prompts/ref/pack_<โซน>.png` ลงเครื่อง (รวม 4 ภาพไว้ในภาพเดียว)
2. ใน ChatGPT กด **+** → เลือกภาพนั้นจริง (ต้องเห็นภาพขึ้นในช่องพิมพ์ — การพิมพ์ชื่อไฟล์ไม่ได้แนบภาพ)
3. พิมพ์บรรทัดนี้ก่อน แล้วต่อด้วย Prompt ของโซนนั้น:
```
The attached image has 4 panels: top-left = Image 1 (style), top-right = Image 2 (layout), bottom-left = Image 3 (obstacle types), bottom-right = Image 4 (mood). Use them as described below.
```

## วิธีใช้ (ทุกโซนเหมือนกัน)

1. เปิดแชทใหม่ใน ChatGPT แนบภาพ 4 ภาพตามลำดับ:
   1. `docs/prompts/ref/style_open_field.jpg` — สไตล์ (ทุ่งมอนสเตอร์ที่เจ้าของอนุมัติแล้ว)
   2. `docs/prompts/ref/zone_<โซน>_open_mask.png` — ผังเดินได้/ชน
   3. `docs/prompts/ref/zone_<โซน>_open_guide.png` — ชนิดสิ่งกีดขวางแต่ละกลุ่ม
   4. `docs/prompts/ref/zone_<โซน>_now.jpg` — บรรยากาศเดิมของโซน
2. คัดลอก Prompt ของโซนนั้นทั้งก้อนไปวาง
3. ส่งภาพ PNG 1536 × 1024 กลับมา — ภาพไม่จำเป็นต้องตรงผังทุกช่อง ผมทำผังชนจากตัวภาพเอง (แบบทุ่งมอนสเตอร์) แต่ทางออกกรอบเหลืองต้องอยู่ตำแหน่งเดิม

| ลำดับ | โซน | ชื่อในเกม | เดินได้ (ผัง) | ทางออก | บอส |
| --- | --- | --- | --- | --- | --- |
| 1 | `field2` | ทุ่งน้ำตก | 75% | 4 | 0 |
| 2 | `bamboo` | ป่าไผ่และหุบเขา | 72% | 2 | 1 |
| 3 | `rainforest` | ลำธารและป่าดิบชื้น | 71% | 4 | 2 |
| 4 | `peak` | ยอดเขาทะเลหมอก | 71% | 1 | 2 |
| 5 | `mine_camp` | ค่ายเหมืองบน | 72% | 5 | 0 |
| 6 | `mine_tunnel` | ปากถ้ำเหมือง | 72% | 2 | 0 |
| 7 | `mine_plaza` | ลานหินกลางเหมือง | 72% | 7 | 1 |
| 8 | `mine_river` | ลำธารเหมือง | 72% | 7 | 0 |
| 9 | `mine_station` | สถานีรถแร่ | 72% | 9 | 0 |
| 10 | `mine_cliff` | หน้าผาเหมือง | 73% | 1 | 0 |

## `field2` — ทุ่งน้ำตก

แนบ: `style_open_field.jpg` · `zone_field2_open_mask.png` · `zone_field2_open_guide.png` · `zone_field2_now.jpg`

```
Original artwork only. Do not copy or imitate any existing commercial game's maps, tiles, objects or style.
Create a new top-down three-quarter view pixel-art map for a mobile RPG set in the northern mountains of a Hmong-themed world:
a sunny open meadow with short grass and wildflowers; a waterfall may appear inside the forest edge at the top. Canvas exactly 1536 x 1024 px, full-bleed, no border.

Image 1 is the style reference: match its crisp pixel art, pixel density, dark outlines, saturated colors, soft top-lit shading
and its OPEN layout: most of the map is calm open ground where many players can walk freely in any direction.
Image 2 is the walkable layout (48 x 32 cells of 32 px): GREEN = open walkable ground, RED = obstacles. Follow it closely.
Image 3 shows what each obstacle group is:
GREEN (mid-dark) = groves of 3-6 broadleaf trees with dense canopies,
GREY = clusters of tall mossy rock spires and boulders,
BLUE = a small pond or stream pool with a rocky rim and reeds,
DARK GREEN around the border = dense forest (the map boundary),
CREAM = a winding walkable dirt trail.
Yellow boxes are exits. Exits on the map border must be a clear path running off the edge. Exits inside the map must be a clearly visible stone stairway, tunnel mouth or glowing portal stone exactly on the yellow box, reachable by the open ground around it.
Keep open ground low-contrast with only tiny scattered details (pebbles, grass tufts, small flowers) and nothing that looks like an obstacle.
Obstacles sit only on RED cells and look solid and tall. Image 4 shows the current mood of this area for colors and atmosphere only; do not follow its layout.

NO text, NO letters, NO numbers, NO grid lines, NO UI, NO minimap, NO characters, NO monsters, NO arrows.
Output one PNG, 1536 x 1024.
```

## `bamboo` — ป่าไผ่และหุบเขา

แนบ: `style_open_field.jpg` · `zone_bamboo_open_mask.png` · `zone_bamboo_open_guide.png` · `zone_bamboo_now.jpg`

```
Original artwork only. Do not copy or imitate any existing commercial game's maps, tiles, objects or style.
Create a new top-down three-quarter view pixel-art map for a mobile RPG set in the northern mountains of a Hmong-themed world:
a wide grassy clearing inside a bamboo valley, light mist, soft green tones. Canvas exactly 1536 x 1024 px, full-bleed, no border.

Image 1 is the style reference: match its crisp pixel art, pixel density, dark outlines, saturated colors, soft top-lit shading
and its OPEN layout: most of the map is calm open ground where many players can walk freely in any direction.
Image 2 is the walkable layout (48 x 32 cells of 32 px): GREEN = open walkable ground, RED = obstacles. Follow it closely.
Image 3 shows what each obstacle group is:
YELLOW-GREEN = dense clumps of tall green bamboo,
GREY = clusters of tall mossy rock spires and boulders,
OLIVE GREEN around the border = dense bamboo forest (the map boundary),
CREAM = a winding walkable dirt trail.
Yellow boxes on the map border are exits and must be a clear path running off the edge at exactly that position.
Keep open ground low-contrast with only tiny scattered details (pebbles, grass tufts, small flowers) and nothing that looks like an obstacle.
Obstacles sit only on RED cells and look solid and tall. Image 4 shows the current mood of this area for colors and atmosphere only; do not follow its layout.

NO text, NO letters, NO numbers, NO grid lines, NO UI, NO minimap, NO characters, NO monsters, NO arrows.
Output one PNG, 1536 x 1024.
```

## `rainforest` — ลำธารและป่าดิบชื้น

แนบ: `style_open_field.jpg` · `zone_rainforest_open_mask.png` · `zone_rainforest_open_guide.png` · `zone_rainforest_now.jpg`

```
Original artwork only. Do not copy or imitate any existing commercial game's maps, tiles, objects or style.
Create a new top-down three-quarter view pixel-art map for a mobile RPG set in the northern mountains of a Hmong-themed world:
a wide rainforest clearing with lush ground cover and small streams, warm humid light. Canvas exactly 1536 x 1024 px, full-bleed, no border.

Image 1 is the style reference: match its crisp pixel art, pixel density, dark outlines, saturated colors, soft top-lit shading
and its OPEN layout: most of the map is calm open ground where many players can walk freely in any direction.
Image 2 is the walkable layout (48 x 32 cells of 32 px): GREEN = open walkable ground, RED = obstacles. Follow it closely.
Image 3 shows what each obstacle group is:
VERY DARK TEAL-GREEN = clumps of large jungle trees with vines and giant leaves,
BLUE = a small pond or stream pool with a rocky rim and reeds,
GREY = clusters of tall mossy rock spires and boulders,
VERY DARK GREEN around the border = dense jungle (the map boundary),
CREAM = a winding walkable dirt trail.
Yellow boxes on the map border are exits and must be a clear path running off the edge at exactly that position.
Keep open ground low-contrast with only tiny scattered details (pebbles, grass tufts, small flowers) and nothing that looks like an obstacle.
Obstacles sit only on RED cells and look solid and tall. Image 4 shows the current mood of this area for colors and atmosphere only; do not follow its layout.

NO text, NO letters, NO numbers, NO grid lines, NO UI, NO minimap, NO characters, NO monsters, NO arrows.
Output one PNG, 1536 x 1024.
```

## `peak` — ยอดเขาทะเลหมอก

แนบ: `style_open_field.jpg` · `zone_peak_open_mask.png` · `zone_peak_open_guide.png` · `zone_peak_now.jpg`

```
Original artwork only. Do not copy or imitate any existing commercial game's maps, tiles, objects or style.
Create a new top-down three-quarter view pixel-art map for a mobile RPG set in the northern mountains of a Hmong-themed world:
a wide alpine plateau on a mountain top with short tough grass and stones; a sea of clouds beyond the cliff edge. Canvas exactly 1536 x 1024 px, full-bleed, no border.

Image 1 is the style reference: match its crisp pixel art, pixel density, dark outlines, saturated colors, soft top-lit shading
and its OPEN layout: most of the map is calm open ground where many players can walk freely in any direction.
Image 2 is the walkable layout (48 x 32 cells of 32 px): GREEN = open walkable ground, RED = obstacles. Follow it closely.
Image 3 shows what each obstacle group is:
GREY = clusters of tall mossy rock spires and boulders,
WHITE = snow-capped rock outcrops and icy boulders,
DARK GREY-BROWN around the border = cliff edge and rock wall (the map boundary),
CREAM = a winding walkable dirt trail.
Yellow boxes on the map border are exits and must be a clear path running off the edge at exactly that position.
Keep open ground low-contrast with only tiny scattered details (pebbles, grass tufts, small flowers) and nothing that looks like an obstacle.
Obstacles sit only on RED cells and look solid and tall. Image 4 shows the current mood of this area for colors and atmosphere only; do not follow its layout.

NO text, NO letters, NO numbers, NO grid lines, NO UI, NO minimap, NO characters, NO monsters, NO arrows.
Output one PNG, 1536 x 1024.
```

## `mine_camp` — ค่ายเหมืองบน

แนบ: `style_open_field.jpg` · `zone_mine_camp_open_mask.png` · `zone_mine_camp_open_guide.png` · `zone_mine_camp_now.jpg`

```
Original artwork only. Do not copy or imitate any existing commercial game's maps, tiles, objects or style.
Create a new top-down three-quarter view pixel-art map for a mobile RPG set in the northern mountains of a Hmong-themed world:
a wide open mining camp yard of packed earth and gravel. Canvas exactly 1536 x 1024 px, full-bleed, no border.

Image 1 is the style reference: match its crisp pixel art, pixel density, dark outlines, saturated colors, soft top-lit shading
and its OPEN layout: most of the map is calm open ground where many players can walk freely in any direction.
Image 2 is the walkable layout (48 x 32 cells of 32 px): GREEN = open walkable ground, RED = obstacles. Follow it closely.
Image 3 shows what each obstacle group is:
BROWN = wooden mining structures: sheds, crates, ore carts on short rail pieces, scaffolding,
GREY = clusters of tall mossy rock spires and boulders,
LIGHT CYAN = piles of ore rock with glowing blue crystals,
DARK GREY-BROWN around the border = solid mine rock wall (the map boundary),
CREAM = a winding walkable dirt trail.
Yellow boxes are exits. Exits on the map border must be a clear path running off the edge. Exits inside the map must be a clearly visible stone stairway, tunnel mouth or glowing portal stone exactly on the yellow box, reachable by the open ground around it.
Keep open ground low-contrast with only tiny scattered details (pebbles, grass tufts, small flowers) and nothing that looks like an obstacle.
Obstacles sit only on RED cells and look solid and tall. Image 4 shows the current mood of this area for colors and atmosphere only; do not follow its layout.

NO text, NO letters, NO numbers, NO grid lines, NO UI, NO minimap, NO characters, NO monsters, NO arrows.
Output one PNG, 1536 x 1024.
```

## `mine_tunnel` — ปากถ้ำเหมือง

แนบ: `style_open_field.jpg` · `zone_mine_tunnel_open_mask.png` · `zone_mine_tunnel_open_guide.png` · `zone_mine_tunnel_now.jpg`

```
Original artwork only. Do not copy or imitate any existing commercial game's maps, tiles, objects or style.
Create a new top-down three-quarter view pixel-art map for a mobile RPG set in the northern mountains of a Hmong-themed world:
a wide rocky yard in front of mine tunnels, packed earth and gravel, torch light. Canvas exactly 1536 x 1024 px, full-bleed, no border.

Image 1 is the style reference: match its crisp pixel art, pixel density, dark outlines, saturated colors, soft top-lit shading
and its OPEN layout: most of the map is calm open ground where many players can walk freely in any direction.
Image 2 is the walkable layout (48 x 32 cells of 32 px): GREEN = open walkable ground, RED = obstacles. Follow it closely.
Image 3 shows what each obstacle group is:
GREY = clusters of tall mossy rock spires and boulders,
LIGHT CYAN = piles of ore rock with glowing blue crystals,
BROWN = wooden mining structures: sheds, crates, ore carts on short rail pieces, scaffolding,
DARK GREY-BROWN around the border = solid mine rock wall (the map boundary),
CREAM = a winding walkable dirt trail.
Yellow boxes are exits. Exits on the map border must be a clear path running off the edge. Exits inside the map must be a clearly visible stone stairway, tunnel mouth or glowing portal stone exactly on the yellow box, reachable by the open ground around it.
Keep open ground low-contrast with only tiny scattered details (pebbles, grass tufts, small flowers) and nothing that looks like an obstacle.
Obstacles sit only on RED cells and look solid and tall. Image 4 shows the current mood of this area for colors and atmosphere only; do not follow its layout.

NO text, NO letters, NO numbers, NO grid lines, NO UI, NO minimap, NO characters, NO monsters, NO arrows.
Output one PNG, 1536 x 1024.
```

## `mine_plaza` — ลานหินกลางเหมือง

แนบ: `style_open_field.jpg` · `zone_mine_plaza_open_mask.png` · `zone_mine_plaza_open_guide.png` · `zone_mine_plaza_now.jpg`

```
Original artwork only. Do not copy or imitate any existing commercial game's maps, tiles, objects or style.
Create a new top-down three-quarter view pixel-art map for a mobile RPG set in the northern mountains of a Hmong-themed world:
a wide stone-paved plaza in the middle of a mine, cracked stone tiles and gravel. Canvas exactly 1536 x 1024 px, full-bleed, no border.

Image 1 is the style reference: match its crisp pixel art, pixel density, dark outlines, saturated colors, soft top-lit shading
and its OPEN layout: most of the map is calm open ground where many players can walk freely in any direction.
Image 2 is the walkable layout (48 x 32 cells of 32 px): GREEN = open walkable ground, RED = obstacles. Follow it closely.
Image 3 shows what each obstacle group is:
GREY = clusters of tall mossy rock spires and boulders,
LIGHT CYAN = piles of ore rock with glowing blue crystals,
DARK GREY-BROWN around the border = solid mine rock wall (the map boundary),
CREAM = a winding walkable dirt trail.
Yellow boxes are exits. Exits on the map border must be a clear path running off the edge. Exits inside the map must be a clearly visible stone stairway, tunnel mouth or glowing portal stone exactly on the yellow box, reachable by the open ground around it.
Keep open ground low-contrast with only tiny scattered details (pebbles, grass tufts, small flowers) and nothing that looks like an obstacle.
Obstacles sit only on RED cells and look solid and tall. Image 4 shows the current mood of this area for colors and atmosphere only; do not follow its layout.

NO text, NO letters, NO numbers, NO grid lines, NO UI, NO minimap, NO characters, NO monsters, NO arrows.
Output one PNG, 1536 x 1024.
```

## `mine_river` — ลำธารเหมือง

แนบ: `style_open_field.jpg` · `zone_mine_river_open_mask.png` · `zone_mine_river_open_guide.png` · `zone_mine_river_now.jpg`

```
Original artwork only. Do not copy or imitate any existing commercial game's maps, tiles, objects or style.
Create a new top-down three-quarter view pixel-art map for a mobile RPG set in the northern mountains of a Hmong-themed world:
a wide gravel riverbank inside a mine with small clear water pools. Canvas exactly 1536 x 1024 px, full-bleed, no border.

Image 1 is the style reference: match its crisp pixel art, pixel density, dark outlines, saturated colors, soft top-lit shading
and its OPEN layout: most of the map is calm open ground where many players can walk freely in any direction.
Image 2 is the walkable layout (48 x 32 cells of 32 px): GREEN = open walkable ground, RED = obstacles. Follow it closely.
Image 3 shows what each obstacle group is:
BLUE = a small pond or stream pool with a rocky rim and reeds,
GREY = clusters of tall mossy rock spires and boulders,
LIGHT CYAN = piles of ore rock with glowing blue crystals,
DARK GREY-BROWN around the border = solid mine rock wall (the map boundary),
CREAM = a winding walkable dirt trail.
Yellow boxes are exits. Exits on the map border must be a clear path running off the edge. Exits inside the map must be a clearly visible stone stairway, tunnel mouth or glowing portal stone exactly on the yellow box, reachable by the open ground around it.
Keep open ground low-contrast with only tiny scattered details (pebbles, grass tufts, small flowers) and nothing that looks like an obstacle.
Obstacles sit only on RED cells and look solid and tall. Image 4 shows the current mood of this area for colors and atmosphere only; do not follow its layout.

NO text, NO letters, NO numbers, NO grid lines, NO UI, NO minimap, NO characters, NO monsters, NO arrows.
Output one PNG, 1536 x 1024.
```

## `mine_station` — สถานีรถแร่

แนบ: `style_open_field.jpg` · `zone_mine_station_open_mask.png` · `zone_mine_station_open_guide.png` · `zone_mine_station_now.jpg`

```
Original artwork only. Do not copy or imitate any existing commercial game's maps, tiles, objects or style.
Create a new top-down three-quarter view pixel-art map for a mobile RPG set in the northern mountains of a Hmong-themed world:
a wide ore-cart station yard of packed earth; rails only inside obstacle areas. Canvas exactly 1536 x 1024 px, full-bleed, no border.

Image 1 is the style reference: match its crisp pixel art, pixel density, dark outlines, saturated colors, soft top-lit shading
and its OPEN layout: most of the map is calm open ground where many players can walk freely in any direction.
Image 2 is the walkable layout (48 x 32 cells of 32 px): GREEN = open walkable ground, RED = obstacles. Follow it closely.
Image 3 shows what each obstacle group is:
BROWN = wooden mining structures: sheds, crates, ore carts on short rail pieces, scaffolding,
LIGHT CYAN = piles of ore rock with glowing blue crystals,
GREY = clusters of tall mossy rock spires and boulders,
DARK GREY-BROWN around the border = solid mine rock wall (the map boundary),
CREAM = a winding walkable dirt trail.
Yellow boxes are exits. Exits on the map border must be a clear path running off the edge. Exits inside the map must be a clearly visible stone stairway, tunnel mouth or glowing portal stone exactly on the yellow box, reachable by the open ground around it.
Keep open ground low-contrast with only tiny scattered details (pebbles, grass tufts, small flowers) and nothing that looks like an obstacle.
Obstacles sit only on RED cells and look solid and tall. Image 4 shows the current mood of this area for colors and atmosphere only; do not follow its layout.

NO text, NO letters, NO numbers, NO grid lines, NO UI, NO minimap, NO characters, NO monsters, NO arrows.
Output one PNG, 1536 x 1024.
```

## `mine_cliff` — หน้าผาเหมือง

แนบ: `style_open_field.jpg` · `zone_mine_cliff_open_mask.png` · `zone_mine_cliff_open_guide.png` · `zone_mine_cliff_now.jpg`

```
Original artwork only. Do not copy or imitate any existing commercial game's maps, tiles, objects or style.
Create a new top-down three-quarter view pixel-art map for a mobile RPG set in the northern mountains of a Hmong-themed world:
a wide windy rocky ledge high on a cliff, gravel ground. Canvas exactly 1536 x 1024 px, full-bleed, no border.

Image 1 is the style reference: match its crisp pixel art, pixel density, dark outlines, saturated colors, soft top-lit shading
and its OPEN layout: most of the map is calm open ground where many players can walk freely in any direction.
Image 2 is the walkable layout (48 x 32 cells of 32 px): GREEN = open walkable ground, RED = obstacles. Follow it closely.
Image 3 shows what each obstacle group is:
GREY = clusters of tall mossy rock spires and boulders,
LIGHT CYAN = piles of ore rock with glowing blue crystals,
DARK GREY-BROWN around the border = cliff edge and rock wall (the map boundary),
CREAM = a winding walkable dirt trail.
Yellow boxes are exits. Exits on the map border must be a clear path running off the edge. Exits inside the map must be a clearly visible stone stairway, tunnel mouth or glowing portal stone exactly on the yellow box, reachable by the open ground around it.
Keep open ground low-contrast with only tiny scattered details (pebbles, grass tufts, small flowers) and nothing that looks like an obstacle.
Obstacles sit only on RED cells and look solid and tall. Image 4 shows the current mood of this area for colors and atmosphere only; do not follow its layout.

NO text, NO letters, NO numbers, NO grid lines, NO UI, NO minimap, NO characters, NO monsters, NO arrows.
Output one PNG, 1536 x 1024.
```

## ส่งภาพกลับมาแล้วผมจะทำ (ต่อโซน)

1. ทำผังชนจากตัวภาพ (แบบ `tools/build_open_field_mask.py`) ตรวจว่าทางออก จุดลง จุดเกิด และบอส เดินถึง — ย้ายจุดเกิดที่ตกบนสิ่งกีดขวางไปพื้นที่ใกล้สุด
2. ใส่ลงสำเนาเกม ส่งภาพในเกมจริงให้อนุมัติ
3. อนุมัติแล้วใส่ลงเกมจริง (สำรองไฟล์ก่อน) รันชุดทดสอบทั้งหมด
