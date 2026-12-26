import {loadOutcrops} from './mesa-outcrops/loader.mjs';
import {outcropCatalog} from './alpine-outcrops/catalog.mjs';
import {registerEntryTextures} from '../lighting/launch-frame.mjs';
import {rockEnvelope,rockSeater} from '../../src/world/mesa/rock-seating.mjs';

// Surveyed 10-metre weathered rock face. Use small bed windows with
// different proportions and aspects rather than one repeated retaining wall.
const sites=[
 [1489,-1,14.2,8.3,.93,.13],
 [1503,-1,15.8,12.4,1.03,-.24],
 [1516,-1,18.4,15.3,1.08,.13],
 [1528,-1,17.2,11.9,.86,-.12],
 [1542,-1,18.9,8.9,.75,.35],
 [1567,1,19.1,9.8,.79,-.29],
 [1582,1,15.2,13.6,.91,.11],
 [1596,1,18.4,15.1,1.11,-.18],
 [1613,1,21.7,12.8,.94,.26],
 [1623,-1,28.8,9.5,.85,.30],
 [1632,-1,26.7,8.8,.79,-.20],
 [1672,-1,17.5,8.8,.83,.31],
 [1744,1,22.5,12.6,.84,.25],
 [1838,-1,21.8,13.8,.93,-.29],
 [1931,1,23.6,11.9,.77,.19],
];
const rockTints=[0xcfc3ad,0xddd0bc,0xbfbaa9,0xb2a899,0xd4c7b6];
const fanShelves=[
 // Actual X/Z footprints: partially buried fragments on separate scarps.
 [221,288,13.2,.62],[228,268,17.4,.51],[236,246,13.1,.64],
 [237,203,11.9,.57],[256,167,14.2,.56],[275,109,15.8,.63],
 [317,-119,12.8,.52],[164,-625,12.0,.63],[-251,-520,14.1,.65],
];
// Fractured carbonate breaks sit back inside the new bank faces. These are
// isolated windows in the same beds, separated by turf and chute sediment.
const exposedBeds=[
 // X/Z, extent, vertical compression, strike adjustment
 [-398,373,15.2,.48,-.31],[-385,390,12.7,.51,.22],
 [454,418,13.4,.51,-.18],[429,412,17.6,.62,.16],
 [453,282,10.8,.46,-.21],[469,290,9.7,.44,.13],[425,281,13.8,.42,.10],
 [355,257,11.3,.44,-.16],[331,270,7.8,.46,.28],[539,294,13.4,.43,.11],
 [339,-55,19.8,.62,-.32],[366,-94,22.1,.57,.24],[143,-77,15.3,.62,-.23],
 [682,-354,16.8,.57,-.31],[717,-352,14.4,.49,.26],[869,-553,18.6,.62,.27],
 [423,-992,19.7,.53,.23],[376,-1026,13.5,.66,-.22],[166,-830,19.5,.61,.30],
 [-344,-784,14.4,.51,-.14],[-386,-778,19.0,.54,.13],[-415,-765,15.5,.48,-.29],
 [-543,-718,13.9,.52,.13],[-579,-735,18.1,.59,-.29],[-620,-725,15.9,.47,.37],
 // Short exposures flank the upper bay gullies; the rock faces sit
 // above the wash floor and merge into the intervening sod.
 [593,702,11.3,.57,.27],[615,715,13.2,.57,-.31],
 [644,661,12.0,.54,-.31],[651,655,15.3,.60,.14],[658,670,12.7,.61,-.11],
 [682,670,12.4,.51,.26],[728,656,10.8,.59,-.21],[748,665,15.0,.55,.14],
 // Beds separating the upper till from its sheltered grazed rib.
 [243,-848,15.6,.51,-.31],[272,-866,12.9,.55,.24],[241,-953,13.6,.54,-.32],
 [18,-791,13.3,.53,.23],[-199,-847,15.9,.56,-.24],[-218,-847,13.4,.51,.19],
 [-259,-873,19.2,.55,.17],
 // Windward exposures follow the two scarps down to the same talus bench.
 [-210,-855,17.3,.55,.16],[-232,-854,18.4,.57,-.24],[-248,-875,19.3,.61,.12],
 [-270,-862,16.0,.49,.21],[-283,-843,10.8,.55,-.24],[-302,-857,17.8,.51,.24],
 [-325,-867,11.3,.54,-.21],[-345,-856,15.3,.48,.23],
];

export function bayinOutcropPlan(T,track,datum,ground,geometry,{low=false}={}){
 const envelope=rockEnvelope(geometry),fit=rockSeater(T,{ground,near:datum.near});
 const pose=new T.Object3D(),rows=[];
 for(const [i,[s,side,setback,span,up,yaw]] of sites.entries()){
  if(low&&i%3===1)continue;
  const p=track.sample(s);
  const [vx,vz]=[Math.cos(p.yaw)*side,-Math.sin(p.yaw)*side];
  const x=p.x+vx*setback,z=p.z+vz*setback;
  if(datum.near(x,z).d<track.width+7)continue;
  // Tip the layers into the bank and expose only the weathered front.
  // Standing the complete open scan upright reads as an isolated slab.
  pose.rotation.set(-.32-(i%3)*.08,p.yaw-side*Math.PI*.5+yaw,.22*Math.sin(i*2.63),'YXZ');
  pose.scale.set(span*.92,span*up*.69,span*(1.01+.11*Math.sin(i*2.13)));
  for(const move of [1.1,2.7,-.6]){
   const xx=x+vx*move,zz=z+vz*move;
   pose.position.set(xx,ground(xx,zz)-.25*span,zz);
   pose.updateMatrix();
   const supported=fit(pose,envelope,{clearance:track.width+3.5,buried:.75,limitUp:.07,limitDown:.46,
    minVisible:.071,minimumSupport:.48,maxFrontGap:.054});
   if(!supported||supported.highest>span*.61)continue;
   const burial=.055*span;
   pose.position.y-=burial;
   pose.updateMatrix();
   supported.highest-=burial;
   rows.push({matrix:pose.matrix.clone(),s,x:xx,z:zz,tint:rockTints[i%rockTints.length],...supported});
   break;
  }
 }
 const beds=track.layout==='grand'?[...fanShelves,...exposedBeds]:fanShelves;
 for(const [i,[x,z,span,up,strike=0]] of beds.entries()){
  const sculpted=i>=fanShelves.length;
  if(low&&(sculpted?i%3===1:i%2))continue;
  if(datum.near(x,z).d<track.width+20)continue;
  const hx=(ground(x+2,z)-ground(x-2,z))*.25,hz=(ground(x,z+2)-ground(x,z-2))*.25;
  if(Math.hypot(hx,hz)<.085)continue;
  const aspect=Math.atan2(-hx,-hz);
  pose.rotation.set(-.48-.11*Math.sin(i*2.19),aspect+strike+.33*Math.sin(i*3.2),.25*Math.cos(i*2.81),'YXZ');
  pose.scale.set(span*1.05,span*up,span*.89);
  pose.position.set(x,ground(x,z)-span*.17,z);
  pose.updateMatrix();
  const support=fit(pose,envelope,{clearance:track.width+11,buried:.83,limitUp:.02,limitDown:.63,
   minVisible:.095,minimumSupport:.60,maxFrontGap:.053});
  if(!support||support.highest>span*.47)continue;
  if(sculpted){
   const embed=Math.min(.053*span,.31*support.highest);
   pose.position.y-=embed;
   pose.updateMatrix();
   support.highest-=embed;
  }
  const tint=rockTints[(i+2)%rockTints.length];
  rows.push({matrix:pose.matrix.clone(),s:track.project(x,z).s,x,z,tint,fan:true,sculpted,...support});
 }
 return rows;
}

// A thin rocky bed exposed on the hillside, from the same Mountainside
// mesh. Keep the original UVs, compression, folds and chipped centre. Roll
// the open edges below the ground to avoid rectangular cut-outs. The scan's
// rear leans back by about .17 m per metre of height in its source frame.
export function bayinBedScan(source){
 const g=source.clone(),p=g.attributes.position;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),up=p.getY(i)-.51,depth=p.getZ(i)+.17*up;
  // The trailing edge is cut through the inclined fracture, exposing
  // broken teeth along it. Protect the whole rim including the corners.
  const edge=Math.max(Math.abs(x)*1.89,Math.abs(up)*1.86);
  const fray=Math.min(.11,Math.abs(depth-.04)*.67);
  const u=Math.max(0,Math.min(1,(edge-.44-fray)/(.43-fray)));
  const roll=u*u*(3-2*u);
  p.setXYZ(i,x,(depth-.017)*(1.-.78*roll)-.62*roll,-up);
 }
 g.deleteAttribute('normal');
 g.computeVertexNormals();
 g.computeBoundingBox();
 g.computeBoundingSphere();
 return g;
}

// Find convex breaks in the actual terrain, then trace a short uneven
// exposure along the contour. The windward benches are discontinuous.
// The marsh, shoulder, and low-gradient pasture remain free of blocks.
export function bayinBedPlan(T,track,datum,ground,low){
 if(track.layout!=='grand')return [];
 const sites=[],rows=[],pose=new T.Object3D();
 const dx=(x,z)=>(ground(x+4,z)-ground(x-4,z))/8;
 const dz=(x,z)=>(ground(x,z+4)-ground(x,z-4))/8;
 for(let s=5;s<track.length;s+=13){
  const p=track.sample(s),vx=Math.cos(p.yaw),vz=-Math.sin(p.yaw);
  for(const sign of [-1,1])for(const reach of [27,42,61,83,106]){
   const x=p.x+sign*reach*vx,z=p.z+sign*reach*vz,y=ground(x,z);
   if(y<27||y<p.y-3)continue;
   const a=dx(x,z),b=dz(x,z),slope=Math.hypot(a,b);
   const toward=sign*(a*vx+b*vz);
   if(slope<.37||slope>1.45||toward<.21)continue;
   const u=a/slope,v=b/slope;
   const ledge=y-(ground(x+12*u,z+12*v)+ground(x-12*u,z-12*v))*.5;
   if(ledge<.13||datum.near(x,z).d<24)continue;
   const score=.46*slope+.39*toward+.23*Math.min(3.,ledge)-.0027*reach;
   sites.push({s,x,z,u,v,reach,score});
  }
 }
 const accepted=[];
 sites.sort((a,b)=>b.score-a.score);
 const up=new T.Vector3(),down=new T.Vector3(),along=new T.Vector3(),basis=new T.Matrix4();
 const corner=new T.Vector3(),edge=[[-.43,-.43],[0,-.43],[.43,-.43],[-.43,0],[.43,0],[-.43,.43],[0,.43],[.43,.43]];
 for(const site of sites){
  if(site.score<.39||accepted.length>=92)break;
  if(accepted.some(p=>(site.x-p.x)**2+(site.z-p.z)**2<41*41))continue;
  accepted.push(site);
  let seed=3+Math.floor(site.s*321+site.reach*67);
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(const k of [0,-1,1,-2,2]){
   const shift=k*(5.9+2*rnd()),offset=(rnd()-.62)*4.8-2.2;
   const x=site.x+shift*site.v+offset*site.u,z=site.z-shift*site.u+offset*site.v;
   const span=(13.6+10.7*rnd())*(1.-.175*Math.abs(k));
   const width=span*(.41+.23*rnd()),rise=span*(.36+.17*rnd()),turn=(rnd()-.5)*.71+(rnd()<.36?Math.PI:0);
   if((low&&k!==0)||(Math.abs(k)===2&&span<12))continue;
   const a=dx(x,z),b=dz(x,z),y=ground(x,z);
   if(Math.hypot(a,b)<.29||y<25||datum.near(x,z).d<track.width+7+.91*span)continue;
   up.set(-a,1,-b).normalize();
   along.set(-b,0,a).normalize().applyAxisAngle(up,turn);
   down.crossVectors(along,up);
   basis.makeBasis(along,up,down);
   pose.quaternion.setFromRotationMatrix(basis);
   pose.position.set(x,y,z);pose.scale.set(span,rise,width);pose.updateMatrix();
   let drop=span*.032;
   for(const [u,v] of edge){
    corner.set(u,-.36,v).applyMatrix4(pose.matrix);
    drop=Math.max(drop,corner.y-ground(corner.x,corner.z)+.12);
   }
   if(drop>rise*.143)continue;
   pose.position.y-=drop;pose.updateMatrix();
   rows.push({matrix:pose.matrix.clone(),s:site.s,x,z,span,tint:rockTints[(rows.length+1)%rockTints.length]});
  }
 }
 return rows;
}

function installBeds(T,parent,material,geometry,rows,low){
 if(!rows.length)return;
 const survey=bayinBedScan(geometry),cells=new Map();
 const bed=material.clone();
 bed.name='Bayin / folded limestone and soil mantle';
 bed.aoMapIntensity=.29;
 bed.envMapIntensity=.70;
 bed.customProgramCacheKey=()=> 'bayin-folded-limestone-'+low;
 bed.onBeforeCompile=shader=>{
  // Return small outcrops gradually to the terrain ahead of their cell
  // cutoff. A distant cluster never switches directly from its full size.
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vec3 bedOrigin=(modelMatrix*instanceMatrix[3]).xyz;
   float bedRange=length(cameraPosition-bedOrigin);
   transformed.y-=.62*smoothstep(${low?'158.,228.':'275.,394.'},bedRange);`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   float carbonate=dot(diffuseColor.rgb,vec3(.213,.715,.072));
   vec3 chalk=vec3(.123,.106,.084)*clamp(.46+4.0*carbonate,.39,1.52);
   diffuseColor.rgb=mix(diffuseColor.rgb,chalk,.74);`);
 };
 for(const row of rows){
  const key=Math.floor(row.x/126)+','+Math.floor(row.z/126);
  if(!cells.has(key))cells.set(key,[]);
  cells.get(key).push(row);
 }
 const temp=new T.Matrix4(),tint=new T.Color(),white=new T.Color(0xf4f6f7);
 for(const cell of cells.values()){
  const mesh=new T.InstancedMesh(survey,bed,cell.length);
  const lod=new T.LOD(),centre=new T.Vector3();
  for(const row of cell)centre.add(new T.Vector3().setFromMatrixPosition(row.matrix));
  centre.divideScalar(cell.length);
  const inverse=new T.Matrix4().makeTranslation(-centre.x,-centre.y,-centre.z);
  for(const [i,row] of cell.entries()){
   mesh.setMatrixAt(i,temp.multiplyMatrices(inverse,row.matrix));
   mesh.setColorAt(i,tint.setHex(row.tint).lerp(white,.84).multiplyScalar(1.21));
  }
  mesh.name='Bayin / limestone beds on the exposed watershed';
  mesh.computeBoundingSphere();
  mesh.receiveShadow=true;
  lod.position.copy(centre);
  lod.addLevel(mesh,0);
  lod.addLevel(new T.Group(),(low?280:467)+mesh.boundingSphere.radius,.09);
  parent.add(lod);
 }
}

export async function installBayinPhotogrammetry(T,parent,{track,datum,groundY,low}){
 const root=new URL('./alpine-outcrops/catalog.mjs',import.meta.url).href;
 const [source]=await loadOutcrops(T,{root,catalog:outcropCatalog,ids:['mountainside'],far:!low,low});
 const rows=bayinOutcropPlan(T,track,datum,groundY,source.farGeometry??source.geometry,{low});
 const material=source.material.clone();
 // The mountain is across the valley from the launch straight. Its shared
 // ARM and normal atlases used to upload on the first side-view frame.
 if(rows.length)registerEntryTextures(track,[material.map,material.normalMap,material.roughnessMap]);
 material.name='Bayin / fractured limestone, lichen and iron seams';
 material.color.setRGB(1.17,1.12,1.035);
 material.aoMapIntensity=.64;
 material.envMapIntensity=.59;
 material.customProgramCacheKey=()=> 'bayin-carbonate-fragment';
 material.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   vec3 rockColour=diffuseColor.rgb;
   float raw=dot(rockColour,vec3(.213,.715,.072));
   vec3 brokenBed=vec3(.166,.128,.093)*smoothstep(.014,.128,raw);
   diffuseColor.rgb=.88*rockColour+.36*brokenBed;
  `);
 };
 const beds=bayinBedPlan(T,track,datum,groundY,low);
 installBeds(T,parent,material,source.farGeometry??source.geometry,beds,low);
 const tint=new T.Color(),freshFace=new T.Color(0xece8d9);
 const regions=new Map();
 for(const row of rows){
  const key=row.sculpted?'cut-'+Math.floor(row.s/250):row.fan?(row.z< -350?'southern-fans':'northern-fans'):
   Math.min(2,Math.floor((row.s-1470)/141));
  if(!regions.has(key))regions.set(key,[]);
  regions.get(key).push(row);
 }
 for(const part of regions.values()){
  const wall=!part[0].fan;
  const geometry=wall?source.geometry:(source.farGeometry??source.geometry);
  const mesh=new T.InstancedMesh(geometry,material,part.length);
  mesh.name=wall?'Bayin / attached photogrammetric gorge faces':
   part[0].sculpted?'Bayin / limestone windows within incised terraces':'Bayin / fallen limestone beds seated in the fan';
  mesh.receiveShadow=true;
  mesh.castShadow=wall;
  for(const [i,site] of part.entries()){
   mesh.setMatrixAt(i,site.matrix);
   tint.setHex(site.tint);
   if(site.sculpted)tint.lerp(freshFace,.57);
   mesh.setColorAt(i,tint);
  }
  mesh.computeBoundingSphere();
  parent.add(mesh);
 }
 return rows;
}
