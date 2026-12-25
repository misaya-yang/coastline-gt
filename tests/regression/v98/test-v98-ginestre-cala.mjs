import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {decodeGinestreTour} from '../../../assets/terrain/ginestre-tour-mesh.mjs';
import {calaSettlement,shapeCalaforte} from '../../../assets/terrain/ginestre-cala-plan.mjs';

const width=6.2;
assert.equal(shapeCalaforte(-137,130,20,width+10,width),20,'keep the original shoulder grade');
assert.equal(shapeCalaforte(799,348,132,90,width),132,'leave the inland arcade ridge outside the new headland');
assert.ok(shapeCalaforte(-137,130,20,79,width)>32,'form the inhabited ridge above the orchard foot');
assert.equal(shapeCalaforte(-306,142,-17,70,width),-17,'preserve the existing tidal datum at the quay');
assert.ok(calaSettlement.coast.length&&calaSettlement.stairs.length&&calaSettlement.plots.length);

for(const low of [false,true]){
 const filename=`../../../assets/terrain/ginestre-tour-cala${low?'-low':''}.bin.gz`;
 const bytes=Uint8Array.from(gunzipSync(readFileSync(new URL(filename,import.meta.url))));
 const group=decodeGinestreTour(T,bytes.buffer);
 const cala=group.children.filter(m=>m.userData.ginestreTourSite==='cala');
 const roofCells=cala.filter(m=>m.name.endsWith('scanned roof pans'));
 assert.equal(roofCells.length,2,'the old shoreline cottages and the upper town are both present');
 const high=roofCells.find(m=>m.geometry.boundingBox.max.x> -230);
 const shore=roofCells.find(m=>m!==high);
 assert.ok(high.geometry.boundingBox.max.y-shore.geometry.boundingBox.max.y>=12,
  'the terraced house roofs and shoreline cottages occupy different levels');
 const masonry=cala.filter(m=>m.name.endsWith('mortar and slate'));
 assert.ok(masonry.some(m=>m.geometry.boundingBox.min.y< -17&&m.geometry.boundingBox.max.y>14),
  'masonry connects from the quay below the tide datum into the coastal hamlet');
}
console.log('PASS Cala landing, distinct shoreline and upper roofs, and protected road and tidal grades');
