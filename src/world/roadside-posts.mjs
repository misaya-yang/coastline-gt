// Individual, yieldable roadside parts live outside the continuous W-beam
// collision grid. The same measured pivot drives contact and rendering.
// The index is shared by synchronous road furniture and later streamed parts.
const registries=new WeakMap(),cell=12;
export function postRegistry(track){
 if(registries.has(track))return registries.get(track);
 const byId=new Map(),cells=new Map(),moving=new Set(),fallen=new Set();
 const ix=x=>Math.floor(x/cell),key=(i,j)=>i*65536+j;
 let widest=0,generation=0;
 function add(post){
  if(byId.has(post.id))throw Error('Duplicate roadside post '+post.id);
  const k=key(ix(post.x),ix(post.z));
  if(!cells.has(k))cells.set(k,new Set());
  cells.get(k).add(post);byId.set(post.id,post);
  widest=Math.max(widest,post.radius);
  return ()=>{
   if(byId.get(post.id)!==post)return;
   byId.delete(post.id);const bucket=cells.get(k);
   bucket.delete(post);if(!bucket.size)cells.delete(k);
  };
 }
 function query({minX,maxX,minZ,maxZ},out=[]){
  out.length=0;
  for(let i=ix(minX-widest);i<=ix(maxX+widest);i++)for(let j=ix(minZ-widest);j<=ix(maxZ+widest);j++){
   const bucket=cells.get(key(i,j));if(!bucket)continue;
   for(const p of bucket)if(!p.hit&&p.enabled!==false&&p.x>=minX-p.radius&&p.x<=maxX+p.radius&&p.z>=minZ-p.radius&&p.z<=maxZ+p.radius)out.push(p);
  }
  return out;
 }
 function hitPost(id,impact){
  const p=byId.get(id);if(!p||p.hit||p.enabled===false)return false;
  p.hit=true;p.hitBy(impact);return true;
 }
 function tick(dt){
  for(const a of moving)if(a.advance(dt))moving.delete(a);
 }
 function reset(){
  generation++;
  for(const p of byId.values())p.hit=false;
  for(const a of fallen)a.restore();
  moving.clear();fallen.clear();
 }
 const api={add,tick,reset,get generation(){return generation;},move(a){moving.add(a);fallen.add(a);},
  retire(id){byId.get(id)?.assembly?.dispose();},
  forget(a){moving.delete(a);fallen.delete(a);}
 };
 track.postContactsIn=query;track.hitPost=hitPost;
 registries.set(track,api);return api;
}

// Attach disparate instances of pole, lens, backing, fasteners and front
// plate to one root. No additional mesh or per-frame scan of stationary posts.
export function hinge(T,track,id,[x,y,z],height,feet,kind='delineator'){
 const rack=postRegistry(track),parts=[],posts=[],unregister=[];
 let t,span,theta,axis,transform,speed=0,disposed=false,seatY=y,pivotY=y;
 // A backed sign's panel centre sits several centimetres in front of its
 // supports. Rotate about the socket line, not the middle of the sheet.
 if(kind==='sign'&&feet.length){
  x=feet.reduce((sum,p)=>sum+p[0],0)/feet.length;
  z=feet.reduce((sum,p)=>sum+p[1],0)/feet.length;
 }
 const assembly={advance,restore,mount,face,object,dispose,
  enable(on){for(const p of posts)p.enabled=on;},
  footing(index,bed){
   const p=posts[index];
   seatY+=(bed-p.minY)/posts.length;p.minY=bed;
  }
 };
 function bind(apply){
  // Optional sockets and sheet backs can arrive after their post fell, or
  // after a survey-specific replacement retired the original fixture.
  if(!disposed)parts.push(apply);
  if(disposed||transform)apply(transform);
 }
 function mount(mesh,index,fixed=false){
  const rest=new T.Matrix4();mesh.getMatrixAt(index,rest);
  const next=new T.Matrix4();
  bind(m=>{
   if(fixed&&!disposed)return;
   if(disposed)next.makeScale(0,0,0);
   else if(m)next.multiplyMatrices(m,rest);
   mesh.setMatrixAt(index,disposed||m?next:rest);
   mesh.instanceMatrix.needsUpdate=true;
  });
 }
 // Standalone world-space meshes and complete groups use the same pivot
 // as instances. Keep their unclipped component transforms for a restart.
 function object(node){
  node.updateMatrix();const rest=node.matrix.clone(),next=new T.Matrix4();
  bind(m=>{
   if(disposed)return;
   (m?next.multiplyMatrices(m,rest):rest).decompose(node.position,node.quaternion,node.scale);
   node.updateMatrix();
  });
 }
 function face(geometry,offset){
  const {position,normal}=geometry.attributes;
  const corners=[],v=new T.Vector3();
  for(let i=offset;i<offset+4;i++)corners.push([i,new T.Vector3().fromBufferAttribute(position,i),new T.Vector3().fromBufferAttribute(normal,i)]);
  bind(m=>{
   if(disposed)return;
   for(const [i,p,n] of corners){
    v.copy(p);if(m)v.applyMatrix4(m);position.setXYZ(i,v.x,v.y,v.z);
    v.copy(n);if(m)v.transformDirection(m);normal.setXYZ(i,v.x,v.y,v.z);
   }
   position.needsUpdate=true;normal.needsUpdate=true;
  });
 }
 function hitBy({dirX,dirZ,speed:impactSpeed}){
  for(const p of posts)p.hit=true;
  pivotY=seatY;speed=impactSpeed;t=0;span=Math.max(.14,.44-.011*speed);
  theta=kind==='sign'?1.39:1.49;
  axis=new T.Vector3(dirZ,0,-dirX).normalize();
  if(axis.lengthSq()<.5)axis.set(1,0,0);
  transform=new T.Matrix4();rack.move(assembly);
 }
 function advance(dt){
  t=Math.min(span,t+dt);
  const u=t/span;
  // A front bumper sweeps a thin shaft out of its path much faster than
  // gravity would topple it. Keep a slow tip-over for a walking pace tap.
  const sweep=Math.atan2(speed*t,.235);
  transform.makeRotationAxis(axis,Math.min(theta,Math.max(sweep,theta*(1-(1-u)**2))));
  const e=transform.elements;
  transform.setPosition(x-(e[0]*x+e[4]*pivotY+e[8]*z),pivotY-(e[1]*x+e[5]*pivotY+e[9]*z),z-(e[2]*x+e[6]*pivotY+e[10]*z));
  for(const apply of parts)apply(transform);
  return t>=span;
 }
 function restore(){transform=null;for(const apply of parts)apply(null);}
 function dispose(){
  if(disposed)return;
  for(const remove of unregister)remove();
  rack.forget(assembly);disposed=true;
  for(const apply of parts)apply(null);
  parts.length=0;
 }
 for(const [i,[px,pz,radius,minY=y]] of feet.entries()){
  const post={id:id+':'+i,kind,x:px,z:pz,minY,maxY:y+height,radius,hit:false,hitBy,assembly};
  posts.push(post);unregister.push(rack.add(post));
 }
 return assembly;
}
