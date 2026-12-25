// Free Bugatti Chiron — ALIEEEN, CC BY 4.0. Adaptation chain in CREDITS.md.
import meta from './meta.mjs';
import {coachwork} from '../surface-finish.mjs';
import {finishTailOptics} from '../tail-optics.mjs';
import {finishRim} from './wheel-finish.mjs';
import {loadFactoryWheels} from './wheel-factory.mjs';
import {finishChiron} from './finish.mjs';
import {rearAssembly,rearCoolingGrilles,retainBrightwork} from './rear-assembly.mjs';
import {unpackStream} from '../geometry-stream.mjs';
import {mountTwoSeatCabin,refitDetailedCabin} from '../two-seat-interiors.mjs';
import {mountDriverWheel,separateDriverWheel} from '../steering-wheel-mount.mjs';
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
  }
  for(const part of groups.body)if(part.mat===7)part.g=retainBrightwork(T,part.g);
  const refitted=refitDetailedCabin(T,'chiron',groups.body.map(({g,mat})=>[g,mat]));
  const {body,wheel}=separateDriverWheel(T,'chiron',refitted);
  groups.body=body.map(([g,mat])=>({g,mat}));
  groups.steeringWheel=wheel;
  return groups;
 })();geoCache.set(T,promise);try{return await promise}catch(err){geoCache.delete(T);throw err}
}
export async function loadCar(T,{progressive=false}={}){
 const [groups,wheels]=await Promise.all([geometry(T),loadFactoryWheels(T).catch(()=>null)]);
 const M=(name,color,metalness,roughness,extra={})=>new T.MeshStandardMaterial({name,color,metalness,roughness,...extra});
 const coat=(name,color,roughness=.29)=>new T.MeshPhysicalMaterial({name,color,roughness,metalness:.47,clearcoat:.94,clearcoatRoughness:.11});
 const mats=[coat('Atelier blue · forward shell',0x1659a5),coat('Atlantic indigo · clamshell',0x0c1c32,.31),M('Blue graphite composite',0x22282b,.29,.43),M('Intake fillet and grille',0x151921,.18,.56),M('Cockpit leather',0x2b292a,.025,.71),M('Piped leather',0x293c56,.04,.61),M('Tyre rubber',0x242429,.012,.83),M('Machined wheels and signature C rails',0xabb3bd,.84,.265),M('Brake disc',0x63676e,.77,.49),M('Ceramic caliper',0x447ca2,.44,.34),M('Amber marker',0xd78535,.14,.33),new T.MeshPhysicalMaterial({name:'Blue-tinted glass',transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true}),M('Quad optics',0xd6e4ee,.23,.21,{emissive:0xd5f0ff,emissiveIntensity:.45}),M('Laser tail bar',0x711522,.22,.24,{emissive:0xdc1428,emissiveIntensity:.45})];
 coachwork(mats[0],'chiron');
 coachwork(mats[1],'chiron');
 finishChiron(mats);
 finishTailOptics(mats[13],'chiron');
 const rims=finishRim(T);
 const reverse=M('Rear reverse optics',0x89969a,.39,.32,{emissive:0xe3eff4,emissiveIntensity:0});
 function mount(key,parent){
 if(wheels&&key!=='body'){wheels.mount(key,parent);return;}
 for(const {g,mat} of groups[key]??[]){const surface=mat===7&&key!=='body'?rims:mats[mat];const o=new T.Mesh(g,surface);o.name='Chiron / '+surface.name;o.castShadow=(mat<=2||mat===6);o.receiveShadow=!mats[mat].transparent;parent.add(o);}
 if(key==='body'){
  mountTwoSeatCabin(T,'chiron',parent,groups.body.map(({g,mat})=>[g,mat]));
  mountDriverWheel(T,'chiron',parent,groups.steeringWheel,mats);
  parent.add(...rearAssembly(T),rearCoolingGrilles(T));
  // An actual perforated horseshoe inset: low-relief metal ribbons, not an alpha card.
  // The curve follows the forward sloping contour measured on the CC-BY mesh.
  const positions=[],indices=[],normals=[];const plane=(x,y)=>2.286-y*.193-Math.pow(x/.19,2)*.004;
  const halfWidth=y=>{const a=[[.231,.108],[.25,.143],[.31,.163],[.38,.176],[.463,.176],[.523,.167],[.574,.143],[.602,.108],[.62,.063]];
    if(y<a[0][0]||y>a.at(-1)[0])return -.01;for(let j=1;j<a.length;j++){if(y<=a[j][0]){const f=(y-a[j-1][0])/(a[j][0]-a[j-1][0]);return a[j-1][1]+f*(a[j][1]-a[j-1][1]);}}return 0;};
  const radius=.014, line=.00195;
  for(let row=0;row<18;row++)for(let col=-10;col<=10;col++){
   const y=.234+row*radius*1.5,x=(col+(row%2)/2)*Math.sqrt(3)*radius;
   for(let e=0;e<3;e++){const a=e*Math.PI/3+Math.PI/6,b=a+Math.PI/3,ax=x+radius*Math.cos(a),ay=y+radius*Math.sin(a),bx=x+radius*Math.cos(b),by=y+radius*Math.sin(b);
    if(Math.abs(ax)>halfWidth(ay)||Math.abs(bx)>halfWidth(by))continue;
    const dx=(ay-by)*line/radius/2,dy=(bx-ax)*line/radius/2,k=positions.length/3;
    for(const [px,py] of [[ax-dx,ay-dy],[ax+dx,ay+dy],[bx+dx,by+dy],[bx-dx,by-dy]]){positions.push(px,py,plane(px,py));normals.push(0,.18,.984);}
    indices.push(k,k+2,k+1,k,k+3,k+2);
   }
  }
  const gg=new T.BufferGeometry();gg.setAttribute('position',new T.Float32BufferAttribute(positions,3));gg.setAttribute('normal',new T.Float32BufferAttribute(normals,3));gg.setIndex(indices);const grille=new T.Mesh(gg,M('Recessed titanium honeycomb',0x565b62,.71,.38,{side:T.DoubleSide}));grille.name='Chiron / open honeycomb insert';parent.add(grille);
 }
 if(key==='body'){for(const x of [-.58,.58]){const o=new T.Mesh(new T.BoxGeometry(.045,.015,.009),reverse);o.position.set(x,.40,-2.115);o.name='Chiron / reverse optic';parent.add(o)}}}
 const {corners}=meta,axles=['front','rear'].map(a=>{const p=corners.filter(c=>c.axle===a);return {z:(p[0].xyz[2]+p[1].xyz[2])/2,r:(p[0].r+p[1].r)/2,halfTrack:(Math.abs(p[0].xyz[0])+Math.abs(p[1].xyz[0]))/2}});
 return {corners,brakes:[mats[13]],reverse:[reverse],footprint:{model:'chiron',length:4.54,width:2.035,axles},wheelBase:axles[0].z-axles[1].z,halfTrack:(axles[0].halfTrack+axles[1].halfTrack)/2,exhaust:[0,.297,-2.202],mount,mountCaliper(c,p){mount(c.id+'fix',p)}};
}
