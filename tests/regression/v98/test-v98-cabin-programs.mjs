import assert from 'node:assert/strict';
import {linkCabin} from '../../../src/render/cabin-programs.mjs';

const prior={},target={},scene={},camera={},shell={},glass={},glove={};
let active=prior,frames=0,closed=false;
const queries=[];
function program(id,ready){
 return {isReady(){return frames>=ready;},getUniforms(){
  assert.equal(active,prior);
  assert(!closed&&frames>=ready,'never block on an unlinked side');
  queries.push(id);
 }};
}
const back=program('inside',3),front=program('outside',1),hand=program('glove',2);
const slots=new Map([[glass,{programs:new Map([[1,back],[2,front]])}],
 [glove,{programs:new Map([[1,front],[3,hand]])}]]);
const renderer={compile(tree,eye,lights){
 assert.equal(tree,shell);
 assert.equal(eye,camera);
 assert.equal(lights,scene);
 assert.equal(active,target);
 return new Set([glass,glove]);
},properties:slots,extensions:{has:n=>n==='KHR_parallel_shader_compile'}};
const optics={withWorldTarget(fn){
 active=target;
 try{return fn();}finally{active=prior;}
}};
async function run(leaveAt){
 closed=false;frames=0;queries.length=0;
 const job=linkCabin(renderer,camera,scene,shell,optics,()=>closed,()=>{
  assert.equal(active,prior);
  frames++;closed=frames===leaveAt;
 });
 assert.equal(active,prior,'no render target retained across frames');
 await job;
}
await run();
assert.deepEqual(queries,['outside','glove','inside']);
await run(2);
assert.deepEqual(queries,['outside']);
renderer.extensions.has=()=>false;
await run();
assert.deepEqual(queries,[],'no blocking uniform probe without parallel link support');
console.log('Cabin variants, asynchronous link, deduplication and cancellation pass');

// Force the same driver-only skin and mirror state that reaches the real GPU.
// Even a lost framebuffer mid-pass must restore the exterior and shadow pass.
const T=await import('../../../vendor/three/build/three.module.js');
const {createCar}=await import('../../../src/vehicles/car.mjs');
const {loadCabin}=await import('../../../src/vehicles/cabin-fit.mjs');
const {createCockpit}=await import('../../../src/render/cockpit.mjs');
const world=new T.Scene(),exterior=new T.PerspectiveCamera(57,16/9,.12,3100);
const car=await createCar(T,world,{model:'f40'});
await car.visualsReady;
const pane=car.root.getObjectByName('F40 / F40_Window').material,originalSide=pane.side;
const seat=createCockpit(T,car,exterior,true,true,false,await loadCabin('f40'));
const hdr={active:true,...optics};
let draws=0;
const gpu={shadowMap:{autoUpdate:true,needsUpdate:true},render(tree,eye){
 draws++;
 assert.equal(active,target);
 assert.equal(world,tree);
 assert.notEqual(eye,exterior);
 assert.equal(eye.near,.045);
 assert(eye.userData.cockpit);
 assert.equal(pane.side,T.DoubleSide);
 assert.equal(gpu.shadowMap.autoUpdate,false);
 assert.equal(gpu.shadowMap.needsUpdate,false);
 throw Error('context interrupted');
}};
const paint=await seat.prepare(gpu,world,hdr);
assert.equal(draws,0,'no draw between animation frames');
assert.throws(paint,/context interrupted/);
assert.equal(draws,1);
assert.equal(pane.side,originalSide);
assert.equal(exterior.near,.12);
assert(!exterior.userData.cockpit);
assert.equal(seat.snapshot(),null);
assert.equal(active,prior);
assert.deepEqual(gpu.shadowMap,{autoUpdate:true,needsUpdate:true});
const original=new T.Vector4(4,8,456,200);
const rect=original.clone();
let scissored=false;
const direct={
 ...gpu,autoClear:true,getRenderTarget:()=>null,getScissor:v=>v.copy(rect),getScissorTest:()=>scissored,
 setScissor:(...p)=>p.length===1?rect.copy(p[0]):rect.set(...p),setScissorTest:v=>{scissored=v;},
 render(tree,eye){
  assert.deepEqual(rect.toArray(),[0,0,1,1]);
  assert(scissored&&eye.userData.cockpit);
  draws++;throw Error('direct interruption');
 }
};
const screen=await seat.prepare(direct,world,null);
assert.throws(screen,/direct interruption/);
assert.equal(scissored,false);
assert.deepEqual(rect,original);
assert.equal(draws,2);
assert.equal(pane.side,originalSide);
seat.dispose();screen();paint();
assert.equal(draws,2);
console.log('Grid-only HDR preparation and failed-pass recovery leave the exterior and shadow state intact');
