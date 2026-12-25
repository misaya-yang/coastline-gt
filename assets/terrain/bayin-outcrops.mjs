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
 return rows;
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
 const tint=new T.Color();
 for(const region of [0,1,2]){
  const part=rows.filter(p=>Math.min(2,Math.floor((p.s-1470)/141))===region);
  if(!part.length)continue;
  const mesh=new T.InstancedMesh(source.geometry,material,part.length);
  mesh.name='Bayin / attached photogrammetric gorge faces';
  mesh.receiveShadow=true;
  mesh.castShadow=true;
  for(const [i,site] of part.entries()){
   mesh.setMatrixAt(i,site.matrix);
   mesh.setColorAt(i,tint.setHex(site.tint));
  }
  mesh.computeBoundingSphere();
  parent.add(mesh);
 }
 return rows;
}
