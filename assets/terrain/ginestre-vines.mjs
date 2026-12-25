import {coastalTexture,canLoadCoastal} from './coastal-scans.mjs';
import {lightFoliage} from '../../src/render/foliage-light.mjs';

const twist=2.39996323,pi=Math.PI;
// One cordon per instance. Several shoots climb and droop around the stretched
// wire. Bare stems and gaps across the row give the crop a visible ground line.
export function ginestreVines(T,{low=false}={}) {
 const diffuse=new T.Color(0xc6c9a5), bark=new T.Color(0x716142);
 const position=[],uv=[],colors=[],indices=[];
 const push=(p,c,u,v,exposure=1)=>{
  position.push(p.x,p.y,p.z);colors.push(c.r*exposure,c.g*exposure,c.b*exposure);uv.push(u,v);
 };
 const tail=new T.Vector3(-.01,-.20,0),fork=new T.Vector3(.025,.42,-.04);
 const V=(x,y,z)=>new T.Vector3(x,y,z);
 function tube(a,b,r,t){
  const dir=b.clone().sub(a).normalize(),u=V(1,0,0).cross(dir);
  if(u.lengthSq()<.12)u.set(0,1,0).cross(dir);
  u.normalize();
  const v=dir.clone().cross(u);
  const start=position.length/3;
  for(let j=0;j<2;j++)for(let i=0;i<5;i++){
   const a0=i*Math.PI*2/5,point=(j?b:a).clone();
   const span=j?t:r;
   point.addScaledVector(u,Math.cos(a0)*span).addScaledVector(v,Math.sin(a0)*span);
   // The opaque row below the photographic shoots stores a solid umber texel.
   push(point,bark,.0025,.00125,.75+.24*Math.cos(a0-1));
  }
  for(let i=0;i<5;i++){
   const a0=start+i,b0=start+(i+1)%5;
   indices.push(a0,b0,a0+5,b0,b0+5,a0+5);
  }
 }
 tube(tail,V(.018,.07,.005),.043,.031);
 tube(V(.018,.07,.005),fork,.032,.025);
 tube(fork,V(-.043,.54,.55),.022,.009);
 tube(fork,V(.037,.49,-.56),.021,.008);
 const count=low?10:16;
 for(let i=0;i<count;i++){
  const theta=i*twist;
  const t=(i+.45)/count;
  const head=V(Math.cos(theta)*(.13+.14*t),.31+.23*Math.sin(pi*t)+.048*Math.cos(i*.85),(.5-t)*1.29);
  const axis=V(Math.cos(theta)*.48,.87-.11*Math.sin(i),Math.sin(theta)*.53).normalize();
  const side=V(-axis.z,.02,axis.x).normalize().applyAxisAngle(axis,.38*Math.sin(i*1.92));
  const length=.43+.18*(.5+.5*Math.sin(i*.728));
  const cross=.182+.044*Math.cos(i*.57);
  const j=position.length/3;
  for(let k=0;k<4;k++){
   const point=head.clone().addScaledVector(axis,k<2?0:length)
    .addScaledVector(side,(k%2?1:-1)*cross);
   const U=(i%4+(k%2?.986:.014))*.25,V=k<2?.054:.99;
   push(point,diffuse,U,V,k<2?.69:.96+.13*Math.sin(i*7.91));
  }
  indices.push(j,j+1,j+2,j+1,j+3,j+2);
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setIndex(indices);
 geometry.computeVertexNormals();
 geometry.computeBoundingSphere();
 const material=new T.MeshStandardMaterial({
  name:'Vine shoots / mottled five-lobed leaves',
  color:0xffffff,vertexColors:true,side:T.DoubleSide,roughness:.88,
  alphaTest:.26,alphaToCoverage:true,envMapIntensity:.22,
 });
 // Keep the stem texel opaque. Exterior leaf pixels use the tiled RGBA atlas.
 const photographed=canLoadCoastal();
 material.visible=!photographed;
 const ready=photographed?coastalTexture(T,'ginestre-vine-shoots.webp').then(map=>{
  material.map=map;
  material.visible=true;
  material.needsUpdate=true;
  return true;
 }).catch(()=>false):Promise.resolve(false);
 lightFoliage(T,material,{center:.52,spread:1.5,transmission:.36});
 return {geometry,material,ready};
}
