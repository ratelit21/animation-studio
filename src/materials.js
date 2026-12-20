import * as THREE from 'three';

let seed = 93741;
export function random() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
export function canvasTexture(w, h, draw) {
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
export function loadTexture(name) {
  const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}assets/${name}`);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function createMaterials() {
  const wood = canvasTexture(1024,1024,(ctx,w,h) => {
    ctx.fillStyle = '#72462b';ctx.fillRect(0,0,w,h);
    for(let i=0;i<6500;i++) {
      const y=random()*h, x=random()*w;
      ctx.strokeStyle=`rgba(${random()>.5?'204,145,86':'31,16,10'},${.025+random()*.14})`;
      ctx.lineWidth=.25+random()*1.6; ctx.beginPath();ctx.moveTo(x,y);
      ctx.bezierCurveTo(x+70,y+random()*8,x+200,y-4,x+100+random()*750,y+random()*8);ctx.stroke();
    }
    for(let i=0;i<8;i++) {
      const y=i*128;ctx.fillStyle='rgba(20,10,5,.65)';ctx.fillRect(0,y,1024,3);
      const x=(i%2)*480+80;ctx.fillRect(x,y,2,128);
      for(const xx of [x+12,x+460]) {ctx.fillStyle='#2d1a11';ctx.beginPath();ctx.arc(xx,y+12,1.8,0,Math.PI*2);ctx.fill();}
    }
  });
  wood.wrapS=wood.wrapT=THREE.RepeatWrapping;
  const deskWood=wood.clone(); deskWood.repeat.set(1.3,.65);
  const floorWood=wood.clone();floorWood.repeat.set(2.2,3.4);
  const wall=canvasTexture(256,256,(c,w,h)=>{
    const data=c.createImageData(w,h);
    for(let i=0;i<data.data.length;i+=4){const n=random()*14;data.data.set([68+n,43+n,31+n,255],i);}c.putImageData(data,0,0);
  });
  wall.wrapS=wall.wrapT=THREE.RepeatWrapping;wall.repeat.set(6,4);
  const cup=canvasTexture(512,512,(c,w,h)=>{
    c.fillStyle='#d5c9ab';c.fillRect(0,0,w,h);
    for(let i=0;i<120;i++){
      const x=random()*w,y=random()*h,r=4+random()*5;
      c.fillStyle='#304d55';
      for(let j=0;j<5;j++){const a=j*Math.PI*.4;c.beginPath();c.ellipse(x+Math.cos(a)*r,y+Math.sin(a)*r,r*.55,r, a,0,Math.PI*2);c.fill();}
      c.fillStyle='#ad8a56';c.beginPath();c.arc(x,y,2,0,Math.PI*2);c.fill();
    }
  });
  const rug=canvasTexture(1024,1024,(c,w,h)=>{
    c.fillStyle='#612d23';c.fillRect(0,0,w,h);
    for(let b=0;b<8;b++){c.strokeStyle=b%2?'#a78354':'#343634';c.lineWidth=7;c.strokeRect(18+b*14,18+b*14,w-36-b*28,h-36-b*28);}
    c.translate(w/2,h/2);c.rotate(Math.PI/4);
    for(let i=0;i<6;i++){c.strokeStyle=i%2?'#b18c59':'#283a3b';c.lineWidth=11;c.strokeRect(-260+i*30,-260+i*30,520-i*60,520-i*60);}
    c.resetTransform();for(let i=0;i<12000;i++){c.fillStyle=`rgba(237,200,148,${random()*.08})`;c.fillRect(random()*w,random()*h,1,3);}
  });
  const cane=canvasTexture(256,256,(c,w,h)=>{
    c.fillStyle='#3d2c1a';c.fillRect(0,0,w,h);
    for(let x=0;x<w;x+=12)for(let y=0;y<h;y+=12){c.strokeStyle='#987748';c.lineWidth=3;c.strokeRect(x,y,8,8);}
  });
  const bookTextures=new Map();
  function book(color, title){
    const key=color+title;if(bookTextures.has(key))return bookTextures.get(key);
    const t=canvasTexture(128,512,(c,w,h)=>{
      c.fillStyle=color;c.fillRect(0,0,w,h);c.fillStyle='#c2a577';
      c.fillRect(10,30,w-20,2);c.fillRect(10,470,w-20,2);c.fillRect(10,52,w-20,1);
      c.save();c.translate(80,85);c.rotate(Math.PI/2);c.font='19px Georgia';c.fillText(title,0,0);c.restore();
      c.font='13px Georgia';c.fillText('ATELIER',20,445);
      for(let i=0;i<500;i++){c.fillStyle='rgba(0,0,0,.08)';c.fillRect(random()*w,random()*h,random()*20,1);}
    });bookTextures.set(key,t);return t;
  }
  return {
    wood: new THREE.MeshStandardMaterial({map:wood,color:'#9e7954',roughness:.43}),
    floor: new THREE.MeshStandardMaterial({map:floorWood,color:'#b1835b',roughness:.25,metalness:.1}),
    desktop: new THREE.MeshStandardMaterial({map:deskWood,color:'#c29261',roughness:.3,metalness:.1}),
    wall: new THREE.MeshStandardMaterial({map:wall,roughness:.95}),
    darkWood:new THREE.MeshStandardMaterial({map:wood,color:'#533723',roughness:.5}),
    brass:new THREE.MeshStandardMaterial({color:'#b98642',metalness:.78,roughness:.28}),
    black:new THREE.MeshStandardMaterial({color:'#1b1918',metalness:.45,roughness:.32}),
    leather:new THREE.MeshStandardMaterial({color:'#452d24',roughness:.63}),
    cup:new THREE.MeshStandardMaterial({map:cup,roughness:.35}),
    cane:new THREE.MeshStandardMaterial({map:cane,roughness:.8,side:THREE.DoubleSide}),
    paper:new THREE.MeshStandardMaterial({map:loadTexture('paper.webp'),color:'#ffe9cb',roughness:.95}),
    rug:new THREE.MeshStandardMaterial({map:rug,roughness:1}),book,
  };
}
