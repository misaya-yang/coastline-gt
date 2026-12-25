// 2013 Porsche 911 GT3 — ProDevelo, CC BY 4.0. Adaptation chain in CREDITS.md.
import meta from './meta.mjs';
import {coachwork} from '../surface-finish.mjs';
import {finishTailOptics} from '../tail-optics.mjs';
import {finishGT3} from './finish.mjs';
import {unpackStream} from '../geometry-stream.mjs';
const geoCache=new WeakMap();
async function geometry(T){
 if(geoCache.has(T))return geoCache.get(T);
 const promise=(async()=>{
  const rows=[];for(const [,,v,n,i,l] of meta.entries)rows.push([v,n,6,2],[i,l,1,2]);
  const ab=await unpackStream(new URL('./model.bin.gz',import.meta.url),rows,meta.rawBytes);
  const groups={};for(const [key,mat,v,n,i,l] of meta.entries){
   const a=new Int16Array(ab,v,n*6),pos=new Float32Array(n*3),normal=new Int16Array(n*3);
   for(let k=0;k<n;k++)for(let c=0;c<3;c++){pos[3*k+c]=a[6*k+c]*.0001;normal[3*k+c]=a[6*k+3+c];}
   const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(normal,3,true));g.setIndex(new T.BufferAttribute(new Uint16Array(ab,i,l),1));g.computeBoundingBox();g.computeBoundingSphere();(groups[key]??=[]).push({g,mat});
  }return groups;
 })();geoCache.set(T,promise);try{return await promise}catch(err){geoCache.delete(T);throw err}
}
export async function loadCar(T,{progressive=false}={}){
 const groups=await geometry(T);
 const M=(name,color,metalness,roughness,extra={})=>new T.MeshStandardMaterial({name,color,metalness,roughness,...extra});
 const coat=(name,color,roughness=.34)=>new T.MeshPhysicalMaterial({name,color,roughness,metalness:.34,clearcoat:.91,clearcoatRoughness:.145});

 const mats=[
  coat('Carrera jade metallic',0x287c68),M('Pilot sport tyre',0x222327,.01,.84),M('Bumper grilles, sill and window rubber',0x1e2428,.16,.50),
  M('Forged titanium wheel',0x8c9295,.77,.30),M('Alcantara cockpit',0x242727,.025,.79),
  new T.MeshPhysicalMaterial({name:'Tinted cabin glazing',transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true}),
  coat('GT3 front, rear and mirrors',0x287c68),M('Cross-drilled steel rotor',0x75777a,.83,.47),M('Ceramic brake caliper',0xe4aa28,.27,.35),
  M('Central plate blank',0x30343a,.30,.42),M('Elliptical optic bowl',0x788994,.88,.20),M('LED running optics',0xc6dce2,.29,.19,{emissive:0xd4ebf5,emissiveIntensity:.31}),
  M('Aero undertray',0x14181a,.12,.68),M('Trim',0x383a40,.65,.38),M('Tail lenses',0x711723,.2,.21,{emissive:0xd81d28,emissiveIntensity:.55}),
  new T.MeshPhysicalMaterial({name:'Clear outer lamp lens',color:0x80969e,roughness:.11,metalness:.23,clearcoat:.94,opacity:.31,transparent:true,depthWrite:false,side:T.DoubleSide}),
  M('Rear reverse optics',0xafc0c3,.35,.28,{emissive:0xe4f1f5,emissiveIntensity:0}),
  M('Upper surface of aerofoil',0x262b30,.38,.39)
 ];
 coachwork(mats[0],'gt3');
 coachwork(mats[6],'gt3');
 finishGT3(mats);
 finishTailOptics(mats[14],'gt3');
 const reverse=mats[16];
 function mount(key,parent){for(const {g,mat} of groups[key]??[]){const o=new T.Mesh(g,mats[mat]);o.name='GT3 / '+mats[mat].name;o.castShadow=[0,1,6,12,17].includes(mat);o.receiveShadow=!mats[mat].transparent;parent.add(o);}
 if(key==='body'){for(const x of [-.52,.52]){const o=new T.Mesh(new T.BoxGeometry(.074,.013,.012),reverse);o.position.set(x,.716,-2.063);o.name='GT3 / reverse optic';parent.add(o)}}}
 const {corners}=meta,axles=['front','rear'].map(a=>{const p=corners.filter(c=>c.axle===a);return {z:p[0].xyz[2],r:p[0].r,halfTrack:Math.abs(p[0].xyz[0])}});
 return {corners,brakes:[mats[14]],reverse:[reverse],footprint:{model:'gt3',length:4.546,width:1.852,axles},wheelBase:axles[0].z-axles[1].z,halfTrack:(axles[0].halfTrack+axles[1].halfTrack)/2,exhaust:[.061,.300,-2.25],mount,mountCaliper(c,p){mount(c.id+'fix',p)}};
}
