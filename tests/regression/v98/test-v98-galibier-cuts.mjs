import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {installAlpineSnowmelt} from '../../../assets/terrain/alpine-snowmelt.mjs';
import {bakeSkyVisibility} from '../../../src/render/sky-visibility.mjs';
import {celestialDirection} from '../../../assets/lighting/sky/registered-light.mjs';
import {solarRegistration,regionalPlateFile} from '../../../assets/lighting/sky/regional-sky.mjs';

for(const layout of ['classic','grand']){
 const track=createTrack(T,new T.Scene(),{circuitId:'alpine',layout,quickArt:true});
 const edge=track.root.getObjectByName('Reflective gypsum-white paint and dotted grit');
 const {position,uv}=edge.geometry.attributes;
 const counters=[0,0];
 for(let i=0;i<position.count;i+=2){
  const s=uv.getY(i)/1.5;
  if(s<45||s>track.length-45)continue;
  const p=track.sample(s),x=(position.getX(i)+position.getX(i+1))*.5-p.x,z=(position.getZ(i)+position.getZ(i+1))*.5-p.z;
  const d=x*Math.cos(p.yaw)-z*Math.sin(p.yaw);
  assert(Math.abs(Math.abs(d)-3.52)<.025,'lane paint must leave room for the winter refuge');
  counters[+(d>0)]++;
 }
 assert(counters.every(c=>c>track.length*.34));
 assert.equal(track.width,6.2);
 const groundY=(x,z)=>track.project(x,z).y-.48;
 const counts=[];
 for(const low of [false,true]){
  const a=installAlpineSnowmelt(T,new T.Group(),{track,groundY,low});
  const banks=a.group.children.filter(node=>node.userData.firnBank);
  if(layout==='classic'){assert.equal(banks.length,0);continue;}
  let covered=0,faces=0;
  for(const bank of banks){
   const {start,end}=bank.userData.firnBank;
   assert(end<track.length*.24||start>track.length*.24+78,'the snow gallery is sheltered');
   const pos=bank.geometry.attributes.position;
   const index=bank.geometry.index;
   faces+=index.count/3;
   let above=0,buried=0;
   for(const i of new Set(index.array)){
    const road=track.project(pos.getX(i),pos.getZ(i));
    assert(Math.abs(road.lateral)>track.width+2.00,'leave the full driveable shoulder clear');
    const y=pos.getY(i)-groundY(pos.getX(i),pos.getZ(i));
    assert(Number.isFinite(y)&&y<4);
    if(y<0)buried++;
    if(y>.2)above++;
   }
   assert(buried>0&&above>0,'each windrow has a buried foot and an exposed break');
   covered+=end-start;
  }
  assert(covered>950&&faces<95000);
  counts.push(faces);
 }
 if(layout==='grand')assert(counts[1]<.32*counts[0]);
}
const base=new URL('../../../assets/lighting/sky/',import.meta.url);
const {galibier}=JSON.parse(await readFile(new URL('galibier.sky.json',base)));
const dir=new T.Vector3(...celestialDirection('alpine'));
for(const [id,item] of [['galibier',galibier],['galibierLow',galibier.low]]){
 const reg=solarRegistration(T,id,dir);
 assert(Math.abs(reg.x+68/360-galibier.worldAzimuthDeg/360)<1e-7);
 assert(Math.abs(reg.z-reg.y)<1e-7);
 const data=await readFile(new URL(regionalPlateFile(id),base));
 assert.equal(data.toString('ascii',12,16),'VP8L');
 assert.equal(createHash('sha256').update(data).digest('hex'),item.sha256);
}
// The firn is a second mesh on top of the parent height field. Test
// both layers and a hard-edged part without enabling all-material bias.
const scene=new T.Scene(),group=new T.Group(),sun=new T.DirectionalLight();
scene.add(group);group.add(sun);sun.position.copy(dir).multiplyScalar(140);
const tiles=['cirqueGrain','galibierCover','steel'].map(layer=>{
 const m=new T.MeshStandardMaterial();
 m.onBeforeCompile=shader=>{shader.uniforms[layer]={value:null};};
 group.add(new T.Mesh(new T.BoxGeometry(),m));
 return m;
});
const pass=createTrack(T,scene,{circuitId:'alpine',layout:'grand',quickArt:true});
const gpu={capabilities:{maxTextureSize:4096},getRenderTarget:()=>null,
 setRenderTarget(){},clear(){},render(){}};
const light=bakeSkyVisibility(T,gpu,scene,{group,sun},pass,'clear');
light.capture();
const defines=tiles.map(m=>{
 const s={...T.ShaderLib.standard,uniforms:{},defines:{}};
 m.onBeforeCompile(s,gpu);
 return s.defines.SITE_HEIGHTFIELD;
});
light.dispose();
assert.deepEqual(defines,[1,1,undefined]);
console.log('Pass refuge, gallery and cold-bank clearance, registered sky at both detail tiers');
