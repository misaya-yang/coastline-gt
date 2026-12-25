// Geometry + shader integration contracts for the canopy pass. Static checks do
// not certify frame pacing or lighting realism. Those come from browser drives.
import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {sugiConifer} from '../../../assets/terrain/alder-conifers.mjs';
import {shadeHarunaCanopy} from '../../../assets/terrain/haruna-cedar.mjs';
import {alderGround,stampAlder} from '../../../assets/terrain/alder-ground.mjs';
import {createFoliage} from '../../../src/world/foliage.mjs';
import {lightFoliage} from '../../../src/render/foliage-light.mjs';
import {installPracticals} from '../../../src/render/practical-light.mjs';
import {featherBankToe} from '../../../assets/terrain/natural-cuts.mjs';
import {growWoodlandPatches} from '../../../assets/terrain/forest-habitat.mjs';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {harunaFootRows} from '../../../assets/terrain/haruna-cut.mjs';

function shape({coastal = false, sugi = false}) {
  const group = new T.Group();
  const grove = createFoliage(T, group, {quickArt:true, coastal, sugi});
  grove.plant(0, 0, -20, 'pine', 16, 16, 16, 0, new T.Color(), 0);
  grove.seal();
  return group;
}

// This compares the actual canopy geometry registered through the public
// plant path, with no dependence on choice of model filenames.
const coast = shape({coastal:true});
const umbrella = coast.children.find(m => m.name.includes('canopy sprays'));
assert(umbrella, 'coastal pine draws its canopy');
umbrella.geometry.computeBoundingBox();
const b = umbrella.geometry.boundingBox;
const span = b.getSize(new T.Vector3());
assert(b.min.y>.48 && span.x/span.y>1.50 && span.z/span.y>1.50, 'mature stone pine has a high, spreading crown');

const akina = shape({sugi:true});
const sugiMeshes = akina.children.filter(m => m.name.includes('canopy sprays'));
assert.equal(sugiMeshes.length, 2);
for (const far of [false, true]) {
  assert(sugiMeshes.some(m => m.geometry === sugiConifer(T, 0, far)[1]), 'conifers stay sugi through the LOD transition');
}
for(let variant=0;variant<2;variant++){
  const close=sugiConifer(T,variant)[1],far=sugiConifer(T,variant,true)[1];
  const extent=close.boundingBox.getSize(new T.Vector3()), distant=far.boundingBox.getSize(new T.Vector3());
  assert(extent.y>.80 && extent.x/extent.y<.66 && extent.z/extent.y<.66, 'sugi has a distinct high, tapering silhouette');
  assert(extent.distanceTo(distant)<.08 && far.index.count<close.index.count*.35, 'far sugi retains silhouette');
}

function verifyLight(mat, chunk) {
  assert.equal(mat.emissiveMap,null);
  assert.equal(mat.emissiveIntensity,0);
  const shader = {...T.ShaderLib[chunk], uniforms:{}};
  mat.onBeforeCompile(shader, null);
  assert.match(shader.vertexShader,/foliageVolume = vec4\(normalize\(normalMatrix/);
  assert.match(shader.vertexShader,/mat3 crownTransform = mat3\(instanceMatrix\)/);
  // Direct light cookie/shadow attenuation remains active when adding transmission.
  const frag = shader.fragmentShader;
  assert.match(frag,/directLight.color \*= \( directLight.visible && receiveShadow \) \? getShadow/);
  assert.match(frag,/reflectedLight.directDiffuse \+= directLight.color \* material.diffuseColor/);
  assert.match(frag,/reflectedLight\.indirectDiffuse \*= mix\(\.24,1\.,foliageVolume\.w\)/);
  assert(!frag.includes('#include <lights_fragment_begin>'));
  return frag;
}
const sugiLight=verifyLight(sugiMeshes[0].material,'standard');
assert.match(sugiLight,/harunaSky\+=hemisphereLights\[ i \]\.skyColor/,'wet twig transmission follows the actual sky');
assert.match(sugiLight,/harunaPerimeter=smoothstep\(\.71,\.995,foliageVolume\.w\)/,'transmission leaves the inner crown dark');
const broad = new T.MeshLambertMaterial({map:new T.Texture()});
lightFoliage(T,broad,{center:.58,spread:2.5,transmission:.42});
assert(!verifyLight(broad,'lambert').includes('harunaSky'),'other regions retain their canopy response');
shadeHarunaCanopy(T,broad);
assert.match(verifyLight(broad,'lambert'),/harunaSky\+=hemisphereLights\[ i \]\.skyColor/,'the Haruna Lambert detail shares the translucent sky response');
assert.notEqual(broad.customProgramCacheKey(),sugiMeshes[0].material.customProgramCacheKey(),'different crown preferences compile distinct programs');

const floor = new T.MeshStandardMaterial();
alderGround(T,floor);
stampAlder(T,floor,[[0,0,8]],'background');
stampAlder(T,floor,[[25,0,3],[4,0,2.5]],'verge');
assert.equal(floor.userData.alderContactCount,3,'independently loaded groves coexist');
const floorShader={...T.ShaderLib.standard,uniforms:{}};
floor.onBeforeCompile(floorShader,null);
const { width, height, data }=floorShader.uniforms.alderAO.value.image;
const stride=data.length/(width*height);
const [x,z,scaleX,scaleZ]=floorShader.uniforms.alderRect.value.toArray();
const sample=(u,v,channel=0)=>data[stride*(Math.floor((u-x)*scaleX*width)+width*Math.floor((v-z)*scaleZ*height))+channel];
assert(sample(0,0)>185&&sample(25,0)>185,'strong support occlusion at both stems');
assert(sample(-3,0)>65&&sample(-3,0)<sample(0,0)-20,'canopy shadow is softer toward its edge');
assert.equal(sample(16,0),0,'adjacent clearing remains bright');
const alternate = new T.MeshStandardMaterial();
alderGround(T,alternate);
stampAlder(T,alternate,[[25,0,3],[4,0,2.5]],'verge');
stampAlder(T,alternate,[[0,0,8]],'background');
const alternateShader={...T.ShaderLib.standard,uniforms:{}};
alternate.onBeforeCompile(alternateShader,null);
assert.deepEqual(alternateShader.uniforms.alderAO.value.image.data,data,'load timing cannot change the finished ground');
console.log('Coastal and sugi canopy geometry, LOD bounds, lighting and separate grove occlusion PASS.');

const {woodlandVergeRows,woodlandFloorRows}=await import('../../../assets/terrain/woodland-verge.mjs');
const fixture={
  id:'akina',
  track:{length:72,width:8,sample:s=>({x:0,z:s,yaw:0})},
  datum:{near:x=>({d:Math.abs(x)})},
  surface:(x,z)=>.29*x+.08*z,
};
const planting=[0,1,2].map(i=>woodlandVergeRows(fixture,i));
for(const [sector,rows] of planting.entries()){
  assert(rows.length>=18,'scan clumps cover both bands of the section');
  assert.deepEqual(rows,woodlandVergeRows(fixture,sector),'placement is deterministic');
  assert(rows.every(({x,y,z,h})=>Math.abs(x)>=9.58&&Math.abs(y-fixture.surface(x,z)+.025)<1e-12&&h<.88));
  assert(rows.some(r=>r.x>0)&&rows.some(r=>r.x<0),'plants cover both shoulders');
}
const cliff={...fixture,surface:x=>1.75*x};
assert.equal(woodlandVergeRows(cliff,0).length,0,'no floating grass on a cliff face');
console.log('Woodland grass scan placement respects both shoulders and contact support.');

const floorRows=[0,1,2].map(sector=>woodlandFloorRows(fixture,sector));
const ferns=floorRows.flatMap(r=>r.ferns),stones=floorRows.flatMap(r=>r.stones);
assert(ferns.length&&stones.length,'understory includes both rooted fern groups and mossy stone');
for(const [kind,rows,depth] of [['ferns',ferns,.018],['stones',stones,.13]])for(const {x,y,z} of rows){
  assert(Math.abs(x)>=11.7&&Math.abs(fixture.surface(x,z)-y-depth)<1e-12,kind+' retain their own footing');
}

const landScene=new T.Scene(),route=createTrack(T,landScene,{circuitId:'akina',quickArt:true});
const land=createTerrain(T,landScene,route,{quickArt:true});
await land.scansReady;
const hairpinLeaf=landScene.getObjectByName('sugiGrove1 / sprig3');
assert(hairpinLeaf?.material.isMeshLambertMaterial);
installPracticals(T,landScene,land,route,{stats:()=>({fixtures:[]})},'rain');
const hairpinShader={...T.ShaderLib.lambert,uniforms:{}};
hairpinLeaf.material.onBeforeCompile(hairpinShader,null);
assert.match(hairpinShader.fragmentShader,/#define HARUNA_LAMBERT_CANOPY/);
assert.match(hairpinShader.fragmentShader,/fixtureDiffuse\+=incident\*vec3\(\.84,1\.,\.63\)/);
assert.equal(hairpinShader.uniforms.fixturePosition.value.length,9,'the leaves share the existing fixture slots');
const seamTree=landScene.getObjectByName('sugiGrove1 / fork1');
assert(seamTree&&seamTree.geometry===sugiConifer(T,1)[0],'the first hairpin uses the continuous near trunk');
assert(sugiConifer(T,1)[0].boundingBox.min.y<-.05,'lower stem closes the slope beneath the joint');
const closedSide=landScene.getObjectByName('akina terrain-embedded andesite spine 0');
assert(closedSide&&closedSide.geometry.attributes.bankOverlap.count===closedSide.geometry.attributes.position.count);
assert(closedSide.material.alphaToCoverage,'first shale seam feathers via geometry coverage');
const seamShader={...T.ShaderLib.standard,uniforms:{}};
featherBankToe(closedSide.material);
closedSide.material.onBeforeCompile(seamShader);
assert.match(seamShader.fragmentShader,/diffuseColor\.a\*=toeCoverage/);
assert.match(seamShader.fragmentShader,/smoothstep\(\.20,1\.48,stoneOverlap\)/,'coverage follows the rock-to-ground distance without ripples');
const east=route.sample(3210),terrainAt=d=>land.renderedGroundY(east.x+Math.cos(east.yaw)*d,east.z-Math.sin(east.yaw)*d)-east.y;
assert(terrainAt(-8.4)<-.8,'inner bank preserves the road contact envelope');
assert(terrainAt(-16)<1&&terrainAt(-23)<13,'the first right-bank wedge gives way to a lower toe above the rail');
assert(terrainAt(-45)>32,'the higher surveyed ridge remains visually distinct from the toe');
const measurements={near:(x,z)=>({d:Math.abs(route.project(x,z).lateral)})};
const harunaRows=harunaFootRows(route,land.renderedGroundY,measurements);
const inShot=harunaRows.filter(r=>r.station>=3190&&r.station<3260);
assert(inShot.some(r=>r.form===2)&&inShot.some(r=>r.form<2),'the visible low gully holds both bracken and scree');
for(const r of inShot){
  assert(measurements.near(r.x,r.z).d>=route.width+4.1+.61*r.size);
  assert(land.renderedGroundY(r.x,r.z)>r.y,'smallest scan roots below the rendered surface');
}
const reinforced=landScene.getObjectByName('Haruna east descent / terrain-seated concrete slope frames');
const anchors=landScene.getObjectByName('Haruna east descent / galvanized anchor plates');
assert(reinforced?.geometry.index.count>100&&anchors?.count>8,'reinforcement and anchor heads exist on the filmed stretch');
const beams=reinforced.geometry.attributes.position;
let switchback=0,eastClimb=0,upperCut=0;
for(let i=0;i<beams.count;i+=8){
 const profile=[];
 let patch;
 for(let j=0;j<8;j++){
  const x=beams.getX(i+j),z=beams.getZ(i+j);
  patch=route.project(x,z);
  profile.push(beams.getY(i+j)-land.renderedGroundY(x,z));
  assert(Math.abs(patch.lateral)>route.width+6.20,'frame stays behind the protected verge');
 }
 assert(profile[0]<-.12&&profile[7]<-.12,'both rib shoulders are embedded');
 assert(profile[3]>.21&&profile[4]>.20&&Math.max(...profile)<.26,'the rounded crown has a visible and consistent reveal');
 if(patch.s>1149&&patch.s<1166&&patch.lateral<0) switchback++;
 if(patch.s>3207&&patch.s<3299&&patch.lateral<0) eastClimb++;
 if(patch.s>3368&&patch.s<3408&&patch.lateral>0) upperCut++;
 assert(!(patch.s>3378&&patch.s<3392&&patch.lateral>0),'upper rock tongue has no concrete frame');
}
assert(switchback>50&&eastClimb>100&&upperCut>50,'reinforcement is seated at three individual road cuts');
const channels=landScene.getObjectByName('Haruna / ground-seated concrete toe drains');
assert(channels?.geometry.index.count>300,'the lattice has modeled toe drainage');
const aperture=landScene.getObjectByName('Haruna / weathered soil and moss in frame openings');
const infill=aperture.geometry.attributes.position;
let embedded=0,visible=0;
for(let i=0;i<infill.count;i++){
 const x=infill.getX(i),z=infill.getZ(i),h=infill.getY(i)-land.renderedGroundY(x,z);
 if(h<-.025) embedded++;
 if(h>.03) visible++;
}
assert(embedded>infill.count*.25&&visible>infill.count*.05,'individual deposits blend with exposed original terrain');
const flatRoute={...fixture.track,length:3900};
const late=growWoodlandPatches('akina',flatRoute,fixture.surface,fixture.datum,{},[]);
assert(late.some(([x,,z])=>x<0&&z>3330)&&late.some(([x,,z])=>x>0&&z>3330),'both hills on the late Akina sector get rooted patches');
console.log('First hairpin trunk, cut-bank coverage and later slope habitat PASS.');

assert.equal(reinforced.geometry.attributes.uv.count,beams.count,'stained concrete has surface coordinates');
assert(reinforced.material.envMapIntensity<=.10,'weathered slope ribs should not shine in the unlit valley');
assert(anchors.count>50,'reinforced slope cuts have visible, separately modeled anchor heads');
const widths=[];
for(let i=0;i<beams.count;i+=8){
 const across=Math.hypot(beams.getX(i+7)-beams.getX(i),beams.getY(i+7)-beams.getY(i),beams.getZ(i+7)-beams.getZ(i));
 widths.push(across);
}
widths.sort((a,b)=>a-b);
const medianWidth=widths[Math.floor(widths.length/2)];
assert(medianWidth>.285&&medianWidth<.33&&widths[0]>.23&&widths.at(-1)<.435,
 'shotcrete ribs follow the 300 mm design section with wider toes where the cut turns');
for(let i=0;i<infill.count;i++){
 const x=infill.getX(i),z=infill.getZ(i);
 const rise=infill.getY(i)-land.renderedGroundY(x,z);
 assert(rise<=.155&&rise>=-.080&&Math.abs(route.project(x,z).lateral)>route.width+6.2);
}
assert.notEqual(aperture.material,reinforced.material,'soil between the ribs keeps its own diffuse response');
assert(reinforced.material.bumpMap?.generateMipmaps,'shotcrete grain stays filtered beyond close range');
