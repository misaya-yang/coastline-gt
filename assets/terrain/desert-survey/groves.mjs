import {noteCanopy} from '../../../src/render/ground-cover.mjs';
import {coastalTexture} from '../coastal-scans.mjs';

const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>clamp(x)**2*(3-2*clamp(x));

// Sample cover from the same aerial survey as the ground. A healthy centre
// recruits younger growth along the contour and towards the local channel.
// Never extend a mid-distance stand into the road cut.
export function washGroves({ground,profile,datum}){
 if(!profile)return [];
 const out=[],read={},occupied=new Set();
 let seed=7162414;
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 for(let j=-64;j<64;j++)for(let i=-64;i<64;i++){
  const x=12*(i+rand()),z=12*(j+rand());
  const {weight,canopy,grade}=profile(x,z,read);
  if(weight<.54)continue;
  const distance=datum.near(x,z).d;
  if(distance<23||grade>1.21&&distance>128)continue;
  const y=ground(x,z),l=ground(x-7,z),r=ground(x+7,z),a=ground(x,z-7),b=ground(x,z+7);
  const slope=Math.hypot(r-l,b-a)/14;
  if(slope>1.12)continue;
  const channel=ground.runoff?.(x,z)||0;
  const lee=clamp(((l+r+a+b)*.25-y)*.59+.18);
  // On the regraded apron the old aerial cover is often bare rock.
  // Give the new drainage and rooting gradient priority in that corridor.
  const apron=(1-ease((distance-70)/63))*ease((1.08-slope)/.49);
  const moisture=clamp(.68*canopy+.39*channel+.35*lee+.33*apron);
  const habitat=weight*ease((1.12-slope)/.64)*(.076+.81*ease((moisture-.057)/.49));
  if(rand()>habitat)continue;
  const azimuth=Math.atan2(r-l,a-b),c=Math.cos(azimuth),s=Math.sin(azimuth);
  const n=1+Math.floor((1.7+moisture*8)*rand());
  for(let k=0;k<n;k++){
   const across=k?(rand()-.5)*23:0,down=k?(rand()-.56)*13:0;
   const u=x+across*c-down*s,v=z+across*s+down*c;
   const key=Math.round(u/3)+4096*Math.round(v/3);
   if(occupied.has(key)||datum.near(u,v).d<33)continue;
   const root=ground(u,v),dx=(ground(u+1,v)-ground(u-1,v))*.5,dz=(ground(u,v+1)-ground(u,v-1))*.5;
   const incline=Math.hypot(dx,dz);
   if(incline>1.04)continue;
   const tree=incline<.73&&rand()<moisture*(k?.63:1.21);
   const h=(tree?3.2+rand()*4.61:1.09+rand()**1.45*2.24)*(.71+.51*moisture);
   const w=h*(.78+rand()*.39);
   const kind=(tree?0:3)+Math.floor(3*rand());
   out.push({x:u,z:v,y:root-.064-incline*h*.07,w,h,kind,yaw:rand()*2*Math.PI,tint:rand()});
   occupied.add(key);
  }
 }
 return out;
}

// Each orientation is a fresh orthographic view of the full local CC0 plant.
// Fixed in world space to avoid the rotating silhouettes of billboards.
function crown(T,low){
 const positions=[],uv=[],indices=[],normals=[];
 for(let j=0;j<4;j+=low?2:1){
  const offset=positions.length/3,a=j*Math.PI/4,c=Math.cos(a),s=Math.sin(a);
  for(const top of [0,1])for(const side of [-1,1]){
   positions.push(side*1.05*c,top*1.2-.09,-side*1.05*s);
   normals.push(s,0,c);
   uv.push((j+.5+side*.496)/4,(top*.987+.0065)/6);
  }
  indices.push(offset,offset+1,offset+2,offset+2,offset+1,offset+3);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(indices);
 return g;
}

export async function plantWashGroves(T,group,environment){
 const {low}=environment;
 if(!environment.profile)return;
 const sites=environment.sites??washGroves(environment);
 const map=await coastalTexture(T,'desert-survey/wash-groves.webp');
 const material=new T.MeshStandardMaterial({map,alphaTest:.126,side:T.DoubleSide,roughness:1,
   envMapIntensity:.42,alphaToCoverage:!low});
 material.name='Red Mesa / dry upland crowns';
 material.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
   diffuseColor.a=min(1.,diffuseColor.a*(1.+.83*smoothstep(57.,277.,length(vViewPosition))));
   diffuseColor.a*=smoothstep(.07,.31,abs(dot(normalize(vNormal),normalize(vViewPosition))));
   #include <alphatest_fragment>`)
   .replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   normal=normalize(normal*.18+mat3(viewMatrix)*vec3(.0,.93,.0));`);
 };
 const temp=new T.Object3D(),tint=new T.Color(),prototype=crown(T,low);
 for(let kind=0;kind<6;kind++){
  const groupSites=sites.filter(r=>r.kind===kind&&(!low||r.h>1.72));
  if(!groupSites.length)continue;
  const geometry=prototype.clone(),uv=geometry.attributes.uv;
  for(let k=0;k<uv.count;k++)uv.setY(k,uv.getY(k)+(5-kind)/6);
  const mesh=new T.InstancedMesh(geometry,material,groupSites.length);
  mesh.name='Red Mesa / watershed woods '+kind;
  mesh.receiveShadow=!low;
  groupSites.forEach(({x,y,z,w,h,yaw,tint:light},i)=>{
   temp.position.set(x,y,z);temp.scale.set(w,h,w);temp.rotation.y=yaw;temp.updateMatrix();
   mesh.setMatrixAt(i,temp.matrix);
   mesh.setColorAt(i,tint.setHex(kind<3?0xd9cda3:0xeae1be).multiplyScalar(.73+.52*light));
   noteCanopy(group,x,z,'bush',1.46*w,h);
  });
  mesh.computeBoundingSphere();
  group.add(mesh);
 }
 prototype.dispose();
}
