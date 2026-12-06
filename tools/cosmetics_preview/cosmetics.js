/* ===== ชุดแต่งกาย Modular (ร่าง V2-R108): ชุด = ทาสีผ้า/ลาย/โลหะใหม่ทุกภาพตัวละคร · ปีก = ชั้นภาพวาดด้วยโค้ด ===== */
const COSTUMES={
  cos_knight:{n:'ชุดเกราะเงินนักรบ',cloth:[96,108,132],clothHi:[176,188,210],acc:[232,182,64],metal:[250,214,110],light:0},
  cos_sage:{n:'ชุดขาวผู้วิเศษ',cloth:[226,220,204],clothHi:[255,252,240],acc:[64,138,222],metal:[180,220,255],light:1},
  cos_dragon:{n:'ชุดเพลิงมังกร',cloth:[104,18,22],clothHi:[176,44,30],acc:[255,156,40],metal:[255,214,90],light:0}};
/* ทาสีชุดใหม่บนภาพตัวละคร 1 แผ่น (ช่องละ cw×ch): ผ้าสีเข้ม → สีชุด · ลายแดง → สีลาย · เครื่องเงิน → โลหะ
   คงเดิม: ผิว อาวุธ เส้นขอบ และผม (ไล่สีจากบนหัวผ่านพิกเซลมืดปานกลาง — ผมสว่างกว่าผ้าเล็กน้อย จึงไม่ลามเข้าผ้า) */
function costumeSheet(img,id,cw,ch){const C=COSTUMES[id];if(!C)return img;cw=cw||96;ch=ch||124;
  const c=document.createElement('canvas'),W=c.width=img.naturalWidth||img.width,H=c.height=img.naturalHeight||img.height,k=c.getContext('2d');k.drawImage(img,0,0);
  const d=k.getImageData(0,0,W,H),a=d.data,mix=(p,q,t)=>p+(q-p)*t,L=i=>.3*a[i]+.59*a[i+1]+.11*a[i+2],sat=i=>Math.max(a[i],a[i+1],a[i+2])-Math.min(a[i],a[i+1],a[i+2]);
  const dark=i=>a[i+3]>100&&L(i)<90&&sat(i)<50,mid=i=>dark(i)&&L(i)>=34,keep=new Uint8Array(W*H);
  for(let fy=0;fy<H;fy+=ch)for(let fx=0;fx<W;fx+=cw){const q=[];for(let y=fy;y<Math.min(H,fy+40);y++)for(let x=fx;x<Math.min(W,fx+cw);x++){const p=y*W+x;if(dark(p*4)){keep[p]=1;q.push(p)}}
    while(q.length){const p=q.pop(),x=p%W,y=p/W|0;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const X=x+dx,Y=y+dy;if(X<fx||X>=fx+cw||Y<fy||Y>=fy+ch||X>=W||Y>=H)continue;const n=Y*W+X;if(!keep[n]&&mid(n*4)){keep[n]=1;q.push(n)}}}}
  /* ตาแดง: จุดแดงเล็ก (< 40 พิกเซลติดกัน) ใน 64 แถวบนของช่อง (หัว) คงเดิม — ผ้าคาดหัว/โบว์เป็นผืนใหญ่จึงยังเปลี่ยนสี */
  const isRed=i=>a[i]>110&&a[i+1]<a[i]*.5&&a[i+2]<a[i]*.55,seenR=new Uint8Array(W*H);
  for(let p=0;p<W*H;p++){if(seenR[p]||(p/W|0)%ch>=64||!isRed(p*4))continue;const comp=[p],st=[p];seenR[p]=1;
    while(st.length){const u=st.pop(),x=u%W,y=u/W|0;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=W||Y>=H)continue;const n=Y*W+X;if(!seenR[n]&&isRed(n*4)&&Y%ch<64){seenR[n]=1;st.push(n);comp.push(n)}}}
    if(comp.length<40)for(const u of comp)keep[u]=1}
  for(let p=0;p<W*H;p++){const i=p*4;if(a[i+3]<8||keep[p])continue;const r=a[i],g=a[i+1],b=a[i+2],y=(p/W|0)%ch,lum=L(i),s=sat(i);
    const red=r>110&&g<r*.5&&b<r*.55;
    if(red){const v=Math.min(1.3,r/190);a[i]=Math.min(255,C.acc[0]*v);a[i+1]=Math.min(255,C.acc[1]*v);a[i+2]=Math.min(255,C.acc[2]*v)}
    else if(y<52)continue;
    else if(lum<22){if(C.light)for(let j=0;j<3;j++)a[i+j]=C.cloth[j]*.32} /* เส้นขอบ: ชุดสีอ่อนใช้ขอบสีเข้มของชุด */
    else if(lum<80&&s<44){const t=Math.min(1,lum/80),v=C.light?.66+t*.42:.42+t*1.05,st=((p%W)+y)%6===0&&y%3===0?.2:0;
      for(let j=0;j<3;j++)a[i+j]=Math.min(255,mix(C.cloth[j],C.clothHi[j],Math.min(1,t*.8+st))*v)}
    else if(lum>150&&s<36){const v=lum/230;for(let j=0;j<3;j++)a[i+j]=Math.min(255,C.metal[j]*v)}}
  k.putImageData(d,0,0);return c}
/* ปีก: วาดแบบพิกเซลบนผืนเล็กแล้วขยาย (เห็นเป็นพิกเซลชัด) · แคชตามชนิด/ทิศ/เฟรม */
const WINGS={
  wing_angel:{n:'ปีกนกขาว',kind:'feather',c:[[250,250,255],[206,218,240],[150,166,200]]},
  wing_bat:{n:'ปีกผีเสื้อราตรี',kind:'bat',c:[[120,70,170],[74,40,112],[40,20,64]]},
  wing_fire:{n:'ปีกเพลิง',kind:'feather',c:[[255,224,96],[255,140,40],[200,50,20]]}};
const WINGC={};
function wingImg(id,side,fr){const key=id+side+fr;if(WINGC[key])return WINGC[key];const Wd=WINGS[id],S=40,c=document.createElement('canvas');c.width=S;c.height=S;const k=c.getContext('2d');
  /* ปีกขวาเริ่มที่ (2,20) กางออกไปทางขวาบน · fr 0–3 = กระพือ */
  const up=[0,.12,.22,.12][fr],col=i=>'rgb('+Wd.c[i]+')';k.save();k.translate(2,20);k.rotate(-up);
  if(Wd.kind==='feather'){for(let f=0;f<5;f++){const len=34-f*5,ang=-.55+f*.28;k.save();k.rotate(ang);k.fillStyle=col(f%2?1:0);k.beginPath();k.moveTo(0,-2);k.lineTo(len,-4);k.lineTo(len+2,0);k.lineTo(len-4,3);k.lineTo(0,3);k.closePath();k.fill();k.fillStyle=col(2);k.fillRect(2,2,len-6,1);k.restore()}
    k.fillStyle=col(0);k.beginPath();k.ellipse(6,-4,8,6,-.6,0,7);k.fill()}
  else{k.fillStyle=col(1);k.beginPath();k.moveTo(0,0);k.lineTo(12,-16);k.lineTo(36,-14);k.lineTo(30,-4);k.lineTo(34,6);k.lineTo(22,2);k.lineTo(16,12);k.lineTo(6,4);k.closePath();k.fill();
    k.strokeStyle=col(2);k.lineWidth=1.5;for(const[x,y]of[[12,-16],[36,-14],[34,6],[16,12]]){k.beginPath();k.moveTo(1,0);k.lineTo(x,y);k.stroke()}k.fillStyle=col(0);k.fillRect(10,-12,3,2)}
  k.restore();
  /* เส้นขอบเข้ม 1 พิกเซล (สไตล์เดียวกับตัวละคร) */
  const d=k.getImageData(0,0,S,S),a=d.data,o=new Uint8ClampedArray(a);for(let y=0;y<S;y++)for(let x=0;x<S;x++){const i=(y*S+x)*4;if(a[i+3]>40)continue;
    for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=S||Y>=S)continue;if(a[(Y*S+X)*4+3]>40){o[i]=24;o[i+1]=18;o[i+2]=30;o[i+3]=255;break}}}
  k.putImageData(new ImageData(o,S,S),0,0);
  if(side<0){const m=document.createElement('canvas');m.width=S;m.height=S;const mk=m.getContext('2d');mk.translate(S,0);mk.scale(-1,1);mk.drawImage(c,0,0);return WINGC[key]=m}return WINGC[key]=c}
/* วาดปีกที่เท้า (x,y) ตามทิศ — before: วาดก่อนตัว (S/E/W) · after: วาดหลังตัว (N = หันหลัง ปีกอยู่หน้า) */
function drawWings(K,id,x,y,dir,sc,t,phase){if(!WINGS[id])return;const fr=Math.floor(t*6)%4,S=40*sc*1.05,by=y-66*sc; /* โคนปีกที่ไหล่ (เหนือเท้า 66 หน่วยภาพ) */
  if(phase==='before'&&dir==='N')return;if(phase==='after'&&dir!=='N')return;K.save();K.imageSmoothingEnabled=false;
  if(dir==='E'||dir==='W'){const s=dir==='E'?-1:1;K.drawImage(wingImg(id,s,fr),x+(s>0?-2*sc:-S+2*sc),by-S/2,S,S)}
  else{K.drawImage(wingImg(id,1,fr),x+2*sc,by-S/2,S,S);K.drawImage(wingImg(id,-1,fr),x-S-2*sc,by-S/2,S,S)}K.restore()}
