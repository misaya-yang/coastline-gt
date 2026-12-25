import {canLoadCoastal} from './coastal-scans.mjs';
import {portSheetTextures} from './region-light.mjs';
// Original set dressing in metres. Components share the site mesh.
// A folded steel roof has a different silhouette from an office tower even without texture maps.
function surface(T,finishMaterial=null) {
 const p=[],c=[],ix=[],a=[],sw=new T.Color();
 function poly(points,col,shade=1,type=0) {const k=p.length/3;sw.setHex(col).multiplyScalar(shade);
  for(const q of points){p.push(...q);c.push(sw.r,sw.g,sw.b);a.push(type);}
  for(let j=1;j<points.length-1;j++)ix.push(k,k+j,k+j+1);}
 function box(x,y,z,w,h,d,col,type=0){const X=w/2,Y=h/2,Z=d/2,dd=[[-X,-Y,-Z],[X,-Y,-Z],[X,-Y,Z],[-X,-Y,Z],[-X,Y,-Z],[X,Y,-Z],[X,Y,Z],[-X,Y,Z]].map(([a,b,q])=>[x+a,y+b,z+q]);for(const f of [[0,1,2,3],[7,6,5,4],[3,7,4,0],[1,5,6,2],[0,4,5,1],[2,6,7,3]])poly(f.map(i=>dd[i]),col,1,type);}
 function finish(parent,name){if(!ix.length)return;const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));if(finishMaterial)g.setAttribute('dockFinish',new T.Float32BufferAttribute(a,1));g.setIndex(ix);g.computeVertexNormals();g.computeBoundingSphere();const material=finishMaterial||new T.MeshStandardMaterial({vertexColors:true,roughness:.85,metalness:.07,side:T.DoubleSide});const o=new T.Mesh(g,material);o.name=name;o.receiveShadow=true;parent.add(o);return o;}
 return {poly,box,finish};
}

function transferCladding(T){
 const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.84,metalness:.06,side:T.DoubleSide,envMapIntensity:.69});
 let scanned=null;
 if(canLoadCoastal())portSheetTextures(T).then(maps=>{scanned=maps;m.needsUpdate=true;}).catch(()=>{});
 m.customProgramCacheKey=()=>scanned?'dock-wing-shell-scan':'dock-wing-shell-fallback';
 m.onBeforeCompile=s=>{
  if(scanned){s.uniforms.dockSheet={value:scanned[0]};s.uniforms.dockRelief={value:scanned[1]};}
  s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
attribute float dockFinish;
varying float vDockFinish;
varying vec3 vDockPosition,vDockNormal;`).replace('#include <begin_vertex>',`#include <begin_vertex>
vDockPosition=position;vDockNormal=normal;vDockFinish=dockFinish;`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
varying float vDockFinish;
varying vec3 vDockPosition,vDockNormal;
${scanned?'uniform sampler2D dockSheet,dockRelief;':''}`)
   .replace('#include <color_fragment>',`#include <color_fragment>
vec3 p=vDockPosition;
vec3 n=abs(normalize(vDockNormal));
vec2 dockUV=vec2(n.x>.7?p.z:p.x,n.y>.65?p.z:p.y)*.50;
float damp=1.-smoothstep(1.4,3.5,p.y);
float streak=sin(dockUV.x*7.5+.28*sin(dockUV.y*2.4))*.16+.84;
float seam=1.-smoothstep(.022,.042+fwidth(dockUV.x),abs(fract(dockUV.x*1.36+.5)-.5));
vec3 coat=vec3((.86+.17*streak)*(1.-.18*seam));
${scanned?`vec3 paint=texture2D(dockSheet,dockUV).rgb;
float grain=dot(paint,vec3(.25,.65,.10));
coat*=clamp(.63+1.03*grain,.71,1.15)*mix(vec3(1.),vec3(1.21,.98,.83),smoothstep(.12,.26,paint.r-paint.g));
`:''}
diffuseColor.rgb*=mix(vec3(.98-.14*damp),coat*(1.-.22*damp*streak),vDockFinish);`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
${scanned?'vec3 dockPacked=texture2D(dockRelief,dockUV).rgb;roughnessFactor=mix(roughnessFactor,.48+.46*dockPacked.b,vDockFinish);':''}`);
  if(scanned)s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
vec3 viewDx=dFdx(-vViewPosition),viewDy=dFdy(-vViewPosition);
vec2 uvDx=dFdx(dockUV),uvDy=dFdy(dockUV);
vec3 tt=cross(viewDy,normal)*uvDx.x+cross(normal,viewDx)*uvDy.x;
vec3 bb=cross(viewDy,normal)*uvDx.y+cross(normal,viewDx)*uvDy.y;
float strength=.43*vDockFinish*(1.-smoothstep(35.,127.,length(vViewPosition)));
vec2 relief=(dockPacked.rg*2.-1.)*strength*inversesqrt(max(.000001,max(dot(tt,tt),dot(bb,bb))));
normal=normalize(normal+tt*relief.x+bb*relief.y);`);
 };
 return m;
}

export function dockLofts(T,parent){
 const cells=new Map(),cladding=transferCladding(T),stats={sheds:0,monitors:0,sawtooths:0,draws:0,triangles:0};
 function add(x,y,z,w,d,variant){
  const k=Math.floor((z+50)/125);if(!cells.has(k))cells.set(k,surface(T,cladding));const {poly,box}=cells.get(k);
  const h=variant?6.0:7.3,B=(a,b,s,W,H,L,c,m=0)=>box(x+a,y+b,z+s,W,H,L,c,m),q=(vs,c,t)=>poly(vs.map(([a,b,s])=>[x+a,y+b,z+s]),c,t,1);stats.sheds++;
  const floor=.65,wall=variant?0xa48c70:0x7c7f77,sheet=variant?0x637776:0x7e8581,steel=0x434e50;
  // West elevations actually open onto the service yard: recessed charcoal doors,
  // brick piers and a sheltered landing instead of another window texture.
  B(0,.08,0,w,.95,d,0x716b61);B(.42,floor+h/2-.23,0,w-.84,h,d,wall,1);
  // A visible lower plinth and old roof drainage mark service elevations.
  for(const side of [-1,1]){
   B(0,.74,side*(d*.5+.022),w,.62,.09,0x776c60);
   B(w*.34,h*.52,side*(d*.5+.11),.12,h,.12,0x565d55);
  }
  const bays=variant?3:2;for(let j=0;j<bays;j++){const f=-d/2+(j+.5)*d/bays,W=d/bays*.66;
    B(-w/2+.39,2.57,f,.10,3.8,W,steel);B(-w/2+.30,2.55,f,.11,3.28,W-.49,0x67716e);
    for(let l=0;l<5;l++)B(-w/2+.23,1.15+l*.67,f,.042,.07,W-.49,0x4d5652);
    B(-w/2-.43,.49,f,1.45,.36,W+.20,0x918d81);B(-w/2-.57,4.63,f,2.19,.15,W+1.22,sheet);}
  const span=w*.5,top=floor+h-.23;
  if(!variant){stats.monitors++;for(const s of [-1,1])q([[0,top+.93,-d/2-.23],[s*(span+.20),top,-d/2-.23],[s*(span+.20),top,d/2+.23],[0,top+.93,d/2+.23]],sheet);
   const L=d*.67;B(0,top+.98,0,2.38,.76,L,0x527072);B(0,top+1.4,0,2.99,.14,L+.39,0x88958d);
   for(let a=-L/2+.4;a<L/2;a+=2.7){B(0,top+1.06,a,2.44,.60,.075,steel);}}
  else{stats.sawtooths++;for(let j=0;j<3;j++){const a=-d/2+j*d/3,b=a+d/3;
   q([[-span-.15,top,a],[span+.15,top,a],[span+.15,top+1.28,b],[-span-.15,top+1.28,b]],sheet);
   q([[-span,top,b],[-span,top+1.28,b],[span,top+1.28,b],[span,top,b]],0x769395);
   for(const si of [-1,1])q([[si*span,top,a],[si*span,top+1.28,b],[si*span,top,b]],wall);
   for(let a=-span+.58;a<span;a+=2.65)B(a,top+.60,b+.028,.075,1.19,.08,steel);}}
 }
 function finish(){for(const b of cells.values()){const o=b.finish(parent,'Meridian / tideworks transfer roofs');stats.draws++;stats.triangles+=o.geometry.index.count/3;}parent.userData.transferRoofs=stats;}
 return {add,finish};
}

// 6m Ligurian fishing boat drawn up for repairs; no high object between driver and sea.
// The frames vary in sheer, depth and girth, not a scaled closed cylinder.
export function installRimessa(T,parent,track,bed){
 const s=182,d=-17.4,foot=track.sample(s),ca=Math.cos(foot.yaw),sa=Math.sin(foot.yaw),x=foot.x+d*ca,z=foot.z-d*sa;
 const L=(a,b)=>[x+a*ca+b*sa,z-a*sa+b*ca],level=bed(x,z),b=surface(T),P=(a,h,v)=>[a,h,v];
 const rings=[[-3.36,.05,.63],[-2.98,.52,.49],[-2.18,.96,.23],[-1.14,1.13,.14],[.22,1.20,.11],[1.44,1.11,.18],[2.29,.87,.33],[2.88,.44,.52],[3.24,.055,.72]];
 const timber=0x9d8160,inside=0x897d65,boot=0x466c67;const root=(a,v)=>{const [X,Z]=L(a,v);return bed(X,Z)-level;};
 // Ordinary keel blocks and wedge chocks meet the terrain at each foot.
 for(const j of [-1.55,1.45]){const base=root(0,j)-.08; b.box(0,(base+.46)/2,j,1.87,.46-base,.36,0x6d6054);
  for(const e of [-1,1])b.box(e*.71,.60,j,.30,.32,.38,0x766957);}
 const frame=(r,side,i,inner=false)=>{const [v,w,sheer]=r,t=[.06,.52,.81,.99,1][i];
  return P(side*(Math.max(.012,w-(inner?.055:0))*t),[.41,.58,.86,1.20,1.29][i]+sheer*(i*.25+.09)+(inner?.024:0),v);};
 for(let j=1;j<rings.length;j++){const A=rings[j-1],D=rings[j];for(const side of [-1,1]){
  for(let k=0;k<4;k++)b.poly([frame(A,side,k),frame(D,side,k),frame(D,side,k+1),frame(A,side,k+1)],[boot,0x52746e,0xc3bca6,0x995e41][k]);
  for(let k=0;k<4;k++)b.poly([frame(A,side,k,true),frame(A,side,k+1,true),frame(D,side,k+1,true),frame(D,side,k,true)],k===3?timber:inside);
  b.poly([frame(A,side,4),frame(D,side,4),frame(D,side,4,true),frame(A,side,4,true)],0xb68d62);}}
 for(const [v,w] of [[-1.63,1.73],[.03,2.00],[1.62,1.73]])b.box(0,1.17,v,w,.11,.37,timber);
 // A drying trammel net, buoy corks and its free, irregular hem. Model ribbons
 // opaque instead of alpha cards: no sorting errors or full-screen overdraw.
 const A=-1.3,from=-4.25,to=4.0;for(const v of [from,to]){const base=root(A,v)-.07;b.box(A,(2.55+base)*.5,v,.12,2.55-base,.115,0x796e5c);}
 const mesh=(u,h)=>[A-.18*Math.sin(Math.PI*h)*Math.sin(Math.PI*u)+.048*Math.sin(13*u+2*h),2.37-.45*Math.sin(Math.PI*u)-h*(1.06+.12*Math.sin(8*u)),from+(to-from)*u];
 function strand(a,c,width,col,vertical){const dx=vertical?0:width,dy=vertical?width:0;b.poly([a,[a[0],a[1]+dx,a[2]+dy],[c[0],c[1]+dx,c[2]+dy],c],col);}
 for(let j=0;j<=15;j++){const u=j/15;for(let k=0;k<4;k++){const t=k/4;strand(mesh(u,t),mesh(u,(k+1)/4),.021,0x585d4b,true);}if(j<15){for(let k=0;k<5;k++)strand(mesh(u,k/4),mesh((j+1)/15,k/4),k===0?.043:.02,0x62694f,false);}
  if(j%3===0){const [a,h,v]=mesh(u,0);b.box(a,h+.06,v,.12,.13,.19,0xb19366);}}
 const o=b.finish(parent,'Ginestre / gozzo on keel blocks and net loft');o.rotation.y=foot.yaw;o.position.set(x,level,z);o.userData.station=s;return o;
}
