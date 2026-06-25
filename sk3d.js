const SK3D = (() => {
'use strict';

const THREE_CDNS = [
  'https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.module.js',
  'https://unpkg.com/three@0.128.0/build/three.module.js',
  'https://esm.sh/three@0.128.0',
];
const EX_BASES = [
  'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/jsm/',
  'https://unpkg.com/three@0.128.0/examples/jsm/',
];

let THREE = null, PP = {}, _loadP = null, _loaded = false;

async function _loadEngine(onStatus) {
  if (_loaded) return;
  if (_loadP) return _loadP;
  _loadP = (async () => {
    let mod = null, err = null;
    for (const url of THREE_CDNS) {
      try { onStatus && onStatus('Loading 3D engine…'); mod = await import(/* @vite-ignore */ url); break; }
      catch (e) { err = e; }
    }
    if (!mod) throw err || new Error('engine load failed');
    THREE = mod.default && mod.default.WebGLRenderer ? mod.default : mod;

    const need = [
      ['EffectComposer','postprocessing/EffectComposer.js'],
      ['RenderPass','postprocessing/RenderPass.js'],
      ['ShaderPass','postprocessing/ShaderPass.js'],
      ['UnrealBloomPass','postprocessing/UnrealBloomPass.js'],
      ['CopyShader','shaders/CopyShader.js'],
      ['LuminosityHighPassShader','shaders/LuminosityHighPassShader.js'],
    ];
    for (const base of EX_BASES) {
      try {
        const out = {};
        for (const [k, p] of need) { const m = await import(/* @vite-ignore */ base + p); out[k] = m[k] || m.default; }
        PP = out; break;
      } catch (e) { err = e; PP = {}; }
    }
    _loaded = true;
  })();
  return _loadP;
}

// ── Procedural textures ─────────────────────────────────────────────────────
function shade(hex, amt) {
  const h = hex.replace('#', '');
  const cl = v => Math.max(0, Math.min(255, v));
  const r = cl(parseInt(h.slice(0,2),16)+amt), g = cl(parseInt(h.slice(2,4),16)+amt), b = cl(parseInt(h.slice(4,6),16)+amt);
  return '#' + [r,g,b].map(v=>v.toString(16).padStart(2,'0')).join('');
}
function stoneTex(base, mortar) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = mortar; x.fillRect(0,0,256,256);
  const bw=64,bh=32;
  for (let row=0;row<8;row++){ const off=(row%2)?bw/2:0;
    for (let col=-1;col<5;col++){ const bx=col*bw+off+2,by=row*bh+2,w=bw-4,h=bh-4;
      x.fillStyle = shade(base, -14 + ((Math.random()*28)|0)); x.fillRect(bx,by,w,h);
      for (let s=0;s<40;s++){ x.fillStyle='rgba(0,0,0,'+(Math.random()*0.18).toFixed(2)+')'; x.fillRect(bx+Math.random()*w,by+Math.random()*h,2,2); }
      x.strokeStyle='rgba(0,0,0,.35)'; x.lineWidth=1; x.strokeRect(bx,by,w,h);
    }}
  const t = new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; return t;
}
function floorTex(base) {
  const c = document.createElement('canvas'); c.width=c.height=256; const x=c.getContext('2d');
  x.fillStyle=base; x.fillRect(0,0,256,256);
  for (let i=0;i<5;i++) for (let j=0;j<5;j++){ x.fillStyle=shade(base,-10+((Math.random()*22)|0)); x.fillRect(i*51,j*51,50,50); }
  for (let s=0;s<1400;s++){ x.fillStyle='rgba(0,0,0,'+(Math.random()*0.22).toFixed(2)+')'; x.fillRect(Math.random()*256,Math.random()*256,2,2); }
  const t = new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; return t;
}

// ── Color grade post-FX — bright fantasy daylight ───────────────────────────
const GRADE = {
  uniforms: { tDiffuse:{value:null}, uTime:{value:0}, uSat:{value:1.18}, uGrain:{value:0.018}, uVig:{value:0.65}, uHurt:{value:0} },
  vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime,uSat,uGrain,uVig,uHurt; varying vec2 vUv;
    float rnd(vec2 c){return fract(sin(dot(c,vec2(12.9898,78.233)))*43758.5453);}
    void main(){
      vec4 c=texture2D(tDiffuse,vUv);
      float l=dot(c.rgb,vec3(0.299,0.587,0.114));
      c.rgb=mix(vec3(l),c.rgb,uSat);               // boosted saturation
      c.rgb*=vec3(1.04,1.08,0.95);                 // warm golden-green daylight tint
      c.rgb=clamp(c.rgb*1.22,0.0,1.0);             // brightness lift
      vec2 q=vUv-0.5; float v=smoothstep(0.85,0.0,dot(q,q)*uVig*2.0);
      c.rgb*=mix(0.78,1.0,v);                      // soft vignette only
      c.rgb+=(rnd(vUv+fract(uTime))-0.5)*uGrain;
      c.r=mix(c.r,min(1.0,c.r+0.5),uHurt);
      c.gb*=(1.0-uHurt*0.5);
      gl_FragColor=c;
    }`,
};

// ── THE SUNDERED REALM — forest outside the Shattered Keep ───────────────────
// 1 = tree-cluster / impassable forest   0 = open glade / road
// The player spawns in the southern forest glade (bottom) and faces NORTH up the
// Old Kings Road toward the Shattered Keep courtyard (top), where the Shadow Lord
// (B) waits amid the ruins.
const RAW = [
  '1111111111111111111111111',
  '1111100000000000000011111',
  '1111100000000000000011111',
  '111110000000B000000011111',
  '1111100000000000000011111',
  '1111100000000000000011111',
  '1111100000000000000011111',
  '1111111110000000111111111',
  '1111111110000000111111111',
  '1111111110000000011010111',
  '1110110001100011001110111',
  '1111111000000000000110111',
  '1111111000000000010101111',
  '1110111001100011010011111',
  '1110000000000000011000111',
  '1111110011000000000111111',
  '1111110111000001110111111',
  '1111110011000000010111111',
  '1111010100000001110101111',
  '1111001100000000000001111',
  '1111011000000000001111111',
  '1111111000000000001011111',
  '1111101000000000001101111',
  '1111000000000000000001111',
  '1111111111111111111111111',
];
const MAP = RAW.map(r => r.split('').map(ch => ch === '1' ? 1 : 0));
const BOSS_CELL = (() => { for (let z=0;z<RAW.length;z++){ const xx=RAW[z].indexOf('B'); if (xx>=0) return {x:xx,z}; } return {x:19,z:15}; })();
const MH = MAP.length, MW = MAP[0].length, CELL = 4, WALL_H = 4;
const isWall = (cx, cz) => (cx<0||cz<0||cx>=MW||cz>=MH) ? true : MAP[cz][cx] === 1;

// ── Engine / scene state ─────────────────────────────────────────────────────
let canvas, renderer, scene, camera, composer, gradePass, bloomPass, clock;
let torch, torchTarget, ambient;
let raf = 0, running = false, started = false, paused = false;
let enemies = [], pickups = [], boss = null, swordMesh = null;
let keys = {}, yaw = 0, pitch = 0;
// Drag-to-look state (pointer lock is unavailable in a sandboxed iframe, so we
// rotate the camera while the mouse button is held instead).
let dragging = false, lastMX = 0, lastMY = 0, dragMoved = 0;
let hearts = 6, maxHearts = 6, score = 0, invuln = 0, attackT = 0, bob = 0, hurtFlash = 0;
let onHud = null, onEnd = null, msg = '', msgT = 0;
let _resizeBound = null, _keydown = null, _keyup = null;
// ── Ray-traced reflections + sun ─────────────────────────────────────────────
// Real-time environment reflections are produced by a CubeCamera that re-renders
// the scene into a cube render-target every frame; reflective materials sample it.
let sunMesh = null, sunGlow = null, sunLight = null;
let cubeCam = null, cubeRT = null, reflectGround = null, reflectMats = [];
let RT_QUALITY = true;      // "ray tracing" quality bundle on by default
let _rtFrame = 0;           // throttle cube-camera updates for perf
// ── Camera modes + shield/block + third-person body ──────────────────────────
let camMode = 0;            // 0 = first-person, 1 = third-person close, 2 = third-person far
let blocking = false, rmbDown = false, uiBlockHeld = false, blockAmt = 0, fpShieldAmt = 0;
let playerRig = null, knightParts = null, fpShield = null;
// ── Spell projectiles (cast by Ashen Acolytes & the Shadow Lord) ────────────
let spells = [];
let _spellVec = null;   // reusable THREE.Vector3, created lazily after engine load
// ── Input / settings (keyboard + gamepad) ──────────────────────────────────
const _settings = { sens:1.0, invertY:false, vol:1.0, pad:true };
let _padPrev = {}, _padBlock = false;
const TP_DIST = [0, 5.4, 9.8], TP_HEIGHT = [0, 2.3, 3.4];

// ── Build the level geometry ─────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════════════════
// VERDANT EXPANSE — Fantasy Forest Level
// Procedural texture helpers
// ═══════════════════════════════════════════════════════════════════════════

// Bark texture — dark brown with vertical grain lines
function barkTex() {
  const c = document.createElement('canvas'); c.width=128; c.height=256; const x=c.getContext('2d');
  x.fillStyle='#3b2008'; x.fillRect(0,0,128,256);
  // vertical grain streaks
  for (let i=0; i<60; i++) {
    const bx=Math.random()*128, bw=1+Math.random()*3;
    const col=`rgba(${20+Math.random()*40|0},${8+Math.random()*18|0},0,${0.25+Math.random()*0.5})`;
    x.fillStyle=col; x.fillRect(bx,0,bw,256);
  }
  // horizontal ridge noise
  for (let y=0; y<256; y+=6+Math.random()*10) {
    x.strokeStyle=`rgba(0,0,0,${0.1+Math.random()*0.18})`; x.lineWidth=0.8;
    x.beginPath(); x.moveTo(0,y); x.lineTo(128,y+(Math.random()-0.5)*4); x.stroke();
  }
  // knot details
  for (let k=0;k<4;k++) {
    const kx=20+Math.random()*88, ky=20+Math.random()*216;
    x.strokeStyle='rgba(0,0,0,0.4)'; x.lineWidth=1.5;
    x.beginPath(); x.ellipse(kx,ky,6,4,Math.random()*Math.PI,0,Math.PI*2); x.stroke();
  }
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; return t;
}

// Mossy ground texture — rich green-brown with grass tufts
function mossGroundTex() {
  const c=document.createElement('canvas'); c.width=c.height=256; const x=c.getContext('2d');
  x.fillStyle='#2d4a18'; x.fillRect(0,0,256,256);
  // mossy patches
  for (let i=0;i<200;i++) {
    const px=Math.random()*256, py=Math.random()*256, r=4+Math.random()*16;
    const g=40+Math.random()*40|0, gr=20+Math.random()*20|0;
    x.fillStyle=`rgba(${gr},${g+20},${gr-5},${0.3+Math.random()*0.45})`;
    x.beginPath(); x.arc(px,py,r,0,Math.PI*2); x.fill();
  }
  // exposed dirt patches
  for (let i=0;i<50;i++) {
    x.fillStyle=`rgba(${60+Math.random()*20|0},${35+Math.random()*15|0},${10+Math.random()*10|0},${0.2+Math.random()*0.3})`;
    x.fillRect(Math.random()*256,Math.random()*256,8+Math.random()*20,4+Math.random()*8);
  }
  // root ridges
  for (let i=0;i<12;i++) {
    const rx=Math.random()*256, ry=Math.random()*256;
    x.strokeStyle='rgba(35,15,5,0.55)'; x.lineWidth=1.5+Math.random()*2;
    x.beginPath(); x.moveTo(rx,ry); x.quadraticCurveTo(rx+30*(Math.random()-.5),ry+20,rx+60*(Math.random()-.5),ry+40); x.stroke();
  }
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; return t;
}

// Mushroom cap texture — emissive bioluminescent spots on dark cap
function mushTex(col1, col2) {
  const c=document.createElement('canvas'); c.width=c.height=128; const x=c.getContext('2d');
  x.fillStyle=col1; x.fillRect(0,0,128,128);
  // glowing spots
  for (let i=0;i<18;i++) {
    const px=10+Math.random()*108, py=10+Math.random()*108, r=3+Math.random()*7;
    const grd=x.createRadialGradient(px,py,0,px,py,r);
    grd.addColorStop(0,col2); grd.addColorStop(1,'rgba(0,0,0,0)');
    x.fillStyle=grd; x.beginPath(); x.arc(px,py,r,0,Math.PI*2); x.fill();
  }
  const t=new THREE.CanvasTexture(c); return t;
}

// ═══════════════════════════════════════════════════════════════════════════
// VERDANT EXPANSE — main level builder
// Groups: ground, trees, bridges, mushrooms
// ═══════════════════════════════════════════════════════════════════════════
// ── Stone & water textures for set-pieces ──────────────────────────────────
function stoneTex(){
  const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');
  x.fillStyle='#67676b';x.fillRect(0,0,128,128);
  for(let i=0;i<420;i++){const v=42+Math.random()*86;x.fillStyle='rgba('+v+','+v+','+(v+4)+',0.40)';x.fillRect(Math.random()*128,Math.random()*128,2+Math.random()*4,2+Math.random()*4);}
  x.strokeStyle='rgba(18,18,20,0.55)';x.lineWidth=1.5;
  for(let y=0;y<128;y+=18){x.beginPath();x.moveTo(0,y+(Math.random()*4-2));x.lineTo(128,y+(Math.random()*4-2));x.stroke();}
  for(let xx=0;xx<128;xx+=22){x.beginPath();x.moveTo(xx,0);x.lineTo(xx,128);x.stroke();}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(2,2);return t;
}
function fallTex(){
  const c=document.createElement('canvas');c.width=64;c.height=128;const x=c.getContext('2d');
  x.clearRect(0,0,64,128);
  for(let i=0;i<40;i++){const w=1+Math.random()*3;x.fillStyle='rgba(235,245,250,'+(0.25+Math.random()*0.5)+')';x.fillRect(Math.random()*64,0,w,128);}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(1,2);return t;
}

// ── The Shattered Keep — a ruined castle at the north courtyard ──────────────
function makeShatteredKeep(ox, oz){
  const grp=new THREE.Group();
  const stoneMap=stoneTex();
  const stone=new THREE.MeshStandardMaterial({map:stoneMap,color:0x7a7a7e,roughness:0.95,metalness:0.0});
  const darkStone=new THREE.MeshStandardMaterial({color:0x47474c,roughness:0.96});
  const box=(w,h,d,x,y,z,mat)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat||stone);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;grp.add(m);return m;};
  function tower(x,z,r,h,broken){
    const t=new THREE.Mesh(new THREE.CylinderGeometry(r,r*1.16,h,12),stone);
    t.position.set(x,h/2,z);t.castShadow=true;t.receiveShadow=true;grp.add(t);
    if(!broken){
      const n=10;
      for(let i=0;i<n;i++){const a=i/n*Math.PI*2;const cx=x+Math.cos(a)*r*0.92,cz=z+Math.sin(a)*r*0.92;box(r*0.34,1.1,r*0.34,cx,h+0.55,cz,stone);}
      const bl=new THREE.PointLight(0xff7a30,1.7,30,2);bl.position.set(x,h+1.7,z);grp.add(bl);
      const fire=new THREE.Mesh(new THREE.SphereGeometry(0.55,8,6),new THREE.MeshBasicMaterial({color:0xff8a30}));fire.position.set(x,h+1.5,z);grp.add(fire);
    } else {
      for(let i=0;i<5;i++){const a=Math.random()*Math.PI*2;const cx=x+Math.cos(a)*r*0.55,cz=z+Math.sin(a)*r*0.55;const b=box(r*0.42,1.4+Math.random()*1.6,r*0.42,cx,h+0.4,cz,darkStone);b.rotation.set((Math.random()-.5)*0.5,Math.random(),(Math.random()-.5)*0.5);}
    }
    return t;
  }
  function wall(x1,z1,x2,z2,h){
    const mx=(x1+x2)/2,mz=(z1+z2)/2,len=Math.hypot(x2-x1,z2-z1),ang=Math.atan2(z2-z1,x2-x1);
    const w=box(len,h,1.6,mx,h/2,mz,stone);w.rotation.y=-ang;
    const n=Math.max(2,Math.floor(len/1.8));
    for(let i=0;i<=n;i++){if(i%2)continue;const t=i/n;const cx=x1+(x2-x1)*t,cz=z1+(z2-z1)*t;const cr=box(1.0,1.0,1.7,cx,h+0.5,cz,stone);cr.rotation.y=-ang;}
    return w;
  }
  const cxw=ox;
  // perimeter walls (partly broken)
  wall(cxw-26,oz-6, cxw+26,oz-6, 7);
  wall(cxw-26,oz-6, cxw-26,oz+8, 6);
  wall(cxw+26,oz-6, cxw+26,oz+10, 6);
  // towers — two intact, two shattered, one great keep tower behind the boss
  tower(cxw-26,oz-6, 3.2,20,false);
  tower(cxw+26,oz-6, 3.2,16,true);
  tower(cxw-26,oz+9, 2.6,14,false);
  tower(cxw+26,oz+11,2.6,12,true);
  tower(cxw,    oz-4, 5.0,25,false);
  // gatehouse facing south (+z) toward the player
  box(2.4,11,2.4, cxw-6,5.5,oz+10, stone);
  box(2.4,11,2.4, cxw+6,5.5,oz+10, stone);
  box(16,2.4,2.6, cxw,11,oz+10, stone);
  // rubble strewn across the courtyard
  for(let i=0;i<16;i++){const a=Math.random()*Math.PI*2,rad=6+Math.random()*20;box(0.8+Math.random()*1.5,0.6+Math.random()*1.3,0.8+Math.random()*1.5, cxw+Math.cos(a)*rad,0.4,oz+6+Math.sin(a)*rad,darkStone).rotation.y=Math.random()*Math.PI;}
  // braziers flanking the gate — "the Flame whispers in the dark"
  [-6,6].forEach(sx=>{const bl=new THREE.PointLight(0xff8030,2.1,32,2);bl.position.set(cxw+sx,6,oz+9);grp.add(bl);const fire=new THREE.Mesh(new THREE.SphereGeometry(0.6,8,6),new THREE.MeshBasicMaterial({color:0xffa040}));fire.position.set(cxw+sx,5.4,oz+9);grp.add(fire);});
  scene.add(grp);
}

// ── River, waterfall & bridge along the eastern edge ────────────────────────
function makeRiverAndFalls(){
  const D=MH*CELL;
  const riverX=(MW+1.6)*CELL;
  const waterMat=new THREE.MeshStandardMaterial({color:0x21323c,roughness:0.07,metalness:0.9,envMap:cubeRT?cubeRT.texture:null,envMapIntensity:1.0,transparent:true,opacity:0.85});
  const water=new THREE.Mesh(new THREE.PlaneGeometry(CELL*5, D*1.7, 1,1),waterMat);
  water.rotation.x=-Math.PI/2; water.position.set(riverX,0.2,D/2-CELL/2); water.receiveShadow=true; scene.add(water);
  reflectGround=water; reflectMats.push(waterMat);
  // far bank cliff
  const rock=new THREE.MeshStandardMaterial({color:0x4a4640,roughness:1.0});
  const cliff=new THREE.Mesh(new THREE.BoxGeometry(CELL*3,16,D*1.7),rock);
  cliff.position.set(riverX+CELL*4,7,D/2-CELL/2); cliff.castShadow=true; cliff.receiveShadow=true; scene.add(cliff);
  // waterfall near the keep (north)
  const ft=fallTex();
  const fallMat=new THREE.MeshStandardMaterial({map:ft,color:0xcfe6ee,roughness:0.25,emissive:0x6a90a0,emissiveIntensity:0.35,transparent:true,opacity:0.8,side:THREE.DoubleSide});
  const fall=new THREE.Mesh(new THREE.PlaneGeometry(6,17),fallMat);
  fall.position.set(riverX+CELL*2.2,7.5,3*CELL); fall.rotation.y=-Math.PI/2; scene.add(fall);
  const foam=new THREE.Mesh(new THREE.CircleGeometry(3.6,20),new THREE.MeshStandardMaterial({color:0xcfe6ee,roughness:0.5,transparent:true,opacity:0.6}));
  foam.rotation.x=-Math.PI/2; foam.position.set(riverX+CELL*1.0,0.26,3*CELL); scene.add(foam);
  window._sk3dWater={fallMat};
  // stone bridge (scenery) crossing mid-river
  const bm=new THREE.MeshStandardMaterial({color:0x5a5a5e,roughness:0.95});
  const span=new THREE.Mesh(new THREE.BoxGeometry(CELL*7,1.0,4),bm); span.position.set(riverX-CELL*1.2,3.4,12*CELL); span.castShadow=true; scene.add(span);
  [-2.6,2.6].forEach(o=>{const pil=new THREE.Mesh(new THREE.BoxGeometry(1.3,5,3),bm); pil.position.set(riverX-CELL*1.2+o*2.5,1.8,12*CELL); pil.castShadow=true; scene.add(pil);});
}

// ── Distant backdrops: Ebonpeak (north) & Thornspire Citadel (east) ─────────
function makeDistantBackdrops(){
  const D=MH*CELL, W=MW*CELL;
  const mtnMat=new THREE.MeshStandardMaterial({color:0x39414b,roughness:1.0});
  const snowMat=new THREE.MeshStandardMaterial({color:0xdde6ee,roughness:0.9});
  for(let i=0;i<10;i++){
    const x=(i-4.5)*15+W/2, h=42+Math.random()*44, r=14+Math.random()*10, z=-CELL*12-Math.random()*40;
    const m=new THREE.Mesh(new THREE.ConeGeometry(r,h,6),mtnMat); m.position.set(x,h/2-6,z); m.rotation.y=Math.random(); scene.add(m);
    const cap=new THREE.Mesh(new THREE.ConeGeometry(r*0.42,h*0.3,6),snowMat); cap.position.set(x,h*0.84-6,z); cap.rotation.y=m.rotation.y; scene.add(cap);
  }
  const spireMat=new THREE.MeshStandardMaterial({color:0x2a2730,roughness:0.9,metalness:0.2});
  const cxw=W+CELL*15, czw=D*0.6;
  for(let i=0;i<11;i++){
    const sx=cxw+(Math.random()-0.5)*44, sz=czw+(Math.random()-0.5)*60, h=24+Math.random()*36, r=2+Math.random()*3;
    const s=new THREE.Mesh(new THREE.CylinderGeometry(r*0.3,r,h,6),spireMat); s.position.set(sx,h/2-3,sz); scene.add(s);
    const cone=new THREE.Mesh(new THREE.ConeGeometry(r*0.95,h*0.42,6),spireMat); cone.position.set(sx,h-3+h*0.2,sz); scene.add(cone);
  }
}

function buildLevel() {
  const W=MW*CELL, D=MH*CELL;
  const prng=(seed)=>{let s=seed*2654435761|0;s^=s>>16;s*=0x45d9f3b|0;s^=s>>16;return(s>>>0)/4294967296;};

  // ── GROUND — dark, mossy earth ─────────────────────────────────────────────
  const groundTex=mossGroundTex(); groundTex.repeat.set(MW*0.6,MH*0.6);
  const groundMat=new THREE.MeshStandardMaterial({map:groundTex,roughness:0.97,metalness:0.0,color:0x4e6a36});
  const groundGeo=new THREE.PlaneGeometry(W,D,MW*2,MH*2);
  const gpos=groundGeo.attributes.position;
  for(let i=0;i<gpos.count;i++){
    const px=gpos.getX(i),pz=gpos.getZ(i);
    const h=Math.sin(px*0.12)*0.22+Math.cos(pz*0.16)*0.18+Math.sin(px*0.4+pz*0.3)*0.08+(Math.random()-0.5)*0.04;
    gpos.setZ(i,gpos.getZ(i)+h);
  }
  gpos.needsUpdate=true; groundGeo.computeVertexNormals();
  const floor=new THREE.Mesh(groundGeo,groundMat);
  floor.rotation.x=-Math.PI/2; floor.position.set(W/2-CELL/2,0,D/2-CELL/2);
  floor.receiveShadow=true; scene.add(floor);

  // ── OLD KINGS ROAD — worn dirt strip up the central corridor ───────────────
  const roadMat=new THREE.MeshStandardMaterial({color:0x8a6a3e,roughness:1.0,metalness:0.0});
  const road=new THREE.Mesh(new THREE.PlaneGeometry(CELL*3.0, D*0.96, 1, 1),roadMat);
  road.rotation.x=-Math.PI/2; road.position.set(12*CELL,0.07,D/2-CELL/2); road.receiveShadow=true; scene.add(road);

  // ── TREES — darker, colder canopy for the grim mood ───────────────────────
  const bTex=barkTex();
  const barkMat=new THREE.MeshStandardMaterial({map:bTex,roughness:0.92,metalness:0.0,color:0x4a2e12});
  const leafMat=new THREE.MeshStandardMaterial({color:0x274d18,roughness:0.88,metalness:0.0,emissive:0x081a04,emissiveIntensity:0.12});
  const leafMatB=new THREE.MeshStandardMaterial({color:0x315e22,roughness:0.85,metalness:0.0,emissive:0x0c1806,emissiveIntensity:0.08});

  let wallCount=0;
  for(let z=0;z<MH;z++) for(let x=0;x<MW;x++) if(MAP[z][x]===1) wallCount++;

  const trunkGeo=new THREE.CylinderGeometry(0,1,1,7,3);
  const leafGeo=new THREE.SphereGeometry(1,7,5);
  const trunkInst=new THREE.InstancedMesh(trunkGeo,barkMat,wallCount);
  const leafInstA=new THREE.InstancedMesh(leafGeo,leafMat,wallCount);
  const leafInstB=new THREE.InstancedMesh(leafGeo,leafMatB,Math.floor(wallCount*0.6));
  trunkInst.castShadow=true; trunkInst.receiveShadow=true;
  leafInstA.castShadow=true; leafInstA.receiveShadow=true;
  leafInstB.castShadow=true;

  const mat4=new THREE.Matrix4(), p3=new THREE.Vector3(), qt=new THREE.Quaternion(), sc=new THREE.Vector3();
  let tidx=0, lidx=0;
  for(let z=0;z<MH;z++) for(let x=0;x<MW;x++){
    if(MAP[z][x]!==1) continue;
    const seed=x*97+z*1009;
    const wx=x*CELL, wz=z*CELL;
    const offX=(prng(seed+3)-0.5)*1.0, offZ=(prng(seed+4)-0.5)*1.0;
    const trH=7+prng(seed)*9, trW=0.55+prng(seed+1)*0.7;
    const leanX=(prng(seed+6)-0.5)*0.22, leanZ=(prng(seed+7)-0.5)*0.22;
    p3.set(wx+offX,trH/2,wz+offZ);
    qt.setFromEuler(new THREE.Euler(leanX,prng(seed+8)*Math.PI*2,leanZ));
    sc.set(trW,trH,trW); mat4.compose(p3,qt,sc); trunkInst.setMatrixAt(tidx,mat4);
    const cY=trH+1.2+prng(seed+9)*1.5, cR=2.2+prng(seed+10)*2.0;
    p3.set(wx+offX+(leanX*trH*0.5),cY,wz+offZ+(leanZ*trH*0.5));
    qt.setFromEuler(new THREE.Euler(0,prng(seed+11)*Math.PI*2,0));
    sc.set(cR,cR*0.75,cR); mat4.compose(p3,qt,sc); leafInstA.setMatrixAt(tidx,mat4);
    if(lidx < Math.floor(wallCount*0.6)){
      const c2X=offX+(prng(seed+12)-0.5)*2.5, c2Z=offZ+(prng(seed+13)-0.5)*2.5, c2R=1.4+prng(seed+14)*1.4;
      p3.set(wx+c2X,cY-0.8+prng(seed+15)*1.5,wz+c2Z);
      sc.set(c2R,c2R*0.65,c2R); mat4.compose(p3,qt,sc); leafInstB.setMatrixAt(lidx,mat4); lidx++;
    }
    tidx++;
  }
  trunkInst.instanceMatrix.needsUpdate=true; scene.add(trunkInst);
  leafInstA.instanceMatrix.needsUpdate=true; scene.add(leafInstA);
  leafInstB.count=lidx; leafInstB.instanceMatrix.needsUpdate=true; scene.add(leafInstB);

  // ── EERIE MUSHROOMS — a few, dimmer, for bioluminescent ambience ──────────
  const mushColors=[
    {stem:'#bdb6a6',cap:'#0a1a0f',spot:'rgba(0,220,120,0.9)',emissive:0x00a850,emCol:0x003018},
    {stem:'#b0a898',cap:'#050f1a',spot:'rgba(40,120,220,0.9)',emissive:0x0e54c0,emCol:0x001234},
  ];
  const sconces=[];
  const mushSeeds=[[10,17],[14,16],[8,14],[16,11],[12,9],[9,11],[15,13],[6,18],[18,17],[13,20]];
  mushSeeds.forEach(([mx,mz],mi)=>{
    if(mx>=MW||mz>=MH||MAP[mz][mx]!==0) return;
    const col=mushColors[mi%mushColors.length];
    const seed=mx*53+mz*179+mi*7;
    const mh=0.5+prng(seed)*1.0, mr=0.18+prng(seed+1)*0.2, cr=mr*2.0+prng(seed+2)*0.5;
    const wx=mx*CELL+(prng(seed+3)-0.5)*1.8, wz=mz*CELL+(prng(seed+4)-0.5)*1.8;
    const stem=new THREE.Mesh(new THREE.CylinderGeometry(mr*0.7,mr,mh,7),new THREE.MeshStandardMaterial({color:col.stem,roughness:0.85}));
    stem.position.set(wx,mh/2,wz); stem.castShadow=true; scene.add(stem);
    const cap=new THREE.Mesh(new THREE.SphereGeometry(cr,9,7,0,Math.PI*2,0,Math.PI*0.55),new THREE.MeshStandardMaterial({map:mushTex(col.cap,col.spot),emissive:col.emissive,emissiveIntensity:1.2,roughness:0.4,metalness:0.1,color:col.emCol,side:THREE.DoubleSide}));
    cap.position.set(wx,mh,wz); cap.castShadow=true; scene.add(cap);
    const ml=new THREE.PointLight(col.emissive,0.7,7,2.2); ml.position.set(wx,mh+0.3,wz); scene.add(ml);
    ml.userData={drift:{pulse:true,t:mi*0.55+Math.random()*2}};
    sconces.push(ml);
  });

  // ── DRIFTING ASH / SPORES — sparse, cold ──────────────────────────────────
  const moteMat=new THREE.MeshBasicMaterial({color:0x9fb0a0,transparent:true,opacity:0.16});
  const moteGeo=new THREE.SphereGeometry(0.1,5,4);
  for(let i=0;i<48;i++){
    const dm=new THREE.Mesh(moteGeo,moteMat.clone());
    dm.position.set(2+Math.random()*(W-4),0.3+Math.random()*4,2+Math.random()*(D-4));
    dm.userData={drift:{vx:(Math.random()-.5)*0.003,vy:0.0016+Math.random()*0.004,vz:(Math.random()-.5)*0.003,t:Math.random()*Math.PI*2}};
    scene.add(dm); sconces.push(dm);
  }

  // ── SET PIECES ─────────────────────────────────────────────────────────────
  makeShatteredKeep(12*CELL, 2.0*CELL);  // the keep at the north courtyard
  makeRiverAndFalls();                    // river + waterfall + bridge (E)
  makeDistantBackdrops();                 // Ebonpeak (N) + Thornspire Citadel (E)

  return sconces;
}

// ── Enemy factory ────────────────────────────────────────────────────────────
const ENEMY_TYPES = {
  // Hollowed Sentry — armoured undead knight, sword + kite shield, tattered cloak
  hollowed_sentry: { hp:4, sp:1.5, dmg:2, col:0x6a6a72, sz:1.0, name:'Hollowed Sentry' },
  // Blighted Wretch — hunched rot-creature smothered in fungal growths
  blighted_wretch: { hp:2, sp:1.4, dmg:1, col:0x6b4e2a, sz:0.8, name:'Blighted Wretch' },
  // Ashen Acolyte — robed devotee carrying a lantern, drifts silently
  ashen_acolyte:   { hp:2, sp:2.0, dmg:1, col:0x9090a8, sz:0.9, name:'Ashen Acolyte' },
};

// ═══════════════════════════════════════════════════════════════════════════
// CREATURE FX TOOLKIT — procedural normal/bump maps, reflections & magic VFX
// ───────────────────────────────────────────────────────────────────────────
// Everything here is procedural (no external assets). Textures are built once
// and shared across every creature so a sceneful of high-detail enemies stays
// cheap. _fxList holds animated emitters that frame() advances each tick.
// ═══════════════════════════════════════════════════════════════════════════
let _fxList = [];              // {pts, update(t)} — magic emitters animated per-frame
const _fxCache = {};           // shared CanvasTextures (lazy, built once)

// Build a tangent-space NORMAL map from a grayscale height canvas (Sobel).
// This is true per-pixel bump mapping — surfaces catch the torch & sun with
// real micro-relief instead of reading flat.
function _normalFromHeight(hc, strength) {
  const w = hc.width, h = hc.height, s = strength || 2.2;
  const src = hc.getContext('2d').getImageData(0,0,w,h).data;
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const octx = out.getContext('2d'); const od = octx.createImageData(w,h);
  const H = (X,Y)=>{ X=(X+w)%w; Y=(Y+h)%h; return src[(Y*w+X)*4]/255; };
  for (let y=0;y<h;y++) for (let x=0;x<w;x++){
    const dx = (H(x-1,y)-H(x+1,y))*s, dy = (H(x,y-1)-H(x,y+1))*s;
    let nx=dx, ny=dy, nz=1; const il = 1/Math.sqrt(nx*nx+ny*ny+nz*nz);
    nx*=il; ny*=il; nz*=il; const i=(y*w+x)*4;
    od.data[i]=(nx*0.5+0.5)*255; od.data[i+1]=(ny*0.5+0.5)*255; od.data[i+2]=(nz*0.5+0.5)*255; od.data[i+3]=255;
  }
  octx.putImageData(od,0,0);
  const t = new THREE.CanvasTexture(out); t.wrapS=t.wrapT=THREE.RepeatWrapping; return t;
}
// Height field of scattered blobs → used for dented metal / pitted stone / lumpy hide.
function _blobHeight(size, count, rmin, rmax, bias) {
  const c=document.createElement('canvas'); c.width=c.height=size; const x=c.getContext('2d');
  x.fillStyle='#808080'; x.fillRect(0,0,size,size);
  for (let i=0;i<count;i++){
    const px=Math.random()*size, py=Math.random()*size, r=rmin+Math.random()*(rmax-rmin);
    const up = Math.random() < (bias==null?0.5:bias);
    const g=x.createRadialGradient(px,py,0,px,py,r);
    const v=up?255:0; g.addColorStop(0,'rgba('+v+','+v+','+v+',0.5)'); g.addColorStop(1,'rgba('+v+','+v+','+v+',0)');
    x.fillStyle=g; x.beginPath(); x.arc(px,py,r,0,Math.PI*2); x.fill();
  }
  return c;
}
// Named, cached normal maps for each material family.
function fxNormal(kind) {
  if (_fxCache['n_'+kind]) return _fxCache['n_'+kind];
  let hc;
  if (kind==='metal')      hc=_blobHeight(256, 90, 6, 26, 0.45);   // battered plate
  else if (kind==='hide')  hc=_blobHeight(256,150, 8, 30, 0.6);    // lumpy rot-flesh
  else if (kind==='cloth') hc=_blobHeight(256, 60,10, 40, 0.5);    // woven sag
  else if (kind==='crystal')hc=_blobHeight(128, 40, 4, 14, 0.7);   // faceted sparkle
  else                     hc=_blobHeight(256,110, 6, 24, 0.5);
  const t=_normalFromHeight(hc, kind==='hide'?2.8:kind==='crystal'?3.2:2.0);
  if (kind==='metal') t.repeat.set(2,2);
  _fxCache['n_'+kind]=t; return t;
}
// Soft radial glow sprite for embers / motes / magic.
function _fxGlow() {
  if (_fxCache.glow) return _fxCache.glow;
  const c=document.createElement('canvas'); c.width=c.height=64; const x=c.getContext('2d');
  const g=x.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'rgba(255,255,255,1)'); g.addColorStop(0.28,'rgba(255,255,255,0.65)');
  g.addColorStop(0.7,'rgba(255,255,255,0.16)'); g.addColorStop(1,'rgba(255,255,255,0)');
  x.fillStyle=g; x.fillRect(0,0,64,64);
  _fxCache.glow=new THREE.CanvasTexture(c); return _fxCache.glow;
}
// Magic emitter: additive points that spiral and rise. Parented to a node so it
// rides along with the creature; animated in local space from _fxList.
function makeMagic(parent, opt) {
  opt = opt || {};
  const N = opt.count || 24, rad = opt.radius || 0.4, rise = opt.rise || 0.9;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N*3); const seed = [];
  for (let i=0;i<N;i++){
    const a=Math.random()*Math.PI*2, rr=(0.25+Math.random()*0.75)*rad;
    const s={ a, rr, y0:Math.random()*rise, sp:0.35+Math.random()*0.8, ph:Math.random()*6.28, sw:0.02+Math.random()*0.05 };
    seed.push(s); pos[i*3]=Math.cos(a)*rr; pos[i*3+1]=s.y0; pos[i*3+2]=Math.sin(a)*rr;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos,3));
  const mat = new THREE.PointsMaterial({ size:opt.size||0.18, map:_fxGlow(), color:opt.color!=null?opt.color:0x80c0ff,
    transparent:true, opacity:opt.opacity!=null?opt.opacity:0.95, blending:THREE.AdditiveBlending, depthWrite:false, sizeAttenuation:true });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled=false;
  if (opt.center) pts.position.set(opt.center[0],opt.center[1],opt.center[2]);
  parent.add(pts);
  const spin = opt.spin || 0.7;
  _fxList.push({ pts, update:(t)=>{
    const p = geo.attributes.position;
    for (let i=0;i<N;i++){ const s=seed[i];
      const y=(s.y0 + t*s.sp*0.8) % rise;
      const rr=s.rr*(1 - (y/rise)*0.45);
      const a=s.a + t*spin*s.sp;
      p.setXYZ(i, Math.cos(a)*rr + Math.sin(t*2.2+s.ph)*s.sw, y, Math.sin(a)*rr + Math.cos(t*1.9+s.ph)*s.sw);
    }
    p.needsUpdate=true;
  }});
  return pts;
}

function makeEnemy(type, cx, cz) {
  const t = ENEMY_TYPES[type];
  const g = new THREE.Group();
  const ENV = cubeRT ? cubeRT.texture : null;
  let castOrb = null, isCaster = false;   // set for spell-casting enemies

  if (type === 'hollowed_sentry') {
    // ── Hollowed Sentry: armoured undead knight — battered reflective plate ──
    const iron  = new THREE.MeshStandardMaterial({ color:0x6a6a74, roughness:0.42, metalness:0.95,
      normalMap:fxNormal('metal'), normalScale:new THREE.Vector2(0.7,0.7), envMap:ENV, envMapIntensity:0.85 });
    const ironDark = new THREE.MeshStandardMaterial({ color:0x44444c, roughness:0.5, metalness:0.95,
      normalMap:fxNormal('metal'), normalScale:new THREE.Vector2(0.6,0.6), envMap:ENV, envMapIntensity:0.7 });
    const rust  = new THREE.MeshStandardMaterial({ color:0x6a4422, roughness:0.85, metalness:0.45,
      normalMap:fxNormal('metal'), normalScale:new THREE.Vector2(0.5,0.5), envMap:ENV, envMapIntensity:0.3 });
    const cloth = new THREE.MeshStandardMaterial({ color:0x1a1618, roughness:0.97, side:THREE.DoubleSide,
      normalMap:fxNormal('cloth'), normalScale:new THREE.Vector2(0.8,0.8) });
    const gold  = new THREE.MeshStandardMaterial({ color:0x8a6f24, roughness:0.4, metalness:1.0, envMap:ENV, envMapIntensity:0.9 });
    const voidM = new THREE.MeshBasicMaterial({ color:0x120308 });
    if (ENV) reflectMats.push(iron, ironDark, rust, gold);
    const addM  = (geo,mat,x,y,z,p)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; (p||g).add(m); return m; };
    // Greaves + sabatons (rounded knees via spheres)
    [-0.16,0.16].forEach(sx=>{
      addM(new THREE.CylinderGeometry(0.15,0.13,1.1,12),iron,sx,0.55,0);
      addM(new THREE.SphereGeometry(0.16,12,10),ironDark,sx,1.05,0.02);    // knee cop
      addM(new THREE.SphereGeometry(0.13,12,10),iron,sx,0.10,0.02);        // ankle
      addM(new THREE.BoxGeometry(0.30,0.16,0.46),ironDark,sx,0.06,0.06);   // sabaton
    });
    // Faulds / pelvis + tabard scraps
    addM(new THREE.CylinderGeometry(0.34,0.30,0.40,14),rust,0,1.30,0);
    addM(new THREE.BoxGeometry(0.44,0.84,0.05),cloth,0,0.94,0.215);
    // Cuirass — tapered, with a raised central ridge for catch-light
    addM(new THREE.CylinderGeometry(0.34,0.30,0.92,16),iron,0,1.90,0);
    addM(new THREE.BoxGeometry(0.10,0.86,0.06),ironDark,0,1.90,0.30);      // sternum ridge
    addM(new THREE.TorusGeometry(0.30,0.07,10,18),gold,0,1.46,0.02).rotation.x=Math.PI/2; // belt
    // Gorget + rounded pauldrons (high-poly)
    addM(new THREE.SphereGeometry(0.20,16,12),ironDark,0,2.40,0);
    addM(new THREE.SphereGeometry(0.27,18,14),iron,-0.40,2.40,0);
    addM(new THREE.SphereGeometry(0.27,18,14),iron, 0.40,2.40,0);
    addM(new THREE.SphereGeometry(0.12,12,10),gold,-0.40,2.58,0.16);       // rivet
    addM(new THREE.SphereGeometry(0.12,12,10),gold, 0.40,2.58,0.16);
    // Great-helm — domed, with brow ridge, visor slit & crest
    addM(new THREE.SphereGeometry(0.22,18,16),iron,0,2.78,0).scale.set(1,1.15,1.05);
    addM(new THREE.BoxGeometry(0.40,0.07,0.40),voidM,0,2.74,0.005);        // visor slit
    addM(new THREE.BoxGeometry(0.42,0.05,0.05),gold,0,2.82,0.20);          // brow band
    addM(new THREE.ConeGeometry(0.07,0.42,8),gold,0,3.18,0);               // crest spike
    // Hollow eyes — emissive + a soul-fire ember plume rising from the visor
    const eyeM = new THREE.MeshBasicMaterial({ color:0xff3a22 });
    [-0.10,0.10].forEach(ex=>{ const e=new THREE.Mesh(new THREE.SphereGeometry(0.05,10,10),eyeM); e.position.set(ex,2.74,0.20); g.add(e); });
    // Tattered cloak down the back
    addM(new THREE.PlaneGeometry(0.92,1.7,1,1),cloth,0,1.58,-0.26).rotation.x=0.10;
    // Shield arm (left)
    const shArm=new THREE.Group(); shArm.position.set(-0.44,2.28,0.04); g.add(shArm);
    addM(new THREE.CylinderGeometry(0.12,0.10,0.66,12),iron,0,-0.30,0,shArm);
    addM(new THREE.SphereGeometry(0.12,12,10),ironDark,0,-0.62,0.02,shArm); // fist
    const sh=makeKiteShield(1.1); sh.position.set(-0.04,-0.46,0.28); sh.rotation.set(0.10,0.18,0.03); shArm.add(sh);
    // Sword arm (right) — raises a pitted, reflective blade
    const swArm=new THREE.Group(); swArm.position.set(0.44,2.28,0.04); g.add(swArm);
    addM(new THREE.CylinderGeometry(0.12,0.10,0.66,12),iron,0,-0.30,0,swArm);
    const rustBlade = new THREE.MeshStandardMaterial({color:0x9a8a82,roughness:0.45,metalness:1.0,
      normalMap:fxNormal('metal'), normalScale:new THREE.Vector2(0.6,0.6), envMap:ENV, envMapIntensity:1.0});
    if (ENV) reflectMats.push(rustBlade);
    addM(new THREE.BoxGeometry(0.085,1.40,0.03),rustBlade,0,0.30,0.04,swArm);
    addM(new THREE.ConeGeometry(0.05,0.22,4),rustBlade,0,1.10,0.04,swArm);  // point
    addM(new THREE.BoxGeometry(0.40,0.08,0.10),gold,0,-0.36,0.04,swArm);    // crossguard

  } else if (type === 'blighted_wretch') {
    // ── Blighted Wretch: rot-creature, lumpy bump-mapped hide, glowing fungi ──
    const rot   = new THREE.MeshStandardMaterial({ color:0x76562e, roughness:0.95, metalness:0.0,
      normalMap:fxNormal('hide'), normalScale:new THREE.Vector2(1.1,1.1) });
    const rotDk = new THREE.MeshStandardMaterial({ color:0x3a2810, roughness:0.98,
      normalMap:fxNormal('hide'), normalScale:new THREE.Vector2(1.0,1.0) });
    const capM  = new THREE.MeshStandardMaterial({ color:0x9fd06a, roughness:0.6, emissive:0x3a6a18, emissiveIntensity:0.9,
      normalMap:fxNormal('crystal'), normalScale:new THREE.Vector2(0.5,0.5) });
    const stemM = new THREE.MeshStandardMaterial({ color:0xcfcab0, roughness:0.85 });
    const eyeM  = new THREE.MeshBasicMaterial({ color:0xcfff55 });
    const addM  = (geo,mat,x,y,z,p)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; (p||g).add(m); return m; };
    // Hunched body — high-poly, irregular bulge
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.6,24,18), rot);
    body.scale.set(1.05,0.74,0.92); body.position.set(0,0.86,0.10); body.castShadow=true; body.receiveShadow=true; g.add(body);
    addM(new THREE.SphereGeometry(0.30,18,14),rot,0.18,1.06,0.12).scale.set(1,0.8,0.9);   // shoulder hump
    // Head fused into the body
    addM(new THREE.SphereGeometry(0.33,20,16),rot,0,1.50,-0.04);
    addM(new THREE.SphereGeometry(0.10,12,10),rotDk,0,1.42,0.30);        // brow
    // Bioluminescent eyes
    [-0.14,0.14].forEach(ex=>{ const e=new THREE.Mesh(new THREE.SphereGeometry(0.06,10,10),eyeM); e.position.set(ex,1.54,0.28); g.add(e); });
    // Glowing mushroom cap cluster on the back (emissive + faceted)
    [[-0.16,1.70,-0.30,0.20],[0.16,1.66,-0.28,0.24],[0,1.82,-0.20,0.16],[-0.02,1.50,-0.34,0.13]].forEach(([x,y,z,r])=>{
      const cap=new THREE.Mesh(new THREE.SphereGeometry(r,16,12,0,Math.PI*2,0,Math.PI/1.7),capM);
      cap.position.set(x,y,z); cap.castShadow=true; g.add(cap);
      addM(new THREE.CylinderGeometry(0.045,0.05,0.22,8),stemM,x,y-0.16,z);
    });
    // Smaller fungal nubs over the hide
    [[0.32,1.0,-0.06,0.10],[-0.34,0.92,-0.04,0.09],[0.10,0.60,0.20,0.08],[-0.20,0.66,0.18,0.07]].forEach(([x,y,z,r])=>{
      addM(new THREE.SphereGeometry(r,12,10,0,Math.PI*2,0,Math.PI/1.7),capM,x,y,z);
    });
    // Root-like limbs (tapered, bumpy)
    [[-0.62,0.82,0.05,-0.34],[0.62,0.82,0.05,0.34]].forEach(([x,y,z,rz])=>{
      const arm=new THREE.Mesh(new THREE.CylinderGeometry(0.08,0.035,0.72,10),rot); arm.position.set(x,y,z); arm.rotation.z=rz; arm.castShadow=true; g.add(arm);
      addM(new THREE.SphereGeometry(0.06,10,8),rotDk,x+(rz<0?-0.16:0.16),y-0.30,z);  // knuckle
    });
    // Root feet
    [[-0.20,0.12,0.05],[0.20,0.12,0.05],[0,0.12,0.18]].forEach(([x,y,z])=>{
      addM(new THREE.CylinderGeometry(0.07,0.03,0.30,8),rotDk,x,y,z);
    });

  } else {
    // ── Ashen Acolyte: robed caster — magic orb staff with swirling embers ──
    const robe  = new THREE.MeshStandardMaterial({ color:0x3a3a46, roughness:0.96, side:THREE.DoubleSide,
      normalMap:fxNormal('cloth'), normalScale:new THREE.Vector2(1.0,1.0), transparent:true, opacity:0.92 });
    const robeTrim = new THREE.MeshStandardMaterial({ color:0x6a6a86, roughness:0.7, metalness:0.3, envMap:ENV, envMapIntensity:0.4 });
    const pale  = new THREE.MeshStandardMaterial({ color:0xc2bbae, roughness:0.8, metalness:0.0,
      normalMap:fxNormal('hide'), normalScale:new THREE.Vector2(0.4,0.4) });
    const wood  = new THREE.MeshStandardMaterial({ color:0x3a2410, roughness:0.92, normalMap:fxNormal('metal'), normalScale:new THREE.Vector2(0.3,0.3) });
    const lanternM = new THREE.MeshStandardMaterial({ color:0x8a7a30, roughness:0.45, metalness:1.0, envMap:ENV, envMapIntensity:0.8 });
    const glowM = new THREE.MeshBasicMaterial({ color:0xffd866 });
    const eyeM  = new THREE.MeshBasicMaterial({ color:0x9ad0ff });
    if (ENV) reflectMats.push(robeTrim, lanternM);
    const addM  = (geo,mat,x,y,z,p)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; (p||g).add(m); return m; };
    // Robe — smooth tapered body + flared hem
    const robeBody=new THREE.Mesh(new THREE.CylinderGeometry(0.40,0.52,2.10,18),robe); robeBody.position.set(0,1.05,0); robeBody.castShadow=true; robeBody.receiveShadow=true; g.add(robeBody);
    addM(new THREE.CylinderGeometry(0.52,0.62,0.24,18),robe,0,0.12,0);
    addM(new THREE.TorusGeometry(0.40,0.05,10,20),robeTrim,0,1.95,0).rotation.x=Math.PI/2;  // chest cord
    // Sleeves
    [-0.42,0.42].forEach(sx=>{ const s=addM(new THREE.CylinderGeometry(0.13,0.18,0.9,12),robe,sx,1.5,0.04); s.rotation.z=sx<0?0.18:-0.18; });
    // Neck + head, deep hood with dark interior
    addM(new THREE.CylinderGeometry(0.11,0.13,0.28,10),pale,0,2.24,0);
    addM(new THREE.SphereGeometry(0.27,18,14),pale,0,2.60,0);
    const hood=new THREE.Mesh(new THREE.ConeGeometry(0.39,0.70,14),robe); hood.position.set(0,2.80,-0.05); hood.rotation.x=0.18; hood.castShadow=true; g.add(hood);
    addM(new THREE.SphereGeometry(0.255,14,12),new THREE.MeshBasicMaterial({color:0x07070b}),0,2.60,0.02);
    // Eyes glowing in the hood shadow
    [-0.09,0.09].forEach(ex=>{ const e=new THREE.Mesh(new THREE.SphereGeometry(0.05,10,10),eyeM); e.position.set(ex,2.62,0.22); g.add(e); });
    // Staff with a blazing magic orb (the showpiece magic effect)
    const staff=new THREE.Group(); staff.position.set(-0.46,1.40,0.06); g.add(staff);
    addM(new THREE.CylinderGeometry(0.04,0.045,2.05,10),wood,0,0,0,staff);
    addM(new THREE.TorusGeometry(0.10,0.025,8,16),lanternM,0,0.92,0,staff);   // orb claw
    const orb=new THREE.Mesh(new THREE.SphereGeometry(0.12,18,16),
      new THREE.MeshStandardMaterial({color:0x6a78ff,emissive:0x4048ff,emissiveIntensity:1.6,roughness:0.25,metalness:0.2}));
    orb.position.set(0,1.05,0); staff.add(orb);
    const orbLight=new THREE.PointLight(0x5566ff,0.9,5,2); orbLight.position.set(-0.46,2.45,0.06); g.add(orbLight);
    castOrb = orb; isCaster = true;   // the Ashen Acolyte hurls magic bolts
    // Lantern (right hand) — emissive core (no extra light to stay in budget)
    const lanGrp=new THREE.Group(); lanGrp.position.set(0.46,1.10,0.16); g.add(lanGrp);
    addM(new THREE.CylinderGeometry(0.10,0.11,0.26,8),lanternM,0,0,0,lanGrp);
    addM(new THREE.SphereGeometry(0.09,12,10),glowM,0,0,0,lanGrp);
  }

  g.position.set(cx*CELL, 0, cz*CELL);
  scene.add(g);
  return { mesh:g, type, hp:t.hp, maxHp:t.hp, sp:t.sp, dmg:t.dmg, sz:t.sz, name:t.name, hitT:0, x:cx*CELL, z:cz*CELL,
           cast:isCaster, castOrb:castOrb, castT:1.5+Math.random()*2.5 };
}

function makeBoss(cx, cz) {
  const g = new THREE.Group();
  const ENV = cubeRT ? cubeRT.texture : null;
  // Materials — dark amethyst plate (reflective), shadow-cloth, glowing crystal.
  const plate = new THREE.MeshStandardMaterial({ color:0x4a2068, roughness:0.34, metalness:0.95,
    emissive:0x1c0830, emissiveIntensity:0.5, normalMap:fxNormal('metal'), normalScale:new THREE.Vector2(0.7,0.7),
    envMap:ENV, envMapIntensity:0.9 });
  const cloth = new THREE.MeshStandardMaterial({ color:0x190826, roughness:0.97, side:THREE.DoubleSide,
    normalMap:fxNormal('cloth'), normalScale:new THREE.Vector2(1.0,1.0) });
  const crystalMat = new THREE.MeshStandardMaterial({ color:0x55ccff, emissive:0x1f8fd6, emissiveIntensity:1.4,
    roughness:0.05, metalness:0.9, normalMap:fxNormal('crystal'), normalScale:new THREE.Vector2(0.6,0.6),
    envMap:ENV, envMapIntensity:1.3 });
  const goldMat = new THREE.MeshStandardMaterial({ color:0x8a6f24, roughness:0.35, metalness:1.0, envMap:ENV, envMapIntensity:1.0 });
  if (ENV) reflectMats.push(plate, crystalMat, goldMat);
  const addM = (geo,mat,x,y,z)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; g.add(m); return m; };

  // Robe skirt — heavy flared base
  addM(new THREE.CylinderGeometry(0.7,1.5,2.0,18),cloth,0,1.0,0);
  addM(new THREE.CylinderGeometry(1.5,1.65,0.3,18),cloth,0,0.15,0);
  // Cuirass — tapered amethyst plate with a sternum ridge
  addM(new THREE.CylinderGeometry(0.7,0.95,1.5,16),plate,0,2.55,0);
  addM(new THREE.BoxGeometry(0.16,1.3,0.10),crystalMat,0,2.55,0.62);       // glowing chest seam
  // Heart-gem — big emissive core
  const heart=addM(new THREE.OctahedronGeometry(0.34),crystalMat,0,2.7,0.66);
  // Massive spiked pauldrons
  [-1.0,1.0].forEach(sx=>{
    addM(new THREE.SphereGeometry(0.5,18,14),plate,sx,3.25,0);
    for(let k=0;k<3;k++){ const c=addM(new THREE.ConeGeometry(0.12,0.5,6),plate,sx,3.55+k*0.04,-0.2+k*0.2); c.rotation.x=-0.5; }
  });
  // Neck + horned helm
  addM(new THREE.CylinderGeometry(0.32,0.4,0.4,12),plate,0,3.7,0);
  addM(new THREE.SphereGeometry(0.55,20,16),plate,0,4.25,0).scale.set(1,1.1,1.05);
  addM(new THREE.BoxGeometry(0.7,0.10,0.5),new THREE.MeshBasicMaterial({color:0x0a0008}),0,4.2,0.30); // visor void
  // Twin horns
  [-0.42,0.42].forEach(sx=>{ const h=addM(new THREE.ConeGeometry(0.12,0.9,8),goldMat,sx,4.7,-0.05); h.rotation.z=sx<0?0.5:-0.5; h.rotation.x=-0.3; });
  // Burning eyes
  const eyeMat = new THREE.MeshBasicMaterial({ color:0xff3a20 });
  [-0.2,0.2].forEach(ex=>{ const e=new THREE.Mesh(new THREE.SphereGeometry(0.1,12,10),eyeMat); e.position.set(ex,4.24,0.45); g.add(e); });
  // Floating crown of faceted crystals
  for (let i=0;i<7;i++){ const a=i/7*Math.PI*2; const cr=addM(new THREE.OctahedronGeometry(0.24),crystalMat,Math.cos(a)*0.85,5.05+Math.sin(a*2)*0.08,Math.sin(a)*0.85); cr.rotation.y=a; }
  // Arms — raised, clawed
  [-1.0,1.0].forEach(sx=>{
    const arm=addM(new THREE.CylinderGeometry(0.16,0.13,1.3,12),plate,sx*1.05,2.8,0.1); arm.rotation.z=sx<0?0.55:-0.55;
    const hand=new THREE.Group(); hand.position.set(sx*1.7,2.2,0.3); g.add(hand);
    for(let f=0;f<3;f++){ const cl=new THREE.Mesh(new THREE.ConeGeometry(0.05,0.34,6),goldMat); cl.position.set((f-1)*0.12,-0.18,0); cl.rotation.x=Math.PI; cl.castShadow=true; hand.add(cl); }
  });
  // Cloak behind
  addM(new THREE.PlaneGeometry(2.2,3.2,1,1),cloth,0,2.6,-0.55).rotation.x=0.08;

  // Aura light (kept) — the heavy magic now comes from the spells it hurls.
  const aura = new THREE.PointLight(0xb030ff, 1.8, 18, 2); aura.position.y = 3.2; g.add(aura);

  g.position.set(cx*CELL, 0, cz*CELL); scene.add(g);
  return { mesh:g, type:'boss', hp:24, maxHp:24, sp:1.5, dmg:2, sz:1.6, name:'Shadow Lord', hitT:0, x:cx*CELL, z:cz*CELL, atkT:0,
           cast:true, castOrb:heart, castT:2.5 };
}

// ── Setup / reset ────────────────────────────────────────────────────────────
// ── The Wayfarer — player knight model, shield & sword ──────────────────────
// White tree-of-life emblem on battered dark metal (the Wayfarer's heraldry).
function treeShieldTex(){
  const c=document.createElement('canvas');c.width=256;c.height=320;const x=c.getContext('2d');
  const g=x.createLinearGradient(0,0,0,320); g.addColorStop(0,'#3a3a40'); g.addColorStop(0.5,'#2c2c31'); g.addColorStop(1,'#202024');
  x.fillStyle=g; x.fillRect(0,0,256,320);
  for(let i=0;i<600;i++){const v=18+Math.random()*70;x.fillStyle='rgba('+v+','+v+','+(v+6)+','+(0.18+Math.random()*0.3)+')';x.fillRect(Math.random()*256,Math.random()*320,2,2);}
  // rust streaks
  for(let i=0;i<30;i++){x.fillStyle='rgba('+(70+Math.random()*40)+','+(45+Math.random()*25)+',20,0.18)';x.fillRect(Math.random()*256,Math.random()*320,3,20+Math.random()*40);}
  x.strokeStyle='#141418'; x.lineWidth=12; x.strokeRect(8,8,240,304);
  // white tree of life
  x.strokeStyle='#e9e7db'; x.lineCap='round';
  const baseX=128, baseY=276;
  x.lineWidth=11; x.beginPath(); x.moveTo(baseX,baseY); x.lineTo(baseX,176); x.stroke();
  function branch(x0,y0,ang,len,w,d){
    if(len<9||d>5)return;
    const x1=x0+Math.cos(ang)*len, y1=y0-Math.sin(ang)*len;
    x.lineWidth=w; x.beginPath(); x.moveTo(x0,y0); x.lineTo(x1,y1); x.stroke();
    branch(x1,y1,ang+0.42,len*0.74,w*0.7,d+1);
    branch(x1,y1,ang-0.42,len*0.74,w*0.7,d+1);
    if(Math.random()<0.4) branch(x1,y1,ang+(Math.random()-0.5)*0.4,len*0.6,w*0.6,d+1);
  }
  branch(baseX,176,Math.PI/2,58,9,0);
  branch(baseX,210,Math.PI/2+0.55,40,7,1);
  branch(baseX,210,Math.PI/2-0.55,40,7,1);
  // roots
  branch(baseX,baseY,-Math.PI/2+0.5,28,7,2);
  branch(baseX,baseY,-Math.PI/2-0.5,28,7,2);
  branch(baseX,baseY,-Math.PI/2,22,7,3);
  return new THREE.CanvasTexture(c);
}

// Kite / heater shield: tree-emblem FRONT face + a bare battered-metal BACK with
// arm straps, so from behind it reads as the inside of a shield being *held*
// (not an emblem stuck to the back). Returns a Group.
function makeKiteShield(s){
  s=s||1;
  const shp=new THREE.Shape();
  const w=0.55*s, top=0.7*s, bot=-0.72*s;
  shp.moveTo(-w, top);
  shp.quadraticCurveTo(-w*1.04, top*0.45, -w*0.9, 0);
  shp.quadraticCurveTo(-w*0.78, bot*0.55, 0, bot);
  shp.quadraticCurveTo(w*0.78, bot*0.55, w*0.9, 0);
  shp.quadraticCurveTo(w*1.04, top*0.45, w, top);
  shp.quadraticCurveTo(0, top*1.14, -w, top);
  const geo=new THREE.ShapeGeometry(shp);
  geo.computeBoundingBox(); const bb=geo.boundingBox; const sz=new THREE.Vector3(); bb.getSize(sz);
  const uv=geo.attributes.uv, pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++){ uv.setXY(i,(pos.getX(i)-bb.min.x)/sz.x,(pos.getY(i)-bb.min.y)/sz.y); }
  uv.needsUpdate=true;
  const ENV=cubeRT?cubeRT.texture:null;
  const grp=new THREE.Group();
  // FRONT — emblem, faces +Z (single-sided so the back shows metal instead)
  const faceMat=new THREE.MeshStandardMaterial({map:treeShieldTex(),roughness:0.5,metalness:0.6,side:THREE.FrontSide,envMap:ENV,envMapIntensity:0.5});
  const front=new THREE.Mesh(geo,faceMat); front.position.z=0.02; front.castShadow=true; front.receiveShadow=true; grp.add(front);
  // BACK — battered metal, rotated 180° so its face points -Z
  const backMat=new THREE.MeshStandardMaterial({color:0x4c4c54,roughness:0.5,metalness:0.9,normalMap:fxNormal('metal'),normalScale:new THREE.Vector2(0.6,0.6),envMap:ENV,envMapIntensity:0.7});
  const back=new THREE.Mesh(geo,backMat); back.rotation.y=Math.PI; back.position.z=-0.02; back.castShadow=true; back.receiveShadow=true; grp.add(back);
  if (ENV) reflectMats.push(backMat);
  // ARM STRAPS + central grip-boss on the back
  const leather=new THREE.MeshStandardMaterial({color:0x2a1c10,roughness:0.95});
  [0.24*s,-0.10*s].forEach(yy=>{ const st=new THREE.Mesh(new THREE.BoxGeometry(w*0.95,0.10*s,0.05),leather); st.position.set(0,yy,-0.055); grp.add(st); });
  const boss=new THREE.Mesh(new THREE.SphereGeometry(0.08*s,10,8),backMat); boss.position.set(0,0.06*s,-0.07); grp.add(boss);
  return grp;
}

// The Wayfarer's longsword (blade along +Y).
function makeWayfarerSword(len){
  len=len||1.9;
  const g=new THREE.Group();
  const steel=new THREE.MeshStandardMaterial({color:0xc6cad1,roughness:0.34,metalness:1.0,envMap:cubeRT?cubeRT.texture:null,envMapIntensity:1.1});
  const gold=new THREE.MeshStandardMaterial({color:0x8a7320,roughness:0.5,metalness:1.0,envMap:cubeRT?cubeRT.texture:null,envMapIntensity:0.9});
  const blade=new THREE.Mesh(new THREE.BoxGeometry(0.10,len,0.03),steel); blade.position.y=len/2+0.18; blade.castShadow=true; g.add(blade);
  const tip=new THREE.Mesh(new THREE.ConeGeometry(0.06,0.3,4),steel); tip.position.y=len+0.18; g.add(tip);
  const guard=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.08,0.10),gold); guard.position.y=0.18; g.add(guard);
  const grip=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,0.34,8),new THREE.MeshStandardMaterial({color:0x3a2410,roughness:0.9})); g.add(grip);
  const pommel=new THREE.Mesh(new THREE.SphereGeometry(0.07,8,6),gold); pommel.position.y=-0.18; g.add(pommel);
  return g;
}

/* ============================================================================
 * the_wayfarer  —  SK3D format bridge        (Chunk 1 deliverable)
 * ----------------------------------------------------------------------------
 * Two functions. Paste BOTH into the SK3D module in Chunk 2 (just above
 * makeKnight, ~line 27151). They reference `THREE`, which is already in scope
 * inside the SK3D module, exactly as it is in the standalone harness.
 *
 *   makeModelFromSpec(THREE, spec)  ->  THREE.Group
 *       Turns an "sk3d-model" JSON parts array into a renderable group.
 *       The geometry generators below are matched 1:1 to the SK3D
 *       "ready-to-run engine code" so the output looks identical to it.
 *
 *   normalizeToFeet(group, targetHeight = 2.9)  ->  the same group
 *       Scales the group to a target height, then drops it so its lowest
 *       point rests on y = 0 (origin-at-feet). Uses a Box3 measurement —
 *       no hardcoded magic numbers. Apply it to a freshly built group
 *       (it multiplies scale / shifts position, so don't call it twice on
 *       the same group without resetting transforms first).
 *
 * THE ONE GOTCHA -------------------------------------------------------------
 * Every part in the_wayfarer JSON carries "scale": 0. The reference engine's
 * add() helper does mesh.scale.setScalar(sc) with sc = 0 — read literally that
 * scales every mesh to ZERO and the whole model is invisible. This loader
 * treats a scale of 0 (or missing) as 1. `opacity` is a separate field and is
 * NOT remapped: opacity 0 is honored as a deliberately invisible part (the
 * model uses one as a hidden blade-core placeholder).
 * ==========================================================================*/

function makeModelFromSpec(THREE, spec) {
  // --- geometry builders, matched to the SK3D reference engine ---------------

  // capsule: a lathe-swept profile. dims = [radius, totalHeight]
  function capsuleGeo(r, H) {
    r = Math.max(0.001, r);
    H = Math.max(2 * r, H);
    const c = (H - 2 * r) / 2, pts = [];
    for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (Math.PI / 2) * (i / 8); pts.push(new THREE.Vector2(Math.cos(a) * r, -c + Math.sin(a) * r)); }
    for (let i = 0; i <= 8; i++) { const a = (Math.PI / 2) * (i / 8);              pts.push(new THREE.Vector2(Math.cos(a) * r,  c + Math.sin(a) * r)); }
    return new THREE.LatheGeometry(pts, 18);
  }

  // rbox: a rounded box, made by inflating a subdivided icosahedron.
  // dims = [width, height, depth, cornerRadius]
  function rboxGeo(w, h, d, r) {
    w = w || 0.8; h = h || 0.8; d = d || 0.8;
    r = (r != null ? r : Math.min(w, h, d) * 0.18);
    r = Math.max(0.01, Math.min(r, Math.min(w, h, d) / 2 - 0.001));
    const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      p.setXYZ(i,
        v.x * r + Math.sign(v.x) * Math.max(0, w / 2 - r),
        v.y * r + Math.sign(v.y) * Math.max(0, h / 2 - r),
        v.z * r + Math.sign(v.z) * Math.max(0, d / 2 - r));
    }
    g.computeVertexNormals();
    return g;
  }

  function geometryFor(shape, dims) {
    dims = dims || [];
    switch (shape) {
      case 'capsule': return capsuleGeo(dims[0], dims[1]);
      case 'rbox':    return rboxGeo(dims[0], dims[1], dims[2], dims[3]);
      case 'dome':    return new THREE.SphereGeometry(dims[0], 18, 12, 0, Math.PI * 2, 0, Math.PI / 2); // upper half-sphere
      case 'box':     return new THREE.BoxGeometry(dims[0], dims[1], dims[2]);
      case 'sphere':  return new THREE.SphereGeometry(dims[0], 20, 14);
      case 'torus':   return new THREE.TorusGeometry(dims[0], dims[1], 16, 30);
      case 'cone':    return new THREE.ConeGeometry(dims[0], dims[1], 22);
      case 'octa':    return new THREE.OctahedronGeometry(dims[0]);
      default:
        console.warn('makeModelFromSpec: unknown shape "' + shape + '" — using a placeholder box.');
        return new THREE.BoxGeometry(0.1, 0.1, 0.1);
    }
  }

  const DEG = Math.PI / 180;
  const group = new THREE.Group();
  const parts = (spec && spec.parts) || [];

  for (let n = 0; n < parts.length; n++) {
    const part = parts[n];
    const opacity = (part.opacity == null) ? 1 : part.opacity;

    const mat = new THREE.MeshStandardMaterial({
      color:             new THREE.Color(part.color    != null ? part.color    : 0xffffff),
      roughness:         (part.roughness != null) ? part.roughness : 1,
      metalness:         (part.metalness != null) ? part.metalness : 0,
      emissive:          new THREE.Color(part.emissive != null ? part.emissive : 0x000000),
      emissiveIntensity: (part.emissiveIntensity != null) ? part.emissiveIntensity : 0,
      transparent:       opacity < 1,
      opacity:           opacity
    });

    const mesh = new THREE.Mesh(geometryFor(part.shape, part.dims), mat);

    const pos = part.pos || [0, 0, 0];
    const rot = part.rot || [0, 0, 0];            // degrees in the JSON
    mesh.position.set(pos[0] || 0, pos[1] || 0, pos[2] || 0);
    mesh.rotation.set((rot[0] || 0) * DEG, (rot[1] || 0) * DEG, (rot[2] || 0) * DEG);

    // *** the scale:0 fix — 0 or missing means 1, never 0 ***
    const s = part.scale;
    mesh.scale.setScalar((s && s > 0) ? s : 1);

    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Top-level model scale, guarded the same way so a stray 0 can't blank it.
  const gs = (spec && spec.scale && spec.scale > 0) ? spec.scale : 1;
  group.scale.setScalar(gs);
  return group;
}

function normalizeToFeet(group, targetHeight) {
  if (targetHeight == null) targetHeight = 2.9;

  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (!isFinite(box.min.y) || !isFinite(box.max.y)) return group;   // empty / unmeasurable

  const size = new THREE.Vector3(); box.getSize(size);
  if (size.y > 1e-6) group.scale.multiplyScalar(targetHeight / size.y);

  group.updateMatrixWorld(true);
  const after = new THREE.Box3().setFromObject(group);
  group.position.y -= after.min.y;                 // drop so the lowest point sits at y = 0

  group.updateMatrixWorld(true);
  return group;
}

// ===== the_wayfarer model spec (inlined for the static swap) =====
const THE_WAYFARER_SPEC = {"kind":"sk3d-model","name":"the_wayfarer","scale":1,"parts":[{"shape":"capsule","dims":[0.13,0.38],"pos":[0,1.04,0],"rot":[0,0,0],"scale":0,"color":"#2e2c2a","roughness":0.82,"metalness":0.05,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"dome","dims":[0.19],"pos":[0,1.38,0],"rot":[0,0,0],"scale":0,"color":"#3a3836","roughness":0.55,"metalness":0.82,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.32,0.22,0.28,0.06],"pos":[0,1.26,0.03],"rot":[-6,0,0],"scale":0,"color":"#3d3b39","roughness":0.52,"metalness":0.85,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.3,0.07,0.26,0.04],"pos":[0,1.16,0.07],"rot":[-10,0,0],"scale":0,"color":"#3a3836","roughness":0.56,"metalness":0.83,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"box","dims":[0.22,0.03,0.02],"pos":[0,1.26,0.19],"rot":[0,0,0],"scale":0,"color":"#252322","roughness":0.62,"metalness":0.75,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.28,0.06,0.24,0.03],"pos":[0,1.37,0],"rot":[0,0,0],"scale":0,"color":"#333130","roughness":0.58,"metalness":0.8,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"sphere","dims":[0.022],"pos":[-0.08,1.42,0.08],"rot":[0,0,0],"scale":0,"color":"#252322","roughness":0.5,"metalness":0.88,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"sphere","dims":[0.022],"pos":[0.08,1.42,0.08],"rot":[0,0,0],"scale":0,"color":"#252322","roughness":0.5,"metalness":0.88,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"sphere","dims":[0.022],"pos":[0,1.44,0.06],"rot":[0,0,0],"scale":0,"color":"#252322","roughness":0.5,"metalness":0.88,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.38,0.48,0.22,0.07],"pos":[0,0.82,0],"rot":[0,0,0],"scale":0,"color":"#3d3b39","roughness":0.54,"metalness":0.86,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.42,0.1,0.24,0.05],"pos":[0,1.02,0.01],"rot":[0,0,0],"scale":0,"color":"#353331","roughness":0.57,"metalness":0.84,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.36,0.08,0.22,0.04],"pos":[0,0.65,0.01],"rot":[0,0,0],"scale":0,"color":"#353331","roughness":0.59,"metalness":0.82,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"box","dims":[0.04,0.58,0.03],"pos":[-0.12,0.82,0.12],"rot":[0,0,5],"scale":0,"color":"#4e3c2f","roughness":0.88,"metalness":0.04,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"box","dims":[0.04,0.58,0.03],"pos":[0.12,0.82,0.12],"rot":[0,0,-5],"scale":0,"color":"#4e3c2f","roughness":0.88,"metalness":0.04,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"torus","dims":[0.06,0.012],"pos":[-0.12,0.9,0.13],"rot":[90,0,0],"scale":0,"color":"#3a3836","roughness":0.44,"metalness":0.88,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"torus","dims":[0.06,0.012],"pos":[0.12,0.9,0.13],"rot":[90,0,0],"scale":0,"color":"#3a3836","roughness":0.44,"metalness":0.88,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.44,0.04,0.26,0.03],"pos":[0,0.58,0],"rot":[0,0,0],"scale":0,"color":"#4e3c2f","roughness":0.86,"metalness":0.05,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"torus","dims":[0.07,0.013],"pos":[0.16,0.58,0.06],"rot":[90,0,0],"scale":0,"color":"#3a3836","roughness":0.45,"metalness":0.87,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.2,0.07,0.06,0.02],"pos":[-0.54,0.98,0],"rot":[0,0,-18],"scale":0,"color":"#3d3b39","roughness":0.52,"metalness":0.86,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.22,0.06,0.07,0.02],"pos":[-0.54,1.04,0],"rot":[0,0,-12],"scale":0,"color":"#353331","roughness":0.55,"metalness":0.84,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.18,0.05,0.06,0.02],"pos":[-0.54,1.09,0],"rot":[0,0,-6],"scale":0,"color":"#3a3836","roughness":0.58,"metalness":0.82,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"dome","dims":[0.1],"pos":[-0.58,1.1,0],"rot":[0,0,-90],"scale":0,"color":"#2e2c2a","roughness":0.6,"metalness":0.8,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"sphere","dims":[0.018],"pos":[-0.48,1.06,0.04],"rot":[0,0,0],"scale":0,"color":"#252322","roughness":0.48,"metalness":0.9,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"sphere","dims":[0.018],"pos":[-0.6,1,0.04],"rot":[0,0,0],"scale":0,"color":"#252322","roughness":0.48,"metalness":0.9,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.2,0.07,0.06,0.02],"pos":[0.54,0.98,0],"rot":[0,0,18],"scale":0,"color":"#3d3b39","roughness":0.52,"metalness":0.86,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.22,0.06,0.07,0.02],"pos":[0.54,1.04,0],"rot":[0,0,12],"scale":0,"color":"#353331","roughness":0.55,"metalness":0.84,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.18,0.05,0.06,0.02],"pos":[0.54,1.09,0],"rot":[0,0,6],"scale":0,"color":"#3a3836","roughness":0.58,"metalness":0.82,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"dome","dims":[0.1],"pos":[0.58,1.1,0],"rot":[0,0,90],"scale":0,"color":"#2e2c2a","roughness":0.6,"metalness":0.8,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"sphere","dims":[0.018],"pos":[0.48,1.06,0.04],"rot":[0,0,0],"scale":0,"color":"#252322","roughness":0.48,"metalness":0.9,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"sphere","dims":[0.018],"pos":[0.6,1,0.04],"rot":[0,0,0],"scale":0,"color":"#252322","roughness":0.48,"metalness":0.9,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"sphere","dims":[0.034],"pos":[-0.14,1.18,0.01],"rot":[0,0,0],"scale":0,"color":"#5d5448","roughness":0.96,"metalness":0,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"sphere","dims":[0.034],"pos":[-0.07,1.2,0.04],"rot":[0,0,0],"scale":0,"color":"#5d5448","roughness":0.95,"metalness":0,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"sphere","dims":[0.034],"pos":[0,1.21,0.05],"rot":[0,0,0],"scale":0,"color":"#5a5145","roughness":0.96,"metalness":0,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"sphere","dims":[0.034],"pos":[0.07,1.2,0.04],"rot":[0,0,0],"scale":0,"color":"#5d5448","roughness":0.95,"metalness":0,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"sphere","dims":[0.034],"pos":[0.14,1.18,0.01],"rot":[0,0,0],"scale":0,"color":"#5d5448","roughness":0.96,"metalness":0,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"sphere","dims":[0.028],"pos":[-0.2,1.15,-0.02],"rot":[0,0,0],"scale":0,"color":"#524c42","roughness":0.96,"metalness":0,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"sphere","dims":[0.028],"pos":[0.2,1.15,-0.02],"rot":[0,0,0],"scale":0,"color":"#524c42","roughness":0.96,"metalness":0,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"capsule","dims":[0.09,0.32],"pos":[-0.54,0.82,0],"rot":[0,0,8],"scale":0,"color":"#2e2c2a","roughness":0.78,"metalness":0.08,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"capsule","dims":[0.085,0.3],"pos":[-0.56,0.52,0],"rot":[0,0,5],"scale":0,"color":"#2e2c2a","roughness":0.78,"metalness":0.08,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.14,0.06,0.12,0.04],"pos":[-0.56,0.67,0],"rot":[0,0,5],"scale":0,"color":"#3d3b39","roughness":0.54,"metalness":0.84,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.17,0.14,0.1,0.04],"pos":[-0.57,0.33,0],"rot":[0,0,4],"scale":0,"color":"#3d3b39","roughness":0.56,"metalness":0.83,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"capsule","dims":[0.09,0.32],"pos":[0.54,0.82,0],"rot":[0,0,-8],"scale":0,"color":"#2e2c2a","roughness":0.78,"metalness":0.08,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"capsule","dims":[0.085,0.3],"pos":[0.56,0.52,0],"rot":[0,0,-5],"scale":0,"color":"#2e2c2a","roughness":0.78,"metalness":0.08,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.14,0.06,0.12,0.04],"pos":[0.56,0.67,0],"rot":[0,0,-5],"scale":0,"color":"#3d3b39","roughness":0.54,"metalness":0.84,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.17,0.14,0.1,0.04],"pos":[0.57,0.33,0],"rot":[0,0,-4],"scale":0,"color":"#3d3b39","roughness":0.56,"metalness":0.83,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"capsule","dims":[0.12,0.38],"pos":[-0.16,0.32,0],"rot":[0,0,3],"scale":0,"color":"#2a2825","roughness":0.8,"metalness":0.07,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"capsule","dims":[0.11,0.36],"pos":[-0.15,0,0],"rot":[0,0,2],"scale":0,"color":"#2a2825","roughness":0.8,"metalness":0.07,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.18,0.08,0.14,0.05],"pos":[-0.15,0.16,0.01],"rot":[0,0,2],"scale":0,"color":"#3d3b39","roughness":0.53,"metalness":0.85,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.2,0.24,0.13,0.05],"pos":[-0.15,-0.08,0.02],"rot":[0,0,1],"scale":0,"color":"#3a3836","roughness":0.56,"metalness":0.83,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.22,0.06,0.16,0.03],"pos":[-0.15,-0.19,0.02],"rot":[0,0,1],"scale":0,"color":"#252322","roughness":0.6,"metalness":0.8,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"capsule","dims":[0.12,0.38],"pos":[0.16,0.32,0],"rot":[0,0,-3],"scale":0,"color":"#2a2825","roughness":0.8,"metalness":0.07,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"capsule","dims":[0.11,0.36],"pos":[0.15,0,0],"rot":[0,0,-2],"scale":0,"color":"#2a2825","roughness":0.8,"metalness":0.07,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.18,0.08,0.14,0.05],"pos":[0.15,0.16,0.01],"rot":[0,0,-2],"scale":0,"color":"#3d3b39","roughness":0.53,"metalness":0.85,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.2,0.24,0.13,0.05],"pos":[0.15,-0.08,0.02],"rot":[0,0,-1],"scale":0,"color":"#3a3836","roughness":0.56,"metalness":0.83,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.22,0.06,0.16,0.03],"pos":[0.15,-0.19,0.02],"rot":[0,0,-1],"scale":0,"color":"#252322","roughness":0.6,"metalness":0.8,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"box","dims":[0.08,0.08,0.24],"pos":[-0.15,-0.3,0],"rot":[0,0,0],"scale":0,"color":"#3a3836","roughness":0.55,"metalness":0.84,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"box","dims":[0.08,0.08,0.24],"pos":[0.15,-0.3,0],"rot":[0,0,0],"scale":0,"color":"#3a3836","roughness":0.55,"metalness":0.84,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"box","dims":[0.1,0.54,0.04],"pos":[-0.09,0.82,-0.12],"rot":[-8,8,0],"scale":0,"color":"#2a2523","roughness":0.92,"metalness":0,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"box","dims":[0.12,0.62,0.04],"pos":[0.02,0.78,-0.13],"rot":[-6,0,0],"scale":0,"color":"#2a2523","roughness":0.92,"metalness":0,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"box","dims":[0.1,0.48,0.04],"pos":[0.13,0.72,-0.12],"rot":[-10,-6,0],"scale":0,"color":"#252220","roughness":0.92,"metalness":0,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"box","dims":[0.08,0.38,0.04],"pos":[-0.2,0.68,-0.11],"rot":[-12,10,0],"scale":0,"color":"#252220","roughness":0.92,"metalness":0,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.08,0.62,0.04,0.02],"pos":[0,0.5,-0.01],"rot":[0,0,0],"scale":0,"color":"#4e3c2f","roughness":0.86,"metalness":0.05,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"box","dims":[0.46,0.03,0.03],"pos":[0,0.7,0],"rot":[0,0,0],"scale":0,"color":"#4e3c2f","roughness":0.86,"metalness":0.05,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"box","dims":[0.44,0.03,0.03],"pos":[0,0.5,0],"rot":[0,0,0],"scale":0,"color":"#4e3c2f","roughness":0.86,"metalness":0.05,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"box","dims":[0.03,1.14,0.02],"pos":[0.56,0.65,-0.08],"rot":[0,0,0],"scale":0,"color":"#3a3836","roughness":0.44,"metalness":0.88,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.14,0.05,0.09,0.02],"pos":[0.56,0.65,0],"rot":[0,0,0],"scale":0,"color":"#252322","roughness":0.48,"metalness":0.9,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.36,0.05,0.08,0.02],"pos":[0.56,0.65,-0.04],"rot":[90,0,0],"scale":0,"color":"#4e3c2f","roughness":0.85,"metalness":0.04,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"sphere","dims":[0.04],"pos":[0.56,0.65,-0.06],"rot":[0,0,0],"scale":0,"color":"#3d3b39","roughness":0.5,"metalness":0.86,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.11,1.22,0.06,0.02],"pos":[0.56,0.65,-0.06],"rot":[0,0,0],"scale":0,"color":"#3a3836","roughness":0.48,"metalness":0.88,"emissive":"#000000","emissiveIntensity":0,"opacity":0},{"shape":"box","dims":[0.06,1.2,0.025],"pos":[0.56,0.4,0],"rot":[0,8,0],"scale":0,"color":"#3d3b39","roughness":0.46,"metalness":0.88,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"box","dims":[0.36,0.06,0.02],"pos":[0.56,0.95,0.01],"rot":[0,8,0],"scale":0,"color":"#3a3836","roughness":0.5,"metalness":0.85,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"capsule","dims":[0.045,0.22],"pos":[0.56,0.74,0.02],"rot":[0,0,0],"scale":0,"color":"#4e3c2f","roughness":0.88,"metalness":0.04,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"octa","dims":[0.06],"pos":[0.56,0.62,0.02],"rot":[0,0,0],"scale":0,"color":"#3a3836","roughness":0.52,"metalness":0.86,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.38,0.58,0.07,0.04],"pos":[-0.72,0.82,0],"rot":[0,14,0],"scale":0,"color":"#3d3b39","roughness":0.55,"metalness":0.84,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"cone","dims":[0.06,0.14],"pos":[-0.72,0.54,0],"rot":[180,14,0],"scale":0,"color":"#3a3836","roughness":0.58,"metalness":0.82,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"dome","dims":[0.12],"pos":[-0.72,0.84,0],"rot":[0,14,0],"scale":0,"color":"#353331","roughness":0.6,"metalness":0.8,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.04,0.38,0.01,0.01],"pos":[-0.72,0.74,0.04],"rot":[0,14,0],"scale":0,"color":"#c8c4b8","roughness":0.7,"metalness":0.55,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.22,0.04,0.01,0.01],"pos":[-0.72,0.82,0.04],"rot":[0,14,0],"scale":0,"color":"#c8c4b8","roughness":0.7,"metalness":0.55,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"rbox","dims":[0.3,0.04,0.01,0.01],"pos":[-0.72,0.72,0.04],"rot":[0,14,0],"scale":0,"color":"#c8c4b8","roughness":0.7,"metalness":0.55,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"sphere","dims":[0.016],"pos":[-0.62,0.9,0.04],"rot":[0,0,0],"scale":0,"color":"#252322","roughness":0.46,"metalness":0.9,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"sphere","dims":[0.016],"pos":[-0.82,0.9,0.04],"rot":[0,0,0],"scale":0,"color":"#252322","roughness":0.46,"metalness":0.9,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"sphere","dims":[0.016],"pos":[-0.62,0.7,0.04],"rot":[0,0,0],"scale":0,"color":"#252322","roughness":0.46,"metalness":0.9,"emissive":"#000000","emissiveIntensity":0,"opacity":1},{"shape":"sphere","dims":[0.016],"pos":[-0.82,0.7,0.04],"rot":[0,0,0],"scale":0,"color":"#252322","roughness":0.46,"metalness":0.9,"emissive":"#000000","emissiveIntensity":0,"opacity":1}]};

// ── Player body: textured .glb via GLTFLoader, with the procedural Wayfarer as a safe fallback ──
// The model is fetched at runtime from MODEL_URL; both Draco geometry and WebP textures are handled.
// Until it loads — or if it can't be reached — the rig shows the procedural Wayfarer, so the game
// never breaks. GLTFLoader/DRACOLoader are imported from the SAME CDNs the engine already uses
// (EX_BASES), so they share this build's exact three r128 instance.
//
// NOTE: this .glb is a single static mesh (no skeleton), so the limbs don't articulate — parts.*
// stay stubs and the figure slides/turns as a rigid body. Rigging is a separate effort.
// Served over http the relative path works (same origin). For an artifact or any
// cross-origin host, set window.SK3D_MODEL_URL to a CORS-enabled absolute URL.
const MODEL_URL        = (typeof window !== 'undefined' && window.SK3D_MODEL_URL) || './assets/knight.glb';
const MODEL_TARGET_H   = 2.9;     // rendered height — matches the old rig
const MODEL_FACING_YAW = 0;       // radians; set to Math.PI if the loaded knight faces away from you
const DRACO_DECODER    = 'https://www.gstatic.com/draco/v1/decoders/';

let _gltfTools = null, _gltfToolsP = null, _glbTemplate = null, _glbWarned = false;

async function _loadGLTFTools(){
  if (_gltfTools) return _gltfTools;
  if (_gltfToolsP) return _gltfToolsP;
  _gltfToolsP = (async () => {
    let GLTFLoader = null, DRACOLoader = null, err = null;
    for (const base of EX_BASES){                       // same CDNs the engine already imports from
      try {
        GLTFLoader = (await import(/* @vite-ignore */ base + 'loaders/GLTFLoader.js')).GLTFLoader;
        try { DRACOLoader = (await import(/* @vite-ignore */ base + 'loaders/DRACOLoader.js')).DRACOLoader; } catch (_) {}
        break;
      } catch (e) { err = e; }
    }
    if (!GLTFLoader) throw err || new Error('GLTFLoader unavailable');
    _gltfTools = { GLTFLoader, DRACOLoader };
    return _gltfTools;
  })();
  return _gltfToolsP;
}

function _fitLoadedModel(root){
  // Scale to MODEL_TARGET_H, center on X/Z, drop feet to y=0, apply facing.
  root.rotation.y += MODEL_FACING_YAW;
  root.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3(); box.getSize(size);
  if (size.y > 1e-6) root.scale.multiplyScalar(MODEL_TARGET_H / size.y);
  root.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(root);
  const c = new THREE.Vector3(); box.getCenter(c);
  root.position.x -= c.x; root.position.z -= c.z; root.position.y -= box.min.y;
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    ms.forEach(m => { if (m && cubeRT && m.isMeshStandardMaterial){ m.envMap = cubeRT.texture; m.needsUpdate = true; } });
  });
  return root;
}

function makeKnight(){
  const rig = new THREE.Group();                      // origin at the feet; movement drives rig.position / rig.rotation.y

  // Placeholder body: the procedural Wayfarer, normalized exactly as before (shown until the .glb loads).
  const placeholder = makeModelFromSpec(THREE, THE_WAYFARER_SPEC);
  rig.add(placeholder);
  normalizeToFeet(placeholder, MODEL_TARGET_H);
  rig.scale.setScalar(1);

  // Joint stubs so the animation block can rotate parts.* without throwing.
  const stub = () => { const g = new THREE.Group(); rig.add(g); return g; };
  const parts = {
    shieldArm: stub(), swordArm: stub(),
    sword: new THREE.Group(), shield: new THREE.Group(),
    legL: stub(), legR: stub(), shinL: stub(), shinR: stub()
  };

  // Async: load the textured .glb and swap it in for the placeholder.
  if (MODEL_URL){
    const swapIn = (root) => { if (placeholder.parent === rig) rig.remove(placeholder); rig.add(root); };
    if (_glbTemplate){
      swapIn(_fitLoadedModel(_glbTemplate.clone(true)));
    } else {
      _loadGLTFTools().then(({ GLTFLoader, DRACOLoader }) => {
        const loader = new GLTFLoader();
        if (DRACOLoader){ const d = new DRACOLoader(); d.setDecoderPath(DRACO_DECODER); loader.setDRACOLoader(d); }
        return loader.loadAsync ? loader.loadAsync(MODEL_URL) : new Promise((res, rej) => loader.load(MODEL_URL, res, undefined, rej));
      }).then(gltf => {
        const root = gltf.scene || gltf.scenes[0];
        _glbTemplate = root;                            // cache the template; clone per rig (e.g. multiplayer)
        swapIn(_fitLoadedModel(root.clone(true)));
      }).catch(err => { if (!_glbWarned){ _glbWarned = true; console.warn('[SK3D] .glb not loaded, using procedural body:', (err && err.message) || err); } });
    }
  }

  return { rig, parts };
}


function buildScene() {
  scene = new THREE.Scene();
  // THE SUNDERED REALM: a grim, overcast dusk — pale ashen sky, heavy haze.
  scene.background = new THREE.Color(0x8a96a2);
  scene.fog = new THREE.FogExp2(0x9aa4ae, 0.010); // hazy distance — keep visible from spawn, far peaks faint

  camera = new THREE.PerspectiveCamera(72, canvas.clientWidth/canvas.clientHeight, 0.1, 320);

  // Cool, dim ambient — an age of shadow
  ambient = new THREE.AmbientLight(0xa8b0bc, 0.55); scene.add(ambient);
  // Hemisphere: cold pewter sky, dark mossy ground
  const hemi = new THREE.HemisphereLight(0x9aa6b4, 0x2e3a22, 0.55); scene.add(hemi);

  // ── SUN ──────────────────────────────────────────────────────────────────
  // A low, pale sun breaking weakly through the overcast, with a visible disc.
  const sunDir = new THREE.Vector3(26, 22, -30); // low, north-ish — long raking shadows
  sunLight = new THREE.DirectionalLight(0xf2e3c0, 1.25);
  sunLight.position.copy(sunDir); sunLight.castShadow = true;
  // ── high-quality soft shadows (ray-traced-style penumbra) ────────────────
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 0.5; sunLight.shadow.camera.far = 220;
  sunLight.shadow.camera.left = -80; sunLight.shadow.camera.right = 80;
  sunLight.shadow.camera.top = 80;  sunLight.shadow.camera.bottom = -80;
  sunLight.shadow.bias = -0.0004; sunLight.shadow.normalBias = 0.04;
  if ('radius' in sunLight.shadow) sunLight.shadow.radius = 4; // soft edge
  scene.add(sunLight);

  // Visible pale sun disc — placed far along the light direction
  const sunPos = sunDir.clone().normalize().multiplyScalar(220);
  sunMesh = new THREE.Mesh(
    new THREE.SphereGeometry(8, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xf6eccf, fog:false })
  );
  sunMesh.position.copy(sunPos); scene.add(sunMesh);
  // Hazy glow halo — diffuse, like sun through cloud
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const g = x.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'rgba(246,236,207,0.95)'); g.addColorStop(0.35,'rgba(220,210,180,0.45)');
    g.addColorStop(1,'rgba(190,185,165,0)');
    x.fillStyle=g; x.fillRect(0,0,128,128);
    return new THREE.CanvasTexture(c);
  })();
  sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map:glowTex, color:0xe8e0c8, transparent:true, blending:THREE.AdditiveBlending, depthWrite:false, fog:false }));
  sunGlow.scale.set(95,95,1); sunGlow.position.copy(sunPos); scene.add(sunGlow);

  // Soft cold fill from opposite side (skylight bounce)
  const skyFill = new THREE.DirectionalLight(0x9ab0c8, 0.30);
  skyFill.position.set(-16, 18, 14); scene.add(skyFill);

  // ── REAL-TIME REFLECTION PROBE (cube camera) ─────────────────────────────
  // Re-renders the surrounding scene into a cube map each frame. Reflective
  // materials (sword, gems, the wet-stone ground) sample this for live mirror
  // reflections that update as the world and the player move — the WebGL
  // real-time analogue of ray-traced reflections.
  cubeRT = new THREE.WebGLCubeRenderTarget(256, {
    format: THREE.RGBAFormat,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter
  });
  cubeCam = new THREE.CubeCamera(0.3, 200, cubeRT);
  cubeCam.position.set((MW*CELL)/2, 1.6, (MH*CELL)/2);
  scene.add(cubeCam);
  reflectMats = []; // collected reflective materials get .envMap assigned post-build
  _fxList = [];     // magic emitters are re-collected as creatures are rebuilt

  // Torch carried by the player — still useful in shaded tree gaps
  torch = new THREE.SpotLight(0xffdd80, 1.4, 16, Math.PI/3.2, 0.5, 1.6);
  torch.castShadow = false; // sun already casts shadows; skip second shadow map
  scene.add(torch);
  torchTarget = new THREE.Object3D(); scene.add(torchTarget); torch.target = torchTarget;
  const fill = new THREE.PointLight(0xffe890, 0.45, 5, 2); fill.name='__fill'; scene.add(fill);

  const sconces = buildLevel();
  window._gloamSconces = sconces;

  // The reflective water surface (the river) is created inside buildLevel and
  // assigned to `reflectGround`, so the cube-camera reflections land on the river.

  // First-person "sword" in view (simple beveled blade) parented to camera.
  swordMesh = new THREE.Group();
  const bladeMat = new THREE.MeshStandardMaterial({
    color:0xeef2f8, roughness:0.12, metalness:1.0,
    envMap: cubeRT ? cubeRT.texture : null, envMapIntensity: 1.4
  });
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.0), bladeMat);
  blade.position.set(0, 0, -0.5);
  const guardMat = new THREE.MeshStandardMaterial({
    color:0xc8a020, roughness:0.25, metalness:1.0,
    envMap: cubeRT ? cubeRT.texture : null, envMapIntensity: 1.1
  });
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.07), guardMat);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.04,0.26,8),
    new THREE.MeshStandardMaterial({ color:0x4a2810, roughness:0.9 }));
  grip.rotation.x = Math.PI/2; grip.position.z = 0.13;
  swordMesh.add(blade); swordMesh.add(guard); swordMesh.add(grip);
  // Rest pose: blade raised UP and cocked slightly to the right (ready stance).
  // The blade extends along local -Z; rotating ~+90° on X swings that axis to +Y
  // so the blade points upward instead of straight into the screen.
  swordMesh.position.set(0.42, -0.35, -0.72);
  swordMesh.rotation.set(1.20, 0.30, 0.35);
  camera.add(swordMesh); scene.add(camera);
  reflectMats.push(bladeMat, guardMat);

  // First-person shield in view (left hand). Smaller, tucked down at the lower
  // left at rest; on block it rises to a braced guard at the centre-left but
  // stays small & pushed forward so the player sees over the rim and to the right.
  fpShield = makeKiteShield(0.72);
  fpShield.position.set(-0.52, -0.52, -0.92);
  fpShield.rotation.set(0.14, 0.66, 0.06);
  camera.add(fpShield);

  // Third-person body: the Wayfarer knight (shown only in 3rd-person views).
  const _k = makeKnight();
  playerRig = _k.rig; knightParts = _k.parts;
  playerRig.position.set(P.x, 0, P.z);
  playerRig.visible = false;            // first-person by default
  scene.add(playerRig);

  // populate enemies on open cells, away from spawn
  enemies = [];
  const openCells = [];
  for (let z=1;z<MH-1;z++) for (let x=1;x<MW-1;x++) if (MAP[z][x]===0) openCells.push([x,z]);
  const spawnCell = [12, 22];
  const types = ['blighted_wretch','blighted_wretch','blighted_wretch','ashen_acolyte','ashen_acolyte','hollowed_sentry','blighted_wretch','ashen_acolyte','hollowed_sentry','blighted_wretch','ashen_acolyte','blighted_wretch'];
  let ti = 0;
  for (const [x,z] of openCells) {
    if (Math.hypot(x-spawnCell[0], z-spawnCell[1]) < 4) continue;
    if (Math.hypot(x-BOSS_CELL.x, z-BOSS_CELL.z) < 3) continue;
    if ((x*5 + z*11) % 9 !== 0) continue;
    if (ti >= types.length) break;
    enemies.push(makeEnemy(types[ti++], x, z));
  }
  boss = makeBoss(BOSS_CELL.x, BOSS_CELL.z);
  enemies.push(boss);

  // pickups: hearts + gems
  pickups = [];
  const pk = [['heart',12,21],['gem',12,18],['gem',12,15],['heart',12,12],['gem',12,9],['gem',8,3],['gem',16,3],['heart',12,6]];
  for (const [t,x,z] of pk) {
    if (MAP[z] && MAP[z][x]===0) pickups.push(makePickup(t, x, z));
  }
}

// Removing a light from the scene changes the live light count, which forces
// THREE.js to recompile EVERY material's shader program on the next frame — a
// multi-hundred-ms (sometimes multi-second) main-thread stall. That was the
// hitch when a pickup was collected (or a light-bearing enemy died). To "remove"
// a light without that cost we keep it in the scene and just zero its output, so
// the light count the renderer compiles against never changes.
function _douseLight(lt){ if (lt) { lt.intensity = 0; lt.visible = true; } }
function makePickup(type, cx, cz) {
  let mesh;
  if (type==='heart') {
    mesh = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10),
      new THREE.MeshStandardMaterial({ color:0xd03030, emissive:0x501010, emissiveIntensity:0.7, roughness:0.4 }));
  } else {
    const gemMat = new THREE.MeshStandardMaterial({
      color:0x30d0a0, emissive:0x0c5040, emissiveIntensity:0.7,
      roughness:0.04, metalness:1.0,
      envMap: cubeRT ? cubeRT.texture : null, envMapIntensity: 1.3
    });
    mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), gemMat);
    if (cubeRT) reflectMats.push(gemMat);
  }
  mesh.position.set(cx*CELL, 0.8, cz*CELL); mesh.castShadow = true; scene.add(mesh);
  const lt = new THREE.PointLight(type==='heart'?0xff5050:0x40ffc0, 0.5, 4, 2); lt.position.copy(mesh.position); scene.add(lt);
  return { mesh, lt, type, x:cx*CELL, z:cz*CELL, taken:false };
}

function setupPostFX() {
  if (!PP.EffectComposer) { composer = null; return; }
  composer = new PP.EffectComposer(renderer);
  composer.addPass(new PP.RenderPass(scene, camera));
  const size = new THREE.Vector2(canvas.clientWidth, canvas.clientHeight);
  bloomPass = new PP.UnrealBloomPass(size, 0.38, 0.65, 0.84); // daylight — subtle bloom on emissives only
  composer.addPass(bloomPass);
  gradePass = new PP.ShaderPass(GRADE);
  gradePass.renderToScreen = true;
  composer.addPass(gradePass);
}

// ── Player movement & collision ──────────────────────────────────────────────
const P = { x: 1*CELL, z: 1*CELL, r: 0.5, eye: 2.2, speed: 5.0, jumpY: 0, vy: 0, onGround: true };
// Jump tuning: V0²/(2·|G|) ≈ 1.3-unit hop height.
const JUMP_V0 = 7.6, JUMP_G = -22;
// World→cell mapping. Wall cube for cell c is centred at c*CELL spanning
// [c*CELL-CELL/2, c*CELL+CELL/2], so the cell containing world coord v is
// floor((v + CELL/2)/CELL). (Using round() here was the bug that pinned the
// player at spawn — round maps cell edges to the wrong neighbour.)
const w2c = v => Math.floor((v + CELL/2) / CELL);
function tryMove(nx, nz) {
  // slide along walls: resolve X and Z independently so we glide instead of stick
  if (!_blocked(nx, P.z)) P.x = nx;
  if (!_blocked(P.x, nz)) P.z = nz;
}
function _blocked(x, z) {
  const r = P.r;
  for (const [dx,dz] of [[r,r],[r,-r],[-r,r],[-r,-r]]) {
    if (isWall(w2c(x+dx), w2c(z+dz))) return true;
  }
  return false;
}

function showMsg(t, dur=2.2) { msg = t; msgT = dur; }

// ── Combat ───────────────────────────────────────────────────────────────────
function doAttack() {
  if (attackT > 0) return;
  attackT = 0.32;
  SK3D_SFX.swing();
  // Forward vector must match the movement convention: three.js forward is -Z,
  // so the camera looks toward (-sinYaw, -cosYaw) on the floor plane.
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    const dx = e.x - P.x, dz = e.z - P.z;
    const dist = Math.hypot(dx, dz);
    if (dist > (e.type==='boss'?3.4:2.4)) continue;
    const dot = (dx/dist)*fx + (dz/dist)*fz;
    if (dot < 0.4) continue;   // enemy must be roughly in front
    e.hp -= 1; e.hitT = 0.18;
    SK3D_SFX.hit();
    if (e.hp <= 0) {
      score += e.type==='boss' ? 500 : (e.type==='hollowed_sentry'?60:e.type==='ashen_acolyte'?40:25);
      if (e.type !== 'boss') {
        // Keep any child point-light (the Ashen Acolyte's orb) in the scene,
        // dimmed, so the renderer's light count stays constant and it doesn't
        // recompile every shader (the same stutter that hit on pickups). Only
        // the visible knight is removed.
        const _ls=[]; e.mesh.traverse(o=>{ if(o.isLight) _ls.push(o); });
        for (const o of _ls){ _douseLight(o); if (scene && scene.attach) scene.attach(o); }
        scene.remove(e.mesh);
      }
      else { _win(); }
    }
  }
}

// ── Jump ─────────────────────────────────────────────────────────────────────
function doJump() {
  if (!P.onGround) return;        // single jump — must be grounded
  P.vy = JUMP_V0;
  P.onGround = false;
  if (SK3D_SFX && SK3D_SFX.jump) SK3D_SFX.jump();
}

// ── Camera view cycling + shield-block controls (also wired to HUD buttons) ──
function cycleView() {
  camMode = (camMode + 1) % 3;
  const names = ['First person', 'Third person · near', 'Third person · far'];
  showMsg(names[camMode]);
  const btn = document.getElementById('sk3d-viewbtn');
  if (btn) btn.textContent = ['👁 View: 1st', '👁 View: 3rd·near', '👁 View: 3rd·far'][camMode];
  try { if (window.addActivity) addActivity('orange', 'Shadow Keep 3D — view: ' + names[camMode]); } catch(_){}
  return camMode;
}
window.sk3dCycleView = cycleView;
window.sk3dBlockDown = () => { uiBlockHeld = true; };
window.sk3dBlockUp   = () => { uiBlockHeld = false; };

function _win() { _finish(true); }
function _lose() { _finish(false); }
function _finish(win) {
  running = false;
  dragging = false;
  onEnd && onEnd(win, score);
}

// ── HUD plumbing (DOM overlay, updated each frame) ──────────────────────────
function pushHud() {
  onHud && onHud({ hearts, maxHearts, score, msg: msgT>0?msg:'' });
}

// ── Main loop ────────────────────────────────────────────────────────────────
function frame() {
  if (!running) return;
  raf = requestAnimationFrame(frame);
  // Freeze gameplay while the world map (M) or the pause menu is open — keep
  // rendering the scene underneath, but skip movement/physics/enemy updates.
  if (window.sk3dMapOpen || window._sk3dPaused) { if (composer) composer.render(); else renderer.render(scene, camera); return; }
  const dt = Math.min(0.05, clock.getDelta());
  const t = clock.elapsedTime;

  // ---- gamepad (Bluetooth/USB Xbox controller) — look + actions + move vec --
  const _pad = pollGamepad(dt);

  // ---- block state (held: right-mouse / F / Shift / on-screen button / pad) ----
  blocking = !window.sk3dMapOpen && (rmbDown || uiBlockHeld || !!keys['f'] || !!keys['shift'] || _padBlock);
  const _bt = blocking ? 1 : 0;
  blockAmt += (_bt - blockAmt) * Math.min(1, dt*12);
  fpShieldAmt = blockAmt;

  // ---- movement ----
  // forward vector in world space (three.js forward is -Z)
  const sinY = Math.sin(yaw), cosY = Math.cos(yaw);
  let mvX = 0, mvZ = 0;
  // Animate motes and pulse mushroom lights
  if (window._gloamSconces) {
    const gt = clock.elapsedTime;
    window._gloamSconces.forEach(s => {
      if (!s.userData || !s.userData.drift) return;
      const d = s.userData.drift;
      if (d.pulse) {
        // Mushroom PointLight pulse
        if (s.isLight) s.intensity = 0.55 + Math.sin(gt*1.8+d.t)*0.38;
        return;
      }
      // Floating mote drift
      s.position.x += d.vx + Math.sin(gt*0.35+d.t)*0.004;
      s.position.y += d.vy;
      s.position.z += d.vz + Math.cos(gt*0.28+d.t)*0.004;
      if (s.position.y > 6.5) { s.position.y = 0.15 + Math.random()*0.4; }
      if (s.material) s.material.opacity = 0.06 + Math.abs(Math.sin(gt*0.25+d.t))*0.18;
    });
  }
  if (keys['w']||keys['arrowup'])    { mvX -= sinY; mvZ -= cosY; }
  if (keys['s']||keys['arrowdown'])  { mvX += sinY; mvZ += cosY; }
  if (keys['a']||keys['arrowleft'])  { mvX -= cosY; mvZ += sinY; }
  if (keys['d']||keys['arrowright']) { mvX += cosY; mvZ -= sinY; }
  // gamepad left stick → camera-relative move (forward = -ly, strafe = lx)
  if (_pad && (_pad.mvx || _pad.mvz)) {
    const fwd = -_pad.mvz, str = _pad.mvx;
    mvX += fwd*(-sinY) + str*(cosY);
    mvZ += fwd*(-cosY) + str*(-sinY);
  }
  const len = Math.hypot(mvX, mvZ);
  if (len > 0) {
    mvX/=len; mvZ/=len; bob += dt*9;
    const spd = P.speed * (blocking ? 0.45 : 1);
    tryMove(P.x + mvX*spd*dt, P.z + mvZ*spd*dt);
  } else { bob += dt*2; }

  // ---- jump physics ----
  if (!P.onGround) {
    P.vy += JUMP_G * dt;
    P.jumpY += P.vy * dt;
    if (P.jumpY <= 0) { P.jumpY = 0; P.vy = 0; P.onGround = true; }
  }

  // ---- camera (V cycles: 0 first-person · 1 third close · 2 third far) ----
  const eyeY = P.eye + P.jumpY;
  // Walk-bob only on the ground; reduced while blocking; none mid-air.
  const bobY = Math.sin(bob)*0.045 * (len>0?1:0.2) * (P.onGround?1:0) * (blocking?0.4:1);

  // Place & orient the third-person body at the player's feet.
  if (playerRig) {
    playerRig.position.set(P.x, P.jumpY, P.z);
    playerRig.rotation.y = yaw;
    playerRig.visible = (camMode !== 0);
  }
  if (swordMesh) swordMesh.visible = (camMode === 0);
  if (fpShield)  fpShield.visible  = (camMode === 0);

  camera.rotation.order = 'YXZ';
  if (camMode === 0) {
    camera.position.set(P.x, eyeY + bobY, P.z);
    camera.rotation.set(pitch, yaw, 0);
  } else {
    // Orbit behind the player; raise/lower with pitch; pull in on collisions.
    const dist = TP_DIST[camMode], hgt = TP_HEIGHT[camMode];
    const cp = Math.cos(pitch);
    const fX = -Math.sin(yaw), fZ = -Math.cos(yaw);     // look direction (ground)
    const fcx = P.x, fcy = eyeY + 0.4, fcz = P.z;        // focus near the head
    let ox = -fX*dist*cp, oz = -fZ*dist*cp, oy = hgt + dist*Math.sin(pitch);
    const horiz = Math.hypot(ox, oz) || 1e-3;
    const dirx = ox/horiz, dirz = oz/horiz;
    let safe = horiz;
    for (let d=0.6; d<=horiz; d+=0.6) {
      if (isWall(w2c(fcx+dirx*d), w2c(fcz+dirz*d))) { safe = Math.max(1.2, d-0.7); break; }
    }
    const k = safe/horiz;
    camera.position.set(fcx + ox*k, fcy + oy*k, fcz + oz*k);
    camera.lookAt(fcx, fcy, fcz);
  }

  // ---- third-person body animation (sword swing + shield raise + walk) ----
  if (knightParts) {
    const sw = attackT > 0 ? Math.sin((1 - attackT/0.32)*Math.PI) : 0;
    const sa = knightParts.shieldArm;
    // Shield is held forward; on block it lifts up & angles across to guard,
    // staying in front of the body (kept off the head).
    sa.rotation.x = -0.15 - blockAmt*0.40;
    sa.rotation.z = 0.12 + blockAmt*0.04;
    sa.rotation.y = blockAmt*0.26;
    const swa = knightParts.swordArm;
    swa.rotation.x = -0.30 - sw*2.20 + Math.sin(bob*0.5)*0.04;  // overhead chop
    swa.rotation.z = -0.10 + sw*0.30;
    // ── Walking leg animation ──────────────────────────────────────────────
    // Only swing legs when grounded and moving; blend smoothly to idle.
    const isMoving = len > 0 && P.onGround;
    const walkAmt  = isMoving ? 1 : 0;
    // Leg swing: left/right alternate at double the bob rate for a natural stride
    if (knightParts.legL && knightParts.legR) {
      const legSwing = Math.sin(bob) * 0.52 * walkAmt * (blocking ? 0.35 : 1);
      knightParts.legL.rotation.x =  legSwing;
      knightParts.legR.rotation.x = -legSwing;
      // Knee-bend: the back leg bends its shin as the thigh swings forward
      if (knightParts.shinL && knightParts.shinR) {
        const kneeL = Math.max(0, -legSwing) * 0.55 * walkAmt;
        const kneeR = Math.max(0,  legSwing) * 0.55 * walkAmt;
        knightParts.shinL.rotation.x = kneeL;
        knightParts.shinR.rotation.x = kneeR;
      }
    }
  }

  // ---- torch follows view, with flicker ----
  const flick = 2.1 + Math.sin(t*22)*0.18 + (Math.random()-0.5)*0.25;
  torch.intensity = flick;
  torch.position.set(P.x, P.eye+0.1, P.z);
  torchTarget.position.set(P.x - sinY*4, P.eye - Math.sin(-pitch)*4 + 0.2, P.z - cosY*4);
  const fill = scene.getObjectByName('__fill'); if (fill) { fill.position.set(P.x, P.eye, P.z); fill.intensity = 0.6 + Math.sin(t*18)*0.08; }

  // ---- first-person sword swing + shield ----
  // Rest: blade raised and leaning to the RIGHT (windup side). Attack: a clean
  // diagonal cut sweeping down and across to the lower-LEFT, then recover.
  if (attackT > 0) attackT -= dt;
  const sp = attackT > 0 ? (1 - attackT/0.32) : 0;             // 0→1 progress
  const swing = attackT > 0 ? Math.pow(Math.sin(sp*Math.PI), 0.8) : 0; // crisp ease
  const ibX = Math.sin(bob)*0.016, ibY = Math.sin(bob*0.5)*0.012;
  const R0=[1.10,-0.30,-0.45], R1=[-0.30,0.55,0.10];          // rotation rest→peak
  const Q0=[0.34,-0.38,-0.72], Q1=[-0.16,-0.30,-0.55];        // position rest→peak
  swordMesh.rotation.set(
    R0[0]+(R1[0]-R0[0])*swing,
    R0[1]+(R1[1]-R0[1])*swing,
    R0[2]+(R1[2]-R0[2])*swing + ibX
  );
  swordMesh.position.set(
    Q0[0]+(Q1[0]-Q0[0])*swing,
    Q0[1]+(Q1[1]-Q0[1])*swing + ibY,
    Q0[2]+(Q1[2]-Q0[2])*swing
  );
  // First-person shield: rests tucked at lower-left; on block it rises and
  // angles across to the centre-left. It is pushed slightly FORWARD (further
  // from the eye, not toward it) as it rises, so it covers the left half while
  // leaving a clear sightline over the top rim and out to the right.
  if (fpShield) {
    const a = fpShieldAmt;
    fpShield.rotation.set(0.14 + 0.06*a, 0.66 - 0.42*a, 0.06 + 0.10*a);
    fpShield.position.set(-0.52 + 0.26*a, -0.52 + 0.42*a, -0.92 - 0.04*a);
  }

  // ---- pickups ----
  for (const p of pickups) {
    if (p.taken) continue;
    p.mesh.rotation.y += dt*2; p.mesh.position.y = 0.8 + Math.sin(t*3 + p.x)*0.12;
    if (Math.hypot(p.x-P.x, p.z-P.z) < 1.0) {
      p.taken = true; scene.remove(p.mesh); _douseLight(p.lt);
      if (p.type==='heart') { hearts = Math.min(maxHearts, hearts+1); SK3D_SFX.pickup(); showMsg('+1 Heart'); }
      else { score += 50; SK3D_SFX.gem(); showMsg('+50'); }
    }
  }

  // ---- enemies ----
  if (invuln > 0) invuln -= dt;
  if (hurtFlash > 0) hurtFlash -= dt*3;
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    if (e.hitT > 0) e.hitT -= dt;
    const dx = P.x - e.x, dz = P.z - e.z, dist = Math.hypot(dx, dz);
    // chase if within awareness
    const aware = e.type==='boss' ? 999 : 16;
    if (dist < aware && dist > 0.01) {
      // Acolytes are ranged casters — they hold their distance and back away
      // if you close in, lobbing bolts; everything else charges.
      let dir = 1;
      if (e.cast && e.type!=='boss') { if (dist < 6.5) dir = -0.8; else if (dist < 9) dir = 0; }
      if (dir !== 0) {
        const step = e.sp*dt*dir;
        const nx = e.x + (dx/dist)*step, nz = e.z + (dz/dist)*step;
        if (!isWall(w2c(nx), w2c(e.z))) e.x = nx;
        if (!isWall(w2c(e.x), w2c(nz))) e.z = nz;
        e.mesh.position.x = e.x; e.mesh.position.z = e.z;
      }
      e.mesh.rotation.y = Math.atan2(dx, dz);
    }
    // bob / float
    if (e.type==='specter') e.mesh.position.y = Math.sin(t*2 + e.x)*0.2 + 0.2;
    e.mesh.scale.setScalar(e.hitT>0 ? 1.15 : 1.0);
    // ---- spell-casting: Ashen Acolytes (and the Shadow Lord) hurl magic bolts
    if (e.cast) {
      e.castT -= dt;
      // let the orb's cast-flash settle back to its idle glow
      if (e.castOrb && e.castOrb.material && e.castOrb.material.emissiveIntensity > 1.6) {
        e.castOrb.material.emissiveIntensity = Math.max(1.6, e.castOrb.material.emissiveIntensity - dt*4);
      }
      const lo = e.type==='boss' ? 2.5 : 3.0, hi = e.type==='boss' ? 26 : 22;
      if (dist > lo && dist < hi && e.castT <= 0) {
        spawnSpell(e);
        if (SK3D_SFX.cast) SK3D_SFX.cast();
        e.castT = e.type==='boss' ? (2.0 + Math.random()*1.4) : (2.6 + Math.random()*2.2);
      }
    }
    // touch damage — a raised shield blocks attacks from the front
    const touchR = (e.type==='boss'?2.6:1.1) + P.r;
    if (dist < touchR && invuln <= 0) {
      let blocked = false;
      if (blocking) {
        const tl = Math.hypot(e.x-P.x, e.z-P.z) || 1;
        const fX = -Math.sin(yaw), fZ = -Math.cos(yaw);
        const dot = ((e.x-P.x)/tl)*fX + ((e.z-P.z)/tl)*fZ;
        if (dot > 0.30) blocked = true;     // enemy roughly in front
      }
      if (blocked) {
        invuln = 0.5;
        if (SK3D_SFX.block) SK3D_SFX.block();
        showMsg('Blocked!');
        const kl = Math.hypot(P.x-e.x, P.z-e.z) || 1;   // small knockback
        tryMove(P.x + ((P.x-e.x)/kl)*0.35, P.z + ((P.z-e.z)/kl)*0.35);
      } else {
        hearts -= e.dmg; invuln = 1.0; hurtFlash = 1.0; SK3D_SFX.hurt();
        if (hearts <= 0) { hearts = 0; pushHud(); _lose(); return; }
      }
    }
    // boss ranged-ish lunge handled by faster touch; keep simple
  }

  // ---- magic bolts in flight ----
  updateSpells(dt);
  if (!running) return;   // a bolt may have ended the game

  // ---- residual ambient emitters (kept for impact bursts, usually empty) ----
  if (_fxList.length) { for (let i=0;i<_fxList.length;i++){ try { _fxList[i].update(t); } catch(_){} } }

  // ---- multiplayer presence (co-op avatars via shared artifact storage) ----
  try { MP.tick(dt, t); } catch(_){}

  // ---- grade uniforms ----
  if (gradePass) { gradePass.uniforms.uTime.value = t; gradePass.uniforms.uHurt.value = Math.max(0, hurtFlash); }
  if (msgT > 0) msgT -= dt;
  pushHud();

  // ---- sun glow gentle shimmer ----
  if (sunGlow) { const s = 70 + Math.sin(t*1.3)*3; sunGlow.scale.set(s, s, 1); }
  // ---- waterfall flow ----
  if (window._sk3dWater && window._sk3dWater.fallMat && window._sk3dWater.fallMat.map) {
    window._sk3dWater.fallMat.map.offset.y = (t * 0.9) % 1;
  }

  // ---- REAL-TIME REFLECTIONS: refresh the cube-camera env map ──────────────
  // Render the surrounding scene into the cube map from the player's position.
  // Hide the reflective surfaces themselves first to avoid recursive feedback,
  // and hide the first-person sword so it doesn't smear across the probe.
  if (RT_QUALITY && cubeCam && cubeRT) {
    _rtFrame++;
    if (_rtFrame % 2 === 0) { // update every other frame — plenty smooth, cheaper
      const swordVis = swordMesh ? swordMesh.visible : false;
      const groundVis = reflectGround ? reflectGround.visible : false;
      const rigVis = playerRig ? playerRig.visible : false;
      const shVis = fpShield ? fpShield.visible : false;
      if (swordMesh) swordMesh.visible = false;
      if (reflectGround) reflectGround.visible = false;
      if (playerRig) playerRig.visible = false;
      if (fpShield) fpShield.visible = false;
      cubeCam.position.set(P.x, P.eye - 0.4, P.z);
      cubeCam.update(renderer, scene);
      if (swordMesh) swordMesh.visible = swordVis;
      if (reflectGround) reflectGround.visible = groundVis;
      if (playerRig) playerRig.visible = rigVis;
      if (fpShield) fpShield.visible = shVis;
    }
  }

  // ---- render ----
  if (composer) composer.render(); else renderer.render(scene, camera);
}

// ── Mouse look via click-drag (works inside a sandboxed iframe) ─────────────
const LOOK_SENS = 0.0042;
function onMouseDown(e) {
  if (!running) return;
  if (e.button === 2) {                  // right button = raise shield (block)
    rmbDown = true; e.preventDefault(); return;
  }
  if (e.button !== 0) return;            // left button only for look/attack
  dragging = true; dragMoved = 0;
  lastMX = e.clientX; lastMY = e.clientY;
  e.preventDefault();
}
function onMouseMove(e) {
  if (!dragging) return;
  // Prefer movementX/Y when present; fall back to client-position deltas.
  const dx = (e.movementX != null && e.movementX !== 0) ? e.movementX : (e.clientX - lastMX);
  const dy = (e.movementY != null && e.movementY !== 0) ? e.movementY : (e.clientY - lastMY);
  lastMX = e.clientX; lastMY = e.clientY;
  dragMoved += Math.abs(dx) + Math.abs(dy);
  yaw   -= dx * LOOK_SENS;
  // In first-person, drag-up = look up (pitch increases). In third-person the
  // camera orbits *behind* the player, so the intuitive direction flips: dragging
  // up should push the camera toward overhead (pitch also increases, consistent
  // with first-person), but what the user perceives as "up/down feel" is inverted
  // because the camera swings around a pivot. Invert dy for third-person so the
  // feel matches standard action-adventure camera controls (e.g. Elden Ring).
  if (camMode === 0) {
    pitch -= dy * LOOK_SENS;
  } else {
    pitch += dy * LOOK_SENS;
  }
  pitch = Math.max(-1.2, Math.min(1.2, pitch));
}
function onMouseUp(e) {
  if (e.button === 2) { rmbDown = false; return; }   // release shield
  if (!dragging) return;
  dragging = false;
  // A click that barely moved counts as an attack; a real drag was a look.
  if (dragMoved < 6 && running && !blocking && !window.sk3dMapOpen) doAttack();
}

// ═══════════════════════════════════════════════════════════════════════════
// SPELLS · GAMEPAD · SETTINGS · SAVE/LOAD
// ═══════════════════════════════════════════════════════════════════════════

// ── Magic bolt projectiles ──────────────────────────────────────────────────
function spawnSpell(e) {
  if (!e.castOrb || !scene) return;
  if (!_spellVec) _spellVec = new THREE.Vector3();
  e.castOrb.getWorldPosition(_spellVec);
  const sx=_spellVec.x, sy=_spellVec.y, sz=_spellVec.z;
  const ty=P.eye + (P.jumpY||0);
  let dx=P.x-sx, dy=ty-sy, dz=P.z-sz; const d=Math.hypot(dx,dy,dz)||1;
  const spd = e.type==='boss' ? 11 : 9; dx/=d; dy/=d; dz/=d;
  const col = e.type==='boss' ? 0xc060ff : 0x6a78ff;
  const core = new THREE.Mesh(new THREE.SphereGeometry(e.type==='boss'?0.22:0.16, 14, 12),
    new THREE.MeshStandardMaterial({ color:col, emissive:col, emissiveIntensity:2.4, roughness:0.3, metalness:0.1 }));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map:_fxGlow(), color:col, transparent:true, blending:THREE.AdditiveBlending, depthWrite:false }));
  halo.scale.set(0.9,0.9,1);
  const grp = new THREE.Group(); grp.add(core, halo); grp.position.set(sx,sy,sz); scene.add(grp);
  // brief cast-flash at the orb
  if (e.castOrb.material) { e.castOrb.material.emissiveIntensity = 3.0; }
  spells.push({ grp, core, vx:dx*spd, vy:dy*spd, vz:dz*spd, life:3.4, dmg:(e.type==='boss'?2:1), state:'fly' });
}

function updateSpells(dt) {
  if (!spells.length) return;
  const eyeY = P.eye + (P.jumpY||0);
  for (let i=spells.length-1; i>=0; i--) {
    const s = spells[i];
    if (s.state==='impact') {
      s.life -= dt; const k = 1 - Math.max(0, s.life)/0.26;
      s.grp.scale.setScalar(0.5 + k*1.8);
      if (s.core && s.core.material) { s.core.material.transparent=true; s.core.material.opacity=Math.max(0,1-k); }
      if (s.life <= 0) { scene.remove(s.grp); spells.splice(i,1); }
      continue;
    }
    s.grp.position.x += s.vx*dt; s.grp.position.y += s.vy*dt; s.grp.position.z += s.vz*dt;
    if (s.core) { s.core.rotation.y += dt*7; }
    s.life -= dt;
    const px=s.grp.position.x, py=s.grp.position.y, pz=s.grp.position.z;
    let dead=false, hitPlayer=false;
    if (py < 0.15 || s.life <= 0 || isWall(w2c(px), w2c(pz))) dead = true;
    if (Math.hypot(px-P.x, py-eyeY, pz-P.z) < 0.75) { hitPlayer = true; dead = true; }
    if (hitPlayer) {
      let blocked = false;
      if (blocking) {
        const tl = Math.hypot(P.x-px, P.z-pz) || 1;
        const fX=-Math.sin(yaw), fZ=-Math.cos(yaw);
        const dot = ((px-P.x)/tl)*fX + ((pz-P.z)/tl)*fZ;
        if (dot > 0.25) blocked = true;       // bolt coming from roughly in front
      }
      if (blocked) { if (SK3D_SFX.block) SK3D_SFX.block(); showMsg('Blocked!'); }
      else if (invuln <= 0) {
        hearts -= s.dmg; invuln = 0.8; hurtFlash = 1.0; if (SK3D_SFX.hurt) SK3D_SFX.hurt();
        if (hearts <= 0) { hearts = 0; pushHud(); for(const sp of spells){ if(sp.grp) scene.remove(sp.grp);} spells.length=0; _lose(); return; }
      }
    }
    if (dead) { s.state='impact'; s.life=0.26; s.vx=s.vy=s.vz=0; if (s.core&&s.core.material) s.core.material.emissiveIntensity=3.4; }
  }
}

// ── Gamepad (Bluetooth / USB Xbox controller via the Gamepad API) ───────────
// Returns a camera-relative move vector; also drives look + action buttons.
function pollGamepad(dt) {
  _padBlock = false;
  if (!_settings.pad) return null;
  let pads = null; try { pads = navigator.getGamepads ? navigator.getGamepads() : null; } catch(_) { return null; }
  if (!pads) return null;
  let gp = null; for (let i=0;i<pads.length;i++){ if (pads[i] && pads[i].connected) { gp = pads[i]; break; } }
  if (!gp) return null;
  const dz = v => (Math.abs(v) < 0.16 ? 0 : v);
  const lx = dz(gp.axes[0]||0), ly = dz(gp.axes[1]||0);
  const rx = dz(gp.axes[2]||0), ry = dz(gp.axes[3]||0);
  // Look: right stick. Match drag feel (FP up = look up).
  yaw -= rx * 2.8 * _settings.sens * dt;
  const upY = -ry; // stick up → positive
  if (camMode === 0) pitch += upY * 2.3 * _settings.sens * dt * (_settings.invertY?-1:1);
  else               pitch -= upY * 2.3 * _settings.sens * dt * (_settings.invertY?-1:1);
  pitch = Math.max(-1.2, Math.min(1.2, pitch));
  const btn = i => !!(gp.buttons[i] && gp.buttons[i].pressed);
  const edge = i => { const now = btn(i); const was = _padPrev[i]; _padPrev[i] = now; return now && !was; };
  if (edge(0)) doJump();                          // A
  if ((edge(2) || edge(7)) && !blocking && running && !window.sk3dMapOpen) doAttack(); // X or RT
  if (edge(3)) cycleView();                        // Y
  if (edge(9)) { if (window.sk3dToggleMap) window.sk3dToggleMap(); }  // Start → map
  _padBlock = btn(4) || btn(5) || btn(6);          // LB / RB / LT → block
  return { mvx: lx, mvz: ly };
}

// ── Settings ────────────────────────────────────────────────────────────────
function applySettings(s) {
  s = s || {};
  if (typeof s.sens === 'number')   _settings.sens   = Math.max(0.2, Math.min(3, s.sens));
  if (typeof s.invertY === 'boolean') _settings.invertY = s.invertY;
  if (typeof s.pad === 'boolean')   _settings.pad    = s.pad;
  if (typeof s.vol === 'number')    { _settings.vol = Math.max(0, Math.min(1, s.vol)); if (SK3D_SFX && SK3D_SFX.setVol) SK3D_SFX.setVol(_settings.vol); }
  if (typeof s.rt === 'boolean' && s.rt !== RT_QUALITY) { if (window.sk3dToggleRT) window.sk3dToggleRT(); }
}
function getSettings() { return Object.assign({ rt:RT_QUALITY }, _settings); }

// ── Multiplayer co-op presence ───────────────────────────────────────────────
// Uses the artifact platform's SHARED key-value store (window.storage with
// shared:true) as a tiny relay: each player publishes their position to a room
// key a couple of times a second and reads the others back, drawing them as
// ghost-knights. This means anyone who opens the *same shared artifact* (e.g.
// org-mates) and joins the same room code will see each other moving around.
// It is presence/position sync (not twitch-synced combat) because the shared
// store is rate-limited, and it degrades gracefully if the store is absent.
const MP = (() => {
  let on=false, room='keep', id='', myName='Wayfarer';
  let avatars={}, writeT=0, readT=0;
  // Resilience state. The shared store is rate-limited; exceeding it wedges the
  // platform bridge ("reload to continue") and kills BOTH co-op sync and saves.
  // _busy = an in-flight guard so reads/writes never overlap and amplify the
  // message rate; _coolUntil = a back-off window entered after any storage error
  // (instead of retrying every frame); _last* = the last position we published,
  // so we only write when we've actually moved; _hbT = slow heartbeat timer.
  let _busy=false, _coolUntil=0, _lastX=NaN, _lastZ=NaN, _lastYaw=NaN, _hbT=0;
  function _store(){ try { return (typeof window!=='undefined' && window.storage && window.storage.set) ? window.storage : null; } catch(_) { return null; } }
  function available(){ return !!_store(); }
  function clearAvatars(){ for (const k in avatars){ if (avatars[k] && avatars[k].rig && scene) scene.remove(avatars[k].rig); } avatars={}; }
  function _key(){ return 'sk3dmp:'+room+':'+id; }
  async function join(r,n){
    const st=_store(); if(!st) return false;
    room=(''+(r||'keep')).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,24)||'keep';
    myName=(''+(n||'Wayfarer')).slice(0,18)||'Wayfarer';
    id='p'+Math.random().toString(36).slice(2,9);
    on=true; clearAvatars(); writeT=0; readT=0;
    _busy=false; _coolUntil=0; _lastX=_lastZ=_lastYaw=NaN; _hbT=0;
    return true;
  }
  function leave(){ const st=_store(); if(st&&id){ try{ Promise.resolve(st.delete(_key(), true)).catch(()=>{}); }catch(_){ } } on=false; clearAvatars(); }
  function _ensure(rec){
    let a=avatars[rec.id];
    if(!a){
      let rig=null, parts=null;
      try { const k=makeKnight(); rig=k.rig; parts=k.parts; } catch(_){ rig=new THREE.Group(); }
      a={};
      try {
        const hue=(parseInt(rec.id.slice(1,5),36)||0)%360;
        const col=new THREE.Color('hsl('+hue+',75%,60%)');
        const beacon=new THREE.Mesh(new THREE.OctahedronGeometry(0.22),
          new THREE.MeshStandardMaterial({color:col,emissive:col,emissiveIntensity:1.5,roughness:0.3}));
        beacon.position.set(0,3.55,0); if(rig) rig.add(beacon); a.beacon=beacon;
      } catch(_){}
      if(scene&&rig) scene.add(rig);
      a.rig=rig; a.parts=parts; a.tx=rec.x; a.tz=rec.z; a.tyaw=rec.yaw||0; a.bob=Math.random()*6;
      avatars[rec.id]=a;
    }
    a.tx=rec.x; a.tz=rec.z; a.tyaw=rec.yaw||0; a.last=Date.now();
  }
  async function tick(dt){
    if(!on) return; const st=_store(); if(!st) return;

    // Interpolate avatars we already know about first (cheap, no I/O) so peers
    // keep gliding smoothly even while storage traffic is throttled or cooling.
    const a4=Math.min(1,dt*6);
    for(const aid in avatars){ const a=avatars[aid]; if(!a.rig) continue;
      a.rig.position.x += (a.tx-a.rig.position.x)*a4;
      a.rig.position.z += (a.tz-a.rig.position.z)*a4;
      let d=a.tyaw-a.rig.rotation.y; while(d>Math.PI)d-=2*Math.PI; while(d<-Math.PI)d+=2*Math.PI;
      a.rig.rotation.y += d*a4;
      if(a.beacon){ a.bob+=dt; a.beacon.rotation.y+=dt*1.6; a.beacon.position.y=3.55+Math.sin(a.bob*2)*0.1; }
    }

    // While cooling down after an error, or while a read/write is still in
    // flight, do no storage work at all — this is what stops the every-0.5s
    // flood that tripped the rate limit and wedged the bridge.
    const now=Date.now();
    if(now < _coolUntil || _busy) return;
    writeT-=dt; readT-=dt; _hbT-=dt;

    // ---- publish our position (at most ~1×/1.2s, and only when we've moved; a
    //      slow ~6s heartbeat refreshes the timestamp so we don't time out) ----
    if(writeT<=0){
      const x=+P.x.toFixed(2), z=+P.z.toFixed(2), ya=+yaw.toFixed(2);
      const moved=(x!==_lastX || z!==_lastZ || ya!==_lastYaw);
      if(moved || _hbT<=0){
        writeT=1.2; _hbT=6; _lastX=x; _lastZ=z; _lastYaw=ya;
        _busy=true;
        try{ await st.set(_key(), JSON.stringify({id,name:myName,x,z,yaw:ya,hp:hearts,t:now}), true); }
        catch(e){ _coolUntil=Date.now()+5000; }   // rate-limited / failed → back off, don't hammer
        finally{ _busy=false; }
        return;   // one storage op per tick keeps the burst rate down
      } else { writeT=0.4; }   // idle: re-check soon, but send nothing
    }

    // ---- read the room roster (~1×/1.5s), guarded so reads never overlap ----
    if(readT<=0){
      readT=1.5; _busy=true;
      try{
        const list=await st.list('sk3dmp:'+room+':', true);
        const keys=(list&&list.keys)||[]; const seen={}; const tnow=Date.now();
        for(const k of keys){
          if(k===_key()) continue;
          let rec=null;
          try{ const gg=await st.get(k,true); rec=gg&&gg.value&&JSON.parse(gg.value); }
          catch(e){ _coolUntil=Date.now()+5000; break; }   // back off on first failure
          if(!rec||!rec.id||(tnow-(rec.t||0))>8000) continue;  // 8s > heartbeat, so idle players stay
          seen[rec.id]=1; _ensure(rec);
        }
        // Only retire avatars if the read fully succeeded (no back-off was
        // triggered) — a transient miss shouldn't make everyone flicker away.
        if(Date.now()>=_coolUntil){
          for(const aid in avatars){ if(!seen[aid]){ if(avatars[aid].rig&&scene) scene.remove(avatars[aid].rig); delete avatars[aid]; } }
        }
      }catch(e){ _coolUntil=Date.now()+5000; }
      finally{ _busy=false; }
    }
  }
  return { join, leave, tick, available, clearAvatars,
           info:()=>({room, name:myName, on, count:Object.keys(avatars).length}) };
})();


// ── Save / Load snapshot ─────────────────────────────────────────────────────
function getState() {
  return {
    v:1, score, hearts, maxHearts,
    px:P.x, pz:P.z, yaw, pitch, camMode, rt:RT_QUALITY,
    enemies: enemies.map(e => ({ hp:e.hp, x:e.x, z:e.z })),
    pickups: pickups.map(p => !!p.taken),
    t: Date.now()
  };
}
function _applyLoadedState(st) {
  if (!st) return;
  score = st.score|0; hearts = st.hearts!=null?st.hearts:hearts; maxHearts = st.maxHearts||maxHearts;
  if (typeof st.px==='number') P.x = st.px; if (typeof st.pz==='number') P.z = st.pz;
  if (typeof st.yaw==='number') yaw = st.yaw; if (typeof st.pitch==='number') pitch = st.pitch;
  if (typeof st.camMode==='number') camMode = st.camMode;
  // enemies were rebuilt in spawn order; reapply hp / position / death
  if (Array.isArray(st.enemies)) {
    for (let i=0;i<enemies.length && i<st.enemies.length;i++) {
      const e=enemies[i], se=st.enemies[i];
      e.hp = se.hp;
      if (typeof se.x==='number') { e.x=se.x; e.mesh.position.x=se.x; }
      if (typeof se.z==='number') { e.z=se.z; e.mesh.position.z=se.z; }
      if (e.hp <= 0) { if (e.type!=='boss') { const _ls=[]; e.mesh.traverse(o=>{ if(o.isLight) _ls.push(o); }); for (const o of _ls){ _douseLight(o); if (scene && scene.attach) scene.attach(o); } scene.remove(e.mesh); } }
    }
  }
  if (Array.isArray(st.pickups)) {
    for (let i=0;i<pickups.length && i<st.pickups.length;i++) {
      if (st.pickups[i]) { pickups[i].taken=true; if(pickups[i].mesh) scene.remove(pickups[i].mesh); _douseLight(pickups[i].lt); }
    }
  }
}

// ── Public API ───────────────────────────────────────────────────────────────
async function start(opts) {
  canvas = document.getElementById('sk3d-canvas');
  onHud = opts && opts.onHud; onEnd = opts && opts.onEnd;
  const onStatus = opts && opts.onStatus;
  if (!canvas) return;
  if (opts && opts.settings) { try { applySettings(opts.settings); } catch(_){} }

  try { await _loadEngine(onStatus); }
  catch (e) { opts && opts.onError && opts.onError(e); return; }

  // (re)create renderer bound to the canvas
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ canvas, antialias:true, powerPreference:'high-performance' });
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (THREE.sRGBEncoding) renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
    // physically-correct lighting makes the real-time reflections energy-consistent
    if ('physicallyCorrectLights' in renderer) renderer.physicallyCorrectLights = true;
  }
  _resize();
  clock = new THREE.Clock();

  // reset state
  hearts = maxHearts = 6; score = 0; invuln = 0; attackT = 0; bob = 0; hurtFlash = 0;
  P.jumpY = 0; P.vy = 0; P.onGround = true;
  camMode = 0; blocking = false; blockAmt = 0; fpShieldAmt = 0; rmbDown = false; uiBlockHeld = false;
  spells = []; _padPrev = {}; _padBlock = false;
  // Spawn in the southern forest glade, facing NORTH up the Old Kings Road to the keep
  yaw = 0; pitch = 0; P.x = 12*CELL; P.z = 22*CELL; msg=''; msgT=0;

  // dispose previous scene objects
  if (scene) { scene.traverse(o=>{ if(o.geometry)o.geometry.dispose&&o.geometry.dispose(); }); }
  // reset reflection rig refs (rebuilt inside buildScene)
  sunMesh = sunGlow = sunLight = cubeCam = cubeRT = reflectGround = null; reflectMats = []; _rtFrame = 0;
  buildScene();
  setupPostFX();
  _applyRTQuality(); // honour the current ray-tracing toggle state
  // restore a saved game if one was passed in
  if (opts && opts.load) { try { _applyLoadedState(opts.load); pushHud(); } catch(_){} }
  // multiplayer avatars belong to the previous scene — clear so they re-spawn
  try { MP.clearAvatars(); } catch(_){}

  // Prime the reflection cube map so the very first frame already shows
  // reflections instead of a black env map.
  if (RT_QUALITY && cubeCam && cubeRT) {
    if (swordMesh) swordMesh.visible = false;
    if (reflectGround) reflectGround.visible = false;
    cubeCam.position.set(P.x, P.eye - 0.4, P.z);
    cubeCam.update(renderer, scene);
    if (swordMesh) swordMesh.visible = true;
    if (reflectGround) reflectGround.visible = true;
  }

  // bind input
  _bindInput();
  started = true; running = true;
  const _vb = document.getElementById('sk3d-viewbtn'); if (_vb) _vb.textContent = '👁 View: 1st';
  showMsg('The Sundered Realm — reach the Shattered Keep, slay the Shadow Lord', 3.6);
  pushHud();
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
}

// ── Ray-tracing quality toggle ───────────────────────────────────────────────
// Bundles the real-time reflections + soft shadows + sun glow. When off, we fall
// back to a cheaper look (no live cube-map, harder shadows) for low-end machines.
function _applyRTQuality() {
  if (!renderer) return;
  if (RT_QUALITY) {
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (sunLight) { sunLight.castShadow = true; if ('radius' in sunLight.shadow) sunLight.shadow.radius = 4; }
    if (reflectGround) reflectGround.visible = true;
    reflectMats.forEach(m => { if (m) { m.envMap = cubeRT ? cubeRT.texture : null; m.needsUpdate = true; } });
  } else {
    renderer.shadowMap.type = THREE.BasicShadowMap;
    if (sunLight) { sunLight.castShadow = true; }
    if (reflectGround) reflectGround.visible = false;
    // drop live env reflections; keep a dim static tint so metals aren't pure black
    reflectMats.forEach(m => { if (m) { m.envMap = null; m.needsUpdate = true; } });
  }
  renderer.shadowMap.needsUpdate = true;
}
window.sk3dToggleRT = function() {
  RT_QUALITY = !RT_QUALITY;
  _applyRTQuality();
  const btn = document.getElementById('sk3d-rtbtn');
  if (btn) {
    btn.textContent = RT_QUALITY ? '✦ Ray Tracing: ON' : '✦ Ray Tracing: OFF';
    btn.style.opacity = RT_QUALITY ? '1' : '0.55';
  }
  try { addActivity && addActivity('orange', 'Shadow Keep 3D — ray tracing ' + (RT_QUALITY?'enabled':'disabled')); } catch(_){}
  return RT_QUALITY;
};

function _bindInput() {
  _unbindInput();
  _keydown = e => {
    const k = e.key.toLowerCase();
    keys[k] = true;
    if (k===' ') { e.preventDefault(); if (running && !window.sk3dMapOpen) doJump(); }           // SPACE = jump
    else if (k==='z'||k==='enter') { e.preventDefault(); if (running && !window.sk3dMapOpen) doAttack(); } // attack (also: click)
    else if (k==='m') { e.preventDefault(); if (window.sk3dToggleMap) window.sk3dToggleMap(); }   // M = world map
    else if (k==='v') { e.preventDefault(); if (running) cycleView(); }                           // V = cycle camera view
    if (['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)) e.preventDefault();
  };
  _keyup = e => { keys[e.key.toLowerCase()] = false; };
  document.addEventListener('keydown', _keydown);
  document.addEventListener('keyup', _keyup);
  // Drag-to-look: start on the canvas, but track move/up on the whole document so
  // the look continues smoothly even if the cursor leaves the canvas mid-drag.
  canvas.addEventListener('mousedown', onMouseDown);
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', _preventCtx);
  _resizeBound = () => _resize();
  window.addEventListener('resize', _resizeBound);
}
function _unbindInput() {
  if (_keydown) document.removeEventListener('keydown', _keydown);
  if (_keyup) document.removeEventListener('keyup', _keyup);
  if (canvas) canvas.removeEventListener('mousedown', onMouseDown);
  document.removeEventListener('mousemove', onMouseMove);
  document.removeEventListener('mouseup', onMouseUp);
  if (canvas) canvas.removeEventListener('contextmenu', _preventCtx);
  if (_resizeBound) window.removeEventListener('resize', _resizeBound);
  dragging = false;
}
function _preventCtx(e) { e.preventDefault(); }

function _resize() {
  if (!renderer || !canvas) return;
  const w = canvas.clientWidth || 700, h = canvas.clientHeight || 440;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(w, h, false);
  if (camera) { camera.aspect = w/h; camera.updateProjectionMatrix(); }
  if (composer) composer.setSize(w, h);
}

function stop() {
  running = false; dragging = false; cancelAnimationFrame(raf); _unbindInput();
}

return {
  start, stop, _resize, get running(){return running;},
  applySettings, getSettings, getState,
  mpAvailable: () => MP.available(),
  mpJoin: (room,name) => MP.join(room,name),
  mpLeave: () => MP.leave(),
  mpInfo: () => MP.info(),
};
})();

// ── Tiny Web Audio SFX (self-contained, reuses pattern from 2D game) ─────────
const SK3D_SFX = (() => {
  let ctx = null, master = null, vol = 1.0;
  const ac = () => {
    if (!ctx) { ctx = new (window.AudioContext||window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = vol; master.connect(ctx.destination); }
    if (ctx.state==='suspended') ctx.resume();
    return ctx;
  };
  const tone = (f, d, type='square', g=0.12, slide=0) => {
    try { const c = ac(); const o = c.createOscillator(), gn = c.createGain();
      o.type=type; o.frequency.value=f; if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20,f+slide), c.currentTime+d);
      gn.gain.setValueAtTime(g, c.currentTime); gn.gain.exponentialRampToValueAtTime(0.001, c.currentTime+d);
      o.connect(gn); gn.connect(master||c.destination); o.start(); o.stop(c.currentTime+d);
    } catch(_){}
  };
  return {
    swing: () => tone(420, 0.12, 'sawtooth', 0.07, -180),
    hit:   () => tone(180, 0.10, 'square', 0.10, -60),
    hurt:  () => tone(120, 0.30, 'sawtooth', 0.14, -60),
    pickup:() => { tone(660,0.08,'square',0.08); setTimeout(()=>tone(880,0.10,'square',0.08),70); },
    gem:   () => { tone(784,0.07,'triangle',0.08); setTimeout(()=>tone(1047,0.10,'triangle',0.08),60); },
    jump:  () => tone(300, 0.16, 'square', 0.06, 260),
    block: () => { tone(240, 0.09, 'square', 0.12, -60); setTimeout(()=>tone(150,0.12,'square',0.09,-40),28); },
    // a whooshy magical "cast" — falling shimmer
    cast:  () => { tone(880, 0.18, 'triangle', 0.07, -360); setTimeout(()=>tone(520,0.16,'sine',0.06,-200),40); },
    setVol:(v)=>{ vol = Math.max(0, Math.min(1, v)); try { if (master) master.gain.value = vol; } catch(_){} },
  };
})();


// ── Fullscreen helper for Shadow Keep 3D ────────────────────────────────────
// ── CSS pseudo-fullscreen for Shadow Keep 3D ─────────────────────────────────
// The native Fullscreen API is blocked by the iframe permissions policy, so we
// simulate fullscreen by toggling a class that uses position:fixed; inset:0.

// ── World Map overlay (press M) ──────────────────────────────────────────────
// Displays the hand-drawn overworld of the Sundered Realm. The image is embedded
// as a data URI so the artifact stays fully self-contained (no external request).
const SK3D_MAP_IMG = "data:image/jpeg;base64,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";
window.sk3dMapOpen = false;
(function(){
  const style = document.createElement('style');
  style.textContent = [
    '#sk3d-map-overlay{position:fixed;inset:0;z-index:100000;display:none;align-items:center;justify-content:center;',
    '  background:radial-gradient(ellipse at center, rgba(20,14,8,0.86) 0%, rgba(6,4,3,0.96) 100%);',
    '  -webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);opacity:0;transition:opacity .22s ease;}',
    '#sk3d-map-overlay.open{display:flex;opacity:1;}',
    '#sk3d-map-frame{position:relative;max-width:94vw;max-height:92vh;display:flex;flex-direction:column;',
    '  border:2px solid #6b4a24;border-radius:10px;background:#120c07;padding:10px;',
    '  box-shadow:0 0 0 1px #2a1c0e, 0 30px 90px rgba(0,0,0,0.8), inset 0 0 80px rgba(0,0,0,0.5);}',
    '#sk3d-map-head{display:flex;align-items:center;gap:10px;padding:4px 6px 10px;}',
    '#sk3d-map-title{font-family:var(--mono,monospace);font-size:14px;font-weight:700;letter-spacing:1px;color:#e8c889;text-transform:uppercase;}',
    '#sk3d-map-sub{font-family:var(--mono,monospace);font-size:11px;color:#9a7a4a;}',
    '#sk3d-map-close{margin-left:auto;cursor:pointer;border:1px solid rgba(200,150,90,0.4);background:rgba(120,80,40,0.2);',
    '  color:#e8c889;border-radius:7px;padding:6px 10px;font-family:var(--mono,monospace);font-size:13px;line-height:1;}',
    '#sk3d-map-close:hover{background:rgba(160,110,60,0.35);}',
    '#sk3d-map-img{display:block;max-width:90vw;max-height:78vh;width:auto;height:auto;border-radius:6px;border:1px solid #3a2a16;}',
    '#sk3d-map-foot{font-family:var(--mono,monospace);font-size:11px;color:#8a6a40;text-align:center;padding:9px 0 3px;}'
  ].join('');
  document.head.appendChild(style);
})();
window.sk3dToggleMap = function(forceState){
  let ov = document.getElementById('sk3d-map-overlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'sk3d-map-overlay';
    ov.innerHTML =
      '<div id="sk3d-map-frame">' +
        '<div id="sk3d-map-head">' +
          '<span id="sk3d-map-title">World Map</span>' +
          '<span id="sk3d-map-sub">- The Sundered Realm</span>' +
          '<button id="sk3d-map-close" title="Close (M / Esc)" onclick="sk3dToggleMap(false)">X</button>' +
        '</div>' +
        '<img id="sk3d-map-img" alt="Overworld map of the Sundered Realm" src="' + SK3D_MAP_IMG + '">' +
        '<div id="sk3d-map-foot">Press M or Esc to close</div>' +
      '</div>';
    document.body.appendChild(ov);
    ov.addEventListener('mousedown', function(e){ if (e.target === ov) sk3dToggleMap(false); });
  }
  const willOpen = (typeof forceState === 'boolean') ? forceState : !ov.classList.contains('open');
  if (willOpen) {
    ov.classList.add('open');
    window.sk3dMapOpen = true;
    if (!window._sk3dMapEsc) {
      window._sk3dMapEsc = function(e){ if (e.key === 'Escape') sk3dToggleMap(false); };
      document.addEventListener('keydown', window._sk3dMapEsc);
    }
    try { if (window.addActivity) addActivity('orange','Shadow Keep 3D - opened world map'); } catch(_){}
  } else {
    ov.classList.remove('open');
    window.sk3dMapOpen = false;
    if (window._sk3dMapEsc) { document.removeEventListener('keydown', window._sk3dMapEsc); window._sk3dMapEsc = null; }
  }
  return window.sk3dMapOpen;
};

window.sk3dToggleFS = function() {
  const wrap = document.getElementById('game-zelda3d');
  if (!wrap) return;
  const btn  = document.getElementById('sk3d-fsbtn');
  const isFS = wrap.classList.toggle('sk3d-fullscreen');
  if (btn) btn.textContent = isFS ? '✕' : '⛶';
  // Give the browser one frame to apply the new layout, then tell Three.js
  setTimeout(() => { try { if (window._sk3dResize) window._sk3dResize(); } catch(_){} }, 60);
  // ESC key exits pseudo-fullscreen
  if (isFS) {
    const escHandler = (e) => {
      if (e.key === 'Escape') {
        wrap.classList.remove('sk3d-fullscreen');
        if (btn) btn.textContent = '⛶';
        setTimeout(() => { try { if (window._sk3dResize) window._sk3dResize(); } catch(_){} }, 60);
        document.removeEventListener('keydown', escHandler);
      }
    };
    document.addEventListener('keydown', escHandler);
  }
};

// expose for the standalone launcher
window.SK3D = SK3D; window.SK3D_SFX = SK3D_SFX;
