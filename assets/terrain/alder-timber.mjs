// Tapered saw logs, parked on transverse timber sleepers at two landings.
// All values are metres. The forestry log deck is beyond the safety verge.
import {canLoadCoastal,coastalTexture} from './coastal-scans.mjs';

const landings=[
 {station:158,offset:-27,turn:.81,width:7.5,length:8.5,diameter:.64,levels:5},
 {station:179,offset:-26,turn:.57,width:5.2,length:5.8,diameter:.46,levels:3},
 {station:1221,offset:-28,turn:.46,width:8.2,length:9.5,diameter:.75,levels:5},
 {station:1255,offset:-24,turn:.59,width:6.1,length:7.1,diameter:.51,levels:4}
];
const grandLandings=[
 ...landings.slice(0,2),
 {station:2117,offset:29,turn:-.48,width:8.1,length:9.1,diameter:.68,levels:5},
 {station:3443,offset:28,turn:-.54,width:6.9,length:7.2,diameter:.51,levels:4}
];
const decksFor=track=>track.layout==='grand'?grandLandings:landings;
export function alderTimberClearings(track){
 return decksFor(track).map(({station,offset,width,length})=>[
  station,offset,width*.64+length*.25,length*.62+width*.36
 ]);
}
const randomFrom=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const mix=(a,b,t)=>a+(b-a)*t;

export function alderTimberSites(track,ground,datum){
 return decksFor(track).flatMap(landing=>{
  const {station,offset,turn,width,length}=landing;
  const p=track.sample(station),x=p.x+Math.cos(p.yaw)*offset,z=p.z-Math.sin(p.yaw)*offset;
  const yaw=p.yaw+turn,c=Math.cos(yaw),s=Math.sin(yaw);
  const feet=[];
  for(const u of [-width*.5,0,width*.5])for(const v of [-length*.55,0,length*.55]){
   const tx=x+c*u+s*v,tz=z-s*u+c*v;
   if((datum?.near?.(tx,tz)?.d??Math.abs(track.project(tx,tz).lateral))<track.width+4.1)return [];
   feet.push(ground(tx,tz));
  }
  if(Math.max(...feet)-Math.min(...feet)>1.63)return [];
  return [{...landing,x,z,y:Math.max(...feet)+.13,yaw}];
 });
}

export function alderTimberGeometry(T,low){
 const sides=low?9:16,samples=low?[-.5,.5]:[-.5,-.36,.04,.29,.5];
 const outer={p:[],n:[],uv:[],i:[]},ends={p:[],n:[],uv:[],i:[]};
 const rad=(a,z)=>.46*(1-.29*z)*(1+.055*Math.sin(a*3.0+.92*z)+.038*Math.sin(a*5.0+3*z));
 const bow=z=>.16*(.25-z*z);
 const vertex=({p,n,uv},xyz,normal,u,v)=>{p.push(...xyz);n.push(...normal);uv.push(u,v);};
 for(const [row,z] of samples.entries()){
  for(let j=0;j<=sides;j++){
   const u=j/sides,a=2*Math.PI*u,r=rad(a,z),c=Math.cos(a),s=Math.sin(a);
   vertex(outer,[c*r+bow(z),s*r,z],[c,s,.045],u,z+.5);
   if(row&&j){
    const i=row*(sides+1)+j;
    outer.i.push(i-sides-2,i-sides-1,i,i-sides-2,i,i-1);
   }
  }
 }
 for(const sign of [-1,1]){
  const z=sign*.5,base=ends.p.length/3;
  vertex(ends,[bow(z),0,z],[0,0,sign],.50,.50);
  for(let j=0;j<=sides;j++){
   const a=2*Math.PI*j/sides,r=rad(a,z),x=r*Math.cos(a),y=r*Math.sin(a);
   vertex(ends,[x+bow(z),y,z],[0,0,sign],.5+.44*x/.56,.5+.44*y/.56);
   if(j)ends.i.push(base,...(sign===1?[base+j,base+j+1]:[base+j+1,base+j]));
  }
 }
 return [outer,ends].map(({p,n,uv,i})=>{
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(n,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(i);
  return g;
 });
}

export function mountAlderTimber(T,parent,track,ground,datum,low,extra=[]){
 const sites=[...alderTimberSites(track,ground,datum),...extra],forms=alderTimberGeometry(T,low);
 const sleepers=new T.BoxGeometry(1,1,1);
 const bark=new T.MeshStandardMaterial({color:0xad9a82,roughness:.96,envMapIntensity:.22});
 const grain=new T.MeshStandardMaterial({color:0xceab76,roughness:.85,envMapIntensity:.25});
 const treated=new T.MeshStandardMaterial({color:0x574a3d,roughness:.97,envMapIntensity:.12});
 const temp=new T.Object3D(),color=new T.Color(),built=[];
 let disposed=false;
 for(const {x,y,z,yaw,width,length,levels,diameter,station} of sites){
  const group=new T.Group(),logs=[],rand=randomFrom(station*6151);
  group.name='Alder Mill / sorted saw-log deck';
  group.position.set(x,y,z);group.rotation.y=yaw;parent.add(group);built.push(group);
  const runner=new T.InstancedMesh(sleepers,treated,2);
  for(let i=0;i<2;i++){
   const end=(i?1:-1)*length*.34,c=Math.cos(yaw),s=Math.sin(yaw);
   const bottom=Math.min(ground(x+s*end+c*width*.5,z+c*end-s*width*.5),
    ground(x+s*end-c*width*.5,z+c*end+s*width*.5))-y-.03;
   temp.position.set(0,bottom*.5,end);temp.rotation.set(0,0,0);
   temp.scale.set(width+.45,Math.max(.21,-bottom),.29);temp.updateMatrix();
   runner.setMatrixAt(i,temp.matrix);
  }
  runner.name='Alder timber deck / transverse sleepers';
  runner.receiveShadow=true;group.add(runner);
  const base=Math.floor(width/(diameter*.92));
  for(let level=0;level<levels;level++){
   const count=base-level*2;
   for(let i=0;i<count;i++){
    const d=diameter*mix(.77,1.14,rand());
    temp.position.set((i-(count-1)*.5)*diameter*.89+mix(-.065,.065,rand()),
     (level*.765+.47)*diameter+mix(-.045,.045,rand()),mix(-.59,.39,rand()));
    temp.rotation.set(mix(-.02,.02,rand()),mix(-.035,.035,rand()),rand()*Math.PI*2,'YXZ');
    temp.scale.set(d,d*mix(.91,1.09,rand()),length*mix(.77,1.07,rand()));temp.updateMatrix();
    logs.push({matrix:temp.matrix.clone(),bark:mix(.75,1.16,rand()),end:mix(.76,1.13,rand())});
   }
  }
  for(const [index,geometry] of forms.entries()){
   const mesh=new T.InstancedMesh(geometry,index?grain:bark,logs.length);
   for(const [i,log] of logs.entries()){
    mesh.setMatrixAt(i,log.matrix);mesh.setColorAt(i,color.setScalar(index?log.end:log.bark));
   }
   mesh.name=index?'Alder timber deck / photographed sawn ends':'Alder timber deck / tapered boles';
   if(!index)mesh.userData.logTransforms=visit=>{for(const log of logs)visit(log.matrix);};
   mesh.receiveShadow=true;mesh.castShadow=!low;group.add(mesh);
  }
 }
 const ready=canLoadCoastal()&&built.length?Promise.all([
  coastalTexture(T,'pine-bark.webp',true,true),
  coastalTexture(T,'woodland-v98/timber-end-color.webp'),
  low?null:coastalTexture(T,'woodland-v98/timber-end-normal.webp',false)
 ]).then(([b,n,surface])=>{
  if(disposed)return;
  bark.map=b;bark.needsUpdate=true;
  grain.color.setHex(0xe7d3b1);grain.map=n;grain.normalMap=surface;grain.normalScale.setScalar(.30);
  grain.needsUpdate=true;
 }).catch(error=>console.warn('Alder timber surfaces unavailable',error)):Promise.resolve();
 return {sites,ready,update(camera){
  for(const group of built)group.visible=group.position.distanceToSquared(camera.position)<(low?98:145)**2;
 },dispose(){
  disposed=true;
  for(const group of built){
   for(const mesh of group.children)mesh.dispose();
   parent.remove(group);
  }
  for(const geo of [...forms,sleepers])geo.dispose();
  for(const mat of [bark,grain,treated])mat.dispose();
 }};
}
