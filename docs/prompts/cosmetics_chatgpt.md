# ชุดคำสั่งภาพของแต่งกาย (ทำใหม่ให้เข้ากับตัวละคร) — V2-R116

เจ้าของสั่ง (V2-R115): "อนุมัติได้ แต่ต้องทำใหม่ให้เข้ากับตัวละคร" · Canva เครดิตหมด → ใช้ ChatGPT
แนบทุกครั้ง: `docs/prompts/ref/character_style_ref.png` (นักสู้ชาย + นักธนูหญิง 4 ทิศ: หน้า หลัง ซ้าย ขวา)
ส่งกลับเป็น PNG ขนาดเต็ม · พื้นหลังสีม่วงแดง #FF00FF ล้วน (ผมตัดพื้นหลังเองได้แม่นกว่าพื้นใส)

## 1) ปีกนกขาว (ของกิจกรรมเปิดเซิร์ฟเวอร์)

```
Use the attached image ONLY as the art-style reference (chibi pixel-art Hmong characters, 96x124 px each, shown facing front, back, left, right). Match its exact pixel density, dark 1-pixel outlines, soft cel shading and color palette. Do not draw any character.
Create a pixel-art sprite sheet of a pair of WHITE FEATHERED WINGS sized to fit these characters (each wing about 40 px long at the characters' scale), on a flat solid #FF00FF background.
Layout: 3 rows x 2 columns, each cell 192 x 128 px, wings centered in each cell:
row 1 = wings seen from BEHIND (character facing away), row 2 = wings seen from the FRONT (character facing us; wings peek out behind the shoulders), row 3 = ONE wing seen from the SIDE.
column 1 = wings raised (flap up), column 2 = wings lowered (flap down).
Small Hmong touch: a thin red-and-silver embroidered band on the upper wing coverts. Original artwork, no text, no grid lines, no shadows on the background.
```

## 2) มงกุฎ 3 สี

```
Use the attached image ONLY as the art-style reference (same pixel density, outlines, shading). Do not draw any character.
Pixel-art sprite sheet on a flat solid #FF00FF background: 3 small crowns sized to sit on these characters' heads (about 28 px wide at the characters' scale), each in 2 views (front, side) — 3 rows x 2 columns, cells 96 x 64 px:
row 1 gold crown with green jade, row 2 gold crown with ruby red, row 3 silver crown with violet amethyst. Hmong silver-jewelry style details (small coin dangles). Original artwork, no text, no grid lines.
```

## 3) ปีกแสง 3 สี (ทอง ฟ้า ชมพู) — เลือกทำหลังปีกนกขาวผ่าน

ใช้คำสั่งข้อ 1 แต่เปลี่ยน "WHITE FEATHERED WINGS" เป็น "glowing translucent spirit-light wings (gold / cyan / rose), soft pixel glow, no blur" และทำ 1 แผ่นต่อสี

## ส่งภาพกลับมาแล้วผมจะทำ

ตัดพื้นหลัง → วัดตำแหน่งโคนปีก/ฐานมงกุฎ → ใส่ลงสำเนาเกม ถ่ายภาพบนตัวละครทุกอาชีพ 4 ทิศให้อนุมัติ → อนุมัติแล้วแทนภาพเดิม (ชื่อไอเทม/ค่าพลังเหมือนเดิม)
