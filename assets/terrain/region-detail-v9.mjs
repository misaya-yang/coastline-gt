// Late-loaded three-region foreground layer. All bounds use world meters; no collision or physics modifications.
import {alderConifer,dressAlderNeedles} from './alder-conifers.mjs';
import {registerTrunks} from '../../src/world/solid-trunks.mjs';
import {forestHabitat,forestStemAllowed,forestStemIndex} from './forest-habitat.mjs';
import {canyonBody,canyonSections} from './canyon-country96.mjs';
import {mesaRubbleGeometry} from './arid-verge.mjs';
import {agaveRosetteGeometry} from './red-mesa-succulents.mjs';
import {canLoadCoastal,coastalTexture,decodeCoastalGeometry} from './coastal-scans.mjs';
import {brickWarehouseMasonry,warehouseWindows} from './port-facades.mjs';
import {registerEntryMaterials,registerEntryTextures} from '../lighting/launch-frame.mjs';
const TAU=2*Math.PI,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lcg=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
function bag(T){
 const p=[],n=[],c=[],uv=[],ix=[];const a=new T.Vector3(),b=new T.Vector3(),v=new T.Vector3(),swatch=new T.Color();
 function quad(A,B,C,D,color=0xffffff,U=[[0,0],[1,0],[1,1],[0,1]]){
  const vs=[A,B,C,D],j=p.length/3;a.fromArray(B).sub(v.fromArray(A));b.fromArray(C).sub(v.fromArray(A));a.cross(b).normalize();
  const shade=swatch.setHex(color);for(let i=0;i<4;i++){p.push(...vs[i]);n.push(a.x,a.y,a.z);c.push(shade.r,shade.g,shade.b);uv.push(...U[i]);}ix.push(j,j+1,j+2,j,j+2,j+3);
 }
 function tri(A,B,C,color=0xffffff,U=[[0,0],[1,0],[1,1]]){const j=p.length/3;a.fromArray(B).sub(v.fromArray(A));b.fromArray(C).sub(v.fromArray(A));a.cross(b).normalize();const q=swatch.setHex(color);for(let i=0;i<3;i++){p.push(...[A,B,C][i]);n.push(a.x,a.y,a.z);c.push(q.r,q.g,q.b);uv.push(...U[i]);}ix.push(j,j+1,j+2)}
 function done(){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeBoundingSphere();return g}
 return {quad,tri,done};
}
function atelier(T,id){
 const g={cube:new T.BoxGeometry(1,1,1),rod:new T.CylinderGeometry(.5,.5,1,8),drum:new T.CylinderGeometry(.5,.5,1,16),torus:new T.TorusGeometry(.5,.1,7,17)},mats={},tasks=[]; 
 for(const k of ['cube','rod']){const c=new Float32Array(g[k].attributes.position.count*3);c.fill(1);g[k].setAttribute('color',new T.Float32BufferAttribute(c,3));}
 const mat=(k,vals)=>mats[k]=new T.MeshStandardMaterial({name:id+' detail / '+k,roughness:.83,metalness:.04,...vals});
 mat('iron',{roughness:.58,metalness:.42});mat('mineral',{});mat('glass',{color:0x707f81,roughness:.21,metalness:.5,emissive:0x687a84,emissiveIntensity:.13});mat('rubber',{color:0x252629,roughness:.84});mat('lamp',{color:0xe9d7a7,emissive:0xffc77c,emissiveIntensity:.47});
 function img(k,path,params={},cfg={}){const m=mat(k,{vertexColors:true,...params});if(canLoadCoastal()){if(cfg.alpha)m.visible=false;tasks.push(coastalTexture(T,path,true,cfg.repeat).then(t=>{m.map=t;if(cfg.alpha){m.alphaTest=.32;m.visible=true;}if(cfg.emi){m.emissiveMap=t;m.emissive.setHex(0xaebbaa);m.emissiveIntensity=.105}m.needsUpdate=true;return true}).catch(()=>false));}return m}
 function pbr(m,stem,repeat=false,scale=.65){
  if(!canLoadCoastal())return;
  tasks.push(Promise.all([coastalTexture(T,'detail-v9/'+stem+'-normal.webp',false,repeat),coastalTexture(T,'detail-v9/'+stem+'-orm.webp',false,repeat)]).then(([n,orm])=>{m.normalMap=n;m.normalScale.setScalar(scale);m.roughnessMap=m.metalnessMap=orm;m.roughness=1;m.metalness=1;m.needsUpdate=true;return true;}).catch(()=>false));
 }
 return {g,mats,tasks,img,mat,pbr};
}
const white=0xffffff;
// The washed ledge scan contains disconnected fragments. A good fit at
// the pivot can leave a whole shard above a steeply falling bank. Keep
// the original scan, pitch, scale and instancing, settling it just far
// enough for every connected piece to reach the rendered triangles.
export function desertLedgeSeat(T,geometry,ground){
 const p=geometry.attributes.position,index=geometry.index.array;
 const root=Int32Array.from({length:p.count},(_,i)=>i);
 function find(i){
  while(root[i]!==i){root[i]=root[root[i]];i=root[i];}
  return i;
 }
 const seam=new Map();
 for(let i=0;i<p.count;i++){
  const key=p.getX(i)+'/'+p.getY(i)+'/'+p.getZ(i);
  if(seam.has(key))root[i]=seam.get(key);
  else seam.set(key,i);
 }
 for(let j=0;j<index.length;j+=3){
  const a=find(index[j]);
  root[find(index[j+1])]=root[find(index[j+2])]=a;
 }
 const groups=new Map();
 for(const i of new Set(index)){
  const id=find(i);
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(i);
 }
 const point=new T.Vector3();
 return matrix=>{
  let sink=0;
  for(const piece of groups.values()){
   let gap=Infinity;
   for(const i of piece){
    point.fromBufferAttribute(p,i).applyMatrix4(matrix);
    gap=Math.min(gap,point.y-ground(point.x,point.z));
    if(gap<0)break;
   }
   sink=Math.max(sink,gap+.035);
  }
  matrix.elements[13]-=sink;
 };
}
// The nominal regional height field and the final sampled triangles can diverge near steep cuts.
function terrainSurface(parent,fallback){
 // Local road cuts replace faces on the square grid. Its old vertices still
 // exist in the shared buffer, but no longer support the road-side deposits.
 if(fallback.rendered&&parent.children.some(o=>o.userData.forkCut))return fallback.rendered;
 const a=parent.children.find(o=>o.geometry?.attributes?.position&&/^(Harbour apron|Creek valley|Sedimentary benches)/.test(o.name))?.geometry.attributes.position;
 if(!a)return fallback;const n=Math.sqrt(a.count);if(!Number.isInteger(n)||n<3)return fallback;
 const axis=Array.from({length:n},(_,i)=>a.getX(i));if(axis[0]>=axis[1]||!axis.every((v,i)=>i===0||axis[i-1]<v))return fallback;
 const cell=x=>{let lo=0,hi=n-1;while(hi-lo>1){const m=(lo+hi)>>1;if(axis[m]<=x)lo=m;else hi=m;}return lo;};
 return (x,z)=>{const i=cell(x),j=cell(z),u=clamp((x-axis[i])/(axis[i+1]-axis[i]),0,1),v=clamp((z-axis[j])/(axis[j+1]-axis[j]),0,1),k=i+j*n,A=a.getY(k),B=a.getY(k+1),C=a.getY(k+n),D=a.getY(k+n+1);return u+v<=1?A+u*(B-A)+v*(C-A):D+(1-u)*(C-D)+(1-v)*(B-D);};
}
function paintBox(T,rect,detail=true){
 const bag_=bag(T),u=(a,b,c,d)=>[[a,d],[c,d],[c,b],[a,b]],toUV=(a,b,c,d)=>u((a+.4)/1024,1-(b+.4)/1024,(c-.4)/1024,1-(d-.4)/1024);
 const sides=toUV(...rect),top=detail?toUV(18,8,108,24):sides,end=detail?toUV(rect[0]+5,rect[1]+84,rect[0]+116,rect[1]+224):sides;
 const q=bag_.quad,h=.5; q([-h,-h,h],[h,-h,h],[h,h,h],[-h,h,h],white,end);q([h,-h,-h],[-h,-h,-h],[-h,h,-h],[h,h,-h],white,end);
 q([-h,-h,-h],[-h,-h,h],[-h,h,h],[-h,h,-h],white,sides);q([h,-h,h],[h,-h,-h],[h,h,-h],[h,h,h],white,sides);
 q([-h,h,h],[h,h,h],[h,h,-h],[-h,h,-h],white,top);q([-h,-h,-h],[h,-h,-h],[h,-h,h],[-h,-h,h],white,top);
 return bag_.done();
}
function rockShape(T,seed,mesa=false){
 const rnd=lcg(seed),b=bag(T),N=mesa?17:11,L=mesa?14:9,rads=Array.from({length:N},()=>.82+rnd()*.32),layers=[];let phase=rnd()*4;
 const shelves=mesa?[1.00,.88,.83,.84,.78,.80,.73,.72,.77,.67,.71,.71,.75,.68]:[1.04,1.01,.96,.98,.88,.86,.86,.85,.76];
 const ys=mesa?[-.065,.08,.18,.225,.31,.34,.47,.57,.60,.69,.77,.89,.93,1]:[-.13,.05,.15,.19,.42,.58,.69,.86,.96];
 const u0=rnd()*.79,v0=rnd()*.58;
 for(let j=0;j<L;j++){const ring=[];for(let k=0;k<N;k++){let a=TAU*k/N+phase+.055*Math.sin(k*4.21+seed*.1);const shelf=shelves[j],rr=shelf*rads[k]*(1+.048*Math.sin(2.4*k+j*.5+phase));let y=ys[j]+.020*Math.cos(a)*j/(L-1)+.022*Math.cos(a*3+j*.25);ring.push([.5*rr*Math.cos(a)+.027*j/L,y,.5*rr*Math.sin(a)+.058*Math.sin(ys[j]*1.9)]);}layers.push(ring)}
 for(let j=0;j<L-1;j++)for(let k=0;k<N;k++){
  const a=layers[j][k],c=layers[j][(k+1)%N],d=layers[j+1][(k+1)%N],e=layers[j+1][k];
  const col=(mesa?[0xd8c5ae,0xe6d8bf,0xf4e9d1,0xd1b89f,0xe9d2b4,0xebdbc4]:[0xcbd1b0,0xe1dec6,0xd5d6b9,0xd7cdb0,0xbdc1ac])[j%(mesa?6:5)],u=k/N*2.68+u0,u1=(k+1)/N*2.68+u0,h=ys[j]*1.47+v0,h1=ys[j+1]*1.47+v0;
  b.quad(a,e,d,c,col,[[u,h],[u,h1],[u1,h1],[u1,h]]);
 }
 const ring=layers.at(-1);for(let k=0;k<N;k++)b.tri([.018,1.0,.02],ring[(k+1)%N],ring[k],mesa?0xf2debc:0xc3c5a5,[[.58,.55],[ring[(k+1)%N][0]+.45,ring[(k+1)%N][2]+.45],[ring[k][0]+.45,ring[k][2]+.45]]);
 return b.done();
}
// In wet sandstone, joints break rectangular blocks into tapering spurs. Each bench has
// its own eroded toe and bedding; adjoining blocks overlap as an exposed cliff wall,
// rather than a procession of identical conical towers. Units normalize to 1 m here.
function scarpShape(T,seed){
 const smoothstepCap=v=>{const z=clamp((v-.49)/.51,0,1);return z*z*(3-2*z);};
 const r=lcg(seed),b=bag(T),N=20,L=11,step=TAU/N;
 const thick=Array.from({length:L-1},()=>.62+.70*r()),total=thick.reduce((a,x)=>a+x,0),bounds=[-.075];let h=0;for(const t of thick){h+=t/total;bounds.push(h);}
 const offset=Array.from({length:N},()=>.83+r()*.31),round=.55+.17*r(),lean=(r()-.5)*.26;
 const shoulder=Array.from({length:L},(_,j)=>.97-.22*j/(L-1)+(j>1&&j<L-2?(r()-.55)*.13:0));
 const yaw=r()*.50,cliff=Array.from({length:N},(_,k)=>{const a=step*k+yaw;return {a,h:.052*Math.sin(2*a+yaw)+.038*Math.cos(3*a-yaw)+.045*(r()-.5),crease:r()> .67?.15+r()*.16:0};});
 const ridgeA=r()*TAU,notch=r()*TAU,taper=.12+r()*.11;const spanW=r()*.12+.09,shade=Array.from({length:L},()=>.95+.05*r()),rings=[];
 for(let j=0;j<L;j++){
  const zz=bounds[j],ring=[];for(let k=0;k<N;k++){const A=cliff[k],a=A.a,cap=Math.max(0,zz),saddle=.082*Math.cos(a-ridgeA)+.049*Math.cos(a*2.0+ridgeA)-.176*Math.exp(-Math.pow((1-Math.cos(a-notch))/.21,2)),y=zz+A.h*(.35+.65*Math.min(1,3*cap))+saddle*cap*cap+.020*Math.sin(a*3+zz*2.1);
   const sharp=shoulder[j]*offset[k]*(1-A.crease*(.61+.39*Math.sin(zz*8+a))+spanW*Math.max(0,.37-zz)/.37)*(1+.037*Math.sin(a*2.1+zz*2.7)-taper*(.65-.35*Math.cos(3.*a+ridgeA))*smoothstepCap(zz)),
   x=.5*Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**round*sharp+lean*zz,z=.5*Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**round*sharp+.05*Math.sin(zz*3.2+.4);
   ring.push([x,y,z]);}rings.push(ring);
 }
 const w=1.73+r()*.79,uvs=(u,v)=>[u,v*.89+.12];
 for(let j=0;j<L-1;j++)for(let k=0;k<N;k++){
  const k1=(k+1)%N,A=rings[j][k],B=rings[j+1][k],C=rings[j+1][k1],D=rings[j][k1],color=new T.Color().setRGB(shade[j],shade[j]*.987,shade[j]*.961).getHex(),uv=[uvs(k/N*w,A[1]),uvs(k/N*w,B[1]),uvs((k+1)/N*w,C[1]),uvs((k+1)/N*w,D[1])];
  b.quad(A,B,C,D,color,uv);
 }
 const top=rings[L-1];for(let k=0;k<N;k++){const next=top[(k+1)%N],cur=top[k];b.tri([lean,1.020,.08*Math.sin(ridgeA)],next,cur,0xf8efdc,[[.5,.5],[.5+next[0],.5+next[2]],[.5+cur[0],.5+cur[2]]]);}return b.done();
}
function fern(T,seed){const r=lcg(seed),b=bag(T);for(let f=0;f<8;f++){const a=TAU*(f/8+r()*.035),l=.25+.31*r(),h=.24+r()*.52;const p=(t,side,dY=0)=>[l*t*Math.cos(a)-side*Math.sin(a),h*(1.66*t-.91*t*t)+dY,l*t*Math.sin(a)+side*Math.cos(a)];
 for(let j=0;j<6;j++){const t=(j+1)/7.5,w=l*.265*Math.sin(Math.PI*t),col=[0x506840,0x637c49,0x6c895b][(j+f)%3];for(const side of [-1,1])b.tri(p(t-.09,0),p(t+.19,side*w,-.040),p(t+.065,0,.005),col);}
 }return b.done()}
export function installRegionDetails(T,parent,{id,track,groundY,datum,landmarks={},alderCanopy=false,bond=null}){
 const G=new T.Group();G.name='Close environment / '+id;const stats={id,sites:[],draws:0,instances:0,triangles:0,maxVisibleDraws:0,maxVisibleTriangles:0,failedPlacement:0};
 if(!['city','forest','desert'].includes(id))return{group:G,stats,ready:Promise.resolve(),update(){}};
 const redCanyonReady=id==='desert'&&groundY.redCanyonReady;
 groundY=terrainSurface(parent,groundY);parent.add(G);const {g,mats,tasks,img,mat,pbr}=atelier(T,id),rng=lcg(({city:78612,forest:26755,desert:45912})[id]),rp=(a,b)=>a+(b-a)*rng(),choice=a=>a[Math.floor(rng()*a.length)];
 const groveLods=new Map(),zones=[],bins=new Map(),Y=new T.Vector3(0,1,0),o=new T.Object3D(),v=new T.Vector3(),q=new T.Quaternion(),C=new T.Color(),last=new T.Vector3(Infinity,Infinity,Infinity);
 function site(label,s,d,r,rng=400){const p=track.sample(s);for(let j=0;j<15;j++){let dis=d+Math.sign(d)*j*2.7;const x=p.x+Math.cos(p.yaw)*dis,z=p.z-Math.sin(p.yaw)*dis;if(datum.near(x,z).d<r+track.width+1.55)continue;const y=groundY(x,z),o={label,x,y,z,yaw:p.yaw,sgn:Math.sign(dis),s,r,range:rng};zones.push(o);stats.sites.push(label);if(r>3)landmarks['v93-'+label]={x,y,z,s,radius:r,setback:datum.near(x,z).d};return o}
 stats.failedPlacement++;return null}
 function zone(label,s,range=180){const p=track.sample(s),o={label,x:p.x,y:p.y,z:p.z,yaw:p.yaw,range,r:0};zones.push(o);stats.sites.push(label);return o}
 const pos=(a,x,y,z)=>[a.x+x*Math.cos(a.yaw)+z*Math.sin(a.yaw),a.y+y,a.z-x*Math.sin(a.yaw)+z*Math.cos(a.yaw)];
 function at(o,s,d,angle=0,clear=2.2){const p=track.sample(s),x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;if(datum.near(x,z).d<track.width+1.42+clear)return null;return{...o,x,y:groundY(x,z),z,yaw:p.yaw+angle}}
 function put(a,key,ma,loc,dim,tint=white,rot=null,cat=''){if(!a)return;const bucket=a.label+'|'+key+'|'+ma;let bin=bins.get(bucket);if(!bin){bin={a,geo:g[key],m:mats[ma],key,cat,rows:[]};bins.set(bucket,bin)}o.position.fromArray(pos(a,...loc));if(rot?.isQuaternion)o.quaternion.copy(rot);else o.rotation.set(rot?.[0]||0,a.yaw+(rot?.[1]||0),rot?.[2]||0,'YXZ');o.scale.fromArray(dim);o.updateMatrix();C.setHex(tint);bin.rows.push([o.matrix.clone(),C.clone()])}
 function beam(a,A,B,w,tint=0x6b6963,ma='iron',key='cube',depth=w){if(!a)return;let U=pos(a,...A),V=pos(a,...B);v.set(V[0]-U[0],V[1]-U[1],V[2]-U[2]);let l=v.length();if(l<.01)return;q.setFromUnitVectors(Y,v.multiplyScalar(1/l));put(a,key,ma,A.map((x,i)=>(x+B[i])*.5),[w,l,depth],tint,q)}
 function body(a,loc,size,tin,ma='iron',rot=null){put(a,'cube',ma,loc,size,tin,rot)}
 // Do not turn optional scene dressing into a new cold-start hitch. The driver-facing
 // road/rivals can stay active between work slices; deterministic offline testing drains synchronously.
 const live=typeof window!=='undefined'&&window===globalThis&&typeof performance!=='undefined';
 const nextSlice=()=>new Promise(r=>{if(typeof requestIdleCallback==='function')requestIdleCallback(()=>r(),{timeout:80});else setTimeout(r,0);});
 const choices=()=>id==='city'?city():id==='forest'?forest():desert();
 function* build(){yield* choices();let k=0;for(const b of bins.values()){bake(b);if(++k%3===0)yield;}}
 const onFrame=old=>{if(!live)return false;return performance.now()-old>6;};
 const gen=build();
 function bake(b){
  if(groveLods.has(b.key))b.lod=groveLods.get(b.key);
  const mesh=new T.InstancedMesh(b.geo,b.m,b.rows.length);mesh.name=id+' / '+b.a.label+' / '+b.key;mesh.userData.detailBatch=true;b.rows.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)});mesh.computeBoundingSphere();mesh.castShadow=false;mesh.receiveShadow=!b.m.isMeshBasicMaterial;
  if(Number.isFinite(last.x)){const V=mesh.boundingSphere,L=b.a.range+Math.min(55,V.radius*.38);mesh.visible=(V.center.x-last.x)**2+(V.center.z-last.z)**2<L*L;}
  if(b.lod&&b.m===mats.bark)registerTrunks(mesh,null,b.lod.hi);
  if(b.a.label==='South Exchange truck marshalling'&&b.m===mats.rubber&&b.key==='drum')mesh.userData.axlesPerVehicle=4;
  G.add(mesh);b.mesh=mesh;b.tris=(b.geo.index?.count||b.geo.attributes.position.count)*b.rows.length/3;stats.draws++;stats.instances+=b.rows.length;stats.triangles+=b.tris;
 }
 let coreReady;
 if(!live){for(const x of gen){}coreReady=Promise.resolve();}
 else coreReady=(async()=>{await nextSlice();let t=performance.now();for(const x of gen){if(onFrame(t)){await nextSlice();t=performance.now();}}})();
 const ready=coreReady.then(async()=>{
  if(id!=='city'&&canLoadCoastal())tasks.push(installedScans().catch(()=>{stats.scanStatus='optional capture failed; authored detail retained';}));
  await Promise.all(tasks);if(Number.isFinite(last.x)){const p=last.clone();last.set(Infinity,Infinity,Infinity);update(0,{position:p});}return stats;
 });
 function update(_t,camera){const p=camera?.position;if(!p||last.distanceToSquared(p)<36)return;last.copy(p);
  if(bond?.parent)bond.visible=(bond.position.x-p.x)**2+(bond.position.z-p.z)**2<330**2;
  let draws=0,tris=0;for(const b of bins.values()){if(!b.mesh)continue;const v=b.mesh.boundingSphere;const max=b.a.range+Math.min(55,v.radius*.38),d2=(v.center.x-p.x)**2+(v.center.z-p.z)**2;b.mesh.visible=d2<max**2;if(b.mesh.visible){if(b.lod){const high=d2<Math.pow((b.geo===b.lod.hi?72:58)+Math.min(17,v.radius*.20),2),chosen=high?b.lod.hi:b.lod.lo;if(b.geo!==chosen){b.geo=b.mesh.geometry=chosen;b.tris=chosen.index.count/3*b.mesh.count;}}draws++;tris+=b.tris}}stats.maxVisibleDraws=Math.max(stats.maxVisibleDraws,draws);stats.maxVisibleTriangles=Math.max(stats.maxVisibleTriangles,tris);}
 const start=track.sample(0);update(0,{position:new T.Vector3(start.x,start.y,start.z)});return {group:G,stats,ready,update};
 // An independent source capture layer. Its geometry is genuine CC0 photogrammetry, not a material painted on synthetic stones.
 async function installedScans(){
  const grab=async n=>{const response=await fetch(new URL(n+'.geo',import.meta.url),{signal:AbortSignal.timeout(18000)});if(!response.ok)throw Error(n);return decodeCoastalGeometry(T,await response.arrayBuffer());};
  const [ledge,leaf,stoneColor,stoneNormal,blade]=await Promise.all([grab('coastal-shelf-lo'),grab('grass-tall'),coastalTexture(T,'coastal-shelf-color.webp',true),coastalTexture(T,'coastal-shelf-normal.webp',false),coastalTexture(T,'verge-grass.webp',true)]);
  registerEntryTextures(track,[stoneColor,stoneNormal,blade]);
  g['159t surveyed ledge']=ledge;g['310t scanned tuft']=leaf;
  const rock=mat('surveyed wash',{map:stoneColor,normalMap:stoneNormal,roughness:.95,normalScale:new T.Vector2(.72,.72)});
  mat('surveyed meadow',{map:blade,alphaTest:.33,side:T.DoubleSide,roughness:.94,forceSinglePass:true});
  const rnd=lcg(id==='desert'?915013:101733),R=(a,b)=>a+(b-a)*rnd(),cells=15,step=track.length/cells,mesh0=new Set(bins.values());
  let nRock=0,nGrass=0,maxAnt=0;const tilted=new T.Quaternion(),rot=new T.Quaternion(),normal=new T.Vector3(),up=new T.Vector3(0,1,0);
  function conform(a){const slope=.58;normal.set(-(groundY(a.x+slope,a.z)-groundY(a.x-slope,a.z))/(slope*2),1,-(groundY(a.x,a.z+slope)-groundY(a.x,a.z-slope))/(slope*2)).normalize();return tilted.setFromUnitVectors(up,normal).multiply(rot.setFromAxisAngle(up,a.yaw));}
  let sliceAt=live?performance.now():0;for(let k=0;k<cells;k++){if(onFrame(sliceAt)){await nextSlice();sliceAt=performance.now();}
   const o=zone('Surveyed road-edge shelves '+k,(k+.5)*step,104),a0=zone('28 m '+(id==='desert'?'dry bunchgrass':'forest grass')+' belt '+k,(k+.5)*step,57);
   for(let j=0;j<7;j++){const s=(k+rnd())*step,sign=rnd()<.5?-1:1,sz=R(.35,1.21),lat=track.width+R(5.0,19.0),a=at(o,s,sign*lat,R(-1.4,1.4),5.68*sz);if(!a||!surveyUsable(a,3))continue;
    if(id==='desert'&&sign>0&&s>1797&&s<1869)continue; // This apron uses the high-resolution wash boulders.
    const tint=id==='desert'?choice([0xf1b789,0xeeb992,0xdda786]):choice([0xbcc4a4,0xc1d2aa,0xc1cbb4]);
    put(a,'159t surveyed ledge','surveyed wash',[0,-sz*.10,0],[sz*.91,sz*(id==='desert'?1.17:1.05),sz],tint,conform(a));nRock++;}
   // Four bands of offsets up to 28m from the road edge, denser nearer the road and creek; desert patch frequency reduced.
   for(let j=0;j<(id==='desert'?9:14);j++){
    const s=(k+(j+rnd())/(id==='desert'?9:14))*step,side=rnd()<.5?1:-1,
    lat=track.width+(.18+.82*(j%4)/3)*R(j%4===3?25:9.5,28.3),cluster=1+(j%3),size=R(1.6,3.7)*(id==='desert'?.77:1);
    for(let n=0;n<cluster;n++){const dx=side*(lat+R(-.55,.55));const a=at(a0,s+R(-1.6,1.6),dx,R(0,TAU),.68);
     if(!a||!surveyUsable(a,.6))continue;const tint=id==='desert'?choice([0xcaab7e,0xd3bf8b,0xb3a27a]):choice([0xbccaab,0xb5c68d,0x9eaf87]);
     put(a,'310t scanned tuft','surveyed meadow',[0,-.013,0],[size*1.36,size,size*1.47],tint,conform(a));nGrass++;maxAnt=Math.max(maxAnt,Math.abs(dx)-track.width);}}
  }
  const seat=id==='desert'?desertLedgeSeat(T,ledge,groundY):null;
  for(const b of bins.values())if(!mesh0.has(b)){
   if(seat&&b.geo===ledge)for(const [matrix] of b.rows)seat(matrix);
   bake(b);if(onFrame(sliceAt)){await nextSlice();sliceAt=performance.now();}
  }
  stats.scannedLedges=nRock;stats.scannedGrassTufts=nGrass;stats.grassBeltWidth=+maxAnt.toFixed(1);stats.scanStatus='source geometry and PBR ready';
  if(Number.isFinite(last.x)){const x=last.clone();last.set(Infinity,Infinity,Infinity);update(0,{position:x});}
  function surveyUsable(a,margin){return id!=='forest'||(Math.abs(a.z-(24*Math.sin(a.x*.0107)-27*Math.sin(a.x*.0041)+28))>5+margin&&(!landmarks.sawmill||Math.hypot(a.x-landmarks.sawmill.x,a.z-landmarks.sawmill.z)>13.0+margin));}
 }
 function* city(){
  const iron=img('harbor','detail-v9/harbor-atlas.webp',{roughness:.72,metalness:.16});pbr(iron,'harbor',false,.62);
  // Keep machinery and raw concrete on separate surfaces; rust cubicles receive an actual roughness/normal pair.
  const metal=img('patina','regions/city2-albedo.webp',{roughness:.74,metalness:.31,vertexColors:false},{repeat:true});if(canLoadCoastal())tasks.push(coastalTexture(T,'regions/city2-relief.webp',false,true).then(t=>{metal.normalMap=t;metal.normalScale.set(.44,.44);metal.needsUpdate=true;}).catch(()=>false));
  // This particular concrete scan is orange in its source lighting. Grain silos are
  // dull zinc/grey concrete, not ochre rods; retain pits and brown mineral variation.
  const siloMat=img('quay','regions/city-albedo.webp',{roughness:.86,metalness:.03,vertexColors:false},{repeat:true});
  siloMat.customProgramCacheKey=()=>'meridian-grain-silo-mineral-r1';siloMat.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
   vec3 captured=texture2D(map,vMapUv).rgb;float y=dot(captured,vec3(.2126,.7152,.0722));vec3 mineral=mix(captured,vec3(y*.99,y*1.015,y*1.009),.86);diffuseColor.rgb*=mineral;
   #endif`);};
  g.boxes=[0,1,2,3].map(k=>{const key='ISO side markings '+k,x=(k%2)*512,y=Math.floor(k/2)*256;g[key]=paintBox(T,[x,y,x+512,y+256]);return key});
  g.brick=paintBox(T,[0,512,512,1024],false);g.sign=paintBox(T,[512,512,1024,1024],false);
  function freight(a,x,y,z,k,angle=0,detail=true){if(!a)return;const w=2.45,h=2.59,len=k%2?6.07:12.14;put(a,g.boxes[k],'harbor',[x,y+h/2,z],[w,h,len],0xf9f2eb,[0,angle,0]);if(!detail||angle!==0)return;
   // Door pair split, locking rods, latches and structural edge casting, geometry at the distance where it is actually visible.
   for(const side of [-1,1]){
    const face=z+side*(len/2+.025);body(a,[x,y+h*.50,face],[.035,h*.95,.042],0x3e4440);
    for(const xx of [-.83,-.34,.34,.83]){body(a,[x+xx,y+h*.50,face+side*.031],[.053,h*.90,.047],0xa2a298);body(a,[x+xx+.09,y+.92,face+side*.068],[.21,.044,.050],0x79786c)}
   }
   for(const xx of [-1.224,1.224]){for(const yy of [.10,2.49])body(a,[x+xx,y+yy,z],[.079,.085,len],0x817d6e)}
  }
  // Cover street-level empty lots along the starting wharf side opposite the water. Buildings have meter-sized bays,
  // inset warm industrial glazing, real steel canopies with undertruss, sawtooth monitor roofs and a clerestory.
  const quaycolor=[0x8f634c,0x576e76,0x668077,0x9b926f];
  // Telescoping container-ship crane articulations are anchored to each existing waterside portal.
  // World positions match the three static native gantries; no duplicate legs or substitute on-road collider.
  for(const [i,z] of [-90,68,206].entries()){
   yield;const a={label:'Quay crane revolving hoist '+i,x:-301,y:0,z,yaw:0,range:360};stats.sites.push(a.label);
   for(const side of [-1,1]){
    const zz=side*5.6;beam(a,[6.95,24,zz],[-2.6,40,zz*.78],.67,0xc79464,'patina');beam(a,[-2.6,40,zz*.78],[-15,24,zz],.52,0xb47d50,'patina');
    beam(a,[-2.5,40.15,zz*.78],[24.1,25.6,zz],.106,0x786955,'iron','rod');beam(a,[-2.5,40.15,zz*.78],[-23.7,25.6,zz],.10,0x786955,'iron','rod');
    for(let j=-13;j<=20;j+=2.45){beam(a,[j,26.2,zz],[j,26.92,zz],.065,0xb19872);beam(a,[j,26.92,zz],[j+2.42,26.92,zz],.054,0xb5a488);}
    body(a,[-2.9,25.91,zz],[33.4,.18,.65],0x876d50,'patina');
    beam(a,[-3.1,39.45,-4.37],[-3.1,39.45,4.37],.42,0xb99269,'patina');
    for(const bx of [-13.8,11.6]){put(a,'drum','iron',[bx,23.8,zz],[.78,.27,.78],0x635d53,[Math.PI/2,0,0]);}
   }
   body(a,[-7.1,27.55,0],[8.3,3.43,9.2],0xb4906d,'patina');body(a,[-7.1,29.24,0],[8.8,.21,9.74],0xb09d84);
   body(a,[13.7,23.83,6.44],[2.47,2.12,1.59],0x6d898a,'glass');for(const side of [-1,1])beam(a,[14.76,22.43,5.47+side*.57],[14.76,25.0,5.47+side*.57],.11,0xb88e60);
   for(let q=0;q<6;q++)body(a,[-4.85,27.64,(q-2.5)*.99],[.16,1.40,.15],0x56584f);
   body(a,[-14,7.92,0],[2.49,.32,9.3],0xba9165,'patina');
  }
  const fac=site('Cold storage and rail canopy',51,27,17,330);
  yield;if(fac){const S=-fac.sgn;
   // Weathered service lane and apron markings. Inlaid strips sit above the shared triangular ground, not through the carriageway.
   for(let j=-15;j<17;j+=3.3){const [x,,z]=pos(fac,S*9.1,0,j),y=groundY(x,z)-fac.y+.028;
    body(fac,[S*9.1,y,j],[.09,.027,2.1],0xb08b5d,'mineral');
    body(fac,[S*9.93,y+.008,j],[.54,.017,.25],0x474b47,'mineral');
   }
   if(bond&&S===-1){
    bond.position.set(fac.x,fac.y,fac.z);
    bond.rotation.y=fac.yaw;
    G.add(bond);
   }else basicRailDepot(fac,S);
  }
  function basicRailDepot(fac,S){
   body(fac,[0,-.09,0],[11.2,.70,34],0x969182,'mineral');
   g['warehouse aperture masonry']=brickWarehouseMasonry(T,S);
   put(fac,'warehouse aperture masonry','harbor',[0,0,0],[1,1,1],white);
   for(const k of [-1,0,1]){
    const z=k*10.7;
    // One modest depot sign, with two distinct functional bays either side.
    if(k===0)put(fac,'sign','harbor',[S*5.122,5.55,z],[.07,.81,3.06],0xddd6bd);
    else{
     const top=k<0?5.77:5.47, width=k<0?2.22:1.74;
     body(fac,[S*5.12,top,z],[.11,.66,width],0x505955,'iron');
     for(let j=-2;j<=2;j++)body(fac,[S*5.18,top+j*.10,z],[.08,.032,width-.14],0x7b8072,'iron');
    }
    // Staggered sawtooth roof, raked radiance and glazed high edge; no blank carton roofline.
    body(fac,[-.15,7.39,z],[10.92,.24,10.9],0x73847e,'iron',[0,0,-.137]);body(fac,[-4.92,7.64,z],[.26,1.51,10.65],0xb1beb8,'glass');
    for(const end of [-5,0,5]){beam(fac,[-5.03,8.04,z+end],[4.98,6.65,z+end],.14,0x4f645f);body(fac,[-5.03,7.52,z+end],[.19,1.38,.18],0x53635e)}
    // The old shutters move behind the 42 cm masonry reveal. The middle bay has a clear loading opening.
    const shutter=[0x55635e,0x56666b,0x817c67][k+1];
    const doorBase=k===0?1.64:.225,doorTop=3.53;
    body(fac,[S*4.77,(doorBase+doorTop)/2,z],[.10,doorTop-doorBase,4.47],shutter,'iron');
    for(let h=doorBase+.12;h<doorTop;h+=.27)body(fac,[S*4.829,h,z],[.036,.032,4.37],0x899897);
    if(k===0){
      body(fac,[S*2.91,.92,z],[.14,1.57,4.49],0x353c37,'iron');
      body(fac,[S*3.96,.205,z],[2.22,.125,4.48],0x746e60,'mineral');
      body(fac,[S*3.62,.56,z-.85],[.83,.67,1.18],0x9b8565,'iron');
      body(fac,[S*3.34,.65,z+.54],[.75,.84,1.12],0x886f50,'iron');
    }
    body(fac,[S*5.21,3.69,z],[.33,.22,4.96],0xa4a293,'iron');
    for(const ss of [-2.42,2.42])body(fac,[S*5.31,.91,z+ss],[.29,.72,.23],0x353f43);
    for(const {u,y,w,h,bars} of warehouseWindows[k+1]){
      const behind=S*4.71;
      body(fac,[behind,y,z+u],[.11,h-.08,w-.084],0x374343,'iron');
      body(fac,[S*4.77,y,z+u],[.047,h-.19,w-.18],k===0?0xa49378:0x85938f,'glass');
      for(let j=1;j<=bars;j++)body(fac,[S*4.81,y,z+u+w*(j/(bars+1)-.5)],[.052,h-.10,.046],0x61665e);
      for(const j of [-.17,.19])body(fac,[S*4.81,y+j*h,z+u],[.052,.043,w-.09],0x61665e);
      body(fac,[S*5.04,y-h*.5-.024,z+u],[.52,.104,w+.16],0xaba69a,'mineral');
      body(fac,[S*5.116,y+h*.5+.079,z+u],[.047,.157,w+.16],0x908574,'mineral');
    }
   }
   body(fac,[S*6.86,3.86,-.7],[3.99,.16,32.6],0x68706c,'iron',[0,0,-S*.072]);
   for(const z of [-15,-9,-3,3,9,15]){beam(fac,[S*5.2,2.9,z],[S*8.65,3.68,z],.105,0x574a3f);beam(fac,[S*5.18,4.37,z],[S*8.62,3.72,z],.075,0x867763);body(fac,[S*7.95,3.64,z],[.38,.09,.62],0xf0d9aa,'lamp');}
   // Metal intake cowls, downpipes and dock ramp rails.
   for(const z of [-14,-4,10]){put(fac,'drum','iron',[1.05,7.64,z],[1.13,1.64,1.13],0x9d9d8f);put(fac,'drum','iron',[1.05,8.46,z],[1.46,.20,1.46],0x757e73);beam(fac,[S*5.28,.18,z+.9],[S*5.28,6.77,z+.9],.13,0x74766a,'iron','rod');}
  }
  const iso=site('Straddle yard',137,28,16,350);
  yield;if(iso){
   const S=-iso.sgn;
   for(let row=0;row<3;row++)for(let layer=0;layer<(row===1?2:1);layer++){
    for(let k=0;k<3;k++){const h=(row+k+layer)%4;freight(iso,S*(-5.4+row*3.85),layer*2.605+.17,(k-1)*11.5,h,0,layer===0);}
   }
   // A self-propelled straddle carrier: machine room over hoisted ISO cargo, four rubber bogies,
   // independent sling, two V-braced elevated maintenance walkways, glazed operator cab and ladder.
   const a={...iso,...(()=>{const [x,y,z]=pos(iso,S*7.35,0,-8);return{x,y,z}})()};
   for(const x of [-2.40,2.4])for(const z of [-3.6,3.6]){
    put(a,'drum','rubber',[x,.70,z],[1.42,.64,1.42],white,[0,0,Math.PI/2]);put(a,'drum','iron',[x+(x>0?.31:-.31),.70,z],[.77,.09,.77],0xb48d56,[0,0,Math.PI/2]);
    beam(a,[x,1.17,z],[x*.86,8.7,z*.90],.46,0xce874c);beam(a,[x,.93,z],[x,1.10,-z],.32,0x896a4d, 'iron','cube',.46);
   }
   for(const x of [-2.15,2.15]){beam(a,[x,8.77,-3.6],[x,8.77,3.6],.58,0xca8a4c);for(const z of [-2,0,2])beam(a,[x,7.88,z-1.2],[x,8.92,z+1.2],.15,0xe29e56)}
   for(const z of [-3.14,-1.85,1.85,3.14])beam(a,[-2.15,8.61,z],[2.15,8.61,z],.31,0xd9914d);
   body(a,[.12,9.18,1.82],[3.59,.96,2.57],0xd29453);body(a,[-2.38,7.78,-2.69],[1.49,1.91,1.96],0xca8f55);body(a,[-2.40,7.95,-2.73],[1.54,1.03,2.08],0x65767a,'glass');body(a,[-2.41,8.79,-2.7],[1.64,.15,2.22],0xdcaa70);
   for(const z of [-2.45,2.45])for(const x of [-.87,.87])beam(a,[x,8.48,z],[x,4.53,z],.044,0x525656,'iron','rod');
   body(a,[0,4.48,-.1],[1.84,.24,5.3],0xb77c46);freight(a,0,1.76,-.10,1,0,true);
   for(const z of [-2.06,-1.45])beam(a,[2.15,1.03,z],[2.15,8.59,z],.065,0x8a8a78,'iron','rod');
   for(let y=1.19;y<8.6;y+=.47)beam(a,[2.15,y,-2.1],[2.15,y,-1.42],.053,0xa8a38d);
  }
  // The dock previously disappeared into identical flat roofs. A real five-storey lift tower
  // anchors the vanishing point and three faceted grain silos make this district readable by silhouette.
  const silo=site('Grain transshipment elevator',248,41,15.5,390);
  yield;if(silo){
   for(const [x,z,h] of [[0,-6.2,23],[0,2.0,20.4],[7.8,-2.5,18.9]]){
    put(silo,'drum','quay',[x,h*.51,z],[7.65,h,7.65],0xc6c1ab);for(const t of [.08,.31,.55,.79,.97])put(silo,'drum','iron',[x,h*t,z],[7.77,.11,7.77],0x9c9c8e);
    const b=bag(T),N=18;for(let k=0;k<N;k++){const a=TAU*k/N,v=TAU*(k+1)/N;b.tri([.5*Math.cos(a),0,.5*Math.sin(a)],[0,1,0],[.5*Math.cos(v),0,.5*Math.sin(v)],0xe4ddc7);}g['vent bonnet']??=b.done();
    put(silo,'vent bonnet','patina',[x,h+.08,z],[8.0,1.7,8.0],0xbeb69a);put(silo,'drum','iron',[x,h+1.78,z],[.68,.49,.68],0xc2bfa7);
   }
   put(silo,'brick','harbor',[-6.7,13.9,-.7],[5.8,27.8,6.2],0xe0d7c4);body(silo,[-6.65,28,-.32],[6.45,.32,6.97],0xa59f8c);body(silo,[-6.55,26.61,-.65],[5.98,1.94,6.38],0x9daeba,'glass');
   for(const z of [-2.73,-.64,1.76])body(silo,[-9.64,26.57,z],[.17,2.04,.16],0x948e7d);
   beam(silo,[-4.37,23.65,-3.75],[3.90,19.13,7.8],.53,0x7d8173,'patina','cube',1.34);
   for(let k=0;k<9;k++){const t=k/9,u=(k+1)/9,X=t=>[-4.37+8.27*t,23.65-4.52*t,-3.75+11.55*t];let A=X(t),B=X(u);for(const side of [-1,1]){const J=(Q,h)=>[Q[0]+side*.58,Q[1]+h,Q[2]];beam(silo,J(A,.45),J(B,1.29),.11,0xb5aa8d);beam(silo,J(A,1.29),J(B,1.29),.13,0x8e9285);}}
  }
  const loading=site('Transfer lane and covered dispatch',294,24,9,160);
  yield;if(loading){
   const a=loading,front=-a.sgn, ground=(x,z)=>{const p=pos(a,x,0,z);return groundY(p[0],p[2])-a.y;};
   const own=bag(T),point=(x,z)=>[x,ground(x,z)+.016,z];
   function stripe(x0,x1,z0,z1,w,color){
    const dx=(x1-x0),dz=(z1-z0),l=Math.hypot(dx,dz),u=.5*w*dz/l,v=-.5*w*dx/l;
    const n=Math.ceil(l/1.6);
    for(let k=0;k<n;k++){
     const t=k/n,s=(k+1)/n;
     const A=[x0+dx*t,z0+dz*t],B=[x0+dx*s,z0+dz*s];
     own.quad(point(A[0]-u,A[1]-v),point(A[0]+u,A[1]+v),point(B[0]+u,B[1]+v),point(B[0]-u,B[1]-v),color);
    }
   }
   // Two truck bays are delineated by loading marks. Short diagonal scuff
   // lanes follow the turn between the bays and the service lane.
   for(const z of [-6.9,0,7.0]){
    stripe(front*8.1,front*2.9,z,z,.096,0xa89358);
    stripe(front*7.8,front*7.8,z-.57,z+.57,.12,0xa89358);
   }
   for(const z of [-5.1,-2.9,2.2,4.4]){
    stripe(front*8.25,front*4.65,z-.81,z-.15,.27,0x353b3b);
    stripe(front*4.65,front*2.5,z-.15,z,.22,0x434946);
   }
   for(const z of [-9.8,8.7])stripe(front*7.97,front*7.98,z,z+1.52,.094,0xb0a068);
   g['transfer yard lines']=own.done();
   mat('yard paint and scuffs',{vertexColors:true,side:T.DoubleSide,roughness:.64,transparent:true,opacity:.65,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
   registerEntryMaterials(track,[mats['yard paint and scuffs']]);
   put(a,'transfer yard lines','yard paint and scuffs',[0,0,0],[1,1,1],white);

   // Shared canopy for the two bays. An open bay deliberately keeps depth
   // around the sole waiting trailer, its chassis and the loading light.
   const ends=[-6.88,0,6.92];
   for(const z of ends)for(const x of [front*2.09,-front*3.08]){
    const bed=ground(x,z);
    body(a,[x,bed+.12,z],[.53,.24,.54],0x706e61,'mineral');
    beam(a,[x,bed+.14,z],[x,x*front*.045+3.56,z],.17,0x58635f);
   }
   body(a,[-front*.52,3.61,0],[6.18,.17,14.5],0x758581,'iron',[0,0,front*.046]);
   body(a,[front*2.53,3.75,0],[.24,.38,14.55],0x586861);
   for(const z of [-3.38,3.46]){
    body(a,[-front*.35,3.43,z],[.35,.12,1.35],0xd8c29c,'lamp');
    body(a,[front*2.14,2.82,z],[.09,.58,1.08],0xa89c72,'mineral');
   }
   const trailerX=-front*.03,trailerZ=-2.92, trailerBed=ground(trailerX,trailerZ);
   body(a,[trailerX,trailerBed+.64,trailerZ],[2.28,.35,6.58],0x535c56);
   body(a,[trailerX,trailerBed+1.88,trailerZ],[2.46,2.18,6.11],0x77867f,'patina');
   body(a,[trailerX,trailerBed+1.88,trailerZ+3.075],[2.51,2.25,.15],0x56665e);
   body(a,[trailerX,trailerBed+1.87,trailerZ+3.16],[.039,2.12,.08],0x979b8b);
   for(const x of [-.99,.99])for(const z of [-1.49,-2.35]){
    const bed=ground(trailerX+x,trailerZ+z);
    put(a,'drum','rubber',[trailerX+x,bed+.36,trailerZ+z],[.72,.24,.72],white,[0,0,Math.PI/2]);
   }
   for(const x of [-.77,.77]){
    const bed=ground(trailerX+x,trailerZ+1.94);
    beam(a,[trailerX+x,bed+.025,trailerZ+1.94],[trailerX+x,trailerBed+.60,trailerZ+1.94],.10,0x686761);
   }
  }
    // The freight quarter has an order (vans > maintenance > cold store), not four repeats of the same three-bay shed.
  // One previous industrial lot is left completely open; the others are distinct silhouettes and jobs.
  const yardOffice=site('Dispatch weighbridge',track.length*.35,25,13.7,205);
  yield;if(yardOffice){const a=yardOffice,S=-a.sgn;
   put(a,'brick','harbor',[1,1.46,-3.9],[5.3,2.93,6.5],0xb1ad9a);body(a,[1,3.04,-3.9],[6,.19,7.1],0x717b75);for(const z of [-5.2,-3.2]){body(a,[1+S*2.69,1.67,z],[.07,1.10,1.71],0xa1b4b4,'glass');body(a,[1+S*2.76,1.68,z],[.10,1.17,.08],0x4b5654);}
   body(a,[1+S*2.72,1.09,-1.81],[.15,2.18,1.03],0x546e67);body(a,[1+S*3.2,2.50,-2.0],[1.22,.11,2.3],0x86928a,'iron',[0,0,-S*.056]);
   for(const z of [-5.4,-2.9,-.4,2.1,4.6]){body(a,[S*6.3,.085,z],[3.55,.17,2.47],0x737974,'mineral');}
   for(const z of [-6.6,6.05])for(const x of [-1.83,1.83])put(a,'rod','iron',[S*6.3+x,.51,z],[.16,.94,.16],0xba994f);
   put(a,'rod','iron',[-4.3,2.63,4.9],[.17,5.25,.17],0x68706a);body(a,[-4.30,5.11,4.72],[.67,.52,.22],0x525f61,'glass');}
  // A gabled ro-ro repair bay, open on the street side, with inspection pit edges, bracing and catenary pipes.
  const service=site('Open hydraulic-repair bay',track.length*.535,-29,16.2,235);yield;if(service){const a=service,S=-a.sgn,base=0x707a73,ridge=6.61,wall=4.40;
   put(a,'brick','harbor',[-S*4.35,2.12,0],[.49,4.23,16.8],0xc4ba9e);for(const z of [-8.1,0,8.1]){for(const x of [-4.8,4.8])beam(a,[x,.04,z],[x,wall,z],.20,0x77827c);beam(a,[-4.95,wall,z],[0,ridge,z],.18,0x78827b);beam(a,[0,ridge,z],[4.95,wall,z],.18,0x65726d);}
   for(const side of [-1,1]){body(a,[side*2.5,(ridge+wall)/2+.05,0],[5.59,.17,17.35],side<0?0x697872:0x82918a,'iron',[0,0,-side*.41]);}
   body(a,[S*4.95,3.89,-.12],[.21,.47,16.35],0x887965);body(a,[S*4.70,.16,1.0],[.20,.32,6.20],0x8b8976,'mineral');body(a,[S*1.45,.16,1.0],[.21,.32,6.20],0x878677,'mineral');
   for(const z of [-5.4,-4.1,-2.8]){put(a,'drum','iron',[-S*2.14,.58,z],[.82,1.12,.82],z< -5?0x537f77:0x9c7950);}
   for(const z of [4.7,6.3]){beam(a,[-S*4.11,.45,z],[-S*1.63,.45,z],.14,0x5c6560);beam(a,[-S*4.11,2.14,z],[-S*1.63,2.14,z],.15,0x5c6560);for(const x of [-4.11,-1.63])beam(a,[S*x,0,z],[S*x,2.52,z],.105,0x6d7772);}
   for(const y of [.67,.98,1.29,1.60])beam(a,[-S*2.98,y,4.25],[-S*2.98,y,7.12],.23,base,'iron','rod');}
  const chain=site('Refrigerated cross-dock',track.length*.895,-30,17,240);yield;if(chain){const a=chain,S=-a.sgn;
   put(a,'brick','harbor',[0,3.07,-2.55],[9.7,6.16,17],0xddd7c7);put(a,'brick','harbor',[-S*2.74,2.24,9.06],[4.2,4.50,5.85],0xafa694);
   body(a,[0,6.25,-2.53],[10.12,.22,17.45],0x798982,'iron');body(a,[-S*2.74,4.56,9.06],[4.61,.18,6.27],0x86948b,'iron');
   for(const z of [-7.25,-.13]){body(a,[S*4.90,2.19,z],[.16,3.72,4.05],0x4e5d59);body(a,[S*5.01,2.21,z],[.20,3.07,3.24],0x8c9590);for(const c of [-1,1])body(a,[S*5.2,1.31,z+c*1.80],[.31,.51,.28],0x424746,'rubber');
    body(a,[S*6.02,4.17,z],[2.77,.18,5.68],0xa6adaa,'iron',[0,0,-S*.07]);}
   for(const z of [-4.31,-1.84]){body(a,[-S*1.49,6.76,z],[2.8,.93,1.99],0xb0b1a1);put(a,'drum','iron',[-S*1.49,7.25,z],[1.12,.09,1.12],0x69736d);}}
  // Inside the southern exchange arc, the forecourts share an interrupted
  // maintenance walk. Leave gaps at the two service-drive crossings.
  yield;
  const walk=zone('South Exchange service walk',1577,145), path=bag(T);
  const along=(s,d,h)=>{
   const q=track.sample(s),x=q.x+Math.cos(q.yaw)*d,z=q.z-Math.sin(q.yaw)*d;
   return[x,groundY(x,z)+h,z];
  };
  for(let s=1529;s<1634;s+=1.80){
   if(Math.abs(s-1548)<4.0||Math.abs(s-1600)<4.0)continue;
   const b=s+1.76, width=2.25;
   const off=-13.8, [A,B,C,D]=[along(s,off,.12),along(b,off,.12),along(b,off-width,.12),along(s,off-width,.12)];
   const tone=[0x868074,0x938a7d,0x858176,0x9d9180][Math.round(s*1.2)%4];
   path.quad(A,D,C,B,tone);
   path.quad(along(s,off,-.038),A,B,along(b,off,-.038),0x6c695d);
   path.quad(D,along(s,off-width,-.04),along(b,off-width,-.04),C,0x747269);
  }
  g['south exchange segmented walkway']=path.done();
  mat('service walk concrete',{vertexColors:true,side:T.DoubleSide,roughness:.91});
  put({...walk,x:0,y:0,z:0,yaw:0},'south exchange segmented walkway','service walk concrete',[0,0,0],[1,1,1],white);
  for(const [s,signal] of [[1548,false],[1600,true]]){
   const p=at(walk,s,-18.6,0,3.2);if(!p)continue;
   for(const z of [-2.38,2.38]){
    body(p,[0,.11,z],[.43,.25,.46],0x827d6d,'mineral');
    put(p,'rod','iron',[0,.75,z],[.18,1.43,.18],0x80754e);
    body(p,[0,.93,z],[.188,.18,.188],0x424b49);
   }
   if(signal){
    put(p,'rod','iron',[-.72,1.54,2.72],[.119,3.12,.119],0x677269);
    body(p,[-.64,2.76,2.75],[.25,.64,.31],0x4b5651);
    body(p,[-.486,2.88,2.75],[.072,.16,.17],0x887b51,'lamp');
   }
  }
  // The inside of the arc is an older utility lot, with a contained pump pad,
  // enclosed service room and exposed pipework under the open-sided canopy.
  const pumps=site('South Exchange water services',1611,18.8,6.15,125);
  yield;if(pumps){
   const a=pumps;
   const gy=(x,z)=>{const p=pos(a,x,0,z);return groundY(p[0],p[2])-a.y;};
   const corners=[[-3.15,-5.1],[-3.15,5.1],[3.15,-5.1],[3.15,5.1]];
   const floor=Math.max(...corners.map(([x,z])=>gy(x,z)))+.125;
   const low=Math.min(...corners.map(([x,z])=>gy(x,z)))-.12;
   body(a,[0,(floor+low)/2,0],[6.3,floor-low,10.2],0x7f7c6d,'mineral');
   // The receiving sump, front loading door and exhaust sit at separate
   // levels. Broad-side is open, leaving a real under-roof shadow.
   const roof=x=>floor+3.94+x*.18;
   for(const z of [-4.7,.62,4.58])for(const x of [-2.67,2.61]){
    body(a,[x,floor+.13,z],[.55,.26,.48],0x8e8779,'mineral');
    beam(a,[x,floor+.21,z],[x,roof(x),z],.20,0x4b5552);
   }
   for(const z of [-4.72,.62,4.58]){
    beam(a,[-2.9,roof(-2.9),z],[2.86,roof(2.86),z],.17,0x52615b,'iron','cube',.23);
    beam(a,[2.61,roof(2.61)-.86,z],[1.46,roof(1.46)-.11,z],.13,0x596762);
   }
   body(a,[0,roof(0)+.05,0],[6.30,.168,10.15],0x697d75,'patina',[0,0,.178]);
   body(a,[2.74,floor+1.58,0],[.23,3.17,9.52],0x9f917d,'patina');
   put(a,'brick','harbor',[.68,floor+1.48,-3.04],[3.81,2.96,3.36],0xb2a38b);
   body(a,[-1.25,floor+1.11,-3.12],[.09,2.15,1.15],0x616c63,'patina');
   body(a,[-1.34,floor+2.59,-2.78],[.15,.18,.74],0xd1c199,'lamp');
   for(const z of [.18,2.72]){
    const x=.49;
    put(a,'drum','patina',[x,floor+1.01,z],[1.73,2.29,1.73],0x7d8580,[0,0,Math.PI/2]);
    for(const side of [-1,1])put(a,'drum','iron',[x+side*1.16,floor+1.01,z],[1.71,.13,1.71],0x647873,[0,0,Math.PI/2]);
    for(const side of [-1,1])body(a,[x+side*.65,floor+.12,z],[.39,.24,1.23],0x626758);
    beam(a,[x-1.21,floor+.96,z],[-1.89,floor+.96,z],.14,0x858365,'iron','rod');
    beam(a,[-1.89,floor+.96,z],[-1.89,floor+.22,z],.13,0x858365,'iron','rod');
   }
   beam(a,[-1.89,floor+.24,-1.08],[-1.89,floor+.24,4.1],.14,0x747b62,'iron','rod');
   for(const z of [-2.42,.18,2.72]){
    body(a,[-2.84,floor+.36,z],[.137,.72,.133],0xa08b57);
    body(a,[-2.87,floor+.52,z],[.14,.14,.14],0x4d5652);
   }
  }
  // Separate the dispatch queue inside the bend from the outer marshalling
  // lane. The loads face their own exit directions and stay behind the verge.
  yield;
  const dispatch=zone('South Exchange truck marshalling',1594,132);
  const stage=(x,z,yaw)=>({...dispatch,x,z,y:groundY(x,z),yaw});
  const coachwork=bag(T),windows=bag(T),coachTrim=bag(T);
  const axle=[-4.75,-3.57,2.92,5.53];
  // Curve the front corners in plan. The lower edge also traces each tyre
  // opening; the divided cab, sill, glass and rear chassis are separate.
  const cabRings=[];
  const profiles=[
   [3.20,1.06,2.91],[3.34,1.19,3.04],[4.72,1.212,3.07],
   [4.96,1.217,3.06],[5.12,1.218,3.046],[5.31,1.22,3.015],[5.53,1.22,2.975],
   [5.74,1.218,2.93],[5.91,1.21,2.87],[6.09,1.17,2.76],[6.27,1.06,2.35],[6.35,.91,1.55]
  ];
  for(const [z,x,top] of profiles){
   const r=.589,dz=z-5.53;
   const sill=Math.abs(dz)<r?Math.max(.11,Math.sqrt(r*r-dz*dz)-.35):.11;
   const roofX=x-.19;
   cabRings.push([
    [-x+.05,sill,z],[-x,sill+.135,z],[-x,top-.37,z],[-roofX,top-.12,z],[-roofX*.61,top,z],
    [roofX*.61,top,z],[roofX,top-.12,z],[x,top-.37,z],[x,sill+.135,z],[x-.05,sill,z]
   ]);
  }
  const tones=[0x969588,0xdfddd1,0xe9e5d8,0xf4f0df,0xd4d5ca,0xdfddd1,0xe9e5d8,0xd9d8cd,0xa3a194,0x898a80];
  for(let i=1;i<cabRings.length;i++)for(let j=0;j<10;j++){
   const k=(j+1)%10,A=cabRings[i-1],B=cabRings[i];
   coachwork.quad(A[j],A[k],B[k],B[j],tones[j]);
  }
  for(const [i,col]of [[0,0xc8c8ba],[11,0xd3d1c6]]){
   const p=cabRings[i];for(let j=1;j<p.length-1;j++)coachwork.tri(p[0],p[j],p[j+1],col);
  }
  // Recessed, tilted windshield with black gasket and paired wiper arms.
  coachTrim.quad([-1.08,1.29,6.379],[1.08,1.29,6.379],[.91,2.50,6.269],[-.91,2.50,6.269],0x424744);
  windows.quad([-1.01,1.38,6.386],[1.01,1.38,6.386],[.84,2.44,6.279],[-.84,2.44,6.279],0x869c99);
  for(const s of [-1,1]){
   const x=1.223*s;
   coachTrim.quad([x,1.31,4.63],[x,1.29,5.96],[x,2.42,5.73],[x,2.47,4.64],0x484e49);
   windows.quad([x+s*.007,1.39,4.77],[x+s*.007,1.38,5.83],[x+s*.007,2.34,5.62],[x+s*.007,2.37,4.77],0x83958f);
   // Wheel backsplash lips follow the main opening in a shallow curved strip.
   for(let i=0;i<14;i++){
    const k=i*Math.PI/14,l=(i+1)*Math.PI/14, p=(a,r)=>[x+s*.023,Math.sin(a)*r-.34,5.53+Math.cos(a)*r];
    coachTrim.quad(p(k,.595),p(l,.595),p(l,.65),p(k,.65),0x505751);
   }
  }
  g['dispatch contoured sleeper cab']=coachwork.done();
  g['dispatch sloped glazing']=windows.done();
  g['dispatch gasket and wheel arch']=coachTrim.done();
  const lorryPaint=mat('dispatch cab paint',{vertexColors:true,side:T.DoubleSide,roughness:.53,envMapIntensity:.69});
  lorryPaint.customProgramCacheKey=()=> 'dispatch-cab-roadfilm';
  lorryPaint.onBeforeCompile=s=>{
   s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
varying vec3 vCabMeters;`).replace('#include <begin_vertex>',`#include <begin_vertex>
vCabMeters=position;`);
   s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vCabMeters;`).replace('#include <color_fragment>',`#include <color_fragment>
float grime=(1.-smoothstep(.08,.79,vCabMeters.y))*(.37+.22*sin(7.1*vCabMeters.z+30.*vCabMeters.x)+.10*sin(57.*vCabMeters.y));
diffuseColor.rgb*=1.-grime*.36;`);
  };
  mat('dispatch cab glass',{vertexColors:true,side:T.DoubleSide,color:0x839490,roughness:.23,envMapIntensity:1.15});
  mat('dispatch cab seals',{vertexColors:true,side:T.DoubleSide,roughness:.83});
  const lorries=[[56.2,-251.1,.05,0xe8e4d7,0x78887d],[46.8,-319.8,-.63,0xb47261,0x878677]];
  for(const [x,z,yaw,cab,cargo] of lorries){
   const a=stage(x,z,yaw),yAt=(u,v)=>{const p=pos(a,u,0,v);return groundY(p[0],p[2])-a.y;};
   const deck=Math.max(yAt(-.92,-4.6),yAt(.92,4.6),yAt(.92,-4.6),yAt(-.92,4.6))+.85;
   const B=(u,y,v,w,h,d,color,ma='iron',rot=null)=>body(a,[u,deck+y,v],[w,h,d],color,ma,rot);
   put(a,'dispatch contoured sleeper cab','dispatch cab paint',[0,deck,0],[1,1,1],cab);
   put(a,'dispatch sloped glazing','dispatch cab glass',[0,deck,0],[1,1,1],white);
   put(a,'dispatch gasket and wheel arch','dispatch cab seals',[0,deck,0],[1,1,1],white);
   // Side rails and driveline support the trailer and remain visible between
   // the wheels; trailer frame and tractor meet at a separate fifth wheel.
   for(const s of [-1,1]){
    B(s*.58,-.19,-1.89,.157,.262,9.19,0x515a50);
    B(s*.49,-.26,4.12,.176,.312,4.12,0x4d574e);
   }
   B(0,-.107,2.08,1.22,.11,.96,0x555b50);
   B(0,-.26,2.94,.88,.29,1.03,0x50564e);
   B(0,1.28,-1.96,2.43,2.53,8.91,cargo,'patina');
   for(const s of [-1,1]){
    for(const y of [.064,2.535])B(s*1.233,y,-1.96,.091,.136,8.94,0x8f9889);
    for(let v=-6.31;v<2.46;v+=.512)B(s*1.226,1.321,v,.074,2.28,.091,0x6c7b6f,'patina');
    for(const v of [-6.36,-3.43,.08,2.47])B(s*1.268,.215,v,.034,.116,.207,0xb59c66,'mineral');
    B(s*1.245,.87,4.16,.052,.075,.33,0x4f5852);
    B(s*1.226,.374,4.39,.095,.031,1.34,0x6f786e);
    B(s*1.225,1.12,4.53,.028,.031,1.06,0x92948a);
    for(const [y,v] of [[.27,4.21],[.055,4.04],[-.155,3.88]])B(s*1.052,y,v,.41,.089,.47,0x62716a);
    put(a,'drum','iron',[s*.938,deck-.101,3.47],[.64,.93,.64],0x8c8f7f,[Math.PI/2,0,0]);
    for(const v of [3.11,3.82])put(a,'drum','iron',[s*.938,deck-.101,v],[.653,.063,.653],0x4f5a51,[Math.PI/2,0,0]);
    beam(a,[s*1.12,deck+2.17,5.74],[s*1.56,deck+2.13,5.68],.052,0x505b54);
    beam(a,[s*1.16,deck+1.53,5.91],[s*1.53,deck+1.68,5.70],.046,0x515c55);
    B(s*1.556,1.94,5.67,.245,.493,.185,0x535f58);
    B(s*1.56,1.66,5.67,.225,.151,.161,0x62716a,'glass');
    B(s*1.197,.71,5.84,.048,.136,.245,0xc49954,'mineral');
    B(s*.995,.47,6.25,.367,.162,.089,0xd5c8ab,'lamp');
    B(s*.995,.65,6.265,.35,.070,.070,0xcb9e53,'mineral');
   }
   for(const w of [-.62,.56])beam(a,[w,deck+1.37,6.410],[w+.38,deck+1.41,6.402],.019,0x4a5351);
   for(const v of [-6.45,2.51]){
    B(0,1.31,v,2.5,2.62,.108,0x707b6e);
    for(const u of [-1.11,0,1.11])B(u,1.30,v-.075,.055,2.52,.078,0x929883);
    if(v<0)for(const u of [-.81,-.39,.39,.81])B(u,1.23,v-.118,.037,2.24,.077,0x59685e);
   }
   B(0,.68,6.342,1.65,.97,.105,0x4d5650);
   for(let i=0;i<7;i++)B(0,.31+i*.128,6.403,1.59,.038,.029,i%2?0x667367:0x738074);
   B(0,.149,6.39,2.19,.18,.20,0x656f62);
   B(0,.267,6.522,.529,.126,.019,0xc6beac,'mineral');
   B(-.231,.267,6.535,.052,.102,.015,0x546b72,'mineral');
   for(const [j,h] of [.056,.088,.063,.079,.09].entries())B(-.142+j*.067,.263,6.533,.021,h,.015,0x515a55,'mineral');
   for(const v of axle){
    const yL=yAt(-1.06,v)+.51,yR=yAt(1.06,v)+.51;
    beam(a,[-1.20,yL,v],[1.20,yR,v],.151,0x414b45,'iron','rod');
    for(const u of [-1.06,1.06]){
     const y=yAt(u,v),s=Math.sign(u);
     put(a,'drum','rubber',[u,y+.51,v],[1.02,.30,1.02],white,[0,0,Math.PI/2]);
     put(a,'drum','iron',[s*1.224,y+.51,v],[.612,.065,.612],0x858e84,[0,0,Math.PI/2]);
     put(a,'drum','iron',[s*1.267,y+.51,v],[.377,.058,.377],0x626d64,[0,0,Math.PI/2]);
     for(let i=0;i<8;i++){
      const k=i*Math.PI/4,zz=v+.165*Math.cos(k),yy=y+.51+.165*Math.sin(k);
      put(a,'rod','iron',[s*1.303,yy,zz],[.047,.038,.047],0x969e90,[0,0,Math.PI/2]);
     }
    }
   }
  }
  const dispatchMarks=bag(T);
  function bendMark(points,width,color){
   function ground(x,z){return [x,groundY(x,z)+.019,z];}
   for(let i=1;i<points.length;i++){
    const [a,b]=points[i-1],[c,d]=points[i],dx=c-a,dz=d-b,l=Math.hypot(dx,dz);
    const u=dz*width/(2*l),v=-dx*width/(2*l);
    dispatchMarks.quad(ground(a-u,b-v),ground(a+u,b+v),ground(c+u,d+v),ground(c-u,d-v),color);
   }
  }
  const outerTurn=[[33,-327],[38,-330],[44,-329.8],[50,-327.1],[53.3,-323.2],[54.7,-317.1],[55,-310.6]];
  for(const [shift,color] of [[-2.1,0xb5a066],[2.1,0xb6aa7e]])bendMark(outerTurn.map(([x,z])=>[x+shift,z]),.127,color);
  bendMark([[52.5,-240],[52.8,-244],[52.9,-250],[52.0,-254.2],[50.2,-257.1]],.117,0xb2a472);
  g['south dispatch painted turns']=dispatchMarks.done();
  put({...dispatch,x:0,y:0,z:0,yaw:0},'south dispatch painted turns','yard paint and scuffs',[0,0,0],[1,1,1],white);
  const border=stage(44.5,-304.8,.0);
  for(const [i,u]of [-12,-8.2,-4.4,4.6,8.4,12.2].entries()){
   const p=pos(border,u,0,0),base=groundY(p[0],p[2])-border.y;
   body(border,[u,base+.66,0],[.093,1.42,.093],i<3?0x77847b:0x748078);
  }
  for(const [a,b]of [[-12,-4.4],[4.6,12.2]])for(const h of [.24,1.19])
   beam(border,[a,h,0],[b,h,0],.065,0x758279);
 }
 function* forest(){
  if(!alderCanopy){
   const needle=mat('needle',{vertexColors:true,roughness:.92,side:T.DoubleSide,forceSinglePass:true});
   tasks.push(dressAlderNeedles(T,needle));
  }
  img('bark','pine-bark.webp',{roughness:.98,vertexColors:true},{repeat:true});img('moss','regions/forest2-albedo.webp',{roughness:.95},{repeat:true});mat('herb',{vertexColors:true,side:T.DoubleSide,roughness:.96,forceSinglePass:true});
  for(let i=0;i<4;i++){
   if(!alderCanopy){
    yield;
    const fine=alderConifer(T,i,false),coarse=alderConifer(T,i,true);
    for(const [j,prefix] of ['buttressed trunk ','fir canopy '].entries()){
     const key=prefix+i;g[key]=coarse[j];groveLods.set(key,{hi:fine[j],lo:coarse[j]});
    }
   }
   if(i<2){g['moss slab '+i]=rockShape(T,11+i*37);g['sword fern '+i]=fern(T,127*i+17);}
  }
  const stands=[],steps=9,span=track.length/steps,stems=alderCanopy?null:forestStemIndex(),habitats=[];
  for(let k=0;k<steps;k++){
   yield;const near=zone('Creekbank understory '+k,(k+.47)*span,109);
   if(!alderCanopy){
    zone('Old growth grove '+k,(k+.46)*span,188);
    const treeBins=[zone('Grove A '+k,(k+.25)*span,157),zone('Grove B '+k,(k+.75)*span,157)];
    const count=[0,0],heights=[];
    for(let j=0;j<85;j++){if(j%12===0)yield;
     const s=(k+rng())*span,side=rng()<.5?1:-1,band=rng(),lat=side*(13.3+32.7*band**1.23);
     const anchor=at(treeBins[(s/span-k)<.5?0:1],s,lat,rp(0,TAU),4.1);if(!anchor||!forestStemAllowed(anchor.x,anchor.z,landmarks,groundY,s,lat))continue;
     const habitat=forestHabitat(s,track.length,side,anchor.x,anchor.z);
     if(rng()>habitat.density*.91)continue;
     // Younger stems colonize openings. Older trees are further up-slope.
     const age=rng(),u=rng(),edge=Math.abs(lat)<25&&habitat.density<.64,young=age<(edge?.28:.11);
     const H=(young?6.7+7.8*u:14+14.5*u)*habitat.height,W=H*rp(.84,1.04)*(young?.88:1),
      v=habitat.pair[rng()<.73?0:1],tay=young?(v|1):v;
     if(datum.near(anchor.x,anchor.z).d<track.width+W*.45+1.25||!stems.add(anchor.x,anchor.z,Math.max(2.8,H*.20)))continue;
     count[side>0?1:0]++;heights.push(H);
     const root=.036*W;
     const foot=Math.min(anchor.y,groundY(anchor.x+root,anchor.z),groundY(anchor.x-root,anchor.z),groundY(anchor.x,anchor.z+root),groundY(anchor.x,anchor.z-root));
     const offset=foot-anchor.y-.048;
     stands.push([anchor.x,anchor.z,Math.max(2.4,W*.48)]);
     put(anchor,'buttressed trunk '+tay,'bark',[0,offset,0],[W,H,W],[0xe6d7ba,0xcac3b4,0xd7c8ad][j%3]);
     const tint=tay<2?[0xd2e1ce,0xc1d5bb,0xdce5c7,0xc8d9c4]:[0xe0e6d0,0xd4decb,0xdce6ce,0xc8d8c4];
     put(anchor,'fir canopy '+tay,'needle',[0,offset,0],[W,H,W],choice(tint));
    }
    habitats.push({sector:k,name:forestHabitat((k+.5)*span,track.length,1,0,0).label,left:count[0],right:count[1],height:heights.length?+(heights.reduce((a,b)=>a+b,0)/heights.length).toFixed(1):0});
   }
   for(let j=0;j<46;j++){if(j%12===0)yield;
    const s=(k+rng())*span,side=rng()<.5?1:-1,anchor=at(near,s,side*(track.width+rp(3.8,15.9)),rp(0,TAU),1.25);if(!anchor)continue;
    if(j%3===0){const h=rp(.27,.76),w=rp(1.48,3.42);put(anchor,'moss slab '+(j%2),'moss',[0,-.14,0],[w,h,w*rp(.55,1.46)],choice([0xc1b197,0xa6b591,0xb3b397]));}
    for(let u=0;u<3;u++){
     const sz=rp(1.0,2.4),tint=choice([0x8fa58c,0xb6bea3,0x9aad93]),turn=rp(0,TAU);
     // Keep the three root crowns off one perfectly straight line, and plant
     // each on its own rendered triangle instead of its neighbor's elevation.
     const a=(u*.346+j*.173+k*.061)*TAU+.43*Math.sin(u*9.7+j),r=u===0?.10:.42+.20*Math.cos(u*1.83+j*.67),
      dx=Math.cos(a)*r,dz=Math.sin(a)*r,world=pos(anchor,dx,0,dz),dy=groundY(world[0],world[2])-anchor.y-.007;
     put(anchor,'sword fern '+(j%2),'herb',[dx,dy,dz],[sz,sz*.91,sz],tint,[0,turn,0]);
    }
   }
   // Snapped timber in the shade; crooked limb and everted root fan break the repeated upright tree pattern.
   for(const sign of [-1,1]){const s=(k+.17+.31*(sign>0))*span,a=at(near,s,sign*rp(15.8,21.8),rp(-.51,.51),5.3);if(!a)continue;
    const ln=rp(5.8,9.7);
    // Fit the WHOLE rigid snag to the slope under its actual footprint, not
    // the tangent at its center. Existing root/fork joints move with the bole.
    const footprint=t=>{const P=pos(a,.47*t,0,(t-.5)*ln);return groundY(P[0],P[2])-a.y;},
     foot0=footprint(0),foot1=footprint(1),rise=(foot1-foot0)/ln;
    // The vertical distance from centerline to the terrain-parallel bark is
    // slightly longer on an incline. Sink the lowest surface ~6 cm into soil.
    const radius=.36*Math.hypot(1,rise)-.06;
    let support=0;for(let j=1;j<10;j++){const t=j/10;support=Math.max(support,footprint(t)-foot0-(foot1-foot0)*t);}
    const fitted=P=>{const t=(P[2]+ln/2)/ln;return[P[0],P[1]-(.39+.31*t)+foot0+(foot1-foot0)*t+radius+support,P[2]];},
     snag=(A,B,w,tint,ma,key,depth)=>beam(a,fitted(A),fitted(B),w,tint,ma,key,depth);
    snag([0,.39,-ln/2],[.47,.70,ln/2],.72,0x9c7f68,'bark','rod',.76);
    for(let j=0;j<5;j++){const f=j/4,side=j%2?1:-1;snag([f*.47,.4+f*.3,-ln/2+ln*f],[f*.47+.67*side,1.20+.40*rng(),-ln/2+ln*f+.72],.145,0x786e58,'bark','rod')}
    // Everted roots retain asymmetry, taper and secondary forks; never a radial wheel.
    for(let j=0;j<5;j++){const aa=TAU*(j*.191+rng()*.095),rr=.52+1.13*rng(),tip=[Math.cos(aa)*rr,Math.max(.11,.34+Math.sin(aa)*rr*.54),-ln/2-.44-rng()*.81],elbow=[tip[0]*.47,.42+(tip[1]-.42)*.63,-ln/2-.24-rng()*.23];snag([0,.47,-ln/2],elbow,.115+.075*rng(),0x78624c,'bark','rod');snag(elbow,tip,.045+.039*rng(),0x927859,'bark','rod');if(j%2===0)snag(elbow,[tip[0]*.55+.19*(j-1),Math.max(.08,tip[1]*.73),tip[2]-.38],.033,0x856b50,'bark','rod')}
   }
  }
  stats.habitats=habitats;
  if(!alderCanopy){
   const ground=parent.children.find(n=>/^Creek valley/.test(n.name));
   if(ground?.material&&canLoadCoastal())tasks.push(import('./alder-ground.mjs').then(mod=>{stats.contactStands=mod.stampAlder(T,ground.material,stands);}));
  }
 }
 function* desert(){
  const sandstone=img('strata','detail-v9/sandstone.webp',{roughness:.96,vertexColors:true},{repeat:true});pbr(sandstone,'sandstone',true,.61);mat('blade',{vertexColors:true,roughness:.96,side:T.DoubleSide,forceSinglePass:true});
  if(!redCanyonReady)for(let j=0;j<5;j++){yield;g['sedimentary column '+j]=canyonBody(T,942+j*43,j);}
  for(let j=0;j<4;j++)g['talus '+j]=mesaRubbleGeometry(T,j);
  for(let j=0;j<2;j++)g['yucca '+j]=agaveRosetteGeometry(T,532+j*7,true);
  // Key turn is framed by a pair of layered ribs, not a horizon cone or hero asset parked on the road.
  // Each geological finger has varying contact plane + cap terraces and stands outside every road segment.
  for(let k=0;!redCanyonReady&&k<canyonSections.length;k++){yield;
   if(k===1||k===6)continue; // The opening wash and late switchbacks have separate bedded formations.
   const [frac,side,kind,count,length,H]=canyonSections[k],s0=frac*track.length,o=zone('Slickrock cut '+k,s0,305);
   const geochrome=[0xefc99e,0xd49d72,0xe9b88d,0xcda37f,0xf0d1a0][kind],sectionYaw=[-.42,.61,.13,-.64,.08][kind];
   for(let j=0;j<count;j++){const t=count===1?.52:(j+.17+rng()*.40)/(count+.0),s=s0+(t-.43)*length,peak=.58+.44*Math.sin(Math.PI*t+.35);
    // Elongated low hogbacks follow bedding, the harder hoodoos are tall and narrow,
    // wash-pavement remains almost bare. Same formations do not march down every roadside.
    const w0=[9.7,16,7.8,17,18][kind],z0=[33,22,10.5,27,21][kind],xw=w0*rp(.80,1.28),zw=z0*rp(.79,1.29),h=[11.4,16.7,20,10.7,4.5][kind]*peak*H*rp(.74,1.27),
    env=Math.hypot(xw,zw)*.76,angle=sectionYaw+.105*Math.sin(t*5.1)+rp(-.09,.09),dis=track.width+env+(kind===2?rp(6,20):rp(2.4,8.1));
    const a=at(o,s,side*dis,angle,env);if(!a)continue;
    put(a,'sedimentary column '+kind,'strata',[0,-.44,0],[xw,h,zw],geochrome,[0,0,rp(-.04,.04)]);
    if(kind!==2&&j%3===0){const b=at(o,s+rp(-4,5),side*(track.width+rp(10,16)),angle,6.9);if(b)put(b,'talus '+(j%2),'strata',[0,-.38,0],[Math.min(8,xw*.67),h*.19,Math.min(9,zw*.37)],0xead0ae);}
   }
  }
  for(let k=0;k<7;k++){yield;const span=track.length/7;const o=zone('Dry wash deposits '+k,(k+.5)*span,146);
   for(let j=0;j<42;j++){const s=(k+rng())*span,side=rng()<.5?-1:1;const a=at(o,s,side*(track.width+rp(2.4,16)),rp(0,TAU),1);if(!a)continue;const sz=rp(.57,2.8);
    const width=sz*(1.05+.13*Math.sin(j*1.7)),pitch=.12*Math.cos(j*1.8+k);
    put(a,'talus '+j%4,'strata',[0,-.14,0],[width,rp(.25,.53)*sz,sz*rp(.64,1.4)],choice([0xa58b6b,0xc0a17c,0xb89579,0xc49d79]),[pitch,rp(-.65,.65),rp(-.19,.17)]);
    if(j%3!==2){const sc=rp(.64,2.47);put(a,'yucca '+j%2,'blade',[.49,.01,.53],[sc,sc*.91,sc],choice([0xa9ac89,0xb9c094,0x95896a]));}
   }
  }
 }
}
