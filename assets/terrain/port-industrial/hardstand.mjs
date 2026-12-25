import {assembly} from './geometry.mjs';
import {portConcreteTextures} from '../region-light.mjs';

const areas=Object.freeze([
 {id:'Quay truck court',span:[21,137],side:1,inner:13.4,depth:28.2,bays:true},
 {id:'North transfer ramp and turnout',span:[446,546],side:1,inner:14.2,depth:26.7,bays:false},
 {id:'Customs staff entry platform',span:[785,818],side:-1,inner:14.0,depth:10.7,bays:true},
 {id:'Steam district vehicle court',span:[1677,1772],side:-1,inner:14.4,depth:24.5,bays:true}
]);

function pavement(T,wet){
 const mat=new T.MeshStandardMaterial({vertexColors:true,transparent:true,depthWrite:false,forceSinglePass:true,
  polygonOffset:true,polygonOffsetFactor:-1,roughness:wet?.81:.94,envMapIntensity:.48,side:T.DoubleSide});
 let scan,normal;
 mat.userData.setScan=([photo,relief])=>{scan=photo;normal=relief;mat.needsUpdate=true;};
 mat.customProgramCacheKey=()=>`meridian-hardstand-${wet}-${!!scan}`;
 mat.onBeforeCompile=s=>{
  if(scan){s.uniforms.courtScan={value:scan};s.uniforms.courtRelief={value:normal};}
  s.vertexShader=s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCourtMeters;')
   .replace('#include <uv_vertex>','#include <uv_vertex>\nvCourtMeters=uv;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
varying vec2 vCourtMeters;
${scan?'uniform sampler2D courtScan,courtRelief;':''}
float courtHash(vec2 p){
 vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float courtNoise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(courtHash(i),courtHash(i+vec2(1,0)),f.x),mix(courtHash(i+vec2(0,1)),courtHash(i+vec2(1)),f.x),f.y);
}`)
   .replace('#include <color_fragment>',`#include <color_fragment>
vec2 p=vCourtMeters;
float courtWear=courtNoise(p*vec2(.11,.25)+2.);
float direction=.55*sin(p.x*.088)+.77*cos(p.x*.032-.85);
float axleDist=min(abs(p.y-5.28-direction),abs(p.y-7.13-direction));
float tyres=(1.-smoothstep(.14,.72,axleDist))*(.53+.39*courtWear);
float gutters=1.-smoothstep(.47,2.45,p.y);
vec2 grid=p/vec2(6.03,4.92);
vec2 cut=abs(fract(grid+.5)-.5);
vec2 wid=fwidth(grid);
float joints=1.-min(smoothstep(.002,.009+wid.x*.54,cut.x),smoothstep(.002,.008+wid.y*.54,cut.y));
float paintLuma=.84+.19*mix(courtHash(floor(grid+.5)),courtWear,.74);
${scan?`vec2 photo=p*.481;
float grain=dot(texture2D(courtScan,photo).rgb,vec3(.21,.72,.07));
paintLuma*=clamp(.62+1.34*grain,.73,1.17);
float micro=texture2D(courtRelief,photo).b;
`:'float micro=.86;'}
diffuseColor.rgb*=paintLuma*(1.-.28*joints-.21*tyres-.23*gutters);
float slabWater=(.78*courtWear+.17*gutters+.13*tyres)*${wet?'1.':'.19'};
diffuseColor.rgb*=1.-.18*slabWater;
`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
roughnessFactor=mix(roughnessFactor,.56+.43*micro,.57);
roughnessFactor=mix(roughnessFactor,.50,slabWater*.48);
`);
 };
 return mat;
}

function court(T,track,ground,area,mat,metal,low){
 const [from,to]=area.span;
 const {depth,side,inner,bays}=area;
 const p=track.sample((from+to)/2), origin=[p.x,ground(p.x,p.z),p.z];
 const at=(s,d,h=.038)=>{
  const q=track.sample(s),x=q.x+Math.cos(q.yaw)*(inner+d)*side,z=q.z-Math.sin(q.yaw)*(inner+d)*side;
  return [x-origin[0],ground(x,z)-origin[1]+h,z-origin[2]];
 };
 const p0=[],uv=[],col=[],ix=[];
 let minGap=Infinity;
 const add=point=>p0.push(...point);
 const S=Math.ceil((to-from)/(low?2.7:1.5)), D=Math.ceil(depth/(low?2.0:1.25)), t=new T.Color();
 for(let i=0;i<=S;i++)for(let j=0;j<=D;j++){
  const u=i/S,v=j/D,s=from+(to-from)*u,d=depth*v;
  const w=at(s,d),x=w[0]+origin[0],z=w[2]+origin[2], q=track.sample(track.project(x,z).s);
  minGap=Math.min(minGap,Math.hypot(q.x-x,q.z-z));
  add(w);
  const worn=(u<.12||u>.9)&&d>3&&d<10;
  t.setHex(worn?0x726d64:area.id.startsWith('Customs')?0x8a8580:0x8b8679);
  t.multiplyScalar(.95+.05*Math.sin(24*u+15*v));
  const edge=Math.min(1,i/3,(S-i)/3,j/2,(D-j)/4);
  uv.push(s,d);
  col.push(t.r,t.g,t.b,edge*.93);
 }
 if(minGap<track.width+3.19)return null;
 for(let i=0;i<S;i++)for(let j=0;j<D;j++){
  const a=i*(D+1)+j,b=a+D+1;
  if(side<0)ix.push(a,b,a+1,a+1,b,b+1);
  else ix.push(a,a+1,b,a+1,b+1,b);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p0,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setAttribute('color',new T.Float32BufferAttribute(col,4));
 g.setIndex(ix);g.computeVertexNormals();g.computeBoundingSphere();
 const n=new T.Mesh(g,mat);n.name='Meridian / '+area.id+' contained slab repair';n.receiveShadow=true;
 const kit=assembly(T,metal,{segments:low?5:8});
 const grates=[],line=(s0,s1,d0,d1,color)=>kit.face('paint',color,[at(s0,d0,.071),at(s1,d0,.071),at(s1,d1,.071),at(s0,d1,.071)]);
 for(let s=from+4;s+2.2<to-4;s+=6.9){
  const d=3.62, painted=Math.floor(s/7)%3===0;
  if(painted)line(s,s+1.86,d,d+.085,0x998f74);
 }
 for(let s=from+9;s<to-7;s+=18.8){
  const d=1.67;
  line(s-.52,s+.64,d-.225,d+.214,0x373931);
  for(let i=0;i<10;i++)line(s-.485+i*.117,s-.444+i*.117,d-.171,d+.161,0x777970);
  grates.push([s,d]);
 }
 const yellow=0xa59966;
 if(bays){
  const bay=area.id.startsWith('Customs')?2.65:4.0;
  const width=area.id.startsWith('Customs')?4.88:7.6;
  for(let s=from+10.8;s+3.25<to-7;s+=bay){
   if(Math.floor(s/(bay*5))%5===3)continue;
   const d=depth*.39;
   for(let a=.13;a<width;a+=.77)line(s,s+.084,d+a,d+Math.min(width,a+.72),yellow);
   const a=at(s+.51,d+width,.067),b=at(s+bay-.55,d+width,.067);
   kit.beam('iron',0x79766d,a,b,.15,.145);
   line(s+.25,s+bay-.32,d+.088,d+.15,0x8c815e);
  }
 }
 const group=kit.finish('Meridian / '+area.id+' tactile drain covers and axle stops');
 group.add(n);group.position.fromArray(origin);
 group.userData.meridianCourt={id:area.id,minGap,grates};
 return {group,origin};
}

export function installMeridianHardstand(T,parent,track,ground,{low=false,wet=false,loadTextures=false}={}){
 const slab=pavement(T,wet);
 const details={
  paint:new T.MeshStandardMaterial({vertexColors:true,roughness:.96,side:T.DoubleSide,envMapIntensity:.45}),
  iron:new T.MeshStandardMaterial({vertexColors:true,roughness:.81,metalness:.23,envMapIntensity:.50})
 };
 const fields=areas.map(row=>court(T,track,ground,row,slab,details,low)).filter(Boolean);
 for(const f of fields)parent.add(f.group);
 const ready=loadTextures?portConcreteTextures(T).then(slab.userData.setScan).catch(()=>{}):Promise.resolve();
 const update=camera=>{
  for(const {group,origin} of fields)group.visible=(camera.x-origin[0])**2+(camera.z-origin[2])**2<202**2;
 };
 return {fields,update,ready};
}
