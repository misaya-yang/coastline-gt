import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {bayinRiverFrame} from '../../../assets/track/routes.mjs';
import {installBayinVerge,surveyBayinVerge} from '../../../assets/terrain/bayin-verge.mjs';

const reference=createTrack(T,null,{circuitId:'bayin'});
const terrain=(x,z)=>{
 const hit=reference.project(x,z),margin=Math.max(0,Math.abs(hit.lateral)-reference.width);
 return hit.y-.28-.04*margin+.21*Math.sin(x*.044+z*.067)*Math.min(1,margin*.21);
};

const budgets=[];
for(const low of [false,true]){
 const track=createTrack(T,null,{circuitId:'bayin'});
 const river=bayinRiverFrame(track);
 const original=track.surfaceY;
 const data=surveyBayinVerge(track,terrain,{low});
 for(const rows of [data.rubble,data.cover,data.wash.flatMap(fan=>fan.rows.flat())]){
  assert(rows.length>300);
  for(const p of rows){
   assert(Math.abs(track.project(p.x,p.z).lateral)>track.width+.80);
   assert(Math.abs(p.s-river.station)>=24);
   const bank=river.at(p.x,p.z);
   assert(Math.abs(bank.u)>=710||Math.abs(bank.d)>=bank.width+2.4);
   const ground=Math.abs(p.d)-track.width<1.95?track.surfaceY(p.s,p.d):terrain(p.x,p.z);
   assert(Math.abs(p.y-ground)<.2,'pieces keep their feet on the shoulder or terrain');
  }
 }
 for(const station of [17,43,255,684,916,1924,1992]){
  const visible=data.rubble.filter(p=>Math.abs(p.s-station)<22);
  assert(visible.length>=7,`composed fragments around recorded and representative station ${station}`);
 }
 assert(data.rubble.some(p=>p.radius<.065)&&data.rubble.some(p=>p.radius>.62));
 assert(data.cover.every(p=>p.h>=.14&&p.h<.70));
 assert(data.wash.some(p=>p.wet)&&data.wash.some(p=>!p.wet));
 assert(data.wash.every(p=>p.rows.every(row=>row[0].opacity<row[1].opacity||row[1].opacity===0)));

 const root=new T.Group(),result=installBayinVerge(T,root,{track,groundY:terrain,low,weather:'rain'});
 assert(await result.ready);
 assert.equal(installBayinVerge(T,root,{track,groundY:terrain,low}),result);
 assert.equal(root.children.length,1);
 assert.equal(track.surfaceY,original);
 const sediment=result.group.children.find(mesh=>mesh.name==='Bayin verge / wet scour');
 assert(sediment?.material.forceSinglePass);
 assert.equal(sediment.geometry.attributes.color.itemSize,4);
 const {vertexShader,fragmentShader}=T.ShaderLib.standard;
 const shader={vertexShader,fragmentShader,uniforms:{}};
 sediment.material.onBeforeCompile(shader);
 assert(shader.fragmentShader.includes('diffuseColor.a*=.22+.78*smoothstep'));
 budgets.push(result.stats);
}
assert(budgets[1].draws<35&&budgets[1].draws<budgets[0].draws*.5);
assert(budgets[0].firstKilometre>540&&budgets[1].firstKilometre>330);
assert.equal((await installBayinVerge(T,new T.Group(),{track:{circuitId:'alpine'},groundY:terrain}).ready),false);
console.log('PASS Bayin verge drainage, slope contacts, river clearance, capture stations and low-quality budget');
