import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {QUAY_RAIL_HALF_GAUGE,createPortGantry} from '../../../assets/terrain/port-gantry.mjs';
import {quayContainerVariants,ISO40} from '../../../assets/terrain/port-industrial/quay-containers.mjs';
import {buildQuayMachineDeck,buildQuayPowerStation} from '../../../assets/terrain/port-industrial/quay-machine-deck.mjs';

const railGauge=QUAY_RAIL_HALF_GAUGE,datum=1.435;
const cranes=[-128,29,89].map(z=>({x:-299,z}));
const cargo=[
 {x:-274.4,z:-157,y:datum,yaw:0},
 {x:-274.4,z:-157,y:datum+2.602,yaw:0}
];
const assembly=buildQuayMachineDeck(T,cranes,cargo,{deck:datum,gauge:railGauge});
const rails=assembly.getObjectByName('Pier / embedded gantry rails and service curb / cube');
assert.equal(rails.count,2);
const marker=new T.Matrix4();
for(const [j,s] of [-1,1].entries()){
 rails.getMatrixAt(j,marker);
 assert(Math.abs(marker.elements[12]-(-299+s*railGauge))<.0001);
 assert(Math.abs(marker.elements[13]+marker.elements[5]/2-datum-.024)<.00001);
}
const marks=assembly.getObjectByName('Meridian / ground contact and settled hydraulic fluid');
assert.equal(marks.userData.footprints,1,'both tiers share one contact footprint');
const surface=marks.geometry.attributes.position;
for(let i=0;i<surface.count;i++)assert(Math.abs(surface.getY(i)-datum-.007)<.00001);

for(const close of [false,true]){
 const units=quayContainerVariants(T,close);
 assert.equal(units.length,4);
 for(const unit of units){
  const [a,b]=unit.bounds;
  assert(Math.abs(b[0]-a[0]-ISO40.width)<.016);
  assert(Math.abs(b[1]-a[1]-ISO40.height)<.016);
  assert(Math.abs(b[2]-a[2]-ISO40.length)<.016);
  assert(Math.abs(a[1])<.002);
  const corrugation=new Set(),pos=unit.parts[0].g.attributes.position;
  for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
   if(x>1.15&&Math.abs(y-.214)<.003&&Math.abs(z)<5.8)corrugation.add(x.toFixed(3));
  }
  assert(corrugation.size>=2,'real folds along the side wall');
  if(close){
   const body=new T.Mesh(unit.parts[0].g,unit.parts[0].mat);
   const hit=x=>new T.Raycaster(new T.Vector3(x,1,-6.75),new T.Vector3(0,0,1),0,1).intersectObject(body)[0]?.distance;
   assert(hit(-.803)+.006<hit(-.650),'door lock rods stand proud of the painted panel');
  }
 }
 const dry=units[2];
 const chilled=quayContainerVariants(T,close,true)[0];
 assert(chilled.tri>dry.tri);
}
const full=createPortGantry(T,1,{close:true});
const drive=full.children.find(mesh=>mesh.material.name==='worn gantry rail and winch steel');
assert(drive.castShadow&&drive.receiveShadow);
const fixture=buildQuayPowerStation(T);
const bounds=new T.Box3().setFromObject(fixture);
assert(Math.abs(bounds.min.y)<.017&&bounds.max.y>1.80);
console.log('Quay machinery: separate load rails, seated contact marks, ISO cargo folds and latches, powered travel and deck fixtures');
