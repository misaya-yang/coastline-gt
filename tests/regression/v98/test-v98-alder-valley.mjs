import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeDivide} from '../../../assets/terrain/grand/divide.mjs';
import {alderDivideShoulders} from '../../../assets/terrain/alder-overlook.mjs';
import {alderSuccession,alderSkirtSites} from '../../../assets/terrain/woodland-v98/forest-skirts.mjs';
import {decodeAlderHemlocks} from '../../../assets/terrain/woodland-v98/alder-hemlocks.mjs';

const files=new URL('../../../assets/terrain/',import.meta.url);
const bytes=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
const divide=decodeDivide(bytes(gunzipSync(await readFile(new URL('grand/alder-divide.bin.gz',files)))));
for(const layout of ['classic','grand']){
 const track=createTrack(T,null,{circuitId:'forest',layout,quickArt:true});
 if(layout==='grand')track.divideElevation=divide;
 const terrain=createTerrain(T,new T.Scene(),track,{quickArt:true});
 await terrain.scansReady;
 const ground=terrain.renderedGroundY;
 const datum={near(x,z){const p=track.project(x,z);return {d:Math.abs(p.lateral),s:p.s};}};
 for(const low of [false,true]){
  const plants=alderSuccession(track,ground,datum,terrain.landmarks,[],low);
  const trees=Object.values(plants).flat();
  const start=trees.filter(p=>p.s<150&&p.distance<75);
  assert(start.some(p=>p.height<8)&&start.some(p=>p.height>13),'mill approach needs both age classes');
  assert(start.every(p=>p.y<ground(p.x,p.z)&&p.distance>track.width+5.9),'respect the start and shoulder');
  const mill=terrain.landmarks.sawmill;
  assert(start.every(p=>Math.hypot(p.x-mill.x,p.z-mill.z)>=31),'keep the mill and its service apron clear');
  const beds=Object.values(alderSkirtSites(track,ground,datum,terrain.landmarks,start,low)).flat();
  const entrance=beds.filter(p=>track.project(p.x,p.z).s<143);
  assert(entrance.length>145,'the first stretch no longer skips all fern colonies');
  assert(entrance.every(p=>p.y<ground(p.x,p.z)&&p.d>track.width+3.5+p.scale));
  const margin=plants.riparian.filter(p=>p.edge);
  for(let quarter=0;quarter<4;quarter++)
   assert(margin.some(p=>Math.floor(4*p.s/track.length)===quarter),'moist coppice reaches across the loop');
 }
}
for(const [x,z] of [[-352,-1651],[347,-1586],[953,-1436],[1530,-310]]){
 assert.equal(alderDivideShoulders(x,z,112),0,'all deformation stays outside the road formation');
 assert(alderDivideShoulders(x,z,149)>46,'the divide rises behind the closer hanging valleys');
}

// Recover the centre of every wood ring from its UV seam. Each leaf
// rachis must originate on an actual woody segment, even at the low tier.
function scaffold(wood){
 const p=wood.attributes.position,uv=wood.attributes.uv,segments=[];
 let previous;
 for(let i=0;i<p.count;){
  const center=new T.Vector3(),start=i;
  assert.equal(uv.getX(start),0);
  while(i<p.count&&uv.getX(i)<1)center.add(new T.Vector3().fromBufferAttribute(p,i++));
  assert(i<p.count&&i-start>=3);
  center.multiplyScalar(1/(i-start));
  if(uv.getY(start)>0)segments.push(new T.Line3(previous,center));
  previous=center;
  i++;
 }
 return segments;
}

let size=0;
const counts=[[],[]];
for(const [tier,cols,limit] of [['near',9,9000],['mid',6,2250],['far',6,1200]]){
 const data=await readFile(new URL('woodland-v98/red-alder-'+tier+'.bin.gz',files));
 size+=data.length;
 const forms=decodeAlderHemlocks(T,bytes(gunzipSync(data)));
 for(const [age,[wood,leaf]] of forms.entries()){
  const cost=(wood.index.count+leaf.index.count)/3;
  assert(cost<limit&&cost<(counts[age].at(-1)??Infinity));
  counts[age].push(cost);
  const stems=scaffold(wood);
  assert(wood.boundingBox.min.y<-.06&&leaf.boundingBox.min.y>.035);
  const p=leaf.attributes.position,uv=leaf.attributes.uv;
  assert.equal(p.count%cols,0);
  const point=new T.Vector3(),target=new T.Vector3(),tiles=new Set();
  for(let i=0;i<p.count;i+=cols){
   point.fromBufferAttribute(p,i+1);
   assert(stems.some(l=>l.closestPointToPoint(point,true,target).distanceTo(point)<.0008),
    'folded leaf cluster must stay rooted on a real limb');
   tiles.add(Math.floor(4*uv.getX(i+1)));
  }
  assert.equal(tiles.size,4);
 }
}
assert(size<330000,'no duplicate full-size tree textures');
console.log('Alder Mill entrance, cross-route coppice, divide and attached red alder shoots at three LODs PASS.');

// Trace the opaque juvenile crown as a connected surface. Six detached
// cone-shaped bands used to show up as dark rings from the driver's view.
const {saplingGeometry,saplingMaterial}=await import('../../../assets/terrain/woodland-verge.mjs');
const sapling=saplingGeometry(T),parts=sapling.attributes.saplingPart,indices=sapling.index.array;
const connections=new Map();
for(let n=0;n<indices.length;n+=3){
 if(parts.getX(indices[n])!==1)continue;
 for(let j=0;j<3;j++){
  const i=indices[n+j],k=indices[n+(j+1)%3];
  if(!connections.has(i))connections.set(i,[]);
  connections.get(i).push(k);
 }
}
const stack=[connections.keys().next().value],seen=new Set(stack);
while(stack.length)for(const v of connections.get(stack.pop())){
 if(!seen.has(v)){seen.add(v);stack.push(v);}
}
assert.equal(seen.size,connections.size,'one continuous juvenile inner crown');
const junior=saplingMaterial(T,new T.Texture()),program={...T.ShaderLib.lambert};
junior.onBeforeCompile(program);
assert.equal(junior.emissiveIntensity,0);
assert.match(program.fragmentShader,/vec3 canopyNormal/,'juvenile tips retain the canopy lighting model');

const {lightAlderNeedles}=await import('../../../assets/terrain/woodland-v98/alder-needle-light.mjs');
const {lightFoliage}=await import('../../../src/render/foliage-light.mjs');
for(const near of [false,true]){
 const canopy=new T.MeshStandardMaterial(),shader={...T.ShaderLib.standard};
 lightFoliage(T,canopy);
 lightAlderNeedles(canopy,near);
 canopy.onBeforeCompile(shader);
 assert.match(shader.fragmentShader,/visibleFacet=.*dot\(normal,geometryViewDir\)/);
 assert.match(shader.fragmentShader,/reflectedLight\.directSpecular\*=mix\(.+visibleFacet\)/);
}
console.log('Connected cedar crown and backlit leaf response PASS.');
