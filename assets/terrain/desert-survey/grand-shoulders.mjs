import {mesaRubbleGeometry,vergeStoneGeometry} from '../arid-verge.mjs';

// Outwash below the chalk cut and the older, lower caliche terraces on
// Dry Creek Bench. Station and setback are measured from the existing road.
const reaches=[
 {name:'Chalk-cut talus',s:5210,side:1,len:132,near:14,span:39,rise:3.75,seed:27,bed:'talus'},
 {name:'Chalk-cut alluvial tongue',s:5223,side:-1,len:116,near:12,span:31,rise:2.65,seed:59,bed:'talus'},
 {name:'Dry Creek outer terrace',s:6567,side:1,len:108,near:11,span:26,rise:3.16,seed:74,bed:'bench'},
 {name:'Dry Creek inner spillway',s:6567,side:-1,len:108,near:12,span:25,rise:2.8,seed:93,bed:'bench'},
];
const palette={
 talus:{fines:[.38,.204,.104],spoil:[.429,.228,.107],bed:[.31,.158,.087],chips:[0x825946,0xb27c58,0x9a6547]},
 bench:{fines:[.455,.278,.152],spoil:[.49,.326,.184],bed:[.365,.226,.13],chips:[0xa5764d,0xc49766,0x986845]},
};
const grids={low:[24,11],high:[53,19]};
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{
 const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
 return t*t*(3-2*t);
};
const randomSource=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const bedWave=(u,seed)=>.51*Math.sin(10.6*u+seed)+.31*Math.sin(22.4*u-seed*.51)+.18*Math.cos(37.1*u+seed*.27);

function locate(track,s,offset){
 const q=track.sample(s);
 return {x:q.x+Math.cos(q.yaw)*offset,z:q.z-Math.sin(q.yaw)*offset,yaw:q.yaw};
}

function shoulderPoint(track,site,u,v){
 const scallop=bedWave(u,site.seed);
 const toe=site.near+2.6*scallop+1.9*Math.sin(7.3*u+site.seed*.41);
 const outer=site.span*(.90+.23*Math.sin(4.2*u+site.seed*.16));
 return locate(track,site.s+u*site.len*.5,site.side*(toe+v*outer));
}

function shape(site,u,v){
 const scallop=bedWave(u+v*.17,site.seed);
 const envelope=(1-smooth(.58,1,Math.abs(u)))*smooth(0,.13,v)*(1-smooth(.67,1,v));
 const incision=smooth(.12,.82,scallop)*smooth(.22,.60,v);
 const finger=.72+.32*Math.sin(8.3*u+site.seed*.8)+.23*scallop;
 const splay=smooth(.02,.31,v)*(1-smooth(.42,.90,v));
 const hinge=site.bed==='talus'?.43:.28;
 const shelf=1-smooth(.045,.23,Math.abs(v-hinge+.15*scallop));
 const lamina=.50+.50*Math.sin(56*v+12*scallop+site.seed);
 const apron=site.bed==='talus'?.46*splay+.31*shelf+.12*lamina*v:.57*shelf+.27*splay+.15*lamina;
 const rise=site.rise*envelope*(apron*lerp(.60,1.12,finger)-.32*incision+.11*scallop);
 return {rise,incision:incision*envelope,deposit:splay*envelope*lerp(.47,.96,finger),shelf:shelf*envelope,lamina};
}

function shoulderHeight(track,ground,datum,site,u,v){
 const p=shoulderPoint(track,site,u,v);
 const detail=shape(site,u,v);
 const base=ground(p.x,p.z),travel=datum.near(p.x,p.z).d;
 const safety=smooth(track.width+3.4,track.width+7,travel);
 return {...p,...detail,base,y:base+detail.rise*safety-.15,safety};
}

function bedSurface(T,site,{track,datum,ground,low,rockMaterial}){
 const [cols,rows]=low?grids.low:grids.high;
 const p=[],c=[],channels=[],curvature=[],indices=[];
 const tones=palette[site.bed];
 for(let i=0;i<=cols;i++){
  const u=i*2/cols-1;
  for(let j=0;j<=rows;j++){
   const v=j/rows,q=shoulderHeight(track,ground,datum,site,u,v);
   p.push(q.x,q.y,q.z);
   const stain=(.95+.15*q.lamina)*(1-.25*q.incision);
   for(let k=0;k<3;k++)c.push(lerp(lerp(tones.fines[k],tones.spoil[k],q.deposit),tones.bed[k],q.shelf*.87)*stain);
   channels.push(q.incision*q.safety,q.deposit*q.safety);
   curvature.push((-.29*q.shelf+.21*q.incision)*q.safety);
   if(i>0&&j>0){
    const a=i*(rows+1)+j,b=a-1,d=a-rows-1,e=d-1;
    if(site.side>0)indices.push(e,b,d,b,a,d);
    else indices.push(e,d,b,b,d,a);
   }
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('color',new T.Float32BufferAttribute(c,3));
 g.setAttribute('arroyos',new T.Float32BufferAttribute(channels,2));
 g.setAttribute('landformCurvature',new T.Float32BufferAttribute(curvature,1));
 g.setAttribute('ridgeLight',new T.Uint8BufferAttribute(new Uint8Array(channels.length).fill(255),2,true));
 g.setIndex(indices);
 g.computeVertexNormals();
 g.computeBoundingSphere();
 const m=new T.Mesh(g,rockMaterial);
 m.name='Painted Rim / '+site.name;
 m.receiveShadow=true;
 return m;
}

function fittedRoot(track,ground,datum,site,u,v,low,point){
 const [columns,rows]=low?grids.low:grids.high;
 const column=Math.floor((u+1)*.5*columns),row=Math.floor(v*rows);
 const a=(x,z)=>shoulderHeight(track,ground,datum,site,x*2/columns-1,z/rows);
 const lo=a(column,row),right=a(column+1,row),left=a(column,row+1),hi=a(column+1,row+1);
 function plane(origin,p,q){
  const aX=p.x-origin.x,aZ=p.z-origin.z,bX=q.x-origin.x,bZ=q.z-origin.z;
  const det=aX*bZ-aZ*bX,dx=point.x-origin.x,dz=point.z-origin.z;
  const u=(dx*bZ-dz*bX)/det,v=(aX*dz-aZ*dx)/det,w=1-u-v;
  return {inside:Math.min(u,v,w),y:w*origin.y+u*p.y+v*q.y};
 }
 const first=plane(lo,right,left),second=plane(hi,left,right);
 const y=first.inside>=second.inside?first.y:second.y;
 return Math.max(Number.isFinite(y)?y-.032:point.y-.12,point.base);
}

function addFooting(T,group,site,environment){
 const {track,ground,datum,low,resources,materials,rubble,fragment}=environment;
 const r=randomSource(site.seed*53);
 const gauge=new T.Object3D(),tint=new T.Color();
 const vertex=new T.Vector3();
 const scanCount=site.bed==='talus'?(low?2:4):(low?1:3);
 for(let i=0;i<scanCount;i++){
  const u=-.72+i*.38+(r()-.5)*.30,v=(site.bed==='talus'?.34:.18)+r()*.24;
  const q=shoulderHeight(track,ground,datum,site,u,v);
  const index=(i+site.seed)%resources.length,res=resources[index];
  const width=lerp(1.8,5.4,r())*(site.bed==='talus'?1.42:1.08);
  if(q.safety<.9||datum.near(q.x,q.z).d<track.width+5+width*.68)continue;
  const rock=new T.Mesh(res.geometry,materials[index]);
  rock.name='Painted Rim / dislodged '+site.name+' layer';
  rock.receiveShadow=true;
  rock.position.set(q.x,Math.max(q.y,q.base)-width*res.geometry.boundingBox.max.y*.37,q.z);
  rock.rotation.set((r()-.5)*.27,q.yaw-site.side*1.47+(r()-.5)*.41,(r()-.5)*.21);
  rock.scale.set(width,width*(site.bed==='talus'?.78:.59),width*lerp(.74,1.35,r()));
  rock.updateMatrix();
  const points=res.geometry.attributes.position,contact=[];
  for(let p=0;p<points.count;p+=Math.max(1,Math.floor(points.count/96))){
   vertex.fromBufferAttribute(points,p).applyMatrix4(rock.matrix);
   contact.push(vertex.y-ground(vertex.x,vertex.z));
  }
  contact.sort((a,b)=>a-b);
  // Seat a real portion of the uneven feet below grade. A centre sample
  // alone hangs these thick fragments off the downhill side of the apron.
  const correction=contact[Math.floor(contact.length*.18)]+.19;
  if(contact.at(-1)-correction<.34)continue;
  rock.position.y-=correction;
  group.add(rock);
 }
 const count=low?36:83,bed=palette[site.bed];
 const chips=new T.InstancedMesh(rubble,fragment,count);
 chips.name='Painted Rim / angular '+site.name+' colluvium';
 chips.receiveShadow=true;
 let used=0;
 for(let i=0;i<count;i++){
  const cluster=(i%5)/2-1;
  const u=cluster*.72+(r()-.5)*.19,v=.08+.64*r()**1.25;
  const q=shoulderHeight(track,ground,datum,site,u,v);
  const w=lerp(.21,site.bed==='talus'?1.32:.95,r()**2);
  if(q.safety<.88||datum.near(q.x,q.z).d<track.width+4.3+w)continue;
  gauge.position.set(q.x,Math.max(q.y,q.base)-w*.15,q.z);
  gauge.rotation.set((r()-.5)*.41,q.yaw+site.side*1.34+(r()-.5)*1.7,(r()-.5)*.38);
  gauge.scale.set(w,w*lerp(.55,.94,r()),w*lerp(.62,1.15,r()));
  gauge.updateMatrix();
  chips.setMatrixAt(used,gauge.matrix);
  chips.setColorAt(used++,tint.setHex(bed.chips[i%bed.chips.length]));
 }
 chips.count=used;
 chips.computeBoundingSphere();
 group.add(chips);
}

export function installGrandShoulders(T,group,environment){
 if(environment.track.layout!=='grand'||!environment.rockMaterial)return;
 const rubble=environment.low?vergeStoneGeometry(T,4,false):mesaRubbleGeometry(T,4);
 const fragment=new T.MeshStandardMaterial({vertexColors:true,roughness:environment.wet?.86:.97});
 const materials=environment.materials.map(material=>{
  const m=material.clone();
  m.vertexColors=false;
  m.onBeforeCompile=material.onBeforeCompile;
  m.customProgramCacheKey=material.customProgramCacheKey;
  return m;
 });
 for(const site of reaches){
  group.add(bedSurface(T,site,environment));
  addFooting(T,group,site,{...environment,materials,rubble,fragment});
 }
}

export function visitGrandShoulderPlants(track,ground,datum,low,plant){
 if(track.layout!=='grand')return;
 for(const site of reaches){
  const rng=randomSource(site.seed*183+16),count=low?9:17;
  for(let i=0;i<count;i++){
   const u=[-.61,-.22,.49][i%3]+(rng()-.5)*.21,v=.17+rng()*.38;
   const q=shoulderHeight(track,ground,datum,site,u,v);
   const shrub=i%4===0||i%7===0;
   if(q.safety<.9||q.incision>(shrub?.18:.34))continue;
   // The deposited bank owns the roots; plant pockets follow retained fines.
   const foot=fittedRoot(track,ground,datum,site,u,v,low,q);
   plant(q.x,q.z,shrub?'scrub':'grass',site.bed==='bench'?.86:.63,false,foot);
  }
 }
}
