// Individual, yieldable roadside parts live outside the continuous W-beam
// collision grid. The same measured pivot drives contact and rendering.
// The index is shared by synchronous road furniture and later streamed parts.
const registries=new WeakMap(),cell=12;
export function postRegistry(track){
 if(registries.has(track))return registries.get(track);
 const byId=new Map(),cells=new Map(),moving=new Set(),fallen=new Set();
 const ix=x=>Math.floor(x/cell),key=(i,j)=>i*65536+j;
 let widest=0;
 function add(post){
  if(byId.has(post.id))throw Error('Duplicate roadside post '+post.id);
  const k=key(ix(post.x),ix(post.z));
  if(!cells.has(k))cells.set(k,new Set());
  cells.get(k).add(post);byId.set(post.id,post);
  widest=Math.max(widest,post.radius);
  return ()=>{byId.delete(post.id);cells.get(k).delete(post);};
 }
 function query({minX,maxX,minZ,maxZ},out=[]){
  out.length=0;
  for(let i=ix(minX-widest);i<=ix(maxX+widest);i++)for(let j=ix(minZ-widest);j<=ix(maxZ+widest);j++){
   const bucket=cells.get(key(i,j));if(!bucket)continue;
   for(const p of bucket)if(!p.hit&&p.x>=minX-p.radius&&p.x<=maxX+p.radius&&p.z>=minZ-p.radius&&p.z<=maxZ+p.radius)out.push(p);
  }
  return out;
 }
 function hitPost(id,impact){
  const p=byId.get(id);if(!p||p.hit)return false;
  p.hit=true;p.hitBy(impact);return true;
 }
 function tick(dt){
  for(const a of moving)if(a.advance(dt))moving.delete(a);
 }
 function reset(){
  for(const p of byId.values())p.hit=false;
  for(const a of fallen)a.restore();
  moving.clear();fallen.clear();
 }
 const api={add,tick,reset,move(a){moving.add(a);fallen.add(a);}};
 track.postContactsIn=query;track.hitPost=hitPost;
 registries.set(track,api);return api;
}

// Attach disparate instances of pole, lens, backing, fasteners and front
// plate to one root. No additional mesh or per-frame scan of stationary posts.
export function hinge(T,track,id,[x,y,z],height,feet,kind='delineator'){
 const rack=postRegistry(track),parts=[],posts=[];
 let t,span,theta,axis,transform;
 const assembly={advance,restore,mount,face};
 function mount(mesh,index){
  const rest=new T.Matrix4();mesh.getMatrixAt(index,rest);
  const next=new T.Matrix4();
  parts.push(m=>{
   mesh.setMatrixAt(index,m?next.multiplyMatrices(m,rest):rest);
   mesh.instanceMatrix.needsUpdate=true;
  });
 }
 function face(geometry,offset){
  const {position,normal}=geometry.attributes;
  const corners=[],v=new T.Vector3();
  for(let i=offset;i<offset+4;i++)corners.push([i,new T.Vector3().fromBufferAttribute(position,i),new T.Vector3().fromBufferAttribute(normal,i)]);
  parts.push(m=>{
   for(const [i,p,n] of corners){
    v.copy(p);if(m)v.applyMatrix4(m);position.setXYZ(i,v.x,v.y,v.z);
    v.copy(n);if(m)v.transformDirection(m);normal.setXYZ(i,v.x,v.y,v.z);
   }
   position.needsUpdate=true;normal.needsUpdate=true;
  });
 }
 function hitBy({dirX,dirZ,speed}){
  for(const p of posts)p.hit=true;
  t=0;span=Math.max(.14,.44-.011*speed);
  theta=kind==='sign'?1.39:1.49;
  axis=new T.Vector3(dirZ,0,-dirX).normalize();
  if(axis.lengthSq()<.5)axis.set(1,0,0);
  transform=new T.Matrix4();rack.move(assembly);
 }
 function advance(dt){
  t=Math.min(span,t+dt);
  const u=t/span;
  transform.makeRotationAxis(axis,theta*(1-(1-u)**2));
  const e=transform.elements;
  transform.setPosition(x-(e[0]*x+e[4]*y+e[8]*z),y-(e[1]*x+e[5]*y+e[9]*z),z-(e[2]*x+e[6]*y+e[10]*z));
  for(const apply of parts)apply(transform);
  return t>=span;
 }
 function restore(){for(const apply of parts)apply(null);}
 for(const [i,[px,pz,radius]] of feet.entries()){
  const post={id:id+':'+i,kind,x:px,z:pz,minY:y,maxY:y+height,radius,hit:false,hitBy};
  posts.push(post);rack.add(post);
 }
 return assembly;
}
