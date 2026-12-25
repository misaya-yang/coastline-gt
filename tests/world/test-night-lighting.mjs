import { archiveURL } from '../support/archive-paths.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';import {resolve} from 'node:path';
import {createNightLighting} from '../../src/render/night-lighting.mjs';
import {akinaBeam} from '../../src/render/akina-headlamps.mjs';
import {mountHarunaRainAir} from '../../src/render/haruna-rain-air.mjs';
const root=process.env.V9_ROOT?pathToFileURL(resolve(process.env.V9_ROOT)+'/'):new URL('../../',import.meta.url),
 T=await import(archiveURL('vendor/three/build/three.module.js',root)),{createTrack}=await import(archiveURL('src/world/track.mjs',root)),{createTerrain}=await import(archiveURL('src/world/terrain.mjs',root));
const cam=new T.PerspectiveCamera(53,1.8,.1,1200),reports=[];
for(const id of ['ginestre','alpine','desert','forest','bayin','akina','city']){
 const full=id==='city'||id==='akina',scene=new T.Scene(),track=createTrack(T,full?scene:null,{quickArt:true,circuitId:id}),terrain=full?createTerrain(T,scene,track,{quickArt:true}):null;
 if(!full){
  const plain=createNightLighting(T,scene,track,{weather:'clear'});assert(!plain.stats().active&&scene.children.length===0, id+' day free');plain.dispose();
 }
 const fx=createNightLighting(T,scene,track,{terrain,footprint:{model:'gtr'},weather:full?'clear':'fog'});
 if(full){await terrain.scansReady;fx.refresh();}
 const paired=id==='akina',lampName=paired?'Player / left dipped headlamp':'Player / photometric low beam – 60 m';
 const lamp=scene.getObjectByName(lampName);assert(lamp.isSpotLight&&!lamp.castShadow&&lamp.distance===(paired?84:60));assert(lamp.map?.isDataTexture);
 const lights=scene.getObjectsByProperty('isSpotLight',true).filter(g=>g.visible);
 assert.equal(lights.length,paired?2:1);
 if(paired){
  assert.equal(lights[0].map,lights[1].map,'dual near beams share one angular distribution texture');
  assert.ok(lights.every(l=>!l.castShadow&&l.distance===84));
  assert.ok(lights[0].position.distanceTo(lights[1].position)>1.1,'two distinct optical origins');
 }
 const tex=lamp.map,pp=tex.image.data,W=tex.image.width;
 const samp=(xx,yy)=>pp[(Math.floor(xx*W)+Math.floor(yy*tex.image.height)*W)*4];
 if(paired){
  assert(akinaBeam(0,.033-.69/35)>.85&&akinaBeam(0,.033-.69/8)<.32,'hotspot reaches the driving lane, with a lower foreground fill');
  assert(akinaBeam(-.20,.024)>akinaBeam(.20,.024)*6,'left-hand verge receives the asymmetrical shoulder');
  assert(samp(.50,.51)>170&&samp(.50,.72)<3,'textured cutoff lights the road and rejects sky spill');
 }else assert(samp(.50,.44)>150&&samp(.50,.80)<8,'lanes bright but no sky illumination');
 let min=Infinity,max=-1,litNear=0,litFar=0;
 if(full){
  const stat=fx.stats();assert(stat.retro.includes('Direction plaques and curve chevrons'));assert(stat.bakedReceivers>=6);
  assert(id==='akina'?stat.fixtureCount===3:stat.fixtureCount>40);assert.equal(stat.legacyDisabled,id==='akina'?1:0);
  const rr=scene.getObjectByName('Worn basalt asphalt / crowned & lightly damp'),att=rr.geometry.getAttribute('ntSodium');
  assert(att.normalized);const dst=rr.geometry.getAttribute('position'),p=new T.Vector3();for(let i=0;i<att.count;i+=3){
   const v=att.getX(i);p.fromBufferAttribute(dst,i);const distance=Math.min(...stat.fixtures.map(([x,y,z])=>Math.hypot(x-p.x,z-p.z)));
   min=Math.min(min,v);max=Math.max(max,v);if(v>.13&&distance<13)litNear++;if(distance>25&&v>.02)litFar++;
  }
  assert(full&&litNear>4&&litFar===0&&max>.26&&min===0,JSON.stringify({id,min,max,litNear,litFar}));
 }
 for(let i=0;i<65;i++){const st=track.length*(.14+i/74),p=track.sample(st),g=Math.atan((track.sample(st+.8).y-track.sample(st-.8).y)/1.6);
  const state=Object.freeze({...p,y:track.surfaceY(st,0),roadPitch:g,brake:.65});fx.update(state,cam);assert.equal(fx.stats().tailPower,.65);
  const direction=lamp.target.position.clone().sub(lamp.position).normalize(),axis=new T.Vector3(Math.sin(p.yaw)*Math.cos(g),Math.sin(g),Math.cos(p.yaw)*Math.cos(g));
  assert(direction.dot(axis)>.998&&direction.y<axis.y,'physical cutoff tilts with grade');
  assert(Math.hypot(lamp.position.x-p.x,lamp.position.z-p.z)>1.5,'optical source ahead of dashboard');assert(fx.stats().tail&&fx.stats().extraDraws<3);
 }
 const m=track.sample(85),test={...m,s:85,airborne:true,speed:13,brake:.41};fx.update(test,cam);assert(!fx.stats().tail);
 fx.setReducedEffects(true);assert(!fx.stats().glow&&!fx.stats().tail&&lamp.visible);
 fx.update({...test,airborne:false},cam);assert.equal(fx.stats().extraDraws,0);
 const before=fx.stats();fx.setReducedEffects(false);fx.update({...test,airborne:false},cam);const after=fx.stats();fx.refresh();
 assert.equal(fx.stats().fixtureCount,after.fixtureCount);fx.dispose();assert(!scene.getObjectByName(lampName));
 if(id==='akina')assert(scene.getObjectByName('Akina / shared low-beam spread').visible);
 if(full)assert(!scene.getObjectByName('Worn basalt asphalt / crowned & lightly damp').geometry.getAttribute('ntSodium'));
 reports.push({id,weather:full?'clear':'fog',modes:!full?'day disabled,fog active':id==='akina'?'night':'dusk',range:lamp.distance,fixtureCount:after.fixtureCount,bakedReceivers:after.bakedReceivers,max:min===Infinity?null:max,farLeakCount:litFar,nearCount:litNear,extraDraws:after.extraDraws,reducedExtra:before.extraDraws});
}
const wetScene=new T.Scene(),wetTrack=createTrack(T,null,{quickArt:true,circuitId:'akina'});
const wet=createNightLighting(T,wetScene,wetTrack,{weather:'rain',footprint:{model:'gtr'}});
const bend=wetTrack.sample(85);
wet.update({...bend,s:85,speed:24},cam);
assert.equal(wet.stats().lights,2);
assert.equal(wet.stats().scatter,false,'rain has no screen-facing haze objects on the direct path');
const rain=wet.rainProjectors,left=wetScene.getObjectByName('Player / left dipped headlamp');
assert.equal(rain.profile.value,left.map,'air and solid surfaces use the same lamps');
assert(Math.abs(rain.axis.value.dot(rain.side.value))<1e-6,'bend optics stay orthogonal independently of the tail contact normal');
const material={fragmentShader:'void main(){vec3 point=pointAt(uvScreen);gl_FragColor=vec4(col,1.);}'};
const uniforms={};
mountHarunaRainAir(material,uniforms,rain);
assert.equal(uniforms.harunaLampProfile,rain.profile);
assert.match(material.fragmentShader,/min\(depth,\(52\.-p.z\)\/v.z\)/,'the rain integration stops at the actual scene depth');
assert.match(material.fragmentShader,/col\+harunaRainLight\(point\)/,'lamp scatter is resolved with the opaque receiver');
wet.setReducedEffects(true);
assert.equal(wet.stats().scatter,false);
assert.equal(wet.stats().lights,2);
wet.dispose();
console.log(JSON.stringify(reports,null,2));
