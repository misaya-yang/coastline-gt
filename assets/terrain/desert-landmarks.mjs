import {canLoadCoastal,coastalTexture,decodeCoastalGeometry} from './coastal-scans.mjs';
import {vergeStoneGeometry} from './arid-verge.mjs';

// Original Red Mesa sandstone fin. The opening follows a weak bed between
// two uneven abutments. Its cross section is connected throughout.
const profiles=[
 [-28.2,-3.7,-10.5,-3.1,6.1,-.8],
 [-24.9,2.3,-9.8,1.8,5.1,-.3],
 [-19.1,7.5,-9.2,5.0,3.7,.71],
 [-15.8,12.8,-8.0,8.7,2.85,.93],
 [-10.9,16.0,-5.3,10.4,2.24,1.02],
 [-4.9,17.1,-2.0,11.5,1.91,.77],
 [1.8,15.8,2.5,12.1,1.65,.41],
 [6.5,15.2,6.5,11.0,1.77,.10],
 [10.8,14.5,9.1,9.4,2.04,-.4],
 [14.8,11.9,10.7,7.4,2.8,-.63],
 [18.8,8.0,12.4,4.2,3.31,-.83],
 [22.7,3.1,13.6,1.9,4.65,-.71],
 [28.6,-3.9,13.8,-3.1,6.15,-.52],
];
const mix=(a,b,t)=>a+(b-a)*t;
function shapeAt(t,k){
 const i=Math.floor(t),u=t-i;
 const a=profiles[Math.max(0,i-1)][k],b=profiles[i][k];
 const c=profiles[Math.min(profiles.length-1,i+1)][k],d=profiles[Math.min(profiles.length-1,i+2)][k];
 return b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*b-a-3*c+d)));
}
export function makeSandstoneWindow(T,o,ground,material){
 const cos=Math.cos(o.yaw),sin=Math.sin(o.yaw);
 const earth=(x,z)=>ground(o.x+cos*x+sin*z,o.z-sin*x+cos*z)-o.y;
 const left=earth(-16,0),right=earth(18,0),p=[],u=[],c=[],ix=[];
 const faces=18,stations=(profiles.length-1)*4;
 const dark=new T.Color(0x644735),sand=new T.Color(0xb18b67),tone=new T.Color();
 function put(x,y,z){
  const layer=y+.072*x-.15*z+.31*Math.sin(x*.18+z*.36);
  const line=.5+.5*Math.sin(layer*2.9+.44*Math.sin(x*.7+z));
  const varnish=Math.max(0,Math.sin(.18*x-.57*z+.18*y))**6;
  const coloration=.68+.16*Math.sin(layer*1.18)+.13*Math.sin(x*.23+z*.47)-.29*line**6-.33*varnish;
  tone.copy(dark).lerp(sand,coloration).multiplyScalar(1+.06*Math.sin(x*.87+z*.31));
  p.push(x,y,z);u.push(x*.123+z*.241,y*.239+z*.041);c.push(tone.r,tone.g,tone.b);
 }
 for(let i=0;i<=stations;i++){
  const t=i/4, blend=i/stations;
  const [ax,ay,bx,by,width,lean]=Array.from({length:6},(_,k)=>shapeAt(t,k));
  // Follow the rendered hillside at both ends. Keep the softer interior
  // throat largely horizontal even where one sandstone buttress is taller.
  const yOffset=mix(left,right,blend)*(.46+.54*Math.abs(2*blend-1)**2);
  for(let j=0;j<faces;j++){
   const theta=j*2*Math.PI/faces;
   const radial=Math.cos(theta),depth=Math.sin(theta);
   const cross=(1-Math.sign(radial)*Math.abs(radial)**.64)/2;
   const edge=Math.sign(depth)*Math.abs(depth)**.49;
   const warp=.27*Math.sin(t*3.4+theta*4.1)+.30*Math.sin(t*1.14+theta*2.2);
   const x=mix(ax,bx,cross)+warp;
   const ledgeY=mix(ay,by,cross)+yOffset+.34*Math.sin(theta*3.0+.56*t)*Math.sin(Math.PI*blend);
   const fracturedBed=ledgeY+.067*x-.17*width*edge;
   const erosion=.45*Math.cos(fracturedBed*2.56+.24*Math.sin(t*1.9+theta))+.24*Math.cos(t*4.25-theta*2.3);
   const z=lean+(width+warp+erosion)*edge;
   const y=(i===0||i===stations)?Math.min(ledgeY,earth(x,z)-.62):ledgeY;
   put(x,y,z);
   if(i<stations){
    const a=i*faces+j,b=i*faces+(j+1)%faces;
    ix.push(a,b,a+faces,b,b+faces,a+faces);
   }
  }
 }
 // The sandstone solid continues below terrain at both caps.
 for(const row of [0,stations]){
  const base=row*faces;
  for(let j=1;j<faces-1;j++)if(row===0)ix.push(base,base+j+1,base+j);else ix.push(base,base+j,base+j+1);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('color',new T.Float32BufferAttribute(c,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(u,2));
 g.setIndex(ix);g.computeVertexNormals();g.computeBoundingSphere();
 const rock=new T.Mesh(g,material);
 rock.name='Red Mesa / bedded sandstone window';rock.rotation.y=o.yaw;rock.position.set(o.x,o.y,o.z);
 rock.castShadow=rock.receiveShadow=true;
 return rock;
}

// One original layout draws the existing Coast Land Rocks 02 scan at the fin's
// feet and downstream along the washes. Keep captured relief and UVs, retain a
// buried skirt, and tint each bed to fit the local sandstone.
export function installMesaTalus(T,parent,o,track,ground,datum,compact=false){
 const layers=[[],[]],mat=new T.MeshStandardMaterial({roughness:.95,metalness:0,envMapIntensity:.44});
 const cs=Math.cos(o.yaw),sn=Math.sin(o.yaw),tau=2*Math.PI;
 let seed=41807;const r=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const hues=[0x9d754f,0x805944,0xb5875c,0xa77853,0x675145,0x8d6449];
 const temp=new T.Object3D(),tone=new T.Color();
 function place(x,z,yaw,w,h,d,level,i,settlement=.19){
  if(datum.near(x,z).d<track.width+5.3+Math.hypot(w,d)*.5)return;
  const radius=Math.max(1,Math.min(4,w*.24));
  const gx=(ground(x+radius,z)-ground(x-radius,z))/(radius*2);
  const gz=(ground(x,z+radius)-ground(x,z-radius))/(radius*2);
  const turn=Math.cos(yaw),swing=Math.sin(yaw),clip=a=>Math.max(-.36,Math.min(.36,a));
  temp.position.set(x,ground(x,z)-h*settlement,z);
  temp.rotation.set(clip(-Math.atan(gx*swing+gz*turn)),yaw,clip(Math.atan(gx*turn-gz*swing)),'YXZ');
  temp.scale.set(w,h,d);temp.updateMatrix();
  layers[level].push([temp.matrix.clone(),tone.setHex(hues[i%hues.length]).clone()]);
 }
 const atWindow=(x,z)=>[o.x+cs*x+sn*z,o.z-sn*x+cs*z];
 // Asymmetric heel and near-face spurs. Transverse ledges step down from the
 // fin to the road. There is a loose apron under each heel and an open saddle.
 const toes=[
  [-22,-3,.94,19,7.6,13],[-27,-5,.6,13,5.2,13],[-31,-10,1.00,15,4.0,13],
  [-40,-13,.31,14,3.9,16],[19,-3,-.50,17,6.55,13],[26,-8,-.20,17,4.25,16],
  [34,-13,.39,12,3.6,14],[25,8,-.26,14,4.75,14],[-28,6,.70,17,5.3,13],
 ];
 for(const [i,[x,z,a,w,h,d]] of toes.entries())place(...atWindow(x,z),o.yaw+a,w,h,d,1,i);
 for(const side of [-1,1])for(let i=0;i<22;i++){
  const spread=5+i*.58,offset=side*(18+spread*.7)+(r()-.5)*12,z=-r()*spread*1.7-4;
  const size=1.2+(3.3+spread*.22)*r()**2;
  place(...atWindow(offset,z),o.yaw+r()*tau,size,.5+size*.38,size*(.6+.7*r()),0,i);
 }
 // A given wash has its own runout width and bedding orientation. Clear
 // straight stretches between them preserve the comparison with bare sand.
 const washes=[[.026,-1,38,6],[.072,1,48,9],[.151,1,35,7],[.219,-1,44,8],
  [.292,1,53,10],[.487,-1,42,7],[.647,1,51,9],[.737,-1,31,6],[.903,1,37,8]];
 for(const [f,side,long,band] of washes)for(let i=0;i<8;i++){
  const road=track.sample(f*track.length+(r()-.5)*long);
  const offset=side*(track.width+6+band*(.45+r()*1.65));
  const size=1.6+7.4*r()**1.9;
  place(road.x+Math.cos(road.yaw)*offset,road.z-Math.sin(road.yaw)*offset,road.yaw+(r()-.38)*1.4,
   size*(1+r()*.6),size*(.35+r()*.29),size*(.7+r()*.75),i<2?1:0,i);
 }
 // The switchback's resistant beds daylight as low shelves. Bury their
 // heels into the fan and stagger their strike and width so joints open
 // between exposures and downslope stone takes over at the margins.
 for(const [f,offset,w,h,d,angle,pigment] of [
  [.774,29,22,4.4,17,.19,1],[.784,38,27,5.9,24,.27,5],
  [.794,33,22,4.8,19,-.13,0],[.806,28,19,3.4,14,-.38,3]
 ]){
  const road=track.sample(f*track.length);
  place(road.x+Math.cos(road.yaw)*offset,road.z-Math.sin(road.yaw)*offset,road.yaw+angle,w,h,d,1,pigment,.28);
 }
 // Coherent slump block and ejected cobbles below the late switchback's
 // left slope. The old shallower clipped scan left disconnected triangles.
 for(const [s,offset,w,h,d,angle] of [[1827,19.85,5.3,2.05,3.85,-.48],[1831.8,20.9,4.6,1.60,3.45,.60],
   [1834.7,18.2,3.75,1.49,3.35,-.86],[1839,21.1,4.3,1.67,3.95,.23],[1838.4,16.8,2.15,.81,2.05,-.44]]){
  const road=track.sample(s);
  place(road.x+Math.cos(road.yaw)*offset,road.z-Math.sin(road.yaw)*offset,road.yaw+angle,w,h,d,1,3);
 }
 function normalize(g){
  g.computeBoundingBox();
  const dim=g.boundingBox.getSize(new T.Vector3()),mid=g.boundingBox.getCenter(new T.Vector3());
  g.translate(-mid.x,-mid.y,-mid.z);g.scale(1/dim.x,1/dim.y,1/dim.z);g.computeBoundingSphere();
  return g;
 }
 const fallback=[0,1].map(level=>normalize(vergeStoneGeometry(T,1+level,!!level)));
 const draws=layers.flatMap((items,kind)=>{
  const sectors=new Map();
  for(const item of items){
   const p=item[0].elements,key=Math.floor(p[12]/240)+':'+Math.floor(p[14]/240);
   if(!sectors.has(key))sectors.set(key,[]);
   sectors.get(key).push(item);
  }
  return [...sectors.values()].map(rows=>{
   const mesh=new T.InstancedMesh(fallback[kind],mat,rows.length);
   mesh.name=kind?'Red Mesa / scanned sandstone buttresses':'Red Mesa / scanned wash talus';
   mesh.receiveShadow=true;mesh.castShadow=!!kind;
   rows.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
   mesh.computeBoundingSphere();parent.add(mesh);return {mesh,kind};
  });
 });
 if(!canLoadCoastal())return Promise.resolve(false);
 const load=async tier=>{
  const url=tier?new URL('./coastal-shelf-hi.geo',import.meta.url):new URL('./coastal-shelf-lo.geo',import.meta.url);
  const res=await fetch(url,{signal:AbortSignal.timeout(18000)});
  if(!res.ok)throw Error('Mesa shelf scan HTTP '+res.status);
  return normalize(decodeCoastalGeometry(T,await res.arrayBuffer()));
 };
 return Promise.all([load(0),load(1),coastalTexture(T,'coastal-shelf-color.webp'),coastalTexture(T,'coastal-shelf-normal.webp',false)])
  .then(([low,high,map,normalMap])=>{
   mat.map=map;mat.normalMap=normalMap;mat.normalScale.setScalar(.65);
   mat.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
    vec3 capturedRock=texture2D(map,vMapUv).rgb;
    float mineralValue=dot(capturedRock,vec3(.21,.71,.08));
    diffuseColor.rgb*=clamp(.64+mineralValue*1.85,.61,1.33);
   #endif`);};
   mat.customProgramCacheKey=()=>'red-mesa-scan-sediment-contact';
   mat.needsUpdate=true;
   for(const {mesh,kind} of draws){mesh.geometry=kind?high:low;mesh.computeBoundingSphere();}
   for(const g of fallback)g.dispose();
   parent.userData.mesaTalusScan=true;
   if(ground.redCanyonReady)return import('./desert-survey/verge.mjs').then(({spreadScree})=>{
    spreadScree(T,parent,low,mat,ground,datum,track,compact);
    return true;
   });
   return true;
  }).catch(e=>{console.warn('Optional Red Mesa shelf scans unavailable',e);return false;});
}

export function buildMesaServiceShed({block,inst,local,ground},materials,origin){
 const {stone,iron,paint,timber}=materials,w=7.8,d=13.4,h=3.45;
 const yAt=(a,b)=>{const [x,,z]=local(origin,a,0,b);return ground(x,z);};
 const corners=[];
 for(const a of [-4,0,4])for(const b of [-6.8,0,6.8])corners.push(yAt(a,b));
 const sill=Math.max(...corners)+.065,low=Math.min(...corners)-.24;
 const o=[origin[0],sill,origin[2],origin[3]];
 const P=(name,mat,a,y,b,ww,hh,dd,c)=>block('Red Mesa pump shed / '+name,mat,o,a,y,b,ww,hh,dd,c);
 const face=yAt(-4.3,0)<yAt(4.3,0)?-1:1;
 P('embedded foundation',stone,0,(low-sill)/2,0,w+.18,sill-low,d+.16,0x8d7d66);
 P('concrete sill',stone,0,-.027,0,w+.26,.136,d+.23,0xa29a80);
 P('painted sheet walls',paint,0,h*.50,0,w,h,d,0x9f9780);
 for(const side of [-1,1]){
  const width=w/2+.40,angle=.145,y=h+.145*(w/2)-Math.tan(angle)*width/2;
  inst('Red Mesa pump shed / folded roof','box',iron,...local(o,side*width/2,y,0),width/Math.cos(angle),.113,d+.91,o[3],0x777264,0,-side*angle);
  P('deep eave',timber,side*width,h-.051,0,.095,.177,d+.91,0x5d5649);
 }
 inst('Red Mesa pump shed / closing gable','gable',paint,...local(o,0,h+.145*w/4,0),w,.145*w/2,d,o[3],0x9f9780);
 P('rimmed roof ridge',iron,0,h+.145*w/2+.06,0,.19,.10,d+.86,0x736e60);
 for(let j=0;j<27;j++){
  const b=-d*.5+.49+j*.479;
  if(Math.abs(b+2.64)<1.63||Math.abs(b-2.84)<.91)continue;
  P('standing metal seams',paint,face*(w*.5+.022),h*.50,b,.071,h*.973,.046,j%3?0x8b8370:0xb4a691);
 }
 const door=-2.64;
 P('rolled steel bay',iron,face*(w*.5+.061),1.47,door,.136,2.94,3.18,0x625f53);
 for(let y=.13;y<2.80;y+=.205)P('horizontal shutter slats',iron,face*(w*.5+.137),y,door,.049,.043,3.02,0x827d69);
 P('dirty workshop sash',iron,face*(w*.5+.079),1.98,2.86,.12,.83,1.64,0x676d65);
 for(const u of [-.28,.29])P('glazing division',timber,face*(w*.5+.153),1.98,2.86+u,.037,.79,.045,0x8f8771);
 P('header and loading canopy',iron,face*(w*.5+.58),3.06,door,1.25,.14,3.96,0x787464);
 const atFoot=face*(w*.5+.60);
 const apronGrade=Math.min(yAt(atFoot,door-1.6),yAt(atFoot,door+1.6));
 P('embedded door landing',stone,atFoot,(apronGrade-sill)/2,door,1.14,sill-apronGrade+.06,3.67,0x8d816b);
 for(const j of [-1,1]){
  const z=door+j*1.88,foot=yAt(face*4.74,z);
  P('dock guard posts',iron,face*4.74,foot-sill+.40,z,.14,.91,.14,0xb39251);
 }
 const x=face*(w*.5+.13),z=d*.5-.66,grade=yAt(x,z)-sill;
 P('utility downspout',iron,x,(h+grade)/2,z,.115,h-grade,.115,0x716b58);
}
