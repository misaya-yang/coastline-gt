import {registerTrunks} from '../../src/world/solid-trunks.mjs';
import {hinge,postRegistry} from '../../src/world/roadside-posts.mjs';
import {harunaRoadsideSites} from './haruna-architecture/sites.mjs';
import {harunaGroveRoots} from './haruna-roots.mjs';
import {makeNaturalBank,cutProfile,seeded95,featherBankToe} from './natural-cuts.mjs';
import {loadAerialTerrain,paintGorgeRocks} from './aerial-terrain.mjs';
import {installEcology} from './ecological-verge.mjs';
import {canLoadCoastal,coastalTexture,decodeCoastalGeometry} from './coastal-scans.mjs';
import {bayinRiverFrame} from '../track/routes.mjs';
import {lightFoliage} from '../../src/render/foliage-light.mjs';
import {standTransitions} from '../../src/world/stand-transition.mjs';
import {sugiConifer,dressAlderNeedles} from './alder-conifers.mjs';
import {shadeHarunaCanopy} from './haruna-cedar.mjs';
import {installMesaTalus,makeSandstoneWindow} from './desert-landmarks.mjs';
import {buildBayinYurtCamp} from './bayin-yurt.mjs';
import {makeBayinScarp,scarpSurface,seatedShelf} from './bayin-scarps.mjs';
// Original place-making, not borrowed game layouts. The largest decorative buildings
// are explicitly setback/clearance checked; all new art is optional, station-local
// and batched, and none of these assemblies contributes a hidden collision surface.
function xorshift(s){return()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return(s>>>0)/4294967296;};}
export function installPOI(T,parent,{id,track,groundY,datum,landmarks,low=false,weather="clear"}){
 const G=new T.Group();G.name=id+' / architectural landmarks';parent.add(G);
 const pale=new T.MeshStandardMaterial({roughness:.74,metalness:.12}),metal=new T.MeshStandardMaterial({roughness:.49,metalness:.56}),rough=new T.MeshStandardMaterial({roughness:.98}),glass=new T.MeshStandardMaterial({color:0x839ca3,roughness:.18,metalness:.68,envMapIntensity:1.4}),emit=track.day?new T.MeshStandardMaterial({roughness:.55}):new T.MeshBasicMaterial({color:0xffffff,toneMapped:false});
 const Y=new T.Vector3(0,1,0),dir=new T.Vector3(),ob=new T.Object3D(),quat=new T.Quaternion(),c=new T.Color();
 const geos={box:new T.BoxGeometry(1,1,1),rod:new T.CylinderGeometry(.5,.5,1,10),pyramid:new T.ConeGeometry(.72,1,4),ball:new T.SphereGeometry(.5,12,8),cone:new T.ConeGeometry(.5,1,10),wheel:new T.TorusGeometry(.5,.056,6,18),boulder:new T.DodecahedronGeometry(.5,0)};
 const groups=new Map(),zones=new Map(),res=[],wp=new T.Vector3(),rng=xorshift(45517),sites=[];
 function nearGrass(m){
  // GPU instance-base distance is precise even when a sector bounding sphere straddles
  // the frustum: scale from metre 23 to 30, then clip that entire tuft. Same root is
  // shared by every vertex, so a single grass blade cannot tear at the LOD boundary.
  m.customProgramCacheKey=()=> 'region-understory-30m';m.onBeforeCompile=sh=>{sh.vertexShader=sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 #ifdef USE_INSTANCING
 vec3 plantBase=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
 float plantFade=1.-smoothstep(23.,30.,length(plantBase.xz-cameraPosition.xz));
 transformed*=plantFade;
 #endif`).replace('#include <project_vertex>',`#include <project_vertex>
 #ifdef USE_INSTANCING
 if(plantFade<.001)gl_Position=vec4(2.,2.,2.,1.);
 #endif`);};return m;
 }
 let surveyLoad=null,streamClock=null;const lateTextures=[];
 // The current Haruna survey and Bayin meadow use cover placed against
 // rendered ground. Old pre-survey plant heights are a fallback only.
 const eco=id==='bayin'||id==='akina'&&groundY.harunaGround?null:installEcology(T,G,{id,track,groundY});
 function site(key,fraction,offset,radius,maxRange=445){
  const p=track.sample(track.length*fraction);let pos,valid=false;
  for(let extra=0;extra<160;extra+=5){
   const d=offset+Math.sign(offset)*extra,x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
   if(datum.near(x,z).d>track.width+4+radius){pos={x,z,y:groundY(x,z),yaw:p.yaw};valid=true;break;}
  }
  if(!valid)throw Error('No clear footprint: '+key);
  return ref(key,pos,maxRange,radius);
 }
 function ref(key,pos,maxRange=445,radius=0){const o={key,...pos,maxRange};zones.set(key,o);landmarks[key]={x:o.x,y:o.y,z:o.z,s:track.project(o.x,o.z).s,setback:datum.near(o.x,o.z).d,radius};sites.push(key);return o;}
 function motor(o,x,y,z){let a=o.yaw;return [o.x+x*Math.cos(a)+z*Math.sin(a),o.y+y,o.z-x*Math.sin(a)+z*Math.cos(a)];}
 function make(o,kind,mat,x,y,z,w,h,l,colour,ry=0,rx=0,rz=0,q=null){
  const name=o.key+':'+kind+':'+mat.id;let g=groups.get(name);if(!g){g={o,kind,mat,items:[]};groups.set(name,g);}
  const arr=motor(o,x,y,z);ob.position.fromArray(arr);if(q)ob.quaternion.copy(q);else ob.rotation.set(rx,o.yaw+ry,rz,'YXZ');ob.scale.set(w,h,l);ob.updateMatrix();c.setHex(colour||0xffffff);g.items.push([ob.matrix.clone(),c.clone()]);
 }
 function bar(o,mat,a,b,w,color,depth=w,kind='box'){
  let A=motor(o,...a),B=motor(o,...b);dir.set(B[0]-A[0],B[1]-A[1],B[2]-A[2]);let len=dir.length();if(len<.01)return;quat.setFromUnitVectors(Y,dir.multiplyScalar(1/len));make(o,kind,mat,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,w,len,depth,color,0,0,0,quat);
 }
 function box(o,m,p,d,col){make(o,'box',m,...p,...d,col);}
 function gabled(o,w,h,l,pitch,body,roof){
  box(o,rough,[0,h/2,0],[w,h,l],body);box(o,pale,[0,.12,0],[w+1,.4,l+1],0x888987);
  for(const side of [-1,1]){
   const half=w*.5+.62;make(o,'box',pale,side*half/2,h+pitch*half*.5,0,half*Math.sqrt(1+pitch*pitch),.19,l+1.4,roof,0,0,-side*Math.atan(pitch));
   for(let k=0;k<9;k++){const xx=(k-4)*w/9,dy=(w*.50-Math.abs(xx))*pitch;box(o,rough,[xx,h+dy*.5,side*l*.495],[w/9+.02,dy,.12],body);}
  }
 }
 function deck(o,w,l,h,wood=0xb3956d){box(o,rough,[0,h-.15,0],[w,.30,l],wood);for(const a of [-1,1])for(const b of [-1,1])bar(o,rough,[a*(w/2-.26),-1,b*(l/2-.25)],[a*(w/2-.26),h+1.5,b*(l/2-.25)],.30,0x706454);}
 function giantPylon(o){for(const side of [-1,1]){bar(o,metal,[side*2.6,-.5,-2.2],[side*.7,13,-.6],.41,0x879099);bar(o,metal,[side*2.6,-.5,2.2],[side*.7,13,.6],.41,0x879099);bar(o,metal,[side*2.2,2,-1.8],[-side*.78,11,-.7],.15,0x75818c);}
  box(o,metal,[0,13,0],[8.8,.39,2.5],0x8b9597);for(let n=-3;n<=3;n+=1){make(o,'wheel',metal,n,12.63,-1.24,.68,.68,.68,0x5d6264);}
 }
 function ladder(o,x,z,top,color){for(const xx of [-.32,.32])bar(o,metal,[x+xx,.4,z],[x+xx,top+.42,z],.057,color);for(let y=.5;y<top;y+=.61)bar(o,metal,[x-.36,y,z],[x+.36,y,z],.056,color);}
 // Scanned material and geometry are installed together. Unit-scale the axis dimensions
 // while retaining the original irregular silhouette, UVs and captured normals.
 const installSurveyModels=(input,mat,prefix,opts={})=>{if(!canLoadCoastal())return Promise.resolve();return (async()=>{
  const root=new URL('./regions/',import.meta.url),tr=coastalTexture(T,'regions/'+prefix+'-color.webp'),norm=opts.plant?Promise.resolve(null):coastalTexture(T,'regions/'+prefix+'-normal.webp',false);
  const [al,nm,models]=await Promise.all([tr,norm,Promise.all(input.map(async ([kind,file])=>{const r=await fetch(new URL(file+'.geo',root),{signal:AbortSignal.timeout(18000)});if(!r.ok)throw Error('Scan HTTP '+r.status);let g=decodeCoastalGeometry(T,await r.arrayBuffer()),sz=g.boundingBox.getSize(new T.Vector3()),ct=g.boundingBox.getCenter(new T.Vector3());g.translate(-ct.x,opts.plant?-g.boundingBox.min.y:-ct.y,-ct.z);g.scale(1/sz.x,1/sz.y,1/sz.z);g.computeBoundingSphere();return [kind,g];}))]);
  mat.map=al;if(nm){mat.normalMap=nm;mat.normalScale.set(opts.normal||.59,opts.normal||.59);}mat.needsUpdate=true;
  for(const [kind,g]of models)for(const q of res)if(q.o.material===mat&&q.o.name.endsWith(' / '+kind)){q.o.geometry=g;q.o.computeBoundingSphere();}
  G.userData[prefix]=models.length;})().catch(e=>console.warn('Optional photographic outcrop/ground cover unavailable',e));};
 let exposedRock=null,alpineTalus=null,alpineOutcrops=null,cleavage=null;
 if(id==='alpine'||id==='desert'){
  // Post-first-paint, same regional PBR downloads as the existing art (local CC0).
  const sandstone=id==='desert',mat=new T.MeshStandardMaterial({name:'Erosion windows / '+id,color:0xffffff,vertexColors:true,roughness:.95,side:T.DoubleSide});
  exposedRock=mat;
  const al=sandstone?'detail-v9/sandstone.webp':'regions/bedrock-albedo.webp',nm=sandstone?'detail-v9/sandstone-normal.webp':'regions/bedrock-normal.webp';
  if(!sandstone||!groundY.redCanyonReady)
   lateTextures.push(import('./exposures98.mjs').then(({regionalExposures})=>regionalExposures(T,G,mat,track,groundY,datum,id)));
  const rockPhotos=canLoadCoastal()?Promise.all([
   coastalTexture(T,al,true,true),coastalTexture(T,nm,false,true)
  ]).then(([a,n])=>{
   mat.map=a;mat.normalMap=n;mat.normalScale.setScalar(sandstone?.48:.64);mat.needsUpdate=true;
   return mat;
  }).catch(()=>null):Promise.resolve(null);
  lateTextures.push(rockPhotos);
  if(id==='alpine')lateTextures.push(import('./alpine-snowmelt.mjs').then(async ({installAlpineSnowmelt,detailAlpineRock})=>{
   const art=installAlpineSnowmelt(T,G,{track,groundY,rockMaterial:exposedRock,low});
   await rockPhotos;
   detailAlpineRock(exposedRock);
   if(canLoadCoastal()){
    try{
     const {installAlpineOutcrops}=await import('./alpine-outcrops/setting.mjs');
     alpineOutcrops=await installAlpineOutcrops(T,art.group,{track,groundY,datum,low,banks:art.banks});
     const {installCleavage}=await import('./alpine-schist/cleavage.mjs');
     cleavage=await installCleavage(T,art.group,{track,groundY,datum,low,rockMaterial:mat});
    }catch(e){console.warn('Optional Alpine cliff scans unavailable',e);}
   }
   return art.ready;
  }));
  if(id==='alpine')lateTextures.push(import('./alpine-talus.mjs').then(({installAlpineTalus})=>{
   alpineTalus=installAlpineTalus(T,G,{track,groundY,datum,low,landmarks,rockPhotos});
   return alpineTalus.ready;
  }));
 }
 let head=null,origin=null,target=null,harunaRetaining=null,harunaMirrors=null,harunaStructures=null;
 if(id==='akina'){
  const tea=site('summitTeaHouse',.018,20,6.8,520);
  lateTextures.push(import('./haruna-teahouse.mjs').then(({installHarunaTeahouse})=>
   installHarunaTeahouse(T,G,tea,groundY.rendered||groundY,{low,day:track.day}).ready));
  const ground=groundY.rendered||groundY;
  const roadside=harunaRoadsideSites(track,datum,ground);
  for(const site of roadside)ref(site.key,site,480,site.radius);
  lateTextures.push(import('./haruna-architecture/structures.mjs').then(async ({installHarunaStructures})=>{
   harunaStructures=await installHarunaStructures(T,G,{track,ground,sites:roadside,low,wet:weather==='rain'});
   return harunaStructures?.ready;
  }).catch(error=>console.warn('Optional Haruna structures unavailable',error)));
  lateTextures.push(import('./haruna-architecture/furniture.mjs').then(({installHarunaSigns})=>
   installHarunaSigns(T,G,track,ground)).catch(error=>console.warn('Optional Haruna road panels unavailable',error)));
  const hpPoints=[[156,236],[-160,171],[136,105],[-164,33],[153,-35]];
  const mirrors=hpPoints.map(([x,z],i)=>{
   const {s}=track.project(x,z),a=track.sample(s-13),b=track.sample(s+13);
   const side=Math.sin(b.yaw-a.yaw)>0?-1:1;
   return {site:site('hairpinMirror'+(i+1),s/track.length,11.9*side,.8,180),station:s};
  });
  lateTextures.push(import('./haruna-mirrors.mjs').then(({mountHarunaMirrors})=>{
   harunaMirrors=mountHarunaMirrors(T,G,track,mirrors,low);
  }));
  // Battered masonry and drainage sit behind the unchanged steel road rail.
  lateTextures.push(import('./haruna-retaining.mjs').then(({installHarunaRetaining})=>{
   harunaRetaining=installHarunaRetaining(T,G,{track,groundY,datum});
   return harunaRetaining.ready;
  }));
  const rockPhoto96=!groundY.harunaGround&&canLoadCoastal()?Promise.all([coastalTexture(T,'regions/bedrock-albedo.webp',true,true),coastalTexture(T,'regions/bedrock-normal.webp',false,true)]):null;
  // A forest-cut pass needs physically grounded exposed ledges and close understory,
  // not isolated tree stems planted on an unbroken green mesh. Original moss-litter
  // colour remains local to the walls; these are real scanned stone + grass shapes.
  geos.akinaStone=geos.boulder.clone();geos.akinaStoneB=geos.boulder.clone();geos.akinaStoneC=geos.boulder.clone();const ledgeM=new T.MeshStandardMaterial({roughness:.92,side:T.DoubleSide,envMapIntensity:.48});
  lateTextures.push(installSurveyModels([['akinaStone','akina-moss-a'],['akinaStoneB','akina-moss-b'],['akinaStoneC','akina-moss-c']],ledgeM,'akina-moss',{normal:.72}));
  const fernMat=new T.MeshLambertMaterial({side:T.DoubleSide,alphaTest:.36,alphaToCoverage:true,color:0xd9dbc8,emissive:0x263020,emissiveIntensity:.24});geos.brackenNurse=geos.boulder.clone();lateTextures.push(installSurveyModels([['brackenNurse','akina-fern']],fernMat,'akina-fern',{plant:true}));
  // Ferns colonize irregular fans below shaded road cuts. Cluster nodes and skirt
  // of rock use the actual rendered triangle height at each specimen, never a plane.
  const fernR=xorshift(806413);for(let h=0;h<5;h++){const c=track.gutterRanges[h],ap=track.sample(c.apex),st=ref('harunaBracken'+h,{x:ap.x,y:ap.y,z:ap.z,yaw:ap.yaw},82,0);for(let n=0;n<19;n++){const pos=track.sample(c.apex+(fernR()-.5)*132),side=n%4?-c.side:c.side,d=side*(11.55+fernR()*19),xc=pos.x+Math.cos(pos.yaw)*d,zc=pos.z-Math.sin(pos.yaw)*d;for(let f=0;f<4;f++){const a=fernR()*6.283,l=fernR()*3.2,x=xc+l*Math.cos(a),z=zc+l*Math.sin(a),slope=Math.hypot(groundY(x+1,z)-groundY(x-1,z),groundY(x,z+1)-groundY(x,z-1))*.5;if(slope>1.62||datum.near(x,z).d<track.width+2.65)continue;const o={...st,x,y:groundY(x,z)-.043,z,yaw:fernR()*6.283},size=.53+.91*fernR();make(o,'brackenNurse',fernMat,0,0,0,size*1.37,size*.72,size*1.12,[0xc4c89d,0xb9c197,0xb2b98a,0xb4c29c][Math.floor(fernR()*4)],0,0,(fernR()-.5)*.15);}}}
  const harunaRock=new T.MeshStandardMaterial({name:'Dark Gunma ash and-weathered andesite',color:0xffffff,vertexColors:true,roughness:.96,side:T.DoubleSide});
  featherBankToe(harunaRock);
  if(rockPhoto96)lateTextures.push(rockPhoto96.then(([al,n])=>{harunaRock.map=al;harunaRock.normalMap=n;harunaRock.normalScale.set(.85,.85);harunaRock.needsUpdate=true;}).catch(()=>{}));
  const patchRandom=seeded95(569381);
  for(let h=0;h<5;h++){const corner=track.gutterRanges[h],at=track.sample(corner.apex),key=ref('mossyCut'+h,{x:at.x,y:at.y,z:at.z,yaw:at.yaw},176,0),side=-corner.side;
   // Each bank is interleaved ash/moss lenses tapering into mountain and bounded by its
   // actual terrain. Their ends fade into leaf duff, not full road-wide floating skins.
   const r=patchRandom,config={id,track,groundY,datum,idx:h,S:corner.apex+[0,4.8,-1.25,6.7,-3][h],side,len:[98,68,119,76,93][h],peak:[3.1,2.2,4.1,2.7,3.3][h],nearbase:12.9};
   if(!groundY.harunaGround){
    makeNaturalBank(T,G,harunaRock,config);
    G.userData.naturalHarunaCuts=(G.userData.naturalHarunaCuts||0)+1;
   }
   // Fallen stones collect in colonies at the toes of erosional hollows, with empty
   // convex spurs in between. Independent local seed; gradients from the live ground.
   for(let g=0;g<4+(h%2);g++){const cp=corner.apex+(r()-.48)*112,n=2+Math.floor(r()*6),split=r();
    for(let j=0;j<n;j++){const pp=track.sample(cp+(r()-.5)*(5+split*12)),ds=side*(14.2+1.3*r()+5.1*r()**1.8),xx=pp.x+Math.cos(pp.yaw)*ds,zz=pp.z-Math.sin(pp.yaw)*ds;if(datum.near(xx,zz).d<track.width+4.5)continue;
     const radius=.46+r()**2*1.87,base=groundY(xx,zz),gx=(groundY(xx+.55,zz)-groundY(xx-.55,zz))/1.1,gz=(groundY(xx,zz+.55)-groundY(xx,zz-.55))/1.1,slope=Math.hypot(gx,gz);
     const o={...key,x:xx,y:base-.24*radius-.10*Math.min(1.5,slope),z:zz,yaw:Math.atan2(gx,gz)+(r()-.50)*1.53};
     make(o,['akinaStone','akinaStoneB','akinaStoneC'][(r()*3)|0],ledgeM,0,.14*radius,0,radius*(1.32+1.35*r()),radius*(.73+.50*r()),radius*(1.34+.85*r()),[0xc2ccad,0xd1d6c3,0xc7ceae,0xd2cbb3][(r()*4)|0],0,-.30*Math.atan(slope),.26*(r()-.5));}
   }
  }
  // Five control-point stands: young clipped conic silhouettes are replaced with
  // open stems, exposed faults, lopsided boughs and separate, fixed 3D twig sprays.
  // Fine needle detail is genuine CC0 cut-out photography. Nothing faces the camera.
  const foliageMat=new T.MeshLambertMaterial({color:0xffffff,vertexColors:true,side:T.DoubleSide,alphaTest:.20,alphaToCoverage:true});
  const fallback=()=>{const w=128,h=32,buf=new Uint8Array(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const s=((x%32)+.5)/32-.5,t=(y+.5)/h,wid=(.06+.34*Math.sin(Math.PI*t)**.86)*(1-.39*t),rib=Math.abs(s)-.012,lines=Math.abs(((t-.18*Math.abs(s)+2)*14)%1-.5);const j=(x+y*w)*4;buf[j]=117;buf[j+1]=127;buf[j+2]=96;buf[j+3]=Math.abs(s)<wid&&(rib<.012||lines<.33)?255:0;}const tex=new T.DataTexture(buf,w,h);tex.name='Cut twig fallback / needle intervals';tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true;return tex;};
  const first=fallback();const broadMat=foliageMat.clone();broadMat.map=first;
  lateTextures.push(dressAlderNeedles(T,foliageMat,false,{sugi:true,day:!!track.day}));
  lightFoliage(T,broadMat,{center:.58,spread:2.5,transmission:.42});
  shadeHarunaCanopy(T,broadMat,false,!!track.day);
  if(canLoadCoastal()){
   lateTextures.push(coastalTexture(T,'regions/akina-broadleaf.webp').then(t=>{broadMat.map=t;broadMat.needsUpdate=true;}).catch(()=>{}));
  }
  function buildTree(v,broad){const rand=xorshift(99819+v*7159),f=(a,b)=>a+(b-a)*rand(),V=(x,y,z)=>new T.Vector3(x,y,z),Y=V(0,1,0),vp=[],vc=[],vu=[],vi=[],cslot=[],wp=[],wc=[],wi=[];
   function leafCard(a,b,width,roll=0){width*=broad?1.25:1.38;cslot.push([a.clone(),b.clone(),width,roll]);const dir=b.clone().sub(a).normalize(),side=dir.clone().cross(Math.abs(dir.y)>.94?V(.72,0,.49):Y).normalize().applyAxisAngle(dir,roll),bend=dir.clone().cross(side).normalize(),mid=a.clone().lerp(b,.48).addScaledVector(bend,width*f(-.10,.08)),i=vp.length/3,frame=Math.floor(4*rand()),u0=(frame+.02)*.25,u1=(frame+.98)*.25;const lum=f(.76,1.12);for(const [row,w,val,uv] of [[a,.38,.74,.012],[mid,.50,.95,.51],[b,.35,1.07,.989]])for(const h of [-1,1]){const pt=row.clone().addScaledVector(side,width*w*h);vp.push(pt.x,pt.y,pt.z);vc.push(lum*val*.92,lum*val,lum*val*.91);vu.push(h<0?u0:u1,uv);}vi.push(i,i+2,i+1,i+1,i+2,i+3,i+2,i+4,i+3,i+3,i+4,i+5);}
   function tube(a,b,r0,r1){const dir=b.clone().sub(a),p=dir.clone().normalize().cross(Math.abs(dir.y/dir.length())>.92?V(.82,0,.57):Y).normalize(),q=p.clone().cross(dir).normalize(),base=wp.length/3;let rings=4;for(const [o,rad]of[[a,r0],[b,r1]])for(let j=0;j<rings;j++){const t=j*6.283/rings,x=o.clone().addScaledVector(p,rad*Math.cos(t)).addScaledVector(q,rad*Math.sin(t));wp.push(x.x,x.y,x.z);const lm=(.75+.22*Math.cos(t+.64))*f(.91,1.05);wc.push(lm,.90*lm,.85*lm);}for(let j=0;j<rings;j++){const k=(j+1)%rings;wi.push(base+j,base+k,base+j+rings,base+k,base+k+rings,base+j+rings);}}
   function along(o,az,l,dy){return o.clone().add(V(Math.cos(az)*l,dy,Math.sin(az)*l));}
   const wind=f(0,6.28),bend=broad?f(.09,.20):f(.045,.12),top=broad?f(.76,.91):f(.93,1.05),baseY=broad?f(.25,.32):f(.19,.35),crown=f(.84,1.12),slope=f(.2,.58),missing=f(0,6.28);const stem=t=>V(Math.cos(wind)*bend*Math.sign(t)*Math.abs(t)**1.7+.018*Math.sin(t*5.3)*t,t,Math.sin(wind)*bend*Math.sign(t)*Math.abs(t)**1.9-.014*Math.sin(t*3.4)*t);
   let last=stem(-.018);for(const h of [.09,.27,.48,.68,top]){const u=h/top;let n=stem(h);tube(last,n,Math.max(.011,(1-(last.y/top))*(broad?.039:.030)),Math.max(.002,(1-u)*(broad?.039:.031)));last=n;}
   let K=broad?17:26+v%3*3;
   for(let j=0;j<K;j++){const u=(j+f(.05,.85))/K,z0=baseY+u*(top-baseY-.035)+(broad?f(-.15,.04):f(-.04,.03)),a=wind+j*2.399+f(-.39,.39),shade=Math.cos(a-missing),rad=(broad?(.34+.19*Math.sin(u*2.87)):(.56-.40*u+.065*Math.sin(u*7+v)))*f(.70,1.13)*crown*(.78+.21*Math.sin(a+.31));
    // One completely open slash (storm / lower-bole dieback) punctures otherwise
    // symmetric branch whorls. Neighbouring individuals have different open sides.
    const dead=(!broad&&z0<.43&&shade>.76)||(!broad&&j%19===2);const r0=stem(z0),neck=along(r0,a,rad*.40,broad?f(.03,.11):-.023),elbow=along(r0,a+f(-.2,.20),rad*.77,broad?f(.10,.18):(-.008+.04*u)),tip=along(r0,a+f(-.25,.24),rad,broad?f(.13,.26):f(.032,.090));
    tube(r0,neck,broad?.016:.0076,broad?.008:.0044);tube(neck,elbow,broad?.008:.0044,.0022);if(dead){tube(elbow,tip,.004,.0009);continue;}
    for(const d of [-1,1]){const aa=a+d*f(.37,1.07),base=neck.clone().lerp(elbow,f(.12,.84)),l=rad*f(.35,.56),mid=along(base,aa,l*.64,broad?f(.04,.11):f(-.006,.025)),end=along(base,aa,l,broad?f(.12,.20):f(.045,.117));tube(base,mid,.0054,.0020);
     const start=mid.clone().lerp(base,.47),wid=rad*f(.48,.74);leafCard(start,end,wid,f(-.6,.8));if((j+(d>0?1:0))%2===0){const b=along(mid,aa+d*.56,l*.71,broad?f(.07,.16):f(.022,.080));leafCard(mid,b,wid*.85,f(-.81,.91));}
    }
    leafCard(neck.clone().lerp(elbow,.47),tip,rad*f(.47,.70),f(-.65,.64));
   }
   const originals=cslot.length;for(let k=0;k<originals;k++){if((k+v)%3===0)continue;const [a,b,w,roll]=cslot[k],c=b.clone().lerp(a,.14).add(V(0,f(-.018,.026),0));leafCard(a.clone().lerp(b,.12),c,w*.64,roll+1.14);}
   if(!broad){const p=stem(top-.13);leafCard(p,stem(top+.035),.20,f(-.72,.81));leafCard(p,stem(top+.029).add(V(.018,-.01,.022)),.16,1.17);}
   const mesh=(p,c,i,uv)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(i);g.computeVertexNormals();g.computeBoundingSphere();return g;};
   const wood=mesh(wp,wc,wi),leaves=mesh(vp,vc,vi,vu);
   // The far canopy uses the same individual crown and same UV atlas; thin twigs
   // disappear at distance rather than turning into cone primitives or facing cards.
   const L=[],W=[];for(let i=0,n=0;i<vi.length;i+=12,n++){if(n<originals&&n%3!==1){const k=n*6;L.push(k,k+4,k+1,k+1,k+4,k+5);}}
   for(let i=0,n=0;i<wi.length;i+=24,n++)if(n<5||n%4===2)W.push(...wi.slice(i,i+24));
   const reduce=(g,indices)=>{const h=new T.BufferGeometry();for(const k of Object.keys(g.attributes))h.setAttribute(k,g.attributes[k]);h.setIndex(indices);h.boundingSphere=g.boundingSphere.clone();return h;};
   wood.userData.far=reduce(wood,W);leaves.userData.far=reduce(leaves,L);return [wood,leaves];}
  const stemMat=new T.MeshStandardMaterial({roughness:.97,metalness:0,vertexColors:true});
  // Long-grain bark catches small cool highlights; lichens collect toward the
  // first metre rather than a uniformly red polygon trunk against a blue bank.
  stemMat.customProgramCacheKey=()=> 'haruna-damp-bark97';stemMat.onBeforeCompile=sh=>{
   sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 sugiLocal;').replace('#include <begin_vertex>','#include <begin_vertex>\nsugiLocal=position;');
   sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 sugiLocal;').replace('#include <color_fragment>',`#include <color_fragment>
   float az=atan(sugiLocal.z,sugiLocal.x),H=sugiLocal.y;
   float groove=.45+.55*smoothstep(-.73,.54,.82*sin(az*19.+2.*sin(az*4.+H*9.5))+.46*sin(az*49.+H*48.));
   float lich=(1.-smoothstep(.01,.17,H))*(.52+.48*sin(az*3.4+H*23.));
   diffuseColor.rgb*=mix(vec3(.82,.96,1.02),vec3(.65,1.07,.90),lich*.60)*(.72+.38*groove);`);};
  for(let v=0;v<4;v++){
   // The close grove used separate beveled tubes at each trunk joint. Share
   // the regional continuous sugi bole and branchlets at both distances.
   const [a,b]=v===3?buildTree(3,true):sugiConifer(T,v);
   if(v!==3){
    const [wood,leaf]=sugiConifer(T,v,true);
    a.userData.far=wood;b.userData.far=leaf;
   }
   geos['fork'+v]=a;geos['sprig'+v]=b;
  }
  const rootBark=new T.MeshStandardMaterial({color:0x66513d,vertexColors:true,roughness:.98,
   envMapIntensity:.12,side:T.DoubleSide});
  for(let h=0;h<(track.gutterRanges?.length||0);h++){
   const q=track.gutterRanges[h],cp=track.sample(q.apex),stand=ref('sugiGrove'+(h+1),{x:cp.x,y:cp.y,z:cp.z,yaw:cp.yaw},300,0);
   const roots=harunaGroveRoots(T,groundY.rendered||groundY,rootBark,low);
   const reps=[0,0,0,0],extra=xorshift(62531+Math.floor(q.apex));
   for(let j=0;j<190;j++){if(j>=82&&Math.min(...reps)>=5)break;const g=j<82?rng:extra;
    const t=q.apex-102+206*g(),p=track.sample(t),side=g()<.72?-q.side:q.side,d=side*(14.5+42*g()**1.6),x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
    if(datum.near(x,z).d<track.width+6.5)continue;const roll=g(),v=j>=82?reps.indexOf(Math.min(...reps)):roll<.32?3:Math.floor(g()*3),H=(v===3?9:12)+(v===3?9.2:14.3)*g(),W=H*(v===3?.91+.24*g():.76+.21*g()),o={...stand,x,y:groundY(x,z)-.12,z,yaw:6.28*g()};
    const D=.64+H*.018,slope=Math.max(Math.abs(groundY(x+D,z)-groundY(x-D,z)),Math.abs(groundY(x,z+D)-groundY(x,z-D)))/(2*D);if(slope>1.02)continue;
    reps[v]++;
    if(v===3)roots.add(x,z,H,W,o.yaw);
    make(o,'fork'+v,stemMat,0,0,0,W,H,W,v===3?0x6c6b60:0x5a6056);make(o,'sprig'+v,v===3?broadMat:foliageMat,0,0,0,W,H,W,[0xc1c8b8,0xb1bbaa,0xcad0c1,0xb7c3b4][Math.floor(4*g())]);
   }
   const cover=roots.mesh(stand.key+' / exposed lateral roots');
   if(cover){G.add(cover);res.push({o:cover,x:cp.x,z:cp.z,range:138});}
  }
  // These three older sodium fixtures retain their documented baked light
  // pools. Cast arms, china lenses and concrete collars keep the visible
  // fixtures aligned to the existing source; the opal cover is unlit by day.
  for(let n=0;n<3;n++){
   const m=site('sodiumStand'+n,[.029,.2798,.719][n],-12.6,.8,230);
   const y=6.77,headX=1.77;
   make(m,'rod',rough,0,-.15,0,.398,.55,.398,0x77746f);
   bar(m,metal,[0,-.43,0],[0,y-.38,0],.146,0x727b81,.146,'rod');
   bar(m,metal,[0,y-.65,0],[1.65,y+.07,0],.085,0x777f83,.085,'rod');
   box(m,metal,[headX,y+.082,0],[.57,.135,.27],0x575948);
   box(m,emit,[headX,y,0],[.395,.055,.209],track.day?0x97968b:0xecb984);
  }
  // One physically attenuated, shadow-free light, shared by both headlights. No
  // full-scene spotlight shadows; default remains readable when this is absent.
  head=new T.SpotLight(0xffe4bf,260,95,.41,.73,1.20);head.name='Akina / shared low-beam spread';head.castShadow=false;head.visible=!track.day;head.position.set(0,3,0);head.target.position.set(0,0,15);G.add(head,head.target);origin=new T.Vector3();target=new T.Vector3();
 } else if(id==='bayin'){
  const camp=site('summerYurtCamp',.043,38,19,680);
  const herders=buildBayinYurtCamp(T,camp,{groundY:groundY.rendered||groundY,low});
  G.add(herders);res.push({o:herders,x:camp.x,z:camp.z,range:camp.maxRange});
  // No roads are moved to meet the water: banks sit below the track at the crossing.
  const bridge=ref('nineBendsBridge',{x:-266,y:27.2,z:65,yaw:-.76},620,0);
  const p=track.sample(track.length*.171);bridge.x=p.x;bridge.y=p.y;bridge.z=p.z;bridge.yaw=p.yaw;Object.assign(landmarks.nineBendsBridge,{x:p.x,y:p.y,z:p.z,s:track.length*.171});
  for(const side of [-1,1]){
   // A short through plate-girder crossing, not a collection of concrete toy
   // towers. The piers/caps sit BELOW deck; only the painted steel above the
   // driver carries the side shear panel, top flange and riveted gusset plates.
   const x=side*(track.width+2.15),Lc=14.6,steel=0x5b665a,edges=0x747c69,web=0x485448,seam=0x40493c,oxide=0x805d48;
   for(const z of [-Lc,Lc]){box(bridge,rough,[x,-3.44,z],[1.14,6.10,2.08],0x8a8777);box(bridge,rough,[x,-.59,z],[1.41,.57,2.51],0x9b9684);box(bridge,metal,[x,-.25,z],[.63,.16,.71],0x454940);}
   box(bridge,metal,[x,.62,0],[.105,1.52,2*Lc],web);for(const h of [-.13,1.40])box(bridge,metal,[x,h,0],[.38,.095,2*Lc+.38],edges);
   for(let p=0;p<8;p++){const z=-Lc+p*(2*Lc/7);box(bridge,metal,[x-side*.094,.65,z],[.15,1.42,.102],steel);
    box(bridge,metal,[x-side*.136,.22,z],[.048,.36,.31],oxide);box(bridge,metal,[x-side*.12,1.12,z],[.052,.31,.34],seam);
    for(const hh of [.16,.29,1.08,1.18])make(bridge,'ball',metal,x-side*.18,hh,z-.071,.045,.045,.045,edges);
    if(p<7)bar(bridge,metal,[x-side*.075,.00,z+.09],[x-side*.075,1.23,z+3.97],.084,steel,.062);}
   box(bridge,rough,[x-side*.59,-.01,0],[.7,.26,2*Lc+.22],0x8b897e);box(bridge,metal,[x,-.64,0],[.18,1.16,2*Lc],0x505953);
  }
  const P=[],I=[],U=[],V=[],cc=new T.Color(),river=bayinRiverFrame(track); 
  for(let i=0;i<=150;i++){const u=(i/150-.5)*1380,width=river.width(u),yy=river.waterLevel(u);
   for(const k of [-1,-.73,.73,1]){const [xx,zz]=river.world(u,k*width);P.push(xx,yy,zz);U.push(u*.08,k);cc.setHex(Math.abs(k)>.9?0x789984:0x48777d);V.push(cc.r,cc.g,cc.b);}
   if(i<150)for(let k=0;k<3;k++){const b=i*4+k;I.push(b,b+4,b+1,b+1,b+4,b+5);}
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(P,3));geo.setAttribute('uv',new T.Float32BufferAttribute(U,2));geo.setAttribute('color',new T.Float32BufferAttribute(V,3));geo.setIndex(I);geo.computeVertexNormals();
  // Depth tint and de-correlated wind ripples trace the actual navigation channel.
  // Use the real scene HDR for the reflected sky instead of a pasted cyan strip.
  const riverMat=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,metalness:.27,roughness:.225,side:T.DoubleSide});streamClock={value:0};riverMat.customProgramCacheKey=()=> 'regional-meandering-river-r2';
  riverMat.onBeforeCompile=sh=>{sh.uniforms.gRiverClock=streamClock;sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vStreamWP;varying vec2 vStreamParam;').replace('#include <begin_vertex>','#include <begin_vertex>\nvStreamWP=(modelMatrix*vec4(position,1.)).xyz;vStreamParam=uv;');
   sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vStreamWP;varying vec2 vStreamParam;uniform float gRiverClock;').replace('#include <color_fragment>',`#include <color_fragment>
float rBank=smoothstep(.64,1.,abs(vStreamParam.y));vec2 rp=vStreamWP.xz;float time=gRiverClock*.80;
float sideWave=sin(rp.x*.41-rp.y*.21+1.1*time+1.4*sin(rp.y*.19));float d1=sin(rp.x*.84+rp.y*.55+1.17*sideWave-time),d2=cos(-rp.x*.55+rp.y*.97+1.54*time+.61*sin(rp.y*.27+rp.x*.09));
float waveNear=1.-smoothstep(66.,245.,length(vViewPosition));float rippleLight=.95+.044*d1*waveNear+.028*d2;
diffuseColor.rgb=mix(vec3(.020,.081,.089),vec3(.095,.176,.136),rBank)*rippleLight;`).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
vec3 rNormal=normalize(vec3((.056*d1+.034*sideWave)*(.36+.64*waveNear),1.,(.039*d2-.046*d1)*(.36+.64*waveNear)));normal=normalize(mat3(viewMatrix)*rNormal);`);};
  const ribbon=new T.Mesh(geo,riverMat);ribbon.name='Nine bends / wetland shallows and main stream';
  ribbon.userData.skyOccluder=false;G.add(ribbon);
  for(let i=0;i<8;i++){
   const m=site('gravelSurvey'+i,.389+i*.017,(i%2?1:-1)*14.2,.6,175);
   // A new survey tier may replace the landscape on the same road.
   postRegistry(track).retire('bayin:'+m.key+':0');
   m.hinge=hinge(T,track,'bayin:'+m.key,[m.x,m.y,m.z],1.625,[[m.x,m.z,.05]],'stake');
   bar(m,rough,[0,-.2,0],[0,1.55,0],.10,0xa27b55);
   box(m,pale,[0,1.48,0],[.39,.29,.14],0xe59d4e);
  }
  // Three primary vistas on this section: short wind-bent steppe cover in the
  // braking periphery, a broad willow-free alluvial mouth, and exposed red strata.
  // Every patch is local. Skirt the rail before falling away into the plains:
  // repeatedly sampling grass coordinates nowhere near a visible verge looks like sand.
  const blade=[],ac=[],idx=[],grassMat=new T.MeshStandardMaterial({roughness:.96,side:T.DoubleSide,vertexColors:true});
  nearGrass(grassMat);
  lightFoliage(T,grassMat,{center:-.215,spread:.49,transmission:.26});
  for(let j=0;j<19;j++){const a=j*2.399+.29*Math.sin(j),tx=Math.sin(a),tz=Math.cos(a),r=.08+(j%8)*.052,h=.39+j%5*.12,x=tx*r,z=tz*r,w=.011+(j%4)*.002,wind=.19+(j%3)*.07,v=blade.length/3;
   blade.push(x-tz*w,-.03,z+tx*w,x+tz*w,-.03,z-tx*w,x+tx*.15+wind*.32-tz*w*.65,h*.6,z+tz*.13+tx*w*.65,x+tx*.15+wind*.32+tz*w*.65,h*.6,z+tz*.13-tx*w*.65,x+tx*.23+wind,h,z+tz*.22);
   idx.push(v,v+2,v+1,v+1,v+2,v+3,v+2,v+4,v+3);for(const t of [.35,.43,.71,.81,1.14])ac.push(t*.97,t,t*.84);}
  geos.steppeGrass=new T.BufferGeometry();geos.steppeGrass.setAttribute('position',new T.Float32BufferAttribute(blade,3));geos.steppeGrass.setAttribute('color',new T.Float32BufferAttribute(ac,3));geos.steppeGrass.setIndex(idx);geos.steppeGrass.computeVertexNormals();
  geos.photoGrass=geos.steppeGrass;
  const benches=[.009,.061,.114,.178,.248,.317,.362,.412,.453,.498,.538,.756,.814,.869,.925,.977];
  for(let sector=0;sector<benches.length;sector++){const frac=benches[sector],sx=track.sample(frac*track.length),patch=ref('steppeWindGrass'+sector,{x:sx.x,y:sx.y,z:sx.z,yaw:sx.yaw},165,0);
   const dew=frac>.17&&frac<.34,dry=frac>.355&&frac<.55,N=dry?80:145;
   for(let j=0;j<N;j++){const p=track.sample((frac+.047*rng())*track.length),side=rng()<.53?-1:1,lat=(8.27+10.7*rng()**1.8+(rng()<.18?15*rng():0))*side,xx=p.x+Math.cos(p.yaw)*lat,zz=p.z-Math.sin(p.yaw)*lat;
    if(datum.near(xx,zz).d<=track.width+1.7)continue;const q=river.at(xx,zz);if(Math.abs(q.d)<q.width+1.6)continue;
    const o={...patch,x:xx,y:groundY(xx,zz)-.015,z:zz,yaw:rng()*6.28},size=.57+.57*rng();make(o,'steppeGrass',grassMat,0,0,0,size*(.90+rng()*.51),size*(dew?1.08:.85),size, (dew?[0x748451,0x718952,0x7c8b4e]:dry?[0xa18c59,0x918058,0x94814c]:[0x7c8348,0x858849,0x919556,0x74834b])[Math.floor(rng()*(dew||dry?3:4))]);}
  }
  // Real short-blade tufts fill the near verges, while the batched blade shape
  // remains the zero-I/O fallback and handles taller wind-blown stalks. Geometry
  // and cutout are from Grass Medium 01 (40 triangles; local CC0).
  const tuftMat=new T.MeshStandardMaterial({color:0xffffff,roughness:.94,alphaTest:.23,alphaToCoverage:true,side:T.DoubleSide,envMapIntensity:.43});
  nearGrass(tuftMat);for(let n=0;n<14;n++){const frac=[.012,.073,.13,.179,.208,.279,.327,.366,.409,.466,.548,.767,.837,.916][n],ctr=track.sample(frac*track.length),yard=ref('youngGrass'+n,{x:ctr.x,y:ctr.y,z:ctr.z,yaw:ctr.yaw},126);
   for(let j=0;j<180;j++){const v=(rng()-.12)*3.8,p=track.sample((frac+Math.floor(j/15)*.0037)*track.length+v),dir=Math.floor(j/15)%2===0?1:-1,lat=dir*(8.4+((j/15)|0)%4*1.83+rng()*4.6),xx=p.x+Math.cos(p.yaw)*lat,zz=p.z-Math.sin(p.yaw)*lat;
    if(datum.near(xx,zz).d<=track.width+2)continue;const q=river.at(xx,zz);if(Math.abs(q.d)<q.width+.5)continue;const o={...yard,x:xx,z:zz,y:groundY(xx,zz)-.01,yaw:rng()*6.28},h=.54+.44*rng();
    make(o,'photoGrass',tuftMat,0,0,0,h*(1.1+rng()*.41),h,h,[0xbacbaa,0xabbc97,0xc6c5a3,0xbab78a][j%4]);}
  }
  const tuftLoad=canLoadCoastal()?Promise.all([fetch(new URL('./grass-small.geo',import.meta.url),{signal:AbortSignal.timeout(18000)}).then(r=>r.ok?r.arrayBuffer():Promise.reject(Error(r.status))),coastalTexture(T,'verge-grass.webp')]).then(([data,img])=>{const g=decodeCoastalGeometry(T,data),box=g.boundingBox,mid=box.getCenter(new T.Vector3()),span=box.getSize(new T.Vector3());g.translate(-mid.x,-box.min.y,-mid.z);g.scale(1/span.x,.84/span.y,1/span.z);g.computeBoundingSphere();tuftMat.map=img;tuftMat.needsUpdate=true;for(const q of res)if(q.o.name.endsWith(' / photoGrass')){q.o.geometry=g;q.o.computeBoundingSphere();}G.userData.photographicPasture=true;}).catch(e=>console.warn('Optional meadow blades unavailable',e)):Promise.resolve();
  // A talus fan below a real exposure is denser in its gullies than on spurs.
  // A half-kilometre row of uniformly spaced piles is not believable terrain.
  // Borrow the real 10 m photogrammetric shelf, not a box plane with a rock colour.
  // These are valley *scenery*, without colliders and with their entire footprint outside
  // the race strip. Bedding overlaps along successive cuts, recessed once, not tiled flat.
  const wallMat=new T.MeshStandardMaterial({side:T.DoubleSide,color:0xfff9f1,roughness:.87,metalness:0});
  const proxy=geos.boulder.clone();proxy.computeBoundingBox();geos.surveyLedge=proxy;
  // A coherent shadowed cliff matrix supports the more irregular photographic stones,
  // including their naturally open underside; no path may see a row of detached, back-faced patches.
  const matrixMat=new T.MeshStandardMaterial({name:'Measured limestone and layered mineral bedding',color:0xffffff,roughness:.94,side:T.DoubleSide,vertexColors:true});
  if(canLoadCoastal())lateTextures.push(Promise.all([
   loadAerialTerrain(T,'bayin'),
   ...(!low?[
    coastalTexture(T,'regions/desert2-albedo.webp',true,true),
    coastalTexture(T,'regions/desert2-relief.webp',false,true),
   ].map(job=>job.catch(()=>null)):[]),
  ]).then(([scan,face,relief])=>paintGorgeRocks(matrixMat,scan,face,relief))
   .catch(e=>console.warn('Optional gorge scan unavailable',e)));
  if(canLoadCoastal()){
   surveyLoad=Promise.all([fetch(new URL('./coastal-shelf-hi.geo',import.meta.url),{signal:AbortSignal.timeout(18000)}).then(async r=>{if(!r.ok)throw Error('Ledge '+r.status);return decodeCoastalGeometry(T,await r.arrayBuffer());}),coastalTexture(T,'coastal-shelf-color.webp'),coastalTexture(T,'coastal-shelf-normal.webp',false)]).then(([g,map,norm])=>{
    const box=g.boundingBox,span=box.getSize(new T.Vector3()),mid=box.getCenter(new T.Vector3());g.translate(-mid.x,-mid.y,-mid.z);g.scale(1/span.x,1/span.y,1/span.z);g.computeBoundingSphere();
    wallMat.map=map;wallMat.normalMap=norm;wallMat.normalScale.set(.59,.59);wallMat.needsUpdate=true;
    for(const q of res)if(q.o.material===wallMat){q.o.geometry=g;q.o.computeBoundingSphere();}G.userData.photogrammetricGorge=true;
   }).catch(e=>console.warn('Optional valley shelves unavailable',e));
  }
  surveyLoad=Promise.all([surveyLoad,tuftLoad]);
  geos.faceScan=proxy.clone();
  // Distinct exposed runs, sediment windows and transect orientations rather than
  // 10 copies on a regular station grid. One continuous relief mesh catches the light
  // behind each group. Its lip and top both physically meet the existing terrain.
  const corridor=[[.548,-1,76,5.2],[.579,1,136,11.8],[.599,-1,94,14.8],[.627,1,78,17],[.664,-1,127,13.3],[.704,1,75,7.5]];
  const fall=seeded95(1398313),bedrockSurfaces=[];
  for(let k=0;k<corridor.length;k++){const [frac,side,len,peak]=corridor[k],at=track.sample(frac*track.length),rock=ref('gorgeBedding'+k,{x:at.x,y:at.y,z:at.z,yaw:at.yaw},295,0),S=frac*track.length;
   const bank={id,track,groundY,datum,idx:k,S,side,len,peak,nearbase:track.width+5.6,low};
   const surface=scarpSurface(makeBayinScarp(T,G,matrixMat,bank),groundY);
   bedrockSurfaces.push(surface);
   G.userData.naturalGorgeCuts=(G.userData.naturalGorgeCuts||0)+1;
   // Small scanned shelves follow the grade, with their undersides buried in
   // the cut so the bed remains continuous where the rock passes into soil.
   const lobes=k===1?[.21,.38,.465,.73,.78,.91]:[.12+.095*fall(),.34+.108*fall(),.58+.13*fall(),.78+.12*fall()];
   for(const t0 of lobes){const p=track.sample(S+len*(t0-.5)),r=fall,tl=.73+r()*.79,profile=cutProfile(k,t0),sz=(1.6+peak*.25)*(.54+.52*r())*tl*profile,wide=(3.15+5.0*r())*tl,deep=2.1+2.2*r(),d=side*(track.width+7.7+3.3*r()+.24*wide);
    const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;if(datum.near(x,z).d<track.width+5+deep*.5)continue;
    const rot=side*(r()-.48)*.52;
    const tone=[0xcab79a,0xd6cbb6,0xb7b59c,0xc5b79c][(r()*4)|0];
    // Preserve the random stream for the talus below the shelf.
    r();r();
    const w=1.27+.32*deep,h=.8+.22*sz,l=Math.min(4.7,2+.32*wide);
    if(datum.near(x,z).d<track.width+7)continue;
    const seat=seatedShelf(T,surface,x,z,p.yaw+rot,w,h,l);
    const base=seatedShelf(T,groundY,x,z,p.yaw+rot,w,h,l);
    const y=Math.min(seat.y,base.y+.12*h);
    make({...rock,x,y,z,yaw:p.yaw},'faceScan',wallMat,0,0,0,w,h,l,tone,0,0,0,seat.q);
   }
   // Loose stones separate from cliff, catch at the bottom. Most are calf-height;
   // a few metre-sized rocks give the cut real scale. Every centre is ground-sampled.
   for(let j=0;j<4+((k+1)%4);j++){const r=fall,p=track.sample(S+len*(r()-.5)),n=2+Math.floor(r()*6),lat=track.width+6+4*r();
   for(let o=0;o<n;o++){const l=lat+(r()-.42)*4,ls=(r()-.5)*9.8,x=p.x+Math.cos(p.yaw)*l*side+Math.sin(p.yaw)*ls,z=p.z-Math.sin(p.yaw)*l*side+Math.cos(p.yaw)*ls;
    const sz=.34+1.43*r()**2;if(datum.near(x,z).d<track.width+3+sz)continue;const loc={...rock,x,y:groundY(x,z)-.17*sz,z,yaw:p.yaw};make(loc,'surveyLedge',wallMat,0,.26*sz,0,sz*(1.15+.7*r()),sz*(.52+.71*r()),sz*(1.3+r()),[0xd4c0a2,0xb7b4a0,0xada58f,0xc4b79f][(r()*4)|0],r()*6.28,-.22+r()*.44,(r()-.5)*.44);}
   }
  }
  const bedrockY=(x,z)=>bedrockSurfaces.reduce((y,surface)=>Math.max(y,surface(x,z)),groundY(x,z));
  if(canLoadCoastal())lateTextures.push(import('./bayin-outcrops.mjs').then(module=>
   module.installBayinPhotogrammetry(T,G,{track,datum,groundY:bedrockY,low})).catch(e=>
    console.warn('Optional Bayanbulak rock contacts unavailable',e)));
  site('redGateCanyon',.65,43,14,590);
  // The ridge gate is a real local dip in the coast-facing exposure; no tiled
  // elevated dodecahedra are needed behind the already measured high country.
  const top=site('windRidge',.802,37,12,610);for(const i of [-1,0,1]){const x=i*6.4;bar(top,rough,[x,-.5,0],[x+Math.sin(i)*.25,7.8-Math.abs(i),0],.13,0x8c725c);box(top,pale,[x+.35,6.6-Math.abs(i)*.70,0],[.74,1.59,.12],[0xa59765,0xad836a,0x929488][i+1]);}
 } else if(id==='alpine'){
  if(track.layout!=='grand'){
  const lift=site('pendulumGondola',.338,37,6),pylon=site('gondolaPylon',.407,65,4);
  const slope=groundY.rendered||groundY;
  for(const tower of [lift,pylon]){
   // Each foot follows the triangulated grade under the four raked legs.
   // Build the common top first so the cable begins at the actual pulley.
   const feet=[];
   for(const x of [-2.6,2.6])for(const z of [-2.2,2.2]){
    const [px,,pz]=motor(tower,x,0,z);
    feet.push([x,z,slope(px,pz)]);
   }
   tower.y=Math.max(...feet.map(foot=>foot[2]))+.72;
   landmarks[tower.key].y=tower.y;
   for(const [x,z,y] of feet){
    const depth=tower.y-y+.63;
    box(tower,rough,[x,-.32-depth/2,z],[1.04,depth,1.04],0x807d72);
    box(tower,metal,[x,-.35,z],[.84,.16,.84],0x676b69);
   }
   giantPylon(tower);
  }
  // Sagged pair joins the actual world stations. Cable is always above the ridge;
  // both terminal structures are footprint-checked, never in the driving lane.
  const a=motor(lift,0,13.33,0),b=motor(pylon,0,13.33,0);const dx=b[0]-a[0],dz=b[2]-a[2],co=Math.cos(lift.yaw),si=Math.sin(lift.yaw);
  const u=dx*co-dz*si,v=dx*si+dz*co,up=b[1]-a[1];for(const side of [-1.4,1.4]){let old=[side,13.33,0];for(let k=1;k<=12;k++){const t=k/12,cp=[side+u*t,13.33+up*t-1.62*4*t*(1-t),v*t];bar(lift,metal,old,cp,.090,0x586372);old=cp;}}
  for(let k=0;k<2;k++){const t=k?.64:.24,Y=13.33+up*t-1.62*4*t*(1-t);bar(lift,metal,[u*t,Y,v*t],[u*t,Y-2.2,v*t],.14,0x51585d);box(lift,pale,[u*t,Y-3.23,v*t],[2.1,2.2,2.65],0xae3e35);box(lift,glass,[u*t,Y-2.76,v*t],[2.16,1.06,2.72],0x8c9db0);}
  }
  const hut=site('meteorologicalStation',.768,track.layout==='grand'?-31:-20,5);
  const base=groundY.rendered||groundY;
  const pads=[];
  for(const x of [-2.45,2.45])for(const z of [-2.9,2.9]){
   const [px,,pz]=motor(hut,x,0,z);
   pads.push([x,z,base(px,pz)]);
  }
  hut.y=Math.max(...pads.map(p=>p[2]))+.31;
  landmarks.meteorologicalStation.y=hut.y;
  for(const [x,z,y] of pads){
   const depth=hut.y-y+.89;
   box(hut,rough,[x,-depth/2,z],[.86,depth,.86],0x75726b);
   bar(hut,metal,[x,.18,z],[x*.35,6.64,z*.26],.22,0x737973);
   bar(hut,metal,[x*.35,6.64,z*.26],[-x*.62,3.35,z*.56],.11,0x616862);
  }
  gabled(hut,5.45,3.25,6.4,.67,0x696863,0xb7bdc2);
  box(hut,metal,[0,6.63,0],[3.9,.28,3.6],0x727b7c);
  make(hut,'rod',rough,0,6.94,0,2.57,.52,2.57,0x94958e);
  make(hut,'ball',pale,0,8.05,0,3.08,3.08,3.08,0xbbc2c5);
  for(const x of [-1,1]){
   box(hut,glass,[x*2.74,1.94,0],[.065,1.10,3.78],0x778892);
   box(hut,metal,[x*2.83,2.54,0],[.28,.12,4.17],0x626561);
  }
 } else if(id==='desert'){
  const o=site('redRockArch',.236,84,25,800);
  const mesaGround=groundY.rendered||groundY;
  G.add(makeSandstoneWindow(T,o,mesaGround,exposedRock));
  lateTextures.push(installMesaTalus(T,G,o,track,mesaGround,datum,low));
  const d=site('mesaRelay',.613,37,7);gabled(d,4.6,3.1,5.15,.18,0xb09a70,0x93866e);
  const post=[4.5,0,3];for(const a of [-1,1])for(const b of [-1,1])bar(d,metal,[post[0]+a*1.4,-.55,post[2]+b*1.4],[post[0]+a*.2,15,post[2]+b*.2],.14,0x9c9a8e);
  for(let n=0;n<4;n++){const h=4+n*3;bar(d,metal,[3.42,h,2.13],[5.34,h+2.45,3.82],.096,0xb68364);}make(d,'ball',pale,5.35,9.4,3.9,2.45,2.45,.41,0xd3bd9c,-.42,.23);
 } else if(id==='city'){
  // Harbor freight ferry, recognisable asymmetric single-funnel silhouette and
  // superstructure decks, portholes and windows behind the seawall, not on asphalt.
  const ship=ref('freightFerry',{x:-344,y:-.47,z:-116,yaw:-.12},770,20);
  const outline=[[-.61,-1],[-.91,-.83],[-1,-.68],[-1,.62],[-.78,.78],[0,1],[.78,.78],[1,.62],[1,-.68],[.91,-.83],[.61,-1]],P=[],I=[];
  // Keep the deck at the original height, but give the loaded 48m vessel a submerged
  // lower hull. The former lowest ring sat 26cm above the actual tidal basin.
  for(const [f,h] of [[.70,-1.15],[1,2.41],[1.02,3.82]])for(const [x,z] of outline)P.push(x*6*f,h,z*24*f);
  const N=outline.length;for(let j=0;j<2;j++)for(let i=0;i<N;i++){const ni=(i+1)%N,a=i+j*N,b=ni+j*N;I.push(a,b,a+N,b,b+N,a+N);}
  const top=P.length/3,bottom=top+1;P.push(0,3.82,0,0,-1.15,0);
  for(let i=0;i<N;i++){const next=(i+1)%N;I.push(top,2*N+i,2*N+next,bottom,next,i);}
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(P,3));geom.setIndex(I);geom.computeVertexNormals();
  const hull=new T.Mesh(geom,new T.MeshStandardMaterial({color:0x38495a,metalness:.49,roughness:.60,side:T.DoubleSide}));hull.name='Port Meridian / rolled steel ferry hull';hull.rotation.y=ship.yaw;hull.position.set(ship.x,ship.y,ship.z);G.add(hull);
  for(let k=0;k<3;k++){box(ship,pale,[0,4.7+k*1.78,-3-k*.52],[10.8-k*1.7,1.74,26-k*5.2],0xd1c8b5);for(const side of [-1,1])for(let j=0;j<8-k;j++){const w=10.85-k*1.7;box(ship,glass,[side*w/2,4.98+k*1.78,-12+j*2.65],[.06,.61,1.73],0x406377);}}
  make(ship,'rod',metal,.9,9.7,-7.4,2.49,5.1,3.12,0xa85c41);make(ship,'rod',metal,.9,12.04,-7.4,2.56,.52,3.19,0x30353a);
  const ctl=site('railSignalBox',.54,27.1,4.5);box(ctl,rough,[0,1.7,0],[5,4.1,4],0x81756b);box(ctl,glass,[0,5,0],[6.7,2.4,5.3],0xa6bac3);box(ctl,metal,[0,6.4,0],[7.6,.35,6.1],0x647278);ladder(ctl,2.7,-2.18,5.5,0x8e9894);
 } else if(id==='forest'){
  const l=site('timberLookout',.62,38,5,660);
  for(const a of [-1,1])for(const b of [-1,1]){bar(l,rough,[a*3.5,-.7,b*3.5],[a*2.45,17.5,b*2.45],.45,0x80674d);for(let k=0;k<2;k++){bar(l,rough,[a*(3.4-.45*k),1+7*k,b*(3.4-.45*k)],[-a*(2.95-.3*k),7.8+7*k,b*(3.14-.33*k)],.23,0x937452);}}
  box(l,rough,[0,17.7,0],[6.8,.47,6.8],0x867758);box(l,pale,[0,19.05,0],[4.65,2.4,4.65],0x8d8a71);box(l,glass,[0,19.5,0],[4.75,1.26,4.75],0x809b95);make(l,'pyramid',pale,0,21.54,0,7.5,2.2,7.5,0x706b62,.785);
  if(track.layout!=='grand'){
   const br=site('timberTrestle',.394,38,16,520);for(const a of [-1,1]){const z=a*13;for(const b of [-1,1])bar(br,rough,[b*2.42,-1,z],[b*1.49,4.85,z],.36,0x796a52);bar(br,rough,[-1.98,.4,z],[1.56,4.47,z],.24,0x8c7659);}
   box(br,rough,[0,4.55,0],[3.7,.39,29.2],0x8c7057);for(const x of [-1.70,1.70]){bar(br,rough,[x,5.75,-14],[x,5.75,14],.15,0x9b8461);for(let z=-13;z<15;z+=3.3)bar(br,rough,[x,4.6,z],[x,5.85,z],.14,0x826d50);}
  }
 } else if(id==='ginestre'){
  // Transparent sails read against the rocky backshore. Main landmark: trabocco,
  // an Italian timber fishing machine with elevated deck, rigging and two booms.
  const o=ref('trabocco',{x:-409,y:-16.8,z:-116,yaw:.40},650,22);deck(o,9.2,8.5,5.3,0x9c8766);gabled({...o,y:o.y+5.2},3.2,2.46,3.6,.39,0x987c57,0x786b58);
  for(let i=0;i<2;i++){const x=i?4:-4;bar(o,rough,[x,5.4,0],[x*2.6,9.8,-16.8],.34,0x947f5f);bar(o,rough,[x*.38,5,2.4],[x*.42,11.7,2.1],.22,0x806b54);bar(o,metal,[x*.42,11.65,2.1],[x*2.55,9.8,-16.4],.047,0x60635f,.045);bar(o,metal,[x*2.55,9.8,-16.4],[x*2.40,2,-15.5],.057,0x777a70);}
  for(let k=0;k<12;k++){const x=(k/11-.5)*19.5;bar(o,rough,[x,1.9,-15.5],[x,.73,-12],.045,0x7b8979);bar(o,rough,[x,.73,-12],[x,1.9,-7.7],.045,0x7b8979);}
  for(let k=0;k<6;k++)bar(o,rough,[-9.5,1+Math.abs(k-2)*.3,-15.5+k*1.55],[9.5,1+Math.abs(k-2)*.3,-15.5+k*1.55],.045,0x74836e);
 }
 let instances=0;
 const groves=[],stands=standTransitions(T);
 for(const {o,kind,mat,items} of groups.values()){
  const draws=new T.InstancedMesh(geos[kind],mat,items.length);draws.name=o.key+' / '+kind;draws.castShadow=false;draws.receiveShadow=!mat.isMeshBasicMaterial;items.forEach((row,i)=>{draws.setMatrixAt(i,row[0]);draws.setColorAt(i,row[1]);});
  if(o.hinge)for(let i=0;i<items.length;i++)o.hinge.mount(draws,i);
  draws.computeBoundingSphere();G.add(draws);instances+=items.length;
  const far=geos[kind].userData.far;
  if(kind.startsWith('fork'))registerTrunks(draws);
  if(!far){
   res.push({o:draws,x:o.x,z:o.z,range:o.maxRange+Math.min(160,draws.boundingSphere.radius)});
   continue;
  }
  // The five hairpin groves extend 100 m either side of each apex. A
  // distance to the apex used to re-grow the entire stand in a single tick.
  // Keep the survey and colours shared. Each *root* now crosses the band.
  const distant=new T.InstancedMesh(far,mat,items.length);
  distant.name=draws.name+' / valley';
  distant.instanceMatrix=draws.instanceMatrix;
  distant.instanceColor=draws.instanceColor;
  distant.receiveShadow=draws.receiveShadow;
  distant.userData.groundOccluder=distant.userData.skyOccluder=false;
  distant.computeBoundingSphere();
  G.add(distant);
  stands.fixed([draws],0,0,99,123);
  stands.fixed([distant],99,123,292,350);
  groves.push({draws,distant,items});
 }
 const last=new T.Vector3(Infinity,Infinity,Infinity);
 function update(time,cam,pose){
  if(groves.length)stands.prepare(cam,pose);
  eco?.update(time,cam);harunaRetaining?.update(cam);harunaMirrors?.update(cam);harunaStructures?.update(cam);alpineTalus?.update(cam,time);alpineOutcrops?.(cam);cleavage?.(cam);if(streamClock)streamClock.value=time;
  if(head){if(pose&&Number.isFinite(pose.x)&&Number.isFinite(pose.z)&&Number.isFinite(pose.yaw)){const sx=Math.sin(pose.yaw),sz=Math.cos(pose.yaw),px=pose.x+sx*1.9,pz=pose.z+sz*1.9;head.position.set(px,(pose.y||0)+.72,pz);const p=track.sample((pose.s||0)+28);head.target.position.set(px+sx*37,(p.y||0)-1.18,pz+sz*37);}
   else{head.position.copy(cam.position);if(typeof cam.getWorldDirection==='function')cam.getWorldDirection(target);else target.set(0,-.12,1);target.y-=.068;head.target.position.copy(head.position).addScaledVector(target,35);}head.target.updateMatrixWorld();head.updateMatrixWorld();}
  if(!Number.isFinite(last.x)||cam.position.distanceToSquared(last)>64){
   last.copy(cam.position);
   for(const q of res){
    const d=(last.x-q.x)**2+(last.z-q.z)**2;
    q.o.visible=d<q.range**2;
    if(q.o.name.endsWith(' / steppeGrass')||q.o.name.endsWith(' / photoGrass')){
     const S=q.o.boundingSphere;
     const rx=last.x-S.center.x,rz=last.z-S.center.z;
     q.o.visible=rx*rx+rz*rz<(38+S.radius)**2;
    }
   }
   for(const {draws,distant,items} of groves){
    let close=false,outer=false;
    for(const [matrix] of items){
     const m=matrix.elements,d=(m[12]-last.x)**2+(m[14]-last.z)**2;
     close ||= d<131**2;
     outer ||= d>91**2&&d<358**2;
     if(close&&outer)break;
    }
    draws.visible=close;
    distant.visible=outer;
   }
  }
 }
 return{update,detailReady:Promise.allSettled([surveyLoad,eco?.ready,...lateTextures]),stats:{siteCount:sites.length,sites,draws:res.length+groves.length*2,instances},group:G};
}
