import { archivePath, archiveURL } from '../support/archive-paths.mjs';
// Exercise actual main module and DOM wiring in Node without launching a browser.
// Element, Canvas 2D and renderer are deliberately small shims; this validates
// callbacks and race state, not DOM layout, actual GPU frames or shader compilation.
// Cold load + live route: COAST_QA_STARTUP=1 COAST_QA_ROUTE=1 node tests/integration/qa-wrapped-game.mjs
// Full regression: COAST_QA_JITTER=1 COAST_QA_BOOST=1 COAST_QA_FULL=1 node tests/integration/qa-wrapped-game.mjs
// Optional four-car grid and isolated solo save: COAST_QA_RIVALS=1 node tests/integration/qa-wrapped-game.mjs
// Measure an archived build without enforcing the new criteria:
// COAST_QA_PATH=/tmp/coast-baseline COAST_QA_JITTER=measure node tests/integration/qa-wrapped-game.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {resolveObjectURL} from 'node:buffer';
import {registerHooks} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const startup=process.env.COAST_QA_STARTUP==='1';
const routeMode=process.env.COAST_QA_ROUTE;
const gridMode=process.env.COAST_QA_RIVALS==='1';
const modeTransitions=process.env.COAST_QA_MODES==='1';
function makeLatch(){let release;const promise=new Promise(r=>{release=r;});return {promise,held:true,release(){this.held=false;release();}};}
const latches={body:makeLatch(),paint:makeLatch(),hdr:makeLatch()};
const pending=new Set(), seen=new Set(), loaded=new Set();
const kindOf=url=>/\/930\/body(?:-cgt2)?\.bin\.gz$/.test(url)?'body':/\/930\/paint-orm\.webp$/.test(url)?'paint':/\/kloppenheim06-(?:probe\.rgbe\.gz|cubeuv\.rgb9e5\.gz|sky\.webp)$/.test(url)?'hdr':null;
async function gatedAsset(input){
 const url=new URL(input).href;assert.ok(url.startsWith(base.href),'networkless QA reads packaged assets only: '+url);
 seen.add(url);
 const kind=kindOf(url);
 if(kind&&latches[kind].held){pending.add(url);await latches[kind].promise;}
 try{const bytes=await fs.readFile(new URL(url));loaded.add(url);return bytes;}finally{pending.delete(url);}
}
const pendingAt=k=>[...pending].filter(url=>kindOf(url)===k);
const deadline=async(p,message,ms=Number(process.env.COAST_QA_TIMEOUT_MS)||45000)=>{
 let timer;try{return await Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(message)),ms);})]);}
 finally{clearTimeout(timer);}
};
const waitUntil=(condition)=>new Promise(resolve=>{function check(){if(condition())resolve();else setTimeout(check,10).unref();}check();});

const source=new URL('../../',import.meta.url);
const checkDist=process.env.COAST_QA_TARGET==='dist';
const base=process.env.COAST_QA_PATH?pathToFileURL(resolve(process.env.COAST_QA_PATH)+'/'):new URL(checkDist?'./dist/':'./',source);
if(checkDist&&!process.env.COAST_QA_PATH){
 const check=['index.html','style.css','src/app/main.mjs','src/presentation/ui.mjs','src/world/track.mjs','src/world/terrain.mjs','src/world/architecture.mjs','src/world/foliage.mjs','src/race/race.mjs','src/presentation/audio.mjs','src/driving/physics.mjs','src/vehicles/car.mjs','assets/cars/svj-model.bin.gz','assets/cars/svj-v3.mjs'];
 if(gridMode||modeTransitions)check.push('src/race/rivals.mjs','src/vehicles/rival-cars.mjs','src/driving/grid-contact.mjs');
 if(modeTransitions)check.push('src/race/practice.mjs','src/catalog/game-catalog.mjs','src/race/corner-coach.mjs');
 if(routeMode&&await fs.access(archiveURL('src/render/speed-fx.mjs',source)).then(()=>true,()=>false))check.push('src/render/speed-fx.mjs');
 for(const name of check){
  const a=await fs.readFile(archiveURL(name,source)),b=await fs.readFile(archiveURL(name,base));
  assert.ok(a.equals(b), 'stale output (rebuild dist): '+name);
 }
}
// The pre-realism baseline has no Porsche or display key; it remains runnable via COAST_QA_PATH.
const primary930=await fs.access(archiveURL('./assets/cars/930/meta.mjs',base)).then(()=>true,()=>false);
const realThree=archiveURL('./vendor/three/build/three.module.js',base).href;
const T=await import(realThree);
const virtualThree='file:///virtual/coast-qa-three.mjs';
const virtualFS='file:///virtual/coast-qa-930-fs.mjs';
const rivalModules=new Set();
registerHooks({
 resolve(specifier,ctx,next) {
  if(specifier==='three')return {url:virtualThree,shortCircuit:true};
  if(/(?:^|\/)rivals?(-cars)?\.mjs$/.test(specifier))rivalModules.add(specifier.split('/').at(-1));
  // Geometry uses a file-specific Node path (browsers call fetch). Both routes
  // enter the same real-asset gate without wrapping the car loader itself.
  if(startup&&specifier==='node:fs/promises'&&ctx.parentURL?.endsWith('/'+archivePath('assets/cars/930/loader.mjs',base)))return {url:virtualFS,shortCircuit:true};
  return next(specifier,ctx);
 },
 load(url,ctx,next) {
  if(url===virtualFS)return {shortCircuit:true,format:'module',source:'export const readFile=globalThis.coastQaReadFile;'};
  if(url!==virtualThree)return next(url,ctx);
  return {shortCircuit:true,format:'module',source:
   `export * from ${JSON.stringify(realThree)};export const WebGLRenderer=globalThis.QaRenderer;`};
 }
});

const html=await fs.readFile(archiveURL('./index.html',base),'utf8');
class Bus{
 #events=new Map();
 addEventListener(type,fn){if(!this.#events.has(type))this.#events.set(type,[]);this.#events.get(type).push(fn);}
 removeEventListener(type,fn){const a=this.#events.get(type);if(a)this.#events.set(type,a.filter(f=>f!==fn));}
 fire(type,event={}) { for(const fn of this.#events.get(type)||[])fn.call(this,{target:this,preventDefault(){},...event});}
}
class El extends Bus{
 constructor(tag='div') {
  super();this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.hidden=false;this.attributes=new Map();this.style={};this._text='';
  this.classList={classes:new Set(),toggle(k,v){if(v===undefined)v=!this.classes.has(k);if(v)this.classes.add(k);else this.classes.delete(k)}};
 }
 setAttribute(k,v){this.attributes.set(k,String(v));}
 getAttribute(k){return this.attributes.get(k)??null;}
 get textContent(){return this._text+this.children.map(c=>c.textContent??String(c)).join('');}
 set textContent(v){this._text=String(v);this.children=[];}
 append(...children){this.children.push(...children);}
 appendChild(x){this.children.push(x);return x;}
 remove(){this.removed=true;}
 focus(){document.activeElement=this;}
 blur(){document.activeElement=null;}
 closest(sel){return sel==='.sheet'&&this.tagName==='BUTTON'?this:null;}
 querySelector(sel){if(sel==='h2')return this.h2||=new El('h2');return null;}
 getContext(){return ctx2d;}
 setPointerCapture(){}
}
class Button extends El{constructor(){super('button');}}
class FileImage extends El{
 constructor(){super('img');this.complete=false;}
 // Furniture bundles decode their embedded WebP via a local Blob URL and
 // DOM event properties. Exercise those bytes under the same header checks
 // as loose images, without treating blob: as a network or filesystem URL.
 fire(type,event={}){
  super.fire(type,event);
  this['on'+type]?.call(this,{target:this,...event});
 }
 set src(url){
  this.currentSrc=url;
  const blob=String(url).startsWith('blob:')?resolveObjectURL(String(url)):null;
  const bytes=blob?blob.arrayBuffer().then(data=>Buffer.from(data)):gatedAsset(url);
  bytes.then(b=>{
   assert.equal(b.toString('ascii',8,12),'WEBP','packaged asset actually contains WebP bytes');
   const header=b.toString('ascii',12,16);let width,height;
   if(header==='VP8X'){width=1+b.readUIntLE(24,3);height=1+b.readUIntLE(27,3);}
   else if(header==='VP8L'){const flags=b.readUInt32LE(21);width=1+(flags&16383);height=1+((flags>>>14)&16383);}
   else if(header==='VP8 '){width=b.readUInt16LE(26)&16383;height=b.readUInt16LE(28)&16383;}
   assert.ok(width>0&&height>0,'expected positive WebP dimensions: '+url);
   this.width=this.naturalWidth=width;this.height=this.naturalHeight=height;this.complete=true;this.fire('load');
  }).catch(error=>this.fire('error',{error}));
 }
}
const ctx2d=new Proxy({}, {get:(_,k)=>k==='getImageData'?()=>({data:new Uint8ClampedArray(1048576)}):k==='createImageData'?(w,h)=>({data:new Uint8ClampedArray(w*h*4)}):k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):()=>{}});
const nodes=new Map();
for(const m of html.matchAll(/<([a-z0-9-]+)\b([^<>]*)>/gi)) {
 const id=m[2].match(/(?:^|\s)id="([^"]+)"/)?.[1];if(!id)continue;
 const el=m[1].toLowerCase()==='button'?new Button():new El(m[1]);el.id=id;
 el.disabled=/(?:^|\s)disabled(?:\s|$)/.test(m[2]);el.hidden=/(?:^|\s)hidden(?:\s|$)/.test(m[2]);
 assert.ok(!nodes.has(el.id),'duplicate id '+el.id);nodes.set(el.id,el);
}
const pedalTags=[...html.matchAll(/<button\b[^<>]*data-pedal="([^"]+)"[^<>]*>/g)];
const pedalNames=pedalTags.map(m=>m[1]);
const pedals=pedalTags.map(([tag,n])=>{
 const id=tag.match(/\bid="([^"]+)"/)?.[1], el=nodes.get(id)||new Button();el.dataset.pedal=n;
 return el;
});
const classes=new Map(['cockpit','edge-alert','index-menu','index-pause','index-finish'].map(k=>['.'+k,new El()]));
const hud=nodes.get('hud'),startButton=nodes.get('startBtn');
hud.querySelectorAll=selector=>selector==='[id]'?[...nodes.values()].filter(n=>n!==hud):selector==='[data-pedal]'?pedals:[];
hud.querySelector=selector=>classes.get(selector);
const win=new Bus(), doc=new Bus();globalThis.window=win;globalThis.document=doc;
globalThis.addEventListener=win.addEventListener.bind(win);globalThis.HTMLButtonElement=Button;
// The browser schedules optional roadside/terrain work after paint. Do not drop
// these callbacks: real fixture loads may depend on them. This is NOT a GPU clock.
win.requestAnimationFrame=globalThis.requestAnimationFrame=fn=>setTimeout(()=>fn(performance.now()),1);
win.cancelAnimationFrame=globalThis.cancelAnimationFrame=id=>clearTimeout(id);
globalThis.innerWidth=1366;globalThis.innerHeight=768;globalThis.devicePixelRatio=1;win.innerWidth=1366;win.innerHeight=768;
doc.body=new El('body');doc.getElementById=id=>nodes.get(id)||null;doc.querySelector=s=>nodes.get(s.slice(1))||null;
doc.createElement=tag=>tag==='button'?new Button():new El(tag);doc.createElementNS=(_,tag)=>new El(tag);
if(startup){
 // Hold asset watchdog time while CPU-only Three scene assembly (especially in six parallel
 // builds) runs. Deadline behavior itself uses virtual-clock tests with the production loader
 // in test-startup-network, test-optional-detail. These are not stopwatch benchmarks.
 const setReal=globalThis.setTimeout;
 globalThis.setTimeout=(fn,delay,...a)=>setReal(fn,[18000,120000].includes(delay)?3*60*1000:delay,...a);
 assert.ok(primary930,'startup gate is for the packaged 930 build');
 doc.createElementNS=(_,tag)=>tag==='img'?new FileImage():new El(tag);
 globalThis.Image=FileImage;globalThis.location={protocol:'https:'};globalThis.coastQaReadFile=gatedAsset;
 globalThis.fetch=async(url)=>new Response(await gatedAsset(url));
}
globalThis.matchMedia=()=>({matches:false});
let gamepads,deniedCalls=0;
Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>{
 if(gamepads)return gamepads;
 deniedCalls++;throw new DOMException('Permissions policy','SecurityError');
}});
const store=new Map([['coast-gt-mute','1'],['coast-gt-steer','sharp']]);
win.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
let loop,capturePose=false,captureFraming=false,rendered=null,visualRoot,ghostRoot,flame;
let renderScene;
let wakeMesh;
function activeTireHaze(scene){
 wakeMesh??=scene.getObjectByName('Contact wakes / local moving debris');
 if(!wakeMesh)return scene.children.filter(o=>o.isSprite&&o.visible&&o.material.opacity>.005).length;
 if(!wakeMesh.visible)return 0;
 const a=wakeMesh.geometry.getAttribute('styleData');let count=0;
 for(let i=0;i<wakeMesh.geometry.drawRange.count/6;i++)if(Math.abs(a.getW(i*4))<.1)count++;
 return count;
}
const vertex=new T.Vector3(),mvp=new T.Matrix4(),vp=new T.Matrix4();
function carInFrame(root,scene,camera){
 if(!root.visible)return null;
 scene.updateMatrixWorld(true);camera.updateMatrixWorld();vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
 let l=Infinity,r=-Infinity,b=-Infinity,t=Infinity,z=Infinity,n=0;
 root.traverseVisible(o=>{
  if(!o.isMesh||!o.name.startsWith('930 / '))return;
  const p=o.geometry.getAttribute('position');mvp.multiplyMatrices(vp,o.matrixWorld);
  for(let i=0;i<p.count;i++){
   vertex.fromBufferAttribute(p,i).applyMatrix4(mvp);const x=.5+.5*vertex.x,y=.5-.5*vertex.y;
   l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);z=Math.min(z,vertex.z);n++;
  }
 });
 return n?{x:l,y:t,width:r-l,height:b-t,closestDepth:z,vertices:n}:null;
}
class Renderer{
 constructor(){this.shadowMap={};this.info={render:{calls:0}};this.isWebGLRenderer=startup;}
 setPixelRatio(){} setSize(){}
 setAnimationLoop(fn){loop=fn;}
 render(scene,camera){
  assert.ok(scene.isScene&&camera.isPerspectiveCamera);this.info.render.calls++;renderScene=scene;
  if(capturePose){
   if(!visualRoot){
    scene.traverse(o=>{if(o.userData?.model===(primary930?'930':'svj'))visualRoot=o});
    if(!primary930)visualRoot??=scene.getObjectByName('V3 | playable coupe');
   }
   assert.ok(visualRoot,'capture actual car root, not a generated QA value');
   ghostRoot??=scene.getObjectByName('Best lap ghost')??scene.children.find(o=>o.children.some(v=>v.isLineSegments&&v.material?.color?.getHex()===0xc7ecff));
   if(!flame)visualRoot.traverse(o=>{if(o.material?.uniforms?.flamePower)flame=o;});
   const u=flame?.material.uniforms,fx=u?{visible:flame.visible,power:u.flamePower.value,reach:u.flameReach.value}:null;
   rendered={car:visualRoot.position.toArray(),camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov,
    ghost:ghostRoot?.visible?ghostRoot.position.toArray():null,fx,
    carRect:captureFraming?carInFrame(visualRoot,scene,camera):null,
    haze:routeMode?activeTireHaze(scene):0,
    reflected:scene.environment?.isDataTexture??false};
  }
 }
}
globalThis.QaRenderer=Renderer;
const started=performance.now(),entry=import(archiveURL('./src/app/main.mjs',base));
let readyMs;
if(startup){
 await deadline(Promise.race([entry.then(()=>assert.fail('start bypassed unreleased Porsche body')),waitUntil(()=>pendingAt('body').length&&pendingAt('hdr').length===2)]),
  '930 body and both HDR resources should load concurrently before any arrives');
 for(const id of ['startBtn','raceAiBtn','practiceBtn'])if(nodes.has(id))assert.equal(nodes.get(id).disabled,true,'unreleased primary geometry must gate '+id);
 assert.equal(pendingAt('body').length,1,'one gate for the single primary geometry fetch');
 assert.ok(!win.__coastReady,'no falsely playable state while waiting for race geometry');
 latches.body.release();
 await deadline(entry,'Porsche geometry alone must unlock the game, even with sky/probe/paint delayed');
 readyMs=Math.round(performance.now()-started);
 assert.equal(pendingAt('hdr').length,2,'a real sky + light-probe request still stalled when motor has loaded');
 assert.equal(pendingAt('paint').length,1,'the selected OEM paint atlas really is stalled');
 for(const id of ['startBtn','raceAiBtn','practiceBtn'])if(nodes.has(id))assert.equal(nodes.get(id).disabled,false,'optional photographic detail must not gate '+id);
 // Read the packaging declaration: old build comparisons still run with their own primary filename.
 const primary=html.match(/rel="preload"[^>]*href="([^"]*930\/body[^"]*\.gz)"/)?.[1];
 assert.ok(primary&&loaded.has(archiveURL(primary,base).href),'preloaded bytes must correspond to the actual requested geometry, not a stale/second pack');
 assert.equal([...seen].filter(url=>kindOf(url)==='body').length,1,'do not fetch both the old and new body');
}else await entry;
assert.ok(win.__coastReady&&loop);
let now=100, frames=0;
const state=()=>win.__coastState();
const step=(n=1,dt=1000/60)=>{for(let i=0;i<n;i++){loop(now+=dt);frames++;}};
const click=id=>{const elem=nodes.get(id);assert.ok(elem&&!elem.disabled,'click should reach an enabled control: '+id);elem.fire('click');};
const key=(a,on=true)=>win.fire(on?'keydown':'keyup',{code:a});
if(primary930)assert.equal(state().carModel,'930','the real menu/player uses the packaged Porsche and did not silently fall back to SVJ');
assert.equal(state().mode,'menu');assert.equal(state().steering,'sharp');assert.equal(startButton.disabled,false);
if(startup)capturePose=true;
step(6);
if(startup){
 capturePose=false;
 assert.ok(rendered,'menu render is not waiting for optional assets');
 assert.equal(state().photographicSky,false);
 assert.ok(nodes.get('startup-poster')?.removed||nodes.get('world').classList.classes.has('is-live'),'poster clears after real rendering begins');
 assert.ok(state().contactOcclusion,'ready path includes the actual car’s tyre contact shadow');
}
assert.equal(nodes.get('soundBtn').getAttribute('aria-pressed'),'true','persisted mute');
assert.equal(nodes.get('steerSharp').getAttribute('aria-pressed'),'true','persisted setting visible');
click('startBtn');assert.equal(state().mode,'drive');
if(nodes.get('displayBtn')){
 key('KeyH');assert.equal(hud.dataset.clean,'yes');assert.equal(nodes.get('displayBtn').getAttribute('aria-pressed'),'true');
 click('displayBtn');assert.equal(hud.dataset.clean,'no');
}
key('KeyW');step(90);assert.equal(state().speed,0,'countdown holds car still');
step(212);assert.ok(state().speed>3,'keydown reaches vehicle despite blocked gamepad API');
if(startup){
 const before=state();
 assert.equal(before.photographicSky,false);assert.ok(before.time>0&&pendingAt('hdr').length===2&&pendingAt('paint').length===1,
  'physics must already be advancing before the optional assets become available');
 latches.hdr.release();latches.paint.release();
 // HDR compilation is deferred while the car is moving, not allowed to stall a live lap.
 const beforeHDR=state().photographicSky;
 assert.equal(beforeHDR,false);
 key('Escape');assert.equal(state().mode,'paused');
 await deadline(waitUntil(()=>{
  let paintReady=false;visualRoot.traverse(o=>{
   const map=o.material?.roughnessMap;
   if(map?.image?.complete&&map.image.currentSrc?.endsWith('/paint-orm.webp'))paintReady=true;
  });
  return paintReady&&state().photographicSky;
 }),'actual late-loading WebP and HDR never upgraded the active scene');
 assert.deepEqual(state().position,before.position,'late assets must not teleport the already-driving car');
 assert.equal(state().time,before.time,'late assets must not restart the race');
 assert.equal(state().carModel,'930');
 capturePose=true;step(28);capturePose=false;
 key('Escape');assert.equal(state().mode,'drive');
 assert.ok(rendered.reflected,'upgraded scene really has the photographic reflection texture');
 console.log('Progressive startup passed (Node + controlled asset delays, not a browser timing):',
  {readyMs,firstRenderBeforeOptional:true,trackDriveBeforeOptionalKmh:+before.speed.toFixed(1),lateUpgrade:true,requested:seen.size,loaded:loaded.size});
}
const moving=state(),steer=state().steering;
key('KeyC');assert.notEqual(state().camera,moving.camera);
key('Escape');assert.equal(state().mode,'paused');
step(80);assert.equal(state().time,moving.time,'pause freezes clock');
assert.equal(steer,'sharp');
click('steerSmooth');assert.equal(state().steering,'smooth');assert.equal(store.get('coast-gt-steer'),'smooth');
click('steerBalanced');assert.equal(state().steering,'balanced');
click('resumeBtn');assert.equal(state().mode,'drive');step(18);assert.ok(state().time>moving.time);
step(12);
for(const k of ['ShiftLeft','ShiftRight','Space']){
 key(k);step(4);assert.ok(!nodes.get('slidePlate').hidden,k+' shows handbrake status');
 assert.equal(nodes.get('slidePlate').dataset.slide,'handbrake');
 key(k,false);step(6);assert.equal(nodes.get('slidePlate').hidden,true);
}
const pedal=n=>pedals[pedalNames.indexOf(n)];
pedal('right').fire('pointerdown',{pointerId:6,pointerType:'touch'});
pedal('throttle').fire('pointerdown',{pointerId:7,pointerType:'touch'});
const p1=state();step(40);const p2=state();
assert.ok(p1.yaw!==p2.yaw,'independent held touch controls actually turn while moving');
pedal('right').fire('lostpointercapture',{pointerId:6});
pedal('throttle').fire('pointerup',{pointerId:7});
key('KeyR');assert.equal(state().speed,0);
key('KeyM');assert.equal(state().muted,false);assert.equal(store.get('coast-gt-mute'),'0');
win.fire('blur');assert.equal(state().mode,'paused','focus loss pauses and releases held inputs');
click('restartBtn');assert.equal(state().mode,'drive');assert.ok(state().countdown>2.5);
nodes.get('world').fire('webglcontextlost');assert.equal(state().mode,'paused');
assert.ok(deniedCalls>0,'the permission-denied gamepad branch really ran');
console.log('Main wiring passed:',{frames,uiNodes:nodes.size,gamepadDeniedCalls:deniedCalls,steering:store.get('coast-gt-steer'),touch:true,mode:state().mode});

// An optional complete lap through real key listeners/RAF, never by moving
// the player directly. A modest line follower reads the documented QA snapshot.
if(process.env.COAST_QA_FULL==='1'){
 const [{createTrack},T]=await Promise.all([import(archiveURL('./src/world/track.mjs',base)),import(realThree)]);
 const route=createTrack(T),angular=a=>Math.atan2(Math.sin(a),Math.cos(a)),dt=1000/60;
 click('restartBtn');step(174);
 const begin=now;let prev={},peak=0,lastGate=-1;
 const gates=[];
 for(let f=0;f<60*174&&state().mode==='drive';f++){
  if(f%6===0){
   const q=state(),u=q.speed/3.6,aim=route.sample(q.s+9+.52*u),p=q.position;
   const heading=Math.atan2(aim.x-p[0],aim.z-p[2]),err=angular(q.yaw-heading);
   let target=39;
   for(let d=0;d<110;d+=6){
    const curve=Math.abs(angular(route.sample(q.s+d+3).yaw-route.sample(q.s+d-3).yaw))/6;
    target=Math.min(target,Math.sqrt(Math.min(39*39,8.4/Math.max(.0001,curve))+16*d));
   }
   const dead=.008+.007*Math.min(1.5,u/30),cmd={
    KeyA:err< -dead,KeyD:err>dead,KeyW:u<target-.7,KeyS:u>target+1.35
   };
   for(const [k,on] of Object.entries(cmd))if(!!prev[k]!==on)key(k,on);
   prev=cmd;peak=Math.max(peak,q.speed);
   if(q.checkpoint!==lastGate){gates.push(q.checkpoint);lastGate=q.checkpoint;}
  }
  step(1,dt);
 }
 for(const k of Object.keys(prev))key(k,false);
 assert.equal(state().mode,'finished','selected route should complete using only keyboard');
 assert.deepEqual(gates,[0,1,2,3,4,5]);
 assert.ok(peak>95&&state().best>0);
 const recordKey=(primary930?'coast-gt-lap-930-v1':'coast-gt-lap-v1')+(state().handling==='grip-v96'?':grip-v96':'');
 const record=JSON.parse(store.get(recordKey));
 if(primary930)assert.ok(!store.has('coast-gt-lap-v1'),'Porsche does not replace the historic SVJ personal best or ghost');
 assert.equal(record.time,state().time,'best lap persisted through the actual game wiring');
 assert.ok(record.frames.length>450,'enough ghost frames stored for a whole-time trial');
 assert.notEqual(nodes.get('finishTime').textContent,'—');
 click('againBtn');step(4);
 assert.equal(state().mode,'drive');assert.equal(state().time,0);
 assert.equal(state().best,record.time,'restart keeps best lap');
 console.log('Full keyboard time trial passed:',{gates,ms:Math.round(now-begin),best:record.time,peakKmh:Math.round(peak),ghostFrames:record.frames.length,renderScale:state().renderScale});
 // Replay old best while deliberately not accelerating. It soon becomes
 // farther than the 2.7 m fade cutoff and can be sampled independently.
 if(process.env.COAST_QA_JITTER){
  step(239);
  let held=0,pairs=0,physics=0,previous=null,prevTime=-1,visible=0;
  capturePose=true;
  for(let i=0;i<144;i++){
   step(1,1000/144);
   const t=state().time, g=rendered.ghost;if(g)visible++;
   if(previous&&g){
    pairs++;if(Math.hypot(...g.map((v,k)=>v-previous[k]))<1e-8)held++;
    if(t===prevTime)physics++;
   }
   previous=g;prevTime=t;
  }
  capturePose=false;
  console.log('Recorded ghost replay @144Hz:',{visible,held,pairs,physicsHold:physics/pairs,renderHold:held/pairs});
  assert.ok(visible>=132&&physics>12,'recorded ghost visible and duplicate physics ticks arise during replay');
  if(process.env.COAST_QA_JITTER==='1')assert.ok(held/pairs<.01,'ghost pose should use interpolated race time, not the discrete clock');
 }
}

// Pose-only QA with the real integrator and camera, independent of GPU timing.
// High-refresh/uneven cadence should not present fixed-step position holds.
if(process.env.COAST_QA_JITTER){
 const strict=process.env.COAST_QA_JITTER==='1';
 const d=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i])),dot=(a,b)=>a.reduce((v,e,i)=>v+e*b[i],0);
 const subtract=(a,b)=>a.map((v,i)=>v-b[i]);
 const norm=(a)=>Math.hypot(...a);
 const rounded=(x,n=3)=>Number(x.toFixed(n));
 const rms=a=>Math.sqrt(a.reduce((v,e)=>v+e*e,0)/a.length);
 const quantile=(a,q)=>[...a].sort((x,y)=>x-y)[Math.min(a.length-1,Math.floor(q*a.length))];
 const run=({name,cadence,view})=>{
  if(state().mode==='drive')click('pauseBtn');
  click('restartBtn');assert.equal(state().mode,'drive');
  for(let i=0;state().camera!==view&&i<3;i++)key('KeyC');
  assert.equal(state().camera,view);
  step(174);assert.equal(state().countdown,0);
  key('KeyW');
  // Sportwagen have different acceleration and ratios. Begin the measurement
  // near 40 km/h rather than assuming the SVJ's elapsed acceleration time.
  let warm=0;while(state().speed<40&&warm++<270)step(1);
  assert.ok(state().speed>=40,'reached clean-motion test band in a bounded warmup');
  const samples=[];
  let elapsed=0,i=0;capturePose=true;
  while(elapsed<1420){
   const tick=cadence[i++%cadence.length];
   rendered=null;step(1,tick);
   assert.ok(rendered,'a frame was submitted to the actual renderer interface');
   const q=state(),f=rendered;
   assert.ok(q.speed>34&&q.impact<.02&&q.surface==='asphalt','clean motion sample, no collision');
   assert.ok(f.car.concat(f.camera,f.quaternion,[f.fov]).every(Number.isFinite),'finite rendering pose');
   if(strict){
    assert.deepEqual(q.visualPosition,f.car,'QA body pose is actually rendered');
    assert.deepEqual(q.cameraPosition,f.camera,'QA camera pose is actually rendered');
   }
   elapsed+=tick;samples.push({...f,physics:q.position,speed:q.speed/3.6,t:elapsed/1000});
  }
  key('KeyW',false);capturePose=false;
  const pairs=samples.slice(1).map((next,j)=>{
   const prev=samples[j],dt=next.t-prev.t;
   const cv=subtract(next.car,prev.car).map(x=>x/dt),kv=subtract(next.camera,prev.camera).map(x=>x/dt);
   const rotation=2*Math.acos(Math.max(0,Math.min(1,Math.abs(dot(next.quaternion,prev.quaternion)))))/dt;
   return {cv,kv,rotation,rollVel:norm(cv),snap:d(next.physics,prev.physics)<1e-8,modelLag:d(next.physics,next.car),speed:(next.speed+prev.speed)/2};
  });
  const rotationalSteps=pairs.slice(1).map((p,i)=>Math.abs(p.rotation-pairs[i].rotation));
  const motionVelocityError=rms(pairs.map(p=>(p.rollVel-p.speed)/p.speed));
  const meanSpeed=pairs.map(p=>p.speed).reduce((a,b)=>a+b,0)/pairs.length;
  const jitter=(axis)=>rms(pairs.slice(1).map((p,i)=>d(p[axis],pairs[i][axis])))/meanSpeed;
  const metrics={name,view,samples:samples.length,physicsHold:pairs.filter(p=>p.snap).length/pairs.length,renderHold:pairs.filter(p=>p.rollVel<.02).length/pairs.length,
   motionVelocityError,bodyJitter:jitter('cv'),cameraJitter:jitter('kv'),cameraRotationStepP95:quantile(rotationalSteps,.95),
   renderLag:Math.max(...pairs.map(p=>p.modelLag))};
  if(strict){
   assert.ok(pairs.some(p=>p.snap),name+' must exercise more frames than physics ticks');
   assert.ok(metrics.renderHold<.01,name+' rendered car may not stall between fixed physics ticks');
   assert.ok(metrics.motionVelocityError<.075,name+' apparent speed should not jitter around physical speed');
   assert.ok(metrics.bodyJitter<.09,name+' second-order pose jitter despite interpolation');
   assert.ok(metrics.cameraJitter<.07,name+' camera jitter while following steady motion');
   assert.ok(metrics.renderLag<.60,name+' no excessive follow lag while masking raw motion');
  }
  return Object.fromEntries(Object.entries(metrics).map(([k,v])=>[k,typeof v==='number'?rounded(v,5):v]));
 };
 const scenarios=[
  {name:'144Hz desktop',cadence:[1000/144],view:'追车'},
  {name:'uneven mixed 4–16ms',cadence:[4,10,6,16,5,11],view:'低机位'},
  {name:'144Hz onboard',cadence:[1000/144],view:'引擎盖'},
 ];
 const poses=scenarios.map(run);console.log('Render-pose QA (does not measure GPU frame rate):',JSON.stringify(poses,null,2));
 // Explicit resets and scene cuts must clear interpolation history.
 if(strict){
  key('KeyR');capturePose=true;step(1,1000/144);capturePose=false;
  assert.ok(d(rendered.car,state().position)<.035,'reset must not tween from the old position');
  assert.ok(d(rendered.camera,rendered.car)<18,'camera snaps to the correct car after reset');
  const before=state();click('pauseBtn');step(18,1000/144);assert.deepEqual(state().visualPosition,before.visualPosition,'paused visual position must not drift while physics is frozen');
 }
}

// Verify launch timing, force, store/depletion, 3 device entry points and
// multiple-button interactions. Real vehicle and RAF; no stubbed boost writes.
if(process.env.COAST_QA_BOOST==='1'){
 const eps=1e-7;
 const dt=1000/60, q=()=>state(),reserve=()=>q().boostReserve;
 const levels=[];
 const hudValue=()=>Number(nodes.get('nitroMeter').getAttribute('aria-valuenow'));
 const panel=nodes.get('nitroReadout');
 const restart=(advance=173)=>{
  gamepads=undefined;
  if(q().mode==='drive')click('pauseBtn');
  click('restartBtn');assert.equal(q().mode,'drive');
  for(let i=0;i<3&&q().camera!=='追车';i++)key('KeyC');
  step(advance);
  assert.equal(reserve(),1,'full restart refills the bottle');
  assert.equal(q().boostActive,false,'not automatically activated');
 };
 const activate=(input,on)=>{
  if(input==='N')key('KeyN',on);
  if(input==='gamepad B')gamepads=[{connected:true,mapping:'standard',axes:[0,0],buttons:Array.from({length:17},(_,i)=>({value:i===1&&on?1:0,pressed:i===1&&on}))}];
  if(input==='touch')pedal('nitro').fire(on?'pointerdown':'pointercancel',{pointerId:19,pointerType:'touch'});
 };
 assert.ok(panel&&pedal('nitro')&&nodes.has('nitroMeter'),'HTML contains turbo controls and meter');
 restart(0);key('KeyW');activate('N',true);step(97);assert.ok(q().countdown>0&&q().speed===0);
 assert.equal(reserve(),1,'loading/countdown hold must not use nitro');assert.equal(q().boostActive,false);
 activate('N',false);key('KeyW',false);
 // A/B matched launches, same wheel input and times. Compare physical kph and rendered camera FOV.
 const launch=(nitro)=>{
  restart();
  key('KeyW');if(nitro)key('KeyN');
  let activeAt=null,peakFov=-Infinity,peakFlame=0,peakReach=0;
  capturePose=true;
  for(let i=0;i<112;i++){
   step(1,dt);const z=q();peakFov=Math.max(peakFov,z.cameraFov);
   if(z.boostActive&&activeAt===null)activeAt=(i+1)/60;
   if(rendered?.fx?.visible){peakFlame=Math.max(peakFlame,rendered.fx.power);peakReach=Math.max(peakReach,rendered.fx.reach);}
  }
  capturePose=false;
  const z=q();
  key('KeyW',false);if(nitro)key('KeyN',false);
  return {kmh:z.speed,travel:z.s-8,activeAt,fuel:z.boostReserve,fov:peakFov,peakFlame,peakReach};
 };
 const regular=launch(false),turbo=launch(true);
 assert.equal(regular.fuel,1);assert.equal(regular.activeAt,null);
 assert.ok(turbo.activeAt>.02&&turbo.activeAt<.7,'fuel is used upon moving, not at a standstill');
 assert.ok(turbo.fuel<.79&&turbo.fuel>.53,'approximately 1.8s of boost was consumed');
 assert.ok(turbo.kmh>regular.kmh+8&&turbo.travel>regular.travel+1,'nitro adds drive force, not just HUD cosmetics');
 assert.ok(turbo.fov>regular.fov+2,'camera noticeably responds to boost');
 assert.equal(regular.peakFlame,0,'the real plume mesh is absent at ordinary throttle');
 assert.ok(turbo.peakFlame>.5&&turbo.peakReach>.3,'active boost sends a visible tailpipe primitive to Three (shader pixels not asserted)');
 assert.equal(panel.dataset.state,'active');assert.ok(Math.abs(hudValue()-100*turbo.fuel)<2);
 // Cooling and refill while rolling. Do not accidentally count stationary or brake time.
 step(28);assert.equal(q().boostActive,false);assert.equal(panel.dataset.state,'ready');
 assert.ok(Math.abs(reserve()-turbo.fuel)<=eps,'release delay avoids immediate fuel recovery');
 step(62);assert.ok(reserve()>=turbo.fuel+.02,'recharge after rolling + cooldown');
 // Non-keyboard inputs must correct the same verified physics and display.
 for(const input of ['gamepad B','touch']){
  restart();key('KeyW');step(61);
  if(input==='touch'){
   key('KeyW',false);
   pedal('throttle').fire('pointerdown',{pointerId:20,pointerType:'touch'});
  }
  const before=q(),ready=reserve();activate(input,true);step(30);
  const engaged=q();
  assert.ok(engaged.boostActive&&ready-engaged.boostReserve>.08,input+' activates real boost and drains the same tank');
  assert.ok(engaged.speed>before.speed,input+' accelerates');
  assert.equal(panel.dataset.state,'active',input+' reaches HUD');
  activate(input,false);step(8);
  assert.equal(q().boostActive,false,input+' release/cancel stops boost immediately');
  // Uncaptured/blurred touch while held also must not carry into resumed play.
  if(input==='touch'){
   activate('touch',true);step(3);const active=q();assert.ok(active.boostActive);
   win.fire('blur');step(34);assert.equal(q().mode,'paused');
   assert.equal(q().boostActive,false);assert.ok(Math.abs(reserve()-active.boostReserve)<=eps,'pause does not drain/refill');
   click('resumeBtn');step(10);assert.equal(q().boostActive,false,'blur clears pointer ownership');
   assert.ok(Math.abs(reserve()-active.boostReserve)<=eps,'no stuck touch drain');
  }
  levels.push({input,consumed:+(ready-engaged.boostReserve).toFixed(3),speedDelta:+(engaged.speed-before.speed).toFixed(2)});
  key('KeyW',false);gamepads=undefined;
 }
 // Inputs remain delivery-controlled through the key and touch paths.
 restart();key('KeyW');key('KeyN');step(72);assert.ok(q().boostActive);
 for(const inhibit of ['KeyS','ShiftLeft']){
  const level=reserve();key(inhibit);step(4);
  assert.equal(q().boostActive,false,inhibit+' cancels nitro');
  assert.ok(Math.abs(reserve()-level)<=eps,inhibit+' stops consumption');
  key(inhibit,false);step(20);assert.ok(q().boostActive,'releases gate again once '+inhibit+' fades');
 }
 const before=reserve();key('KeyR');assert.equal(q().speed,0,'reset clears prior speed immediately');step(1);
 assert.ok(q().speed<.10,'after reset, held gas starts a new launch rather than preserving speed');
 assert.equal(q().boostActive,false);assert.ok(Math.abs(reserve()-before)<=eps,'checkpoint reset cannot refill');
 key('KeyN',false);key('KeyW',false);
 // Separate depletion run using real keys on the track. Drive to sustain charge
 // burn; dynamic left/right reference avoids spending time grazing the rail.
 restart();const [{createTrack},T]=await Promise.all([import(archiveURL('./src/world/track.mjs',base)),import(realThree)]);
 const route=createTrack(T),angular=a=>Math.atan2(Math.sin(a),Math.cos(a));
 key('KeyW');key('KeyN');
 let steer={},activeFrames=0;const move=lookahead=>{
  const a=q(),p=a.position,aim=route.sample(a.s+9+(lookahead||.52)*a.speed/3.6);
  const err=angular(a.yaw-Math.atan2(aim.x-p[0],aim.z-p[2]));
  const next={KeyA:err<-.014,KeyD:err>.014};
  for(const [k,v] of Object.entries(next))if(!!steer[k]!==v)key(k,v);
  steer=next;
 };
 for(let f=0;f<310;f++){
  if(f%4===0)move();
  step(1);if(q().boostActive)activeFrames++;
 }
 assert.ok(q().boostReserve<.001&&q().boostActive===false,'tank depletes after a finite activation');
 assert.ok(activeFrames>=250&&activeFrames<=280,'burn approximates 4.45s at 60Hz');
 assert.equal(panel.dataset.state,'empty');assert.equal(hudValue(),0);
 // Held at empty cannot regenerate or reactivate. Do not wait for a new lap.
 for(let f=0;f<36;f++){if(f%4===0)move();step(1);assert.ok(!q().boostActive&&reserve()<=eps);}
 for(const k of [...Object.keys(steer),'KeyN','KeyW'])key(k,false);
 console.log('Turbo integration passed:',{regular,turbo,otherInputs:levels,activeSeconds:activeFrames/60,emptyHUD:hudValue()});
}

// Real route through actual key/RAF wiring. Focus on what the user sees and
// does: model projection, neutral cornering, drift recovery, and local R.
// COAST_QA_ROUTE=measure records the old build without enforcing new limits.
if(routeMode){
 const strict=routeMode==='1';
 const {createTrack}=await import(archiveURL('./src/world/track.mjs',base));
 const route=createTrack(T), angular=a=>Math.atan2(Math.sin(a),Math.cos(a));
 const check=(condition,message,stats)=>{if(strict)assert.ok(condition,message+(stats?' '+JSON.stringify(stats):''));};
 const near=(a,b)=>Math.abs(angular(a-b));
 const held={};
 const keysSet=(next={})=>{
  for(const k of new Set([...Object.keys(held),...Object.keys(next)])){
   if(!!held[k]===!!next[k])continue;
   key(k,!!next[k]);held[k]=!!next[k];
  }
 };
 const follow=(target,danger=0)=>{
  const q=state(),u=q.speed/3.6,p=q.position,aim=route.sample(q.s+8+.39*u);
  const err=angular(q.yaw-Math.atan2(aim.x-p[0],aim.z-p[2]));
  const dead=.013+.007*Math.min(1.5,u/30);
  if(danger)for(let d=0;d<80;d+=5){
   const turn=near(route.sample(q.s+d+2.5).yaw,route.sample(q.s+d-2.5).yaw)/5;
   target=Math.min(target,Math.sqrt(danger/Math.max(.0001,turn)+13*d));
  }
  return {KeyA:err< -dead,KeyD:err>dead,KeyW:u<target-.23,KeyS:u>target+.78};
 };
 const until=(s,target,max=60*120,brakeForBends=7.2)=>{
  for(let i=0;i<max&&state().s<s;i++){
   if(i%3===0)keysSet(follow(target,brakeForBends));
   step(1);
  }
  keysSet();assert.ok(state().s>=s,`natural keyboard line never arrived at ${s}m`);
 };
 const screenshotPose=()=>{
  capturePose=captureFraming=true;step(1);capturePose=captureFraming=false;
  const s=state(),f=rendered,dx=f.car[0]-f.camera[0],dz=f.car[2]-f.camera[2];
  return {s:+s.s.toFixed(2),speed:+s.speed.toFixed(1),view:s.camera,
   rearSetback:+(dx*Math.sin(s.yaw)+dz*Math.cos(s.yaw)).toFixed(3),
   height:+(f.camera[1]-f.car[1]).toFixed(3),rect:f.carRect,fov:+f.fov.toFixed(1)};
 };
 keysSet();if(state().mode==='drive')click('pauseBtn');
 click('restartBtn');for(let i=0;i<3&&state().camera!=='追车';i++)key('KeyC');
 step(174); // Camera settled and GO complete, car still parked on the grid.
 const startPose=screenshotPose();
 // Current 930 camera contract: 7.38 m far chase for road visibility, 5.1 m low chase.
 // Guard both the absolute pose and the relative low-chase separation (not the pre-V9 6.8 m cap).
 check(Math.abs(startPose.rearSetback-7.38)<.08 && Math.abs(startPose.height-2.42)<.08,
   'stationary V97+ 930 chase rig must match calibrated rear offset and height',startPose);
 const fit=(pose,minWidth)=>{
  const r=pose.rect;
  check(r&&r.x>.04&&r.x+r.width<.96&&r.y>.25&&r.y+r.height<.965&&r.width>=minWidth&&r.width<.45&&r.closestDepth>= -1,
   'keep the real authored car clearly visible, out of the sightline at the bottom, unclipped',pose);
 };
 fit(startPose,.17);
 until(124,23);
 const movingPose=screenshotPose();fit(movingPose,.135);
 check(movingPose.rearSetback<8.3&&movingPose.speed>65,'raised road speed must not immediately regress to a tiny car',movingPose);
 click('viewBtn'); const lowPose=screenshotPose();
 check(lowPose.view==='低机位'&&lowPose.height<startPose.height&&lowPose.rect?.width>=.13,'the C sequence retains a usable separate low chase view',lowPose);
 key('KeyC');const hoodPose=screenshotPose();
 check(hoodPose.view==='引擎盖'&&hoodPose.rect===null&&hoodPose.rearSetback<0,'onboard view remains clear without clipping through a visible car body',hoodPose);
 key('KeyC');const resetCheck=label=>{
  const before=state(), old=route.project(before.position[0],before.position[2]);
  key('KeyR');const after=state(),center=route.project(after.position[0],after.position[2]);
  const cap=(route.checkpoints[before.checkpoint]??route.length)-3;
  const measured={label,beforeS:+before.s.toFixed(2),afterS:+after.s.toFixed(2),gate:after.checkpoint,time:+after.time.toFixed(3),fuel:+after.boostReserve.toFixed(3)};
  check(before.time===after.time&&before.checkpoint===after.checkpoint&&before.boostReserve===after.boostReserve,
   'R never grants time, checkpoints, or nitro',measured);
  check(Math.abs(after.s-Math.min(old.s,cap))<1.0&&Math.abs(center.lateral)<.02&&after.speed===0,
   'R returns to nearest road centre, except it cannot leap through a gate',measured);
  const pose=screenshotPose();
  check(Math.abs(pose.s-after.s)<.08 && pose.view===startPose.view && pose.speed===0 && Math.abs(pose.rearSetback-startPose.rearSetback)<.08 && Math.abs(pose.height-startPose.height)<.10,'R immediately restores the stationary chase setback and height (no stale pursuit lag)',pose);
  return measured;
 };
 const resets=[resetCheck('before first checkpoint (more than 100m from grid)')];
 until(route.checkpoints[0]-1,19);
 resets.push(resetCheck('immediately before first checkpoint'));
 until(route.checkpoints[0]+80,22);
 check(state().checkpoint===1,'continue driving through first checkpoint normally');
 resets.push(resetCheck('80m beyond first checkpoint'));
 const drifts=[];
 for(const entryM of [632,1160]){
  until(entryM,20.7,60*115,6.9);
  const initial=state(),dir=-Math.sign(angular(route.sample(entryM+22).yaw-route.sample(entryM+2).yaw));
  const steerKey=dir<0?'KeyA':'KeyD', counter=dir<0?'KeyD':'KeyA';
  const stats={entryM,entryKmh:+initial.speed.toFixed(1),direction:steerKey,peakDeg:0,recoverySec:null,maxLateral:0,hit:false,haze:0,driftHUD:false};
  let stable=0;capturePose=true;
  for(let i=0;i<240;i++){
   const q=state();
   keysSet(i<30?{[steerKey]:true,ShiftLeft:true,KeyW:i%7<3}:
    i<63?{[steerKey]:i%6<2,KeyW:i%6<4}:
    i<103?{[counter]:true,KeyW:i%7<3}:follow(21,7.3));
   step(1);
   const z=state(),degrees=Math.abs(z.driftAngle)*180/Math.PI,p=z.position;
   if(i<64)stats.peakDeg=Math.max(stats.peakDeg,degrees);
   if(i>=63){stable=degrees<3?stable+1:0;if(stable>=9&&stats.recoverySec===null)stats.recoverySec=(i-63-8)/60;}
   stats.haze=Math.max(stats.haze,rendered.haze);
   stats.driftHUD||=z.drifting&&nodes.get('slidePlate').dataset.slide==='drift'&&!nodes.get('slidePlate').hidden;
   stats.maxLateral=Math.max(stats.maxLateral,Math.abs(route.project(p[0],p[2]).lateral));stats.hit||=z.impact>.08;
   assert.ok(rendered.camera.every(Number.isFinite)&&rendered.car.every(Number.isFinite),'no bad camera/body pose mid-drift');
  }
  keysSet();capturePose=false;
  Object.assign(stats,{peakDeg:+stats.peakDeg.toFixed(1),maxLateral:+stats.maxLateral.toFixed(2)});
  drifts.push(stats);
  check(stats.entryKmh>=50&&stats.peakDeg>12&&stats.peakDeg<40&&stats.recoverySec!==null&&stats.recoverySec<1.4&&stats.maxLateral<route.width+1&&stats.driftHUD&&stats.haze>0&&!stats.hit,
   'both directions should produce visible and catchable drift (no rail assistance)',stats);
 }
 console.log('Live-route regression (actual keyboard/Three scene, no rasterized frame):',JSON.stringify({startPose,movingPose,lowPose,hoodPose,resets,drifts},null,2));
}

if(gridMode){
 const [{createTrack}]=await Promise.all([import(archiveURL('./src/world/track.mjs',base))]);
 const route=createTrack(T), angular=a=>Math.atan2(Math.sin(a),Math.cos(a));
 const prerace=state();assert.equal(prerace.raceMode,'solo');assert.deepEqual(prerace.rivals,[]);
 assert.equal(rivalModules.size,0,'ordinary startup and solo do not import the two optional rivals modules');
 if(prerace.mode==='drive')click('pauseBtn');
 click(prerace.mode==='finished'?'soloBtn':'pauseMenuBtn');
 assert.equal(state().mode,'menu');assert.equal(state().raceMode,'solo');
 const soloKey=(primary930?'coast-gt-lap-930-v1':'coast-gt-lap-v1')+(state().handling==='grip-v96'?':grip-v96':'');
 // Seed a deliberately beatable persistence sentinel. Merely asserting a null
 // PB wouldn't prove grid racing avoids the user's existing recording.
 const soloSentinel=JSON.stringify({time:196,frames:[[0,8,7,8,0],[22,80,9,89,.1],[196,8,7,8,0]]});
 // The already-constructed soloRace kept whichever best the earlier test
 // produced; this byte sentinel guards against grid writes to either save key.
 store.set(soloKey,soloSentinel);
 const savedAtGridStart=new Map(store);
 const gridBtn=nodes.get('raceAiBtn');
 click('raceAiBtn');
 await deadline(waitUntil(()=>state().raceMode==='rivals'&&state().mode==='drive'&&!gridBtn.disabled),'Grid click did not load and enter AI race');
 assert.deepEqual([...rivalModules].sort(),['rival-cars.mjs','rivals.mjs'],'the grid imports both optional modules only after selection');
 const initial=state();assert.equal(initial.rivals.length,3);assert.equal(initial.standings.length,4);
 assert.equal(new Set(initial.standings.map(e=>e.id)).size,4);assert.ok(initial.countdown>2.5);
 assert.deepEqual(initial.standings.map(r=>r.id).sort(),['player',...initial.rivals.map(r=>r.id)].sort());
 assert.equal(initial.best,null,'grid receives neither solo PB nor its ghost');
 key('KeyW');step(78);assert.equal(state().speed,0);assert.deepEqual(state().rivals,initial.rivals,'all four cars held during countdown');
 assert.match(nodes.get('gridRank').textContent,/^[1-4] \/ 4$/);assert.equal(nodes.get('gridRank').hidden,false);
 // Staggered launches require actual rival models in the submitted scene.
 const meshRoots=()=>{const out=[];renderScene.traverseVisible(o=>{if(o.userData?.rivalId)out.push(o);});return out;};
 assert.deepEqual(meshRoots().map(o=>o.userData.rivalId).sort(),initial.rivals.map(r=>r.id).sort());
 for(const o of meshRoots()){
  let count=0;o.traverseVisible(x=>{if(x.isMesh&&x.geometry?.attributes?.position?.count>0)count++;});
  assert.ok(count>=2,'rival is a rendered car with its own geometry, not just a value in standings');
 }
 step(171);key('KeyW',false);const before=state();
 assert.ok(before.time>1&&before.rivals.every(v=>v.speed>8&&v.time>1&&v.s!==initial.rivals.find(r=>r.id===v.id).s));
 key('Escape');step(110);assert.equal(state().mode,'paused');
 assert.equal(state().time,before.time);assert.deepEqual(state().rivals,before.rivals,'pause freezes all opponents and timer');
 click('resumeBtn');step(60);assert.ok(state().rivals.every(v=>v.time>before.time),'resume advances opponents again');
 const rival144={};
 for(let i=0;i<144;i++){
  step(1,1000/144);
  for(const o of meshRoots()){
   const id=o.userData.rivalId,p=[o.position.x,o.position.z],q=state().rivals.find(r=>r.id===id);
   const z=rival144[id]??=( {visualHolds:0,tickHolds:0,prev:null,s:null} );
   if(z.prev&&Math.hypot(p[0]-z.prev[0],p[1]-z.prev[1])<1e-8)z.visualHolds++;
   if(z.s===q.s)z.tickHolds++;
   z.prev=p;z.s=q.s;
  }
 }
 assert.ok(Object.values(rival144).every(v=>v.visualHolds===0&&v.tickHolds>12),'all visible AI cars interpolate between fixed physics ticks instead of repeating poses @144Hz');
 const interpolatedRivals=Object.fromEntries(Object.entries(rival144).map(([id,{visualHolds,tickHolds}])=>[id,{visualHolds,tickHolds}]));
 click('pauseBtn');click('restartBtn');assert.deepEqual(state().rivals,initial.rivals,'restart returns every opponent to the identical grid');
 assert.equal(state().raceMode,'rivals');assert.ok(state().countdown>2.5&&state().time===0);
 step(174);let beforeRivals,checkedReset=false;const visited=new Set(),rankingPositions=new Set();
 let cmd={},peak=0,maxImpact=0,n;
 for(n=0;n<60*180&&state().mode==='drive';n++){
  if(n%6===0){
   const q=state(),u=q.speed/3.6,p=q.position,aim=route.sample(q.s+9+.52*u);
   let target=34;
   for(let d=0;d<115;d+=6){
    const curve=Math.abs(angular(route.sample(q.s+d+3).yaw-route.sample(q.s+d-3).yaw))/6;
    target=Math.min(target,Math.sqrt(Math.min(34*34,7.7/Math.max(.0001,curve))+14*d));
   }
   const err=angular(q.yaw-Math.atan2(aim.x-p[0],aim.z-p[2])),dead=.008+.007*Math.min(1.5,u/30);
   const next={KeyA:err< -dead,KeyD:err>dead,KeyW:u<target-.7,KeyS:u>target+1.35};
   for(const [k,on] of Object.entries(next))if(!!cmd[k]!==on)key(k,on);cmd=next;
   visited.add(q.checkpoint);rankingPositions.add(q.rank);peak=Math.max(peak,q.speed);maxImpact=Math.max(maxImpact,q.impact);
   assert.equal(q.standings[q.rank-1].id,'player','live rank indexes correct standings entry');
   if(!checkedReset&&q.s>132&&q.s<148){
    beforeRivals=structuredClone(q.rivals);key('KeyR');const after=state();
    assert.deepEqual(after.rivals,beforeRivals,'player R does not reset opponents');assert.equal(after.time,q.time);assert.equal(after.checkpoint,q.checkpoint);
    assert.ok(after.s>110&&after.s<170&&after.speed===0,'R in traffic stays local and safe');checkedReset=true;
   }
  }
  step(1);
 }
 for(const k of Object.keys(cmd))key(k,false);
 assert.ok(checkedReset,'actual run exercised R against moving grid');
 assert.ok(maxImpact<.20,'scripted moving-grid reset and full race must avoid hard impact');
 const finish=state();assert.equal(finish.mode,'finished','keyboard player exited complete AI race into results');
 assert.equal(finish.checkpoint,5);assert.deepEqual([...visited],[0,1,2,3,4,5]);
 assert.ok(finish.rivals.every(r=>r.done&&r.next===5),'all opponents crossed all five gates and finished a full lap');
 assert.ok(finish.standings[finish.rank-1].done);
 assert.ok(finish.standings.every((r,i,list)=>!i||list[i-1].time<=r.time),'finish orders by actual gate-crossing timestamps');
 const board=nodes.get('gridBoard');assert.equal(board.hidden,false);
 assert.equal(board.children.length,4,'result contains four actual UI rows');
 assert.deepEqual(board.children.map(o=>o.children.find(c=>c.className==='result-driver')?.textContent??o.textContent.split(' · ')[0]),finish.standings.map(e=>e.name));
 assert.equal(nodes.get('finishBest').textContent,finish.rank+' / 4');
 assert.deepEqual(store,savedAtGridStart,'an AI race must not overwrite or append a solo PB or ghost record');
 click('soloBtn');step(20);assert.equal(state().mode,'menu');assert.equal(state().raceMode,'solo');
 assert.deepEqual(state().rivals,[]);assert.equal(meshRoots().length,0,'return to solo hides the three rival meshes');
 click('startBtn');step(175);assert.equal(state().raceMode,'solo');assert.deepEqual(state().rivals,[]);
 assert.equal(nodes.get('gridRank').hidden,true,'solo HUD has no stale rank');
 console.log('Optional grid integration passed (actual entry point/input/clock, renderer mesh inspection):',
  {grid:initial.rivals.map(v=>v.id),rank:finish.rank,seconds:finish.time,positionsSeen:[...rankingPositions],
   standings:finish.standings.map(({id,time})=>[id,+time.toFixed(3)]),peakKmh:Math.round(peak),maxImpact:+maxImpact.toFixed(3),interpolatedRivals,localReset:true,soloPreserved:true});
}

if(process.env.COAST_QA_PRACTICE==='1'){
  const {createTrack}=await import(archiveURL('./src/world/track.mjs',base));
  const {PRACTICE_SECTIONS}=await import(archiveURL('./src/race/practice.mjs',base));
  const track=createTrack(T), before=new Map(store);
  let coastalSeconds;
  const angular=a=>Math.atan2(Math.sin(a),Math.cos(a));
  for(const section of PRACTICE_SECTIONS){
    if(state().mode==='drive')click('pauseBtn');
    if(state().mode==='paused')click('pauseMenuBtn');
    if(state().mode==='finished')click('soloBtn');
    assert.equal(state().mode,'menu');
    nodes.get('bendPreset').value=section.id;click('practiceBtn');
    assert.equal(state().raceMode,'practice');assert.equal(state().s,section.start);
    assert.equal(state().practice.name,section.name);assert.deepEqual(state().rivals,[]);
    step(84);key('KeyW');step(125);key('KeyW',false);
    assert.ok(state().s>section.start+4&&state().time>1);
    key('KeyR');key('KeyR',false);
    assert.equal(state().s,section.start);assert.equal(state().time,0);
    const held={};let coachSeen=false;
    for(let i=0;i<1800&&state().mode==='drive';i++){
      if(i%3===0){
        const q=state(),[x,,z]=q.position,v=q.speed/3.6,aim=track.sample(q.s+8+.4*v);
        const err=angular(q.yaw-Math.atan2(aim.x-x,aim.z-z));
        const limit=section.id==='hairpin'?10.7:15;
        coachSeen||=!nodes.get('cornerNote')?.hidden&&q.cornerHint?.label!=null;
        const inputs={KeyW:v<limit,KeyS:v>limit+1.2,KeyA:err<-.016,KeyD:err>.016};
        for(const name of Object.keys(inputs)){if(!!held[name]!==inputs[name])key(name,held[name]=inputs[name]);}
      }
      step(1);
    }
    for(const name of Object.keys(held))key(name,false);
    assert.equal(state().mode,'finished');assert.ok(!state().practice.contact);
    assert.ok(state().practice.apexSpeed>30);assert.equal(state().checkpoint,1);
    if(nodes.has('cornerNote')){assert.ok(coachSeen,'corner note appeared on the actual approach');assert.equal(nodes.get('cornerNote').hidden,true,'corner note disappears after finish');assert.match(nodes.get('finishApex').textContent,/^\d+ km\/h$/);}
    assert.equal(state().practice.result.status,'baseline');
    assert.match(nodes.get('resultText').textContent,/首次干净过弯/,'results expose the comparison loop to the driver');
    if(section.id==='coastal')coastalSeconds=state().time;
    console.log('Practice through real keyboard and HUD',section.id,state().time,state().practice.apexSpeed);
  }
  const practiceKeys=[...store.keys()].filter(k=>k.startsWith('coast-gt-practice-v1:'));
  assert.deepEqual(practiceKeys.length,3,'three bends use three isolated clean-sector records');
  for(const k of practiceKeys){const r=JSON.parse(store.get(k));assert.ok(r.time>r.apex&&r.apex>0);}
  const tourKey='coast-gt-tour-v1';
  const earned=JSON.parse(before.get(tourKey)??'{"version":1,"medals":{},"scores":{}}');
  earned.medals['ginestre-0']={circuitId:'ginestre',carId:'930',layout:'classic',mode:'practice',
   seconds:coastalSeconds,weather:'clear',section:'coastal',status:'baseline'};
  before.set(tourKey,JSON.stringify(earned));
  assert.deepEqual(new Map([...store].filter(([k])=>!k.startsWith('coast-gt-practice-v1:'))),before,
   'practice only adds the completed coastal bronze to the tour, preserving prior scores, solo and grid bytes');
  click('soloBtn');click('startBtn');assert.equal(state().raceMode,'solo');
}

if(modeTransitions){
 const modal=()=>{
  if(state().mode==='drive')click('pauseBtn');
  if(state().mode==='paused')click('pauseMenuBtn');
  if(state().mode==='finished')click('soloBtn');
  assert.equal(state().mode,'menu');
 };
 const ai=nodes.get('raceAiBtn'), pace=nodes.get('rivalPace'), endOfLoad=()=>deadline(waitUntil(()=>!ai.disabled),'async race selection never settled');
 modal();const priorStore=new Map(store);
 pace.value='pro';click('raceAiBtn');
 assert.equal(ai.disabled,true,'AI start is genuinely pending for at least one asynchronous turn');
 nodes.get('bendPreset').value='ridge';click('practiceBtn');
 const choice=state(),s=choice.s;assert.equal(choice.raceMode,'practice');
 assert.deepEqual(choice.rivals,[]);
 // Returning to the menu quickly must not let the earlier async request
 // late-apply itself to this new visit to the same menu (ABA race).
 assert.equal(choice.practice.name,'山脊右弯');modal();
 await endOfLoad();assert.equal(state().mode,'menu');assert.equal(state().raceMode,'solo');assert.deepEqual(state().rivals,[]);
 // Repeat while actually driving practice, leaving async completion with no
 // right to overwrite countdown, on-road position, choice or standings.
 pace.value='club';click('raceAiBtn');assert.equal(ai.disabled,true);
 nodes.get('bendPreset').value='coastal';click('practiceBtn');
 await endOfLoad();assert.equal(state().raceMode,'practice');assert.notEqual(state().s,s);
 assert.equal(state().practice.name,'海岸左弯');step(74);
 assert.ok(state().countdown===0&&state().checkpointTotal===1&&!state().standings.length);
 assert.equal(nodes.get('gridRank').hidden,true);
 modal();
 // Same elapsed stationary-player conditions, distinct actual rates. Changing
 // select does not mutate a field in the in-progress previous competition.
 const paces={};
 const length=state().trackLength;
 for(const p of ['club','sport','pro','unknown']){
  pace.value=p;click('raceAiBtn');await endOfLoad();
  const q=state(),selected=p==='unknown'?'sport':p;
  assert.equal(q.raceMode,'rivals');assert.equal(q.rivalPace,selected);assert.equal(q.practice,null);
  assert.equal(q.rivals.length,3);assert.equal(q.rank,1);
  assert.ok(q.rivals.every(r=>r.time===0&&r.speed===0));
  step(60*22);
  const end=state(),oldS=new Map(q.rivals.map(r=>[r.id,r.s]));
  assert.ok(end.rivals.every(r=>r.speed>5&&r.time>18));
  assert.equal(end.rivalPace,selected);
  const distance=end.rivals.reduce((a,r)=>a+((r.s-oldS.get(r.id)+length)%length),0)/3;
  paces[p]=+distance.toFixed(3);
  modal();assert.deepEqual(state().rivals,[]);assert.deepEqual(state().standings,[]);
 }
 assert.ok(paces.club+15<paces.sport&&paces.sport+12<paces.pro,'difficulty must change physical competitor progress, not just text: '+JSON.stringify(paces));
 assert.equal(paces.unknown,paces.sport,'unrecognized pace falls back to the default deterministically');
 click('startBtn');step(174);assert.equal(state().raceMode,'solo');assert.equal(state().practice,null);
 assert.equal(state().rivalPace,null);assert.equal(state().checkpointTotal,5);
 assert.deepEqual(store,priorStore,'mode changes, stale asynchronous race choice, and short starts must never touch PB/ghost bytes');
 console.log('Mode-selection isolation and opponent progression (same 19.2 seconds on the actual course):',paces);
}

if(process.env.COAST_QA_POLISH==='1'){
  if(state().mode==='drive')click('pauseBtn');
  if(state().mode==='paused'||state().mode==='finished')click(state().mode==='paused'?'pauseMenuBtn':'soloBtn');
  assert.equal(state().mode,'menu');
  const select=nodes.get('bendPreset');
  let intercepted=false;win.fire('keydown',{target:select,code:'ArrowDown',preventDefault(){intercepted=true}});
  assert.equal(intercepted,false,'native select keeps arrow-key navigation');
  select.value='ridge';click('practiceBtn');step(7);
  assert.equal(nodes.get('hud').dataset.countdownManaged,'yes');
  assert.equal(nodes.get('startSequence').hidden,false);
  assert.equal(state().practice.id,'ridge');
  click('pauseBtn');click('hudCompact');click('motionCalm');
  assert.equal(nodes.get('hud').dataset.instrument,'compact');
  assert.equal(nodes.get('hud').dataset.motion,'reduced');
  assert.equal(store.get('coast-gt-instruments'),'compact');
  assert.equal(store.get('coast-gt-motion'),'calm');
  assert.equal(state().reducedEffects,true);
  if(nodes.has('cornerMode')){const own=nodes.get('cornerMode');own.value='off';own.fire('change');assert.equal(store.get('coast-gt-corner-hints'),'off');own.value='practice';own.fire('change');}
  click('resumeBtn');step(6);
  assert.equal(nodes.get('startSequence').hidden,false,'paused countdown resumes, including unchanged displayed integer');
  click('pauseBtn');click('hudFull');click('motionFull');click('resumeBtn');step(10);
  assert.equal(state().reducedEffects,false);assert.equal(nodes.get('hud').dataset.instrument,'full');
  console.log('Polish UI passed: native picker, practice countdown, persisted compact HUD, calm effects and resume.');
}
