import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {mesaConductor} from '../../../assets/terrain/red-mesa-utilities.mjs';
import {agaveRosetteGeometry,saguaroGeometry} from '../../../assets/terrain/red-mesa-succulents.mjs';

const a=[-5,9,3],b=[52,12,-4];
const cable=mesaConductor(a,b,1.44,16);
assert.deepEqual(cable[0],a);
assert.deepEqual(cable.at(-1),b);
assert(Math.abs((a[1]+b[1])/2-cable[8][1]-1.44)<.01);
assert(cable.slice(1,-1).every((p,i)=>p[0]>cable[i][0]&&p.every(Number.isFinite)));

const scene=new T.Scene();
const track=createTrack(T,scene,{quickArt:true,circuitId:'desert'});
const terrain=createTerrain(T,scene,track,{quickArt:true});
await terrain.scansReady;
const mesh=name=>{
 const ob=scene.getObjectByName(name);
 assert(ob?.isMesh,name);
 return ob;
};
const tank=mesh('Red Mesa tank / curved riveted shell and conical cap');
assert(tank.geometry.type==='LatheGeometry'&&tank.castShadow);
assert(tank.position.distanceTo(new T.Vector3().copy(terrain.landmarks.waterTower))<1e-6);
const piers=mesh('Water tower / embedded piers');
assert.equal(piers.count,4);
let towerDraws=0;
scene.traverse(ob=>{
 if(ob.isMesh&&(ob.name.startsWith('Water tower /')||ob===tank))towerDraws++;
});
assert(towerDraws<14,'structural pieces of the same shape share an instance batch');
const matrix=new T.Matrix4(),centre=new T.Vector3();
for(let i=0;i<piers.count;i++){
 piers.getMatrixAt(i,matrix);
 centre.setFromMatrixPosition(matrix);
 const grade=terrain.renderedGroundY(centre.x,centre.z);
 assert(Math.abs(centre.y-grade+.12)<.023,'each bearing is placed on its own grade');
}
const pole=mesh('Distribution feeder / tapered treated wood');
assert(pole.castShadow);
assert.equal(mesh('Distribution feeder / sagged conductors').castShadow,false,'sub-texel wires should not stamp a dashed grid on the road');
let insulators=0;
scene.traverse(ob=>{
 if(ob.name!=='Distribution feeder / pin insulators')return;
 assert.equal(ob.geometry.type,'LatheGeometry');
 insulators+=ob.count;
});
assert(pole.count>20&&insulators===pole.count*4);

const plants=[0,1,2,3].map(i=>saguaroGeometry(T,i,true));
assert(plants.every(p=>p.attributes.cactusSurface.count===p.attributes.position.count));
assert.deepEqual(plants.map(p=>p.userData.saguaro.arms),[0,2,3,3]);
for(let i=0;i<4;i++){
 const fast=saguaroGeometry(T,i,false);
 assert(fast.index.count<plants[i].index.count*.45,'remote form must reduce submitted vertices');
 assert(fast.boundingBox.min.y<-.07);
}
const rosette=agaveRosetteGeometry(T,532,true);
assert(rosette.boundingBox.min.y<0&&rosette.boundingBox.max.y>.56);
assert(rosette.attributes.position.count>600,'several age layers of folded leaf blades');
console.log('Red Mesa roadside foundations, attachments, and succulent detail verified');
