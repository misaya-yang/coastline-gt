// A small log consolidation yard in the old outwash bench. The apron and
// the access road follow the rendered ground and have no driving colliders.

const station=2228;
const spurEnd=165;
// Skagit survey frame centred on the sorting apron, on the first north reach.
const landing={x:-64.373,z:724.474,yaw:.854963};
const c=Math.cos(landing.yaw),s=Math.sin(landing.yaw);
const world=(u,v)=>[landing.x+c*u+s*v,landing.z-s*u+c*v];
const local=(x,z)=>{
 const dx=x-landing.x,dz=z-landing.z;
 return [dx*c-dz*s,dx*s+dz*c];
};
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const materials=[0x796752,0x52605d,0x8d8a78,0x514f3d,0xbb8a43,0x343a35]
 .map((color,index)=>({color,roughness:index===1?.68:.86,metalness:index===1?.26:.07}));

export function alderLandingFrame(){
 return {...landing,world};
}

export function alderLandingIsClear(x,z,apronOnly=false){
 const [u,v]=local(x,z);
 return Math.abs(u+1)<(apronOnly?13.8:16)&&v>(apronOnly?-31:-41)&&v<(apronOnly?35:39);
}

function spurOffset(v){
 // The low bench rounds the first knoll before rising toward the cut block.
 return 8-35*smooth(35,99,v)+12*smooth(104,148,v);
}

const turnoutAt=v=>4.7*smooth(130,147,v)*(1-smooth(153,spurEnd,v));

export function alderLandingSpur(v){
 return world(spurOffset(v),v);
}

export function alderOnLandingSpur(x,z,margin=0){
 const [u,v]=local(x,z);
 return v>32&&v<spurEnd&&Math.abs(u-spurOffset(v))<3.15+turnoutAt(v)*.50+margin;
}

function lobeRadius(u,v,u0,v0,along,span){
 const w=(v-v0)/along,a=(u-u0)/span;
 return Math.hypot(w,a+.22*Math.sin(w*2.2));
}
const lobe=(u,v,u0,v0,along,span)=>1-smooth(.10,1,lobeRadius(u,v,u0,v0,along,span));
const innerShelf=[38,169,36,26],outerShelf=[84,205,39,28];
const upperSeam=v=>58+.23*(v-168)+5.2*Math.sin(v*.066-8.9);

export function alderUpperLandingBlend(x,z){
 const [u,v]=local(x,z);
 if(u< -10||u>133||v<115||v>274)return 1;
 // Keep the established cut's thalweg and both bank cores. Blend across
 // their outer shoulders so younger terrace relief can continue uphill.
 const channel=(1-smooth(11,28,Math.abs(u-upperSeam(v))))*smooth(117,142,v)*(1-smooth(240,272,v));
 const near=1-smooth(.64,1.30,lobeRadius(u,v,...innerShelf));
 const far=1-smooth(.64,1.30,lobeRadius(u,v,...outerShelf));
 return 1-Math.max(channel,near,far);
}

export function alderLandingRelief(x,z,clearance){
 if(x< -132||x>223||z<739||z>901||clearance<=18)return 0;
 const [u,v]=local(x,z);
 if(v<37||v>250)return 0;
 const band=smooth(37,56,v)*(1-smooth(157,192,v));
 const t=u-spurOffset(v);
 const berm=lobe(u,v,-29,73,43,30)*5.6+lobe(u,v,8,124,46,29)*5.2;
 const draw=6.1*lobe(u,v,-61,112,69,24)+3.3*lobe(u,v,20,77,38,15);
 // The branch yard's turnout is carved into the uphill side and grades
 // into the outer swale, while the two retained banks remain continuous.
 const seat=1-smooth(2.6,13.8,Math.abs(t));
 const shoulder=smooth(2.5,7.4,t)*(1-smooth(10,19,t));
 const approach=.63*smooth(39,49,v)*(1-smooth(54,64,v));
 const crest=.70*smooth(59,68,v)*(1-smooth(74,81,v));
 const crossing=1.16*smooth(71,86,v)*(1-smooth(86,111,v));
 const ramp=(approach-crest+crossing)*seat;
 // The outer bend passes below an older pair of glacial till benches.
 // Clearance fades out the erosion before either bench reaches a rail.
 const gully=(1-smooth(3.6,16.4,Math.abs(u-upperSeam(v))))*smooth(134,164,v)*(1-smooth(212,250,v));
 const outer=5.4*lobe(u,v,...outerShelf)+3.3*lobe(u,v,...innerShelf)-5.8*gully;
 const grade=(berm*(1-.87*seat)-draw-1.28*seat+.63*shoulder+ramp)*band+outer;
 return grade*smooth(18,32,clearance);
}

export function alderLandingStands(){
 return [
  [10,66,29,12,.24,7.2,false],     // young fir on the haul bench verge
  [-27,64,30,21,-.25,15.4,false],  // advance regeneration across the first bank
  [-48,93,46,22,.16,21.1,true],    // retained lower draw edge
  [7,111,36,20,.20,17.2,true],     // mature timber above the saddle
  [-34,159,42,23,-.16,16.4,true],  // upper terrace behind the first crowns
  [35,165,38,19,.09,8.7,false],   // regeneration on the outside of the bend
  [81,200,45,20,-.10,15.8,true],  // retained paired ridge beyond the gully
  [109,222,29,22,.34,18.8,true]
 ].map(([u,v,l,w,yaw,h,old])=>{
  const [x,z]=world(u,v);
  return {x,z,l,w,a:Math.PI*.5-landing.yaw+yaw,h,old};
 });
}

export function mountAlderWorkingLanding(T,parent,track,surface,aggregate,low){
 if(track.layout!=='grand')return {decks:[],footprints:[],update(){},dispose(){}};
 const {x,z,yaw}=landing,y=surface(x,z);
 const group=new T.Group();group.name='Alder Mill / working timber landing';
 group.position.set(x,y,z);group.rotation.y=yaw;parent.add(group);
 const footing=(u,v)=>surface(...world(u,v))-y;
 const rows=materials.map(()=>[]),batches=[];
 const unit=new T.BoxGeometry(),transform=new T.Object3D(),tint=new T.Color();
 const up=new T.Vector3(0,1,0),direction=new T.Vector3();
 function solid(kind,u,h,v,w,t,d,rotation=0,light=1){
  transform.position.set(u,h,v);transform.scale.set(w,t,d);
  transform.rotation.set(0,0,rotation);transform.updateMatrix();
  rows[kind].push({matrix:transform.matrix.clone(),light});
 }
 function member(kind,a,b,width,depth=width){
  const start=new T.Vector3(...a),end=new T.Vector3(...b),length=direction.subVectors(end,start).length();
  transform.position.copy(start).lerp(end,.5);transform.scale.set(width,length,depth);
  transform.quaternion.setFromUnitVectors(up,direction.multiplyScalar(1/length));transform.updateMatrix();
  rows[kind].push({matrix:transform.matrix.clone(),light:1});
 }
 function canopy(u,v,width,length,feet,wall){
  const half=width*.5,bays=length>14?4:3,rise=half*.23;
  for(const sign of [-1,1]){
   const edge=u+sign*half;
   for(let i=0;i<bays;i++){
    const at=v-length*.5+i*length/(bays-1),ground=footing(edge,at);
    solid(2,edge,ground+.035,at,.79,.37,.83);
    member(0,[edge,ground-.04,at],[edge,feet,at],.32,.40);
    member(0,[edge,feet-.67,at],[u+sign*(half-.91),feet+.04,at],.15,.19);
    if(i)member(0,[edge,feet-.79,at-.96],[edge,feet-.06,at],.13,.17);
   }
   solid(0,edge,feet-.03,v,.29,.39,length+.72);
   const count=low?8:17;
   for(let j=0;j<count;j++){
    solid(1,u+sign*(half*.50+.15),feet+rise*.51,v+(j+.5-count/2)*(length+1.18)/count,
     Math.hypot(half+.54,rise),.088,(length+1.18)/count+.046,-sign*.208,.85+.18*((j*7)%11)/10);
   }
  }
  solid(1,u,feet+rise+.074,v,.41,.13,length+1.26);
  if(wall){
   for(let i=0;i<15;i++){
    const at=v+(i-7)*length/15,ground=footing(u-half+.06,at);
    solid(3,u-half+.07,(feet+ground)*.5,at,.13,feet-ground,length/15+.02,0,.83+.22*(i%4)/3);
   }
  }
 }
 canopy(-8,9,10.2,24,5.1,true);
 canopy(-9,-19,7.6,10.6,3.5,true);

 // Log infeed. The portal, raised parallel rails and short hydraulic
 // grapple are visible along the highway side of the sorting canopy.
 for(const a of [-2.7,3.2]){
  for(const v of [1.7,12.1]){
   const ground=footing(a,v);
   solid(2,a,ground-.015,v,1.14,.38,.91);
   member(4,[a,ground,v],[a,4.47,v],.27,.34);
   member(4,[a,2.9,v],[a,4.31,v+(v<5?1.15:-1.15)],.12,.14);
  }
  solid(5,a,4.43,6.9,.32,.35,12.1);
 }
 solid(4,.25,4.57,6.5,6.32,.34,.51);
 solid(5,1.08,4.36,6.5,.80,.30,.74);
 member(5,[1.08,4.37,6.5],[1.08,2.64,6.5],.106);
 for(const sign of [-1,1]){
  member(4,[1.08,2.72,6.5],[1.08+sign*.59,2.21,6.5],.16,.30);
  member(5,[1.08+sign*.59,2.21,6.5],[1.08+sign*.40,1.96,6.5],.14,.27);
 }
 for(const v of [-17,-5,10,21]){
  const ground=footing(8,v);
  solid(5,8,ground+.34,v,.22,.83,.22);
  solid(4,8,ground+.71,v,.24,.19,.24);
 }
 for(const [kind,entries] of rows.entries()){
  if(!entries.length)continue;
  const material=new T.MeshStandardMaterial(materials[kind]),mesh=new T.InstancedMesh(unit,material,entries.length);
  for(const [i,row] of entries.entries()){
   mesh.setMatrixAt(i,row.matrix);mesh.setColorAt(i,tint.setScalar(row.light));
  }
  mesh.computeBoundingSphere();mesh.castShadow=!low;mesh.receiveShadow=true;
  group.add(mesh);batches.push(mesh);
 }

 const position=[],uv=[],colors=[],index=[];
 function vertex(px,pz,intensity,edge){
  position.push(px,surface(px,pz)+.040,pz);uv.push(px*.19,pz*.19);
  const r=.92+.08*Math.sin(px*.18+pz*.23)*Math.cos(px*.32-pz*.059);
  colors.push(intensity*r,intensity*r*.979,intensity*r*.923,edge);
 }
 function grid(columns,length,point){
  const base=position.length/3;
  for(let j=0;j<=length;j++)for(let i=0;i<=columns;i++)point(i/columns,j/length);
  for(let j=0;j<length;j++)for(let i=0;i<columns;i++){
   const a=base+j*(columns+1)+i,b=a+columns+1;
   index.push(a,b,a+1,a+1,b,b+1);
  }
 }
 grid(low?11:24,low?23:48,(a,b)=>{
  const v=(b-.48)*68,u=(a-.52)*(27+5*Math.sin(Math.PI*b))-.9*Math.sin(b*17)-.65*Math.sin(b*48);
  const edge=Math.min(a*19,(1-a)*19,b*24,(1-b)*24,1);
  vertex(...world(u,v),.71+.10*Math.sin(u*.44+v*.022)+.04*Math.cos(v*.36),edge);
 });
 grid(6,low?13:32,(a,b)=>{
  const p=track.sample(2166+61*b),offset=-track.width-.82-24.2*b;
  const d=Math.min(-track.width-.105,offset-(a-.50)*(5.9+6.5*b+.47*Math.sin(b*64)+.66*Math.sin(b*26)));
  const edge=Math.min(a*5.0,(1-a)*5.0,b*10,1);
  vertex(p.x+Math.cos(p.yaw)*d,p.z-Math.sin(p.yaw)*d,.56-.11*Math.cos(a*4*Math.PI)+.14*b,edge);
 });
 grid(6,low?27:61,(a,b)=>{
  const v=32+(spurEnd-32)*b;
  const turnout=turnoutAt(v);
  const width=6.3+turnout+.45*Math.sin(v*.132)+.27*Math.sin(v*.49);
  const u=spurOffset(v)+(a-.50)*width;
  const edge=Math.min(a*5,(1-a)*5,smooth(32,37,v),1-smooth(153,spurEnd,v));
  const grass=smooth(.04,.89,Math.abs(a-.5)*2),wheel=.10*Math.cos(4*Math.PI*a);
  vertex(...world(u,v),.62+wheel-.12*grass+.045*Math.sin(v*.17),edge*.89);
 });
 const groundGeo=new T.BufferGeometry();
 for(const [key,values,size] of [['position',position,3],['uv',uv,2],['color',colors,4]]){
  groundGeo.setAttribute(key,new T.Float32BufferAttribute(values,size));
 }
 groundGeo.setIndex(index);groundGeo.computeVertexNormals();groundGeo.computeBoundingSphere();
 const gravel=aggregate.clone();gravel.vertexColors=true;gravel.side=T.DoubleSide;
 gravel.color.setHex(0x9c8b77);gravel.roughness=.97;gravel.polygonOffset=true;
 gravel.transparent=true;gravel.depthWrite=false;
 gravel.polygonOffsetFactor=-1;gravel.polygonOffsetUnits=-1;
 const pad=new T.Mesh(groundGeo,gravel);pad.name='Alder Mill / compacted aggregate apron and access';
 pad.receiveShadow=true;parent.add(pad);
 const decks=[[-7,-31,.31,7.3,10.7,6,.64],[1,-21,.10,6.5,8.4,5,.61],
  [0,-9,.12,8.8,9,6,.69],[-7,28,-.34,8.0,9.2,4,.51]].map(([u,v,turn,width,length,levels,diameter],i)=>{
  const [x,z]=world(u,v),height=Math.max(...[-.5,.5].flatMap(a=>[-.5,.5].map(b=>surface(...world(u+a*width,v+b*length)))));
  return {x,z,y:height+.08,yaw:yaw+turn,station:station+i,width,length,levels,diameter};
 });
 const footprints=[[-8,9,4.3],[-9,-19,3.6]].map(([u,v,r])=>[...world(u,v),r]);
 return {decks,footprints,update(camera){
  if(aggregate.map&&gravel.map!==aggregate.map){
   gravel.map=aggregate.map;gravel.normalMap=aggregate.normalMap;gravel.normalScale.setScalar(.39);gravel.needsUpdate=true;
  }
  group.visible=pad.visible=Math.hypot(camera.position.x-x,camera.position.z-z)<(low?178:242);
 },dispose(){
  for(const mesh of batches){mesh.material.dispose();mesh.dispose();}
  unit.dispose();groundGeo.dispose();gravel.dispose();parent.remove(group,pad);
 }};
}
