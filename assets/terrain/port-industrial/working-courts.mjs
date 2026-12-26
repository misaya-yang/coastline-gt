import {assembly} from './geometry.mjs';
import {portConcreteFinish} from '../port-quay.mjs';
import {portSheetTextures} from '../region-light.mjs';
import {registerEntryMaterials} from '../../lighting/launch-frame.mjs';
import {installBulkTerminals} from './bulk-terminal.mjs';

const plans=[
 {id:'North Transfer breakbulk shed',x:-133.1,z:135.3,yaw:0,w:19.60,d:14.90,range:245},
 {id:'North Transfer outbound stacks',x:-141.0,z:191.1,yaw:.14,w:7.6,d:13.5,range:166},
 {id:'Steam district steel cradle and gantry',x:-60.8,z:-322.9,yaw:Math.PI/2,w:15.4,d:30.7,range:240},
 {id:'Steam district yard frontage',x:-38.8,z:-308.34,yaw:Math.PI/2,w:3.5,d:18.0,range:147}
];
const iron=0x5a6867,steel=0x76817a,rail=0x584f44,cap=0x827d70;
const ochre=0xa78c57,edge=0x8a8373,rust=0x796156;
const wood=0x867660,glass=0x61716e,hard=0x8d8676;
const pbox=(k,kind,tone,x,y,z,w,h,d,rot)=>k.slab(kind,tone,[x,y,z],[w,h,d],rot);
const beam=(k,tone,a,b,w,h=w)=>k.beam('steel',tone,a,b,w,h);

function footing(k,bed,x,z,w,d,top){
 const heights=[-1,1].flatMap(a=>[-1,1].map(b=>bed(x+a*w/2,z+b*d/2)));
 const bottom=Math.min(...heights)-.21;
 pbox(k,'concrete',hard,x,(top+bottom)*.5,z,w,top-bottom,d);
}

// Deck seams terminate under the equipment and follow the survey rather than
// sitting on a horizontal overlay across the sloped racing embankment.
function slabs(k,bed,ranges,tint){
 for(const [a,b,c,d] of ranges){
  const p=(x,z)=>[x,bed(x,z)+.065,z];
  const nx=Math.ceil((b-a)/3.8),nz=Math.ceil((d-c)/4.9);
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
   const lo=a+(b-a)*i/nx+.019,hi=a+(b-a)*(i+1)/nx-.019;
   const A=c+(d-c)*j/nz+.023,B=c+(d-c)*(j+1)/nz-.023;
   const v=[p(lo,A),p(lo,B),p(hi,B),p(hi,A)];
   k.face('concrete',tint[(i+j*3)%tint.length],v);
  }
 }
}

function bollard(k,bed,x,z,high=.91){
 const y=bed(x,z);
 footing(k,bed,x,z,.35,.35,y+.077);
 k.round('steel',ochre,[x,y+.052,z],[x,y+high,z],.077);
 k.round('steel',0x514b3b,[x,y+high-.22,z],[x,y+high-.12,z],.083);
}

function fence(k,bed,x,from,to,gate=[]){
 let previous;
 const n=Math.ceil((to-from)/2.61);
 for(let i=0;i<=n;i++){
  const z=from+(to-from)*i/n,y=bed(x,z);
  const p=[x,y,z];
  k.round('steel',steel,[x,y-.12,z],[x,y+1.87,z],.064);
  footing(k,bed,x,z,.39,.39,y+.10);
  if(previous&&!gate.some(([a,b])=>z>a&&previous[2]<b)){
   for(const h of [.195,1.73])k.round('steel',steel,
    [x,previous[1]+h,previous[2]],[x,y+h,z],.034);
   k.face('mesh',0x727b74,[[x,previous[1]+.18,previous[2]],[x,previous[1]+1.76,previous[2]],
    [x,y+1.76,z],[x,y+.18,z]]);
  }
  previous=p;
 }
}

function crate(k,bed,x,z,w,d,h,tint,bottom){
 const y=bottom??bed(x,z)+.14;
 pbox(k,'enamel',wood,x,y+.045,z,w+.115,.17,d+.15);
 pbox(k,'enamel',tint,x,y+h/2,z,w,h,d);
 for(const u of [-1,1]){
  for(const v of [-1,1])pbox(k,'enamel',0x796b55,x+u*(w/2-.045),y+h*.5,z+v*(d/2-.043),.134,h+.08,.14);
  pbox(k,'enamel',0x8e7a5e,x,y+h-.05,z+u*d*.5,w,.107,.113);
  pbox(k,'enamel',0x6b6b5c,x+u*w*.281,y+h*.52,z+d*.501,.045,h+.032,.081);
 }
 return y+h+.11;
}

// Circular mouths expose the inside of each tube in the same steel batch.
function pipe(k,x,y,z,r,L,segments,tint){
 const A=z-L/2,B=z+L/2,r0=r*.825;
 const point=(m,rad,q)=>[x+Math.cos(m)*rad,y+Math.sin(m)*rad,q];
 for(let j=0;j<segments;j++){
  const a=Math.PI*2*j/segments,b=Math.PI*2*(j+1)/segments;
  k.face('steel',tint,[point(a,r,A),point(b,r,A),point(b,r,B),point(a,r,B)]);
  k.face('steel',0x4e5654,[point(b,r0,A),point(a,r0,A),point(a,r0,B),point(b,r0,B)]);
  k.face('steel',0x80857b,[point(b,r,A),point(a,r,A),point(a,r0,A),point(b,r0,A)]);
  k.face('steel',0x80857b,[point(a,r,B),point(b,r,B),point(b,r0,B),point(a,r0,B)]);
 }
}

function pipeCradle(k,bed,x,z,low){
 const level=Math.max(bed(x-.75,z-2.1),bed(x+.75,z+2.1));
 for(const dz of [-2.02,2.08]){
  footing(k,bed,x,z+dz,2.11,.59,level+.23);
  beam(k,wood,[x-1.02,level+.28,z+dz],[x+1.02,level+.28,z+dz],.21);
  for(const side of [-1,1])beam(k,iron,[x+side*1.03,level+.26,z+dz],[x+side*.89,level+1.43,z+dz],.13);
 }
 for(const [i,j] of [[-1,0],[0,0],[1,0],[-.5,1],[.5,1]]){
  const y=level+.67+j*.642;
  pipe(k,x+i*.729,y,z,.356,5.90+i*.14+j*.14,low?8:14,i>0?rust:steel);
 }
}

function northCanopy(k,bed,low){
 slabs(k,bed,[[-9.4,9.2,-7.2,7.2]],[0xa39b8a,0x938b7f,0x9d9382]);
 const roof=x=>5.91-x*.093;
 const zf=5.26,zb=-5.98;
 for(const x of [-7.37,-2.44,2.73,7.57]){
  for(const z of [zf,zb]){
   const h=bed(x,z);
   footing(k,bed,x,z,.83,.79,h+.355);
   beam(k,iron,[x,h+.305,z],[x,roof(x)-.32,z],.255,.33);
   pbox(k,'steel',rail,x,h+.34,z,.43,.091,.45);
   beam(k,steel,[x,h+3.58,z],[x+(x<.1?.81:-.82),roof(x)-.41,z],.115,.143);
  }
  beam(k,iron,[x,roof(x)-.20,zb],[x,roof(x)-.20,zf],.254,.21);
 }
 for(const z of [zb,zf])beam(k,iron,[-7.62,roof(-7.62)-.31,z],[7.79,roof(7.79)-.31,z],.286,.432);
 for(const z of [-5.51,-3.31,-.41,2.01,4.45,5.79]){
  beam(k,steel,[-8.26,roof(-8.26)-.11,z],[8.25,roof(8.25)-.11,z],.139,.18);
 }
 const roll=Math.atan2(roof(8)-roof(-8),16);
 for(let i=0;i<(low?13:22);i++){
  const step=12.58/(low?13:22),z=-6.09+(i+.5)*step;
  const color=[0x737c79,0x7b8076,0x6c7a79,0x717b76][(i*3+Math.floor(i/5))%4];
  pbox(k,'sheet',color,0,5.92,z,16.67,.112,step+.017,[0,0,roll]);
  if(!low)pbox(k,'steel',0x626d67,0,5.995,z+step*.5,16.63,.045,.039,[0,0,roll]);
 }
 beam(k,rail,[8.27,roof(8.27)-.04,-6.27],[8.27,roof(8.27)-.04,6.68],.198,.233);
 for(const z of [-4.91,5.31])beam(k,iron,[8.26,bed(8.26,z)+.05,z],[8.26,roof(8.26)-.02,z],.111);
 for(const [x,z,w,d,h,tone] of [[-4.72,-2.25,3.29,2.68,1.83,0x957e61],[4.1,-2.2,2.14,2.46,1.48,0x86765c],
  [-6.05,1.61,2.07,1.55,1.35,0x8b7b65],[2.96,1.91,2.21,1.43,.72,0x8a7860]]){
  const next=crate(k,bed,x,z,w,d,h,tone);
  if(x<-4.2&&h>1.5)crate(k,bed,x-.37,z-.19,w*.68,d*.74,.66,0x9d886b,next);
 }
 pipeCradle(k,bed,6.17,.30,low);
 for(const x of [-7.72,-2.92,6.92])bollard(k,bed,x,6.14);
 fence(k,bed,-9.09,-6.81,6.91,[[1.51,4.85]]);
}

function waitingStock(k,bed,low){
 slabs(k,bed,[[-3.62,3.63,-6.0,6.18]],[0x938a7e,0x8c8575,0xa19783]);
 fence(k,bed,2.77,-6.45,6.12,[[1.32,4.97]]);
 for(const [x,z,w,d,h,c] of [[-.91,3.84,1.68,2.36,1.20,0x9b825c],
  [-1.27,-3.88,2.22,2.41,1.82,0x7d7b67],[.54,-.78,1.47,1.69,.83,0x9d8268]]){
  const next=crate(k,bed,x,z,w,d,h,c);
  if(h>1.7)crate(k,bed,x+.22,z-.25,w*.78,d*.68,.67,0x85735d,next);
 }
 for(const z of [-5.91,5.73])bollard(k,bed,-2.69,z,.92);
}

function southGantry(k,bed,low){
 slabs(k,bed,[[-7.49,7.47,-14.91,14.72]],[0x9a9181,0x8d887c,0x8a8071,0xa49b8a]);
 const grade=Math.max(...[-5.75,5.75].flatMap(x=>[-14,0,14].map(z=>bed(x,z))))+.095;
 const span=5.82,half=14.26,bridgeZ=.395;
 const top=7.80;
 for(const x of [-span,span]){
  for(let z=-half;z<half;z+=1.45)footing(k,bed,x,z,.91,1.44,grade+.015);
  pbox(k,'steel',rail,x,grade+.059,0,.123,.114,2*half-.29);
  for(const z of [-half+.31,half-.31]){
   footing(k,bed,x,z,.99,.70,grade+.189);
   pbox(k,'steel',ochre,x,grade+.317,z,.274,.275,.359);
  }
  for(const dz of [-1.13,1.13])k.round('steel',rail,[x-.322,grade+.317,bridgeZ+dz],
   [x+.322,grade+.317,bridgeZ+dz],.256);
  pbox(k,'steel',iron,x,grade+.65,bridgeZ,.75,.52,2.79);
  beam(k,0x8a7852,[x,grade+.86,bridgeZ-.91],[x*.84,top-.47,bridgeZ-.32],.638,.52);
  beam(k,0x8a7852,[x,grade+.86,bridgeZ+.94],[x*.84,top-.47,bridgeZ+.49],.602,.55);
  beam(k,steel,[x,grade+1.71,bridgeZ-.60],[x,grade+1.72,bridgeZ+.81],.113,.173);
 }
 for(const z of [bridgeZ-.47,bridgeZ+.58]){
  beam(k,0xa08452,[-span-.51,top,z],[span+.51,top,z],.42,.753);
 }
 const cat=bridgeZ+1.20;
 pbox(k,'steel',iron,0,top-.45,cat,2*span+1.01,.115,1.02);
 for(const h of [top+.02,top+.56]){
  k.round('steel',ochre,[-span-.31,h,cat+.468],[span+.30,h,cat+.468],.034);
  k.round('steel',ochre,[-span-.31,h,cat-.453],[span+.30,h,cat-.453],.034);
 }
 for(let x=-span;x<span;x+=low?1.78:1.37){
  const z=cat+.47;
  k.round('steel',ochre,[x,top-.41,z],[x,top+.59,z],.034);
 }
 const hx=1.56;
 pbox(k,'steel',iron,hx,top+.51,bridgeZ,2.19,.39,1.75);
 k.round('steel',rail,[hx-.68,top+.76,bridgeZ],[hx+.64,top+.76,bridgeZ],.248);
 for(const x of [hx-.35,hx+.39]){
  k.round('steel',rail,[x,top+.22,bridgeZ],[x,3.44,bridgeZ],.038);
  beam(k,ochre,[x,3.52,bridgeZ],[hx,3.27,bridgeZ],.067);
 }
 pbox(k,'steel',0x9c895f,hx,3.24,bridgeZ,1.59,.155,.26);
 const cab=span-.31;
 pbox(k,'steel',0x7e7761,cab,top-1.11,cat,1.61,1.62,1.37);
 pbox(k,'glass',glass,cab-.18,top-.84,cat+.695,1.19,.76,.071);
 pbox(k,'glass',glass,cab-.827,top-.84,cat,.075,.78,1.09);
 pbox(k,'steel',iron,cab,top-.244,cat,1.91,.129,1.66);
 for(let h=grade+.55;h<top-.60;h+=.255){
  k.round('steel',steel,[span+.384,h,bridgeZ+1.34],[span+.384,h,bridgeZ+1.76],.028);
 }
 for(const dz of [1.34,1.76])k.round('steel',steel,[span+.384,grade+.34,bridgeZ+dz],
  [span+.384,top+.16,bridgeZ+dz],.053);
 pipeCradle(k,bed,-2.72,-5.31,low);
 pipeCradle(k,bed,.33,-5.31,low);
 pipeCradle(k,bed,2.24,8.63,low);
 for(const [x,z,w,d,h] of [[-2.56,9.32,2.46,2.32,1.71],[-.66,11.79,1.92,2.13,1.27]]){
  crate(k,bed,x,z,w,d,h,0x88775d);
 }
 fence(k,bed,-7.26,-14.59,14.66,[[-5.83,1.96]]);
 for(const [x,z] of [[6.66,-13.21],[-6.79,13.04],[-6.73,-.56]])bollard(k,bed,x,z,1.03);
}

function frontage(k,bed){
 fence(k,bed,-.62,-8.45,8.67,[[-2.61,2.46]]);
 const y=bed(.47,4.64);
 footing(k,bed,.47,4.64,.93,1.33,y+.127);
 pbox(k,'steel',0x757b71,.47,y+.825,4.64,.65,1.42,1.10);
 pbox(k,'steel',iron,.436,y+1.61,4.66,.79,.13,1.23);
 pbox(k,'steel',rail,-.003,y+1.057,4.52,.11,.59,.056);
 for(const z of [-3.13,3.18,7.96])bollard(k,bed,.39,z,.88);
}

function scanSteel(mat,scan){
 mat.customProgramCacheKey=()=>'meridian-working-courts-corrugation';
 mat.onBeforeCompile=s=>{
  s.uniforms.yardSheet={value:scan[0]};s.uniforms.yardRoughness={value:scan[1]};
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vSheetP,vSheetN;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvSheetP=position;vSheetN=normal;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vSheetP,vSheetN;uniform sampler2D yardSheet,yardRoughness;`)
  .replace('#include <color_fragment>',`#include <color_fragment>
vec3 sn=abs(normalize(vSheetN));
vec2 suv=sn.y>.58?vSheetP.xz:vec2(sn.x>sn.z?vSheetP.z:vSheetP.x,vSheetP.y);
vec3 colorMap=texture2D(yardSheet,suv*.48).rgb;
float luma=dot(colorMap,vec3(.213,.715,.072));
diffuseColor.rgb*=clamp(.68+1.61*luma,.67,1.13);
`)
  .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
roughnessFactor=mix(roughnessFactor,.57+.40*texture2D(yardRoughness,suv*.48).b,.43);
`);
 };
 mat.needsUpdate=true;
}

function meshMaterial(T){
 const m=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.86,metalness:.24,
  transparent:true,opacity:1,alphaTest:.22,depthWrite:true,forceSinglePass:true});
 m.customProgramCacheKey=()=>'meridian-working-courts-mesh';
 m.onBeforeCompile=s=>{
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWire;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvWire=position;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWire;')
   .replace('#include <alphatest_fragment>',`
vec2 twist=vec2(vWire.z+vWire.y,vWire.z-vWire.y)*14.4;
vec2 line=abs(fract(twist+.5)-.5);
vec2 aa=min(fwidth(twist),vec2(.45));
vec2 coverage=1.-smoothstep(vec2(.045),vec2(.058)+aa*.79,line);
float weave=max(coverage.x,coverage.y)*(1.-smoothstep(.32,.76,max(aa.x,aa.y)));
diffuseColor.a*=weave;
#include <alphatest_fragment>
`);
 };
 return m;
}

function measuredSite(T,track,ground,site,build,materials,low){
 const y=ground(site.x,site.z),c=Math.cos(site.yaw),s=Math.sin(site.yaw);
 const w=(a,b)=>[site.x+a*c+b*s,site.z-a*s+b*c];
 const g=(a,b)=>ground(...w(a,b))-y;
 let margin=Infinity;
 for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
  const [x,z]=w(site.w*i/6,site.d*j/6),p=track.sample(track.project(x,z).s);
  margin=Math.min(margin,Math.hypot(p.x-x,p.z-z)-track.width);
 }
 if(margin<4.90||!Number.isFinite(y))return null;
 const kit=assembly(T,materials,{segments:low?6:10});
 build(kit,g,low);
 const group=kit.finish('Meridian / '+site.id);
 group.position.set(site.x,y,site.z);group.rotation.y=site.yaw;
 for(const mesh of group.children)mesh.castShadow=mesh.material===materials.sheet||mesh.material===materials.steel||mesh.material===materials.enamel;
 group.userData.meridianWorkingCourt={id:site.id,margin};
 return {group,site};
}

export function installMeridianWorkingCourts(T,parent,track,ground,{wet=false,low=false,loadTextures=false}={}){
 const finish=(name,roughness,metalness=0)=>new T.MeshStandardMaterial({name,vertexColors:true,
  side:T.DoubleSide,roughness,metalness,envMapIntensity:.61});
 const materials={concrete:portConcreteFinish(T),steel:finish('Workyard steel, rubbed pins and aged paint',wet?.68:.78,.32),
  enamel:finish('Faded wooden freight crates',wet?.81:.93),glass:finish('Recessed gantry operator glazing',.32,.23),
  sheet:finish('Corrugated steel shelter roof',wet?.69:.86,.15),mesh:meshMaterial(T)};
 registerEntryMaterials(track,[materials.sheet,materials.mesh]);
 const shapes=[northCanopy,waitingStock,southGantry,frontage];
 const courts=plans.map((site,i)=>measuredSite(T,track,ground,site,shapes[i],materials,low)).filter(Boolean);
 parent.add(...courts.map(c=>c.group));
 const ready=loadTextures?Promise.allSettled([materials.concrete.userData.loadScan(),
  portSheetTextures(T).then(maps=>scanSteel(materials.sheet,maps)),
  installBulkTerminals(T,parent,track,ground,{low,wet,loadTextures}).catch(error=>
   console.warn('Optional Meridian bulk terminal unavailable',error))]):Promise.resolve();
 const update=camera=>{
  for(const {group,site} of courts)group.visible=(camera.x-site.x)**2+(camera.z-site.z)**2<site.range**2;
 };
 return {courts,update,ready};
}
