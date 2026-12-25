import {assembly} from '../port-industrial/geometry.mjs';

const wood=[0x8c765c,0x7f6b53,0xa58b6e,0x9d8268,0x71614c];
const clamp=x=>Math.max(0,Math.min(1,x));
const haze=(x,z)=>.54+.22*Math.sin(1.76*x+.77*z)+.13*Math.cos(2.68*z-.37*x)+.11*Math.cos(.49*x-.31*z);

export function soils(T,site,low,wet,map){
 const p=[],u=[],color=[],idx=[],step=low?1.15:.72;
 const mat=new T.MeshStandardMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,
  roughness:wet?.87:.97,polygonOffset:true,polygonOffsetFactor:-1,forceSinglePass:true});
 const mesh=new T.Mesh(new T.BufferGeometry(),mat);
 mesh.name='Fruita / irrigated orchard sod and worn loading-yard earth';
 const green=new T.Color(wet?0x575836:0x75744a),mown=new T.Color(wet?0x66614a:0x8c7c54),
  dirt=new T.Color(wet?0x745e4d:0xa98662),channel=new T.Color(wet?0x52493b:0x76654e),c=new T.Color();
 const minX=-35,maxX=15,minZ=-23,maxZ=30,N=Math.ceil((maxX-minX)/step),M=Math.ceil((maxZ-minZ)/step);
 for(let j=0;j<=M;j++)for(let i=0;i<=N;i++){
  const x=minX+(maxX-minX)*i/N,z=minZ+(maxZ-minZ)*j/M;
  const n=haze(x,z),edge=.42*Math.sin(z*.49)+.34*Math.sin(x*.71-z*.27);
  const orchard=clamp(Math.min(x+33,(-8.05+clamp(z/20)*5.2)-x,z+20.7,27.9-z)/3+edge*.26);
  const dry=clamp(1.05-((x-5.4)/11.6)**2-((z-2.5)/14.2)**2+edge*.26);
  const trackX=8.65-.034*z+.83*Math.cos(z*.24);
  const wheel=Math.min(Math.abs(x-trackX-.81),Math.abs(x-trackX+.81));
  const rubbed=Math.exp(-6.2*wheel*wheel)*clamp((z+15)/3)*clamp((13-z)/3);
  const ditch=(Math.abs(x+30.5+Math.sin(z*.175)*1.24)<1.0?1:0)*orchard;
  const mownRow=(.5+.5*Math.cos((x+13.4)*.98+z*.013))**3;
  const smear=clamp(.67*n+.19*mownRow+.10*dry);
  const rho=clamp(dry*.94+rubbed*.15);
  c.copy(green).lerp(mown,smear).lerp(dirt,rho).lerp(channel,ditch*.61+rubbed*.15);
  c.multiplyScalar(.81+n*.22);
  p.push(x,site.localGround(x,z)-site.sill+.064,z);
  u.push(x*.57,z*.57);
  color.push(c.r,c.g,c.b*.996,Math.max(orchard*.91,rho*.93)*(.91+.09*n));
 }
 for(let j=0;j<M;j++)for(let i=0;i<N;i++){
  const a=j*(N+1)+i,b=a+N+1;
  idx.push(a,b,a+1,a+1,b,b+1);
 }
 mesh.geometry.setAttribute('position',new T.Float32BufferAttribute(p,3));
 mesh.geometry.setAttribute('uv',new T.Float32BufferAttribute(u,2));
 mesh.geometry.setAttribute('color',new T.Float32BufferAttribute(color,4));mesh.geometry.setIndex(idx);
 mesh.geometry.computeVertexNormals();mesh.geometry.computeBoundingSphere();
 mesh.receiveShadow=true;
 if(map)mat.onBeforeCompile=shader=>{
  shader.uniforms.yardSoil={value:map};
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vYardUV;')
   .replace('#include <uv_vertex>','#include <uv_vertex>\nvYardUV=uv;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    uniform sampler2D yardSoil;varying vec2 vYardUV;`)
   .replace('#include <color_fragment>',`#include <color_fragment>
    vec3 yard=texture2D(yardSoil,vYardUV).rgb;
    diffuseColor.rgb*=mix(.72,1.33,smoothstep(.060,.260,dot(yard,vec3(.2126,.7152,.0722))));`);
 };
 return mesh;
}

export function fence(T,mat,site,low){
 const a=assembly(T,mat,{segments:low?5:7});
 const rail=(A,B,w,i)=>a.beam('timber',wood[i%wood.length],A,B,w,w*.74);
 const gy=(x,z)=>site.localGround(x,z)-site.sill;
 const ranges=[
  [[11.8,-18.6],[11.8,-6.8],5],[[11.8,-.9],[11.8,17.0],7],
  [[11.8,17],[-5.0,18.5],6],[[-10.5,19.0],[-32.6,18.0],7],[[-32.6,18],[-33.2,-17.1],9]
 ];
 for(const [s,e,count] of ranges){
  let previous;
  for(let j=0;j<=count;j++){
   const ratio=j/count;
   const x=s[0]+(e[0]-s[0])*ratio+Math.sin(j*4.41)*.12;
   const z=s[1]+(e[1]-s[1])*ratio;
   const y=gy(x,z), h=(j%3)*.062+.95;
   const p=[x,y,z];
   rail([x,y-.21,z],[x+Math.sin(j*7.4)*.086,y+h,z+.041],j===0?.168:.117,j);
   if(previous){
    rail([previous[0],previous[1]+.75,previous[2]],[x,y+.72+(j%3)*.026,z],.101,j+2);
    rail([previous[0],previous[1]+.36,previous[2]],[x,y+.40-(j%4)*.022,z],.110,j);
   }
   previous=p;
  }
 }
 // Keep the gate open inward and off the road. Distinct hinges, latch rail and
 // diagonal braces communicate the entrance from the moving camera.
 const from=[11.80,-.93],to=[8.07,.61],g0=gy(...from),g1=gy(...to),swing=Math.max(g0,g1);
 const A=(y)=>[from[0],swing+y,from[1]],B=(y)=>[to[0],swing+y,to[1]];
 for(const y of [.27,.55,.83])rail(A(y),B(y),.094,2);
 rail(A(.22),A(.89),.116,0);rail(B(.24),B(.88),.109,0);rail(A(.28),B(.83),.09,1);
 for(const y of [.30,.80])a.slab('iron',0x5d5040,A(y),[.242,.094,.16]);
 // Irrigation drop board on the downhill side, seated into the wash floor.
 const sx=-30.4,sz=-16.5,sy=gy(sx,sz);
 for(let i=0;i<4;i++){
  const y=sy-.14+i*.141;
  rail([sx-.63,y,sz],[sx+.67,y,sz],.144,i);
 }
 for(const off of [-.73,.73])rail([sx+off,sy-.22,sz],[sx+off,sy+.61,sz],.133,2);
 return a.finish('Fruita / valley split rail fencing, swing gate and floodgate');
}
