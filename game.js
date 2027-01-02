import * as THREE from 'three';
import {GLTFLoader} from './libs/loaders/GLTFLoader.js';
import * as SkeletonUtils from './libs/utils/SkeletonUtils.js';
import {RGBELoader} from './libs/loaders/RGBELoader.js';
import {EffectComposer} from './libs/postprocessing/EffectComposer.js';
import {RenderPass} from './libs/postprocessing/RenderPass.js';
import {UnrealBloomPass} from './libs/postprocessing/UnrealBloomPass.js';
import {OutputPass} from './libs/postprocessing/OutputPass.js';
import {mergeGeometries} from './libs/utils/BufferGeometryUtils.js';
document.title='S0';

/* ================= helpers ================= */
const clamp=(v,a,b)=>v<a?a:(v>b?b:v);
const lerp=(a,b,t)=>a+(b-a)*t;
const rnd=(a,b)=>a+Math.random()*(b-a);
const rndi=(a,b)=>Math.floor(rnd(a,b+1));
const pick=a=>a[Math.floor(Math.random()*a.length)];
const $=id=>document.getElementById(id);
const DEBUG=new URLSearchParams(location.search).has('debug');
function fatal(msg){ const d=$('dbg'); if(d){ d.style.display='block'; d.textContent=String(msg); } }
var lampPos=[]; var streetLights=[]; var cartLights=[]; var potLights=[]; var potGlows=[];
window.addEventListener('error',e=>fatal('ERR: '+(e.message||e)+'  @'+(e.filename||'')+':'+(e.lineno||'')));

/* ================= renderer ================= */
const canvas=$('c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
const DPR=Math.min(window.devicePixelRatio||1, 2);
renderer.setPixelRatio(DPR);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.0;
if('outputColorSpace' in renderer) renderer.outputColorSpace=THREE.SRGBColorSpace;

/* ================= performance mode ================= */
const PERF={on:false,level:0,texScale:1,fps:0,n:0,acc:0,gpu:'',cores:0,mem:0,why:''};
(function detectPerf(){
  let gpu='';
  try{
    const gl=renderer.getContext();
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    if(ext) gpu=String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)||'');
  }catch(e){}
  const cores=navigator.hardwareConcurrency||4;
  const mem=navigator.deviceMemory||4;
  const soft=/swiftshader|llvmpipe|software|basic render/i.test(gpu);
  const weakGpu=/intel.*(hd|uhd|iris)|mali-[4-9]|mali-t[0-7]|adreno [1-5][0-9][0-9]|powervr|vivante|videocore/i.test(gpu);
  const weak=soft||weakGpu||cores<=2||mem<=2||(cores<=4&&mem<=4);
  PERF.gpu=gpu; PERF.cores=cores; PERF.mem=mem;
  let saved=null;
  try{ saved=localStorage.getItem('gta_perf'); }catch(e){}
  const forced=new URLSearchParams(location.search).get('perf');
  const veryWeak=soft||cores<=2||mem<=2||/intel.*hd graphics [2-5]|mali-[4-5]|adreno [1-4]|powervr|videocore/i.test(gpu);
  let lvl=0;
  if(forced==='2'||forced==='1'||forced==='0'){ lvl=parseInt(forced,10); PERF.why='الرابط'; }
  else if(saved==='2'||saved==='1'||saved==='0'){ lvl=parseInt(saved,10); PERF.why='إعدادك'; }
  else { lvl=veryWeak?2:(weak?1:0); PERF.why=lvl===2?'جهاز ضعيف جدًا':(lvl===1?'جهاز ضعيف':'جهاز قوي'); }
  PERF.level=lvl;
  PERF.on=lvl>=1;
  PERF.texScale=lvl===2?0.4:(lvl===1?0.5:1);
})();

const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(62,1,0.12,3000);
scene.fog=new THREE.Fog(0xcfe6f7,90,950);

function resize(){
  const w=window.innerWidth, h=window.innerHeight;
  renderer.setSize(w,h,false);
  if(composer) composer.setSize(w,h);
  if(bloomPass) bloomPass.setSize(w,h);
  camera.aspect=w/h;
  camera.fov=(w/h<1)?70:58;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize',resize);
window.addEventListener('orientationchange',()=>setTimeout(resize,200));

/* ================= bloom / post ================= */
let composer=null, bloomPass=null;
function setupComposer(){
  try{
    composer=new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene,camera));
    bloomPass=new UnrealBloomPass(new THREE.Vector2(window.innerWidth,window.innerHeight),0.16,0.55,1.0);
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
  }catch(e){ console.warn('composer failed',e); composer=null; }
}
if(!PERF.on) setupComposer();

/* ================= assets: GLTF models + HDRI ================= */
const gltfLoader=new GLTFLoader();
const ASSET={
  player:'assets/models/man_5EGWBMpuXq.glb',
  ped:'assets/models/person_HMnuH5geEG.glb',
  carA:'assets/models/car_8zk4o6nALW.glb',
  carB:'assets/models/car_dVLJ5CjB0h.glb',
  vanA:'assets/models/van_akcsFuPMt3b.glb',
  vanB:'assets/models/van_41Rsh7ds1om.glb',
  bus:'assets/models/bus_4CPpvEmrMoF.glb',
  palm:'assets/models/palm_tree_A6cKJYFsIb.glb',
  palm2:'assets/models/palm_tree_2RUnO1Yi99P.glb',
  market:'assets/models/market_LkNRqxdCKp.glb',
  tlight:'assets/models/traffic_light_5eb8E34txWa.glb',
  bench:'assets/models/bench_kn0sMwbspb.glb',
  crate:'assets/models/crate_YAghI6GBls.glb'
};
const G={};
function loadGLB(k,url){
  return new Promise(function(res){
    gltfLoader.load(url,function(g){ G[k]=g; res(); },undefined,function(e){ console.warn('asset failed',url,e); res(); });
  });
}
await Promise.all(Object.keys(ASSET).map(function(k){ return loadGLB(k,ASSET[k]); }));
document.title='S1';

/* --- fit any loaded model: rotate long axis to Z, scale, sit on ground --- */
function fitModel(src,opt){
  opt=opt||{};
  const outer=new THREE.Group(), pivot=new THREE.Group();
  const inner=SkeletonUtils.clone(src.scene);
  pivot.add(inner); outer.add(pivot);
  inner.updateMatrixWorld(true);
  let b=new THREE.Box3().setFromObject(inner), s=b.getSize(new THREE.Vector3());
  if(opt.faceZ && s.x>s.z*1.05){
    inner.rotation.y=(opt.rotY!==undefined?opt.rotY:-Math.PI/2);
    inner.updateMatrixWorld(true); b.setFromObject(inner); s=b.getSize(new THREE.Vector3());
  }
  const k = opt.len ? opt.len/Math.max(s.z,0.001) : (opt.height||2)/Math.max(s.y,0.001);
  pivot.scale.setScalar(k);
  outer.updateMatrixWorld(true); b.setFromObject(outer);
  const c=b.getCenter(new THREE.Vector3());
  pivot.position.set(-c.x,-b.min.y,-c.z);
  outer.updateMatrixWorld(true);
  outer.traverse(function(o){ if(o.isMesh){ o.castShadow=true; o.receiveShadow=true; o.frustumCulled=false; } });
  const size=b.getSize(new THREE.Vector3());
  return {group:outer,pivot:pivot,inner:inner,size:size};
}

/* --- clone materials per instance and repaint the brightest (paint) material --- */
function paintTint(obj,hex){
  const mats=[];
  /* p53: one clone per SOURCE material, not per mesh. Cloning per mesh gave a car 12
     different material instances, so nothing could ever be merged and the whole body
     cost 12 draw calls instead of 2-3. */
  const cache={};
  obj.traverse(function(o){
    if(!o.isMesh||!o.material) return;
    const src=Array.isArray(o.material)?o.material:[o.material];
    const cl=src.map(function(m){
      if(cache[m.uuid]) return cache[m.uuid];
      const c=m.clone(); cache[m.uuid]=c; mats.push(c); return c;
    });
    o.material=(cl.length===1)?cl[0]:cl;
  });
  if(hex!==undefined && hex!==null){
    let best=null,bs=-1;
    mats.forEach(function(m){
      if(!m.color) return;
      const hsl={h:0,s:0,l:0}; m.color.getHSL(hsl);
      const sc=hsl.s*(0.25+hsl.l);
      if(sc>bs){ bs=sc; best=m; }
    });
    if(best) best.color.setHex(hex);
  }
  return mats;
}

/* --- animated character --- */
function buildCharacter(src,opt){
  opt=opt||{};
  const f=fitModel(src,{height:opt.height||1.78});
  const mixer=new THREE.AnimationMixer(f.inner);
  const acts={};
  (src.animations||[]).forEach(function(cl){
    const n=cl.name.split('|').pop().toLowerCase();
    acts[n]=mixer.clipAction(cl);
  });
  return {group:f.group,mixer:mixer,acts:acts,current:null};
}
function findAct(ch,name){
  if(ch.acts[name]) return ch.acts[name];
  const keys=Object.keys(ch.acts);
  for(let i=0;i<keys.length;i++){
    if(keys[i].indexOf(name)>=0) return ch.acts[keys[i]];
  }
  return null;
}
function playAct(ch,name){
  const a=findAct(ch,name);
  if(!a||ch.current===a) return;
  a.reset(); a.setEffectiveWeight(1); a.fadeIn(0.16); a.play();
  if(ch.current) ch.current.fadeOut(0.16);
  ch.current=a;
}
function updatePlayerAnim(ch,dt,speed){
  if(!ch) return;
  if(speed>3.6) playAct(ch,'run');
  else if(speed>0.18) playAct(ch,'walk');
  else playAct(ch,'idle');
  ch.mixer.update(dt);
}

/* ================= photographic textures (Poly Haven, CC0) ================= */
const texLoader=new THREE.TextureLoader();
const PHOTO={};
function brightenIfDark(tex){
  const img=tex&&tex.image;
  if(!img||!img.width) return tex;
  const W=img.width, H=img.height;
  const c=document.createElement('canvas'); c.width=W; c.height=H;
  const g=c.getContext('2d'); g.drawImage(img,0,0,W,H);
  const id=g.getImageData(0,0,W,H), d=id.data;
  let sum=0;
  for(let i=0;i<d.length;i+=4) sum+=d[i]*0.299+d[i+1]*0.587+d[i+2]*0.114;
  const avg=sum/(d.length/4);
  if(avg>=95) return tex;
  const gain=Math.min(3.6,150/Math.max(avg,10));
  for(let i=0;i<d.length;i+=4){
    d[i]=Math.min(255,d[i]*gain); d[i+1]=Math.min(255,d[i+1]*gain); d[i+2]=Math.min(255,d[i+2]*gain);
  }
  g.putImageData(id,0,0);
  const nt=new THREE.CanvasTexture(c);
  nt.wrapS=nt.wrapT=THREE.RepeatWrapping; nt.colorSpace=THREE.SRGBColorSpace;
  return nt;
}
/* p55: the street textures ship at 1024x1024. At tier 1/2 we render at dpr 0.75/0.5, so
   half-size maps look the same on screen but upload 4x less and cost 4x less VRAM - the
   single biggest chunk of the load hitch on a 4 GB laptop with integrated graphics. */
function shrinkTex(tex,maxSize){
  if(!tex) return tex;
  const img=tex.image;
  if(!img||!img.width||!img.height) return tex;
  const m=Math.max(img.width,img.height);
  if(m<=maxSize) return tex;
  const k=maxSize/m;
  const c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(img.width*k)); c.height=Math.max(1,Math.round(img.height*k));
  const g=c.getContext('2d');
  g.imageSmoothingQuality='high';
  g.drawImage(img,0,0,c.width,c.height);
  const nt=new THREE.CanvasTexture(c);
  nt.wrapS=tex.wrapS; nt.wrapT=tex.wrapT;
  nt.colorSpace=tex.colorSpace;
  return nt;
}
const TEX_MAX=PERF.level>=2?384:(PERF.level>=1?512:1024);
async function loadPhotoSet(id){
  async function one(suffix){
    try{ return await texLoader.loadAsync('assets/tex/'+id+'_'+suffix+'.jpg'); }
    catch(e){ return null; }
  }
  const d0=await one('diff');
  if(!d0) return;
  const WALLS=['concrete_tile_facade','painted_plaster_wall','beige_wall_001','brick_wall_001'];
  const d=(WALLS.indexOf(id)>=0)?brightenIfDark(d0):d0;
  const n=await one('nor');
  const r=await one('rough');
  PHOTO[id]={d:shrinkTex(d,TEX_MAX),n:shrinkTex(n,TEX_MAX),r:shrinkTex(r,TEX_MAX)};
}
await Promise.all(['asphalt_02','rectangular_paving','concrete_tile_facade','painted_plaster_wall','beige_wall_001','brick_wall_001'].map(loadPhotoSet));

function photoMat(id,repX,repY,tint,rough,metal){
  const p=PHOTO[id];
  if(!p||!p.d) return null;
  const d=p.d.clone();
  d.wrapS=d.wrapT=THREE.RepeatWrapping; d.repeat.set(repX,repY);
  d.colorSpace=THREE.SRGBColorSpace; d.anisotropy=PERF.level>=1?1:4; d.needsUpdate=true;
  const m=new THREE.MeshStandardMaterial({map:d,color:(tint===undefined?0xffffff:tint),
    roughness:(rough===undefined?0.9:rough), metalness:(metal===undefined?0.03:metal)});
  if(p.n){
    const n=p.n.clone(); n.wrapS=n.wrapT=THREE.RepeatWrapping; n.repeat.set(repX,repY); n.needsUpdate=true;
    m.normalMap=n; m.normalScale=new THREE.Vector2(0.85,0.85);
  }
  if(p.r){
    const r=p.r.clone(); r.wrapS=r.wrapT=THREE.RepeatWrapping; r.repeat.set(repX,repY); r.needsUpdate=true;
    m.roughnessMap=r;
  }
  return m;
}

/* ================= HDRI environment ================= */
const pmrem=new THREE.PMREMGenerator(renderer);
pmrem.compileEquirectangularShader();
let envDay=null, envNight=null;
function makeNightEnv(){
  const cv2=document.createElement('canvas'); cv2.width=64; cv2.height=32;
  const g2=cv2.getContext('2d');
  const gr=g2.createLinearGradient(0,0,0,32);
  gr.addColorStop(0,'#05091a'); gr.addColorStop(0.55,'#0a1428'); gr.addColorStop(1,'#121c2e');
  g2.fillStyle=gr; g2.fillRect(0,0,64,32);
  const t2=new THREE.CanvasTexture(cv2);
  t2.mapping=THREE.EquirectangularReflectionMapping;
  t2.colorSpace=THREE.SRGBColorSpace;
  return pmrem.fromEquirectangular(t2).texture;
}
try{
  const hdr=await new RGBELoader().loadAsync('assets/hdr/sky_1k.hdr');
  hdr.mapping=THREE.EquirectangularReflectionMapping;
  envDay=pmrem.fromEquirectangular(hdr).texture;
  scene.environment=envDay;
  hdr.dispose();
  envNight=makeNightEnv();
}catch(e){ console.warn('hdr failed',e); }
document.title='S2';

/* ================= sky ================= */
const skyUni={
  top:{value:new THREE.Color(0x3f7fd0)},
  bot:{value:new THREE.Color(0xcfe6f7)},
  sunDir:{value:new THREE.Vector3(0.4,0.6,0.3)},
  sunCol:{value:new THREE.Color(0xffd9a0)},
  haze:{value:new THREE.Color(0xffb066)},
  night:{value:0}
};
const skyMat=new THREE.ShaderMaterial({
  uniforms:skyUni, side:THREE.BackSide, depthWrite:false,
  vertexShader:`
    varying vec3 vDir;
    void main(){ vDir = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader:`
    uniform vec3 top; uniform vec3 bot; uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 haze; uniform float night;
    varying vec3 vDir;
    void main(){
      float h = clamp(vDir.y, -0.15, 1.0);
      float t = pow(clamp(h,0.0,1.0), 0.55);
      vec3 col = mix(bot, top, t);
      float sd = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
      col += sunCol * pow(sd, 24.0) * 0.9;
      col += haze * pow(sd, 3.0) * 0.35 * (1.0 - t);
      col += haze * 0.10 * (1.0 - t) * (1.0-night);
      gl_FragColor = vec4(col, 1.0);
    }`
});
const skyMesh=new THREE.Mesh(new THREE.SphereGeometry(1400,32,20), skyMat);
skyMesh.frustumCulled=false;
scene.add(skyMesh);

const starGeo=new THREE.BufferGeometry();
{
  const n=700, pos=new Float32Array(n*3);
  for(let i=0;i<n;i++){
    const th=Math.random()*Math.PI*2, ph=Math.acos(rnd(0.05,1));
    const r=1200;
    pos[i*3]=r*Math.sin(ph)*Math.cos(th);
    pos[i*3+1]=r*Math.cos(ph);
    pos[i*3+2]=r*Math.sin(ph)*Math.sin(th);
  }
  starGeo.setAttribute('position',new THREE.BufferAttribute(pos,3));
}
const starMat=new THREE.PointsMaterial({color:0xffffff,size:2.6,sizeAttenuation:false,transparent:true,opacity:0,depthWrite:false});
const stars=new THREE.Points(starGeo,starMat);
stars.frustumCulled=false;
scene.add(stars);

/* ================= lights ================= */
const hemi=new THREE.HemisphereLight(0xbfd8ff,0xc9a97e,0.9);
scene.add(hemi);

const sun=new THREE.DirectionalLight(0xfff0d8,2.4);
sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.near=1; sun.shadow.camera.far=240;
const SH=62;
sun.shadow.camera.left=-SH; sun.shadow.camera.right=SH;
sun.shadow.camera.top=SH; sun.shadow.camera.bottom=-SH;
sun.shadow.bias=-0.0006;
sun.shadow.normalBias=0.03;
scene.add(sun);
scene.add(sun.target);

const ambient=new THREE.AmbientLight(0x334466,0.0);
scene.add(ambient);

/* tier 2 has no street point lights, so it gets one flat warm light from above instead:
   no shadow map, and it keeps the pavement and the player readable at night */
let nightFill=null;
if(PERF.level>=2){
  nightFill=new THREE.DirectionalLight(0xdfe6ff,0);
  nightFill.castShadow=false;
  nightFill.position.set(0.18,1,0.3);
  scene.add(nightFill);
  scene.add(nightFill.target);
}

/* perf mode: no shadows, no bloom, shorter draw distance, fewer people and cars.
   Collision, the barricade, the lights and the wanted level are untouched. */
function applyPerfScene(){
  if(PERF.on){
    const low=PERF.level>=2;
    renderer.setPixelRatio(Math.min(DPR,low?0.5:0.75));
    renderer.shadowMap.enabled=false;
    sun.castShadow=false;
    scene.fog.near=low?30:45; scene.fog.far=low?220:330;
    camera.far=low?650:900;
  } else {
    renderer.setPixelRatio(DPR);
    renderer.shadowMap.enabled=true;
    sun.castShadow=true;
    scene.fog.near=90; scene.fog.far=950;
    camera.far=3000;
  }
  camera.updateProjectionMatrix();
  try{ resize(); }catch(e){}
}
applyPerfScene();

/* p59: the game tunes its own resolution. If the frame rate stays under 24 the canvas
   drops 0.1 pixel-ratio steps (never below 0.3); if it stays above 50 for a while it
   creeps back up to the tier's base. Only the render resolution changes - no mechanic,
   no density, nothing is switched off. */
const ADAPT={dpr:0,low:0,high:0,locked:false};
function baseDpr(){ return Math.min(DPR, PERF.level>=2?0.5:(PERF.level>=1?0.75:1)); }
function applyDpr(v){
  ADAPT.dpr=Math.max(0.35,Math.min(baseDpr(),Math.round(v*100)/100));
  try{ renderer.setPixelRatio(ADAPT.dpr); resize(); }catch(e){}
}
function adaptQuality(){
  if(!PERF.on||ADAPT.locked||!state.playing) return;
  if(!ADAPT.dpr) ADAPT.dpr=baseDpr();
  const fps=PERF.fps||0;
  if(fps>0&&fps<22){ ADAPT.low++; ADAPT.high=0; } else if(fps>=50){ ADAPT.high++; ADAPT.low=0; } else { ADAPT.low=0; ADAPT.high=0; }
  if(ADAPT.low>=6&&ADAPT.dpr>0.35){ applyDpr(ADAPT.dpr-0.1); ADAPT.low=0; }
  else if(ADAPT.high>=10&&ADAPT.dpr<baseDpr()){ applyDpr(ADAPT.dpr+0.05); ADAPT.high=0; }
}

const fill=new THREE.PointLight(0x9fb6d8,0,16,2);
fill.position.set(0,3,0);
scene.add(fill);

/* ================= canvas texture helpers ================= */
function cv(w,h){ const c=document.createElement('canvas'); c.width=w; c.height=h; return c; }
function tex(c,rx=1,ry=1){
  if(PERF.texScale<1&&c&&c.width>32){
    const w=Math.max(16,Math.round(c.width*PERF.texScale)), h=Math.max(16,Math.round(c.height*PERF.texScale));
    const d=cv(w,h); d.getContext('2d').drawImage(c,0,0,w,h); c=d;
  }
  const t=new THREE.CanvasTexture(c);
  t.colorSpace=THREE.SRGBColorSpace;
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.repeat.set(rx,ry);
  t.anisotropy=4;
  return t;
}
function noiseFill(g,W,H,base,amt){
  g.fillStyle=base; g.fillRect(0,0,W,H);
  for(let i=0;i<900;i++){
    g.fillStyle='rgba(0,0,0,'+(Math.random()*amt).toFixed(3)+')';
    g.fillRect(Math.random()*W,Math.random()*H,Math.random()*6+1,Math.random()*6+1);
  }
  for(let i=0;i<400;i++){
    g.fillStyle='rgba(255,255,255,'+(Math.random()*amt*0.8).toFixed(3)+')';
    g.fillRect(Math.random()*W,Math.random()*H,Math.random()*5+1,Math.random()*5+1);
  }
}

function makeFacade(base,trim,cols,rows){
  const W=512,H=512,c=cv(W,H),g=c.getContext('2d');
  const e=cv(W,H),ge=e.getContext('2d');
  ge.fillStyle='#000'; ge.fillRect(0,0,W,H);
  g.fillStyle=base; g.fillRect(0,0,W,H);
  for(let i=0;i<150;i++){
    g.fillStyle='rgba(0,0,0,'+(Math.random()*0.05).toFixed(3)+')';
    g.fillRect(rnd(0,W),rnd(0,H),rnd(4,30),rnd(30,200));
  }
  const cw=W/cols, ch=H/rows;
  for(let r=0;r<rows;r++){
    g.fillStyle='rgba(0,0,0,0.07)'; g.fillRect(0,r*ch,W,2);
    for(let i=0;i<cols;i++){
      const x=i*cw+cw*0.18, y=r*ch+ch*0.18, w=cw*0.62, h=ch*0.52;
      const lit=Math.random()<0.16;
      g.fillStyle=trim; g.fillRect(x-3,y-3,w+6,h+6);
      const gr=g.createLinearGradient(x,y,x+w,y+h);
      if(lit){ gr.addColorStop(0,'#ffe9b0'); gr.addColorStop(1,'#ffc766'); }
      else { gr.addColorStop(0,'#22303c'); gr.addColorStop(1,'#3d4c5a'); }
      g.fillStyle=gr; g.fillRect(x,y,w,h);
      if(!lit){
        g.fillStyle='rgba(255,255,255,0.10)';
        g.beginPath(); g.moveTo(x,y+h); g.lineTo(x+w*0.5,y); g.lineTo(x+w*0.78,y); g.lineTo(x+w*0.28,y+h); g.closePath(); g.fill();
      }
      if(Math.random()<0.3){ g.fillStyle='rgba(0,0,0,0.30)'; g.fillRect(x-3,y+h*0.45,w+6,2.5); }
      if(lit){ ge.fillStyle='rgba(255,208,130,'+(0.7+Math.random()*0.3).toFixed(2)+')'; ge.fillRect(x,y,w,h); }
    }
  }
  return {map:tex(c), emi:tex(e)};
}
const FACADES=[
  makeFacade('#d8c3a3','#b9a184',4,6),
  makeFacade('#c9a67b','#a8875f',4,7),
  makeFacade('#e6d7bf','#cbb99c',3,5),
  makeFacade('#b98f6b','#9a7350',5,8),
  makeFacade('#cfc6b4','#a9a08d',4,6),
  makeFacade('#a8b6b0','#8d9c96',4,6),
  makeFacade('#e0c9a6','#bfa47d',6,9)
];
const PHOTO_FACADES=[
  ['concrete_tile_facade',0xd8c9b2],
  ['concrete_tile_facade',0xd9c3a6],
  ['concrete_tile_facade',0xe6d6bd],
  ['concrete_tile_facade',0xdcc7a6],
  ['concrete_tile_facade',0xcbb9a2],
  ['concrete_tile_facade',0xc2cfc9],
  ['concrete_tile_facade',0xe9d9b8]
];
const facadeMats=PHOTO_FACADES.map(function(f,i){
  const pm=photoMat(f[0],1,1,f[1],0.92,0.02);
  if(pm){ pm.emissiveMap=FACADES[i].emi; pm.emissive=new THREE.Color(0xffffff); pm.emissiveIntensity=0; return pm; }
  return new THREE.MeshStandardMaterial({map:FACADES[i].map,emissiveMap:FACADES[i].emi,
    emissive:0xffffff,emissiveIntensity:0,roughness:0.93,metalness:0.02});
});

function asphaltTex(){
  const W=512,H=512,c=cv(W,H),g=c.getContext('2d');
  noiseFill(g,W,H,'#56575c',0.18);
  return c;
}
const asphaltMat=photoMat('asphalt_02',150,2.4,0xdfe0e2,0.82,0.05)||new THREE.MeshStandardMaterial({map:tex(asphaltTex(),120,8),roughness:0.9,metalness:0.0,color:0xf2f2f2});

function pavingTex(){
  const W=256,H=256,c=cv(W,H),g=c.getContext('2d');
  noiseFill(g,W,H,'#b9b3a6',0.12);
  g.strokeStyle='rgba(90,86,78,0.55)'; g.lineWidth=2;
  for(let i=0;i<=4;i++){ g.beginPath(); g.moveTo(0,i*64); g.lineTo(W,i*64); g.stroke(); }
  for(let i=0;i<=4;i++){ g.beginPath(); g.moveTo(i*64,0); g.lineTo(i*64,H); g.stroke(); }
  return c;
}
const pavingMat=photoMat('rectangular_paving',60,2.2,0xd8d2c6,0.88,0.02)||new THREE.MeshStandardMaterial({map:tex(pavingTex(),90,3),roughness:0.9,metalness:0.0,color:0xb4ae9f});

function sandTex(){
  const W=256,H=256,c=cv(W,H),g=c.getContext('2d');
  noiseFill(g,W,H,'#cbb28b',0.10);
  return c;
}
const sandMat=new THREE.MeshStandardMaterial({map:tex(sandTex(),200,200),roughness:1,metalness:0,color:0xd8c5a1});

/* ================= world constants ================= */
const ROAD_HALF=9, WALK_OUT=13, STREET_LEN=210;
const CROSS_X=-72, CROSS_HALF=9;
const colliders=[];      // {x0,x1,z0,z1}
function addCol(x0,x1,z0,z1){ colliders.push({x0:Math.min(x0,x1),x1:Math.max(x0,x1),z0:Math.min(z0,z1),z1:Math.max(z0,z1)}); }

const world=new THREE.Group();
scene.add(world);

/* ground */
const ground=new THREE.Mesh(new THREE.PlaneGeometry(5000,5000), sandMat);
ground.name='ground'; ground.rotation.x=-Math.PI/2; ground.position.y=-0.25; ground.receiveShadow=true;
world.add(ground);

/* main road */
const road=new THREE.Mesh(new THREE.PlaneGeometry(1400,ROAD_HALF*2), asphaltMat);
road.name='road'; road.rotation.x=-Math.PI/2; road.position.y=0.06; road.receiveShadow=true;
world.add(road);

/* cross road */
const cross=new THREE.Mesh(new THREE.PlaneGeometry(CROSS_HALF*2,340), asphaltMat);
cross.rotation.x=-Math.PI/2; cross.position.set(CROSS_X,0.065,0); cross.receiveShadow=true;
world.add(cross);

/* sidewalks */
function sidewalk(x,z,w,d){
  const m=new THREE.Mesh(new THREE.BoxGeometry(w,0.26,d), pavingMat);
  m.position.set(x,0.13,z); m.receiveShadow=true;
  world.add(m);
  return m;
}
sidewalk(0, 11, 1400, 4);
sidewalk(0,-11, 1400, 4);
sidewalk(CROSS_X-11, 0, 4, 340);
sidewalk(CROSS_X+11, 0, 4, 340);

/* lane markings */
{
  const dashMat=new THREE.MeshStandardMaterial({color:0xf0efe6,roughness:0.8,emissive:0x222222,emissiveIntensity:0.15});
  const dashGeo=new THREE.BoxGeometry(3.2,0.02,0.16);
  const count=Math.floor(900/9);
  const inst=new THREE.InstancedMesh(dashGeo,dashMat,count);
  const m4=new THREE.Matrix4();
  for(let i=0;i<count;i++){ m4.makeTranslation(-450+i*9+4,0.08,0); inst.setMatrixAt(i,m4); }
  world.add(inst);
  const edgeMat=new THREE.MeshStandardMaterial({color:0xdad8cc,roughness:0.85});
  [-8.4,8.4].forEach(z=>{
    const l=new THREE.Mesh(new THREE.BoxGeometry(1400,0.02,0.14),edgeMat);
    l.position.set(0,0.08,z); world.add(l);
  });
  const cwMat=new THREE.MeshStandardMaterial({color:0xe8e6da,roughness:0.9});
  for(let i=0;i<8;i++){
    const s=new THREE.Mesh(new THREE.BoxGeometry(0.55,0.02,16),cwMat);
    s.position.set(CROSS_X-11.5+i*1.05,0.085,0); world.add(s);
  }
}

/* building helper */
function scaleBoxUV(geo,sx,sy,sz,tile=4){
  const uv=geo.attributes.uv;
  const f=[[sz,sy],[sz,sy],[sx,sz],[sx,sz],[sx,sy],[sx,sy]];
  for(let i=0;i<6;i++){
    const u=f[i][0], v=f[i][1];
    for(let k=0;k<4;k++){
      const idx=i*4+k;
      uv.setXY(idx, uv.getX(idx)*(u/tile), uv.getY(idx)*(v/tile));
    }
  }
  uv.needsUpdate=true;
}
const roofMat=new THREE.MeshStandardMaterial({color:0xb8ad97,roughness:0.95});
const darkGlassMat=new THREE.MeshStandardMaterial({color:0x241d16,roughness:0.12,metalness:0.0,emissive:0xffc07a,emissiveIntensity:0.5});
const metalMat=new THREE.MeshStandardMaterial({color:0x8a8f96,roughness:0.5,metalness:0.7});

const balconyMat=new THREE.MeshStandardMaterial({color:0xd9d2c4,roughness:0.9});
const railMat=new THREE.MeshStandardMaterial({color:0x8b939c,roughness:0.62,metalness:0.3});
const acMat=new THREE.MeshStandardMaterial({color:0xe8e8e4,roughness:0.55,metalness:0.35});
const acFanMat=new THREE.MeshStandardMaterial({color:0x2b2f33,roughness:0.7});
function balconies(x,z,w,d,h){
  const dir=(z>0)?-1:1;
  const faceZ=z+dir*(d/2);
  const floors=Math.min(Math.floor((h-4.2)/3.1),5);
  if(floors<1) return;
  const perFloor=Math.max(1,Math.floor(w/4.2));
  for(let f=0;f<floors;f++){
    const y=3.4+f*3.1;
    for(let i=0;i<perFloor;i++){
      const bx=x-w/2+(i+0.5)*(w/perFloor);
      const slab=new THREE.Mesh(new THREE.BoxGeometry(2.5,0.14,0.95),balconyMat);
      slab.position.set(bx,y,faceZ+dir*0.47);
      slab.castShadow=true; slab.receiveShadow=true; world.add(slab);
      const rail=new THREE.Mesh(new THREE.BoxGeometry(2.5,0.62,0.06),railMat);
      rail.position.set(bx,y+0.4,faceZ+dir*0.92); world.add(rail);
      if(PERF.on) continue;   /* skip the little side panels, AC units and flower pots */
      for(const sx of [-1,1]){
        const side=new THREE.Mesh(new THREE.BoxGeometry(0.06,0.62,0.95),railMat);
        side.position.set(bx+sx*1.22,y+0.4,faceZ+dir*0.47); world.add(side);
      }
      if(Math.random()<0.62){
        const ac=new THREE.Mesh(new THREE.BoxGeometry(0.78,0.5,0.42),acMat);
        ac.position.set(bx+(Math.random()<0.5?-1:1)*0.8,y+0.34,faceZ+dir*0.24);
        ac.castShadow=true; world.add(ac);
        const fan=new THREE.Mesh(new THREE.CylinderGeometry(0.17,0.17,0.04,10),acFanMat);
        fan.rotation.x=Math.PI/2;
        fan.position.set(ac.position.x,y+0.34,faceZ+dir*0.46);
        world.add(fan);
      }
      if(Math.random()<0.35){
        const pot=new THREE.Mesh(new THREE.CylinderGeometry(0.16,0.13,0.24,8),new THREE.MeshStandardMaterial({color:0xa8613c,roughness:0.9}));
        pot.position.set(bx+(Math.random()<0.5?-0.9:0.9),y+0.24,faceZ+dir*0.5);
        world.add(pot);
      }
    }
  }
}
function building(x,z,w,d,h,variant){
  const geo=new THREE.BoxGeometry(w,h,d);
  scaleBoxUV(geo,w,h,d);
  // tall towers get the lightest, most reliable facade (dark shared variants read black up close)
  const m=new THREE.Mesh(geo,facadeMats[h>=22?2:variant]);
  m.position.set(x,h/2,z);
  m.castShadow=true; m.receiveShadow=true;
  world.add(m);
  const p=new THREE.Mesh(new THREE.BoxGeometry(w+0.35,0.6,d+0.35),roofMat);
  p.position.set(x,h+0.15,z); p.castShadow=true; world.add(p);
  addCol(x-w/2,x+w/2,z-d/2,z+d/2);
  balconies(x,z,w,d,h);
  return m;
}

/* signs */
const signTexts=[['مطعم الشرق','#0e3b2e','#f3d98b'],['كافيه النيل','#111827','#7dd3fc'],
  ['بقالة الأمانة','#7c1d1d','#ffe9b0'],['صيدلية العافية','#0b5138','#ffffff'],
  ['عصائر فريش','#c2410c','#fff7ed'],['مكتبة الأندلس','#1e3a8a','#fde68a'],
  ['حلواني الأصيل','#831843','#ffe4e6'],['ورشة النور','#374151','#fbbf24']];
const signCache={};
function signTexture(text,bg,fg){
  const key=text+bg+fg;
  if(signCache[key]) return signCache[key];
  const W=512,H=128,c=cv(W,H),g=c.getContext('2d');
  g.fillStyle=bg; g.fillRect(0,0,W,H);
  g.strokeStyle=fg; g.lineWidth=6; g.strokeRect(7,7,W-14,H-14);
  g.fillStyle=fg; g.textAlign='center'; g.textBaseline='middle';
  g.font='900 62px Cairo, Tahoma, sans-serif';
  g.fillText(text,W/2,H/2+4);
  const t=tex(c); signCache[key]=t; return t;
}
const awningMats=[];
(function(){
  for(const [a,b] of [['#c8102e','#f5f0e6'],['#0e7c5a','#f5f0e6'],['#1e5aa8','#f5f0e6'],['#e08a1e','#f5f0e6']]){
    const W=128,H=128,c=cv(W,H),g=c.getContext('2d');
    for(let i=0;i<8;i++){ g.fillStyle=(i%2)?a:b; g.fillRect(i*16,0,16,H); }
    awningMats.push(new THREE.MeshStandardMaterial({map:tex(c,3,1),roughness:0.85,side:THREE.DoubleSide}));
  }
})();

function shopFront(x,z,w,signIdx,awningIdx){
  const g=new THREE.Group();
  const glass=new THREE.Mesh(new THREE.BoxGeometry(w-0.8,3.0,0.16),darkGlassMat);
  glass.position.set(0,1.6,0); g.add(glass);
  const frameMat=new THREE.MeshStandardMaterial({color:0xe8e2d4,roughness:0.6,metalness:0.2});
  const nDiv=Math.max(2,Math.round(w/2.4));
  for(let i=0;i<=nDiv;i++){
    const bar=new THREE.Mesh(new THREE.BoxGeometry(0.12,3.0,0.22),frameMat);
    bar.position.set(-(w-0.8)/2+i*((w-0.8)/nDiv),1.6,0.02); g.add(bar);
  }
  const sill=new THREE.Mesh(new THREE.BoxGeometry(w-0.7,0.16,0.3),frameMat);
  sill.position.set(0,3.06,0.02); g.add(sill);
  const base=new THREE.Mesh(new THREE.BoxGeometry(w-0.7,0.42,0.3),new THREE.MeshStandardMaterial({color:0x6d6558,roughness:0.9}));
  base.position.set(0,0.2,0.02); g.add(base);
  const aw=new THREE.Mesh(new THREE.BoxGeometry(w-0.4,0.14,1.9),awningMats[awningIdx%awningMats.length]);
  aw.position.set(0,3.5,0.85); aw.rotation.x=-0.22; aw.castShadow=true; g.add(aw);
  const [txt,bg,fg]=signTexts[signIdx%signTexts.length];
  const sm=new THREE.MeshBasicMaterial({map:signTexture(txt,bg,fg)});
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(w-0.5,1.5),sm);
  sign.position.set(0,4.5,0.14); g.add(sign);
  g.position.set(x,0,z);
  world.add(g);
  return g;
}

/* real point lights for the nearest lamps (pool, recycled each frame) */

/* perf mode keeps fewer of them: every point light costs every fragment on a weak GPU */
/* tier 2 keeps no street point lights at all: the glow sprites still read as lit lamps,
   and every light saved is fragment work saved on every material in the scene */
for(let i=0;i<(PERF.level>=2?0:(PERF.on?8:14));i++){
  const pl=new THREE.PointLight(0xffc98a,0,40,2);
  pl.position.set(0,-60,0);
  scene.add(pl); streetLights.push(pl);
}
let lastLampX=1e9, lastLampZ=1e9, lastNight=-1;
function updateStreetLights(px,pz){
  if(nightF<0.04){ for(const l of streetLights) l.intensity=0; return; }
  /* this used to allocate and sort a 26-entry array every single frame */
  const ddx=px-lastLampX, ddz=pz-lastLampZ;
  if(ddx*ddx+ddz*ddz<9 && Math.abs(nightF-lastNight)<0.03) return;
  lastLampX=px; lastLampZ=pz; lastNight=nightF;
  const arr=lampPos.map(function(p){ const dx=p.x-px, dz=p.z-pz; return {p:p,d:dx*dx+dz*dz}; });
  arr.sort(function(a,b){ return a.d-b.d; });
  for(let i=0;i<streetLights.length;i++){
    const l=streetLights[i];
    if(i<arr.length && arr[i].d<44*44){
      l.position.set(arr[i].p.x,5.85,arr[i].p.z);
      l.intensity=nightF*60;
    } else l.intensity=0;
  }
}

/* buildings along the street */
const roofProps=new THREE.Group(); world.add(roofProps);
function roofClutter(x,z,w,d,h){
  /* rooftops are never seen from the street: in perf mode they cost nothing */
  if(PERF.on) return;
  if(Math.random()<0.7){
    const tank=new THREE.Mesh(new THREE.CylinderGeometry(0.55,0.55,1.1,10),new THREE.MeshStandardMaterial({color:0xdcdcdc,roughness:0.7}));
    tank.position.set(x+rnd(-w*0.3,w*0.3),h+1.1,z+rnd(-d*0.3,d*0.3)); tank.castShadow=true; roofProps.add(tank);
  }
  if(Math.random()<0.5){
    const dish=new THREE.Mesh(new THREE.SphereGeometry(0.45,10,6,0,Math.PI*2,0,Math.PI*0.5),new THREE.MeshStandardMaterial({color:0xdedede,roughness:0.6,side:THREE.DoubleSide}));
    dish.position.set(x+rnd(-w*0.35,w*0.35),h+0.8,z+rnd(-d*0.35,d*0.35));
    dish.rotation.set(rnd(1.2,2.0),rnd(0,6),0); roofProps.add(dish);
  }
  if(Math.random()<0.35){
    const ac=new THREE.Mesh(new THREE.BoxGeometry(0.9,0.6,0.7),new THREE.MeshStandardMaterial({color:0xcfcfc4,roughness:0.8}));
    ac.position.set(x+rnd(-w*0.3,w*0.3),h+0.45,z+rnd(-d*0.3,d*0.3)); ac.castShadow=true; roofProps.add(ac);
  }
}

const SHOP={x0:19,x1:34,z0:13,z1:26,h:9};
(function buildStreet(){
  let signIdx=0, awnIdx=0;
  for(const side of [1,-1]){
    let x=-STREET_LEN+6;
    while(x<STREET_LEN-6){
      const w=rnd(9,16), d=rnd(11,16), h=rnd(9,30);
      const cx=x+w/2;
      const cz = side>0 ? WALK_OUT+d/2 : -WALK_OUT-d/2;
      const inCross = Math.abs(cx-CROSS_X) < (w/2+CROSS_HALF+3);
      const inShop = side>0 && (x < SHOP.x1+1 && x+w > SHOP.x0-1);
      if(!inCross && !inShop){
        building(cx,cz,w,d,h,rndi(0,FACADES.length-1));
        roofClutter(cx,cz,w,d,h);
        if(Math.random()<0.75) shopFront(cx, side>0? WALK_OUT+0.05 : -WALK_OUT-0.05, w-1.2, signIdx++, awnIdx++);
        if(Math.random()<0.5){
          const bw=rnd(10,20), bh=rnd(16,38);
          const bz = side>0 ? cz+d/2+8+bw/2 : cz-d/2-8-bw/2;
          const b=new THREE.Mesh(new THREE.BoxGeometry(bw,bh,bw),facadeMats[bh>=22?2:rndi(0,FACADES.length-1)]);
          b.position.set(cx+rnd(-6,6),bh/2,bz); b.castShadow=true; world.add(b);
        }
      }
      x += w + rnd(0.6,2.2);
    }
  }
  /* infill the empty lot between the shop's east wall (x=34) and the next building (x~40.7) */
  (function(){
    const w=6.6, d=13, h=8.5, cx=37.4, cz=WALK_OUT+d/2;
    building(cx,cz,w,d,h,rndi(0,FACADES.length-1));
    roofClutter(cx,cz,w,d,h);
    shopFront(cx,WALK_OUT+0.05,w-1.0,signIdx++,awnIdx++);
  })();
})();


/* billboards & shop ads */
const adDefs=[['نور موبايلات','#0b3d91','#ffd54a','أحدث الأجهزة'],['مياه نقية','#0e7490','#ffffff','من القلب'],
  ['أحمد للملابس','#7c1d1d','#ffe9b0','أزياء رجالي'],['بوفيه الأمانة','#14532d','#fde68a','أكل بيتي'],
  ['نت سريع','#4c1d95','#e9d5ff','سرعة لحد بيتك'],['شاورما الشام','#b91c1c','#fff7ed','طعم مش هتنساه']];
function adTexture(title,bg,fg,sub){
  const W=512,H=256,c=cv(W,H),g=c.getContext('2d');
  const gr=g.createLinearGradient(0,0,W,H);
  gr.addColorStop(0,bg); gr.addColorStop(1,'#0b0b0b');
  g.fillStyle=gr; g.fillRect(0,0,W,H);
  g.fillStyle=fg; g.textAlign='center'; g.textBaseline='middle';
  g.font='900 76px Cairo, Tahoma, sans-serif';
  g.fillText(title,W/2,H*0.42);
  g.font='700 34px Cairo, Tahoma, sans-serif';
  g.globalAlpha=0.85; g.fillText(sub,W/2,H*0.72); g.globalAlpha=1;
  g.strokeStyle=fg; g.lineWidth=6; g.strokeRect(10,10,W-20,H-20);
  return tex(c);
}
const adMats=adDefs.map(function(a){ return new THREE.MeshBasicMaterial({map:adTexture(a[0],a[1],a[2],a[3])}); });
function billboard(x,y,z,w,h,idx,faceNeg){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),adMats[idx%adMats.length]);
  m.position.set(x,y,z);
  m.rotation.y=faceNeg?Math.PI:0;
  world.add(m);
  const frame=new THREE.Mesh(new THREE.BoxGeometry(w+0.2,h+0.2,0.12),new THREE.MeshStandardMaterial({color:0x2a2a2a,roughness:0.8}));
  frame.position.set(x,y,z+(faceNeg?0.1:-0.1));
  world.add(frame);
  return m;
}
(function ads(){
  let i=0;
  for(let x=-170;x<190;x+=47){
    billboard(x,8.4,13.06,7.2,3.2,i++,true);
    billboard(x+22,9.6,-13.06,7.2,3.2,i++,false);
  }
})();

/* the shop's name lives on the shop: the old banner strung across the street read as a
   sign floating in the middle of the road, so it is gone (see the facade mural in the shop build) */
/* street props */
function vegCart(x,z){
  const g=new THREE.Group();
  const base=new THREE.Mesh(new THREE.BoxGeometry(2.0,0.35,1.0),new THREE.MeshStandardMaterial({color:0x8a5a2b,roughness:0.9}));
  base.position.y=0.85; base.castShadow=true; g.add(base);
  const cols=[0x2f9e44,0xd9480f,0xf0c419,0x9c1f1f];
  for(let i=0;i<4;i++){
    const p=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.3,0.8),new THREE.MeshStandardMaterial({color:cols[i],roughness:0.8}));
    p.position.set(-0.7+i*0.47,1.18,0); g.add(p);
  }
  const canopy=new THREE.Mesh(new THREE.ConeGeometry(1.6,0.6,8),new THREE.MeshStandardMaterial({color:0xd94a3a,roughness:0.85}));
  canopy.position.y=2.4; g.add(canopy);
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,1.2,6),metalMat);
  pole.position.y=1.8; g.add(pole);
  for(const sx of [-0.7,0.7]){
    const w=new THREE.Mesh(new THREE.CylinderGeometry(0.26,0.26,0.1,10),new THREE.MeshStandardMaterial({color:0x151515,roughness:0.95}));
    w.rotation.z=Math.PI/2; w.position.set(sx,0.3,0.45); g.add(w);
  }
  g.position.set(x,0.26,z); world.add(g);
}
vegCart(-16,11.2); vegCart(52,-11.2);
function bin(x,z){
  const b=new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.3,0.95,10),new THREE.MeshStandardMaterial({color:0x2f5d3a,roughness:0.8}));
  b.position.set(x,0.74,z); b.castShadow=true; world.add(b);
}
bin(2,11.4); bin(-46,11.4); bin(38,-11.4); bin(-96,-11.4);
for(const p of [[-24,11.2],[24,11.2],[-84,-11.2]]){
  const cone=new THREE.Mesh(new THREE.ConeGeometry(0.28,0.7,8),new THREE.MeshStandardMaterial({color:0xe2621b,roughness:0.7}));
  cone.position.set(p[0],0.6,p[1]); world.add(cone);
}

/* palms */
const trunkMat=new THREE.MeshStandardMaterial({color:0x7a5c3a,roughness:0.95});
const frondMat=new THREE.MeshStandardMaterial({color:0x2f7d32,roughness:0.85,flatShading:true});
function palm(x,z,s=1){
  if(G.palm){
    const f=fitModel(G.palm,{height:rnd(5.6,7.2)*s});
    f.group.position.set(x,0,z);
    f.group.rotation.y=rnd(0,6.28);
    world.add(f.group);
    return f.group;
  }
  const g=new THREE.Group();
  const h=rnd(5,7)*s;
  const tr=new THREE.Mesh(new THREE.CylinderGeometry(0.16*s,0.3*s,h,7),trunkMat);
  tr.position.y=h/2; tr.castShadow=true; g.add(tr);
  for(let i=0;i<8;i++){
    const f=new THREE.Mesh(new THREE.ConeGeometry(0.42*s,3.4*s,4),frondMat);
    f.scale.set(1,1,0.35);
    f.position.y=h;
    f.rotation.y=(i/8)*Math.PI*2;
    f.rotation.x=Math.PI*0.42;
    f.translateY(1.3*s);
    g.add(f);
  }
  g.position.set(x,0,z);
  world.add(g);
  return g;
}
for(let x=-190;x<200;x+=26){
  if(Math.abs(x-CROSS_X)<14) continue;
  if(x>SHOP.x0-3 && x<SHOP.x1+3) continue;
  palm(x+rnd(-2,2), 10.6);
  palm(x+rnd(-2,2),-10.6);
}

/* street lamps */
const lampHeadMat=new THREE.MeshStandardMaterial({color:0x2a2a2a,emissive:0xffd9a0,emissiveIntensity:0,roughness:0.6});
const glowTex=(function(){
  const S=128,c=cv(S,S),g=c.getContext('2d');
  const gr=g.createRadialGradient(S/2,S/2,0,S/2,S/2,S/2);
  gr.addColorStop(0,'rgba(255,220,160,0.95)');
  gr.addColorStop(0.4,'rgba(255,200,120,0.35)');
  gr.addColorStop(1,'rgba(255,190,110,0)');
  g.fillStyle=gr; g.fillRect(0,0,S,S);
  return new THREE.CanvasTexture(c);
})();
const steamTex=(function(){
  const S=128,c=cv(S,S),g=c.getContext('2d');
  const gr=g.createRadialGradient(S/2,S/2,0,S/2,S/2,S/2);
  gr.addColorStop(0,'rgba(255,255,255,0.85)');
  gr.addColorStop(0.45,'rgba(250,250,250,0.28)');
  gr.addColorStop(1,'rgba(240,240,240,0)');
  g.fillStyle=gr; g.fillRect(0,0,S,S);
  return new THREE.CanvasTexture(c);
})();
const steamPuffs=[];
const lampGlows=[];
const lampPools=[];

function lamp(x,z,flip){
  const g=new THREE.Group();
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.13,6.4,8),metalMat);
  pole.position.y=3.2; pole.castShadow=true; g.add(pole);
  const arm=new THREE.Mesh(new THREE.BoxGeometry(1.5,0.1,0.1),metalMat);
  arm.position.set(0.75*flip,6.3,0); g.add(arm);
  const head=new THREE.Mesh(new THREE.BoxGeometry(0.7,0.18,0.32),lampHeadMat);
  head.position.set(1.45*flip,6.15,0); g.add(head);
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:0}));
  sp.scale.set(6,6,1); sp.position.set(1.45*flip,6.0,0);
  g.add(sp); lampGlows.push(sp);
  const pool=new THREE.Mesh(new THREE.PlaneGeometry(11,11),new THREE.MeshBasicMaterial({map:glowTex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:0}));
  pool.rotation.x=-Math.PI/2; pool.position.set(1.45*flip,0.1,0);
  g.add(pool); lampPools.push(pool);
  g.position.set(x,0,z);
  world.add(g);
  lampPos.push({x:x+1.45*flip,z:z});
  return g;
}
for(let x=-180;x<200;x+=30){
  if(Math.abs(x-CROSS_X)<12) continue;
  lamp(x, 12.2, -1);
  lamp(x+15,-12.2, 1);
}
/* far halves of the street: an extra lamp between the regular ones so the road stays lit */
for(let x=-180;x<200;x+=30){
  if(Math.abs(x)<62) continue;
  if(Math.abs(x-CROSS_X)<12) continue;
  lamp(x+7, 12.2, -1);
  lamp(x+22,-12.2, 1);
}

/* kiosks & stalls */
function kiosk(x,z){
  const g=new THREE.Group();
  const body=new THREE.Mesh(new THREE.BoxGeometry(1.6,1.9,1.2),new THREE.MeshStandardMaterial({color:0x2b6cb0,roughness:0.8}));
  body.position.y=0.95; body.castShadow=true; g.add(body);
  const roof=new THREE.Mesh(new THREE.BoxGeometry(2.0,0.12,1.5),new THREE.MeshStandardMaterial({color:0xe2e8f0,roughness:0.7}));
  roof.position.y=2.0; g.add(roof);
  const um=new THREE.Mesh(new THREE.ConeGeometry(1.6,0.7,10),new THREE.MeshStandardMaterial({color:pick([0xd94a3a,0xe0a92b,0x2f9e6f]),roughness:0.85}));
  um.position.y=2.7; um.castShadow=true; g.add(um);
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,1.2,6),metalMat);
  pole.position.y=2.2; g.add(pole);
  g.position.set(x,0.26,z);
  world.add(g);
}
kiosk(-30,11.4); kiosk(6,11.6); kiosk(-120,-11.5); kiosk(60,-11.4);

/* café tables */
function cafe(x,z){
  const g=new THREE.Group();
  for(let i=0;i<3;i++){
    const t=new THREE.Mesh(new THREE.CylinderGeometry(0.45,0.45,0.06,10),new THREE.MeshStandardMaterial({color:0x4a4a4a,roughness:0.6}));
    t.position.set(i*1.8,0.75,0); g.add(t);
    const leg=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,0.75,6),metalMat);
    leg.position.set(i*1.8,0.38,0); g.add(leg);
    for(const s of [-0.7,0.7]){
      const ch=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.34,0.42),new THREE.MeshStandardMaterial({color:0x8a5a2b,roughness:0.85}));
      ch.position.set(i*1.8+s,0.33,0.55); g.add(ch);
    }
  }
  g.position.set(x,0.26,z);
  world.add(g);
}
cafe(-8,11.9); cafe(44,11.9);

/* فول وطعمية cart */
function foalCart(x,z){
  const g=new THREE.Group();
  const wood=new THREE.MeshStandardMaterial({color:0x8a5a2b,roughness:0.85});
  const steel=new THREE.MeshStandardMaterial({color:0xb9bec6,metalness:0.85,roughness:0.3});
  const body=new THREE.Mesh(new THREE.BoxGeometry(1.7,0.8,0.95),wood);
  body.position.y=0.75; body.castShadow=true; g.add(body);
  const top=new THREE.Mesh(new THREE.BoxGeometry(1.8,0.07,1.02),steel);
  top.position.y=1.18; g.add(top);
  for(const dx of [-0.62,0.62]){
    const w=new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.34,0.08,14),new THREE.MeshStandardMaterial({color:0x2b2b2b,roughness:0.8}));
    w.rotation.z=Math.PI/2; w.position.set(dx,0.34,0); g.add(w);
  }
  const pot=new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.30,0.42,16),new THREE.MeshStandardMaterial({color:0x9aa0a6,metalness:0.55,roughness:0.45}));
  pot.position.set(-0.35,1.42,0); g.add(pot);
  const lid=new THREE.Mesh(new THREE.SphereGeometry(0.34,14,10,0,Math.PI*2,0,Math.PI*0.5),new THREE.MeshStandardMaterial({color:0xa9aeb4,metalness:0.6,roughness:0.42}));
  lid.position.set(-0.35,1.60,0); lid.scale.set(1,0.45,1); g.add(lid);
  const pot2=new THREE.Mesh(new THREE.CylinderGeometry(0.26,0.23,0.34,14),new THREE.MeshStandardMaterial({color:0xb0b5bb,metalness:0.6,roughness:0.42}));
  pot2.position.set(0.45,1.38,0.05); g.add(pot2);
  const basket=new THREE.Mesh(new THREE.CylinderGeometry(0.26,0.22,0.18,12),new THREE.MeshStandardMaterial({color:0xd9b46a,roughness:0.9}));
  basket.position.set(0.45,1.3,-0.28); g.add(basket);
  const bread=new THREE.Mesh(new THREE.SphereGeometry(0.2,10,8),new THREE.MeshStandardMaterial({color:0xe8d3a0,roughness:0.9}));
  bread.scale.set(1,0.5,1); bread.position.set(0.45,1.40,-0.28); g.add(bread);
  for(let i=0;i<3;i++){
    const loaf=new THREE.Mesh(new THREE.SphereGeometry(0.17,10,8),new THREE.MeshStandardMaterial({color:0xe0c48e,roughness:0.95}));
    loaf.scale.set(1,0.42,1); loaf.position.set(0.45+(i-1)*0.03,1.46+i*0.055,-0.28+(i-1)*0.04);
    loaf.rotation.y=i*0.7; g.add(loaf);
  }
  // canopy
  for(const dx of [-0.85,0.85]) for(const dz of [-0.5,0.5]){
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.03,2.3,6),steel);
    pole.position.set(dx,1.15,dz); g.add(pole);
  }
  const can=new THREE.Mesh(new THREE.BoxGeometry(2.0,0.05,1.3),new THREE.MeshStandardMaterial({color:0xc0392b,roughness:0.9}));
  can.position.y=2.32; can.castShadow=true; g.add(can);
  const canStripe=new THREE.Mesh(new THREE.BoxGeometry(2.0,0.05,0.34),new THREE.MeshStandardMaterial({color:0xf2efe6,roughness:0.9}));
  canStripe.position.set(0,2.35,0.28); g.add(canStripe);
  // sign
  const sc=cv(512,160), sg=sc.getContext('2d');
  sg.fillStyle='#fffdf3'; sg.fillRect(0,0,512,160);
  sg.strokeStyle='#a30d18'; sg.lineWidth=8; sg.strokeRect(6,6,500,148);
  sg.fillStyle='#a30d18'; sg.textAlign='center'; sg.textBaseline='middle';
  sg.font='900 74px Cairo, Tahoma, sans-serif'; sg.fillText('فول وطعمية',256,60);
  sg.font='700 40px Cairo, Tahoma, sans-serif'; sg.fillText('فطار مصري',256,120);
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(1.8,0.56),new THREE.MeshBasicMaterial({map:tex(sc)}));
  sign.position.set(0,2.12,0.68); sign.rotation.y=Math.PI; g.add(sign);
  for(const sp of [[-0.35,1.78,0],[0.45,1.66,0.05]]){
    const st=new THREE.Sprite(new THREE.SpriteMaterial({map:steamTex,transparent:true,depthWrite:false,opacity:0.45,color:0xeef2f4}));
    st.position.set(sp[0],sp[1],sp[2]); st.scale.set(0.85,1.1,1);
    g.add(st); steamPuffs.push({s:st,y0:sp[1],ph:Math.random()*6.28});
  }
  const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:0}));
  glow.scale.set(2.3,2.3,1); glow.position.set(0,1.62,0); g.add(glow); lampGlows.push(glow);
  const cl=new THREE.PointLight(0xffc07a,0,10,2); cl.position.set(0,1.62,0); g.add(cl); cartLights.push(cl);
  /* warm burner light under the pots: rims the steel edges and lights the vendor from below */
  const pl2=new THREE.PointLight(0xffab5e,0,4.4,2); pl2.position.set(-0.35,1.12,0.18); g.add(pl2); potLights.push(pl2);
  const fgl=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:0,color:0xffa95a}));
  fgl.scale.set(1.05,1.05,1); fgl.position.set(-0.35,1.10,0.16); g.add(fgl); potGlows.push(fgl);
  g.position.set(x,0.26,z);
  world.add(g);
  addCol(x-1.0,x+1.0,z-0.6,z+0.6);
  return g;
}
/* people sitting at the cafe tables.
   seat top is 0.76 world (cafe chair box top 0.50 + sidewalk 0.26), the model hip sits at local 0.86,
   so the group goes to y=-0.10 and the legs are rebuilt as thigh + shin + shoe (the standing legs are hidden). */
function sitPerson(x,z,rotY,opt){
  const p=makePerson(opt);
  p.group.position.set(x,-0.10,z);
  p.group.rotation.y=rotY;
  p.parts.lleg.visible=false; p.parts.rleg.visible=false;
  const mPants=new THREE.MeshStandardMaterial({color:opt.pants!==undefined?opt.pants:0x2f3b4a,roughness:0.9});
  const mShoe=new THREE.MeshStandardMaterial({color:0xf4f4f4,roughness:0.7});
  for(const sx of [-0.12,0.12]){
    const thigh=new THREE.Mesh(new THREE.BoxGeometry(0.17,0.17,0.56),mPants);
    thigh.position.set(sx,0.78,0.28); thigh.castShadow=true; p.group.add(thigh);
    const shin=new THREE.Mesh(new THREE.BoxGeometry(0.15,0.34,0.17),mPants);
    shin.position.set(sx,0.61,0.56); shin.castShadow=true; p.group.add(shin);
    const shoe=new THREE.Mesh(new THREE.BoxGeometry(0.18,0.1,0.3),mShoe);
    shoe.position.set(sx,0.41,0.62); p.group.add(shoe);
  }
  p.parts.larm.rotation.x=-1.10; p.parts.rarm.rotation.x=-1.15;
  p.parts.torso.rotation.y=0;
  world.add(p.group);
  return p;
}
(function seatCafe(){
  const seats=[[-8.7,0xf2f2f2],[-6.9,0x2d6cb5],[-5.1,0x8e44ad],
               [44.7,0x34495e],[46.5,0xc0392b]];
  const skins=[0xc98a5b,0xb57a4e,0xd9a06b];
  for(const st of seats) sitPerson(st[0],12.52,Math.PI,{shirt:st[1],pants:0x2f3b4a,skin:pick(skins)});
})();
const cart1=foalCart(15.4,11.2);
const cart2=foalCart(-52,-11.3);
(function(){
  const v=makePerson({shirt:0xf2f2f2,pants:0x2f3b4a,skin:0xb57a4e});
  v.group.position.set(16.4,0.26,10.7); v.group.rotation.y=-1.9;
  v.parts.larm.rotation.x=-0.5; v.parts.rarm.rotation.x=-0.35;
  world.add(v.group);
  window.__vendor=v;
  const q1=makePerson({shirt:0x16a085,pants:0x2f3b4a,skin:0xd9a06b});
  q1.group.position.set(13.9,0.26,10.45); q1.group.rotation.y=0.55;
  q1.parts.larm.rotation.x=-0.35; q1.parts.rarm.rotation.x=-0.2;
  world.add(q1.group);
  const q2=makePerson({shirt:0xd4a017,pants:0x1f1f22,skin:0x9c6b3f});
  q2.group.position.set(16.8,0.26,9.75); q2.group.rotation.y=-0.75;
  q2.parts.larm.rotation.x=-0.25;
  world.add(q2.group);
  const v2=makePerson({shirt:0x2d6cb5,pants:0x1f1f22,skin:0xc98a5b});
  v2.group.position.set(-53.1,0.26,-10.8); v2.group.rotation.y=1.3;
  v2.parts.larm.rotation.x=-0.45;
  world.add(v2.group);
})();


/* mosques with minarets on the skyline */
function mosque(x,z,scale){
  const g=new THREE.Group();
  const stone=new THREE.MeshStandardMaterial({color:0xd8cdb4,roughness:0.9});
  const green=new THREE.MeshStandardMaterial({color:0x2f6b52,roughness:0.6,metalness:0.2});
  const base=new THREE.Mesh(new THREE.BoxGeometry(16*scale,10*scale,12*scale),stone);
  base.position.y=5*scale; base.castShadow=true; g.add(base);
  const dome=new THREE.Mesh(new THREE.SphereGeometry(6*scale,18,12,0,Math.PI*2,0,Math.PI*0.5),green);
  dome.position.y=10*scale; dome.castShadow=true; g.add(dome);
  const drum=new THREE.Mesh(new THREE.CylinderGeometry(6*scale,6*scale,1.6*scale,18),stone);
  drum.position.y=10*scale; g.add(drum);
  for(const dx of [-8*scale,8*scale]){
    const t=new THREE.Mesh(new THREE.CylinderGeometry(1.1*scale,1.3*scale,20*scale,10),stone);
    t.position.set(dx,10*scale,0); t.castShadow=true; g.add(t);
    const balc=new THREE.Mesh(new THREE.CylinderGeometry(1.7*scale,1.7*scale,0.6*scale,10),stone);
    balc.position.set(dx,15*scale,0); g.add(balc);
    const cap=new THREE.Mesh(new THREE.ConeGeometry(1.3*scale,3.2*scale,10),green);
    cap.position.set(dx,21.5*scale,0); cap.castShadow=true; g.add(cap);
  }
  g.position.set(x,0,z);
  world.add(g);
  return g;
}
mosque(-72,25,1.05);
mosque(96,-36,1.15);

/* pyramids on the horizon */
function pyramidMesh(base,height){
  const hw=base/2;
  const A=[0,height,0];
  const c=[[-hw,0,-hw],[hw,0,-hw],[hw,0,hw],[-hw,0,hw]];
  const shades=[0xd0b085,0x9c7a52,0x7d5f3d,0xb59468];
  const verts=[],cols=[];
  for(let i=0;i<4;i++){
    const p1=c[i], p2=c[(i+1)%4];
    verts.push(A[0],A[1],A[2], p2[0],p2[1],p2[2], p1[0],p1[1],p1[2]);
    const col=new THREE.Color(shades[i]);
    for(let k=0;k<3;k++) cols.push(col.r,col.g,col.b);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));
  geo.computeVertexNormals();
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:0,flatShading:true,fog:false});
  return new THREE.Mesh(geo,mat);
}
(function pyramids(){
  const defs=[[545,-90,140,100],[452,140,96,68],[660,50,84,58]];
  for(const d of defs){
    const m=pyramidMesh(d[2],d[3]);
    m.position.set(d[0],0,d[1]);
    m.rotation.y=rnd(-0.35,0.35);
    world.add(m);
  }
  for(let i=0;i<26;i++){
    const w=rnd(14,34), h=rnd(12,40);
    const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,w*0.8),facadeMats[h>=22?2:rndi(0,FACADES.length-1)]);
    b.position.set(rnd(330,520),h/2,rnd(-260,220));
    world.add(b);
  }
})();

/* overpass bridge */
(function bridge(){
  const conc=new THREE.MeshStandardMaterial({color:0xb9b3a8,roughness:0.92});
  const deck=new THREE.Mesh(new THREE.BoxGeometry(13,0.9,150),conc);
  deck.position.set(120,7.6,0); deck.castShadow=true; deck.receiveShadow=true; world.add(deck);
  for(const z of [-26,26]){
    const pier=new THREE.Mesh(new THREE.BoxGeometry(3.2,7.4,2.4),conc);
    pier.position.set(120,3.7,z); pier.castShadow=true; world.add(pier);
  }
  const rail=new THREE.Mesh(new THREE.BoxGeometry(13.2,0.9,150),new THREE.MeshStandardMaterial({color:0xa9a49a,roughness:0.9}));
  rail.position.set(120,8.5,0); world.add(rail);
})();

/* traffic light */
const trafficLights=[];
function trafficLight(x,z){
  const g=new THREE.Group();
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.11,4.6,8),metalMat);
  pole.position.y=2.3; g.add(pole);
  const box=new THREE.Mesh(new THREE.BoxGeometry(0.34,1.0,0.3),new THREE.MeshStandardMaterial({color:0x1f2937,roughness:0.7}));
  box.position.set(0,4.4,0); g.add(box);
  const cols=[0xff3b30,0xffcc00,0x34c759];
  const lamps=[];
  cols.forEach((c,i)=>{
    const l=new THREE.Mesh(new THREE.SphereGeometry(0.11,8,6),new THREE.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:i===2?1.6:0.15}));
    l.position.set(0,4.75-i*0.32,0.18); g.add(l); lamps.push(l);
  });
  g.position.set(x,0.26,z); world.add(g);
  trafficLights.push({group:g,lamps:lamps});
}
trafficLight(CROSS_X+12,11.2); trafficLight(CROSS_X-12,-11.2);
/* the crossing lights actually work now: 0 green, 1 amber, 2 red */
let lightPhase=0, lightT=0;
function paintLights(){
  for(const L of trafficLights){
    L.lamps.forEach(function(l,i){
      const on=(lightPhase===0&&i===2)||(lightPhase===1&&i===1)||(lightPhase===2&&i===0);
      l.material.emissiveIntensity=on?1.7:0.1;
    });
  }
}
function updateLights(dt){
  lightT+=dt;
  const dur=lightPhase===0?10:(lightPhase===1?2.6:13);
  if(lightT>=dur){ lightT=0; lightPhase=(lightPhase+1)%3; paintLights(); }
}
paintLights();

/* ================= people ================= */
function hoodieTexture(){
  const W=256,H=256,c=cv(W,H),g=c.getContext('2d');
  g.fillStyle='#141416'; g.fillRect(0,0,W,H);
  // hood shading
  g.strokeStyle='#2a2a30'; g.lineWidth=10; g.beginPath(); g.arc(W/2,40,54,0.15*Math.PI,0.85*Math.PI); g.stroke();
  // gold pharaoh
  g.strokeStyle='#d8b45a'; g.fillStyle='#d8b45a'; g.lineWidth=4;
  g.beginPath(); g.moveTo(128,86); g.lineTo(168,102); g.lineTo(160,150); g.lineTo(128,160); g.lineTo(96,150); g.lineTo(88,102); g.closePath(); g.stroke();
  g.beginPath(); g.ellipse(128,124,22,28,0,0,Math.PI*2); g.stroke();
  g.beginPath(); g.moveTo(106,104); g.lineTo(150,104); g.stroke();
  g.beginPath(); g.moveTo(128,152); g.lineTo(128,172); g.stroke();
  // wings
  g.lineWidth=3;
  for(let i=0;i<3;i++){
    g.beginPath(); g.moveTo(84,150+i*10); g.lineTo(52,142+i*12); g.stroke();
    g.beginPath(); g.moveTo(172,150+i*10); g.lineTo(204,142+i*12); g.stroke();
  }
  g.fillStyle='#d8b45a'; g.font='700 20px Cairo, Tahoma, sans-serif'; g.textAlign='center';
  g.fillText('أولاد شبانة',128,208);
  return tex(c);
}
const hoodieTex=hoodieTexture();

function makePerson(opt){
  opt=opt||{};
  const skin=opt.skin!==undefined?opt.skin:0xc98a5b;
  const shirtCol=opt.shirt!==undefined?opt.shirt:0x1b1b1f;
  const pantsCol=opt.pants!==undefined?opt.pants:0x2f4a72;
  const shoeCol=opt.shoe!==undefined?opt.shoe:0xf2f2f2;
  const g=new THREE.Group();
  const mSkin=new THREE.MeshStandardMaterial({color:skin,roughness:0.85});
  const mShirt=new THREE.MeshStandardMaterial({color:shirtCol,roughness:0.92});
  const mPants=new THREE.MeshStandardMaterial({color:pantsCol,roughness:0.9});
  const mShoe=new THREE.MeshStandardMaterial({color:shoeCol,roughness:0.7});
  const mHair=new THREE.MeshStandardMaterial({color:opt.hair!==undefined?opt.hair:0x171310,roughness:0.95});

  /* p57: a box with an array of 6 identical materials draws 6 calls. Only the hoodie
     really needs a per-face material, so everyone else gets one. */
  let torsoMat=mShirt;
  if(opt.hoodie){
    const hm=new THREE.MeshStandardMaterial({map:hoodieTex,roughness:0.92});
    torsoMat=[mShirt,mShirt,mShirt,mShirt,hm,hm];
  }
  const torso=new THREE.Mesh(new THREE.BoxGeometry(0.46,0.62,0.26),torsoMat);
  torso.position.y=1.18; torso.castShadow=true; g.add(torso);
  // hips
  const hips=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.2,0.24),mPants);
  hips.position.y=0.86; hips.castShadow=true; g.add(hips);
  // head
  const head=new THREE.Mesh(new THREE.SphereGeometry(0.145,14,12),mSkin);
  head.position.y=1.63; head.scale.set(1,1.12,1); head.castShadow=true; g.add(head);
  const hair=new THREE.Mesh(new THREE.SphereGeometry(0.152,14,10,0,Math.PI*2,0,Math.PI*0.62),mHair);
  hair.position.y=1.645; g.add(hair);
  if(opt.abaya!==undefined){
    const mAb=new THREE.MeshStandardMaterial({color:opt.abaya,roughness:0.96});
    const robe=new THREE.Mesh(new THREE.BoxGeometry(0.5,1.36,0.32),mAb);
    robe.position.y=0.7; robe.castShadow=true; g.add(robe);
    const mSc=new THREE.MeshStandardMaterial({color:opt.scarf!==undefined?opt.scarf:opt.abaya,roughness:0.96});
    const scarf=new THREE.Mesh(new THREE.SphereGeometry(0.185,14,12,0,Math.PI*2,0,Math.PI*0.78),mSc);
    scarf.position.y=1.62; g.add(scarf);
    const veil=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.34,0.06),mSc);
    veil.position.set(0,1.5,0.13); g.add(veil);
    hair.visible=false;
  }
  const neck=new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.07,0.1,8),mSkin);
  neck.position.y=1.5; g.add(neck);

  function limb(len,thick,mat,px,py){
    const piv=new THREE.Group(); piv.position.set(px,py,0);
    const m=new THREE.Mesh(new THREE.BoxGeometry(thick,len,thick),mat);
    m.position.y=-len/2; piv.add(m);
    return piv;
  }
  const larm=limb(0.56,0.13,mShirt,-0.29,1.44);
  const rarm=limb(0.56,0.13,mShirt, 0.29,1.44);
  const hand1=new THREE.Mesh(new THREE.SphereGeometry(0.075,8,6),mSkin); hand1.position.y=-0.58; larm.add(hand1);
  const hand2=new THREE.Mesh(new THREE.SphereGeometry(0.075,8,6),mSkin); hand2.position.y=-0.58; rarm.add(hand2);
  g.add(larm); g.add(rarm);
  const lleg=limb(0.76,0.16,mPants,-0.12,0.86);
  const rleg=limb(0.76,0.16,mPants, 0.12,0.86);
  const s1=new THREE.Mesh(new THREE.BoxGeometry(0.17,0.1,0.3),mShoe); s1.position.set(0,-0.78,0.05); lleg.add(s1);
  const s2=new THREE.Mesh(new THREE.BoxGeometry(0.17,0.1,0.3),mShoe); s2.position.set(0,-0.78,0.05); rleg.add(s2);
  g.add(lleg); g.add(rleg);

  // contact shadow
  const blob=new THREE.Mesh(new THREE.CircleGeometry(0.36,12),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0.28,depthWrite:false}));
  blob.rotation.x=-Math.PI/2; blob.position.y=0.02; g.add(blob);

  /* p57: bake everything that never moves relative to the body into one mesh per
     material. The swinging limbs, the torso (it turns) and the contact shadow stay. */
  (function mergeBody(){
    const keep=new Set([torso,larm,rarm,lleg,rleg,blob]);
    const buckets={};
    for(const ch of g.children.slice()){
      if(!ch.isMesh||keep.has(ch)) continue;
      const m=ch.material;
      if(!m||Array.isArray(m)||m.transparent) continue;
      (buckets[m.uuid]=buckets[m.uuid]||{mat:m,list:[]}).list.push(ch);
    }
    for(const k in buckets){
      const b=buckets[k];
      if(b.list.length<2) continue;
      const geos=[];
      let ok=true;
      for(const o of b.list){
        try{ o.updateMatrix(); const gg=o.geometry.clone(); gg.applyMatrix4(o.matrix); geos.push(gg); }catch(e){ ok=false; break; }
      }
      if(!ok) continue;
      let mg=null;
      try{ mg=mergeGeometries(geos,false); }catch(e){ mg=null; }
      if(!mg) continue;
      const mesh=new THREE.Mesh(mg,b.mat);
      mesh.castShadow=b.list[0].castShadow; mesh.receiveShadow=b.list[0].receiveShadow;
      g.add(mesh);
      for(const o of b.list) g.remove(o);
    }
  })();
  return {group:g,parts:{larm,rarm,lleg,rleg,torso,head},abaya:opt.abaya!==undefined};
}
function walkPerson(p,t,speed){
  const amp=clamp(Math.abs(speed)/4.5,0,1)*0.95;
  const s=Math.sin(t*10.5);
  p.parts.lleg.rotation.x=s*amp*0.85;
  p.parts.rleg.rotation.x=-s*amp*0.85;
  const armAmp=p.abaya?0.2:0.7;
  p.parts.larm.rotation.x=-s*amp*armAmp;
  p.parts.rarm.rotation.x=s*amp*armAmp;
  p.parts.torso.rotation.y=s*amp*(p.abaya?0.02:0.06);
}

/* ================= Awlad Shabana shop ================= */
function shopSignTexture(){
  const W=1024,H=256,c=cv(W,H),g=c.getContext('2d');
  const gr=g.createLinearGradient(0,0,0,H);
  gr.addColorStop(0,'#c1121f'); gr.addColorStop(0.5,'#a30d18'); gr.addColorStop(1,'#7e0812');
  g.fillStyle=gr; g.fillRect(0,0,W,H);
  g.strokeStyle='#f0c14b'; g.lineWidth=10; g.strokeRect(12,12,W-24,H-24);
  g.textAlign='center'; g.textBaseline='middle';
  g.fillStyle='#ffd24a';
  g.font='900 118px Cairo, Tahoma, sans-serif';
  g.fillText('أولاد شبانة',W/2,96);
  g.fillStyle='#ffe9a8';
  g.font='700 62px Cairo, Tahoma, sans-serif';
  g.fillText('حلويات شرقية',W/2,196);
  return tex(c);
}
function logoTexture(){
  const S=512,c=cv(S,S),g=c.getContext('2d');
  g.clearRect(0,0,S,S);
  g.fillStyle='#a30d18'; g.beginPath(); g.arc(S/2,S/2,S/2-6,0,Math.PI*2); g.fill();
  g.strokeStyle='#f0c14b'; g.lineWidth=14; g.beginPath(); g.arc(S/2,S/2,S/2-22,0,Math.PI*2); g.stroke();
  g.fillStyle='#ffd24a'; g.textAlign='center'; g.textBaseline='middle';
  g.font='900 92px Cairo, Tahoma, sans-serif';
  g.fillText('أولاد',S/2,190);
  g.fillText('شبانة',S/2,290);
  g.font='700 44px Cairo, Tahoma, sans-serif'; g.fillStyle='#ffe9a8';
  g.fillText('حلويات شرقية',S/2,372);
  return tex(c);
}
const productNames=[['بسكوت','#8b5a2b'],['كحك','#b8860b'],['غريبة','#d2a24c'],['بترفور','#c2185b'],
  ['معمول','#7b3f00'],['بسبوسة','#d4a017'],['بيتي فور','#8e24aa'],['مشبك','#ad6a2b']];
function productTexture(name,bg){
  const W=128,H=128,c=cv(W,H),g=c.getContext('2d');
  g.fillStyle=bg; g.fillRect(0,0,W,H);
  g.fillStyle='rgba(255,255,255,0.18)'; g.fillRect(0,0,W,26);
  g.fillStyle='#fff8e1'; g.textAlign='center'; g.textBaseline='middle';
  g.font='700 30px Cairo, Tahoma, sans-serif';
  g.fillText(name,W/2,H/2+4);
  g.strokeStyle='rgba(255,255,255,0.6)'; g.lineWidth=4; g.strokeRect(4,4,W-8,H-8);
  return tex(c);
}
const productMats=productNames.map(p=>new THREE.MeshStandardMaterial({map:productTexture(p[0],p[1]),roughness:0.7}));
const plasterMat=new THREE.MeshStandardMaterial({color:0xe8dfcc,roughness:0.95});
function shopTileTex(){
  const W=256,H=256,c=cv(W,H),g=c.getContext('2d');
  for(let y=0;y<4;y++) for(let x=0;x<4;x++){
    g.fillStyle=((x+y)%2)?'#e6ddc9':'#cbbfa4';
    g.fillRect(x*64,y*64,64,64);
    g.fillStyle='rgba(0,0,0,0.06)';
    g.fillRect(x*64,y*64,64,2); g.fillRect(x*64,y*64,2,64);
  }
  return c;
}
const tileMat=new THREE.MeshStandardMaterial({map:tex(shopTileTex(),6,5),roughness:0.55,metalness:0.05});
const woodMat=new THREE.MeshStandardMaterial({color:0x6b4a2b,roughness:0.85});

const shopGroup=new THREE.Group();
world.add(shopGroup);
(function buildShop(){
  const X0=SHOP.x0, X1=SHOP.x1, Z0=SHOP.z0, Z1=SHOP.z1, H=SHOP.h;
  const cx=(X0+X1)/2, cz=(Z0+Z1)/2, W=X1-X0, D=Z1-Z0;
  function box(w,h,d,x,y,z,mat,cast){
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    m.position.set(x,y,z); m.castShadow=cast!==false; m.receiveShadow=true; shopGroup.add(m); return m;
  }
  // floor + ceiling
  box(W-1.0,0.12,D-1.0,cx,0.08,cz,tileMat,false);
  box(W-1.0,0.25,D-1.0,cx,4.35,cz,plasterMat,false);
  // walls
  box(W,4.5,0.45,cx,2.25,Z1-0.22,plasterMat);        // back
  box(0.45,4.5,D,X0+0.22,2.25,cz,plasterMat);        // left
  box(0.45,4.5,D,X1-0.22,2.25,cz,plasterMat);        // right
  // front wall split with a door gap 25..28
  box(6,4.5,0.45,X0+3,2.25,Z0+0.22,plasterMat);      // 19..25
  box(6,4.5,0.45,X1-3,2.25,Z0+0.22,plasterMat);      // 28..34
  box(3,1.1,0.45,26.5,3.95,Z0+0.22,plasterMat);      // above door
  // upper mass
  (function(){
    const g2=new THREE.BoxGeometry(W,H-4.5,D);
    scaleBoxUV(g2,W,H-4.5,D);
    const m2=new THREE.Mesh(g2,facadeMats[2]);
    m2.position.set(cx,4.5+(H-4.5)/2,cz);
    m2.castShadow=true; m2.receiveShadow=true;
    shopGroup.add(m2);
  })();
  // colliders (walls only, door gap open)
  addCol(X0,X1,Z1-0.5,Z1);
  addCol(X0,X0+0.5,Z0,Z1);
  addCol(X1-0.5,X1,Z0,Z1);
  addCol(X0,25.0,Z0,Z0+0.5);
  addCol(28.0,X1,Z0,Z0+0.5);

  // storefront glass
  const glassMat=new THREE.MeshStandardMaterial({color:0xbcd3e0,roughness:0.06,metalness:0.05,transparent:true,opacity:0.17});
  for(const seg of [[19.5,24.8],[28.2,33.5]]){
    const w=seg[1]-seg[0];
    const gl=new THREE.Mesh(new THREE.BoxGeometry(w,3.0,0.1),glassMat);
    gl.position.set((seg[0]+seg[1])/2,1.62,Z0+0.05); shopGroup.add(gl);
    const fr=new THREE.Mesh(new THREE.BoxGeometry(w,0.12,0.16),metalMat);
    fr.position.set((seg[0]+seg[1])/2,3.12,Z0+0.05); shopGroup.add(fr);
  }
  // display window right behind the glass, facing the street
  for(const seg of [[19.6,24.7],[28.3,33.4]]){
    const w=seg[1]-seg[0], mx=(seg[0]+seg[1])/2;
    const plinth=new THREE.Mesh(new THREE.BoxGeometry(w-0.2,0.9,0.7),new THREE.MeshStandardMaterial({color:0xf3ede0,roughness:0.75}));
    plinth.position.set(mx,0.55,Z0+0.75); shopGroup.add(plinth);
    const ledge=new THREE.Mesh(new THREE.BoxGeometry(w-0.2,0.1,0.85),new THREE.MeshStandardMaterial({color:0xfaf5e8,emissive:0xffe9c0,emissiveIntensity:0.5,roughness:0.4}));
    ledge.position.set(mx,1.02,Z0+0.75); shopGroup.add(ledge);
    const n=Math.max(3,Math.round(w/1.6));
    for(let i=0;i<n;i++){
      const b=new THREE.Mesh(new THREE.BoxGeometry(0.55,0.45,0.5),productMats[(i*3+seg[0])%productMats.length|0]);
      b.position.set(seg[0]+0.9+i*((w-1.6)/(n-1||1)),1.3,Z0+0.75);
      b.rotation.y=rnd(-0.25,0.25); shopGroup.add(b);
      const tray=new THREE.Mesh(new THREE.CylinderGeometry(0.26,0.26,0.09,12),new THREE.MeshStandardMaterial({color:0xd9c48a,metalness:0.45,roughness:0.45}));
      tray.position.set(b.position.x,1.16,Z0+0.75); shopGroup.add(tray);
    }
    const strip=new THREE.Mesh(new THREE.BoxGeometry(w-0.3,0.1,0.16),new THREE.MeshStandardMaterial({color:0xfff4d8,emissive:0xffeec2,emissiveIntensity:1.4}));
    strip.position.set(mx,3.0,Z0+0.62); shopGroup.add(strip);
  }
  const frontLight=new THREE.PointLight(0xffdcae,9,17,2);
  frontLight.position.set(cx,2.7,Z0+1.9); shopGroup.add(frontLight);

  // door frame
  const df1=new THREE.Mesh(new THREE.BoxGeometry(0.14,3.4,0.3),metalMat); df1.position.set(25,1.7,Z0+0.1); shopGroup.add(df1);
  const df2=new THREE.Mesh(new THREE.BoxGeometry(0.14,3.4,0.3),metalMat); df2.position.set(28,1.7,Z0+0.1); shopGroup.add(df2);
  const dt=new THREE.Mesh(new THREE.BoxGeometry(3.2,0.16,0.3),metalMat); dt.position.set(26.5,3.4,Z0+0.1); shopGroup.add(dt);
  // open door leaf
  const leaf=new THREE.Mesh(new THREE.BoxGeometry(1.4,3.2,0.08),new THREE.MeshStandardMaterial({color:0x24343f,roughness:0.3,metalness:0.5}));
  leaf.position.set(25.85,1.7,Z0+0.95); leaf.rotation.y=-1.1; shopGroup.add(leaf);

  // awning
  const aw=new THREE.Mesh(new THREE.BoxGeometry(W-0.6,0.16,2.0),awningMats[0]);
  aw.position.set(cx,3.62,Z0-0.85); aw.rotation.x=0.24; aw.castShadow=true; shopGroup.add(aw);

  // big sign
  const signMat=new THREE.MeshBasicMaterial({map:shopSignTexture()});
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(W-0.4,2.6),signMat);
  sign.position.set(cx,5.55,Z0-0.02); sign.rotation.y=Math.PI; shopGroup.add(sign);
  const signBack=new THREE.Mesh(new THREE.BoxGeometry(W-0.4,2.7,0.22),new THREE.MeshStandardMaterial({color:0x7e0812,roughness:0.8}));
  signBack.position.set(cx,5.55,Z0+0.12); shopGroup.add(signBack);

  // roof sign (visible from afar)
  const roofSignMat=new THREE.MeshBasicMaterial({map:shopSignTexture()});
  const roofSign=new THREE.Mesh(new THREE.PlaneGeometry(9,2.2),roofSignMat);
  roofSign.position.set(cx,H+2.4,Z0+0.55); roofSign.rotation.y=Math.PI; shopGroup.add(roofSign);
  const rsBack=new THREE.Mesh(new THREE.BoxGeometry(9,2.3,0.2),new THREE.MeshStandardMaterial({color:0x7e0812,roughness:0.8}));
  rsBack.position.set(cx,H+2.4,Z0+0.68); shopGroup.add(rsBack);
  for(const dx of [-3.6,0,3.6]){
    const p=new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.06,2.0,6),metalMat);
    p.position.set(cx+dx,H+1.0,Z0+0.85); shopGroup.add(p);
  }

  // interior: logo on back wall
  const logo=new THREE.Mesh(new THREE.PlaneGeometry(1.9,1.9),new THREE.MeshBasicMaterial({map:logoTexture(),transparent:true}));
  logo.position.set(cx,3.35,Z1-0.5); logo.rotation.y=Math.PI; shopGroup.add(logo);

  // shelves with products
  for(let row=0;row<3;row++){
    const y=0.75+row*0.78;
    const shelf=new THREE.Mesh(new THREE.BoxGeometry(9.6,0.1,0.7),woodMat);
    shelf.position.set(cx-1.2,y,Z1-0.85); shopGroup.add(shelf);
    for(let i=0;i<9;i++){
      const pm=productMats[(row*9+i)%productMats.length];
      const b=new THREE.Mesh(new THREE.BoxGeometry(0.62,0.52,0.6),pm);
      b.position.set(cx-5.7+i*1.05,y+0.31,Z1-0.85); b.castShadow=true; shopGroup.add(b);
    }
  }
  // display counter with glass top
  const counter=new THREE.Mesh(new THREE.BoxGeometry(4.2,1.0,1.3),woodMat);
  counter.position.set(X0+3.4,0.62,cz-2.2); counter.castShadow=true; shopGroup.add(counter);
  const top=new THREE.Mesh(new THREE.BoxGeometry(4.2,0.08,1.3),new THREE.MeshStandardMaterial({color:0xf7f2e6,emissive:0xfff0d0,emissiveIntensity:0.35,roughness:0.2}));
  top.position.set(X0+3.4,1.15,cz-2.2); shopGroup.add(top);
  // trays
  for(let i=0;i<6;i++){
    const tray=new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.34,0.1,14),new THREE.MeshStandardMaterial({color:0xd9c48a,roughness:0.5,metalness:0.4}));
    tray.position.set(X0+1.7+i*0.66,1.22,cz-2.2); shopGroup.add(tray);
    const sweets=new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.3,0.1,14),productMats[i%productMats.length]);
    sweets.position.set(X0+1.7+i*0.66,1.29,cz-2.2); shopGroup.add(sweets);
  }
  // glass case over the sweets trays
  const caseGlass=new THREE.Mesh(new THREE.BoxGeometry(4.1,0.52,1.24),glassMat);
  caseGlass.position.set(X0+3.4,1.45,cz-2.2); shopGroup.add(caseGlass);
  const steelMat=new THREE.MeshStandardMaterial({color:0xc2c8cf,metalness:0.92,roughness:0.22});
  const caseEdge=new THREE.Mesh(new THREE.BoxGeometry(4.16,0.045,1.3),steelMat);
  caseEdge.position.set(X0+3.4,1.72,cz-2.2); shopGroup.add(caseEdge);
  for(const dxp of [-2.06,2.06]) for(const dzp of [-0.62,0.62]){
    const post=new THREE.Mesh(new THREE.BoxGeometry(0.045,0.52,0.045),steelMat);
    post.position.set(X0+3.4+dxp,1.45,cz-2.2+dzp); shopGroup.add(post);
  }
  const caseRail=new THREE.Mesh(new THREE.BoxGeometry(4.12,0.035,0.05),new THREE.MeshStandardMaterial({color:0xd9b46a,metalness:0.85,roughness:0.3}));
  caseRail.position.set(X0+3.4,1.20,cz-2.2-0.62); shopGroup.add(caseRail);
  // price tags on the counter front
  function priceTag(txt){
    const tc=cv(256,128), tg=tc.getContext('2d');
    tg.fillStyle='#fffdf3'; tg.fillRect(0,0,256,128);
    tg.strokeStyle='#a30d18'; tg.lineWidth=7; tg.strokeRect(5,5,246,118);
    tg.fillStyle='#a30d18'; tg.textAlign='center'; tg.textBaseline='middle';
    tg.font='900 56px Cairo, Tahoma, sans-serif';
    tg.fillText(txt,128,66);
    return new THREE.Mesh(new THREE.PlaneGeometry(0.52,0.26),new THREE.MeshBasicMaterial({map:tex(tc)}));
  }
  const tagTexts=['٤٠ ج.م','٦٥ ج.م','٩٠ ج.م'];
  for(let i=0;i<3;i++){
    const tag=priceTag(tagTexts[i]);
    tag.position.set(X0+2.2+i*1.25,0.9,cz-2.2-0.66);
    tag.rotation.y=Math.PI; shopGroup.add(tag);
  }
  // brass scale
  const scaleBody=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.3,0.36),new THREE.MeshStandardMaterial({color:0x8a6a2f,metalness:0.7,roughness:0.4}));
  scaleBody.position.set(X0+5.45,1.28,cz-2.2); shopGroup.add(scaleBody);
  const scalePlate=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.22,0.05,16),new THREE.MeshStandardMaterial({color:0xd9c48a,metalness:0.85,roughness:0.25}));
  scalePlate.position.set(X0+5.45,1.46,cz-2.2); shopGroup.add(scalePlate);

  // interior light
  const pl=new THREE.PointLight(0xffe2b8,7,16,2);
  pl.position.set(cx,3.9,cz); shopGroup.add(pl);
  const panel=new THREE.Mesh(new THREE.BoxGeometry(3.2,0.08,1.6),new THREE.MeshStandardMaterial({color:0xfff6e0,emissive:0xfff0cc,emissiveIntensity:0.7}));
  panel.position.set(cx,4.18,cz); shopGroup.add(panel);

  // rug + register + stacked boxes + welcome sign
  const rug=new THREE.Mesh(new THREE.BoxGeometry(4.6,0.03,2.6),new THREE.MeshStandardMaterial({color:0x8e1b2a,roughness:0.95}));
  rug.position.set(cx-0.6,0.16,cz-3.4); shopGroup.add(rug);
  const rug2=new THREE.Mesh(new THREE.BoxGeometry(4.0,0.035,2.0),new THREE.MeshStandardMaterial({color:0xd9b46a,roughness:0.95}));
  rug2.position.set(cx-0.6,0.17,cz-3.4); shopGroup.add(rug2);
  const reg=new THREE.Mesh(new THREE.BoxGeometry(0.6,0.35,0.45),new THREE.MeshStandardMaterial({color:0x2b2b2b,roughness:0.5,metalness:0.3}));
  reg.position.set(X0+5.0,1.32,cz-2.2); shopGroup.add(reg);
  for(let i=0;i<4;i++){
    const b=new THREE.Mesh(new THREE.BoxGeometry(0.6,0.5,0.6),productMats[i%productMats.length]);
    b.position.set(X1-1.6,0.4+i*0.52,Z1-3.2); b.rotation.y=rnd(-0.3,0.3); shopGroup.add(b);
  }
  const welC=cv(512,128), wg=welC.getContext('2d');
  wg.fillStyle='#f5efe0'; wg.fillRect(0,0,512,128);
  wg.strokeStyle='#a30d18'; wg.lineWidth=8; wg.strokeRect(6,6,500,116);
  wg.fillStyle='#a30d18'; wg.textAlign='center'; wg.textBaseline='middle';
  wg.font='900 58px Cairo, Tahoma, sans-serif';
  wg.fillText('أهلاً بيكم',256,66);
  const wel=new THREE.Mesh(new THREE.PlaneGeometry(2.6,0.65),new THREE.MeshBasicMaterial({map:tex(welC)}));
  wel.position.set(X0+0.55,3.1,cz+2.2); wel.rotation.y=Math.PI/2; shopGroup.add(wel);
  const chand=new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.7,0.35,12),new THREE.MeshStandardMaterial({color:0xd9b46a,metalness:0.6,roughness:0.4}));
  chand.position.set(cx,3.95,cz-1.5); shopGroup.add(chand);

  // shopkeeper
  const keeper=makePerson({shirt:0xf2f2f2,pants:0x3b3b3b,skin:0xb57a4e});
  keeper.group.position.set(X0+3.4,0.14,cz-1.1); keeper.group.rotation.y=Math.PI*0.05;
  shopGroup.add(keeper.group);
  window.__keeper=keeper;

  const muralC=cv(1024,320), mg=muralC.getContext('2d');
  const mgr=mg.createLinearGradient(0,0,0,320);
  mgr.addColorStop(0,'#b3121f'); mgr.addColorStop(1,'#7e0812');
  mg.fillStyle=mgr; mg.fillRect(0,0,1024,320);
  mg.strokeStyle='#f0c14b'; mg.lineWidth=10; mg.strokeRect(14,14,996,292);
  mg.fillStyle='#ffd24a'; mg.textAlign='center'; mg.textBaseline='middle';
  mg.font='900 120px Cairo, Tahoma, sans-serif';
  mg.fillText('أولاد شبانة',512,120);
  mg.fillStyle='#ffe9a8'; mg.font='700 64px Cairo, Tahoma, sans-serif';
  mg.fillText('حلويات شرقية أصيلة',512,218);
  mg.font='700 42px Cairo, Tahoma, sans-serif';
  mg.fillText('01065482802  -  01515325069',512,280);
  const mural=new THREE.Mesh(new THREE.PlaneGeometry(9.6,3.0),new THREE.MeshBasicMaterial({map:tex(muralC)}));
  mural.position.set(X0-0.03,6.2,cz); mural.rotation.y=-Math.PI/2; shopGroup.add(mural);

  // bench outside
  const bench=new THREE.Mesh(new THREE.BoxGeometry(2.6,0.12,0.5),woodMat);
  bench.position.set(X1+2,0.72,Z0-0.9); shopGroup.add(bench);
  for(const dx of [-1.1,1.1]){
    const l=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.6,0.45),metalMat);
    l.position.set(X1+2+dx,0.4,Z0-0.9); shopGroup.add(l);
  }
})();

/* ================= vehicles ================= */
const glassMat=new THREE.MeshStandardMaterial({color:0x101820,roughness:0.12,metalness:0.7});
const tyreMat=new THREE.MeshStandardMaterial({color:0x121212,roughness:0.95});
const chromeMat=new THREE.MeshStandardMaterial({color:0xcfd3d6,roughness:0.25,metalness:0.9});
const headMat=new THREE.MeshStandardMaterial({color:0xfff6e0,emissive:0xfff0c0,emissiveIntensity:1.2,roughness:0.3});
const tailMat=new THREE.MeshStandardMaterial({color:0xff2a2a,emissive:0xff1a1a,emissiveIntensity:1.0,roughness:0.4});

function addWheel(g,x,z,r,width,wheels){
  const piv=new THREE.Group(); piv.position.set(x,r,z);
  const t=new THREE.Mesh(new THREE.CylinderGeometry(r,r,width,14),tyreMat);
  t.rotation.z=Math.PI/2; t.castShadow=true; piv.add(t);
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(r*0.5,r*0.5,width+0.02,10),chromeMat);
  hub.rotation.z=Math.PI/2; piv.add(hub);
  g.add(piv); wheels.push(piv);
  return piv;
}
function shadowBlob(g,w,l){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,l),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0.3,depthWrite:false}));
  m.rotation.x=-Math.PI/2; m.position.y=0.03; g.add(m);
}
function taperBox(w,h,d,sx,sz,shiftZ){
  const g=new THREE.BoxGeometry(w,h,d);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    if(p.getY(i)>0){ p.setX(i,p.getX(i)*sx); p.setZ(i,p.getZ(i)*sz+shiftZ); }
  }
  p.needsUpdate=true; g.computeVertexNormals();
  return g;
}
function makeSedanProc(color){
  const g=new THREE.Group(); const wheels=[];
  const paint=new THREE.MeshStandardMaterial({color,roughness:0.22,metalness:0.6});
  const trim=new THREE.MeshStandardMaterial({color:0x17181b,roughness:0.7,metalness:0.3});
  const body=new THREE.Mesh(taperBox(1.88,0.52,4.36,0.985,0.99,0),paint);
  body.position.y=0.76; body.castShadow=true; g.add(body);
  const skirt=new THREE.Mesh(new THREE.BoxGeometry(1.9,0.34,4.24),trim);
  skirt.position.y=0.44; g.add(skirt);
  const bonnet=new THREE.Mesh(taperBox(1.8,0.14,1.35,0.95,0.92,0),paint);
  bonnet.position.set(0,1.03,1.42); g.add(bonnet);
  const boot=new THREE.Mesh(taperBox(1.8,0.12,1.0,0.95,0.95,0),paint);
  boot.position.set(0,1.02,-1.62); g.add(boot);
  const cabin=new THREE.Mesh(taperBox(1.76,0.64,2.4,0.82,0.74,-0.1),glassMat);
  cabin.position.set(0,1.3,-0.18); g.add(cabin);
  const roof=new THREE.Mesh(new THREE.BoxGeometry(1.44,0.09,1.72),paint);
  roof.position.set(0,1.63,-0.28); roof.castShadow=true; g.add(roof);
  const pillarF=new THREE.Mesh(new THREE.BoxGeometry(1.46,0.08,0.1),paint);
  pillarF.position.set(0,1.6,0.66); g.add(pillarF);
  const pillarB=new THREE.Mesh(new THREE.BoxGeometry(1.42,0.08,0.1),paint);
  pillarB.position.set(0,1.6,-1.2); g.add(pillarB);
  for(const sx of [-1,1]){
    const mirror=new THREE.Mesh(new THREE.BoxGeometry(0.18,0.1,0.12),trim);
    mirror.position.set(sx*0.98,1.2,0.62); g.add(mirror);
    const handle=new THREE.Mesh(new THREE.BoxGeometry(0.16,0.05,0.06),chromeMat);
    handle.position.set(sx*0.95,1.02,-0.1); g.add(handle);
  }
  const grille=new THREE.Mesh(new THREE.BoxGeometry(1.16,0.2,0.08),trim);
  grille.position.set(0,0.86,2.19); g.add(grille);
  const chromeBar=new THREE.Mesh(new THREE.BoxGeometry(1.18,0.04,0.09),chromeMat);
  chromeBar.position.set(0,0.9,2.2); g.add(chromeBar);
  const bumperF=new THREE.Mesh(new THREE.BoxGeometry(1.9,0.2,0.22),trim);
  bumperF.position.set(0,0.6,2.18); g.add(bumperF);
  const bumperB=new THREE.Mesh(new THREE.BoxGeometry(1.9,0.2,0.22),trim);
  bumperB.position.set(0,0.6,-2.2); g.add(bumperB);
  addWheel(g,-0.94,1.35,0.35,0.24,wheels); addWheel(g,0.94,1.35,0.35,0.24,wheels);
  addWheel(g,-0.94,-1.35,0.35,0.24,wheels); addWheel(g,0.94,-1.35,0.35,0.24,wheels);
  for(const x of [-0.6,0.6]){
    const h=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.14,0.08),headMat); h.position.set(x,0.92,2.2); g.add(h);
  }
  const tailBar=new THREE.Mesh(new THREE.BoxGeometry(1.5,0.1,0.06),tailMat);
  tailBar.position.set(0,0.92,-2.22); g.add(tailBar);
  const plate=new THREE.Mesh(new THREE.BoxGeometry(0.52,0.15,0.04),new THREE.MeshStandardMaterial({color:0xf2f2f2,roughness:0.6}));
  plate.position.set(0,0.62,2.23); g.add(plate);
  shadowBlob(g,2.2,4.6);
  return {group:g,wheels,type:'sedan',len:4.4,wid:1.9};
}
function makeMicrobusProc(){
  const g=new THREE.Group(); const wheels=[];
  const white=new THREE.MeshStandardMaterial({color:0xf2f3ef,roughness:0.42,metalness:0.18});
  const blue=new THREE.MeshStandardMaterial({color:0x1f5fa8,roughness:0.5});
  const dark=new THREE.MeshStandardMaterial({color:0x23252a,roughness:0.75,metalness:0.25});
  /* Hiace proportions: long boxy van, short sloped nose, big glass area */
  const lower=new THREE.Mesh(new THREE.BoxGeometry(1.98,0.5,4.9),white);
  lower.position.set(0,0.66,0); lower.castShadow=true; g.add(lower);
  const body=new THREE.Mesh(new THREE.BoxGeometry(2.02,0.74,4.9),white);
  body.position.set(0,1.24,0); body.castShadow=true; g.add(body);
  const roof=new THREE.Mesh(taperBox(2.02,0.26,4.9,0.95,0.985,0),white);
  roof.position.set(0,1.72,0); roof.castShadow=true; g.add(roof);
  const nose=new THREE.Mesh(taperBox(1.98,0.42,0.5,0.96,0.9,-0.03),white);
  nose.position.set(0,0.92,2.52); nose.castShadow=true; g.add(nose);
  const shield=new THREE.Mesh(new THREE.BoxGeometry(1.86,0.68,0.07),glassMat);
  shield.position.set(0,1.47,2.47); shield.rotation.x=-0.30; g.add(shield);
  const cowl=new THREE.Mesh(new THREE.BoxGeometry(1.9,0.08,0.16),dark);
  cowl.position.set(0,1.14,2.5); g.add(cowl);
  const glass=new THREE.Mesh(new THREE.BoxGeometry(2.045,0.52,3.55),glassMat);
  glass.position.set(0,1.32,-0.42); g.add(glass);
  for(const z of [1.28,0.22,-0.86,-1.94]){
    const pil=new THREE.Mesh(new THREE.BoxGeometry(2.055,0.56,0.075),white);
    pil.position.set(0,1.32,z); g.add(pil);
  }
  const back=new THREE.Mesh(new THREE.BoxGeometry(1.7,0.5,0.06),glassMat);
  back.position.set(0,1.34,-2.44); g.add(back);
  /* blue band under the windows, the way Cairo microbuses are painted */
  const band=new THREE.Mesh(new THREE.BoxGeometry(2.06,0.17,4.92),blue);
  band.position.set(0,0.98,0); g.add(band);
  const band2=new THREE.Mesh(new THREE.BoxGeometry(2.055,0.045,4.92),blue);
  band2.position.set(0,0.74,0); g.add(band2);
  for(const sx of [-1,1]){
    for(const z of [1.5,-0.2,-1.35]){
      const seam=new THREE.Mesh(new THREE.BoxGeometry(0.02,1.0,0.03),dark);
      seam.position.set(sx*1.012,1.15,z); g.add(seam);
    }
    const h1=new THREE.Mesh(new THREE.BoxGeometry(0.03,0.06,0.18),chromeMat);
    h1.position.set(sx*1.015,1.14,1.05); g.add(h1);
    const h2=new THREE.Mesh(new THREE.BoxGeometry(0.03,0.06,0.18),chromeMat);
    h2.position.set(sx*1.015,1.14,-0.55); g.add(h2);
    const mirror=new THREE.Mesh(new THREE.BoxGeometry(0.1,0.12,0.2),dark);
    mirror.position.set(sx*1.1,1.42,1.95); g.add(mirror);
    const stalk=new THREE.Mesh(new THREE.BoxGeometry(0.14,0.04,0.04),dark);
    stalk.position.set(sx*1.03,1.42,1.98); g.add(stalk);
  }
  const bumper=new THREE.Mesh(new THREE.BoxGeometry(2.04,0.24,0.22),dark);
  bumper.position.set(0,0.52,2.62); g.add(bumper);
  const grille=new THREE.Mesh(new THREE.BoxGeometry(1.2,0.16,0.08),dark);
  grille.position.set(0,0.9,2.68); g.add(grille);
  for(const x of [-0.72,0.72]){
    const h=new THREE.Mesh(new THREE.BoxGeometry(0.44,0.22,0.08),headMat); h.position.set(x,1.02,2.66); g.add(h);
  }
  const plate=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.14,0.05),new THREE.MeshStandardMaterial({color:0xf2f2f2,roughness:0.6}));
  plate.position.set(0,0.6,2.73); g.add(plate);
  const bumperB=new THREE.Mesh(new THREE.BoxGeometry(2.04,0.22,0.2),dark);
  bumperB.position.set(0,0.5,-2.55); g.add(bumperB);
  for(const x of [-0.72,0.72]){
    const t=new THREE.Mesh(new THREE.BoxGeometry(0.22,0.3,0.06),tailMat); t.position.set(x,0.95,-2.46); g.add(t);
  }
  /* steps up to the back door */
  for(const y of [0.34,0.6]){
    const step=new THREE.Mesh(new THREE.BoxGeometry(1.1,0.06,0.18),dark);
    step.position.set(0,y,-2.56); g.add(step);
  }
  const rack=new THREE.Mesh(new THREE.BoxGeometry(1.66,0.09,2.7),dark);
  rack.position.set(0,1.9,-0.25); g.add(rack);
  for(const z of [-1.4,0.45]){
    const rail=new THREE.Mesh(new THREE.BoxGeometry(1.7,0.06,0.07),chromeMat);
    rail.position.set(0,1.95,z); g.add(rail);
  }
  addWheel(g,-0.96,1.55,0.42,0.26,wheels); addWheel(g,0.96,1.55,0.42,0.26,wheels);
  addWheel(g,-0.96,-1.5,0.42,0.26,wheels); addWheel(g,0.96,-1.5,0.42,0.26,wheels);
  shadowBlob(g,2.3,5.2);
  return {group:g,wheels,type:'microbus',len:5.0,wid:2.05};
}
function makeTuktukProc(){
  const g=new THREE.Group(); const wheels=[];
  const black=new THREE.MeshStandardMaterial({color:0x2a2a2c,roughness:0.55,metalness:0.35});
  const yellow=new THREE.MeshStandardMaterial({color:0xf2c200,roughness:0.45,metalness:0.2});
  const red=new THREE.MeshStandardMaterial({color:0xa3141c,roughness:0.35,metalness:0.35});
  const body=new THREE.Mesh(new THREE.BoxGeometry(1.16,0.8,1.75),red);
  body.position.y=0.66; body.castShadow=true; g.add(body);
  const nose=new THREE.Mesh(new THREE.BoxGeometry(0.92,0.55,0.55),red);
  nose.position.set(0,0.58,1.05); g.add(nose);
  const canopy=new THREE.Mesh(new THREE.BoxGeometry(1.26,0.12,1.95),yellow);
  canopy.position.y=1.82; canopy.castShadow=true; g.add(canopy);
  for(const p of [[-0.56,0.85],[0.56,0.85],[-0.56,-0.85],[0.56,-0.85]]){
    const pil=new THREE.Mesh(new THREE.BoxGeometry(0.07,0.95,0.07),black);
    pil.position.set(p[0],1.33,p[1]); g.add(pil);
  }
  const seat=new THREE.Mesh(new THREE.BoxGeometry(1.0,0.35,0.8),new THREE.MeshStandardMaterial({color:0x8a1c1c,roughness:0.9}));
  seat.position.set(0,1.02,-0.35); g.add(seat);
  addWheel(g,-0.62,-0.6,0.29,0.18,wheels); addWheel(g,0.62,-0.6,0.29,0.18,wheels);
  addWheel(g,0,1.0,0.27,0.16,wheels);
  const h=new THREE.Mesh(new THREE.SphereGeometry(0.14,10,8),headMat); h.position.set(0,0.62,1.33); g.add(h);
  shadowBlob(g,1.5,2.6);
  return {group:g,wheels,type:'tuktuk',len:2.4,wid:1.3};
}

/* ================= GLTF street props ================= */
(function(){
  function prop(key,height,x,z,ry,collide){
    if(!G[key]) return null;
    const f=fitModel(G[key],{height:height});
    f.group.position.set(x,0,z);
    f.group.rotation.y=ry||0;
    world.add(f.group);
    if(collide){
      const r=Math.max(f.size.x,f.size.z)*0.42;
      colliders.push({x0:x-r,x1:x+r,z0:z-r,z1:z+r});
    }
    return f;
  }
  // market stall beside the shop
  prop('market',2.5,37.5,11.3,-Math.PI/2,true);
  prop('market',2.3,-41.5,11.4,-Math.PI/2,true);
  prop('market',2.3,55.5,-11.4,Math.PI/2,true);
  // benches on the sidewalks
  prop('bench',0.95,12.5,11.9,0,true);
  prop('bench',0.95,-28.5,-11.9,Math.PI,true);
  prop('bench',0.95,48.5,11.9,0,true);
  // crates stacked by the shop door
  prop('crate',0.75,33.2,11.6,0.4,false);
  prop('crate',0.7,34.0,12.2,-0.2,false);
  prop('crate',0.65,-19.4,-11.5,0.7,false);
  // traffic lights at the crossing
  if(G.tlight){
    [[CROSS_X+10.6,9.4,Math.PI],[CROSS_X-10.6,-9.4,0],[CROSS_X+10.6,-9.4,0],[CROSS_X-10.6,9.4,Math.PI]].forEach(function(t){
      const f=fitModel(G.tlight,{height:3.6});
      f.group.position.set(t[0],0,t[1]);
      f.group.rotation.y=t[2];
      world.add(f.group);
    });
  }
})();

let vehSeq=0;
function gltfVehicle(key,len,type,opt){
  opt=opt||{};
  const src=G[key];
  if(!src) return null;
  const f=fitModel(src,{len:len,faceZ:true});
  paintTint(f.group,opt.tint);
  const m={group:f.group,wheels:[],type:type,len:Math.max(f.size.z,len*0.9),wid:Math.max(f.size.x,1.2)};
  /* the carA GLB ships its four Tire nodes in the wrong place (two under the road, none on
     the sides), so the car floated on nothing. Hide them and bolt on four wheels that touch
     the ground and spin with the car. */
  let hid=0;
  f.group.traverse(function(o){ if(o.name&&/^Tire/.test(o.name)){ o.visible=false; hid++; } });
  if(hid){
    const hw=m.wid/2-0.02, hl=m.len/2-0.66;
    for(const sx of [-1,1]) for(const sz of [-1,1]) addWheel(f.group,sx*hw,sz*hl,0.36,0.24,m.wheels);
  }
  return m;
}
function makeSedan(color){
  const keys=[]; if(G.carA)keys.push('carA'); if(G.carB)keys.push('carB');
  if(!keys.length) return makeSedanProc(color);
  const v=gltfVehicle(keys[vehSeq++%keys.length],4.5,'sedan',{tint:color});
  return v||makeSedanProc(color);
}
function makeMicrobus(){
  /* hand-built Hiace body: the stock van GLBs read as a delivery truck, not a ميكروباص */
  return makeMicrobusProc();
}
function makeTaxi(){
  const v=gltfVehicle('carA',4.6,'sedan',{tint:0xf6f6f2});
  if(!v) return makeSedanProc(0xf6f6f2);
  const sign=new THREE.Mesh(new THREE.BoxGeometry(0.7,0.22,0.34),
    new THREE.MeshStandardMaterial({color:0x111111,roughness:0.5,metalness:0.3}));
  sign.position.set(0,1.95,-0.15); v.group.add(sign);
  const plate=new THREE.Mesh(new THREE.BoxGeometry(0.68,0.2,0.36),
    new THREE.MeshStandardMaterial({color:0xffe066,emissive:0xffcc33,emissiveIntensity:0.5,roughness:0.6}));
  plate.position.set(0,1.96,-0.15); plate.scale.set(1.02,1.05,1.02); v.group.add(plate);
  const stripe=new THREE.Mesh(new THREE.BoxGeometry(1.9,0.22,4.0),
    new THREE.MeshStandardMaterial({color:0x111111,roughness:0.4,metalness:0.3}));
  stripe.position.set(0,0.55,0); v.group.add(stripe);
  return v;
}
function makeBus(){
  if(!G.bus) return makeMicrobusProc();
  const v=gltfVehicle('bus',9.5,'microbus',{tint:0xf2f2ee});
  return v||makeMicrobusProc();
}
function makeTuktuk(){
  return makeTuktukProc();
}

/* p53: every vehicle is 15-30 little meshes (body, glass, trims, lights, plate, wheels).
   They never move relative to the car, so collapse them into one mesh per material at
   build time and keep only the wheels loose. Same picture, a fraction of the draw calls -
   the Intel HD 4400 in Islam's laptop is draw-call bound, not triangle bound. */
function mergeVehicle(grp,wheels){
  const prot=new Set();
  (wheels||[]).forEach(function(w){ w.traverse(function(o){ prot.add(o); }); });
  grp.updateMatrixWorld(true);
  const inv=new THREE.Matrix4().copy(grp.matrixWorld).invert();
  const buckets={};
  grp.traverse(function(o){
    if(!o.isMesh||o.isSkinnedMesh||prot.has(o)||o.visible===false||o.userData.noMerge) return;
    if(!o.material||Array.isArray(o.material)) return;
    const g=o.geometry;
    if(!g||!g.attributes||!g.attributes.position) return;
    const attrs=Object.keys(g.attributes).sort().join(',')+'|'+(g.index?'i':'n');
    const key=o.material.uuid+'|'+attrs+'|'+(o.castShadow?1:0)+'|'+(o.receiveShadow?1:0);
    const rel=new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld);
    const b=buckets[key]||(buckets[key]={mat:o.material,cast:!!o.castShadow,recv:!!o.receiveShadow,parts:[],objs:[]});
    b.parts.push({g:g,m:rel}); b.objs.push(o);
  });
  let saved=0;
  for(const key in buckets){
    const b=buckets[key];
    if(b.parts.length<2) continue;
    let mg=null;
    try{ mg=mergeGeometries(b.parts.map(function(p){ const c=p.g.clone(); c.applyMatrix4(p.m); return c; }),false); }catch(e){ mg=null; }
    if(!mg) continue;
    const mesh=new THREE.Mesh(mg,b.mat);
    mesh.castShadow=b.cast; mesh.receiveShadow=b.recv; mesh.matrixAutoUpdate=false;
    grp.add(mesh);
    for(const o of b.objs){ if(o.parent) o.parent.remove(o); }
    saved+=b.objs.length-1;
  }
  return saved;
}

const vehicles=[];
function addVehicle(model,x,z,heading,opts){
  opts=opts||{};
  const v={obj:model.group,wheels:model.wheels,type:model.type,len:model.len,wid:model.wid,
    heading:heading,speed:0,maxSpeed:opts.maxSpeed||22,ai:opts.ai||false,lane:opts.lane||0,
    parked:!!opts.parked,wheelSpin:0,dir:1,cruise:opts.maxSpeed||22,hp:100,fuel:100};
  model.group.position.set(x,0,z);
  model.group.rotation.y=heading;
  world.add(model.group);
  try{ PERF.vMerged=(PERF.vMerged||0)+mergeVehicle(model.group,model.wheels); }catch(e){ console.warn('vehicle merge failed',e); }
  vehicles.push(v);
  return v;
}

/* everything added to world so far is static street; collapse it before the cars arrive.
   Only DIRECT children are merged: recursing into the groups (shop, palms, lamps) mixes
   geometry that lives in a group's own space and wrecked the scene. */
/* p56: the street is built from ~1150 little meshes that share only ~140 distinct
   material recipes - every window, balcony rail and ledge got its own material instance,
   so nothing could ever be merged. Give identical recipes one shared material, then bake
   every static mesh into one mesh per recipe. Wheels/cars/people are added after this
   runs, so nothing that moves is touched. */
function matSig(m){
  function tex(t){ return t?(t.uuid+'|'+t.repeat.x.toFixed(2)+'x'+t.repeat.y.toFixed(2)+'|'+(t.offset?t.offset.x.toFixed(2)+','+t.offset.y.toFixed(2):'')):'-'; }
  return [m.type,
    m.color?m.color.getHexString():'-',
    (m.roughness===undefined?'-':m.roughness),
    (m.metalness===undefined?'-':m.metalness),
    (m.opacity===undefined?'-':m.opacity),
    m.transparent?1:0, m.side, m.alphaTest, m.depthWrite?1:0,
    m.vertexColors?1:0, m.flatShading?1:0,
    (m.envMapIntensity===undefined?'-':m.envMapIntensity),
    m.emissive?m.emissive.getHexString():'-',
    (m.emissiveIntensity===undefined?'-':m.emissiveIntensity),
    tex(m.map), tex(m.normalMap), tex(m.roughnessMap), tex(m.emissiveMap), tex(m.aoMap),
    m.normalScale?(m.normalScale.x.toFixed(2)+','+m.normalScale.y.toFixed(2)):'-'
  ].join('|');
}
function staticProtectSet(){
  const p=new Set();
  try{
    (facadeMats||[]).forEach(function(m){ p.add(m); });
    [darkGlassMat,lampHeadMat,starMat].forEach(function(m){ if(m) p.add(m); });
    (lampGlows||[]).forEach(function(o){ if(o&&o.material) p.add(o.material); });
    (lampPools||[]).forEach(function(o){ if(o&&o.material) p.add(o.material); });
    (potGlows||[]).forEach(function(o){ if(o&&o.material) p.add(o.material); });
  }catch(e){}
  return p;
}
function dedupeMaterials(root,protect,skip){
  const canon={};
  let n=0;
  root.traverse(function(o){
    if(skip&&skip.has(o)) return;
    if(!o.isMesh||!o.material||Array.isArray(o.material)) return;
    const m=o.material;
    if(m.transparent||m.userData.noMerge||protect.has(m)) return;
    const k=matSig(m);
    if(canon[k]!==undefined){ o.material=canon[k]; n++; }
    else canon[k]=m;
  });
  return n;
}
function mergeStaticsDeep(root,protect,skip){
  root.updateMatrixWorld(true);
  const inv=new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups={};
  root.traverse(function(o){
    if(skip&&skip.has(o)) return;
    if(!o.isMesh||o.isSkinnedMesh||o.userData.noMerge||o.visible===false) return;
    const m=o.material;
    if(!m||Array.isArray(m)||m.transparent||protect.has(m)) return;
    const g=o.geometry;
    if(!g||!g.attributes||!g.attributes.position) return;
    const attrs=Object.keys(g.attributes).sort().join(',')+'|'+(g.index?'i':'n');
    const key=m.uuid+'|'+attrs+'|'+(o.castShadow?1:0)+'|'+(o.receiveShadow?1:0);
    const b=groups[key]||(groups[key]={mat:m,cast:!!o.castShadow,recv:!!o.receiveShadow,list:[]});
    b.list.push(o);
  });
  let saved=0;
  for(const k in groups){
    const b=groups[k];
    if(b.list.length<2) continue;
    const geos=[];
    let ok=true;
    for(const o of b.list){
      try{
        const g=o.geometry.clone();
        g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld));
        geos.push(g);
      }catch(e){ ok=false; break; }
    }
    if(!ok) continue;
    let mg=null;
    try{ mg=mergeGeometries(geos,false); }catch(e){ mg=null; }
    if(!mg) continue;
    const mesh=new THREE.Mesh(mg,b.mat);
    mesh.castShadow=b.cast; mesh.receiveShadow=b.recv;
    mesh.matrixAutoUpdate=false;
    root.add(mesh);
    for(const o of b.list){ if(o.parent) o.parent.remove(o); }
    saved+=b.list.length-1;
  }
  return saved;
}

if(PERF.on){
  try{
    PERF.mergeSaved=mergeStatics(world.children.slice());
    /* the shop interior is its own group at the origin and never moves */
    if(shopGroup) PERF.mergeSaved+=mergeStatics(shopGroup.children.slice());
  }catch(e){ console.warn('merge failed',e); }
  /* p59: the material dedupe + deep merge costs ~0.3-0.6 s of CPU. It no longer runs
     during module load - it runs right after the first frame is on screen, while the
     start screen is still up, so the game becomes visible sooner. */
  if(!new URLSearchParams(location.search).has('m2off')){
    window.__staticMerge=function(){
      try{
        const prot=staticProtectSet();
        const skip=new Set();
        const roots=[];
        (vehicles||[]).forEach(function(v){ if(v&&v.obj) roots.push(v.obj); });
        (peds||[]).forEach(function(p){ if(p&&p.p&&p.p.group) roots.push(p.p.group); });
        (crossers||[]).forEach(function(c){ if(c&&c.p&&c.p.group) roots.push(c.p.group); });
        (police||[]).forEach(function(c){ if(c&&c.obj) roots.push(c.obj); });
        (footCops||[]).forEach(function(c){ if(c&&c.ch&&c.ch.group) roots.push(c.ch.group); });
        if(player&&player.mesh) roots.push(player.mesh);
        roots.forEach(function(r){ r.traverse(function(o){ skip.add(o); }); });
        const t0=performance.now();
        PERF.matsShared=dedupeMaterials(world,prot,skip);
        PERF.mergeSaved+=mergeStaticsDeep(world,prot,skip);
        PERF.mergeMs=Math.round(performance.now()-t0);
      }catch(e){ console.warn('deep merge failed',e); }
    };
    requestAnimationFrame(function(){ requestAnimationFrame(function(){ setTimeout(function(){ if(window.__staticMerge) window.__staticMerge(); },0); }); });
  }
}
const playerCar=addVehicle(makeSedan(0xc0392b), 21, 6.0, Math.PI/2, {parked:true,maxSpeed:26});
playerCar.mine=true; /* the red sedan by the shop is the player's own car - getting in it is not theft */
addVehicle(makeTuktuk(), -9, 6.6, Math.PI/2, {parked:true,maxSpeed:13});
addVehicle(makeMicrobus(), 20, -6.4, -Math.PI/2, {parked:true,maxSpeed:18});
addVehicle(makeSedan(0xdedede), 44, 6.3, Math.PI/2, {parked:true,maxSpeed:24});
addVehicle(makeTuktuk(), -34, -6.5, -Math.PI/2, {parked:true,maxSpeed:13});
addVehicle(makeSedan(0x2b2f36), -56, 6.4, Math.PI/2, {parked:true,maxSpeed:24});
addVehicle(makeSedan(0x1f6f4a), -14, 6.5, Math.PI/2, {parked:true,maxSpeed:24});
addVehicle(makeSedan(0x8a8f96), 62, -6.4, -Math.PI/2, {parked:true,maxSpeed:24});
addVehicle(makeSedan(0xdedede), -90, 6.3, Math.PI/2, {parked:true,maxSpeed:24});
addVehicle(makeBus(), 96, 6.4, Math.PI/2, {parked:true,maxSpeed:16});
addVehicle(makeTaxi(), 34, 6.6, Math.PI/2, {parked:true,maxSpeed:26});
addVehicle(makeTaxi(), -48, -6.5, -Math.PI/2, {parked:true,maxSpeed:26});
addVehicle(makeSedan(0x3a5f8a), 8, 6.4, Math.PI/2, {parked:true,maxSpeed:24});
addVehicle(makeTuktuk(), 15, -6.6, -Math.PI/2, {parked:true,maxSpeed:13});
addVehicle(makeSedan(0xd9d9d9), 52, 6.3, Math.PI/2, {parked:true,maxSpeed:24});
addVehicle(makeSedan(0x5c3b2e), -26, -6.4, -Math.PI/2, {parked:true,maxSpeed:24});

/* p46: in perf mode the static street (walls, windows, balconies, signs) is collapsed
   into one mesh per material. Nothing here moves, so this only removes draw calls. */
function mergeStatics(list){
  const groups={};
  const keep=[];
  for(const m of list){
    if(!m.isMesh||m.children.length||!m.geometry||m.userData.noMerge){ keep.push(m); continue; }
    const g=m.geometry;
    if(!g.attributes||!g.attributes.position){ keep.push(m); continue; }
    const attrs=Object.keys(g.attributes).sort().join(',')+'|'+(g.index?'i':'n');
    const key=m.material.uuid+'|'+attrs+'|'+(m.castShadow?1:0)+'|'+(m.receiveShadow?1:0);
    (groups[key]=groups[key]||[]).push(m);
  }
  let saved=0;
  for(const key in groups){
    const arr=groups[key];
    if(arr.length<3) continue;
    const geos=[];
    let ok=true;
    for(const m of arr){
      try{
        m.updateMatrixWorld(true);
        const g=m.geometry.clone();
        g.applyMatrix4(m.matrixWorld);
        geos.push(g);
      }catch(e){ ok=false; break; }
    }
    if(!ok){ continue; }
    let mg=null;
    try{ mg=mergeGeometries(geos,false); }catch(e){ mg=null; }
    if(!mg) continue;
    const mesh=new THREE.Mesh(mg,arr[0].material);
    mesh.castShadow=arr[0].castShadow; mesh.receiveShadow=arr[0].receiveShadow;
    mesh.matrixAutoUpdate=false;
    world.add(mesh);
    for(const m of arr){ if(m.parent) m.parent.remove(m); }
    saved+=arr.length-1;
  }
  return saved;
}
const traffic=[];
(function(){
  const specs=[
    {make:function(){return makeSedan(0x2d6cb5);},z:4.5,dir:1},
    {make:function(){return makeSedan(0xe0e0e0);},z:4.5,dir:1},
    {make:function(){return makeTuktuk();},z:4.5,dir:1},
    {make:function(){return makeMicrobus();},z:4.5,dir:1},
    {make:function(){return makeSedan(0x30343a);},z:-4.5,dir:-1},
    {make:function(){return makeSedan(0xd4a017);},z:-4.5,dir:-1},
    {make:function(){return makeTuktuk();},z:-4.5,dir:-1},
    {make:function(){return makeMicrobus();},z:-4.5,dir:-1},
    {make:function(){return makeSedan(0x8e44ad);},z:-4.5,dir:-1},
    {make:function(){return makeSedan(0xf0f0f0);},z:4.5,dir:1},
    {make:function(){return makeTuktuk();},z:-4.5,dir:-1},
    {make:function(){return makeSedan(0x1f7a4d);},z:4.5,dir:1},
    {make:function(){return makeSedan(0xb03a2e);},z:4.5,dir:1},
    {make:function(){return makeTuktuk();},z:4.5,dir:1},
    {make:function(){return makeSedan(0x555b63);},z:-4.5,dir:-1},
    {make:function(){return makeTaxi();},z:-4.5,dir:-1},
    {make:function(){return makeMicrobus();},z:4.5,dir:1},
    {make:function(){return makeSedan(0xe8e2d0);},z:-4.5,dir:-1}
  ];
  const step=PERF.level>=2?3:2;
  const useSpecs=PERF.on?specs.filter(function(_,k){return k%step===0;}):specs;
  let i=0;
  for(const s of useSpecs){
    const x=-195+i*22+rnd(-6,6); i++;
    const heading=s.dir>0?Math.PI/2:-Math.PI/2;
    const v=addVehicle(s.make(),x,s.z,heading,{ai:true,maxSpeed:rnd(9,15),lane:s.z});
    v.dir=s.dir; v.cruise=v.maxSpeed;
    traffic.push(v);
  }
})();

const peds=[];
(function(){
  const shirts=[0x2d6cb5,0xe0e0e0,0x8e44ad,0x2f9e6f,0xc0392b,0x34495e,0xd4a017,0x16a085];
  const skins=[0xc98a5b,0xb57a4e,0xd9a06b,0x9c6b3f];
  const abayas=[0x1b1b22,0x2a2230,0x3a2c3a,0x24242c,0x4a3b2f];
  const scarves=[0x14141a,0x5a2b3a,0x2b3a5a,0x6b5a3a,0x3a2b4a];
  for(let i=0;i<(PERF.level>=2?12:(PERF.on?20:42));i++){
    const side=i%2?1:-1;
    const kind=i%7;
    let opt, kid=false;
    if(kind===2||kind===3){
      opt={abaya:pick(abayas),scarf:pick(scarves),pants:0x1b1b22,skin:pick(skins)};
    } else if(kind===5){
      opt={shirt:pick(shirts),pants:pick([0x2f4a72,0x1f1f22,0x6b6b6b]),skin:pick(skins)};
      kid=true;
    } else {
      opt={shirt:pick(shirts),pants:pick([0x2f4a72,0x1f1f22,0x6b6b6b]),skin:pick(skins)};
    }
    const p=makePerson(opt);
    if(kid) p.group.scale.setScalar(0.72);
    const x=rnd(-170,170);
    p.group.position.set(x,kid?0.19:0.26,side*rnd(9.8,12.6));
    p.group.rotation.y=Math.random()<0.5?0:Math.PI;
    world.add(p.group);
    peds.push({p:p,dir:Math.random()<0.5?1:-1,speed:rnd(0.8,1.7),z:p.group.position.z,phase:rnd(0,10)});
  }
})();

/* p65: the mechanic - «الأسطى سيد» repairs the car you last drove for 200 EGP */
const MECH=(function(){
  const p=makePerson({shirt:0x2f6fb5,pants:0x2b2b30,skin:0xb57a4e});
  p.group.position.set(27,0.26,10.4);
  p.group.rotation.y=-Math.PI/2;
  world.add(p.group);
  const o={p:p,dir:0,speed:0,z:10.4,phase:0,role:'mech',chatCool:20};
  peds.push(o);
  const tireMat=new THREE.MeshStandardMaterial({color:0x1b1b1e,roughness:0.95});
  for(let i=0;i<3;i++){
    const t=new THREE.Mesh(new THREE.TorusGeometry(0.33,0.13,8,14),tireMat);
    t.rotation.x=Math.PI/2; t.position.set(25.5,0.14+i*0.27,10.6); world.add(t);
  }
  const box=new THREE.Mesh(new THREE.BoxGeometry(0.62,0.34,0.36),
    new THREE.MeshStandardMaterial({color:0xb03a2e,roughness:0.7}));
  box.position.set(28.3,0.17,10.7); world.add(box);
  return o;
})();

/* p68: street race - «كابتن سامح» stands on the kerb with a start line */
const RACER=(function(){
  const p=makePerson({shirt:0x8e44ad,pants:0x24242c,skin:0xb57a4e});
  p.group.position.set(-30,0.26,10.4);
  p.group.rotation.y=Math.PI;
  world.add(p.group);
  const o={p:p,dir:0,speed:0,z:10.4,phase:0,role:'racer',chatCool:20};
  peds.push(o);
  const chk=new THREE.Mesh(new THREE.BoxGeometry(0.9,0.06,0.9),
    new THREE.MeshStandardMaterial({color:0xf2f2f2,roughness:0.9}));
  for(let i=0;i<6;i++){
    const q=new THREE.Mesh(new THREE.BoxGeometry(0.7,0.05,0.7),
      new THREE.MeshStandardMaterial({color:i%2?0x1a1a1a:0xf2f2f2,roughness:0.9}));
    q.position.set(-32.4+i*0.8,0.05,7.6); world.add(q);
  }
  return o;
})();
const RACE_CPS=[[-62,6.4],[8,-6.4],[78,6.4],[34,-6.4]];
let raceRing=null;
function raceMarker(){
  if(raceRing) return raceRing;
  const g=new THREE.Group();
  const ring=new THREE.Mesh(new THREE.TorusGeometry(4.0,0.22,8,26),
    new THREE.MeshBasicMaterial({color:0x38c6ff,transparent:true,opacity:0.9}));
  ring.position.y=3.4; ring.rotation.y=Math.PI/2;
  g.add(ring);
  const beam=new THREE.Mesh(new THREE.CylinderGeometry(3.9,3.9,6.8,20,1,true),
    new THREE.MeshBasicMaterial({color:0x38c6ff,transparent:true,opacity:0.11,
      side:THREE.DoubleSide,depthWrite:false}));
  beam.position.y=3.4; g.add(beam);
  g.visible=false; scene.add(g); raceRing=g;
  return g;
}
function nearRacer(){
  const v=state.driving; if(!v) return false;
  return Math.hypot(v.obj.position.x-RACER.p.group.position.x,
                   v.obj.position.z-RACER.p.group.position.z)<9.5 && Math.abs(v.speed)<6;
}
function startRace(){
  if(state.race){ showZone('السباق شغال — كمّله'); return true; }
  if(!state.driving){ showZone('اركب عربيتك الأول يا بطل'); return true; }
  if(state.money<100){ showZone('الاشتراك ١٠٠ ج.م يا بطل'); return true; }
  state.money-=100; updateHUD();
  state.race={i:0,t:95,ri:0,pause:0};
  const m=raceMarker(); m.visible=true;
  const cp=RACE_CPS[0]; m.position.set(cp[0],0,cp[1]);
  const model=gltfVehicle('carB',4.6,'sedan',{tint:0x1f4fa8})||makeSedanProc(0x1f4fa8);
  const rv=addVehicle(model, -24, 6.4, -Math.PI/2, {parked:false,maxSpeed:8});
  rv.raceRival=true; rv.hp=100; rv.fuel=100;
  state.race.rival=rv;
  showZone('السباق بدأ! عربية تانية بتسابقك — ٤ نقط و٩٥ ثانية');
  Sound.paper();
  return true;
}
function removeRival(){
  const rv=state.race&&state.race.rival;
  if(!rv) return;
  const i=vehicles.indexOf(rv);
  if(i>=0) vehicles.splice(i,1);
  try{ scene.remove(rv.obj); }catch(e){}
}
function endRace(win,why){
  if(!state.race) return;
  removeRival();
  state.race=null;
  if(raceRing) raceRing.visible=false;
  if(win){
    state.money+=500; updateHUD();
    showZone('كسبت السباق! +٥٠٠ ج.م');
    bubble(player.pos.x,2.6,player.pos.z,'جامد يا بطل!');
    Sound.shop();
  } else {
    showZone(why==='rival'?'العربية التانية سبقتك — حاول تاني':'الوقت خلص — السباق اتلغى');
  }
}
function updateRace(dt){
  const r=state.race; if(!r) return;
  const m=raceMarker();
  m.rotation.y+=dt*0.9;
  r.t-=dt;
  if(r.t<=0){ endRace(false); return; }
  /* the rival car chases the same checkpoints, pausing at each one */
  const rv=r.rival;
  if(rv){
    if(r.pause>0){ r.pause-=dt; rv.speed=0; }
    else {
      const tgt=RACE_CPS[Math.min(r.ri,RACE_CPS.length-1)];
      const dx=tgt[0]-rv.obj.position.x, dz=tgt[1]-rv.obj.position.z;
      const want=Math.atan2(dx,dz);
      let dh=want-rv.heading;
      while(dh>Math.PI) dh-=Math.PI*2;
      while(dh<-Math.PI) dh+=Math.PI*2;
      rv.heading+=clamp(dh,-1.7*dt,1.7*dt);
      rv.speed=Math.min(rv.maxSpeed,rv.speed+5*dt);
      rv.obj.position.x+=Math.sin(rv.heading)*rv.speed*dt;
      rv.obj.position.z+=Math.cos(rv.heading)*rv.speed*dt;
      rv.obj.rotation.y=rv.heading;
      rv.wheelSpin+=rv.speed*dt/0.36;
      for(const w of rv.wheels) w.rotation.x=rv.wheelSpin;
      if(Math.hypot(dx,dz)<6.5){
        r.ri++; r.pause=1.8;
        if(r.ri>=RACE_CPS.length){ endRace(false,'rival'); return; }
      }
    }
  }
  const cp=RACE_CPS[r.i];
  const d=Math.hypot(player.pos.x-cp[0], player.pos.z-cp[1]);
  if(d<5.5){
    r.i++;
    if(r.i>=RACE_CPS.length){ endRace(true); return; }
    const n=RACE_CPS[r.i];
    m.position.set(n[0],0,n[1]);
    showZone('نقطة '+r.i+' من '+RACE_CPS.length+' — كمّل!');
    Sound.paper();
  }
}

/* p66: بنزينة - fuel station at the kerb */
const STATION={x:-100,z:9.6};
(function(){
  const white=new THREE.MeshStandardMaterial({color:0xe9e6df,roughness:0.85});
  const red=new THREE.MeshStandardMaterial({color:0xc0392b,roughness:0.7});
  const dark=new THREE.MeshStandardMaterial({color:0x24262b,roughness:0.8});
  const pad=new THREE.Mesh(new THREE.BoxGeometry(9,0.12,5),
    new THREE.MeshStandardMaterial({color:0x9a9a92,roughness:0.95}));
  pad.position.set(STATION.x,0.06,STATION.z+0.6); world.add(pad);
  for(const dx of [-4,4]) for(const dz of [-1.6,2.6]){
    const c=new THREE.Mesh(new THREE.CylinderGeometry(0.11,0.11,3.5,8),dark);
    c.position.set(STATION.x+dx,1.75,STATION.z+dz); world.add(c);
  }
  const roof=new THREE.Mesh(new THREE.BoxGeometry(9.6,0.28,5.6),white);
  roof.position.set(STATION.x,3.62,STATION.z+0.5); world.add(roof);
  const stripe=new THREE.Mesh(new THREE.BoxGeometry(9.6,0.16,5.7),red);
  stripe.position.set(STATION.x,3.42,STATION.z+0.5); world.add(stripe);
  for(const dx of [-1.7,1.7]){
    const pump=new THREE.Mesh(new THREE.BoxGeometry(0.72,1.5,0.5),red);
    pump.position.set(STATION.x+dx,0.87,STATION.z-1.2); world.add(pump);
    const head=new THREE.Mesh(new THREE.BoxGeometry(0.62,0.44,0.44),dark);
    head.position.set(STATION.x+dx,1.78,STATION.z-1.2); world.add(head);
  }
  const c2=cv(256,96), g2=c2.getContext('2d');
  g2.fillStyle='#0f2f22'; g2.fillRect(0,0,256,96);
  g2.strokeStyle='#8bd45a'; g2.lineWidth=6; g2.strokeRect(4,4,248,88);
  g2.fillStyle='#ffffff'; g2.font='700 44px Cairo, Tahoma, sans-serif';
  g2.textAlign='center'; g2.textBaseline='middle';
  g2.fillText('بنزينة',128,38);
  g2.fillStyle='#8bd45a'; g2.font='700 22px Cairo, Tahoma, sans-serif';
  g2.fillText('تعاون',128,72);
  const tex=new THREE.CanvasTexture(c2);
  const mat=new THREE.MeshBasicMaterial({map:tex});
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.1,0.1,3.4,8),dark);
  pole.position.set(STATION.x-3.4,1.7,STATION.z-3.8); world.add(pole);
  const board=new THREE.Mesh(new THREE.PlaneGeometry(2.8,1.05),mat);
  board.rotation.y=Math.PI;
  board.position.set(STATION.x-3.4,3.3,STATION.z-3.82); world.add(board);
  const board2=new THREE.Mesh(new THREE.PlaneGeometry(2.8,1.05),mat);
  board2.position.set(STATION.x-3.4,3.3,STATION.z-3.78); world.add(board2);
})();
function nearFuel(){
  const v=state.driving; if(!v) return false;
  return Math.hypot(v.obj.position.x-STATION.x, v.obj.position.z-STATION.z)<8.5 && Math.abs(v.speed)<7;
}
function refuel(){
  const v=state.driving; if(!v) return false;
  if(v.fuel>=99.5){ showZone('التانك مليان يا باشا'); return true; }
  const need=Math.max(30,Math.ceil((100-v.fuel)*1.2));
  if(state.money<need){ showZone('معاكش '+need+' ج.م للبنزين'); return true; }
  state.money-=need;
  v.fuel=100; v.fuelWarned=false;
  updateHUD(); Sound.paper();
  showZone('فوّلت العربية — '+need+' ج.م');
  bubble(v.obj.position.x,2.3,v.obj.position.z,'اتفضل يا باشا، تانك مليان');
  return true;
}

/* p42: people who actually wait for the light and cross at the crossing */
const crossers=[];
(function(){
  const skins=[0xc98a5b,0xb57a4e,0xd9a06b,0x9c6b3f];
  const shirts=[0x2d6cb5,0x8e44ad,0x2f9e6f,0xc0392b,0x34495e];
  for(let i=0;i<5;i++){
    const p=makePerson({shirt:pick(shirts),pants:pick([0x2f4a72,0x1f1f22,0x6b6b6b]),skin:pick(skins)});
    const side=i%2?1:-1;
    const x=CROSS_X+(i<3?-3.4:3.4)+rnd(-1.7,1.7);
    p.group.position.set(x,0.26,side*10.2);
    p.group.rotation.y=side>0?0:Math.PI;
    world.add(p.group);
    const o={p:p,dir:0,speed:2.1,z:side*10.2,phase:rnd(0,10),crossCool:rnd(1,7),crossing:false};
    peds.push(o); crossers.push(o);
  }
})();
/* they cross on red (cars stopped) and wait at the kerb otherwise */
function updateCrossers(dt){
  for(const o of crossers){
    if(o.crossCool>0) o.crossCool-=dt;
    if(o.zTarget!==undefined){ o.crossing=true; continue; }
    if(o.crossing){ o.crossing=false; o.crossCool=rnd(10,22); }
    if(o.crossCool>0||lightPhase!==2||lightT>2.5) continue;
    const side=o.p.group.position.z>0?1:-1;
    if(Math.abs(o.p.group.position.z)>9.4) o.zTarget=-side*10.0;
    /* waiting at the kerb: look across the road, not down it */
    if(o.zTarget===undefined) o.p.group.rotation.y=side>0?-Math.PI/2:Math.PI/2;
  }
}

/* people inside أولاد شبانة: a vendor behind the counter and customers at it */
const SHOP_LINES=['اتفضل يا باشا، حلويات طازة','بسبوسة سخنة لسه طالعة','عايز حاجة تانية يا فندم؟','الكنافة النابلسي وصلت'];
const shopPeople=[];
(function(){
  const mk=function(opt,x,z,rotY){
    const p=makePerson(opt);
    p.group.position.set(x,0.14,z); p.group.rotation.y=rotY;
    world.add(p.group); shopPeople.push(p); return p;
  };
  /* vendor: white shirt + apron-ish dark trousers, facing the door */
  mk({shirt:0xf2f2f2,pants:0x24262c,skin:0xc98a5b},25.05,17.95,Math.PI);
  /* customers at the counter, one on each side */
  mk({shirt:0x2d6cb5,pants:0x1f1f22,skin:0xb57a4e},20.9,16.05,0);
  mk({shirt:0xd4a017,pants:0x2f4a72,skin:0xd9a06b},23.6,16.15,0);
})();

/* ================= player ================= */
function recolorCharacter(root,pal){
  root.traverse(function(o){
    if(!o.isMesh||!o.material) return;
    const mats=Array.isArray(o.material)?o.material:[o.material];
    o.material=mats.map(function(m){
      const c=m.clone();
      const n=(m.name||'').toLowerCase();
      if(c.color){
        if(n.indexOf('shirt')>=0) c.color.setHex(pal.shirt);
        else if(n.indexOf('pants')>=0) c.color.setHex(pal.pants);
        else if(n.indexOf('skin')>=0) c.color.setHex(pal.skin);
        else if(n.indexOf('hair')>=0) c.color.setHex(pal.hair);
        else if(n.indexOf('sock')>=0) c.color.setHex(pal.shoe);
      }
      c.roughness=0.85; c.metalness=0.0;
      return c;
    });
    if(o.material.length===1) o.material=o.material[0];
  });
  return root;
}
const playerChar=(function(){
  const src=G.ped||G.player;
  if(!src) return null;
  const ch=buildCharacter(src,{height:1.8});
  recolorCharacter(ch.group,{shirt:0x1c1f26,pants:0x2b3d5c,skin:0xc98a5b,hair:0x141010,shoe:0xe8e8e8});
  return ch;
})();
const playerPerson=playerChar?{group:playerChar.group}:makePerson({hoodie:true,shirt:0x141416,pants:0x2f4a72,shoe:0xf4f4f4,skin:0xc98a5b});
const player={
  pos:new THREE.Vector3(13,0,7.6),
  vel:new THREE.Vector3(),
  heading:Math.PI/2,
  speed:0,
  mesh:playerPerson.group
};
player.mesh.position.copy(player.pos);
player.mesh.rotation.y=player.heading;
scene.add(player.mesh);

/* ================= state & controls ================= */
const state={
  playing:false, driving:null, time:13.85, camYaw:-Math.PI/2-0.18, camPitch:0.25, camDist:6.9,
  joy:{x:0,y:0}, running:false, nearVehicle:null, money:7320, t:0,
  stars:0, hp:100, crimeTimer:0, job:null, clothes:0, owned:false
};
const keys={};
window.addEventListener('keydown',function(e){
  keys[e.key.toLowerCase()]=true;
  if(e.key==='f'||e.key==='F'){ toggleVehicle(); e.preventDefault(); }
  if(e.key==='h'||e.key==='H'){ horn(); }
  if(e.key==='e'||e.key==='E'){ interact(); }
  if(e.key==='Shift'){ state.running=true; }
});
window.addEventListener('keyup',function(e){
  keys[e.key.toLowerCase()]=false;
  if(e.key==='Shift'){ state.running=false; }
});

(function(){
  const stick=$('stick'), knob=$('knob');
  /* no touch means a keyboard: the thumb-stick is for phones, not for the desktop view */
  const touch=('ontouchstart' in window)||(navigator.maxTouchPoints>0);
  if(!touch){ stick.style.display='none'; }
  let id=null, cx=0, cy=0, R=48;
  function setKnob(dx,dy){ knob.style.transform='translate('+dx+'px,'+dy+'px)'; }
  function move(e){
    let dx=e.clientX-cx, dy=e.clientY-cy;
    const d=Math.hypot(dx,dy);
    if(d>R){ dx=dx/d*R; dy=dy/d*R; }
    setKnob(dx,dy);
    let jx=dx/R, jy=dy/R;
    const mag=Math.hypot(jx,jy);
    if(mag<0.14){ jx=0; jy=0; }
    else {
      const t=(mag-0.14)/0.86;
      const shaped=Math.min(1,Math.pow(t,0.85));
      jx=jx/mag*shaped; jy=jy/mag*shaped;
    }
    state.joy.x=jx; state.joy.y=jy;
  }
  function end(e){ if(id===e.pointerId){ id=null; state.joy.x=0; state.joy.y=0; setKnob(0,0); } }
  stick.addEventListener('pointerdown',function(e){
    id=e.pointerId; const r=stick.getBoundingClientRect();
    cx=r.left+r.width/2; cy=r.top+r.height/2; R=r.width*0.36;
    stick.setPointerCapture(id); move(e);
  });
  stick.addEventListener('pointermove',function(e){ if(id===e.pointerId) move(e); });
  stick.addEventListener('pointerup',end);
  stick.addEventListener('pointercancel',end);
})();

(function(){
  let drag=false,lx=0,ly=0,id=null;
  canvas.addEventListener('pointerdown',function(e){ drag=true; id=e.pointerId; lx=e.clientX; ly=e.clientY; });
  canvas.addEventListener('pointermove',function(e){
    if(!drag||e.pointerId!==id) return;
    const dx=e.clientX-lx, dy=e.clientY-ly; lx=e.clientX; ly=e.clientY;
    state.camYaw -= dx*0.006;
    state.camPitch = clamp(state.camPitch + dy*0.004, -0.12, 0.95);
  });
  const up=function(){ drag=false; id=null; };
  canvas.addEventListener('pointerup',up);
  canvas.addEventListener('pointercancel',up);
})();

$('bRun').addEventListener('pointerdown',function(e){ e.preventDefault(); state.running=!state.running; $('bRun').classList.toggle('on',state.running); });
$('bCar').addEventListener('pointerdown',function(e){ e.preventDefault(); toggleVehicle(); });
if($('prompt')) $('prompt').addEventListener('pointerdown',function(e){ e.preventDefault(); interact(); });
$('bHorn').addEventListener('pointerdown',function(e){ e.preventDefault(); horn(); });
(function(){
  const b=document.getElementById('bNitro');
  if(!b) return;
  b.addEventListener('pointerdown',function(e){ e.preventDefault(); if(state.driving){ nitro.on=true; Sound.init(); } });
  const off=function(){ nitro.on=false; };
  b.addEventListener('pointerup',off);
  b.addEventListener('pointercancel',off);
  b.addEventListener('pointerleave',off);
})();
if($('bBuy')) $('bBuy').addEventListener('pointerdown',function(e){ e.preventDefault(); buyShowroomCar(); });
if($('bGarage')) $('bGarage').addEventListener('pointerdown',function(e){ e.preventDefault(); fetchGarageCar(); });
if($('bPaint')) $('bPaint').addEventListener('pointerdown',function(e){ e.preventDefault(); paintGarageCar(); });
['bTuneE','bTuneT','bTuneN'].forEach(function(id){
  const b=document.getElementById(id);
  if(b) b.addEventListener('pointerdown',function(e){
    e.preventDefault();
    buyTune(id==='bTuneE'?'engine':(id==='bTuneT'?'tyre':'nitro'));
  });
});
$('bCam').addEventListener('pointerdown',function(e){ e.preventDefault(); state.camDist = state.camDist>8?3.6:(state.camDist>6?9.2:7.2); });
$('bHelp').addEventListener('pointerdown',function(e){ e.preventDefault(); interact(); });

/* ================= audio ================= */
const Sound={
  ctx:null,master:null,engOsc:null,engGain:null,engFilter:null,ambGain:null,
  init(){
    if(this.ctx) return;
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC) return;
    this.ctx=new AC();
    this.master=this.ctx.createGain(); this.master.gain.value=0.55; this.master.connect(this.ctx.destination);
    const len=Math.floor(this.ctx.sampleRate*2);
    const buf=this.ctx.createBuffer(1,len,this.ctx.sampleRate);
    const d=buf.getChannelData(0);
    let last=0;
    for(let i=0;i<len;i++){ const w=Math.random()*2-1; last=(last+0.02*w)/1.02; d[i]=last*3.2; }
    const src=this.ctx.createBufferSource(); src.buffer=buf; src.loop=true;
    const lp=this.ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=520;
    this.ambGain=this.ctx.createGain(); this.ambGain.gain.value=0.05;
    src.connect(lp); lp.connect(this.ambGain); this.ambGain.connect(this.master);
    src.start();
    this.engOsc=this.ctx.createOscillator(); this.engOsc.type='sawtooth'; this.engOsc.frequency.value=60;
    this.engFilter=this.ctx.createBiquadFilter(); this.engFilter.type='lowpass'; this.engFilter.frequency.value=420;
    this.engGain=this.ctx.createGain(); this.engGain.gain.value=0;
    this.engOsc.connect(this.engFilter); this.engFilter.connect(this.engGain); this.engGain.connect(this.master);
    this.engOsc.start();
  },
  engine(speed){
    if(!this.ctx) return;
    const s=Math.abs(speed);
    this.engGain.gain.setTargetAtTime(clamp(s/26,0,1)*0.085,this.ctx.currentTime,0.08);
    this.engOsc.frequency.setTargetAtTime(48+s*3.4,this.ctx.currentTime,0.1);
    this.engFilter.frequency.setTargetAtTime(300+s*40,this.ctx.currentTime,0.1);
  },
  /* p90: thunder rumble for the rain, filtered noise, no samples */
  thunder(){
    if(!this.ctx) return;
    const c=this.ctx, dur=1.7, n=Math.floor(c.sampleRate*dur);
    const buf=c.createBuffer(1,n,c.sampleRate), d=buf.getChannelData(0);
    for(let i=0;i<n;i++){ const t=i/n; d[i]=(Math.random()*2-1)*Math.pow(1-t,2.1); }
    const src=c.createBufferSource(); src.buffer=buf;
    const f=c.createBiquadFilter(); f.type='lowpass'; f.frequency.value=430; f.Q.value=0.7;
    const g=c.createGain(); g.gain.value=0.30;
    src.connect(f); f.connect(g); g.connect(this.master);
    try{ src.start(); }catch(e){}
  },
  /* police siren: two-tone wail built from oscillators, no samples */
  sirenStart(){
    if(!this.ctx || this.sirenOsc) return;
    const t=this.ctx.currentTime;
    this.sirenGain=this.ctx.createGain(); this.sirenGain.gain.value=0;
    this.sirenGain.connect(this.master);
    const lp=this.ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=2100; lp.connect(this.sirenGain);
    this.sirenOsc=this.ctx.createOscillator(); this.sirenOsc.type='square'; this.sirenOsc.frequency.value=760;
    this.sirenOsc.connect(lp); this.sirenOsc.start(t);
    this.sirenLfo=this.ctx.createOscillator(); this.sirenLfo.type='sine'; this.sirenLfo.frequency.value=0.62;
    this.sirenLfoGain=this.ctx.createGain(); this.sirenLfoGain.gain.value=210;
    this.sirenLfo.connect(this.sirenLfoGain); this.sirenLfoGain.connect(this.sirenOsc.frequency);
    this.sirenLfo.start(t);
  },
  siren(level){
    if(!this.ctx) return;
    if(level>0 && !this.sirenOsc) this.sirenStart();
    if(!this.sirenOsc) return;
    this.sirenGain.gain.setTargetAtTime(clamp(level,0,1)*0.055,this.ctx.currentTime,0.25);
  },
  horn(){
    if(!this.ctx) return;
    const t=this.ctx.currentTime;
    const g=this.ctx.createGain(); g.gain.value=0; g.connect(this.master);
    const f=this.ctx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=2200; f.connect(g);
    [392,494].forEach(function(fr){
      const o=this.ctx.createOscillator(); o.type='square'; o.frequency.value=fr;
      o.connect(f); o.start(t); o.stop(t+0.42);
    },this);
    g.gain.setValueAtTime(0,t);
    g.gain.linearRampToValueAtTime(0.12,t+0.02);
    g.gain.setValueAtTime(0.12,t+0.28);
    g.gain.linearRampToValueAtTime(0,t+0.42);
  },
  angryHorn(vol){
    if(!this.ctx) return;
    const gv=0.075*clamp(vol===undefined?1:vol,0,1);
    const t=this.ctx.currentTime;
    const g=this.ctx.createGain(); g.gain.value=0; g.connect(this.master);
    const f=this.ctx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=1400; f.connect(g);
    [300,375].forEach(function(fr){
      const o=this.ctx.createOscillator(); o.type='square'; o.frequency.value=fr;
      o.connect(f); o.start(t); o.stop(t+0.62);
    },this);
    g.gain.setValueAtTime(0,t);
    g.gain.linearRampToValueAtTime(gv,t+0.03);
    g.gain.setValueAtTime(gv,t+0.46);
    g.gain.linearRampToValueAtTime(0,t+0.62);
  },
  shopBuf:null,shopGain:null,shopLoading:false,
  loadShop(){
    if(this.shopBuf||this.shopLoading||!this.ctx) return;
    this.shopLoading=true;
    const self=this;
    fetch('assets/audio/shop_ambience.ogg').then(function(r){return r.arrayBuffer();})
      .then(function(ab){ return self.ctx.decodeAudioData(ab); })
      .then(function(buf){
        self.shopBuf=buf;
        const src=self.ctx.createBufferSource(); src.buffer=buf; src.loop=true;
        const lp=self.ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=3400;
        const g=self.ctx.createGain(); g.gain.value=0;
        src.connect(lp); lp.connect(g); g.connect(self.master); src.start();
        self.shopGain=g;
      }).catch(function(){ self.shopLoading=false; });
  },
  /* level 0..1: how much shop hubbub you should hear */
  shop(level){
    if(!this.ctx) return;
    this.loadShop();
    if(this.shopGain) this.shopGain.gain.setTargetAtTime(clamp(level,0,1)*0.40,this.ctx.currentTime,0.35);
  },
  burst(opt){
    if(!this.ctx) return;
    const t=this.ctx.currentTime, len=Math.floor(this.ctx.sampleRate*opt.dur);
    const buf=this.ctx.createBuffer(1,len,this.ctx.sampleRate), d=buf.getChannelData(0);
    for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*(1-i/len);
    const src=this.ctx.createBufferSource(); src.buffer=buf;
    const f=this.ctx.createBiquadFilter(); f.type=opt.type||'bandpass';
    f.frequency.setValueAtTime(opt.f0||1200,t); f.Q.value=opt.q||1.1;
    if(opt.f1) f.frequency.linearRampToValueAtTime(opt.f1,t+opt.dur);
    const g=this.ctx.createGain(); g.gain.value=0;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t);
    g.gain.setValueAtTime(0,t);
    g.gain.linearRampToValueAtTime(opt.vol||0.09,t+0.02);
    g.gain.exponentialRampToValueAtTime(0.0001,t+opt.dur);
  },
  bell(){
    if(!this.ctx) return;
    const t=this.ctx.currentTime, master=this.ctx.createGain();
    master.gain.value=1; master.connect(this.master);
    [[1568,0,0.13],[2349,0.10,0.10]].forEach(function(p){
      const o=this.ctx.createOscillator(); o.type='sine'; o.frequency.value=p[0];
      const og=this.ctx.createGain(); og.gain.value=0;
      o.connect(og); og.connect(master);
      o.start(t+p[1]); o.stop(t+p[1]+0.9);
      og.gain.setValueAtTime(0,t+p[1]);
      og.gain.linearRampToValueAtTime(p[2],t+p[1]+0.012);
      og.gain.exponentialRampToValueAtTime(0.0001,t+p[1]+0.85);
    },this);
  },
  paper(){ this.burst({dur:0.22,f0:2200,f1:1400,q:0.9,vol:0.075}); },
  chair(){ this.burst({dur:0.34,f0:820,f1:380,q:1.6,vol:0.06,type:'bandpass'}); },
  distantHorn(){
    if(!this.ctx) return;
    const t=this.ctx.currentTime;
    const g=this.ctx.createGain(); g.gain.value=0; g.connect(this.master);
    const f=this.ctx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=900; f.connect(g);
    const o=this.ctx.createOscillator(); o.type='square'; o.frequency.value=rnd(330,480);
    o.connect(f); o.start(t); o.stop(t+0.5);
    g.gain.setValueAtTime(0,t);
    g.gain.linearRampToValueAtTime(0.028,t+0.05);
    g.gain.linearRampToValueAtTime(0,t+0.5);
  }
};
function horn(){ Sound.init(); Sound.horn(); try{ chatterHorn(); }catch(e){} }

/* ================= p89: كلام الشارع ================= */
const CHATTER={
  stars:['الشرطة! اجرى يا عم','اقفل ع البوليس يا أسطى','دول بيدوّروا عليك يا بيه!'],
  fast:['على مهلك يا مجنون!','رايح فين بالسرعة دي؟','الشوارع مش حلبة يا بيه'],
  nitro:['إيه النار دي ورا العربية؟','يا واد على السرعة!','العربية بتطير ولا إيه؟'],
  night:['الدنيا ليلت، خد بالك في السواقة','الشارع هدي خلاص','يلا نروح البيت بقى'],
  tuktuk:['التوك توك بيدخل كل حتة','فاضل توك توك يا أسطى؟'],
  shop:['حلويات أولاد شبانة دي حكاية','هات كيلو بسبوسة يا معلم'],
  honk:['خد بالك يا أسطى!','إيه الكلاكس ده كله!','ماشي ماشي، عدّيت'],
  default:['الدنيا زحمة النهاردة','الجو حر النهاردة','ربنا يستر على الشارع','أولاد شبانة فتحوا من بدري']
};
let chatterCool=7;
function chatterLine(ctx){
  const a=CHATTER[ctx]||CHATTER.default;
  return a[Math.floor(Math.random()*a.length)];
}
function chatterNear(maxD){
  let best=null,bd=maxD*maxD;
  for(const o of peds){
    if(!o||!o.p||!o.p.group) continue;
    const dx=o.p.group.position.x-player.pos.x, dz=o.p.group.position.z-player.pos.z;
    const d2=dx*dx+dz*dz;
    if(d2<bd&&d2>9){ bd=d2; best=o; }
  }
  return best;
}
function chatterSay(ctx,maxD){
  const o=chatterNear(maxD||32);
  if(!o) return false;
  const q=o.p.group.position;
  bubble(q.x,2.5,q.z,chatterLine(ctx));
  return true;
}
function chatterContext(){
  const v=state.driving;
  if(state.stars>0) return 'stars';
  if(nitro.on) return 'nitro';
  if(v&&v.type==='tuktuk') return 'tuktuk';
  if(v&&Math.abs(v.speed)>18) return 'fast';
  if(state.time>=20||state.time<6) return 'night';
  if(player.pos.x>SHOP.x0-12&&player.pos.x<SHOP.x1+8&&player.pos.z>SHOP.z0-8&&player.pos.z<SHOP.z1+10) return 'shop';
  return 'default';
}
function chatterHorn(){
  if(Math.random()<0.55) chatterSay('honk',22);
}
function chatterTick(dt){
  dt=dt||0.016;
  chatterCool-=dt;
  if(chatterCool>0) return;
  chatterCool=9+Math.random()*7;
  if(!state.playing) return;
  chatterSay(chatterContext(),34);
}

/* ================= p90: مطر ================= */
const rain={on:false,t:rnd(45,110),drops:null,count:0,flash:0,thunderCool:8,level:0,applied:false,baseNear:0,baseFar:0,seed:null,pos:null};
function buildRain(n){
  if(rain.drops){
    scene.remove(rain.drops);
    try{ rain.drops.geometry.dispose(); rain.drops.material.dispose(); }catch(e){}
    rain.drops=null;
  }
  rain.count=n;
  rain.pos=new Float32Array(n*6);
  rain.seed=new Float32Array(n*3);
  for(let i=0;i<n;i++){
    rain.seed[i*3]=rnd(-32,32);
    rain.seed[i*3+1]=rnd(0,26);
    rain.seed[i*3+2]=rnd(-32,32);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(rain.pos,3));
  const mat=new THREE.LineBasicMaterial({color:0xbcd6ff,transparent:true,opacity:0.42,depthWrite:false});
  const ls=new THREE.LineSegments(geo,mat);
  ls.frustumCulled=false;
  ls.visible=false;
  scene.add(ls);
  rain.drops=ls;
}
const RAIN_GREY=new THREE.Color(0x8fa0b4);
function applyRainAtmosphere(k){
  if(k<=0.002){
    if(rain.applied){ scene.fog.near=rain.baseNear; scene.fog.far=rain.baseFar; rain.applied=false; }
    return;
  }
  if(!rain.applied){ rain.baseNear=scene.fog.near; rain.baseFar=scene.fog.far; rain.applied=true; }
  scene.fog.near=lerp(rain.baseNear,30,k);
  scene.fog.far=lerp(rain.baseFar,Math.min(rain.baseFar,320),k);
  scene.fog.color.lerp(RAIN_GREY,k*0.35);
}
/* --- p91: شمسيات المطر وشوارع مبلولة --- */
const UMB_COLORS=[0xc0392b,0x2a4d8f,0x22242a,0x2f7a4a,0xd9a62b,0x8e44ad];
const umbCanopyGeo=new THREE.ConeGeometry(0.56,0.34,9,1,true);
const umbStickGeo=new THREE.CylinderGeometry(0.018,0.018,0.9,6);
const umbMatCache={};
function buildUmbrella(col){
  const g=new THREE.Group();
  let m=umbMatCache[col];
  if(!m){ m=new THREE.MeshStandardMaterial({color:col,roughness:0.78,side:THREE.DoubleSide}); umbMatCache[col]=m; }
  const canopy=new THREE.Mesh(umbCanopyGeo,m);
  canopy.position.y=0.14; canopy.castShadow=true; g.add(canopy);
  const stick=new THREE.Mesh(umbStickGeo,new THREE.MeshStandardMaterial({color:0x2b2b2f,roughness:0.85}));
  stick.position.y=-0.30; g.add(stick);
  g.position.set(0.14,1.92,0.02);
  g.rotation.z=-0.15;
  g.visible=false;
  return g;
}
function updateUmbrellas(k){
  const show=k>0.3;
  for(const o of peds){
    if(!o||!o.p||!o.p.group) continue;
    if(!o.p.umb){
      if(!show) continue;
      o.p.umb=buildUmbrella(UMB_COLORS[(Math.random()*UMB_COLORS.length)|0]);
      o.p.group.add(o.p.umb);
    }
    o.p.umb.visible=show;
  }
}
const wetRoad={applied:false,rough:0.82,metal:0.05,color:null};
function applyWetRoad(k){
  if(!asphaltMat) return;
  if(!wetRoad.color) wetRoad.color=asphaltMat.color.clone();
  if(k<=0.002){
    if(wetRoad.applied){
      asphaltMat.roughness=wetRoad.rough;
      asphaltMat.metalness=wetRoad.metal;
      asphaltMat.color.copy(wetRoad.color);
      wetRoad.applied=false;
    }
    return;
  }
  if(!wetRoad.applied){ wetRoad.rough=asphaltMat.roughness; wetRoad.metal=asphaltMat.metalness; wetRoad.applied=true; }
  asphaltMat.roughness=lerp(wetRoad.rough,0.22,k);
  asphaltMat.metalness=lerp(wetRoad.metal,0.55,k);
  asphaltMat.color.copy(wetRoad.color).multiplyScalar(1-0.18*k);
}
function setRain(on){
  if(!rain.drops) buildRain(PERF.on?650:1100);
  rain.on=!!on;
  rain.drops.visible=rain.on;
  rain.t=rain.on?rnd(60,120):rnd(90,220);
  if(!rain.on){ rain.level=0; applyRainAtmosphere(0); }
  return rain.on;
}
function updateRain(dt){
  dt=dt||0.016;
  if(!rain.drops) buildRain(PERF.on?650:1100);
  rain.t-=dt;
  if(rain.t<=0){
    if(rain.on){
      rain.on=false; rain.drops.visible=false; rain.t=rnd(110,240);
      showZone('المطر وقف');
    } else {
      const night=state.time>=19||state.time<6;
      if(Math.random()<(night?0.55:0.28)){
        rain.on=true; rain.drops.visible=true; rain.t=rnd(50,110);
        showZone('الدنيا بتمطر — خد بالك في السواقة');
      } else rain.t=rnd(60,140);
    }
  }
  if(!rain.on){
    rain.level=Math.max(0,rain.level-dt*0.7);
    applyRainAtmosphere(rain.level);
    try{ updateUmbrellas(rain.level); applyWetRoad(rain.level); }catch(e){}
    return;
  }
  rain.level=Math.min(1,rain.level+dt*0.7);
  const p=rain.pos, sd=rain.seed, n=rain.count;
  const px=player.pos.x, pz=player.pos.z;
  const fall=34*dt, drift=1.6*dt;
  for(let i=0;i<n;i++){
    const j=i*3;
    sd[j+1]-=fall;
    sd[j]+=drift;
    if(sd[j+1]<0){ sd[j+1]+=26; sd[j]=rnd(-32,32); sd[j+2]=rnd(-32,32); }
    if(sd[j]>32) sd[j]-=64;
    const x=px+sd[j], y=sd[j+1], z=pz+sd[j+2];
    const k=i*6;
    p[k]=x; p[k+1]=y; p[k+2]=z;
    p[k+3]=x-0.12; p[k+4]=y+0.9; p[k+5]=z;
  }
  rain.drops.geometry.attributes.position.needsUpdate=true;
  rain.thunderCool-=dt;
  if(rain.thunderCool<=0 && Math.random()<dt*0.16){
    rain.thunderCool=rnd(7,18);
    rain.flash=0.16;
    try{ Sound.thunder(); }catch(e){}
  }
  if(rain.flash>0){
    rain.flash-=dt;
    ambient.intensity+=1.9*Math.max(0,rain.flash/0.16);
  }
  applyRainAtmosphere(rain.level);
  try{ updateUmbrellas(rain.level); applyWetRoad(rain.level); }catch(e){}
}

/* ================= enter / exit ================= */
function nearestVehicle(){
  let best=null, bd=4.5;
  for(const v of vehicles){
    if(v===state.driving||v.blockade) continue;
    const d=Math.hypot(v.obj.position.x-player.pos.x, v.obj.position.z-player.pos.z);
    if(d<bd){ bd=d; best=v; }
  }
  return best;
}
function toggleVehicle(){
  Sound.init();
  if(state.driving){
    const v=state.driving;
    state.lastVeh=v;
    state.driving=null;
    const side=Math.cos(v.heading)>=0?1:-1;
    player.pos.set(v.obj.position.x+side*2.0, 0, v.obj.position.z+(side>0?-1.6:1.6));
    player.pos.x=clamp(player.pos.x,-190,190);
    player.pos.z=clamp(player.pos.z,-190,190);
    player.mesh.position.copy(player.pos); player.mesh.visible=true;
    v.speed=0;
    state.camDist=7.2;
    $('bCar').textContent='اركب';
    $('speedo').style.display='none';
    if(elFuelWrap) elFuelWrap.classList.remove('on');
  } else {
    const v=nearestVehicle();
    if(!v) return;
    if(v.showroom && !v.mine){ showZone('العربية دي للبيع — '+money(v.price||0)+' ج.م. دوس اشتري'); return; }
    state.driving=v;
    if(v.parked && !v.mine && !v.stolen){
      v.stolen=true;
      addStar(1);
      bubble(player.pos.x,2.3,player.pos.z,'العربية دي مش بتاعتك!');
    }
    player.mesh.visible=false;
    if(state.camDist<7.6) state.camDist=8.6;
    $('bCar').textContent='انزل';
    $('speedo').style.display='flex';
  }
}

/* ================= time of day ================= */
const dayTop=new THREE.Color(0x2f6fbf), dayBot=new THREE.Color(0xd3e8f8);
const duskTop=new THREE.Color(0x4b3f72), duskBot=new THREE.Color(0xf3a45c);
const nightTop=new THREE.Color(0x04060e), nightBot=new THREE.Color(0x101c33);
const sunDir=new THREE.Vector3();
let nightF=0;
function setTimeOfDay(h){
  const ang=((h-6)/12)*Math.PI;
  const elev=Math.sin(ang);
  sunDir.set(Math.cos(ang)*0.96, Math.max(elev,-0.35), 0.16).normalize();
  const d=clamp(elev*1.7,0,1);
  const dusk=clamp(1-Math.abs(elev)/0.26,0,1);
  const top=nightTop.clone().lerp(dayTop,d).lerp(duskTop,dusk*0.72);
  const bot=nightBot.clone().lerp(dayBot,d).lerp(duskBot,dusk*0.82);
  skyUni.top.value.copy(top);
  skyUni.bot.value.copy(bot);
  skyUni.sunDir.value.copy(sunDir);
  skyUni.night.value=clamp(1-d*3,0,1);
  scene.fog.color.copy(bot).lerp(top,0.18);
  sun.position.set(sunDir.x*160, Math.max(sunDir.y,0.05)*160, sunDir.z*160);
  sun.intensity=Math.pow(clamp(elev,0,1),0.55)*3.4;
  sun.color.setRGB(1, lerp(0.72,0.96,clamp(elev,0,1)), lerp(0.45,0.88,clamp(elev,0,1)));
  hemi.intensity=1.08+clamp(elev,0,1)*0.85;
  if(envNight&&envDay){
    const want=(elev<0.03)?envNight:envDay;
    if(scene.environment!==want) scene.environment=want;
  }
  hemi.color.setHSL(0.58,0.5,lerp(0.25,0.75,clamp(elev,0,1)));
  hemi.groundColor.setHSL(0.09,0.35,lerp(0.12,0.55,clamp(elev,0,1)));
  ambient.intensity=clamp(-elev,0,1)*0.95+0.50;
  ambient.color.setHSL(0.58,lerp(0.55,0.10,clamp(elev,0,1)),lerp(0.26,0.74,clamp(elev,0,1)));
  nightF=clamp((0.12-elev)/0.22,0,1);
  /* no point lights in tier 2: lift the ambient/hemisphere and switch on the flat warm fill */
  if(PERF.level>=2){
    hemi.intensity*=1.18;
    ambient.intensity+=nightF*0.35;
    if(nightFill) nightFill.intensity=nightF*0.3;
  }
  for(const m of facadeMats) m.emissiveIntensity=nightF*1.15;
  darkGlassMat.emissiveIntensity=0.42+nightF*1.9;
  lampHeadMat.emissiveIntensity=nightF*3.0;
  const glowK=PERF.level>=2?0.85:0.75, poolK=PERF.level>=2?0.55:0.5;
  for(const s of lampGlows) s.material.opacity=nightF*glowK;
  for(const s of lampPools) s.material.opacity=nightF*poolK;
  for(const l of cartLights) l.intensity=nightF*4.6;
  const fl=0.86+0.14*Math.sin(performance.now()*0.007)+0.07*Math.sin(performance.now()*0.019);
  for(const l of potLights) l.intensity=nightF*6.0*fl;
  for(const s of potGlows) s.material.opacity=nightF*0.55*fl;
  starMat.opacity=nightF*0.9;
  fill.intensity=nightF*(PERF.level>=2?17:9);
  const hh=Math.floor(h)%24, mm=Math.floor((h%1)*60);
  $('clock').textContent=String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0');
}

/* ================= collisions ================= */
function resolveCircle(pos,r){
  for(let i=0;i<colliders.length;i++){
    const c=colliders[i];
    const nx=clamp(pos.x,c.x0,c.x1), nz=clamp(pos.z,c.z0,c.z1);
    let dx=pos.x-nx, dz=pos.z-nz;
    const d2=dx*dx+dz*dz;
    if(d2<r*r){
      if(d2>1e-6){
        const d=Math.sqrt(d2);
        pos.x=nx+dx/d*r; pos.z=nz+dz/d*r;
      } else {
        const left=pos.x-c.x0, right=c.x1-pos.x, front=pos.z-c.z0, back=c.z1-pos.z;
        const m=Math.min(left,right,front,back);
        if(m===left) pos.x=c.x0-r;
        else if(m===right) pos.x=c.x1+r;
        else if(m===front) pos.z=c.z0-r;
        else pos.z=c.z1+r;
      }
    }
  }
}
function hits(x,z,r){
  for(let i=0;i<colliders.length;i++){
    const c=colliders[i];
    const nx=clamp(x,c.x0,c.x1), nz=clamp(z,c.z0,c.z1);
    const dx=x-nx, dz=z-nz;
    if(dx*dx+dz*dz<r*r) return true;
  }
  return false;
}
/* parked cars are real obstacles: give each one a box that follows it, and drop the box the
   moment it is driven or moves */
function vehicleBox(v){
  const hw=v.wid/2+0.12, hl=v.len/2+0.12;
  const sa=Math.abs(Math.sin(v.heading)), ca=Math.abs(Math.cos(v.heading));
  const ex=hw*ca+hl*sa, ez=hw*sa+hl*ca;
  return {x0:v.obj.position.x-ex, x1:v.obj.position.x+ex, z0:v.obj.position.z-ez, z1:v.obj.position.z+ez};
}
/* moving traffic is not in the collider list (police and the traffic itself must keep flowing),
   but the player's car should not slide through a microbus */
function trafficBlocked(x,z,r){
  for(const t of traffic){
    const ex=t.len/2+0.1, ez=t.wid/2+0.1;
    const nx=clamp(x,t.obj.position.x-ex,t.obj.position.x+ex);
    const nz=clamp(z,t.obj.position.z-ez,t.obj.position.z+ez);
    const dx=x-nx, dz=z-nz;
    if(dx*dx+dz*dz<r*r) return true;
  }
  return false;
}
/* p40: traffic brakes for anything that is really in its path (measured on the boxes'
   overlap, so a car parked at the kerb does not stop the whole street), honks, and if the
   PLAYER sits in the lane it squeezes past on the side that has room. */
const TRAFFIC_HONKS=['بِيب بِيب!','حد يعدّي يا جماعة!','على جنب يا بيه!','ماشي يا معلم، فكّنا!'];
function trafficBlocker(v){
  const myZ=v.obj.position.z;
  let best=null, bestGap=1e9;
  const test=function(ox,oz,hw,hl,kind){
    const overlap=v.wid/2+hw-Math.abs(oz-myZ);
    if(overlap<(kind==='ped'?0.3:(kind==='player'?0.5:0.8))) return;
    const ahead=(ox-v.obj.position.x)*v.dir;
    const gap=ahead-(v.len/2+hl);
    if(gap>-3.2 && gap<15 && gap<bestGap){ bestGap=gap; best={ox:ox,oz:oz,hw:hw,gap:gap,kind:kind}; }
  };
  for(const o of vehicles){
    if(o===v) continue;
    test(o.obj.position.x,o.obj.position.z,o.wid/2,o.len/2,o===state.driving?'player':'veh');
  }
  if(!state.driving) test(player.pos.x,player.pos.z,0.55,0.55,'ped');
  /* people on the crossing: a car waits for them instead of driving through the crowd */
  for(const o of crossers){
    const p=o.p.group.position;
    if(Math.abs(p.x-v.obj.position.x)<40) test(p.x,p.z,0.45,0.45,'ped');
  }
  return best;
}
function syncVehicleColliders(){
  for(const v of vehicles){
    const want=(v.parked||(v.roadblock&&Math.abs(v.speed)<1)) && v!==state.driving && !v.blockade;
    if(want){
      const b=vehicleBox(v);
      if(!v.col){ v.col=b; colliders.push(b); }
      else { v.col.x0=b.x0; v.col.x1=b.x1; v.col.z0=b.z0; v.col.z1=b.z1; }
    } else if(v.col){
      const i=colliders.indexOf(v.col);
      if(i>=0) colliders.splice(i,1);
      v.col=null;
    }
  }
}
function dropVehicleCollider(v){
  if(!v.col) return;
  const i=colliders.indexOf(v.col);
  if(i>=0) colliders.splice(i,1);
  v.col=null;
}
function groundY(x,z){
  if(Math.abs(z)>9 && Math.abs(z)<13 && Math.abs(x)<STREET_LEN) return 0.26;
  if(Math.abs(x-CROSS_X)>9 && Math.abs(x-CROSS_X)<13) return 0.26;
  if(x>SHOP.x0 && x<SHOP.x1 && z>SHOP.z0 && z<SHOP.z1) return 0.14;
  return 0;
}

/* ================= camera ================= */
const camPos=new THREE.Vector3();
const camLook=new THREE.Vector3();
let camInit=false;
function updateCamera(dt,tx,ty,tz,dist){
  const inShop=(tx>SHOP.x0-1 && tx<SHOP.x1+1 && tz>SHOP.z0-1 && tz<SHOP.z1+1);
  if(inShop){ dist=Math.min(dist,3.6); state.camPitch=Math.max(state.camPitch,0.34); }
  const cp=Math.cos(state.camPitch), sp=Math.sin(state.camPitch);
  let d=dist;
  let dx=Math.sin(state.camYaw)*cp, dz=Math.cos(state.camYaw)*cp;
  // pull in when blocked
  for(let s=1;s<=5;s++){
    const f=d*s/5;
    const px=tx+dx*f, pz=tz+dz*f;
    if(hits(px,pz,0.7)){ d=d*(s-1)/5; break; }
  }
  d=Math.max(d,1.6);
  const want=new THREE.Vector3(tx+dx*d, ty+sp*d, tz+dz*d);
  if(want.y<0.8) want.y=0.8;
  if(!camInit){ camPos.copy(want); camLook.set(tx,ty,tz); camInit=true; }
  const k=1-Math.exp(-dt*6.2);
  camPos.lerp(want,k);
  camLook.lerp(new THREE.Vector3(tx,ty,tz),1-Math.exp(-dt*9));
  camera.position.copy(camPos);
  camera.lookAt(camLook);
}

/* ================= minimap ================= */
const mapCanvas=$('map');
const mctx=mapCanvas.getContext('2d');
const MAPW=232, MAPR=MAPW/2, MSCALE=1.5;
function drawMinimap(){
  const px=player.pos.x, pz=player.pos.z;
  const tx=function(x){ return MAPR+(x-px)*MSCALE; };
  const tz=function(z){ return MAPR+(z-pz)*MSCALE; };
  mctx.fillStyle='#33352f'; mctx.fillRect(0,0,MAPW,MAPW);
  // roads
  mctx.fillStyle='#63645e';
  mctx.fillRect(0,tz(-9),MAPW,18*MSCALE);
  mctx.fillRect(tx(CROSS_X-9),0,18*MSCALE,MAPW);
  // buildings
  mctx.fillStyle='#4a4b45';
  for(let i=0;i<colliders.length;i++){
    const c=colliders[i];
    const x=tx(c.x0), y=tz(c.z0), w=(c.x1-c.x0)*MSCALE, h=(c.z1-c.z0)*MSCALE;
    if(x+w<0||y+h<0||x>MAPW||y>MAPW) continue;
    mctx.fillRect(x,y,w,h);
  }
  // street event
  if(state.event){
    const ex=tx(state.event.x), ey=tz(state.event.z);
    if(ex>-12&&ey>-12&&ex<MAPW+12&&ey<MAPW+12){
      const pl=3.2+1.1*Math.sin(performance.now()/220);
      mctx.strokeStyle='#ffd24f'; mctx.lineWidth=2;
      mctx.beginPath(); mctx.arc(ex,ey,pl+2.6,0,6.283); mctx.stroke();
      mctx.fillStyle='#ff5a10';
      mctx.beginPath(); mctx.arc(ex,ey,3.0,0,6.283); mctx.fill();
    }
  }
  // garage
  mctx.fillStyle='#2f9e6f';
  mctx.fillRect(tx(GARAGE.x0),tz(GARAGE.z0),(GARAGE.x1-GARAGE.x0)*MSCALE,(GARAGE.z1-GARAGE.z0)*MSCALE);
  // car lot
  mctx.fillStyle='#f2c14e';
  mctx.fillRect(tx(LOT.x0),tz(LOT.z0),(LOT.x1-LOT.x0)*MSCALE,(LOT.z1-LOT.z0)*MSCALE);
  mctx.fillStyle='#1b2230';
  mctx.font='700 9px Cairo, Tahoma, sans-serif';
  mctx.textAlign='center';
  mctx.fillText('معرض',tx((LOT.x0+LOT.x1)/2),tz((LOT.z0+LOT.z1)/2)+3);
  // shop
  mctx.fillStyle='#e01127';
  mctx.fillRect(tx(SHOP.x0),tz(SHOP.z0),(SHOP.x1-SHOP.x0)*MSCALE,(SHOP.z1-SHOP.z0)*MSCALE);
  // race checkpoint
  if(state.race){
    const rc=RACE_CPS[state.race.i];
    if(rc){
      const rx=tx(rc[0]), ry=tz(rc[1]);
      if(rx>-12&&ry>-12&&rx<MAPW+12&&ry<MAPW+12){
        const pl=3.4+1.2*Math.sin(performance.now()/200);
        mctx.strokeStyle='#38c6ff'; mctx.lineWidth=2;
        mctx.beginPath(); mctx.arc(rx,ry,pl+2.4,0,6.283); mctx.stroke();
        mctx.fillStyle='#38c6ff';
        mctx.beginPath(); mctx.arc(rx,ry,2.8,0,6.283); mctx.fill();
      }
    }
  }
  // fuel station
  mctx.fillStyle='#2f9e6f';
  mctx.beginPath(); mctx.arc(tx(STATION.x),tz(STATION.z),4.4,0,6.283); mctx.fill();
  mctx.strokeStyle='#ffffff'; mctx.lineWidth=1.2; mctx.stroke();
  // cars
  mctx.fillStyle='#e8e8e8';
  for(const v of vehicles){
    if(v===state.driving) continue;
    mctx.fillRect(tx(v.obj.position.x)-2,tz(v.obj.position.z)-2,4,4);
  }
  // police (flashing red/blue)
  const ph=(performance.now()/220)%2;
  for(const p2 of police){
    const x=tx(p2.obj.position.x), y=tz(p2.obj.position.z);
    if(x<-8||y<-8||x>MAPW+8||y>MAPW+8) continue;
    mctx.fillStyle=ph<1?'#ff2b2b':'#2b6bff';
    mctx.beginPath(); mctx.arc(x,y,4.2,0,6.283); mctx.fill();
    mctx.strokeStyle='#ffffff'; mctx.lineWidth=1.2; mctx.stroke();
  }
  // player
  const cx=MAPR, cy=MAPR;
  mctx.save();
  mctx.translate(cx,cy);
  mctx.rotate(-(state.driving?state.driving.heading:player.heading)+Math.PI);
  mctx.fillStyle='#ffd34d';
  mctx.beginPath(); mctx.moveTo(0,-9); mctx.lineTo(6,7); mctx.lineTo(0,3.5); mctx.lineTo(-6,7); mctx.closePath(); mctx.fill();
  mctx.strokeStyle='#1a1a1a'; mctx.lineWidth=1.6; mctx.stroke();
  mctx.restore();
  // north marker
  mctx.fillStyle='rgba(255,255,255,.75)'; mctx.font='700 15px Cairo, Tahoma, sans-serif'; mctx.textAlign='center';
  mctx.fillText('ش',MAPR,18);
}

/* ================= HUD ================= */
const elPrompt=$('prompt'), elZone=$('zone'), elSpd=$('spd'), elHelp=$('bHelp');
const elFuelWrap=$('fuelwrap'), elFuelBar=$('fuelbar');
const elTalk=$('talk'), elTalkWho=$('talkWho'), elTalkLine=$('talkLine');
let zoneTimer=0;
function showZone(text){
  elZone.textContent=text; elZone.style.opacity='1'; zoneTimer=3.2;
}
let flashEl=null, flashTO=0;
function flashRed(a){
  if(!flashEl){
    flashEl=document.createElement('div');
    flashEl.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:60;opacity:0;transition:opacity .3s ease-out;background:radial-gradient(ellipse at center, rgba(255,40,40,0) 42%, rgba(180,0,0,0.85) 100%)';
    document.body.appendChild(flashEl);
  }
  flashEl.style.opacity=a;
  clearTimeout(flashTO);
  flashTO=setTimeout(function(){ flashEl.style.opacity=0; },280);
}

let flashGEl=null, flashGTO=0;
function flashGreen(a){
  if(!flashGEl){
    flashGEl=document.createElement('div');
    flashGEl.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:60;opacity:0;transition:opacity .45s ease-out;background:radial-gradient(ellipse at center, rgba(40,255,120,0) 46%, rgba(0,150,60,0.6) 100%)';
    document.body.appendChild(flashGEl);
  }
  flashGEl.style.opacity=a;
  clearTimeout(flashGTO);
  flashGTO=setTimeout(function(){ flashGEl.style.opacity=0; },420);
}

/* ================= update ================= */
const tmpV=new THREE.Vector3();
function updatePlayer(dt){
  let ix=state.joy.x, iy=-state.joy.y;
  if(keys['w']||keys['arrowup']) iy+=1;
  if(keys['s']||keys['arrowdown']) iy-=1;
  if(keys['a']||keys['arrowleft']) ix-=1;
  if(keys['d']||keys['arrowright']) ix+=1;
  const mag=Math.hypot(ix,iy);
  if(mag>1){ ix/=mag; iy/=mag; }
  const maxSpd=state.running?5.6:2.4;
  const target=Math.hypot(ix,iy)*maxSpd;
  player.speed=lerp(player.speed,target,1-Math.exp(-dt*10));
  if(Math.hypot(ix,iy)>0.02){
    const fx=-Math.sin(state.camYaw), fz=-Math.cos(state.camYaw);
    const rx=Math.cos(state.camYaw), rz=-Math.sin(state.camYaw);
    let dx=fx*iy+rx*ix, dz=fz*iy+rz*ix;
    const dl=Math.hypot(dx,dz)||1;
    dx/=dl; dz/=dl;
    const wantHeading=Math.atan2(dx,dz);
    let diff=wantHeading-player.heading;
    while(diff>Math.PI) diff-=Math.PI*2;
    while(diff<-Math.PI) diff+=Math.PI*2;
    player.heading+=diff*Math.min(1,dt*12);
    player.pos.x+=dx*player.speed*dt;
    player.pos.z+=dz*player.speed*dt;
  }
  player.pos.x=clamp(player.pos.x,-195,195);
  player.pos.z=clamp(player.pos.z,-195,195);
  resolveCircle(player.pos,0.42);
  const gy=groundY(player.pos.x,player.pos.z);
  player.pos.y=lerp(player.pos.y,gy,1-Math.exp(-dt*12));
  player.mesh.position.copy(player.pos);
  player.mesh.rotation.y=player.heading;
  if(playerChar) updatePlayerAnim(playerChar,dt,player.speed);
  else walkPerson(playerPerson,state.t,player.speed);
  /* p61: on foot the traffic is dangerous now - a car that clips you hurts, and you
     heal slowly once you are clear of it. Food in the shop is the fast way back. */
  if((state.hurtCool||0)>0) state.hurtCool-=dt;
  if(!state.driving){
    if((state.hurtCool||0)<=0){
      const list=traffic.concat(vehicles);
      for(let i=0;i<list.length;i++){
        const v=list[i];
        const sp=Math.abs(v.speed||0);
        if(sp<3.2) continue;
        const dx=player.pos.x-v.obj.position.x, dz=player.pos.z-v.obj.position.z;
        if(dx*dx+dz*dz<2.8){
          const dmg=Math.round(clamp(sp*0.95,6,22));
          state.hp=Math.max(0,state.hp-dmg);
          state.hurtCool=2.8;
          flashRed(0.5);
          updateHUD();
          const dl=Math.hypot(dx,dz)||1;
          player.pos.x=clamp(player.pos.x+dx/dl*1.5,-195,195);
          player.pos.z=clamp(player.pos.z+dz/dl*1.5,-195,195);
          bubble(player.pos.x,2.2,player.pos.z,pick(['خد بالك من العربيات!','يا خبر!','حد شاف ده؟']));
          if(state.hp<=0){ busted(); return; }
          break;
        }
      }
    }
    if((state.hurtCool||0)<=0 && state.hp<100) state.hp=Math.min(100,state.hp+dt*1.1);
  }
}

let carSmoke=null;
function updateCarSmoke(v,dt){
  if(!carSmoke){
    if(v.hp>=50) return;
    const c=document.createElement('canvas'); c.width=c.height=64;
    const g=c.getContext('2d');
    const gr=g.createRadialGradient(32,32,2,32,32,31);
    gr.addColorStop(0,'rgba(52,52,56,0.95)'); gr.addColorStop(1,'rgba(52,52,56,0)');
    g.fillStyle=gr; g.beginPath(); g.arc(32,32,31,0,7); g.fill();
    const tex=new THREE.CanvasTexture(c);
    carSmoke=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false,opacity:0}));
    carSmoke.scale.set(3.6,3.6,1);
    world.add(carSmoke);
  }
  const dead=v.hp<=0;
  const k=dead?1:clamp((50-v.hp)/50,0,1);
  const t=performance.now()*0.004;
  carSmoke.position.set(v.obj.position.x+Math.sin(v.heading)*1.0, 1.35+0.16*Math.sin(t*2),
                       v.obj.position.z+Math.cos(v.heading)*1.1);
  carSmoke.material.opacity=k*(0.55+0.2*Math.sin(t*3));
  carSmoke.visible=k>0.01;
}
/* --- p87: نيترو — دفعة سرعة قصيرة بتحرق بنزين --- */
/* p88: تزويد العربية في الجراج — موتور/كاوتش/شحنة نيترو */
const upg={engine:0,tyre:0,nitro:0};
const nitro={on:false,charge:3.0,max:3.0};
nitro.max=3.0+1.2*upg.nitro;
let nitroFlames=null;
function buildNitroFlames(){
  const g=new THREE.Group();
  for(const dx of [-0.44,0.44]){
    const f=new THREE.Mesh(new THREE.ConeGeometry(0.28,1.7,12),
      new THREE.MeshBasicMaterial({color:0x3fb6ff,transparent:true,opacity:0.8,depthWrite:false}));
    f.rotation.x=Math.PI/2;              /* point backwards */
    f.position.set(dx,0.5,0);
    g.add(f);
    const core=new THREE.Mesh(new THREE.ConeGeometry(0.13,1.0,10),
      new THREE.MeshBasicMaterial({color:0xfff2c0,transparent:true,opacity:0.9,depthWrite:false}));
    core.rotation.x=Math.PI/2;
    core.position.set(dx,0.5,0);
    g.add(core);
  }
  g.visible=false;
  scene.add(g);
  nitroFlames=g;
}
function updateNitroVisual(v){
  if(!nitroFlames) buildNitroFlames();
  const on=nitro.on && nitro.charge>0 && v && Math.abs(v.speed)>1;
  nitroFlames.visible=!!on;
  if(!on) return;
  const back=0.5+Math.sin(performance.now()/45)*0.12;
  nitroFlames.position.set(v.obj.position.x-Math.sin(v.heading)*(v.len*0.5),
                          0.0,
                          v.obj.position.z-Math.cos(v.heading)*(v.len*0.5));
  nitroFlames.rotation.y=v.heading+Math.PI;
  nitroFlames.scale.set(1,1,back*1.5);
}
function nitroTick(dt){
  if(!state.driving){
    nitro.on=false;
    if(nitroFlames) nitroFlames.visible=false;
    return;
  }
  if(!nitro.on && nitro.charge<nitro.max) nitro.charge=Math.min(nitro.max,nitro.charge+dt*0.20);
  const el=document.getElementById('bNitro');
  if(el){
    el.style.display='flex';
    el.style.opacity=nitro.charge>0.25?'1':'0.45';
  }
  updateNitroVisual(state.driving);
}
function updateDriving(dt){
  const v=state.driving;
  const throttle=-state.joy.y;
  const steer=state.joy.x;
  if(keys['w']||keys['arrowup']) {}
  let th=throttle;
  if(keys['w']||keys['arrowup']) th=1;
  if(keys['s']||keys['arrowdown']) th=-1;
  if(th>0) v.speed+=th*10.5*dt;
  else if(th<0) v.speed+=th*9.5*dt;
  else v.speed*=1-0.85*dt;
  const hpK=v.hp>=50?1:(v.hp<=0?0.42:0.42+0.58*(v.hp/50));
  const fuelK=v.fuel<=0?0.3:1;
  /* نيترو: دفعة قصيرة، بتحرق بنزين، والشحنة بترجع لوحدها */
  const boosting=nitro.on && nitro.charge>0 && v.speed>1 && v.fuel>1;
  if(boosting){
    nitro.charge=Math.max(0,nitro.charge-dt);
    v.speed+=9.5*dt;
    v.fuel=Math.max(0,v.fuel-1.1*dt);
  }
  v.speed=clamp(v.speed,-7,v.maxSpeed*hpK*fuelK*(boosting?1.45:1)*(1+0.10*upg.engine));
  v.fuel=Math.max(0,v.fuel-Math.abs(v.speed)*dt*0.05);
  if(v.fuel<=0&&!v.fuelWarned){ v.fuelWarned=true; showZone('العربية خلص بنزين — فوّلها من البنزينة'); }
  else if(v.fuel<20&&v.fuel>0&&!v.fuelWarned){ v.fuelWarned=true; showZone('البنزين على الآخر — البنزينة على الشمال'); }
  if(elFuelWrap){ elFuelWrap.classList.add('on'); elFuelBar.style.width=Math.max(0,Math.min(100,v.fuel))+'%'; }
  const turn=1.35*(1+0.18*upg.tyre)*clamp(Math.abs(v.speed)/7,0,1);
  v.heading-=steer*turn*dt*Math.sign(v.speed||1);
  const nx=v.obj.position.x+Math.sin(v.heading)*v.speed*dt;
  const nz=v.obj.position.z+Math.cos(v.heading)*v.speed*dt;
  const r=v.wid*0.62;
  /* if a traffic car has already driven into us, let us move out of it instead of locking up */
  const inTraffic=trafficBlocked(v.obj.position.x,v.obj.position.z,r);
  if(!hits(nx,nz,r) && (inTraffic || !trafficBlocked(nx,nz,r))){
    v.obj.position.x=clamp(nx,-195,195);
    v.obj.position.z=clamp(nz,-195,195);
  } else {
    const imp=Math.abs(v.speed);
    v.speed*=-0.18;
    if(Math.abs(v.speed)<0.6) v.speed=0;
    if(imp>8){
      const wasFine=v.hp;
      v.hp=Math.max(0,v.hp-(imp-8)*2.4);
      if(state.job&&state.job.kind==='shop'&&!state.job.dmg){
        state.job.dmg=true;
        state.job.pay=Math.round(state.job.pay*0.6);
        showZone('الطلبية اتخربت من الخبطة — الأجر نقص');
      }
      if(wasFine>0&&v.hp<=0) showZone('العربية باظت — كلم الأسطى سيد يصلّحها');
      else if(wasFine>=50&&v.hp<50) showZone('العربية بقت تعبانة — الأسطى سيد بيصلّح');
    }
  }
  updateCarSmoke(v,dt);
  v.obj.rotation.y=v.heading;
  v.wheelSpin+=v.speed*dt/0.36;
  for(const w of v.wheels) w.rotation.x=v.wheelSpin;
  Sound.engine(v.speed);
  elSpd.textContent=Math.round(Math.abs(v.speed)*3.6);
  player.pos.set(v.obj.position.x,0,v.obj.position.z);
}

function updateTraffic(dt){
  for(const v of traffic){
    let target=v.cruise;
    if(rain.on&&rain.level>0.3) target*=0.78;
    for(const o of traffic){
      if(o===v||o.lane!==v.lane||o.dir!==v.dir) continue;
      const ahead=(o.obj.position.x-v.obj.position.x)*v.dir;
      if(ahead>0&&ahead<15) target=Math.min(target,Math.max(0,(ahead-7)*1.3));
    }
    // brake for whatever is really in our path, then honk and squeeze past if it stays there
    if((v.pushThrough||0)>0) v.pushThrough-=dt;
    const blocked=(v.pushThrough||0)>0?null:trafficBlocker(v);
    if(blocked) target=Math.min(target,Math.max(0,(blocked.gap-1.2)*1.9));
    if(blocked&&v.speed<0.9) v.stuck=(v.stuck||0)+dt;
    else v.stuck=Math.max(0,(v.stuck||0)-dt*1.8);
    if((v.honkCool||0)>0) v.honkCool-=dt;
    if(v.stuck>1.5&&(v.honkCool||0)<=0){
      const hd=Math.hypot(player.pos.x-v.obj.position.x,player.pos.z-v.obj.position.z);
      if(hd<48){
        bubble(v.obj.position.x,2.2,v.obj.position.z,pick(TRAFFIC_HONKS));
        if(Sound&&Sound.angryHorn) Sound.angryHorn(1-hd/60);
      }
      v.honkCool=7;
    }
    /* never let a jam last forever - except for the player's own car, which can always move */
    if(v.stuck>14){ v.stuck=0; v.passZ=undefined; if(blocked&&blocked.kind!=='player') v.pushThrough=4; }
    /* the player is parked in the lane: creep past on whichever side has room */
    if(v.passZ!==undefined&&(v.passX-v.obj.position.x)*v.dir<-3.5) v.passZ=undefined;
    if(blocked&&blocked.kind==='player'&&v.stuck>2.2){
      const need=v.wid/2+blocked.hw+0.4;
      const stale=v.passZ===undefined||Math.abs(v.obj.position.z-blocked.oz)<need;
      if(stale){
        const half=v.lane>0?1:-1;
        const cands=[v.lane+2.3,v.lane-2.3].map(function(z){
          return half>0?clamp(z,1.5,7.3):clamp(z,-7.3,-1.5);
        });
        let chosen=null;
        for(const zc of cands){
          if(Math.abs(zc-blocked.oz)>need){ chosen=zc; break; }
        }
        /* no room on either side: wait behind the player's car instead of driving through it */
        if(chosen!==null){ v.passZ=chosen; v.passX=blocked.ox; }
      }
      target=Math.min(target,6.5);
    }
    /* microbus pulls up at the corner, drops riders, then moves on */
    if(v.type==='microbus'){
      if(v.stopPhase===undefined){ v.stopX=v.obj.position.x+v.dir*rnd(60,170); v.stopPhase='run'; v.dwell=0; }
      if(v.stopPhase==='run'){
        const d=(v.stopX-v.obj.position.x)*v.dir;
        if(d<26&&d>-5) v.stopPhase='brake';
      } else if(v.stopPhase==='brake'){
        const d=(v.stopX-v.obj.position.x)*v.dir;
        target=Math.min(target,Math.max(0,d*0.9));
        /* swing in to the kerb to pick up and drop off, like a real ميكروباص */
        const kerb=v.lane+v.dir*0.8;
        if(!kerbBusy(v,kerb)) v.obj.position.z+=(kerb-v.obj.position.z)*Math.min(1,dt*1.6);
        if(d<1.6){ v.stopPhase='dwell'; v.dwell=rnd(3.2,4.6); dropRiders(v); }
      } else if(v.stopPhase==='dwell'){
        target=0;
        const kerb=v.lane+v.dir*0.8;
        if(!kerbBusy(v,kerb)) v.obj.position.z+=(kerb-v.obj.position.z)*Math.min(1,dt*1.6);
        v.dwell-=dt;
        if(v.dwell<=0){ v.stopPhase='go'; }
      } else if(v.stopPhase==='go'){
        if(!kerbBusy(v,v.lane)) v.obj.position.z+=(v.lane-v.obj.position.z)*Math.min(1,dt*1.1);
        if(v.speed>5){ v.stopPhase='run'; v.stopX=v.obj.position.x+v.dir*rnd(150,330); }
      }
    }
    /* stop at the crossing while the light is amber or red */
    if(lightPhase!==0){
      const stopAt=CROSS_X-v.dir*11.5;
      const la=(stopAt-v.obj.position.x)*v.dir;
      if(la>-1&&la<22) target=Math.min(target,Math.max(0,(la-0.7)*1.4));
    }
    if(target<v.speed) v.speed=Math.max(target,v.speed-13*dt);
    else v.speed+=(target-v.speed)*Math.min(1,dt*1.6);
    if(v.passZ!==undefined&&v.stopPhase!=='brake'&&v.stopPhase!=='dwell'){
      v.obj.position.z+=(v.passZ-v.obj.position.z)*Math.min(1,dt*1.3);
    } else if(v.passZ===undefined&&Math.abs(v.obj.position.z-v.lane)>0.05&&!kerbBusy(v,v.lane)){
      v.obj.position.z+=(v.lane-v.obj.position.z)*Math.min(1,dt*0.9);
    }
    v.obj.position.x+=v.speed*v.dir*dt;
    if(v.obj.position.x>205){ v.obj.position.x=-205; v.stopX=undefined; v.stopPhase=undefined; }
    if(v.obj.position.x<-205){ v.obj.position.x=205; v.stopX=undefined; v.stopPhase=undefined; }
    v.wheelSpin+=v.speed*dt/0.36;
    for(const w of v.wheels) w.rotation.x=v.wheelSpin;
  }
}

/* a microbus does not pull in on top of the player: it waits for them to clear */
function kerbBusy(v,z){
  const band=(state.driving?state.driving.wid/2:0.65)+1.15;
  return Math.abs(player.pos.x-v.obj.position.x)<6.5 && Math.abs(player.pos.z-z)<band;
}

/* riders stepping off a stopped microbus */
const RIDER_LINES=['شكراً يا أسطى','على راحتك يا معلم','استنى عليّا المرة الجاية'];
function dropRiders(v){
  const side=v.lane>0?1:-1;
  const n=Math.random()<0.5?1:2;
  for(let i=0;i<n;i++){
    if(peds.length>66) break;
    const opt={shirt:pick([0x2d6cb5,0xe0e0e0,0x8e44ad,0x2f9e6f,0xc0392b,0x34495e,0xd4a017,0x16a085]),
               pants:pick([0x2f4a72,0x1f1f22,0x6b6b6b]),
               skin:pick([0xc98a5b,0xb57a4e,0xd9a06b,0x9c6b3f])};
    const p=makePerson(opt);
    const z0=v.lane+side*2.3;
    p.group.position.set(v.obj.position.x+(i-0.5)*0.95, 0.06, z0);
    p.group.rotation.y=side>0?Math.PI/2:-Math.PI/2;
    world.add(p.group);
    peds.push({p:p,dir:Math.random()<0.5?1:-1,speed:rnd(0.9,1.5),z:z0,phase:rnd(0,10),zTarget:side*rnd(10.6,12.2),step:true});
    if(i===0) bubble(p.group.position.x,2.25,z0,pick(RIDER_LINES));
  }
}

function updatePeds(dt){
  for(const o of peds){
    if(o.chatCool===undefined) o.chatCool=Math.random()*5;
    if(o.chatCool>0) o.chatCool-=dt;
    const dpx=o.p.group.position.x-player.pos.x, dpz=o.p.group.position.z-player.pos.z;
    const d2=dpx*dpx+dpz*dpz;
    if(o.chatCool<=0 && d2<16){
      bubble(o.p.group.position.x,2.25,o.p.group.position.z,pick(CHAT_LINES));
      o.chatCool=14;
    }
    if((o.bumpCool||0)>0) o.bumpCool-=dt;
    if(!state.driving && d2<1.6 && player.speed>2.2 && (o.bumpCool||0)<=0){
      bubble(o.p.group.position.x,2.3,o.p.group.position.z,pick(BUMP_LINES));
      o.bumpCool=9;
    }
    if((o.copCool||0)>0) o.copCool-=dt;
    if((o.scareCool||0)>0) o.scareCool-=dt;
    if((o.scare||0)>0) o.scare-=dt;
    /* p70: a car coming fast makes people jump out of the way */
    if(state.driving && d2<12 && Math.abs(state.driving.speed)>7 && (o.scareCool||0)<=0){
      bubble(o.p.group.position.x,2.3,o.p.group.position.z,pick(SCARE_LINES));
      o.scareCool=7;
      o.scare=2.2;
      const side=o.p.group.position.z>=0?1:-1;
      o.zTarget=side*rnd(10.4,12.4);
    }
    if(state.stars>0 && d2<120 && (o.copCool||0)<=0){
      bubble(o.p.group.position.x,2.35,o.p.group.position.z,pick(COP_LINES));
      o.copCool=18;
    }
    if(o.zTarget!==undefined){
      const dz=o.zTarget-o.p.group.position.z;
      if(Math.abs(dz)>0.12){
        const sp=(o.scare||0)>0?Math.max(o.speed,3.4):o.speed;
        o.p.group.position.z+=Math.sign(dz)*Math.min(Math.abs(dz),sp*0.85*dt);
        o.p.group.rotation.y=dz>0?Math.PI/2:-Math.PI/2;
        o.p.group.position.y=0.26*clamp((Math.abs(o.p.group.position.z)-8.6)/1.6,0,1);
      } else { o.zTarget=undefined; o.p.group.position.y=0.26; }
    }
    o.p.group.position.x+=o.dir*o.speed*dt;
    if(o.p.group.position.x>185){ o.dir=-1; o.p.group.rotation.y=Math.PI; }
    if(o.p.group.position.x<-185){ o.dir=1; o.p.group.rotation.y=0; }
    walkPerson(o.p,state.t+o.phase,o.speed);
  }
}

/* ================= PHASE 2: wanted stars, police, economy ================= */
const bubbles=[];
function bubble(x,y,z,text){
  let stack=0;
  for(const o of bubbles){
    const dx=o.sp.position.x-x, dz=o.sp.position.z-z;
    if(dx*dx+dz*dz<12.25 && o.sp.position.y>=y-0.3) stack++;
  }
  if(stack>0){
    y+=(stack%2)*1.05;
    if(stack>=2) x+=(((stack%3)-1)*1.7);
  }
  const W=512,H=160,c=cv(W,H),g=c.getContext('2d');
  g.clearRect(0,0,W,H);
  const r=34;
  g.fillStyle='rgba(12,14,20,0.92)';
  g.beginPath();
  g.moveTo(r,8); g.lineTo(W-r,8); g.quadraticCurveTo(W-8,8,W-8,8+r);
  g.lineTo(W-8,H-46); g.quadraticCurveTo(W-8,H-14,W-r-14,H-14);
  g.lineTo(W/2+18,H-14); g.lineTo(W/2,H-2); g.lineTo(W/2-18,H-14);
  g.lineTo(r+14,H-14); g.quadraticCurveTo(8,H-14,8,H-46);
  g.lineTo(8,8+r); g.quadraticCurveTo(8,8,r,8); g.closePath(); g.fill();
  g.strokeStyle='rgba(255,215,94,0.85)'; g.lineWidth=5; g.stroke();
  g.fillStyle='#fff'; g.textAlign='center'; g.textBaseline='middle';
  g.font='700 52px Cairo, Tahoma, sans-serif';
  g.fillText(text,W/2,H/2-12);
  const t2=new THREE.CanvasTexture(c);
  t2.colorSpace=THREE.SRGBColorSpace;
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:t2,transparent:true,depthWrite:false,depthTest:false}));
  sp.scale.set(3.4,1.06,1);
  sp.position.set(x,y,z);
  sp.renderOrder=999;
  scene.add(sp);
  bubbles.push({sp:sp,life:2.8});
}
function updateBubbles(dt){
  for(let i=bubbles.length-1;i>=0;i--){
    const b=bubbles[i];
    b.life-=dt;
    b.sp.position.y+=dt*0.35;
    b.sp.material.opacity=Math.min(1,b.life/0.7);
    if(b.life<=0){
      scene.remove(b.sp);
      if(b.sp.material.map) b.sp.material.map.dispose();
      b.sp.material.dispose();
      bubbles.splice(i,1);
    }
  }
}
const elStars=$('stars'), elMoney=$('money'), elHp=$('hpbar'), elShop=$('shop');
const AR_LINES=[
  'إيدك بعيد يا ابن الحلال!','شوف بتركب فين يا بيه','الله يكرمك بعد الشر عنك',
  'الشرطة جاية يا جدع!','خلي بالك من نفسك','ده شارعنا يا معلم'
];
const COP_RAM_LINES=['قف مكانك!','نزّل نفسك يا بيه!','آخر تحذير!','إنت هتقف غصب عنك'];
const RAM_LINES=[
  'إنت مش شايف يا بيه؟!','بتهزر ولا إيه؟','العربية دي بتاعة الشغل!',
  'انزل شوف عملت إيه','الله يسامحك يا معلم','أنا هروح القسم!'
];
const CHAT_LINES=[
  'إزيك يا باشا','الجو حلو النهاردة','شاي يا معلم؟','الله يكرمك',
  'خد بالك من العربية','أولاد شبانة أحلى حلويات','الشارع زحمة النهاردة',
  'بكام الكيلو يا حاج؟'
];
const BUMP_LINES=[
  'خد بالك يا بيه!','إنت ماشي فين؟','شوف قدامك يا حاج','لأ يا عم مش كده'
];
const SCARE_LINES=['يا خرابي!','على مهلك يا مجنون!','إنت بتهرج؟!','خد بالك يا عم!','إيه السرعة دي!'];
const HORN_LINES=['إيه يا عم، زمّر براحتك','ماشي ماشي، بعدّي','خد بالك من نفسك يا بيه','أنا سامعك يا معلم'];
const COP_LINES=[
  'الشرطة هنا!','بص البوليس','ابعد عن الطريق','الأحمر ده ورانا'
];
let hudTick=0;
let hudMoney=-1, hudStars=-1, hudHp=-1;
function updateHUD(){
  if(state.money!==hudMoney){
    hudMoney=state.money;
    elMoney.innerHTML=state.money.toLocaleString('en-US')+' <span>ج.م</span>';
  }
  if(state.stars!==hudStars){
    hudStars=state.stars;
    let s2='';
    for(let i=0;i<5;i++) s2+=(i<state.stars?'★':'☆');
    elStars.textContent=s2;
    elStars.style.opacity=state.stars?'1':'0.35';
    elStars.style.color=state.stars?'#ff5a5a':'#ffd34d';
  }
  const hp=Math.round(state.hp);
  if(elHp && hp!==hudHp){ hudHp=hp; elHp.style.width=Math.max(0,Math.min(100,hp))+'%'; }
  /* p61: a red edge that creeps in as health drops */
  const lh=$('lowhp');
  if(lh){ const a=hp<60?Math.min(0.65,(60-hp)/90):0; if(lh.style.opacity!==String(a)) lh.style.opacity=a; }
}
updateHUD();

function addStar(n){
  if(n>0 && state.stars>=5) return;
  state.stars=clamp(state.stars+n,0,5);
  state.crimeTimer=26;
  updateHUD();
  if(n>0) showZone(state.stars>=4?'الشرطة في كل حتة!':'الشرطة بتدوّر عليك');
}

/* --- police --- */
const police=[];
/* --- helicopter: joins the chase at 4 stars and keeps its light on you --- */
const heli={obj:null,rotor:null,beam:null,red:null,active:false,fuel:0,rest:0,ang:0};
function buildHeli(){
  const g=new THREE.Group();
  const body=new THREE.Mesh(new THREE.BoxGeometry(1.9,1.5,3.6),
    new THREE.MeshStandardMaterial({color:0x1d2b45,roughness:0.55,metalness:0.4}));
  g.add(body);
  const cab=new THREE.Mesh(new THREE.SphereGeometry(0.95,14,12),
    new THREE.MeshStandardMaterial({color:0x9fd6ff,roughness:0.2,metalness:0.1,transparent:true,opacity:0.75}));
  cab.scale.set(1,0.85,1.25); cab.position.set(0,0.35,1.15); g.add(cab);
  const boom=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.42,2.6),
    new THREE.MeshStandardMaterial({color:0x243450,roughness:0.6}));
  boom.position.set(0,0.25,-2.6); g.add(boom);
  const fin=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.85,0.55),
    new THREE.MeshStandardMaterial({color:0x243450}));
  fin.position.set(0,0.55,-3.75); g.add(fin);
  const tail=new THREE.Mesh(new THREE.BoxGeometry(0.08,1.25,0.16),
    new THREE.MeshStandardMaterial({color:0x111111}));
  tail.position.set(0.22,0.6,-3.8); g.add(tail);
  const skidMat=new THREE.MeshStandardMaterial({color:0x11161f});
  for(const sx of [-0.85,0.85]){
    const sk=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.12,2.4),skidMat);
    sk.position.set(sx,-0.95,0.2); g.add(sk);
  }
  const rotor=new THREE.Group();
  for(let i=0;i<2;i++){
    const bl=new THREE.Mesh(new THREE.BoxGeometry(9.4,0.07,0.34),
      new THREE.MeshStandardMaterial({color:0x1a1a1a,roughness:0.7}));
    bl.rotation.y=i*Math.PI/2; rotor.add(bl);
  }
  rotor.position.y=0.95; g.add(rotor);
  const red=new THREE.Mesh(new THREE.SphereGeometry(0.18,10,8),
    new THREE.MeshBasicMaterial({color:0xff2b2b}));
  red.position.set(0,0.85,-2.9); g.add(red);
  g.visible=false;
  scene.add(g);
  const beam=new THREE.Mesh(new THREE.ConeGeometry(7.5,1,18,1,true),
    new THREE.MeshBasicMaterial({color:0xfff3c4,transparent:true,opacity:0.12,depthWrite:false,side:THREE.DoubleSide}));
  beam.visible=false;
  scene.add(beam);
  heli.obj=g; heli.rotor=rotor; heli.beam=beam; heli.red=red;
}
function updateHeli(dt){
  dt=dt||0.016;
  if(!heli.obj) buildHeli();
  if(state.stars<4){
    if(heli.active||heli.obj.visible){
      heli.active=false; heli.obj.visible=false; heli.beam.visible=false;
      if(state.stars>0) showZone('الشرطة سابتك — الهليكوبتر مشيت');
    }
    heli.fuel=0; heli.rest=0;
    return;
  }
  if(heli.active){
    heli.fuel-=dt;
    if(heli.fuel<=0){
      heli.active=false; heli.obj.visible=false; heli.beam.visible=false;
      heli.rest=26;
      showZone('الهليكوبتر مشيت تشحن — اهرب دلوقتي');
    }
  } else if(heli.rest>0){
    heli.rest-=dt;
  } else {
    heli.active=true; heli.fuel=40;
    heli.obj.visible=true; heli.beam.visible=true;
    heli.obj.position.set(player.pos.x-8,22,player.pos.z-8);
    showZone('هليكوبتر فوقك! النور عليك والشرطة شايفاك');
  }
  if(!heli.active) return;
  heli.ang+=dt*0.5;
  const tx=player.pos.x+Math.cos(heli.ang)*7, tz=player.pos.z+Math.sin(heli.ang)*7;
  heli.obj.position.x=lerp(heli.obj.position.x,tx,Math.min(1,dt*1.6));
  heli.obj.position.z=lerp(heli.obj.position.z,tz,Math.min(1,dt*1.6));
  heli.obj.position.y=lerp(heli.obj.position.y,22+Math.sin(performance.now()/1400)*1.2,Math.min(1,dt*2));
  heli.obj.rotation.y+=dt*0.35;
  if(heli.rotor) heli.rotor.rotation.y+=dt*26;
  const H=Math.max(1,heli.obj.position.y);
  heli.beam.position.set(heli.obj.position.x,H*0.5,heli.obj.position.z);
  heli.beam.scale.set(1,H,1);
  heli.beam.material.opacity=0.10+Math.sin(performance.now()/220)*0.03;
  if(heli.red) heli.red.visible=(Math.floor(performance.now()/380)%2)===0;
  /* its light keeps you in sight, so the stars stop cooling down while it is up */
  if(state.stars>0) state.crimeTimer=Math.max(state.crimeTimer,9);
}
function policeLiveryTexture(){
  const W=512,H=128,c=cv(W,H),g=c.getContext('2d');
  g.clearRect(0,0,W,H);
  g.fillStyle='#1b4fb5'; g.fillRect(0,88,W,26);
  g.fillStyle='#0b2a6b'; g.textAlign='center'; g.textBaseline='middle';
  g.font='900 66px Cairo, Tahoma, sans-serif';
  g.fillText('شرطة',W/2,50);
  g.font='700 26px Cairo, Tahoma, sans-serif'; g.fillStyle='#1b4fb5';
  g.fillText('المرور',W/2,112);
  return tex(c);
}
function policeCar(){
  const m=gltfVehicle('carA',4.6,'sedan',{tint:0xf2f2f0})||makeSedanProc(0xf2f2f0);
  if(!m) return null;
  /* the tint above can miss the body shell on the shared GLB, so force the biggest panel white */
  (function(){
    let best=null, bv=-1;
    m.group.traverse(function(o){
      if(!o.isMesh||!o.geometry||!o.material) return;
      if(!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb=o.geometry.boundingBox;
      const vol=(bb.max.x-bb.min.x)*(bb.max.y-bb.min.y)*(bb.max.z-bb.min.z);
      if(vol>bv){ bv=vol; best=o; }
    });
    if(best){
      const list=Array.isArray(best.material)?best.material:[best.material];
      list.forEach(function(mm){ if(!mm) return; if(mm.map) mm.map=null; if(mm.color) mm.color.setHex(0xf6f6f4); mm.needsUpdate=true; });
    }
  })();
  const bar=new THREE.Mesh(new THREE.BoxGeometry(1.05,0.15,0.32),
    new THREE.MeshStandardMaterial({color:0x151515,emissive:0x2b6bff,emissiveIntensity:2.2}));
  bar.position.set(0,1.98,-0.12); m.group.add(bar);
  const bl=new THREE.PointLight(0x2b6bff,7,18,2);
  bl.position.set(0,2.15,-0.12); m.group.add(bl);
  const stripe=new THREE.Mesh(new THREE.BoxGeometry(1.9,0.18,3.6),
    new THREE.MeshStandardMaterial({color:0x1b1b1b,roughness:0.5,metalness:0.3}));
  stripe.position.set(0,0.72,0); m.group.add(stripe);
  /* «شرطة» livery on both doors */
  const livMat=new THREE.MeshBasicMaterial({map:policeLiveryTexture(),transparent:true});
  for(const sx of [-1,1]){
    const pl=new THREE.Mesh(new THREE.PlaneGeometry(2.2,0.55),livMat);
    pl.position.set(sx*((m.wid||1.9)/2+0.03),1.0,0);
    pl.rotation.y=sx*Math.PI/2;
    m.group.add(pl);
  }
  return {model:m,bar:bar,light:bl};
}
function spawnPolice(){
  /* the size of the chase follows the stars: 5 cars at 5 stars, 4 at 4, fewer below that */
  const cap=state.stars>=5?5:Math.min(4,state.stars);
  /* 4 stars puts one car across the street ahead of you, 5 stars puts two */
  const wantBlocks=state.stars>=5?2:(state.stars>=4?1:0);
  while(police.length<cap){
    const pc=policeCar();
    if(!pc) break;
    let px=0, pz=0, placed=false, roadblock=false;
    const haveBlocks=police.filter(function(q){return q.roadblock;}).length;
    if(wantBlocks>haveBlocks){
      /* block the lane you are heading into; the second car takes the other lane, closer in */
      const hd=state.driving?state.driving.heading:player.heading;
      const fx=Math.sin(hd), fz=Math.cos(hd);
      const nearLane=player.pos.z>0?-6.2:6.2;
      const lane=haveBlocks?-nearLane:nearLane;
      const dists=haveBlocks?[52,40,64]:[70,58,84];
      for(const ahead of dists){
        const ax=clamp(player.pos.x+fx*ahead,-185,185);
        const az=clamp(player.pos.z+fz*ahead,-185,185);
        const lz=(Math.abs(fz)>0.7)?az:lane;
        if(!hits(ax,lz,1.4)){ px=ax; pz=lz; placed=true; roadblock=true; break; }
      }
    }
    /* otherwise come down the street, not out of a building: pick a free spot in one of the two lanes */
    for(let i=0;i<10&&!placed;i++){
      const lane=(Math.random()<0.5?1:-1)*6.2;
      const x=clamp(player.pos.x+(Math.random()<0.5?1:-1)*rnd(36,54),-188,188);
      if(!hits(x,lane,1.3)){ px=x; pz=lane; placed=true; }
    }
    if(!placed){
      const ang=rnd(0,6.283), d=rnd(34,52);
      px=clamp(player.pos.x+Math.cos(ang)*d,-190,190);
      pz=clamp(player.pos.z+Math.sin(ang)*d,-190,190);
    }
    const v=addVehicle(pc.model,px,pz,0,{ai:true,maxSpeed:34});
    v.police=true; v.bar=pc.bar; v.barLight=pc.light; v.phase=rnd(0,6);
    if(roadblock){ v.roadblock=true; v.heading=Math.atan2(player.pos.x-px,player.pos.z-pz); v.obj.rotation.y=v.heading; }
    police.push(v);
  }
}
function clearPolice(){
  for(const p2 of police){
    world.remove(p2.obj);
    dropVehicleCollider(p2);
    const i=vehicles.indexOf(p2);
    if(i>=0) vehicles.splice(i,1);
  }
  police.length=0;
  clearBlockade();
  clearCheckpoint();
}

/* --- 5-star blockade: a bus parked across the street --- */
let blockade=null;
function clearBlockade(){
  if(!blockade) return;
  for(const v of blockade.vs){
    world.remove(v.obj);
    dropVehicleCollider(v);
    const i=vehicles.indexOf(v); if(i>=0) vehicles.splice(i,1);
  }
  const j=colliders.indexOf(blockade.col); if(j>=0) colliders.splice(j,1);
  blockade=null;
}
function spawnBlockade(){
  if(blockade) return;
  const hd=state.driving?state.driving.heading:player.heading;
  const fx=Math.sin(hd), fz=Math.cos(hd);
  for(const ahead of [46,58,34]){
    const ax=clamp(player.pos.x+fx*ahead,-185,185);
    const az=clamp(player.pos.z+fz*ahead,-6,6);
    if(hits(ax,az,4.2)) continue;
    /* a bus across the near half and a microbus across the far half: together they shut the street */
    const a=addVehicle(makeBus(),ax,-2.6,hd+Math.PI/2+0.30,{parked:true,maxSpeed:0});
    const b=addVehicle(makeMicrobusProc(),ax+0.7,5.0,hd+Math.PI/2-0.22,{parked:true,maxSpeed:0});
    a.blockade=true; b.blockade=true;
    /* the world only blocks through colliders, so the barricade needs its own box */
    const col={x0:ax-3.4,x1:ax+3.4,z0:-10.5,z1:10.5};
    colliders.push(col);
    blockade={vs:[a,b],col:col};
    return;
  }
}
/* --- p83: 3-star checkpoint (كمين) in one lane, with the other lane left open --- */
let checkpoint=null;
function clearCheckpoint(){
  if(!checkpoint) return;
  if(checkpoint.obj) scene.remove(checkpoint.obj);
  for(const v of (checkpoint.vs||[])){
    world.remove(v.obj);
    dropVehicleCollider(v);
    const i=vehicles.indexOf(v); if(i>=0) vehicles.splice(i,1);
  }
  const j=colliders.indexOf(checkpoint.col); if(j>=0) colliders.splice(j,1);
  checkpoint=null;
}
function spawnCheckpoint(){
  if(checkpoint) return;
  /* checkpoints only sit on the main street, where you actually drive */
  if(Math.abs(player.pos.z)>10) return;
  const hd=state.driving?state.driving.heading:player.heading;
  let fx=Math.sin(hd);
  if(Math.abs(fx)<0.35){
    const v=state.driving;
    fx=(v&&Math.abs(v.speed)>2)?Math.sign(Math.sin(v.heading)||1):1;
  }
  const dir=fx>=0?1:-1;
  const lane=player.pos.z>0?6.2:-6.2;            /* block the lane the player is in */
  let px=0, ok=false;
  for(const r of [3.0,1.6,0.9]){
    for(const ahead of [74,62,86,52,44]){
      const tx=clamp(player.pos.x+dir*ahead,-185,185);
      if(!hits(tx,lane,r)){ px=tx; ok=true; break; }
    }
    if(ok) break;
  }
  if(!ok) px=clamp(player.pos.x+dir*62,-185,185);
  {
    const pz=lane;
    const g=new THREE.Group();
    const barMat=new THREE.MeshStandardMaterial({color:0xd9d3c6,roughness:0.92});
    const capMat=new THREE.MeshStandardMaterial({color:0xe2622a,roughness:0.8});
    /* three concrete barriers across the lane */
    for(let i=0;i<3;i++){
      const b=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.92,1.5),barMat);
      b.position.set(0,0.46,-1.6+i*1.6); g.add(b);
      const cap=new THREE.Mesh(new THREE.BoxGeometry(0.56,0.12,1.5),capMat);
      cap.position.set(0,0.96,-1.6+i*1.6); g.add(cap);
    }
    /* red/white plank on two posts */
    const postMat=new THREE.MeshStandardMaterial({color:0x2b3038,roughness:0.8});
    for(const dz of [-2.1,2.1]){
      const p1=new THREE.Mesh(new THREE.BoxGeometry(0.1,1.5,0.1),postMat);
      p1.position.set(0,0.75,dz); g.add(p1);
    }
    for(let i=0;i<6;i++){
      const pl=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.3,0.72),
        new THREE.MeshStandardMaterial({color:i%2?0xe23b2b:0xf2f2f0,roughness:0.75}));
      pl.position.set(0,1.32,-2.2+i*0.74); g.add(pl);
    }
    /* cones on the open side */
    const coneMat=new THREE.MeshStandardMaterial({color:0xe2622a,roughness:0.85});
    for(let i=0;i<3;i++){
      const c=new THREE.Mesh(new THREE.ConeGeometry(0.19,0.62,10),coneMat);
      c.position.set(0.85+i*0.5,0.31,-2.4+i*2.4); g.add(c);
    }
    /* flashing blue lamp on the barricade */
    const pulse=new THREE.Mesh(new THREE.SphereGeometry(0.16,10,8),
      new THREE.MeshBasicMaterial({color:0x2b6bff}));
    pulse.position.set(0,1.6,-2.1); g.add(pulse);
    g.position.set(px,0,pz);
    scene.add(g);
    /* a police car parked just behind the barricade, nose towards you */
    const vs=[];
    const pc=policeCar();
    if(pc){
      const v=addVehicle(pc.model,px+dir*3.0,pz,Math.PI/2,{parked:true,maxSpeed:0});
      v.police=true; v.bar=pc.bar; v.barLight=pc.light; v.phase=rnd(0,6);
      vs.push(v);
    }
    const col={x0:px-0.9,x1:px+0.9,z0:pz-2.9,z1:pz+2.9};
    colliders.push(col);
    checkpoint={obj:g,vs:vs,col:col,pulse:pulse,x:px,z:pz};
    bubble(px,2.9,pz,'كمين — وقف!');
    showZone('كمين قدامك! خد الحارة التانية');
    return;
  }
}
function busted(){
  flashRed(1);
  state.stars=0; clearPolice();
  if(typeof clearFootCops==='function') clearFootCops();
  state.money=Math.max(0,state.money-500);
  state.hp=100;
  if(state.driving){
    state.driving.speed=0; state.driving=null;
    player.mesh.visible=true;
    $('bCar').textContent='اركب';
    $('speedo').style.display='none';
  }
  player.pos.set(13,0,7.6);
  showZone('اتقبض عليك — غرامة ٥٠٠ ج.م');
  updateHUD();
}

/* ================= p75: أسلاك شوكة + مكبر صوت الشرطة ================= */
const spikes=[];
const SPIKE_LINES=['قف مكانك!','نزّل نفسك من العربية!','إحنا عارفينك، وقّف حالاً','الشوارع مقفولة عليك'];
let spikeT=0, shoutCool=8;
function spikeMesh(){
  const g=new THREE.Group();
  const base=new THREE.Mesh(new THREE.BoxGeometry(3.4,0.06,1.15),
    new THREE.MeshStandardMaterial({color:0x2c3037,roughness:0.9}));
  base.position.y=0.03; g.add(base);
  const spikeMat=new THREE.MeshStandardMaterial({color:0xb9c0c8,metalness:0.6,roughness:0.35});
  for(let i=0;i<7;i++){
    const sp=new THREE.Mesh(new THREE.ConeGeometry(0.075,0.3,4),spikeMat);
    sp.position.set(-1.4+i*0.47,0.19,0); g.add(sp);
  }
  const stripeMat=new THREE.MeshStandardMaterial({color:0xf2c14e,roughness:0.8});
  for(const dz of [-0.52,0.52]){
    const st=new THREE.Mesh(new THREE.BoxGeometry(3.4,0.02,0.12),stripeMat);
    st.position.set(0,0.07,dz); g.add(st);
  }
  return g;
}
function dropSpikes(){
  if(!state.driving) return null;
  const v=state.driving;
  const hd=v.heading;
  const fx=Math.sin(hd), fz=Math.cos(hd);
  for(const ahead of [44,56,34,68]){
    const ax=clamp(v.obj.position.x+fx*ahead,-188,188);
    const az=clamp(v.obj.position.z+fz*ahead,-6,6);
    if(hits(ax,az,2.0)) continue;
    const m=spikeMesh();
    m.position.set(ax,0.16,az);
    m.rotation.y=hd+Math.PI/2;
    scene.add(m);
    spikes.push({m:m,x:ax,z:az,t:30,used:false});
    showZone('الشرطة رمت أسلاك شوكة في طريقك — خد بالك!');
    return spikes[spikes.length-1];
  }
  return null;
}
function clearSpikes(){
  for(const s of spikes){
    scene.remove(s.m);
    s.m.traverse(function(o){ if(o.geometry) o.geometry.dispose(); if(o.material) o.material.dispose(); });
  }
  spikes.length=0;
}
function policeShout(){
  if(!police.length) return null;
  let best=null, bd=1e9;
  for(const p2 of police){
    const d=Math.hypot(player.pos.x-p2.obj.position.x, player.pos.z-p2.obj.position.z);
    if(d<bd){ bd=d; best=p2; }
  }
  if(!best||bd>52) return null;
  const line=pick(SPIKE_LINES);
  bubble(best.obj.position.x,2.6,best.obj.position.z,line);
  showZone('الشرطة: '+line);
  return line;
}

/* ================= p76: اعتراض بوليسي ================= */
let interceptT=10;
function spawnIntercept(){
  if(!state.driving) return null;
  const v=state.driving;
  if(Math.abs(v.speed)<6) return null;
  const pc=policeCar();
  if(!pc) return null;
  const hd=v.heading;
  const fx=Math.sin(hd), fz=Math.cos(hd);
  const lanes=[0,6.2,-6.2,3.1,-3.1];
  const dists=[62,74,50,86,96];
  for(const ahead of dists){
    for(const lane of lanes){
      const ax=clamp(v.obj.position.x+fx*ahead,-186,186);
      const az=clamp((Math.abs(fz)>0.7?v.obj.position.z+fz*ahead:lane),-7,7);
      if(hits(ax,az,1.2)) continue;
      const heading=Math.atan2(v.obj.position.x-ax, v.obj.position.z-az);
      const car=addVehicle(pc.model,ax,az,heading,{ai:true,maxSpeed:38});
      car.police=true; car.bar=pc.bar; car.barLight=pc.light; car.phase=rnd(0,6);
      car.intercept=true; car.heading=heading; car.obj.rotation.y=heading;
      police.push(car);
      showZone('الشرطة بتقطع عليك الطريق من قدام!');
      bubble(ax,2.5,az,'اقف مكانك!');
      return car;
    }
  }
  return null;
}
function updateIntercept(dt){
  dt=dt||0.016;
  if(state.stars<3 || !state.driving){ interceptT=10; return; }
  interceptT-=dt;
  if(interceptT>0) return;
  interceptT=15;
  /* never flood the street: an intercept car only comes while the chase is small */
  if(police.length>5) return;
  spawnIntercept();
}

function updateSpikes(dt){
  dt=dt||0.016;
  if(state.stars<=0){ if(spikes.length) clearSpikes(); spikeT=0; return; }
  if(shoutCool>0) shoutCool-=dt;
  else if(state.stars>=2){ shoutCool=13; policeShout(); }
  spikeT+=dt;
  if(state.stars>=2 && state.driving && Math.abs(state.driving.speed)>7 && spikeT>21){
    spikeT=0;
    if(spikes.length<2) dropSpikes();
  }
  const v=state.driving;
  for(let i=spikes.length-1;i>=0;i--){
    const s=spikes[i];
    s.t-=dt;
    if(s.t<=0){ scene.remove(s.m); spikes.splice(i,1); continue; }
    if(s.used || !v) continue;
    if(Math.hypot(v.obj.position.x-s.x, v.obj.position.z-s.z)<1.7){
      s.used=true;
      v.speed*=0.42;
      v.hp=Math.max(0,v.hp-14);
      v.spikeT=2.6;
      Sound.init();
      flashRed(0.5);
      showZone('العجلات اتخرمت! العربية بقت بتحدف — هاتها الجراج');
      bubble(v.obj.position.x,2.5,v.obj.position.z,'الشوكة خرمت الكاوتش!');
      updateHUD();
    }
  }
  /* a punctured car pulls to one side until it is repaired */
  if(v && v.spikeT>0){
    v.spikeT-=dt;
    v.heading+=Math.sin(performance.now()/90)*dt*0.55;
    if(v.spikeT<=0) v.spikeT=0;
  }
}

function updatePolice(dt){
  updateHeli(dt);
  if(state.stars<=0){ if(police.length) clearPolice(); Sound.siren(0); return; }
  if(state.stars>=5) spawnBlockade(); else clearBlockade();
  if(state.stars>=3) spawnCheckpoint(); else clearCheckpoint();
  if(checkpoint&&checkpoint.pulse) checkpoint.pulse.scale.setScalar(0.8+Math.sin(performance.now()/180)*0.35);
  spawnPolice();
  updateSpikes(dt);
  updateIntercept(dt);
  let nearest=999;
  for(const p2 of police){
    const dd=Math.hypot(player.pos.x-p2.obj.position.x, player.pos.z-p2.obj.position.z);
    if(dd<nearest) nearest=dd;
  }
  Sound.siren(clamp(1-(nearest-6)/54,0,1));
  for(const p2 of police){
    const dx=player.pos.x-p2.obj.position.x, dz=player.pos.z-p2.obj.position.z;
    const d=Math.hypot(dx,dz);
    const want=Math.atan2(dx,dz);
    let diff=want-p2.heading;
    while(diff>Math.PI) diff-=6.2832;
    while(diff<-Math.PI) diff+=6.2832;
    p2.heading+=clamp(diff,-1,1)*Math.min(1,dt*2.4);
    const pSlow=(!state.driving||Math.abs(state.driving.speed)<2.5);
    const chasing=(state.driving&&d<24)?1:0;
    /* a roadblock car sits across the lane until you are close, then it joins the chase */
    const hold=(p2.roadblock&&d>18);
    /* a suspect who has stopped gets a car pulling up beside them, not one doing laps around them */
    const tgt=hold?0:((pSlow&&d<11)?Math.min(3.2,d*0.65):(d>(chasing?3.6:7)?(chasing?33:26):5));
    p2.speed=lerp(p2.speed, tgt, Math.min(1,dt*2));
    const nx=p2.obj.position.x+Math.sin(p2.heading)*p2.speed*dt;
    const nz=p2.obj.position.z+Math.cos(p2.heading)*p2.speed*dt;
    if(!hits(nx,nz,1.1)){
      p2.obj.position.x=clamp(nx,-195,195);
      p2.obj.position.z=clamp(nz,-195,195);
      p2.stuckT=0;
    } else {
      /* wedged on a kerb or a wall: after a moment, get it back onto the road behind the player */
      p2.speed*=0.3;
      p2.stuckT=(p2.stuckT||0)+dt;
      if(p2.stuckT>1.2){
        p2.stuckT=0;
        const lane=(Math.random()<0.5?1:-1)*6.2;
        const bx=clamp(player.pos.x+(Math.random()<0.5?1:-1)*34,-188,188);
        if(!hits(bx,lane,1.3)){ p2.obj.position.x=bx; p2.obj.position.z=lane; p2.heading=Math.atan2(player.pos.x-bx,player.pos.z-lane); }
      }
    }
    p2.obj.rotation.y=p2.heading;
    p2.phase+=dt*9;
    const blue=Math.sin(p2.phase)>0;
    if(p2.bar){ p2.bar.material.emissive.setHex(blue?0x2b6bff:0xff2222); p2.bar.material.emissiveIntensity=3.6; }
    if(p2.barLight) p2.barLight.color.setHex(blue?0x2b6bff:0xff2222);
    // cop rams the player's car
    if(p2.ramCool===undefined) p2.ramCool=0;
    if(p2.ramCool>0) p2.ramCool-=dt;
    if(state.driving){
      const pv=state.driving;
      const d2=Math.hypot(pv.obj.position.x-p2.obj.position.x, pv.obj.position.z-p2.obj.position.z);
      if(d2<3.9 && p2.ramCool<=0 && !pSlow){
        p2.ramCool=1.8;
        pv.speed*=0.42;
        pv.heading+=(Math.random()<0.5?-1:1)*0.13;
        /* a ram must not shove the player's car through a wall or a barricade */
        const shx=pv.obj.position.x+Math.sin(p2.heading)*0.9;
        const shz=pv.obj.position.z+Math.cos(p2.heading)*0.9;
        if(!hits(shx,shz,pv.wid*0.55)){ pv.obj.position.x=shx; pv.obj.position.z=shz; }
        state.hp=Math.max(0,state.hp-9);
        updateHUD();
        flashRed(0.6);
        bubble(pv.obj.position.x,2.5,pv.obj.position.z,pick(COP_RAM_LINES));
        p2.bustCool=0.35;
        if(state.hp<=0){ busted(); return; }
      }
    }
    if(p2.bustCool===undefined) p2.bustCool=0;
    if(p2.bustCool>0) p2.bustCool-=dt;
    /* !(x>0) instead of x<=0: a cooldown that was never set used to be undefined,
       which made this test false forever, so a stopped suspect could never be arrested */
    if(d<3.2 && !(p2.bustCool>0) && pSlow){ busted(); return; }
  }
}

/* --- crimes --- */
function checkCrime(dt){
  if(state.crimeTimer>0){
    let seen=false;
    for(const p2 of police){
      if(Math.hypot(player.pos.x-p2.obj.position.x, player.pos.z-p2.obj.position.z)<34){ seen=true; break; }
    }
    if(!seen) state.crimeTimer-=dt; else state.crimeTimer=Math.max(state.crimeTimer,8);
    if(state.crimeTimer<=0 && state.stars>0){
      state.stars--; updateHUD();
      /* each star needs its own quiet stretch: without this the level dropped once and stuck */
      state.crimeTimer=state.stars>0?14:0;
      if(state.stars===0){ showZone('هربت منهم! الشرطة بطلت تدوّر عليك'); flashGreen(0.5); }
      else showZone('الشرطة بطلت تدوّر عليك');
    }
  }
  if(state.driving && Math.abs(state.driving.speed)>6){
    const v=state.driving;
    for(const o of peds){
      if(o.cool>0){ o.cool-=dt; continue; }
      const d=Math.hypot(o.p.group.position.x-v.obj.position.x, o.p.group.position.z-v.obj.position.z);
      if(d<2.3){
        o.cool=9;
        o.p.group.position.x+=rnd(-3.5,3.5);
        bubble(o.p.group.position.x,2.25,o.p.group.position.z,pick(AR_LINES));
        addStar(1);
        state.money=Math.max(0,state.money-40);
        updateHUD();
        break;
      }
    }
    for(const o of vehicles){
      if(o===v||o.police||o.blockade) continue;
      const d=Math.hypot(o.obj.position.x-v.obj.position.x, o.obj.position.z-v.obj.position.z);
      if(d<2.6 && Math.abs(v.speed)>9 && (o.cool||0)<=0){
        o.cool=12;
        o.speed=0;
        bubble(o.obj.position.x,2.35,o.obj.position.z,pick(RAM_LINES));
        Sound.init(); Sound.angryHorn();
        addStar(1);
        break;
      }
    }
  }
}

/* --- delivery job --- */
const jobMarker=new THREE.Mesh(new THREE.CylinderGeometry(2.0,2.0,0.35,22),
  new THREE.MeshBasicMaterial({color:0xffcc33,transparent:true,opacity:0.5}));
jobMarker.position.y=0.2; jobMarker.visible=false; scene.add(jobMarker);
function startJob(){
  if(state.job){ showZone('عندك توصيلة شغالة — كمّلها الأول'); return; }
  state.job={kind:'delivery',x:rnd(-150,150), z:(Math.random()<0.5?6.2:-6.2), pay:rndi(180,320)};
  jobMarker.material.color.setHex(0xffcc33);
  jobMarker.position.set(state.job.x,0.2,state.job.z);
  jobMarker.visible=true;
  showZone('توصيلة جديدة — روح العلامة الصفرا بالعربية');
}
function startTaxi(){
  if(state.job){ showZone('عندك شغل شغال — كمّله الأول'); return; }
  state.job={kind:'taxi',stage:0,x:rnd(-150,150), z:(Math.random()<0.5?6.2:-6.2), pay:rndi(240,420)};
  jobMarker.material.color.setHex(0x38c6ff);
  jobMarker.position.set(state.job.x,0.2,state.job.z);
  jobMarker.visible=true;
  showZone('راكب مستنيك — روح العلامة الزرقا بالعربية');
}
/* --- فول delivery: take an order at the cart, drive it to the address --- */
const FOAL_CARTS=[[15.4,11.2],[-52,-11.3]];
const FOAL_ADDRS=['٦ شارع الهرم — عمارة النور','شارع ترسا — جنب الصيدلية','عزبة النيل — آخر الشارع',
  'شارع الجيزة — قدام المسجد','شارع مراد — الدور التالت','فيصل — برج الأمل'];
function nearFoalCart(){
  for(const c of FOAL_CARTS){
    if(Math.hypot(player.pos.x-c[0],player.pos.z-c[1])<3.6) return c;
  }
  return null;
}
function startFoalJob(){
  if(state.job){ showZone('عندك شغل شغال — كمّله الأول'); return; }
  const addr=pick(FOAL_ADDRS);
  state.job={kind:'foal',stage:0,addr:addr,x:rnd(-150,150), z:(Math.random()<0.5?6.2:-6.2), pay:rndi(260,420)};
  jobMarker.material.color.setHex(0xff9a2e);
  jobMarker.position.set(state.job.x,0.2,state.job.z);
  jobMarker.visible=true;
  Sound.paper();
  showZone('طلب فول: '+addr+' — روح بالعربية');
}
/* p71: أولاد شبانة delivery - carry a box, don't crash it, don't be late */
const SHOP_ADDRS=['شارع الجيزة — قدام المحل','فيصل — عمارة الأمل','الهرم — جنب الصيدلية',
  'شارع مراد — الدور التاني','كورنيش النيل — برج النخيل','ترسا — آخر الشارع'];
let shopBox=null;
function boxMesh(){
  if(shopBox) return shopBox;
  const c=cv(256,160), g=c.getContext('2d');
  g.fillStyle='#f6efe2'; g.fillRect(0,0,256,160);
  g.strokeStyle='#e01127'; g.lineWidth=8; g.strokeRect(6,6,244,148);
  g.fillStyle='#e01127'; g.font='700 40px Cairo, Tahoma, sans-serif';
  g.textAlign='center'; g.textBaseline='middle';
  g.fillText('أولاد شبانة',128,60);
  g.fillStyle='#7a5a2e'; g.font='700 24px Cairo, Tahoma, sans-serif';
  g.fillText('حلويات شرقية',128,108);
  const tex=new THREE.CanvasTexture(c);
  shopBox=new THREE.Mesh(new THREE.BoxGeometry(1.05,0.66,0.8),
    new THREE.MeshStandardMaterial({map:tex,roughness:0.9}));
  shopBox.visible=false;
  scene.add(shopBox);
  return shopBox;
}
function startShopJob(){
  if(state.job){ showZone('عندك شغل شغال — كمّله الأول'); return; }
  const addr=pick(SHOP_ADDRS);
  state.job={kind:'shop',addr:addr,x:rnd(-150,150),z:(Math.random()<0.5?6.2:-6.2),
    pay:260,t:95,late:false,dmg:false};
  jobMarker.material.color.setHex(0xe23b4e);
  jobMarker.position.set(state.job.x,0.2,state.job.z);
  jobMarker.visible=true;
  boxMesh().visible=true;
  Sound.paper();
  showZone('طلبية أولاد شبانة: '+addr+' — ٩٥ ثانية، وخد بالك متخبطش');
}

/* ================= p72: معرض أولاد شبانة للعربيات ================= */
const LOT={x0:-82,x1:-56,z0:13,z1:25};
const GARAGE={x0:-90,x1:-84,z0:14,z1:22};
const SHOWROOM=[];
function money(n){ return n.toLocaleString('en-US'); }
function lotCanvasTex(w,h,draw){
  const c=cv(w,h), g=c.getContext('2d');
  draw(g,w,h);
  return tex(c);
}
function lotSign(){
  const t=lotCanvasTex(1024,256,function(g,W,H){
    g.fillStyle='#0b1a2b'; g.fillRect(0,0,W,H);
    g.strokeStyle='#f2c14e'; g.lineWidth=10; g.strokeRect(10,10,W-20,H-20);
    g.textAlign='center'; g.textBaseline='middle';
    g.fillStyle='#f7d774'; g.font='900 92px Cairo, Tahoma, sans-serif';
    g.fillText('معرض أولاد شبانة للعربيات',W/2,96);
    g.fillStyle='#cfe3ff'; g.font='700 52px Cairo, Tahoma, sans-serif';
    g.fillText('عربيات مستعملة — أسعار مضمونة',W/2,182);
  });
  const g=new THREE.Group();
  const board=new THREE.Mesh(new THREE.PlaneGeometry(5.4,1.35),
    new THREE.MeshBasicMaterial({map:t,side:THREE.DoubleSide}));
  board.position.y=3.1; g.add(board);
  const postMat=new THREE.MeshLambertMaterial({color:0x2b2f36});
  for(const dx of [-2.3,2.3]){
    const p=new THREE.Mesh(new THREE.BoxGeometry(0.18,3.5,0.18),postMat);
    p.position.set(dx,1.55,0); g.add(p);
  }
  return g;
}
function priceBoardTex(name,price){
  const c=cv(320,190);
  function draw(g){
    g.clearRect(0,0,320,190);
    g.fillStyle='#f7f4ec'; g.fillRect(0,0,320,190);
    g.strokeStyle='#c8102e'; g.lineWidth=10; g.strokeRect(8,8,304,174);
    g.textAlign='center'; g.textBaseline='middle';
    g.fillStyle='#1b2230'; g.font='900 46px Cairo, Tahoma, sans-serif';
    g.fillText(name,160,62);
    g.fillStyle='#0e7c5a'; g.font='900 54px Cairo, Tahoma, sans-serif';
    g.fillText(money(price)+' ج.م',160,128);
    g.fillStyle='#8a5a1e'; g.font='700 26px Cairo, Tahoma, sans-serif';
    g.fillText('دوس اشتري',160,168);
  }
  draw(c.getContext('2d'));
  const t=new THREE.CanvasTexture(c);
  t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=4;
  return {canvas:c,tex:t,draw:draw};
}
function soldBoardTex(b){
  const g=b.canvas.getContext('2d');
  g.fillStyle='#1b2230'; g.fillRect(0,0,320,190);
  g.strokeStyle='#f2c14e'; g.lineWidth=10; g.strokeRect(8,8,304,174);
  g.textAlign='center'; g.textBaseline='middle';
  g.fillStyle='#f7d774'; g.font='900 62px Cairo, Tahoma, sans-serif';
  g.fillText('اتباعت',160,84);
  g.fillStyle='#cfe3ff'; g.font='700 30px Cairo, Tahoma, sans-serif';
  g.fillText('مبروك يا باشا',160,142);
  b.tex.needsUpdate=true;
}
function buildShowroom(){
  /* asphalt floor with painted parking lines */
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(LOT.x1-LOT.x0, LOT.z1-LOT.z0),
    new THREE.MeshStandardMaterial({color:0x34383e,roughness:0.96,metalness:0.02}));
  floor.rotation.x=-Math.PI/2;
  floor.position.set((LOT.x0+LOT.x1)/2, 0.14, (LOT.z0+LOT.z1)/2);
  scene.add(floor);
  const lineMat=new THREE.MeshStandardMaterial({color:0xe6e6e6,roughness:0.9});
  for(let i=0;i<4;i++){
    const ln=new THREE.Mesh(new THREE.BoxGeometry(0.14,0.02,10.4),lineMat);
    ln.position.set(LOT.x0+3.0+i*5.2, 0.16, 18.9);
    scene.add(ln);
  }
  const kerbMat=new THREE.MeshStandardMaterial({color:0xb9b2a4,roughness:0.9});
  const kerb=new THREE.Mesh(new THREE.BoxGeometry(LOT.x1-LOT.x0+0.6,0.16,0.3),kerbMat);
  kerb.position.set((LOT.x0+LOT.x1)/2,0.14,LOT.z0-0.15);
  scene.add(kerb);

  /* sign facing the street */
  const sign=lotSign();
  sign.position.set(LOT.x0+2.9, 1.5, LOT.z0+0.35);
  sign.rotation.y=Math.PI;
  scene.add(sign);

  const defs=[
    {name:'توك توك',      price:2500,  max:13, make:function(){ return makeTuktuk(); }},
    {name:'سيدان',        price:5000,  max:26, make:function(){ return makeSedanProc(0x2a6fb0); }},
    {name:'تاكسي',        price:6500,  max:27, make:function(){ return makeTaxi(); }},
    {name:'ميكروباص',     price:8500,  max:18, make:function(){ return makeMicrobusProc(); }},
    {name:'ميكروباص كبير',price:11000, max:19, make:function(){ return makeMicrobus(); }},
    {name:'أتوبيس',       price:16000, max:16, make:function(){ return makeBus(); }}
  ];
  for(let i=0;i<defs.length;i++){
    const d=defs[i], x=LOT.x0+3.0+i*4.4;
    const v=addVehicle(d.make(), x, 19.4, Math.PI, {parked:true,maxSpeed:d.max});
    v.mine=false; v.showroom=true; v.price=d.price;
    const b=priceBoardTex(d.name,d.price);
    const board=new THREE.Mesh(new THREE.PlaneGeometry(1.9,1.15),
      new THREE.MeshBasicMaterial({map:b.tex,side:THREE.DoubleSide}));
    const postMat=new THREE.MeshLambertMaterial({color:0x2b2f36});
    const post=new THREE.Mesh(new THREE.BoxGeometry(0.1,1.0,0.1),postMat);
    post.position.set(x,0.55,16.4);
    board.position.set(x,1.45,16.4);
    board.rotation.y=Math.PI;
    scene.add(post); scene.add(board);
    SHOWROOM.push({v:v,name:d.name,price:d.price,board:board,bt:b,sold:false});
  }
}
let nearShow=null, elBuy=null;
function updateShowroom(){
  if(!elBuy) elBuy=document.getElementById('bBuy');
  nearShow=null;
  if(!state.driving){
    let bd=3.6;
    for(const s of SHOWROOM){
      if(s.sold) continue;
      const d=Math.hypot(s.v.obj.position.x-player.pos.x, s.v.obj.position.z-player.pos.z);
      if(d<bd){ bd=d; nearShow=s; }
    }
  }
  if(elBuy) elBuy.style.display=nearShow?'flex':'none';
  if(nearShow && zoneTimer<=0 && (showCool||0)<=0){
    showZone(nearShow.name+' للبيع — '+money(nearShow.price)+' ج.م. دوس اشتري العربية');
    showCool=4.0;
  }
}
let showCool=0;
function buyShowroomCar(){
  const s=nearShow||null;
  if(!s){ showZone('روح للمعرض الأول — آخر الشارع شمال'); return; }
  if(s.sold) return;
  if(state.money<s.price){
    Sound.init();
    showZone('معاكش كفاية — '+s.name+' بـ'+money(s.price)+' ج.م');
    bubble(s.v.obj.position.x,2.4,s.v.obj.position.z,'مش معاك يا باشا؟');
    return;
  }
  state.money-=s.price;
  updateHUD();
  Sound.paper();
  s.sold=true; s.v.mine=true; s.v.price=0;
  soldBoardTex(s.bt);
  bubble(s.v.obj.position.x,2.5,s.v.obj.position.z,'مبروك يا باشا!');
  showZone('مبروك! '+s.name+' بقت بتاعتك — '+money(s.price)+' ج.م');
}

/* ================= p62: street events ================= */
const EV_SPOTS=[[-62,6.4],[44,-6.4],[-118,-6.4],[98,6.4],[24,9.8],[-34,-9.8],[136,6.4],[-166,6.4],[8,6.4],[-88,9.8]];
let evGroup=null, evFlames=[];
function clearStreetEvent(){
  if(evGroup){
    scene.remove(evGroup);
    evGroup.traverse(function(o){
      if(o.geometry) o.geometry.dispose();
      if(o.material){ if(Array.isArray(o.material)) o.material.forEach(function(m){ m.dispose(); }); else o.material.dispose(); }
    });
  }
  evGroup=null; evFlames=[]; state.event=null;
}
function evBox(w,h,d,color){
  return new THREE.Mesh(new THREE.BoxGeometry(w,h,d), new THREE.MeshLambertMaterial({color:color}));
}
const EV_BUBBLE={food:'كشري! كشري! سخّن',sahra:'سهرة! سهرة! تعالوا',crash:'حد يساعدني!',
  fire:'حريقة! حريقة!',wedding:'زغرطوا يا بنات!',breakdown:'العربية وقفت ومش عارف أعمل إيه',
  fight:'فكّوها يا جماعة!',thief:'حرامي! امسكوه!',kid:'أنا تايه…'};
function spawnStreetEvent(kind,x,z){
  clearStreetEvent();
  if(typeof x!=='number'||typeof z!=='number'){ const sp=EV_SPOTS[rndi(0,EV_SPOTS.length-1)]; x=sp[0]; z=sp[1]; }
  const g=new THREE.Group(); g.position.set(x,0,z); scene.add(g); evGroup=g;
  /* p81: بعد المغرب الشارع بيسهر - سهرة شارع بدل حوادث الصبح */
  const night=(typeof nightF==='number' && nightF>0.55);
  kind=kind||(night?pick(['sahra','wedding','sahra','fire','breakdown']):pick(['crash','fire','kid','wedding','breakdown','food','food','fight','thief']));
  let hint='', pay=0, say='';
  if(kind==='crash'){
    const body=evBox(4.4,1.0,1.9,0x8e2b2b); body.position.set(0,0.75,0); body.rotation.z=0.22; g.add(body);
    const cab=evBox(2.0,0.85,1.8,0x6d1f1f); cab.position.set(-0.6,1.4,0); cab.rotation.z=0.22; g.add(cab);
    for(let i=0;i<4;i++){
      const w=new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.34,0.26,12), new THREE.MeshLambertMaterial({color:0x14161a}));
      w.rotation.x=Math.PI/2; w.position.set(i<2?-1.4:1.4,0.34,i%2?1.0:-1.0); g.add(w);
    }
    const man=evBox(0.52,1.05,0.3,0x2f4f7a); man.position.set(2.6,0.35,0.2); man.rotation.x=-Math.PI/2; g.add(man);
    const head=new THREE.Mesh(new THREE.SphereGeometry(0.2,12,10), new THREE.MeshLambertMaterial({color:0xb98a63})); head.position.set(2.6,0.5,0.85); g.add(head);
    hint='عربية مقلوبة وحد مصاب'; pay=90; say='ربنا يخليك! أنا كنت هموت';
  } else if(kind==='fire'){
    const k=evBox(3.0,2.3,2.2,0x6b5a45); k.position.set(0,1.15,0); g.add(k);
    const rf=evBox(3.5,0.2,2.6,0x3d3d3d); rf.position.set(0,2.4,0); g.add(rf);
    const stall=evBox(2.4,0.9,1.4,0x8a2f2f); stall.position.set(0,0.45,1.6); g.add(stall);
    for(let i=0;i<5;i++){
      const f=new THREE.Mesh(new THREE.ConeGeometry(0.46,1.5,10), new THREE.MeshBasicMaterial({color:i%2?0xffc02a:0xff5a10, transparent:true, opacity:0.92}));
      f.position.set(-1.1+i*0.55,2.95,(i%2?0.35:-0.35)); g.add(f); evFlames.push(f);
    }
    hint='حريقة في كشك'; pay=110; say='الحمد لله، لحقت الكشك';
  } else if(kind==='wedding'){
    const car=evBox(4.2,0.95,1.85,0xf4f1ea); car.position.set(0,0.78,0); g.add(car);
    const top=evBox(2.2,0.8,1.75,0xf4f1ea); top.position.set(-0.2,1.55,0); g.add(top);
    for(let i=0;i<8;i++){
      const rib=evBox(0.1,0.1,1.9,i%2?0xe23b4e:0xf2c14e);
      rib.position.set(-1.8+i*0.5,1.05+i%2*0.55,0); g.add(rib);
    }
    for(const dx of [-2.2,2.4]){
      const b=new THREE.Mesh(new THREE.SphereGeometry(0.26,12,10), new THREE.MeshLambertMaterial({color:0xe23b4e}));
      b.position.set(dx,1.5,0); g.add(b);
    }
    for(let i=0;i<4;i++){
      const man=evBox(0.5,1.0,0.28,i%2?0x2f4f7a:0x3a3a44);
      man.position.set(-1.4+i*1.0,1.5+0.5,0.55*(i%2?1:-1)); g.add(man);
      const hd=new THREE.Mesh(new THREE.SphereGeometry(0.19,12,10), new THREE.MeshLambertMaterial({color:0xc79a6b}));
      hd.position.set(-1.4+i*1.0,1.5+1.12,0.55*(i%2?1:-1)); g.add(hd);
    }
    hint='زفة عريس — زمّر لهم'; pay=60; say='عقبالك يا معلم!';
  } else if(kind==='sahra'){
    /* a street party: canopy, coloured bulbs, a singer and dancers */
    const tent=evBox(5.2,0.16,3.4,0x1d2b3a); tent.position.set(0,2.9,0); g.add(tent);
    for(const dx of [-2.4,2.4]){
      const p1=evBox(0.12,2.9,0.12,0x3a4655); p1.position.set(dx,1.45,-1.5); g.add(p1);
      const p2=evBox(0.12,2.9,0.12,0x3a4655); p2.position.set(dx,1.45,1.5); g.add(p2);
    }
    const cols=[0xff4d4d,0x4dff88,0x4d9bff,0xffe14d,0xff4dd2];
    for(let i=0;i<7;i++){
      const b=new THREE.Mesh(new THREE.SphereGeometry(0.13,10,8),
        new THREE.MeshBasicMaterial({color:cols[i%cols.length]}));
      b.position.set(-2.4+i*0.8,2.72,(i%2?1.2:-1.2)); g.add(b);
    }
    const stage=evBox(3.0,0.3,1.8,0x2a3340); stage.position.set(0,0.15,0); g.add(stage);
    const singer=evBox(0.5,1.0,0.3,0x8a1c4a); singer.position.set(0,0.85,0); g.add(singer);
    const shead=new THREE.Mesh(new THREE.SphereGeometry(0.2,12,10), new THREE.MeshLambertMaterial({color:0xc79a6b}));
    shead.position.set(0,1.5,0); g.add(shead);
    const mic=evBox(0.05,0.28,0.05,0x222222); mic.position.set(0.3,1.35,0.1); g.add(mic);
    const spk=evBox(0.6,0.9,0.5,0x15181e); spk.position.set(-2.1,0.45,0.6); g.add(spk);
    for(let i=0;i<4;i++){
      const d=evBox(0.48,0.95,0.28,i%2?0x2f7a5a:0x6a3a7a);
      d.position.set(-1.2+i*0.85,0.5,1.25); g.add(d);
      const hd=new THREE.Mesh(new THREE.SphereGeometry(0.18,12,10), new THREE.MeshLambertMaterial({color:0xc79a6b}));
      hd.position.set(-1.2+i*0.85,1.08,1.25); g.add(hd);
    }
    hint='سهرة شارع — اقرب واضرب رقصة معاهم'; pay=150; say='إيه الجمال ده! خد بقشيش يا معلم';
  } else if(kind==='food'){
    /* p85: عربية كشري — بتشتري طبق بـ٣٠ ج.م ودمك يرجع */
    const cart=evBox(1.9,0.85,1.05,0x8a4a22); cart.position.set(0,0.78,0); g.add(cart);
    const top=evBox(2.0,0.08,1.15,0xd8c9a8); top.position.set(0,1.24,0); g.add(top);
    for(const dx of [-0.6,0.6]){
      const w=new THREE.Mesh(new THREE.CylinderGeometry(0.26,0.26,0.14,12),
        new THREE.MeshLambertMaterial({color:0x1b1b1f}));
      w.rotation.x=Math.PI/2; w.position.set(dx,0.26,0.62); g.add(w);
    }
    const pot=new THREE.Mesh(new THREE.CylinderGeometry(0.46,0.4,0.52,16),
      new THREE.MeshStandardMaterial({color:0x333a44,metalness:0.6,roughness:0.45}));
    pot.position.set(-0.45,1.55,0); g.add(pot);
    const lid=new THREE.Mesh(new THREE.CylinderGeometry(0.48,0.48,0.06,16),
      new THREE.MeshStandardMaterial({color:0xb9c0c8,metalness:0.7,roughness:0.3}));
    lid.position.set(-0.45,1.84,0); g.add(lid);
    for(let i=0;i<3;i++){
      const st=new THREE.Mesh(new THREE.SphereGeometry(0.14+i*0.05,8,6),
        new THREE.MeshBasicMaterial({color:0xf2f2f2,transparent:true,opacity:0.22}));
      st.position.set(-0.45+(i-1)*0.14,2.0+i*0.16,0.02*i); g.add(st);
    }
    for(let i=0;i<3;i++){
      const pl=new THREE.Mesh(new THREE.CylinderGeometry(0.17,0.15,0.04,12),
        new THREE.MeshLambertMaterial({color:0xe8e2d2}));
      pl.position.set(0.42,1.30+i*0.05,0.18); g.add(pl);
    }
    const tray=evBox(0.5,0.09,0.42,0xc9a227); tray.position.set(0.55,1.30,-0.2); g.add(tray);
    const postMat2=new THREE.MeshLambertMaterial({color:0x2b2f36});
    for(const dx of [-1.0,1.0]){
      const p1=new THREE.Mesh(new THREE.BoxGeometry(0.07,2.3,0.07),postMat2);
      p1.position.set(dx,1.15,-0.45); g.add(p1);
    }
    for(let i=0;i<6;i++){
      const st=new THREE.Mesh(new THREE.BoxGeometry(0.35,0.06,1.25),
        new THREE.MeshLambertMaterial({color:i%2?0xd23c3c:0xf4f1e8}));
      st.position.set(-0.88+i*0.35,2.34,-0.1); st.rotation.x=-0.12; g.add(st);
    }
    const ven=evBox(0.46,0.95,0.3,0xf0efe6); ven.position.set(0.15,1.72,0.5); g.add(ven);
    const vhead=new THREE.Mesh(new THREE.SphereGeometry(0.19,12,10),
      new THREE.MeshLambertMaterial({color:0xc79a6b}));
    vhead.position.set(0.15,2.32,0.5); g.add(vhead);
    hint='عربية كشري — اقرب وكل طبق بـ٣٠ ج.م'; pay=0; say='بالهنا والشفا يا معلم';
  } else if(kind==='breakdown'){
    const car=evBox(4.0,0.92,1.8,0x2b3a55); car.position.set(0,0.76,0); g.add(car);
    const cab=evBox(2.0,0.75,1.7,0x223049); cab.position.set(-0.4,1.45,0); g.add(cab);
    const hood=evBox(1.5,0.09,1.6,0x33465f); hood.position.set(1.5,1.35,0); hood.rotation.z=-0.5; g.add(hood);
    for(let i=0;i<4;i++){
      const w=new THREE.Mesh(new THREE.CylinderGeometry(0.32,0.32,0.24,12), new THREE.MeshLambertMaterial({color:0x14161a}));
      w.rotation.x=Math.PI/2; w.position.set(i<2?-1.3:1.3,0.32,i%2?0.95:-0.95); g.add(w);
    }
    const cone=new THREE.Mesh(new THREE.ConeGeometry(0.3,0.75,10), new THREE.MeshLambertMaterial({color:0xe2622a}));
    cone.position.set(-2.9,0.38,0); g.add(cone);
    const man=evBox(0.5,1.0,0.28,0x8a5a2b); man.position.set(2.6,1.0,0.6); g.add(man);
    const hd=new THREE.Mesh(new THREE.SphereGeometry(0.19,12,10), new THREE.MeshLambertMaterial({color:0xb98a63}));
    hd.position.set(2.6,1.62,0.6); g.add(hd);
    hint='عربية عطلانة في نص الشارع'; pay=80; say='تسلم إيدك يا أسطى، ربنا يكرمك';
  } else if(kind==='fight'){
    /* p86: مشاجرة — راجلين بيتخانقوا وناس بتتفرج */
    const manA=evBox(0.46,0.98,0.3,0x8a4a22); manA.position.set(-0.55,0.49,0); g.add(manA);
    const headA=new THREE.Mesh(new THREE.SphereGeometry(0.18,12,10),
      new THREE.MeshLambertMaterial({color:0xc79a6b}));
    headA.position.set(-0.55,1.12,0); g.add(headA);
    const manB=evBox(0.46,0.98,0.3,0x2f4a6a); manB.position.set(0.55,0.49,0); g.add(manB);
    const headB=new THREE.Mesh(new THREE.SphereGeometry(0.18,12,10),
      new THREE.MeshLambertMaterial({color:0xb98a63}));
    headB.position.set(0.55,1.12,0); g.add(headB);
    /* raised fists so it reads as a fight from far */
    const fistMat=new THREE.MeshLambertMaterial({color:0xc79a6b});
    for(const f of [[-0.32,1.15],[0.32,1.15]]){
      const fist=new THREE.Mesh(new THREE.SphereGeometry(0.11,10,8),fistMat);
      fist.position.set(f[0],f[1],0.2); g.add(fist);
    }
    /* two onlookers keeping their distance */
    for(const dz of [-1.5,1.5]){
      const w=evBox(0.42,0.92,0.28,dz<0?0x6a3a7a:0x2f7a5a);
      w.position.set(dz*0.9,0.46,dz); g.add(w);
      const h=new THREE.Mesh(new THREE.SphereGeometry(0.17,12,10),
        new THREE.MeshLambertMaterial({color:0xc79a6b}));
      h.position.set(dz*0.9,1.05,dz); g.add(h);
    }
    hint='مشاجرة في الشارع — اقرب وفكّها'; pay=80; say='تسلم إيدك يا معلم، كنا هنقتل بعض';
  } else if(kind==='thief'){
    /* p86: حرامي شايل الشنطة وبيجري */
    const thief=evBox(0.44,0.96,0.28,0x1f2733); thief.position.set(0,0.48,0); g.add(thief);
    const thead=new THREE.Mesh(new THREE.SphereGeometry(0.18,12,10),
      new THREE.MeshLambertMaterial({color:0xb98a63}));
    thead.position.set(0,1.1,0); g.add(thead);
    const bag=evBox(0.34,0.3,0.2,0x8a1c4a); bag.position.set(0.38,0.72,0.1); g.add(bag);
    /* the woman he robbed, further down the street with her arm up */
    const lady=evBox(0.42,0.9,0.26,0x7a3a6a); lady.position.set(-2.6,0.45,0.6); g.add(lady);
    const lhead=new THREE.Mesh(new THREE.SphereGeometry(0.17,12,10),
      new THREE.MeshLambertMaterial({color:0xc79a6b}));
    lhead.position.set(-2.6,1.02,0.6); g.add(lhead);
    const arm=new THREE.Mesh(new THREE.BoxGeometry(0.1,0.5,0.1),
      new THREE.MeshLambertMaterial({color:0xc79a6b}));
    arm.position.set(-2.35,1.25,0.6); arm.rotation.z=-0.5; g.add(arm);
    hint='حرامي! اقرب وامسكه'; pay=100; say='ربنا يخليك يا ابني، كانت شنطة العمر';
  } else {
    const kid=evBox(0.36,0.62,0.26,0xe0b13c); kid.position.set(0,0.5,0); g.add(kid);
    const hd=new THREE.Mesh(new THREE.SphereGeometry(0.17,12,10), new THREE.MeshLambertMaterial({color:0xc79a6b})); hd.position.set(0,0.95,0); g.add(hd);
    hint='طفل تايه في الشارع'; pay=70; say='شكراً يا عم! أنا كنت خايف';
  }
  state.event={kind:kind,x:x,z:z,hint:hint,pay:pay,say:say,age:0};
  bubble(x,2.4,z,EV_BUBBLE[kind]||'أنا تايه…');
  if(kind==='wedding'&&Sound&&Sound.horn) Sound.horn();
  showZone(hint);
  Sound.paper();
  return kind;
}
function resolveStreetEvent(){
  const ev=state.event; if(!ev) return;
  if(ev.kind==='food'){
    if(state.money<30){
      showZone('معاكش ٣٠ ج.م للطبق');
      bubble(player.pos.x,2.6,player.pos.z,'تعالى لما يبقى معاك يا معلم');
      clearStreetEvent(); state.evTimer=rnd(45,85);
      return;
    }
    state.money-=30; state.hp=Math.min(100,state.hp+28);
    updateHUD(); saveProgress();
    showZone('أكلت كشري بـ٣٠ ج.م — دمك رجع +٢٨');
    bubble(player.pos.x,2.6,player.pos.z,ev.say);
    Sound.paper();
    clearStreetEvent(); state.evTimer=rnd(45,85);
    return;
  }
  state.money+=ev.pay; updateHUD();
  showZone((ev.kind==='sahra'?'رقصت معاهم وخدت بقشيش +':(ev.kind==='wedding'?'زمّرت للعريس +':'ساعدت الراجل +'))+ev.pay+' ج.م');
  if(ev.kind==='sahra'){ state.hp=Math.min(100,state.hp+8); updateHUD(); }
  bubble(player.pos.x,2.6,player.pos.z,ev.say);
  Sound.paper();
  clearStreetEvent();
  state.evTimer=rnd(45,85);
}
function updateStreetEvents(dt){
  if(state.event){
    state.event.age+=dt;
    for(let i=0;i<evFlames.length;i++){
      const f=evFlames[i], k=state.t*7+i;
      f.scale.set(1+0.16*Math.sin(k),1+0.22*Math.sin(k*1.3),1);
      f.material.opacity=0.72+0.22*Math.sin(k*0.9);
    }
    if(state.event.age>80){ showZone('فات الوقت — المشكلة اتحلت لوحدها'); clearStreetEvent(); state.evTimer=rnd(45,85); }
    return;
  }
  state.evTimer=(state.evTimer||40)-dt;
  if(state.evTimer<=0) spawnStreetEvent();
}

/* ================= p64: talk to people in the street ================= */
const TALK_LINES=[
  {who:'عم صابر — سواق ميكروباص', line:'الشارع ده ما بيسكتش، من الفجر للفجر'},
  {who:'أم خميس — بائعة عيش', line:'خد رغيف يا ابني، إنت شكلك جعان'},
  {who:'شعبان — صبي المحل', line:'أولاد شبانة عندهم بسبوسة تخلي الواحد ينسى اسمه'},
  {who:'مهندس طارق', line:'المرور هنا مزنوق، خد بالك من الإشارة'},
  {who:'حسن — توك توك', line:'التوك توك بيدخل كل حتة، مش زي العربيات'},
  {who:'أستاذ رمضان', line:'لو البوليس شافك بتجري، النجوم بتزيد واحدة واحدة'},
  {who:'بنت الجيران', line:'مفيش حاجة أحلى من كورنيش بالليل'},
  {who:'عم رجب — قهوجي', line:'شاي وقهوة على حسابي، المرة الجاية ادفع'},
  {who:'طالب في الثانوي', line:'أنا مستني الميكروباص من الصبح، مش بيجي'},
  {who:'ست نجاة', line:'ربنا يستر، الشارع بقى فيه حوادث كتير'}
];
let talkTimer=0;
function nearestPed(){
  let best=null, bd=6.25;
  for(const o of peds){
    const dx=o.p.group.position.x-player.pos.x, dz=o.p.group.position.z-player.pos.z;
    const d2=dx*dx+dz*dz;
    if(d2<bd){ bd=d2; best=o; }
  }
  return best;
}

/* ================= p73: حوارات مصرية بردود ================= */
const TALK_TREES=[
  {who:'عم صابر — سواق ميكروباص', line:'الشارع ده ما بيسكتش، من الفجر للفجر', reps:[
    {t:'عندك شغل؟', say:'فيه شغلين النهاردة — تحب توصيلة بضاعة ولا تاكسي؟', reps:[
      {t:'توصيلة بضاعة', say:'خد الكرتونة من المحل ووصّلها، وخد بالك من الخبطات', act:'shopjob'},
      {t:'تاكسي', say:'اركب عربيتك وشمّر، الراكب مستنيك', act:'taxi'},
      {t:'سيبها المرة الجاية', say:'براحتك يا باشا، أنا موجود'}]},
    {t:'سلام عليكم', say:'وعليكم السلام ورحمة الله، خد بالك من نفسك'}]},
  {who:'مهندس طارق', line:'المرور هنا مزنوق، خد بالك من الإشارة', reps:[
    {t:'فين أقرب بنزينة؟', say:'بنزينة تعاون على اليمين قبل الكوبري، متفوّتهاش'},
    {t:'عايز أعرف حاجات في الشارع', say:'اسأل براحتك، أنا قاعد هنا من الصبح', reps:[
      {t:'فين معرض العربيات؟', say:'آخر الشارع شمال، معرض أولاد شبانة — فيه توك توك رخيص'},
      {t:'فين الجراج؟', say:'جمب المعرض على الشمال، بيصلّح ويموّن ببلاش'},
      {t:'البوليس بيعمل إيه؟', say:'لو عليك نجوم، بيمدّوا أسلاك شوكة في الشارع — خد بالك'}]}]},
  {who:'أم خميس — بائعة عيش', line:'خد رغيف يا ابني، إنت شكلك جعان', reps:[
    {t:'ربنا يخليكي', say:'كل بالهنا والشفا يا حبيبي', act:'heal'},
    {t:'أنا شبعان والله', say:'براحتك يا ابني، أنا قلت أهو'}]},
  {who:'مهندس طارق', line:'المرور هنا مزنوق، خد بالك من الإشارة', reps:[
    {t:'فين أقرب بنزينة؟', say:'بنزينة تعاون على اليمين قبل الكوبري، متفوّتهاش'},
    {t:'فين معرض العربيات؟', say:'آخر الشارع شمال، معرض أولاد شبانة — فيه توك توك رخيص'}]},
  {who:'حسن — سواق توك توك', line:'التوك توك بيدخل كل حتة، مش زي العربيات', reps:[
    {t:'بتاعك ده بكام؟', say:'التوك توك في المعرض بـ٢٥٠٠ ج.م، أرخص من اللي في دماغك'},
    {t:'سلام يا حسن', say:'سلام يا باشا، ربنا يكرمك'}]},
  {who:'ست نجاة', line:'ربنا يستر، الشارع بقى فيه حوادث كتير', reps:[
    {t:'البوليس بيسأل؟', say:'إنت عملت حاجة؟ مالك ومال البوليس؟', reps:[
      {t:'لا خلاص، بسلامة', say:'أمال إيه يا ابني، روح ربنا معاك'},
      {t:'عايز أهرب منهم', say:'اسكت وامشي على مهلك، وابعد عن الكلاكس والزحمة'}]},
    {t:'متخافيش', say:'يا رب يا ابني، ربنا يحفظك'}]},
  {who:'شعبان — صبي المحل', line:'أولاد شبانة عندهم بسبوسة تخلي الواحد ينسى اسمه', reps:[
    {t:'فيه شغل توصيل؟', say:'أيوه، ادخل المحل واطلب طلبية أولاد شبانة', act:'shopjob'},
    {t:'هعدي عليك', say:'تنوّر يا باشا، البسبوسة سخنة'}]},
  {who:'عم رجب — قهوجي', line:'شاي وقهوة على حسابي، المرة الجاية ادفع', reps:[
    {t:'تسلم يا عم رجب', say:'العفو يا باشا، ربنا يوفقك', act:'heal'},
    {t:'أنا مستعجل', say:'ماشي يا باشا، خد بالك من نفسك'}]},
  {who:'أم خميس — بتبيع خضار', line:'الطماطم النهاردة نار يا ابني، والله', reps:[
    {t:'بكام الكيلو؟', say:'عشرة جنيه، وأهو كله طالع من السوق بدري', reps:[
      {t:'هات كيلو', say:'اتفضل يا حبيبي، وربنا يخليك'},
      {t:'غالي شوية', say:'روح شوف غيري يا ابني، ده أرخص سعر في الشارع'}]},
    {t:'سلام يا أم خميس', say:'سلام يا ابني، خد بالك من نفسك في الشارع'}]},
  {who:'عسكري مرور', line:'الشارع ده ممنوع الوقوف فيه، أنا مش بهزّر', reps:[
    {t:'أنا ماشي حالًا', say:'طيب، امشي على مهلك وخد بالك من الإشارة'},
    {t:'فين أقرب بنزينة؟', say:'على طول وأنت داخل، شمال قبل الكوبري'}]},
  {who:'وليد — بيشتغل في الجراج', line:'أي عربية تعبانة هاتها للجراج، بنصلّح كل حاجة', reps:[
    {t:'بتعملوا إيه بالظبط؟', say:'تصليح وبنزين ودهان كمان', reps:[
      {t:'بكام الدهان؟', say:'٣٠٠ ج.م في الجراج، وسبع ألوان تقول لي عليها'},
      {t:'وفيه تزويد؟', say:'أيوه، موتور وكاوتش وشحنة نيترو — ادخل الجراج وشوف'}]},
    {t:'ماشي يا وليد', say:'تنوّر يا باشا، الجراج فاتح على طول'}]}
];
let talkReplies=null, talkPed=null;
function renderReplies(reps){
  const box=document.getElementById('talkReplies');
  if(!box) return;
  box.innerHTML='';
  if(!reps||!reps.length) return;
  for(let i=0;i<reps.length;i++){
    (function(i){
      const b=document.createElement('button');
      b.textContent=reps[i].t;
      b.setAttribute('data-rep',String(i));
      b.addEventListener('pointerdown',function(e){ e.preventDefault(); chooseReply(i); });
      box.appendChild(b);
    })(i);
  }
}
function chooseReply(i){
  const r=talkReplies&&talkReplies[i];
  if(!r) return false;
  const p=talkPed;
  talkReplies=null;
  renderReplies(null);
  const who=elTalkWho.textContent;
  /* p78: a reply can open another round of choices instead of ending the talk */
  if(r.reps && r.reps.length){
    showTalk(who, r.say||'…', r.reps);
    if(p&&p.p&&p.p.group) bubble(p.p.group.position.x,2.35,p.p.group.position.z,r.say||'…');
    if(p) p.chatCool=16;
    return true;
  }
  showTalk(who, r.say||'…');
  if(p&&p.p&&p.p.group) bubble(p.p.group.position.x,2.35,p.p.group.position.z,r.say||'…');
  if(r.act==='job' && !state.job) startJob();
  else if(r.act==='shopjob' && !state.job) startShopJob();
  else if(r.act==='taxi' && !state.job) startTaxi();
  else if(r.act==='heal'){ state.hp=Math.min(100,state.hp+15); updateHUD(); Sound.paper(); }
  else if(r.act==='scare'){ if(p&&p.p&&p.p.acts) playAct(p.p,'run'); }
  if(p) p.chatCool=16;
  return true;
}

function showTalk(who,line,reps){
  elTalkWho.textContent=who;
  elTalkLine.textContent=line;
  elTalk.style.display='block';
  if(elTalk.classList) elTalk.classList.toggle('on', !!(reps&&reps.length));
  renderReplies(reps||null);
  talkReplies=(reps&&reps.length)?reps:null;
  talkTimer=talkReplies?600:5.0;
}
function talkToPed(o){
  if(!o) return false;
  if(o.role==='mech') return talkMech(o);
  if(o.role==='racer') return talkRacer(o);
  talkPed=o;
  /* p73: people react to your wanted level before anything else */
  if(state.stars>=2){
    const line='إنت اللي عامل المشكلة دي؟ الشرطة بتلف عليك';
    showTalk('واحد من الشارع',line,[
      {t:'مش أنا', say:'معلش، شكلك مريب يا باشا'},
      {t:'أيوه ومفتخر', say:'ابعد عني! بلاش مشاكل معايا', act:'scare'}]);
    bubble(o.p.group.position.x,2.35,o.p.group.position.z,line);
    o.chatCool=16;
    return true;
  }
  const tree=pick(TALK_TREES);
  showTalk(tree.who,tree.line,tree.reps);
  bubble(o.p.group.position.x,2.35,o.p.group.position.z,tree.line);
  if(o.p && o.p.acts) playAct(o.p,'idle');
  o.chatCool=16;
  return true;
}
/* p65: the mechanic repairs the last car you drove, for 200 EGP */
function talkMech(o){
  const pos=o.p.group.position;
  let v=state.lastVeh;
  if(!v||v.hp>=99.5){
    v=null;
    for(const c of vehicles){
      if(c.hp<99.5 && Math.hypot(c.obj.position.x-player.pos.x,c.obj.position.z-player.pos.z)<14){ v=c; break; }
    }
  }
  if(!v){
    showTalk('الأسطى سيد — ميكانيكي','عربيتك زي الفل يا باشا، لو خبطتها هاتها هنا');
    bubble(pos.x,2.35,pos.z,'عربيتك زي الفل يا باشا');
    if(o.p&&o.p.acts) playAct(o.p,'idle');
    o.chatCool=16;
    return true;
  }
  if(state.money<200){
    showTalk('الأسطى سيد — ميكانيكي','تصليحها بـ٢٠٠ ج.م، وانت معاكش. ارجع لما تجيب');
    bubble(pos.x,2.35,pos.z,'٢٠٠ ج.م يا باشا ومش معاك');
    if(o.p&&o.p.acts) playAct(o.p,'idle');
    o.chatCool=16;
    return true;
  }
  state.money-=200;
  v.hp=100;
  updateHUD();
  Sound.paper();
  showTalk('الأسطى سيد — ميكانيكي','خلصت، شغّل وامشي على مهلك');
  bubble(pos.x,2.35,pos.z,'خلصت يا باشا، على مهلك بقى');
  showZone('الأسطى صلّح العربية — ٢٠٠ ج.م');
  o.chatCool=16;
  return true;
}
function talkRacer(o){
  const pos=o.p.group.position;
  const say=function(who,line){
    showTalk(who,line);
    bubble(pos.x,2.35,pos.z,line);
    if(o.p&&o.p.acts) playAct(o.p,'idle');
    o.chatCool=16;
    return true;
  };
  if(state.race) return say('كابتن سامح — سباق','كمّل السباق يا بطل، النقط الزرقا في الشارع');
  if(!state.driving) return say('كابتن سامح — سباق','اركب عربيتك وارجعلي، ٤ نقط و٩٥ ثانية والجايزة ٥٠٠');
  if(state.money<100) return say('كابتن سامح — سباق','الاشتراك ١٠٠ ج.م يا بطل، ارجع لما تجيب');
  say('كابتن سامح — سباق','يلا بينا! ٤ نقط و٩٥ ثانية');
  startRace();
  return true;
}
function updateTalk(dt){
  if(talkTimer>0){ talkTimer-=dt; if(talkTimer<=0) elTalk.style.display='none'; }
}

function honk(){
  const v=state.driving; if(!v) return false;
  Sound.init();
  if(Sound.horn) Sound.horn();
  bubble(v.obj.position.x,2.4,v.obj.position.z,'بِيب بِيب!');
  for(const o of peds){
    const dx=o.p.group.position.x-v.obj.position.x, dz=o.p.group.position.z-v.obj.position.z;
    if(dx*dx+dz*dz<196 && Math.random()<0.55){
      bubble(o.p.group.position.x,2.3,o.p.group.position.z,pick(HORN_LINES));
    }
  }
  return true;
}
function interact(){
  if(!state.playing) return;
  if(state.driving && nearRacer()){ startRace(); return; }
  if(state.driving && nearFuel()){ refuel(); return; }
  if(state.driving){ honk(); return; }
  if(state.event && !state.driving){
    const d=Math.hypot(player.pos.x-state.event.x, player.pos.z-state.event.z);
    if(d<4.6){ resolveStreetEvent(); return; }
  }
  if(nearFoalCart() && !state.job) startFoalJob();
  if(nearestVehicle()){ toggleVehicle(); return; }
  if(talkToPed(nearestPed())) return;
}

function updateJob(dt){
  if(!state.job) return;
  dt=dt||0.016;
  jobMarker.rotation.y+=0.02;
  if(shopBox&&shopBox.visible){
    const v=state.driving;
    if(v){
      shopBox.position.set(v.obj.position.x,2.5,v.obj.position.z);
      shopBox.rotation.y=v.heading;
    } else {
      shopBox.position.set(player.pos.x,2.5,player.pos.z);
      shopBox.rotation.y=player.heading;
    }
  }
  if(state.job.kind==='shop'&&!state.job.late){
    state.job.t-=dt;
    if(state.job.t<=0){
      state.job.late=true;
      state.job.pay=Math.round(state.job.pay*0.5);
      showZone('اتأخرت على الطلبية — الأجر نقص');
    }
  }
  const d=Math.hypot(player.pos.x-state.job.x, player.pos.z-state.job.z);
  if(d<4.5 && state.driving){
    if(state.job.kind==='taxi' && state.job.stage===0){
      state.job.stage=1;
      const nx=rnd(-150,150), nz=(Math.random()<0.5?6.2:-6.2);
      state.job.x=nx; state.job.z=nz;
      jobMarker.position.set(nx,0.2,nz);
      bubble(player.pos.x,2.6,player.pos.z,'ودّيني هناك لو سمحت');
      showZone('الراكب ركب — ودّيه العلامة الزرقا التانية');
      return;
    }
    state.money+=state.job.pay;
    updateHUD();
    if(state.job.kind==='taxi'){
      showZone('خلصت المشوار +'+state.job.pay+' ج.م');
      bubble(player.pos.x,2.6,player.pos.z,'تسلم إيدك يا أسطى');
    } else if(state.job.kind==='foal'){
      showZone('وصّلت الفول +'+state.job.pay+' ج.م');
      bubble(player.pos.x,2.6,player.pos.z,'تسلم إيدك يا أسطى');
      Sound.paper();
    } else if(state.job.kind==='shop'){
      showZone('وصّلت طلبية المحل +'+state.job.pay+' ج.م');
      bubble(player.pos.x,2.6,player.pos.z,'تسلم إيدك، حلويات أولاد شبانة دي حكاية');
      Sound.paper();
    } else {
      showZone('وصلت التوصيلة +'+state.job.pay+' ج.م');
    }
    if(shopBox) shopBox.visible=false;
    state.job=null;
    jobMarker.visible=false;
    jobMarker.material.color.setHex(0xffcc33);
  }
}

/* --- shop --- */
const CLOTHES=[
  {shirt:0x1c1f26,pants:0x2b3d5c,name:'تيشيرت أسود وجينز'},
  {shirt:0xf2f2f2,pants:0x22242a,name:'تيشيرت أبيض وجينز أسود'},
  {shirt:0x8a1c1c,pants:0x2f2f33,name:'تيشيرت أحمر'},
  {shirt:0x1f6f4a,pants:0x3b3b3b,name:'تيشيرت أخضر'}
];
function buyClothes(){
  if(state.money<250){ showZone('معاكش فلوس كفاية'); return; }
  state.money-=250;
  state.clothes=(state.clothes+1)%CLOTHES.length;
  const c=CLOTHES[state.clothes];
  if(playerChar) recolorCharacter(playerChar.group,{shirt:c.shirt,pants:c.pants,skin:0xc98a5b,hair:0x141010,shoe:0xe8e8e8});
  updateHUD();
  showZone('لبست '+c.name+' — ٢٥٠ ج.م');
}
/* p60: a reason to walk into the shop besides clothes - food heals you after a chase */
function buyFood(){
  if(state.hp>=99){ showZone('صحتك تمام — مش محتاج أكل'); return; }
  if(state.money<60){ showZone('معاكش ٦٠ ج.م'); return; }
  state.money-=60;
  state.hp=Math.min(100,state.hp+45);
  updateHUD();
  Sound.paper();
  showZone('أكلت حاجة سخنة — صحتك رجعت +٤٥');
  bubble(25.2,2.3,18.4,pick(['بالهنا والشفا يا باشا','كُل وانت سخن','ده أحلى حاجة عندنا']));
}
function buyCar(){
  if(state.money<5000){ showZone('محتاج ٥٠٠٠ ج.م للعربية'); return; }
  state.money-=5000;
  updateHUD();
  const m=gltfVehicle('carB',4.6,'sedan',{tint:0x1e5aa8})||makeSedanProc(0x1e5aa8);
  const nv=addVehicle(m, player.pos.x+4, player.pos.z, Math.PI/2, {parked:true,maxSpeed:30});
  nv.mine=true;
  state.owned=true;
  showZone('مبروك! العربية بقت بتاعتك');
}
function updateShopUI(){
  const inside=(player.pos.x>SHOP.x0+1.2 && player.pos.x<SHOP.x1-1.2 &&
                player.pos.z>SHOP.z0+1.2 && player.pos.z<SHOP.z1-1.2 && !state.driving);
  if(elShop) elShop.style.display=inside?'flex':'none';
}
if(elShop){
  elShop.addEventListener('click',function(e){
    const b=e.target.closest('button'); if(!b) return;
    const act=b.getAttribute('data-act');
    if(act==='food'){ buyFood(); }
    else if(act==='clothes'){ Sound.paper(); buyClothes(); }
    else if(act==='car'){ Sound.paper(); showZone('معرض العربيات في آخر الشارع شمال — عربيات بأسعار مختلفة'); }
    else if(act==='job') startJob();
    else if(act==='taxi') startTaxi();
    else if(act==='shopjob'){ Sound.paper(); startShopJob(); }
  });
}

const footCops=[];
function spawnFootCop(){
  if(!G.ped) return;
  const ch=buildCharacter(G.ped,{height:1.8});
  recolorCharacter(ch.group,{shirt:0x1b2f6b,pants:0x14161c,skin:0xc98a5b,hair:0x141010,shoe:0x101010});
  const ang=rnd(0,6.283), d=rnd(22,34);
  ch.group.position.set(clamp(player.pos.x+Math.cos(ang)*d,-190,190),0,
                        clamp(player.pos.z+Math.sin(ang)*d,-190,190));
  scene.add(ch.group);
  footCops.push({ch:ch, speed:0});
}
function clearFootCops(){
  for(const f of footCops){ scene.remove(f.ch.group); }
  footCops.length=0;
}
function updateFootCops(dt){
  if(state.stars<1){ if(footCops.length) clearFootCops(); return; }
  const want=Math.min(2,state.stars);
  while(footCops.length<want) spawnFootCop();
  for(const f of footCops){
    const p2=f.ch.group.position;
    const dx=player.pos.x-p2.x, dz=player.pos.z-p2.z;
    const d=Math.hypot(dx,dz)||1;
    if(d>1.4){
      f.speed=lerp(f.speed,3.9,Math.min(1,dt*3));
      p2.x+=dx/d*f.speed*dt;
      p2.z+=dz/d*f.speed*dt;
      f.ch.group.rotation.y=Math.atan2(dx,dz);
      playAct(f.ch,'run');
      /* p63: the cop on foot shouts at you as he closes in */
      f.shoutCool=(f.shoutCool||0)-dt;
      if(d<15 && f.shoutCool<=0){ f.shoutCool=rnd(6,11); bubble(p2.x,2.0,p2.z,pick(COP_RAM_LINES)); }
    } else {
      f.speed=0;
      playAct(f.ch,'idle');
      busted();
      return;
    }
    f.ch.mixer.update(dt);
  }
}


/* ================= p77: وضع الأداء بيتفعّل لوحده لو الجهاز بيهنّج ================= */
const AUTO={t0:0,n:0,sum:0,done:false,why:'',slow:0};
function autoPerfTick(dt){
  if(AUTO.done || !state.playing) return;
  /* real wall-clock, not game time: a device running at 1 fps must still be caught */
  const now=performance.now();
  if(!AUTO.t0) AUTO.t0=now;
  const fps=PERF.fps||0;
  if(fps>0){ AUTO.n++; AUTO.sum+=fps; AUTO.slow=(fps<15)?AUTO.slow+1:0; }
  const el=(now-AUTO.t0)/1000;
  const tooSlowNow=(AUTO.slow>=3);
  if(el<4 && !tooSlowNow) return;
  if(el<10 && !tooSlowNow) return;
  const avg=AUTO.n?AUTO.sum/AUTO.n:0;
  AUTO.t0=now; AUTO.n=0; AUTO.sum=0; AUTO.slow=0;
  if(!avg) return;
  let src='';
  try{ src=localStorage.getItem('gta_perf_src')||''; }catch(e){}
  if(src==='user'){ AUTO.done=true; AUTO.why='اختيار اللاعب'; return; }
  if(avg>=40){ AUTO.done=true; AUTO.why='الأداء تمام ('+Math.round(avg)+')'; return; }
  if(PERF.level>=2){ AUTO.done=true; AUTO.why='على أخف وضع'; return; }
  const next=avg<28?2:1;
  PERF.level=next; PERF.on=true;
  PERF.why='تلقائي — كان بيهنّج';
  AUTO.why='اتفعّل: '+Math.round(avg)+' فريم';
  try{
    localStorage.setItem('gta_perf',String(next));
    localStorage.setItem('gta_perf_src','auto');
  }catch(e){}
  try{ applyPerfScene(); }catch(e){}
  ADAPT.dpr=0; ADAPT.locked=false;
  try{ paintPerfBtn(); }catch(e){}
  showZone('وضع الأداء اتفعّل تلقائي — كان فيه تهنيج ('+Math.round(avg)+' فريم)');
  if(next>=2) AUTO.done=true;
}
function updatePhase2(dt){
  try{
    autoPerfTick(dt);
    saveTick(dt);
    checkCrime(dt);
    updatePolice(dt);
    updateFootCops(dt);
    updateBubbles(dt);
    updateJob(dt);
    updateRace(dt);
    updateStreetEvents(dt);
    updateTalk(dt);
    updateShopUI();
    updateShowroom();
    updateGarage(dt);
    try{ nitroTick(dt); }catch(e){}
    if(showCool>0) showCool-=dt;
  }catch(e){ fatal('P2: '+(e&&e.message||e)); }
  hudTick+=dt;
  if(hudTick>0.25){ hudTick=0; updateHUD(); }
}

/* ================= p54: performance report the player can screenshot ================= */
function perfReport(){
  const ft=PERF.ft||[];
  let fps5='—', worst='—', slow=0;
  if(ft.length>2){
    let sum=0, n=0;
    for(let i=ft.length-1;i>=0&&sum<5000;i--){ sum+=ft[i]; n++; }
    fps5=Math.round(n*1000/Math.max(sum,1));
    let mx=0;
    for(let i=Math.max(0,ft.length-600);i<ft.length;i++){ if(ft[i]>mx) mx=ft[i]; if(ft[i]>50) slow++; }
    worst=Math.round(mx);
  }
  const R=renderer.info.render;
  const gpu=(PERF.gpu||(function(){ try{ const gl=renderer.getContext(); const e=gl.getExtension('WEBGL_debug_renderer_info'); return e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):'unknown'; }catch(e){ return 'unknown'; } })()||'unknown');
  const tierName=PERF.level===2?'خفيف جدًا':(PERF.level===1?'متوسط (أداء)':'كامل');
  const rows=[
    ['الوضع', tierName+' · دقة '+renderer.getPixelRatio().toFixed(2)+(renderer.getPixelRatio()<baseDpr()-0.001?' (اتخفضت تلقائي)':'')],
    ['FPS (آخر ٥ ثواني)', String(fps5)],
    ['أبطأ فريم', worst+' مللي'],
    ['فريمات أبطأ من ٥٠ مللي', String(slow)],
    ['رحلات الرسم', String(R.calls)],
    ['المثلثات', R.triangles.toLocaleString('en-US')],
    ['وقت التحميل', ((PERF.bootMs||0)/1000).toFixed(1)+' ثانية'],
    ['الكرت', String(gpu).replace(/[()]/g,' ').replace(/^\s*ANGLE\s*/,'').replace(/\s+/g,' ').trim().slice(0,52)]
  ];
  const box=$('diagRows');
  if(box) box.innerHTML=rows.map(function(r){ return '<div class="row"><span class="k">'+r[0]+'</span><b>'+r[1]+'</b></div>'; }).join('')
    +'<div class="sub">الشاشة '+window.innerWidth+'×'+window.innerHeight+' · '+traffic.length+' عربيات · '+peds.length+' ماشي · الاختيار: '+(PERF.why||'—')+'</div>';
}
function openDiag(){
  perfReport();
  const d=$('diag'); if(d) d.style.display='flex';
}
(function(){
  const db=$('diagBtn'), ds=$('diagSmall'), dc=$('diagClose');
  if(db) db.addEventListener('click',openDiag);
  if(ds) ds.addEventListener('click',openDiag);
  if(dc) dc.addEventListener('click',function(){ const d=$('diag'); if(d) d.style.display='none'; });
  window.addEventListener('keydown',function(e){ if(e.key==='F8'||e.key==='p'||e.key==='P'){ openDiag(); } });
})();
window.__perfReport=perfReport;

/* ================= loop ================= */
const clock=new THREE.Clock();
let frameCount=0;
function tick(dt){
  state.t+=dt;
  for(const q of steamPuffs){
    const k=state.t*0.85+q.ph;
    q.s.material.opacity=0.45+0.15*Math.sin(k*1.6);
    q.s.position.y=q.y0+0.10*Math.sin(k*0.7);
    const sc=0.85+0.12*Math.sin(k*1.05);
    q.s.scale.set(sc,sc*1.5,1);
  }
  state.time=(state.time+dt*(24/620))%24;
  setTimeOfDay(state.time);
  try{ updateRain(dt); }catch(e){}
  updateHUD();

  if(state.playing){
    syncVehicleColliders();
    if(state.driving) updateDriving(dt); else updatePlayer(dt);
    updateLights(dt);
    updateTraffic(dt);
    updatePeds(dt);
    try{ chatterTick(dt); }catch(e){}
    updateCrossers(dt);
    updatePhase2(dt);
    if(!state.driving) Sound.engine(0);
    if(Math.random()<dt*0.10) Sound.distantHorn();
    /* shop hubbub: loud inside أولاد شبانة, bleeds out to the pavement */
    const sx=player.pos.x, sz=player.pos.z;
    const inX=clamp(Math.min(sx-(SHOP.x0-1),(SHOP.x1+1)-sx)/2,0,1);
    const inZ=clamp(Math.min(sz-(SHOP.z0-1),(SHOP.z1+1)-sz)/2,0,1);
    const inside=Math.min(inX,inZ);
    let lvl=inside;
    if(lvl<0.05){
      const d=Math.hypot(Math.max(SHOP.x0-sx,0,sx-SHOP.x1),Math.max(SHOP.z0-sz,0,sz-SHOP.z1));
      lvl=Math.max(0,1-d/14)*0.45;
    }
    Sound.shop(lvl);
    if(inside>0.5){
      if(!state.inShopNow){ state.inShopNow=1; Sound.bell(); state.foleyT=2.5; }
      state.foleyT=(state.foleyT||6)-dt;
      if(state.foleyT<=0){
        state.foleyT=rnd(6,15);
        if(Math.random()<0.62) Sound.chair(); else Sound.paper();
        if(Math.random()<0.45) bubble(25.05,2.4,17.95,pick(SHOP_LINES));
      }
    } else state.inShopNow=0;
  }

  // camera
  const tgt=state.driving?state.driving.obj.position:player.pos;
  updateCamera(dt,tgt.x,tgt.y+1.1,tgt.z,state.camDist);

  updateStreetLights(tgt.x,tgt.z);

  // sun target follows player
  fill.position.set(tgt.x,tgt.y+3.2,tgt.z);
  sun.target.position.set(tgt.x,0,tgt.z);
  sun.position.set(tgt.x+sunDir.x*160,Math.max(sunDir.y,0.05)*160,tgt.z+sunDir.z*160);

  // prompt
  if(state.playing&&!state.driving){
    const nv=nearestVehicle();
    const cart=nearFoalCart();
    const ev=state.event, evD=ev?Math.hypot(player.pos.x-ev.x,player.pos.z-ev.z):999;
    if(ev && evD<6){
      elPrompt.style.display='block'; elPrompt.textContent=ev.hint+' — اضغط E';
      elHelp.textContent='ساعد';
      elHelp.classList.add('on');
    } else if(cart && !state.job){
      elPrompt.style.display='block'; elPrompt.textContent='اطلب توصيلة فول';
      elHelp.classList.add('on');
    } else if(nv){
      elPrompt.style.display='block'; elPrompt.textContent='اركب '+(nv.type==='tuktuk'?'التوك توك':(nv.type==='microbus'?'الميكروباص':'العربية'));
      elHelp.classList.add('on');
    } else if(nearestPed()){
      elPrompt.style.display='block'; elPrompt.textContent='اتكلم مع الراجل — اضغط E';
      elHelp.classList.add('on');
    } else { elPrompt.style.display='none'; elHelp.classList.remove('on'); }
  } else if(state.playing&&state.driving&&nearRacer()){
    elPrompt.style.display='block'; elPrompt.textContent='ابدأ السباق — اضغط E';
    elHelp.textContent='سباق';
    elHelp.classList.add('on');
  } else if(state.playing&&state.driving&&nearFuel()){
    elPrompt.style.display='block'; elPrompt.textContent='فوّل العربية — اضغط E';
    elHelp.textContent='فوّل';
    elHelp.classList.add('on');
  } else if(state.playing&&state.driving){
    elPrompt.style.display='none';
    elHelp.textContent='زمّر';
    elHelp.classList.add('on');
  } else { elPrompt.style.display='none'; elHelp.classList.remove('on'); elHelp.textContent='ساعد'; }

  if(zoneTimer>0){ zoneTimer-=dt; if(zoneTimer<=0) elZone.style.opacity='0'; }

  frameCount++;
  /* always paint the map on the first frames (it starts blank), then every few frames */
  if(frameCount<4||frameCount%(PERF.level>=2?3:(PERF.on?4:2))===0) drawMinimap();

  if(composer) composer.render(); else renderer.render(scene,camera);
}
function animate(){
  requestAnimationFrame(animate);
  if(window.__manual) return;
  /* real wall-clock fps: dt below is clamped, so it cannot be used for this */
  const now=performance.now();
  /* p54: keep the last ~10s of real frame times so the player can hand us numbers */
  const fms=PERF.lastNow?now-PERF.lastNow:16.7;
  PERF.lastNow=now;
  if(!PERF.ft) PERF.ft=[];
  PERF.ft.push(fms); if(PERF.ft.length>600) PERF.ft.shift();
  PERF.frames=(PERF.frames||0)+1;
  if(!PERF.t0) PERF.t0=now;
  if(now-PERF.t0>=500){
    PERF.fps=Math.round(PERF.frames*1000/(now-PERF.t0));
    PERF.frames=0; PERF.t0=now;
    const fe=$('fps'); if(fe) fe.textContent=PERF.fps+' FPS';
    try{ adaptQuality(); }catch(e){}
  }
  tick(Math.min(clock.getDelta(),0.05));
}
window.__step=function(dt){ tick(dt); };

/* ================= start ================= */
function boot(){
  resize();
  setTimeOfDay(state.time);
  player.pos.set(13,0,7.6);
  player.mesh.position.copy(player.pos);
  camera.position.set(-3,3,7);
  animate();
  setTimeout(function(){ showZone('شارع الهرم — الجيزة'); },600);
}
function startGame(){
  Sound.init();
  $('start').style.display='none';
  $('hint').style.display='none';
  state.playing=true;
  showZone('شارع الهرم — الجيزة');
  if(Sound.ctx&&Sound.ctx.state==='suspended') Sound.ctx.resume();
}
$('play').addEventListener('click',startGame);
/* performance mode button: saved in localStorage, applied on the next load */
const perfBtn=$('perfBtn');
function paintPerfBtn(){
  if(!perfBtn) return;
  perfBtn.textContent=PERF.level===2?'الوضع: خفيف جدًا':(PERF.level===1?'الوضع: أداء':'الوضع: عادي');
  if(PERF.on) perfBtn.classList.add('on'); else perfBtn.classList.remove('on');
  const fe=$('fps'); if(fe) fe.style.display=PERF.on?'block':'none';
}
paintPerfBtn();
if(perfBtn) perfBtn.addEventListener('click',function(){
  const next=(PERF.level+1)%3;
  try{ localStorage.setItem('gta_perf',String(next)); localStorage.setItem('gta_perf_src','user'); }catch(e){}
  showZone(next===2?'خفيف جدًا — إعادة تحميل':(next===1?'وضع الأداء — إعادة تحميل':'الوضع العادي — إعادة تحميل'));
  setTimeout(function(){ location.reload(); },450);
});
window.__perf=PERF;
if(new URLSearchParams(location.search).has('auto')){
  setTimeout(function(){
    startGame();
    const q=new URLSearchParams(location.search);
    if(q.has('t')) { state.time=parseFloat(q.get('t')); }
    if(q.has('yaw')) state.camYaw=parseFloat(q.get('yaw'));
    if(q.has('pitch')) state.camPitch=parseFloat(q.get('pitch'));
    if(q.has('dist')) state.camDist=parseFloat(q.get('dist'));
    if(q.has('x')) player.pos.x=parseFloat(q.get('x'));
    if(q.has('z')) player.pos.z=parseFloat(q.get('z'));
    document.title='pos '+player.pos.x.toFixed(1)+','+player.pos.z.toFixed(1)+' cam '+state.camYaw.toFixed(2);
    camInit=false;
    if(q.has('magsand')) sandMat.color.set(0xff00ff);
    if(q.has('magroad')) asphaltMat.color.set(0x00ffff);
    try{
      const rc=new THREE.Raycaster();
      rc.set(new THREE.Vector3(player.pos.x,12,player.pos.z),new THREE.Vector3(0,-1,0));
      const targets=[scene.getObjectByName('road'),scene.getObjectByName('ground')].filter(Boolean);
      const hh=rc.intersectObjects(targets,false).slice(0,4).map(function(h){return (h.object.name||h.object.type)+'@'+h.point.y.toFixed(2);});
      const rd=scene.getObjectByName('road');
      document.title='PROBE '+hh.join(' | ')+' || road y='+(rd?rd.position.y.toFixed(3):'NONE')+' vis='+(rd?rd.visible:'-');
    }catch(err){ document.title='PROBE ERR '+err.message; }
    if(q.has('drive')){ const v=vehicles[0]; state.driving=v; player.mesh.visible=false; $('bCar').textContent='انزل'; $('speedo').style.display='flex'; }
  },300);
}

boot();
/* the page shows «بيتحمّل...» until the world is actually built and booted */
(function(){
  const lb=document.querySelector('#loadbar'); if(lb) lb.style.display='none';
  const pb=document.getElementById('play');
  if(pb){ pb.disabled=false; pb.textContent='ابدأ اللعب'; }
})();
PERF.bootMs=Math.round(performance.now());
try{ buildShowroom(); }catch(e){ console.warn('showroom failed',e); }

/* ================= p79: الفلوس والعربيات بتتحفظ ================= */
const SAVE_KEY='gta_save_v1';
let saveT=0, saveLoaded=false;
function saveProgress(){
  try{
    const owned=[];
    for(const s2 of SHOWROOM){ if(s2.sold) owned.push(s2.name); }
    const data={money:Math.round(state.money), clothes:state.clothes|0, owned:owned,
      clothesName:(CLOTHES[state.clothes]||{}).name||'',
      paintHex:(typeof state.paintHex==='number')?state.paintHex:null,
      upg:{engine:upg.engine|0,tyre:upg.tyre|0,nitro:upg.nitro|0}};
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    return data;
  }catch(e){ return null; }
}
function loadProgress(){
  let data=null;
  try{ data=JSON.parse(localStorage.getItem(SAVE_KEY)||'null'); }catch(e){ data=null; }
  if(!data || typeof data.money!=='number') return null;
  state.money=Math.max(0,Math.round(data.money));
  if(typeof data.clothes==='number' && CLOTHES[data.clothes]){
    state.clothes=data.clothes;
    const c=CLOTHES[state.clothes];
    if(playerChar) recolorCharacter(playerChar.group,{shirt:c.shirt,pants:c.pants,skin:0xc98a5b,hair:0x141010,shoe:0xe8e8e8});
  }
  const owned=data.owned||[];
  for(const s2 of SHOWROOM){
    if(owned.indexOf(s2.name)<0) continue;
    s2.sold=true; s2.v.mine=true; s2.v.price=0;
    try{ soldBoardTex(s2.bt); }catch(e){}
    /* the car you already own waits for you in the garage */
    const gx=(GARAGE.x0+GARAGE.x1)/2, gz=(GARAGE.z0+GARAGE.z1)/2;
    s2.v.obj.position.set(gx,0,gz); s2.v.heading=Math.PI; s2.v.obj.rotation.y=Math.PI;
    state.garageCar=s2.v;
  }
  if(data.upg){
    upg.engine=Math.max(0,Math.min(2,data.upg.engine|0));
    upg.tyre=Math.max(0,Math.min(2,data.upg.tyre|0));
    upg.nitro=Math.max(0,Math.min(2,data.upg.nitro|0));
    nitro.max=3.0+1.2*upg.nitro;
  }
  /* the paint job comes back too; paintVehicle is hoisted, so it is safe this early */
  if(typeof data.paintHex==='number' && state.garageCar){
    try{ paintVehicle(state.garageCar,data.paintHex); state.paintHex=data.paintHex; }catch(e){}
  }
  saveLoaded=true;
  updateHUD();
  if(owned.length || data.money) showZone('رجعتلك بفلوسك وعربياتك يا باشا — ' + Math.round(data.money).toLocaleString('en-US') + ' ج.م');
  return data;
}
function saveTick(dt){
  saveT+=dt;
  if(saveT<6) return;
  saveT=0;
  saveProgress();
}

try{ if(!new URLSearchParams(location.search).has('auto') && !new URLSearchParams(location.search).has('fresh')) loadProgress(); }catch(e){ console.warn('load failed',e); }

/* ================= p74: جراج أولاد شبانة ================= */
let garageCool=0, elGarage=null;
function inGarage(x,z){ return x>GARAGE.x0 && x<GARAGE.x1 && z>GARAGE.z0 && z<GARAGE.z1; }
function buildGarage(){
  const cx=(GARAGE.x0+GARAGE.x1)/2, cz=(GARAGE.z0+GARAGE.z1)/2;
  const W=GARAGE.x1-GARAGE.x0, D=GARAGE.z1-GARAGE.z0;
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(W,D),
    new THREE.MeshStandardMaterial({color:0x24272c,roughness:0.96}));
  floor.rotation.x=-Math.PI/2; floor.position.set(cx,0.16,cz); scene.add(floor);
  const ymat=new THREE.MeshStandardMaterial({color:0xf2c14e,roughness:0.85});
  for(let i=0;i<3;i++){
    const st=new THREE.Mesh(new THREE.BoxGeometry(W-0.5,0.02,0.14),ymat);
    st.position.set(cx,0.18,GARAGE.z0+1.2+i*2.6); scene.add(st);
  }
  const roof=new THREE.Mesh(new THREE.BoxGeometry(W+0.5,0.22,D+0.4),
    new THREE.MeshStandardMaterial({color:0x8d2b2b,roughness:0.82}));
  roof.position.set(cx,3.4,cz); scene.add(roof);
  const postMat=new THREE.MeshStandardMaterial({color:0x2b2f36,roughness:0.9});
  const posts=[[GARAGE.x0+0.35,GARAGE.z0+0.35],[GARAGE.x1-0.35,GARAGE.z0+0.35],
               [GARAGE.x0+0.35,GARAGE.z1-0.35],[GARAGE.x1-0.35,GARAGE.z1-0.35]];
  for(const pp of posts){
    const p=new THREE.Mesh(new THREE.BoxGeometry(0.16,3.4,0.16),postMat);
    p.position.set(pp[0],1.7,pp[1]); scene.add(p);
  }
  const t=lotCanvasTex(640,220,function(g,Wc,Hc){
    g.fillStyle='#12161f'; g.fillRect(0,0,Wc,Hc);
    g.strokeStyle='#f2c14e'; g.lineWidth=8; g.strokeRect(8,8,Wc-16,Hc-16);
    g.textAlign='center'; g.textBaseline='middle';
    g.fillStyle='#f7d774'; g.font='900 72px Cairo, Tahoma, sans-serif';
    g.fillText('جراج أولاد شبانة',Wc/2,76);
    g.fillStyle='#cfe3ff'; g.font='700 40px Cairo, Tahoma, sans-serif';
    g.fillText('تصليح وتموين على حسابنا',Wc/2,150);
  });
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(4.4,1.5),
    new THREE.MeshBasicMaterial({map:t,side:THREE.DoubleSide}));
  sign.position.set(cx,3.05,GARAGE.z0-0.06); sign.rotation.y=Math.PI; scene.add(sign);
  const bench=new THREE.Mesh(new THREE.BoxGeometry(2.0,0.9,0.6),
    new THREE.MeshStandardMaterial({color:0x3b4a5a,roughness:0.9}));
  bench.position.set(GARAGE.x1-1.3,0.62,GARAGE.z1-0.7); scene.add(bench);
}
let elPaint=null;
function updateGarage(dt){
  if(!elGarage) elGarage=document.getElementById('bGarage');
  dt=dt||0.016;
  if(garageCool>0) garageCool-=dt;
  const v=state.driving;
  if(v && inGarage(v.obj.position.x,v.obj.position.z)){
    if(v.mine) state.garageCar=v;
    if(garageCool<=0 && v.mine && (v.hp<99.5 || v.fuel<99.5)){
      v.hp=100; v.fuel=100; garageCool=6;
      showZone('الجراج صلّح عربيتك وموّنها — على حسابنا يا باشا');
      bubble(v.obj.position.x,2.4,v.obj.position.z,'اتظبطت يا باشا!');
    }
  }
  const show=(!state.driving && inGarage(player.pos.x,player.pos.z) && !!state.garageCar);
  if(elGarage) elGarage.style.display=show?'flex':'none';
  if(!elPaint) elPaint=document.getElementById('bPaint');
  if(elPaint) elPaint.style.display=show?'flex':'none';
  updateTuneUI(show);
}

/* --- p88: تزويد العربية في الجراج --- */
const TUNE={
  engine:{name:'موتور',p:[1200,1800]},
  tyre:{name:'كاوتش',p:[900,1400]},
  nitro:{name:'شحنة نيترو',p:[700,1100]}
};
const TUNE_MAX=2;
function tunePrice(kind){
  const t=TUNE[kind]; if(!t) return 0;
  const lv=upg[kind]|0;
  if(lv>=TUNE_MAX) return 0;
  return t.p[lv];
}
function tuneLabel(kind){
  const t=TUNE[kind]; if(!t) return '';
  const lv=upg[kind]|0;
  if(lv>=TUNE_MAX) return t.name+' ماكس';
  return t.name+' '+money(tunePrice(kind));
}
let elTunePad=null,elTuneE=null,elTuneT=null,elTuneN=null;
function updateTuneUI(show){
  if(!elTunePad) elTunePad=document.getElementById('tunepad');
  if(!elTuneE) elTuneE=document.getElementById('bTuneE');
  if(!elTuneT) elTuneT=document.getElementById('bTuneT');
  if(!elTuneN) elTuneN=document.getElementById('bTuneN');
  if(elTunePad) elTunePad.style.display=show?'flex':'none';
  if(!show) return;
  const pairs=[[elTuneE,'engine'],[elTuneT,'tyre'],[elTuneN,'nitro']];
  for(const pr of pairs){
    const el=pr[0]; if(!el) continue;
    el.textContent=tuneLabel(pr[1]);
    el.style.opacity=(upg[pr[1]]|0)>=TUNE_MAX?'0.55':'1';
  }
}
function buyTune(kind){
  const t=TUNE[kind]; if(!t) return false;
  const lv=upg[kind]|0;
  if(lv>=TUNE_MAX){ showZone(t.name+' على الآخر يا باشا'); return false; }
  const price=tunePrice(kind);
  if(state.money<price){ showZone('محتاج '+money(price)+' ج.م لـ'+t.name); return false; }
  state.money-=price;
  upg[kind]=lv+1;
  if(kind==='nitro'){ nitro.max=3.0+1.2*upg.nitro; nitro.charge=nitro.max; }
  saveProgress(); updateHUD(); Sound.paper();
  const msg={engine:'الموتور بقى أقوى — سرعة أكتر',tyre:'الكاوتش جديد — العربية بقت تلعب أحسن',nitro:'شحنة النيترو كبرت'}[kind];
  showZone(t.name+' Lv'+upg[kind]+' — '+msg);
  bubble(player.pos.x,2.6,player.pos.z,'تسلم إيدك يا أسطى، ظبطها صح');
  return true;
}
/* --- p84: paint shop at the garage --- */
const PAINTS=[
  {n:'أبيض',c:0xf2f2f2},{n:'أسود',c:0x1b1d23},{n:'أحمر',c:0xb02a2a},
  {n:'أزرق',c:0x24406e},{n:'أصفر تاكسي',c:0xf2c14e},{n:'أخضر',c:0x2f7a5a},
  {n:'فضي',c:0xb9c0c8}
];
const PAINT_COST=300;
let paintIdx=0;
function paintVehicle(v,hex){
  if(!v||!v.obj) return 0;
  let best=0;
  v.obj.traverse(function(o){
    if(!o.isMesh||!o.geometry) return;
    if(!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const bb=o.geometry.boundingBox;
    const vol=(bb.max.x-bb.min.x)*(bb.max.y-bb.min.y)*(bb.max.z-bb.min.z);
    if(vol>best) best=vol;
  });
  let n=0;
  v.obj.traverse(function(o){
    if(!o.isMesh||!o.geometry||!o.material) return;
    if(!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const bb=o.geometry.boundingBox;
    const vol=(bb.max.x-bb.min.x)*(bb.max.y-bb.min.y)*(bb.max.z-bb.min.z);
    if(vol<best*0.55) return;                 /* only the big body panels, never wheels or lights */
    const list=Array.isArray(o.material)?o.material:[o.material];
    list.forEach(function(m){
      if(!m||!m.color) return;
      if(m.map) return;                        /* keep anything textured */
      if(m.transparent||m.opacity<1) return;   /* keep the glass */
      m.color.setHex(hex); m.needsUpdate=true; n++;
    });
  });
  v.paint=hex;
  return n;
}
function paintGarageCar(){
  const v=state.garageCar||(state.driving&&state.driving.mine?state.driving:null);
  if(!v){ showZone('مفيش عربية في الجراج — اشتري واحدة من المعرض الأول'); return false; }
  if(state.money<PAINT_COST){ showZone('الدهان بـ٣٠٠ ج.م — معاك '+money(state.money)+' بس'); return false; }
  const p=PAINTS[paintIdx%PAINTS.length];
  paintIdx++;
  const n=paintVehicle(v,p.c);
  if(!n){ showZone('مش عارف أدهن العربية دي'); return false; }
  state.money-=PAINT_COST;
  state.paintHex=p.c;
  updateHUD(); saveProgress();
  Sound.paper();
  showZone('العربية اتدهنت '+p.n+' — '+PAINT_COST+' ج.م');
  bubble(v.obj.position.x,2.4,v.obj.position.z,'لون جديد يا باشا!');
  return true;
}
function fetchGarageCar(){
  const g=state.garageCar;
  if(!g){ showZone('مفيش عربية في الجراج — اشتري واحدة من المعرض الأول'); return false; }
  const cx=(GARAGE.x0+GARAGE.x1)/2, cz=(GARAGE.z0+GARAGE.z1)/2;
  g.obj.position.set(cx,0,cz); g.heading=Math.PI; g.speed=0; g.hp=100; g.fuel=100; g.mine=true;
  Sound.paper();
  showZone('عربيتك جاهزة في الجراج — اتظبطت واتموّنت');
  bubble(cx,2.4,cz,'يلا بينا!');
  return true;
}

try{ buildGarage(); }catch(e){ console.warn('garage failed',e); }
window.__game={THREE,scene,camera,renderer,player,state,vehicles,traffic,colliders,setTimeOfDay,peds,police,footCops,addStar,bubble,bubbles,spawnPolice,policeCar,makeSedanProc,Sound,trafficBlocker,crossers,PERF,applyPerfScene,spawnStreetEvent,clearStreetEvent,resolveStreetEvent,talkToPed,nearestPed,showTalk,peds,talkMech,MECH,STATION,refuel,nearFuel,RACER,startRace,endRace,RACE_CPS,removeRival,honk,startShopJob,SHOWROOM,LOT,buyShowroomCar,buildShowroom,updateShowroom,TALK_TREES,chooseReply,GARAGE,spikes,dropSpikes,clearSpikes,autoPerfTick,AUTO,saveProgress,loadProgress,SAVE_KEY,policeShout,updateSpikes,spawnIntercept,updateIntercept,heli,updateHeli,buildHeli,nitro,nitroTick,updateNitroVisual,upg,TUNE,buyTune,updateTuneUI,tunePrice,tuneLabel,CHATTER,chatterTick,chatterSay,chatterContext,chatterHorn,rain,setRain,updateRain,buildRain,updateUmbrellas,applyWetRoad,UMB_COLORS,getCheckpoint:function(){return checkpoint;},spawnCheckpoint,clearCheckpoint,buildGarage,updateGarage,fetchGarageCar,paintGarageCar,paintVehicle,PAINTS,getPaintIdx:function(){return paintIdx;},setPaintIdx:function(i){paintIdx=i;},getLight:function(){return lightPhase;},setLight:function(p){lightPhase=p;lightT=0;paintLights();}};
