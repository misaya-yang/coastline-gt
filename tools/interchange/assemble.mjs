// Offline asset exchange. This module is never imported by either game entry.
import * as T from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {GAME_CATALOG as catalog,GAME_PROVIDERS as providers} from '../../src/catalog/game-catalog.mjs';
import {VEHICLE_DYNAMICS,AXLES} from '../../src/driving/vehicle-specs.mjs';
import {ENGINES,DONORS} from '../../src/workshop/performance-data.mjs';
import {BANKS} from '../../assets/audio/sound/banks.mjs';
import {loadCabin,registerDriver} from '../../src/vehicles/cabin-fit.mjs';
import {createRig} from '../../src/workshop/rig.mjs';
import {preset} from '../../src/workshop/build.mjs';

export const catalogue=()=>({cars:catalog.cars.map(c=>c.id),circuits:catalog.circuits.map(c=>c.id)});
const space={units:'metres',handedness:'right',up:'+Y',carForward:'+Z',driverLeft:'+X'};
function locator(name,pos,metadata){
 const obj=new T.Group();obj.name=name;obj.position.fromArray(pos);obj.userData=metadata;return obj;
}
async function vehicle(id,kit,low){
 const scene=new T.Scene(),car=await providers.createCar(T,scene,{carId:id});
 if(car.model!==id||car.fallback)throw Error('Missing '+id);
 await car.visualsReady;
 if(id==='f40'&&!low){
  const {loadPanels}=await import('../../assets/cars/f40/coachwork.mjs');
  (await loadPanels(T))(car);
 }
 car.update({x:0,y:0,z:0,yaw:0,gear:1,speed:0,surface:'asphalt'},0);
 if(kit!=='stock')await createRig(T,car,{low}).update(preset(kit));
 const {config,kit:interior}=registerDriver(T,car,await loadCabin(id));
 interior?.show();interior?.update?.({speed:0,rpm:0,gear:0,steer:0},0);
 const dyn=VEHICLE_DYNAMICS[id],root=car.root;
 const mounts=[],ports=[],driverRig=[];
 root.updateMatrixWorld(true);
 root.traverse(o=>{
  if(o.name==='driver-steering-wheel'||o.name.startsWith('steering-grip-')||
    (o.name.startsWith('driver-')&&o.name.endsWith('-needle'))){
   const k=o.name.startsWith('steering-grip-')?'mount':'pivot';
   const extras={role:k};
   for(const key of ['gripRadius','sweep','range'])if(Number.isFinite(o.userData[key]))extras[key]=o.userData[key];
   o.userData=extras;
   driverRig.push({name:o.name,xyz:o.getWorldPosition(new T.Vector3()).toArray(),...extras});
  }
  if(o.name.endsWith(' steering pivot')){
   const p=o.getWorldPosition(new T.Vector3());
   const k=(p.z>0?'F':'R')+(p.x>0?'L':'R');
   o.name='pivot_'+k+'_steer';
   o.traverse(c=>{
    if(c.name.endsWith(' | spin'))c.name='pivot_'+k+'_spin';
    if(c.name.endsWith(' | stationary caliper'))c.name='mount_'+k+'_brake';
   });
   mounts.push({id:k,xyz:p.toArray(),spinAxis:'local X',steeringAxis:'local Y'});
  }
  if(o.userData.exhaustPorts)for(const item of o.userData.exhaustPorts){
   ports.push({xyz:new T.Vector3().fromArray(item).applyMatrix4(o.matrixWorld).toArray(),radii:item.slice(3,5)});
  }
 });
 if(mounts.length!==4)throw Error(id+' lacks all four steering pivots');
 for(const [i,port] of ports.entries())root.add(locator('mount_pipe_'+i,port.xyz,{radii:port.radii}));
 // The simulation uses a horizontal footprint, not a three-dimensional OBB.
 const collision={type:'orientedRectangleXZ',halfWidth:dyn.half,halfLength:dyn.span};
 root.add(locator('collision_road_footprint',[0,0,0],collision));
 const source='assets/cars/'+id+'/CREDITS.md';
 const audio={...BANKS[id],url:'assets/audio/sound/'+id+'.mp3',times:'seconds'};
 return {root,meta:{id,source,kit,space,mounts,ports,driverRig,driverEye:config.eye,windshield:config.pane,collision,footprint:car.footprint,
   stockDynamics:dyn,stockAxles:AXLES[id],stockEngine:ENGINES[id],donors:DONORS[id],audio}};
}

async function place(id,low){
 // A new hillside must not invalidate an otherwise identical car's input manifest.
 const [{createTerrain},{buildGrandPlace}]=await Promise.all([
  import('../../src/world/terrain.mjs'),import('../../assets/terrain/grand/places.mjs')
 ]);
 const scene=new T.Scene(),layout=id==='akina'?undefined:'grand';
 const track=providers.createTrack(T,scene,{quickArt:true,circuitId:id,layout});
 if(id==='forest')track.divideElevation=await (await import('../../assets/terrain/grand/divide.mjs')).loadDivide();
 if(id==='akina')track.day=true;
 const coastArt=id==='ginestre'?await import('../../assets/terrain/ginestre-outcoast.mjs'):null;
 const terrain=createTerrain(T,scene,track,{photographicSky:!!coastArt,quickArt:true,low,weather:'clear',coastArt});
 await terrain.scansReady;
 let root;
 if(id==='city'){
  const quay=scene.getObjectByName('Meridian Freight Belt / eastern reclaimed shore');
  root=quay?.children.filter(o=>o.isLOD&&/refinery|berths|gear|prestressed/.test(o.name)).sort((a,b)=>{
   const triangles=obj=>{let n=0;obj.levels[0].object.traverse(m=>{n+=(m.geometry?.index?.count??m.geometry?.attributes.position.count??0)*(m.count||1);});return n;};
   return triangles(b)-triangles(a);
  })[0];
 }else if(id==='akina')root=scene.getObjectByName('Yaseone / steel water tower and valve room');
 else root=(await buildGrandPlace(T,terrain,track,{low,weather:'clear'}))?.root;
 if(!root)throw Error('Missing landmark '+id);
 scene.updateMatrixWorld(true);
 const world=root.matrixWorld.clone();
 root.removeFromParent();world.decompose(root.position,root.quaternion,root.scale);
 // Rebase for a useful object pivot in DCC applications. Retain the translation
 // needed to restore world placement next to the matching road sidecar.
 const origin=new T.Box3().setFromObject(root).getCenter(new T.Vector3());
 root.position.sub(origin);root.visible=true;
 return {root,meta:{id,space,layout:layout||'classic',landmark:root.name,origin:origin.toArray(),
   source:id==='city'?'assets/terrain/estuary-CREDITS.md':id==='akina'?'assets/terrain/haruna-architecture/CREDITS.md':'assets/terrain/grand/CREDITS.md'}};
}
// Standard normal and clearcoat-normal textures need a tangent frame.
// Use the native UV islands. Degenerate UV triangles still need a finite
// basis at the pole, chosen orthogonal to that vertex's actual normal.
function tangentFrame(g){
 const n=g.attributes.normal;
 if(!g.attributes.uv||!n||g.attributes.tangent)return;
 const auto=!g.index;
 if(auto)g.setIndex(Array.from({length:n.count},(_,i)=>i));
 g.computeTangents();
 if(auto)g.setIndex(null);
 const tangent=g.attributes.tangent,p=new T.Vector3(),v=new T.Vector3();
 for(let i=0;i<n.count;i++){
  p.fromBufferAttribute(n,i).normalize();
  v.fromBufferAttribute(tangent,i);
  v.addScaledVector(p,-p.dot(v));
  if(!(v.lengthSq()>.000001)){
   if(Math.abs(p.y)<.8)v.set(0,1,0);else v.set(1,0,0);
   v.cross(p);
  }
  v.normalize();
  tangent.setXYZW(i,v.x,v.y,v.z,tangent.getW(i)<0?-1:1);
 }
}
// Duplicate or collinear positions occur in the quantized donor streams.
// They have no surface but corrupt adjacent split normals in some importers.
// Keep the source vertex indices and authored normals on every surviving face.
function dropCollapsedFaces(g){
 const p=g.attributes.position,n=g.index?.count??p.count;
 if(g.groups.length)return 0; // procedural Box/Cylinder groups have draw ranges
 const kept=[],a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
 const index=i=>g.index?g.index.getX(i):i;
 for(let i=0;i<n;i+=3){
  const x=index(i),y=index(i+1),z=index(i+2);
  a.fromBufferAttribute(p,x);
  b.fromBufferAttribute(p,y).sub(a);
  c.fromBufferAttribute(p,z).sub(a);
  // Quantization has a sub-micrometre float tail even on perfectly
  // collinear donor edges. Resolve widths below half a micron as zero.
  const span2=Math.max(b.lengthSq(),c.lengthSq(),b.distanceToSquared(c));
  if(b.cross(c).lengthSq()>Math.max(4e-24,span2*2.5e-13))kept.push(x,y,z);
 }
 if(kept.length!==n)g.setIndex(kept);
 return (n-kept.length)/3;
}

// The shared split-normal fans on these folded surfaces are ambiguous on
// import into Blender. Retain every authored normal as a corner attribute.
// This is an exchange-only expansion. The WebGL assets remain indexed.
const cornerNormals=new Set(['r8 / body / black','r8 / rl / alloy','SVJ / triple Y taillight guide']);

function prepare(root,meta){
 const omit=[],mats=new Set(),geo=new Set(),images=new Set(),levels=[];
 let triangles=0,uvTriangles=0,clamped=0,collapsed=0;
 root.traverse(o=>{
  if(o.isLOD){
   levels.push({name:o.name,distances:o.levels.map(l=>l.distance)});
   for(const [i,l] of o.levels.entries())l.object.visible=i===0;
  }
  // Runtime state contains hooks, world pointers and caching data, not authoring metadata.
  if(o.name!=='collision_road_footprint'&&!o.name.startsWith('mount_pipe_')&&!meta.driverRig?.some(p=>p.name===o.name))o.userData={};
  if(!o.isMesh)return;
  const list=Array.isArray(o.material)?o.material:[o.material];
  if(list.some(m=>m.isShaderMaterial)||o.isSprite||o.isPoints){omit.push(o);return;}
  for(const mat of list){
   if(mats.has(mat))continue;
   mats.add(mat);mat.userData={};
   // Black emission is identically zero. Leave the scalar at the glTF
   // default to avoid writing an inapplicable emissive strength extension.
   if(mat.emissive&&mat.emissive.r===0&&mat.emissive.g===0&&mat.emissive.b===0)mat.emissiveIntensity=1;
   if(mat.color)for(const k of ['r','g','b']){
    const c=T.MathUtils.clamp(mat.color[k],0,1);
    if(c!==mat.color[k]){mat.color[k]=c;clamped++;}
   }
   for(const k of ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap','clearcoatNormalMap']){
    const t=mat[k];if(t?.isTexture)images.add(t);
   }
  }
  const g=o.geometry;
  if(!geo.has(g)){
   geo.add(g);
   if(meta.footprint)collapsed+=dropCollapsedFaces(g);
   for(const k of Object.keys(g.attributes))if(!/^(position|normal|tangent|color|uv[0-3]?)$/.test(k))g.deleteAttribute(k);
   if(!g.attributes.normal)g.computeVertexNormals();
   const c=g.attributes.color;
   if(c&&!c.normalized)for(let i=0;i<c.count;i++)for(let k=0;k<c.itemSize;k++){
    const before=c.getComponent(i,k),after=T.MathUtils.clamp(before,0,1);
    if(after!==before){clamped++;c.setComponent(i,k,after);}
   }
  }
  if(g.index?.count===0){omit.push(o);return;}
  if(g.index&&cornerNormals.has(o.name))o.geometry=g.toNonIndexed();
  if(list.some(m=>m.normalMap||m.clearcoatNormalMap))tangentFrame(g);
 });
 for(const o of omit)o.removeFromParent();
 root.traverseVisible(o=>{
  if(!o.isMesh)return;
  const g=o.geometry,n=(g.index?.count??g.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);
  triangles+=n;if(g.attributes.uv)uvTriangles+=n;
 });
 if(triangles<50)throw Error('Empty exchange mesh '+meta.id);
 root.userData={asset:meta.id,space,source:meta.source,variant:meta.kit||meta.landmark,lod:meta.lod};
 return {triangles,uvTriangles,clamped,collapsed,levels,materials:mats.size,images:images.size,omittedRuntimeEffects:omit.length};
}
export async function assemble({type,id,kit='stock',low=false}){
 const {root,meta}=type==='car'?await vehicle(id,kit,low):await place(id,low);
 meta.lod=low?'compact':'full';
 meta.mesh=prepare(root,meta);
 root.updateMatrixWorld(true);
 const box=new T.Box3().setFromObject(root,true);
 meta.displayBounds=[box.min.toArray(),box.max.toArray()];
 const data=await new GLTFExporter().parseAsync(root,{binary:true,trs:true,onlyVisible:true});
 const bytes=new Uint8Array(data);
 for(let p=0;p<bytes.length;p+=262144){
  const part=bytes.subarray(p,p+262144);let s='';
  for(let i=0;i<part.length;i+=8192)s+=String.fromCharCode(...part.subarray(i,i+8192));
  await window.writeChunk(btoa(s));
 }
 return meta;
}
