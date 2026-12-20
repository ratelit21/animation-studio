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
    ctx.fillStyle='#534338';ctx.fillRect(0,0,w,h);
    // Long irregular fibres and fine pores, without floorboard seams on the desk.
    for(let i=0;i<13500;i++){
      const x=random()*w,y=random()*h;
      ctx.strokeStyle=`rgba(${random()>.48?'173,145,111':'17,23,22'},${.025+random()*.12})`;
      ctx.lineWidth=.25+random()*.85;ctx.beginPath();ctx.moveTo(x,y);
      ctx.bezierCurveTo(x+60,y+2,x+200,y-3,x+90+random()*700,y+random()*5);ctx.stroke();
    }
    for(let i=0;i<50;i++){const x=random()*w,y=random()*h;ctx.strokeStyle='rgba(220,192,147,.09)';ctx.lineWidth=.5;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+random()*80,y+2);ctx.stroke();}
  });
  wood.wrapS=wood.wrapT=THREE.RepeatWrapping;
  const deskWood=wood.clone(); deskWood.repeat.set(1.2,.7);
  // Poly Haven wooden_planks, CC0: local photographic diffuse / OpenGL normal / roughness.
  const floorWood=loadTexture('pbr/wooden_planks_diff_1k.jpg');
  const floorNormal=loadTexture('pbr/wooden_planks_nor_gl_1k.jpg');
  const floorRough=loadTexture('pbr/wooden_planks_rough_1k.jpg');
  floorNormal.colorSpace=floorRough.colorSpace=THREE.NoColorSpace;
  for(const texture of [floorWood,floorNormal,floorRough]){texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(2.2,3.4);}
  const wall=canvasTexture(256,256,(c,w,h)=>{
    const data=c.createImageData(w,h);
    for(let i=0;i<data.data.length;i+=4){const n=random()*9;data.data.set([50+n,59+n,56+n,255],i);}c.putImageData(data,0,0);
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
  // CC0. Met Museum carpet, 1974.149.26. Source: https://commons.wikimedia.org/wiki/File:Carpet_MET_wb-1974.149.26.jpeg
  // Portrait 800×1042; plane UVs keep the long axis along the 4.5 m room depth. loadTexture sets SRGB.
  const rug=loadTexture('atelier-rug.webp');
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
    wood: new THREE.MeshStandardMaterial({map:wood,bumpMap:wood,bumpScale:.009,color:'#a59a89',roughness:.48}),
    floor: new THREE.MeshPhysicalMaterial({map:floorWood,normalMap:floorNormal,normalScale:new THREE.Vector2(.45,.45),roughnessMap:floorRough,color:'#b3b7b3',roughness:.78,metalness:0,clearcoat:.17,clearcoatRoughness:.4}),
    desktop: new THREE.MeshPhysicalMaterial({map:deskWood,bumpMap:deskWood,bumpScale:.006,color:'#bbb0a0',roughness:.31,metalness:.06,clearcoat:.8,clearcoatRoughness:.22}),
    wall: new THREE.MeshStandardMaterial({map:wall,bumpMap:wall,bumpScale:.025,roughness:.95}),
    darkWood:new THREE.MeshStandardMaterial({map:wood,color:'#484d49',roughness:.48}),
    brass:new THREE.MeshStandardMaterial({color:'#a58b60',metalness:.82,roughness:.32}),
    black:new THREE.MeshStandardMaterial({color:'#1b1918',metalness:.45,roughness:.32}),
    leather:new THREE.MeshStandardMaterial({color:'#452d24',roughness:.63}),
    cup:new THREE.MeshStandardMaterial({map:cup,roughness:.35}),
    cane:new THREE.MeshStandardMaterial({map:cane,roughness:.8,side:THREE.DoubleSide}),
    paper:new THREE.MeshStandardMaterial({map:loadTexture('paper.webp'),color:'#e9e7de',roughness:.95,emissive:'#c4b8a5',emissiveIntensity:.065}),
    rug:new THREE.MeshStandardMaterial({map:rug,roughness:1}),book,
  };
}
