import {registerTrunks} from '../../src/world/solid-trunks.mjs';
import {noteCanopy} from '../../src/render/ground-cover.mjs';
import {replacedRidgeHomes} from './ginestre-fonti-plan.mjs';
import {ginestreTour} from './ginestre-tour-plan.mjs';
import {canLoadCoastal,coastalTexture,terrainTile} from './coastal-scans.mjs';
import {ginestreTreeSet} from './ginestre-crowns.mjs';
import {appendGinestreWoodland,ginestreWoodlandMaterial} from './ginestre-uplands.mjs';
import {ginestreVines} from './ginestre-vines.mjs';

const assetNames={shared:['ginestre-tour-shore.bin.gz','ginestre-tour-shore-low.bin.gz'],
 foceGrand:['ginestre-tour-foce-grand.bin.gz','ginestre-tour-foce-grand-low.bin.gz'],
 foceClassic:['ginestre-tour-foce-classic.bin.gz','ginestre-tour-foce-classic-low.bin.gz'],
 inland:['ginestre-tour-inland.bin.gz','ginestre-tour-inland-low.bin.gz'],
 cala:['ginestre-tour-cala.bin.gz','ginestre-tour-cala-low.bin.gz']};
const styles=['bedrock','mortar and slate','plaster','clay pan tiles','iron and timber','path and soil','canopy','water',
 'limewash PBR','scanned roof pans'];
const roughness=[.94,.91,.94,.88,.79,.99,.96,.37,.94,.88];
const MAGIC=0x47544d32;
const padding=n=>(n+3)&~3;
function finishMaterial(T,i){
 const material=new T.MeshStandardMaterial({name:'Ligurian '+styles[i],vertexColors:true,
  roughness:roughness[i],envMapIntensity:i===4?.88:i===7?.56:.36,side:i===7?T.DoubleSide:T.FrontSide});
 if(i===4){
  // The opaque fittings share a draw. A corner channel from Blender
  // distinguishes panes, ironwork and painted timber without blending.
  material.customProgramCacheKey=()=> 'ginestre-window-roughness';
  material.onBeforeCompile=s=>{
   s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    #ifdef USE_COLOR_ALPHA
     roughnessFactor*=vColor.a;
     diffuseColor.a=1.;
    #endif`);
  };
 }
 return material;
}

// Blender loop normals and UVs are retained. The stream is batched by district
// and physical surface; each mesh can be culled independently of the coastline.
export function decodeGinestreTour(T,buffer,materials=styles.map((_,i)=>finishMaterial(T,i)),detail=null,{root,low=false,ground}={}){
 const data=new DataView(buffer);
 if(data.byteLength<8||data.getUint32(0)!==MAGIC)throw Error('Invalid Ligurian district geometry');
 const count=data.getUint32(4,true);
 if(count>128)throw Error('Invalid Ligurian district batches');
 let cursor=8;
 const group=new T.Group();group.name='Ginestre / settlements, shore and worked valleys';
 const prototypes=[];
 for(let i=0;i<count;i++){
  if(cursor+12>data.byteLength)throw Error('Incomplete Ligurian district batch');
  const site=data.getUint16(cursor,true),style=data.getUint8(cursor+2),flags=data.getUint8(cursor+3);
  const n=data.getUint32(cursor+4,true),ni=data.getUint32(cursor+8,true);
  cursor+=12;
  const bytes=n*24+padding(n*3)+ni*4;
  if((site!==65535&&!ginestreTour[site])||!materials[style]||!n||ni%3||cursor+bytes>data.byteLength)throw Error('Invalid Ligurian district batch');
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(buffer,cursor,n*3),3));cursor+=n*12;
  g.setAttribute('uv',new T.BufferAttribute(new Float32Array(buffer,cursor,n*2),2));cursor+=n*8;
  g.setAttribute('color',new T.BufferAttribute(new Uint8Array(buffer,cursor,n*4),4,true));cursor+=n*4;
  g.setAttribute('normal',new T.BufferAttribute(new Int8Array(buffer,cursor,n*3),3,true));cursor+=padding(n*3);
  g.setIndex(new T.BufferAttribute(new Uint32Array(buffer,cursor,ni),1));cursor+=ni*4;
  g.computeBoundingBox();g.computeBoundingSphere();
  if(site===65535){prototypes.push({geometry:g,flags});continue;}
  const mesh=new T.Mesh(g,materials[style]);mesh.name=`${ginestreTour[site].name} / ${styles[style]}`;
  mesh.castShadow=Boolean(flags&1);mesh.receiveShadow=Boolean(flags&2);
  mesh.userData.ginestreTourSite=ginestreTour[site].id;
  group.add(mesh);
 }
 if(cursor+4>data.byteLength)throw Error('Missing Ligurian grove instances');
 const batches=data.getUint32(cursor,true);cursor+=4;
 if(batches>192)throw Error('Invalid Ligurian grove count');
 const transform=new T.Object3D(),shade=new T.Color();
 const crowns=new Map();
 for(let i=0;i<batches;i++){
  if(cursor+8>data.byteLength)throw Error('Incomplete Ligurian grove');
  const site=data.getUint16(cursor,true),source=data.getUint16(cursor+2,true),n=data.getUint32(cursor+4,true);cursor+=8;
  const bytes=n*32;
  if(!ginestreTour[site]||!prototypes[source]||!n||cursor+bytes>data.byteLength)throw Error('Invalid Ligurian grove');
  const matrix=new Float32Array(buffer,cursor,n*8);
  cursor+=bytes;
  const prototype=prototypes[source];
  const kind=prototype.flags&7;
  if(root&&detail&&kind&&kind!==6){
   // Map distance from the road is not distance from a moving eye. Separate
   // long, winding belts into spatial cells before selecting their live LOD.
   for(let j=0;j<matrix.length;j+=8){
    const x=matrix[j],z=matrix[j+2];
    const key=site*65536+Math.floor(x/108)*256+Math.floor(z/108);
    if(!crowns.has(key))crowns.set(key,{pos:new T.Vector3(),trees:[],site});
    const cell=crowns.get(key);
    // Blender samples a 3 m planning grid. Restore the exact triangle
    // contact at runtime, especially on the two steep banks.
    const tree=matrix.slice(j,j+8);
    if(ground)tree[1]=ground(x,z)-.13;
    cell.trees.push({flags:prototype.flags,tree});
    cell.pos.x+=x;cell.pos.y+=tree[1];cell.pos.z+=z;
    noteCanopy(root,x,z,kind===5?'cypress':'broadleaf',Math.max(tree[4],tree[6]),tree[5]);
   }
   continue;
  }
  const parts=detail?.(prototype.flags)??[{geometry:prototype.geometry,material:materials[6]}];
  const rows=Array.from({length:n},(_,j)=>matrix.subarray(j*8,j*8+8));
  plant(group,site,parts,rows);
 }
 function plant(parent,site,parts,rows,origin,shadow=false){
  const groves=parts.map(part=>new T.InstancedMesh(part.geometry,part.material,rows.length));
  for(const [k,row] of rows.entries()){
   transform.position.fromArray(row);
   if(origin)transform.position.sub(origin);
   else if(ground)transform.position.y=ground(row[0],row[2])-.055;
   transform.rotation.y=row[3];
   transform.scale.fromArray(row,4);
   transform.updateMatrix();
   const tint=row[7];shade.setRGB(tint,tint,Math.min(1,tint*1.02));
   for(const grove of groves){grove.setMatrixAt(k,transform.matrix);grove.setColorAt(k,shade);}
  }
  for(const [index,grove] of groves.entries()){
   const part=parts[index];
   if(part.depth)grove.customDepthMaterial=part.depth;
   grove.castShadow=shadow;
   if(origin){
    // Stamp each root once. Only the lower-cost distant model participates
    // in the full-course sky capture, as with the northern orchards.
    grove.userData.groundOccluder=false;
    if(parts.length>1)grove.instanceMatrix.setUsage(T.DynamicDrawUsage);
   }
   grove.name=ginestreTour[site].name+' / '+(parts.length>1?'photographic canopy with forked branches':'instanced canopy');
   grove.userData.ginestreTourSite=ginestreTour[site].id;
   if(origin&&!index&&parts.length>1)registerTrunks(grove);
   grove.receiveShadow=true;
   grove.computeBoundingSphere();parent.add(grove);
  }
 }
 for(const {pos,trees,site} of crowns.values()){
  pos.multiplyScalar(1/trees.length);
  const lod=new T.LOD();
  lod.name=ginestreTour[site].name+' / grove';
  lod.position.copy(pos);
  let radius=0;
  for(const {tree} of trees)radius=Math.max(radius,Math.hypot(pos.x-tree[0],pos.y-tree[1],pos.z-tree[2]));
  for(const far of [false,true]){
   const kinds=new Map(),level=new T.Group();
   for(const {tree,flags} of trees){
    const kind=flags&7;
    if(far&&kind===7)continue;
    // A back row still uses a branched 3D crown. Reserve the high-detail
    // twigs for stems within reach of a roadside camera. Ship two
    // broadleaf profiles per age group so a cell stays inexpensive.
    const rear=!low&&(flags&32)&&kind<=4;
    const nearFlags=kind===3||kind===4?flags&~16:flags;
    const key=far?(kind|32):rear?(kind|(nearFlags&8)|128):(nearFlags&~32);
    if(!kinds.has(key))kinds.set(key,[]);
    kinds.get(key).push(tree);
   }
   for(const [flags,rows] of kinds)plant(level,site,detail(flags),rows,pos,!low&&!far);
   lod.addLevel(level,far?radius+(low?99:158):0,.1);
  }
  group.add(lod);
 }
 if(cursor!==data.byteLength)throw Error('Unexpected Ligurian district data');
 return group;
}

function distantCrown(T,material,low,kind,variant){
 const buffers={points:[],colors:[],uv:[],indices:[]};
 const width=kind===5?.55:kind===2?1.31:1.21;
 const tone=new T.Color(kind===1?0xcedeaf:kind===3?0xd8dbbe:0xe4e4b6);
 appendGinestreWoodland(buffers,{x:0,base:-.10,z:0,h:.99,width,az:1.52*variant,kind:kind===5?0:1,leaf:tone,low});
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(buffers.points,3));
 g.setAttribute('color',new T.Float32BufferAttribute(buffers.colors,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(buffers.uv,2));
 g.setIndex(buffers.indices);g.computeVertexNormals();g.computeBoundingSphere();
 return [{geometry:g,material}];
}

function liveCrowns(T,root,low){
 const library=ginestreTreeSet(T,root,low);
 const woodland=ginestreWoodlandMaterial(T,low),forms=new Map();
 let cropParts=null;
 const cropReady=(()=>{
  const vine=ginestreVines(T,{low});
  return vine.ready.then(ready=>{
   if(ready)cropParts=[{geometry:vine.geometry.scale(1.32,1.13,2.03).rotateY(Math.PI/2),material:vine.material}];
  });
 })();
 function detail(flags){
  const kind=flags&7,variant=(flags>>3)&3,distant=Boolean(flags&32),fullCanopy=Boolean(flags&64);
  const reduced=Boolean(flags&128);
  if(!kind)return fullCanopy?cropParts:null;
  if(kind===6)return null;
  if(forms.has(flags))return forms.get(flags);
  let parts;
  if(kind===7){
   parts=library.crown('olive',variant,true,true).map(part=>({...part,
    geometry:part.geometry.clone().scale(1.25,.79,1.04).translate(0,-.06,0)}));
  }else if(distant)parts=distantCrown(T,woodland.material,low,kind,variant);
  else{
   const species=['','pine','olive','oak','chestnut','cypress'][kind];
   parts=library.crown(species,variant,fullCanopy,reduced||kind===5||kind===2&&!fullCanopy);
  }
  forms.set(flags,parts);
  return parts;
 }
 return {detail,partsReady:cropReady,get ready(){return Promise.all([woodland.ready,library.ready]);}};
}

let surfaces,normalMaps,buildingScans,buildingRelief;
function districtMaterials(T,low){
 const materials=styles.map((_,i)=>finishMaterial(T,i));
 surfaces??=Promise.all(['grand/liguria-diff.webp','regions/bedrock-albedo.webp','path-color.webp']
  .map(path=>terrainTile(T,path,true).catch(()=>null)));
 if(!low)normalMaps??=Promise.all(['grand/liguria-nor_gl.webp','regions/bedrock-normal.webp']
  .map(path=>terrainTile(T,path,false).catch(()=>null)));
 buildingScans??=Promise.all(['regions/coast2-albedo.webp','ginestre-vallone/roof-albedo.webp']
   .map(path=>terrainTile(T,path,true).catch(()=>null)));
 if(!low)buildingRelief??=Promise.all(['regions/coast2-relief.webp','ginestre-vallone/roof-normal.webp','ginestre-vallone/roof-rough.webp']
   .map(path=>terrainTile(T,path,false).catch(()=>null)));
 const ready=Promise.all([surfaces,low?[null,null]:normalMaps,buildingScans,low?[]:buildingRelief])
  .then(([[wall,rock,path],[wallNormal,rockNormal],[lime,tile],[limeDetail,tileNormal,tileRough]])=>{
  for(const [i,map,norm] of [[0,rock,rockNormal],[1,wall,wallNormal],[5,path,null]]){
   if(!map)continue;
   const m=materials[i];m.map=map;m.normalMap=low?null:norm;m.normalScale.setScalar(i===0?.56:.42);m.needsUpdate=true;
  }
  if(lime){
   const material=materials[8];
   material.map=lime;material.normalMap=limeDetail??null;material.normalScale.setScalar(.46);
   material.color.setRGB(1.88,2.05,2.42);
   // The local Plastered Wall derivative stores XY relief and
   // roughness in RGB. Blue is not a tangent-space normal component.
   if(limeDetail&&path){
    material.customProgramCacheKey=()=> 'ginestre-salt-limewash';
    material.onBeforeCompile=s=>{
     s.uniforms.erosion={value:path};
     s.fragmentShader=s.fragmentShader
      .replace('#include <common>','#include <common>\nuniform sampler2D erosion;')
      .replace('#include <map_fragment>',`#include <map_fragment>
       vec3 wear=texture2D(erosion,vMapUv*vec2(.45,.19)).rgb;
       float patina=smoothstep(.15,.83,dot(wear,vec3(.21,.72,.07)));
       diffuseColor.rgb*=mix(vec3(.78,.74,.71),vec3(1.06,1.05,1.03),patina);`)
      .replace('#include <normal_fragment_maps>',`
       vec3 plaster=texture2D(normalMap,vNormalMapUv).rgb;
       vec2 detail=(plaster.xy*2.-1.)*normalScale;
       normal=normalize(tbn*vec3(detail,sqrt(max(.01,1.-dot(detail,detail)))));
       roughnessFactor=mix(plaster.b,.97,.29*(1.-patina));`);
    };
   }
   material.needsUpdate=true;
  }
  if(tile){
   const material=materials[9];
   material.map=tile;material.normalMap=tileNormal??null;material.roughnessMap=tileRough??null;
   material.normalScale.setScalar(.58);material.color.setScalar(1.46);material.needsUpdate=true;
  }
 });
 return {materials,ready};
}

// A partial download must leave the existing village intact. When both
// replacements are installed, retire every old caster from the sky survey
// as well as from the driver camera. The survey traverses individual meshes.
export function retireReplacedRidgeHomes(root,district,roof){
 if(district.children.some(o=>o.userData.ginestreTourSite==='molo'&&o.material===roof)){
  // The stairway and its garden walls use each layout's exact triangles.
  // Only the old emergency house fronts retire with the district stream.
  const molo=root.getObjectByName('Ginestre / Strette del Molo');
  for(const mesh of molo?.children??[]){
   if(!mesh.name.includes('/ stepped house fronts '))continue;
   mesh.visible=false;
   mesh.traverse(o=>o.layers.disable(0));
  }
 }
 const rebuilt=district.children.filter(o=>o.userData.ginestreTourSite==='fonti'&&o.material===roof);
 if(rebuilt.length!==replacedRidgeHomes.size)return;
 for(const name of replacedRidgeHomes){
  const homes=root.getObjectByName(`Ginestre / ${name}`);
  const lanes=root.getObjectByName(`Ginestre / stone alley network at ${name}`);
  for(const old of [homes,lanes]){
   if(!old)continue;
   old.visible=false;
   old.traverse(o=>o.layers.disable(0));
  }
 }
}

export function buildGinestreTour(T,root,{low=false,grand=false,ground}={}){
 if(!canLoadCoastal()||typeof DecompressionStream!=='function')return Promise.resolve();
 // The cuts through the eastern Foce hillside differ by over 13 metres.
 // Only request the mesh baked for the current road and visible terrain.
 const variants=grand?['shared','foceGrand','inland','cala']:['shared','foceClassic'];
 const {materials,ready}=districtMaterials(T,low);
 const crowns=liveCrowns(T,root,low);
 const load=variants.map(async region=>{
  const url=new URL(assetNames[region][Number(low)],import.meta.url);
  const response=await fetch(url,{signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error(String(response.status));
  let buffer=await response.arrayBuffer();
  const signature=new Uint8Array(buffer,0,2);
  if(signature[0]===31&&signature[1]===139){
   const expanded=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
   buffer=await new Response(expanded).arrayBuffer();
  }
  await crowns.partsReady;
  const district=decodeGinestreTour(T,buffer,materials,crowns.detail,{root,low,ground});
  root.add(district);
  retireReplacedRidgeHomes(root,district,materials[9]);
 });
 return Promise.all([ready,...load]).then(()=>crowns.ready).catch(error=>console.warn('Ligurian district geometry unavailable',error.message));
}
