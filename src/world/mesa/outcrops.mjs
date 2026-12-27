import {rockEnvelope,rockSeater,talusTrace} from './rock-seating.mjs';

// Station, signed offset to the scan centre, width, local rotation, vertical
// stretch and exposed bed. Leave the open wash and the valley mouth unobstructed.
const exposures=[
 [-8,20,29,-.17,1.04,2],[10,17.4,15,.18,1.05,1],
 [25,20.6,30,-.16,1.15,2],[41,22.5,23,-.49,.88,1],[47,16.7,11,.16,.88,1],
 [60,24,23,-.25,.77,2],
 [86,-33,22,.13,.75,2],[99,-29,17,-.26,.74,1],
 [115,-22.9,26,-.10,.95,2],[126,-29,12,.24,.61,1],
 [145,53,32,-.27,.73,2],
 [231,27,17,.22,.94,1],[249,23.6,29,.21,1.18,2],
 [267,19.8,19,-.05,.81,1],[284,18.8,23,-.08,1.04,2],[303,24,18,-.32,.7,1],
 [318,31,31,-.43,1.21,2],[331,39,22,.26,1,1],
 [367,-33,27,.59,1,2],[384,-28,19,.1,1.18,1],[402,-27,34,-.17,1.24,2],
 [425,-20,18,.21,1.1,1],[443,-22,24,-.16,1.11,2],
 [456,-32,24,-.43,.94,1],[493,25,24,.33,.81,2],
 [511,25,18,-.06,.72,1],[532,31,18,-.17,1.04,1],
 [581,-30,17,.35,.73,1],[608,-32,26,-.27,.82,2],[620,-23,10,.18,.55,1],
 // Discontinuous returns on the inside of the gorge. Whole gaps remain
 // open at the river, the central alluvial basin and the south exit.
 [746,23,18,.15,.74,2],[759,19.9,15,-.17,.88,1],[781,30,29,.34,.94,2],
 [832,-19.9,12,-.03,1.22,1],[849,-27,22,-.34,1.21,2],[864,-21,17,.06,.66,1],
 [927,26,15,-.21,1.02,2],[952,31,28,.32,.73,1],
 [1005,-32,28,-.25,.84,2],[1026,-24,21,-.21,1.12,1],[1050,-38,34,.32,.91,2],
 [1135,23,18,.42,1.04,2],[1157,32,26,.06,1.25,1],
 [1253,-24,24,.15,.69,1],[1274,-30,27,-.42,.83,2],
 [1367,34,31,-.34,1.28,1],[1390,21,19,.31,.76,2],
 [1472,-29,23,.41,.78,2],[1489,-23,20,-.17,.89,1],
 [1582,34,27,-.44,1.22,2],[1604,25,23,.14,1.07,1],
 [1705,-24,22,.31,.81,2],[1813,28,19,.1,1.22,1],
 [1835,34,31,.38,.83,2],[1978,-24,15,.04,.95,2],[1992,-22,19,.22,1.09,1],
 [2118,29,17,-.07,.8,2],[2220,-32,24,.08,.64,2]
];
const deposits=[
 // Stream cobbles, narrow rock cut, separated shelves, bare high bench,
 // fractured descent and the fine sediment at the returning valley mouth.
 {a:650,b:761,step:34,near:15,far:57,hard:.24,mass:1.05},
 {a:766,b:1122,step:25,near:17,far:44,hard:.73,mass:1.55},
 {a:1122,b:1352,step:31,near:19,far:57,hard:.52,mass:1.28},
 {a:1352,b:1663,step:41,near:20,far:63,hard:.69,mass:1.66},
 {a:1663,b:2160,step:29,near:16,far:53,hard:.78,mass:1.63},
 {a:2160,b:Infinity,step:32,near:13,far:46,hard:.28,mass:.94}
];

// Read the actual crown and front lip of each scan. The exposed ends rise
// several metres above the central foot, and must meet a matching return.
function escarpment(geometry){
 const p=geometry.attributes.position;
 const roof=new Float32Array(24),lip=new Float32Array(24).fill(-1);
 for(let k=0;k<p.count;k++){
  const slot=Math.min(23,Math.max(0,Math.floor((p.getX(k)+.5)*24)));
  roof[slot]=Math.max(roof[slot],p.getY(k));
  lip[slot]=Math.max(lip[slot],p.getZ(k));
 }
 return {roof,lip};
}

export function cutStations(track,models){
 const shelves=models.filter(m=>m.kind==='cliff');
 const profiles=new Map(shelves.map(m=>[m.id,escarpment(m.geometry)]));
 return exposures.map(([station,offset,span,angle,vertical,type])=>{
  // Expose short, buried faces well below the crests of the inner cut.
  if(station>650){
   offset=Math.sign(offset)*(13.1+.163*Math.abs(offset));
   const narrow=station>1650&&station<1890;
   span=Math.min(narrow?13.6:16.4,(narrow?.49:.57)*span);
   vertical*=narrow?.63:.75;
  }
  const p=track.sample(station),yaw=p.yaw-Math.sign(offset)*Math.PI/2+angle;
  return {x:p.x+offset*Math.cos(p.yaw),z:p.z-offset*Math.sin(p.yaw),y:p.y,
   station,span,vertical,type,yaw,cos:Math.cos(yaw),sin:Math.sin(yaw),
   profile:profiles.get('cliff-0'+type)};
 });
}

// Contact support integrated in metres on the ground. An asymmetric shape
// follows each deposit. Receives diffuse occlusion separately from sunlight.
export function contactField(T,low=false){
 const density=low?1.5:3,width=512*density,height=1024*density,left=-486,start=-478;
 // Preserve the original texel count. The wider valley uses independent
 // metre scales; even a rotated contact remains circular in world space.
 const ppmX=width/933,ppmZ=height/1180;
 const pixels=new Uint8Array(width*height);
 function stamp(x,z,a,b,yaw,strength){
  const u=(x-left)*ppmX,v=(z-start)*ppmZ;
  const aa=Math.hypot(a,.20/ppmX),bb=Math.hypot(b,.20/ppmX);
  const rx=Math.max(aa,bb)*ppmX+1,rz=Math.max(aa,bb)*ppmZ+1;
  const scaled=strength*a*b/(aa*bb);
  const c=Math.cos(yaw),s=Math.sin(yaw);
  for(let j=Math.max(1,Math.floor(v-rz));j<Math.min(height-1,v+rz);j++){
   for(let i=Math.max(1,Math.floor(u-rx));i<Math.min(width-1,u+rx);i++){
    const dx=(i+.5-u)/ppmX,dz=(j+.5-v)/ppmZ,k=j*width+i;
    const t=1-((c*dx-s*dz)/aa)**2-((s*dx+c*dz)/bb)**2;
    if(t>0)pixels[k]+=Math.round((255-pixels[k])*scaled*t*t);
   }
  }
 }
 const map=new T.DataTexture(pixels,width,height,T.RedFormat);
 map.name='Grounded talus and root shadows';
 map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
 map.generateMipmaps=true;map.needsUpdate=true;
 return {stamp,map,rect:new T.Vector4(left,start,ppmX/width,ppmZ/height)};
}

export function placeOutcrops(T,group,cuts,models,field,contacts,track,{low=false}={}){
 const scans=new Map(models.map(m=>[m.id,m]));
 const sets=new Map(),obj=new T.Object3D(),tint=new T.Color();
 const envelopes=new Map(),seat=rockSeater(T,field),UP=new T.Vector3(0,1,0);
 const tilt=new T.Quaternion(),spin=new T.Quaternion(),normal=new T.Vector3();
 let seed=908417;
 function random(){return (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;}
 function set(id,x,y,z,span,yaw,vertical,pitch,roll,outer=false){
  const m=scans.get(id),cliff=m.kind==='cliff',face=m.kind==='face';
  const chunk=outer?50:cliff?25:face?36:22,key=id+' '+outer+' '+Math.floor(z/chunk)+' '+Math.floor(x/chunk);
  obj.position.set(x,y,z);
  if(pitch&&typeof pitch==='object')obj.quaternion.copy(pitch);
  else obj.rotation.set(pitch,yaw,roll,'YXZ');
  obj.scale.set(span,span*vertical,span*(cliff?1:.89+random()*.21));obj.updateMatrix();
  if(outer||!cliff){
   if(!envelopes.has(id))envelopes.set(id,rockEnvelope(m.farGeometry??m.geometry));
   const support=seat(obj,envelopes.get(id),cliff?
    {clearance:10.2,buried:.67,limitUp:0,limitDown:.19,minVisible:.064,
     minimumSupport:.39,maxFrontGap:.075}:
    {clearance:10.1,buried:.65,limitUp:.085,limitDown:.43,minVisible:.083,minimumSupport:.49});
   if(!support)return false;
  }
  if(!sets.has(key))sets.set(key,{m,poses:[],cliff,face,outer});
  // Keep mineral inclusions, photographed cavities and the original normals.
  // The outcrops pass through the same iron-rich wash as the alluvium.
  const dry=.84+.27*random();
  if(cliff)tint.setRGB(1.21,.95,.83);
  else if(id==='boulder-05')tint.setRGB(1.01,.86,.71);
  else if(face)tint.setRGB(1.11,.91,.81);
  else tint.setRGB(1.06,.91,.81);
  sets.get(key).poses.push([obj.matrix.clone(),tint.clone().multiplyScalar(dry)]);
  contacts.stamp(x,z,.57*span+.10,span*(cliff?.29:.44)+.10,yaw,cliff?.67:.78);
  return true;
 }
 function fallen(x,z,w,kind,outer=false){
  const r=field.near(x,z);
  if(!r||r.d<9.9+w*.6||r.d>100)return;
  const y=field.ground(x,z),dx=field.ground(x+.5,z)-field.ground(x-.5,z);
  const dz=field.ground(x,z+.5)-field.ground(x,z-.5);
  const grade=Math.hypot(dx,dz);
  if(outer?grade>1.48:Math.abs(dx)+Math.abs(dz)>.93)return;
  const id=kind==='scree'?'rocks-01-'+'abcd'[Math.floor(4*random())]:
    kind==='face'?'sandstone-face':random()>.28?'boulder-02':'boulder-05';
  if(outer){
   const direction=Math.atan2(dx,dz)+Math.PI+(random()-.5)*(kind==='face'?1.45:3.4);
   const inclination=kind==='face'?.69:.78;
   normal.set(-dx*inclination,1,-dz*inclination).normalize();
   tilt.setFromUnitVectors(UP,normal);
   spin.setFromAxisAngle(UP,direction);
   tilt.multiply(spin);
   return set(id,x,y-w*.12,z,w,direction,kind==='face'?.48+.18*random():.76+.28*random(),tilt,0,true);
  }
  if(kind==='face'){
   const p=track.sample(r.s);
   const yaw=Math.atan2(p.x-x,p.z-z)+.58*(random()-.5);
   set(id,x,y-w*.29,z,w,yaw,.63+.13*random(),-.13,.15*(random()-.5));
  }else set(id,x,y-w*(.11+.09*random()),z,w,Math.PI*2*random(),.87+.27*random(),.39*(random()-.5),.31*(random()-.5));
 }
 for(const c of cuts){
  const {x,z,span,yaw,sin,cos,vertical,type}=c;
  set('cliff-0'+type,x,c.floor,z,span,yaw,vertical,.026*(random()-.5),.044*(random()-.5),c.station>650);
  for(let j=0;j<9;j++){
   const u=(random()-.5)*1.31*span,v=(.14+.23*random())*span;
   const width=j<2?1.5+random()*1.75:.6+random()**2*2.35;
   const late=c.station>650;
   fallen(x+cos*u+sin*v,z-sin*u+cos*v,width*(late?.81:1),j<2&&!late?'face':'boulder',late);
  }
 }
 for(let i=0;i<95;i++){
  const p=track.sample(random()*650),side=random()>.5?1:-1;
  const r=side*(10.25+random()**1.65*23);
  const x=p.x+r*Math.cos(p.yaw),z=p.z-r*Math.sin(p.yaw);
  for(let j=0;j<5;j++){
   const a=random()*Math.PI*2,d=random()**.7*4;
   fallen(x+Math.cos(a)*d,z+Math.sin(a)*d,j?.15+.46*random()**2:.78+2.04*random()**2,j?'scree':'boulder');
  }
 }
 // Talus fans spread downslope from the broken ends of the wall, with
 // heavier blocks higher up and small angular chips at the drainage line.
 for(const c of cuts){
  const {x,z,span:L,cos,sin}=c;
  for(const side of [-1,1]){
   const shift=(.41+.13*random())*L*side;
   for(let i=0;i<14;i++){
    const t=random()**1.7,along=shift+(random()-.5)*L*(.26+.29*t);
    const offset=(.09+t*.38)*L;
    const a=x+cos*along+sin*offset,b=z-sin*along+cos*offset;
    const w=(.17+random()**2*1.86)*(1.4-.84*t);
    fallen(a,b,w,w<.6?'scree':'boulder',c.station>650);
   }
  }
 }
 // Banks sort debris by size. On the scarp route, look for the transition
 // between a steep source and a shelf below it; the flatter river benches
 // take small isolated trains of water-worn fragments.
 for(const zone of deposits){
  const end=Math.min(track.length-9,zone.b);
  for(let s=zone.a+7;s<end;s+=zone.step*(.76+.67*random())){
   let best=null;
   for(let probe=0;probe<10;probe++){
    const station=s+(random()-.5)*24,p=track.sample(station),sign=random()<.5?-1:1;
    const off=sign*(zone.near+(zone.far-zone.near)*random()**1.27),vx=Math.cos(p.yaw),vz=-Math.sin(p.yaw);
    const x=p.x+vx*off,z=p.z+vz*off,r=field.near(x,z),y=field.ground(x,z);
    if(!r||Math.abs(r.s-s)>26||r.d<zone.near-2||Math.abs(y-r.y)>24)continue;
    const dx=(field.ground(x+4,z)-field.ground(x-4,z))/8;
    const dz=(field.ground(x,z+4)-field.ground(x,z-4))/8;
    const slope=Math.hypot(dx,dz);
    if(slope>1.36||slope<(zone.hard>.6?.20:.065))continue;
    const gx=slope>.15?dx/slope:vx*sign,gz=slope>.15?dz/slope:vz*sign;
    const rise=field.ground(x+10*gx,z+10*gz)-y;
    const score=(zone.hard>.6?Math.min(1.3,rise*.17):.58-Math.abs(y-r.y+2)*.065)+random()*.48;
    if(!best||score>best.score)best={x,z,score,slope,rise};
   }
   if(!best||best.score<.23)continue;
   const {x,z,slope,rise}=best;
   const path=talusTrace(field,x,z,{steps:low?5:7,stride:2.3+2*zone.hard});
   const bedrock=zone.hard>.68&&rise>5.3&&slope>.38;
   if(bedrock&&random()<.34)fallen(x,z,(1.60+.46*random())*zone.mass,'face',true);
   for(const {x:a,z:b,ux,uz,t} of path){
    const count=low?3:5;
    for(let j=0;j<count;j++){
     const cross=(random()+random()-1)*(1.7+6.7*t),along=(random()-.5)*(1.7+2.4*t);
     const shoulder=j===0&&random()>.46;
     const scale=shoulder?(.90+.83*random()**2)*(1.-.22*t):.16+.68*random()**2*(1.-.47*t);
     const size=scale*zone.mass;
     fallen(a+uz*cross+ux*along,b-ux*cross+uz*along,size,shoulder?'boulder':'scree',true);
    }
   }
  }
 }
 const cells=[];
 for(const {m,poses,cliff,face,outer} of sets.values()){
  const mesh=new T.InstancedMesh(m.geometry,m.material,poses.length);
  // Distance switches mesh.geometry. Contacts use this tier's close view
  // even when the object is behind the camera on the first frame.
  mesh.userData.contactScan=()=>low?(m.farGeometry??m.geometry):m.geometry;
  mesh.name='Fruita / '+m.id+(outer?' / canyon deposits':'');
  poses.forEach(([matrix,tint],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,tint);});
  mesh.computeBoundingSphere();mesh.receiveShadow=true;
  group.add(mesh);
  const range=cliff?(outer?385:750):face?235:m.kind==='scree'?(low&&outer?47:60):outer?159:134;
  const near=cliff?88:face?33:m.kind==='scree'?14:27;
  cells.push({mesh,m,range,near,outer});
 }
 function update(camera){
  for(const {mesh,m,range,near,outer} of cells){
   const sphere=mesh.boundingSphere,d=sphere.center.distanceTo(camera.position)-sphere.radius;
   mesh.visible=d<range;
   if(!mesh.visible)continue;
   mesh.castShadow=!low&&d<(outer?48:82)&&(!outer||m.kind!=='scree');
   mesh.geometry=!low&&d<near?m.geometry:m.farGeometry??m.geometry;
  }
 }
 return {update};
}
