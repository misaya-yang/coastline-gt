// Short understorey in the mowing strip between the tall flowering colonies.
// Re-use the folded Blender grass meshes. Pool only the sections around the
// camera so the entire route never becomes a persistent array of grass stems.
import {bayinRiverFrame} from '../track/routes.mjs';
import {bayinPools,bayinPoolSpan} from './bayin-alluvium.mjs';

const clamp=x=>Math.min(1,Math.max(0,x));
const random=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const chunk=26;
export function swardBlocks(track,low){
 const sectors=Math.ceil(track.length/chunk),blocks=[];
 const step=track.length/sectors;
 for(let k=0;k<sectors;k++)for(const side of [-1,1]){
  const s=(k+.5)*step,q=track.sample(s),offset=side*(track.width+(low?8:11));
  const x=q.x+Math.cos(q.yaw)*offset,z=q.z-Math.sin(q.yaw)*offset;
  // Meadow drainage and wind exposure change over longer runs than one cell.
  const aspect=.55*Math.sin(x*.0137-z*.0182)+.45*Math.sin(z*.0371+x*.0161);
  const moisture=clamp(.69+.24*aspect-.0061*(q.y-19));
  const species=moisture>.58?'meadow':moisture<.29?'needle':'fescue';
  blocks.push({id:blocks.length,x,z,s,step,side,moisture,species,motif:(k+(side+1)/2)%2});
 }
 return blocks;
}

// Scatter irregular rafts instead of evenly spaced roadside rows. One pass
// through the same block always rebuilds the same contact points and colours.
export function visitSward(block,{track,surface,datum,river,habitat,low},emit){
 const {id,s,step,side,moisture}=block;
 const rng=random(Math.imul(id+7301,0x9e3779b1)),profile={};
 const groups=low?8:13;
 for(let i=0;i<groups;i++){
  const along=s+step*(rng()-.50);
  const q=track.sample(along);
  const dx=Math.sin(q.yaw),dz=Math.cos(q.yaw);
  const offset=2.6+(low?10:16)*rng()**1.25;
  const bx=q.x+side*dz*(track.width+offset),bz=q.z-side*dx*(track.width+offset);
  const depth=surface(bx,bz);
  if(!Number.isFinite(depth))continue;
  const site=habitat?.(bx,bz,depth,track.width+offset,profile);
  const lush=clamp(.26+.57*moisture+.58*(site?.damp||0)+.36*(site?.meadowCover||0)
    -.63*(site?.incision||0)-.49*(site?.sediment||0)-.12*rng());
  const n=Math.floor((low?13:20)*(1.+.94*lush)*(.67+.62*rng()));
  const long=2.7+4.2*rng(),short=1.1+2.1*rng(),slant=(rng()-.5)*1.37;
  const growth=(.45+.20*lush)*(.80+.52*rng());
  for(let j=0;j<n;j++){
   const angle=2.39996*j+.88*rng(),r=Math.sqrt(rng());
   const u=long*r*Math.sin(angle),v=short*r*Math.cos(angle)+u*slant;
   const x=bx+u*dx+v*dz,z=bz+u*dz-v*dx;
   const margin=datum.near(x,z).d-track.width;
   if(margin<2.48)continue;
   const a=river.at(x,z);
   if(Math.abs(a.u)<712&&Math.abs(a.d)<a.width+1.66)continue;
   const y=surface(x,z);
   if(!Number.isFinite(y)||bayinPools.some(p=>y<p.y+.16&&bayinPoolSpan(p,x,z)<1.06))continue;
   const gx=(surface(x+.4,z)-surface(x-.4,z))*1.25;
   const gz=(surface(x,z+.4)-surface(x,z-.4))*1.25;
   const grade=Math.hypot(gx,gz);
   if(grade>.57)continue;
   const h=growth*(.62+.68*rng())*(1.-.33*r)*(.68+.32*clamp((margin-2.48)/2.3));
   const width=(1.38+.72*rng())*(1.-.30*grade);
   emit(x,y-.029-.088*grade,z,h,width,gx,gz,lush,rng()*6.283185,.68+.39*rng());
  }
 }
}

export function mountSward(T,parent,meshes,material,options){
 const {track,low}=options,blocks=swardBlocks(track,low);
 const site={...options,river:bayinRiverFrame(track)};
 const limit=low?268:650,reach=low?39:52;
 const pool=[],active=new Map(),forms=new Map();
 const p=new T.Object3D(),up=new T.Vector3(0,1,0),axis=new T.Vector3();
 const rotation=new T.Quaternion(),colour=new T.Color(),point=new T.Vector3();
 const sizes={needle:.48,meadow:.27,fescue:.31};
 function form(row,detail){
  const key=row.species+'-'+row.motif+'-'+detail;
  if(!forms.has(key)){
   const g=meshes.get(key).clone();
   g.setAttribute('grassReach',new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(reach),1));
   forms.set(key,g);
  }
  return forms.get(key);
 }
 function place(row){
  const g=form(row,'far');
  let batch=pool.pop();
  if(!batch){
   batch=new T.InstancedMesh(g,material,limit);
   batch.name='Bayanbulak / grazed turf';
   batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
   batch.receiveShadow=true;
   batch.setColorAt(0,colour);
   batch.instanceColor.setUsage(T.DynamicDrawUsage);
   batch.boundingSphere=new T.Sphere();
   parent.add(batch);
  }
  batch.geometry=g;
  batch.count=0;
  const sphere=batch.boundingSphere;
  sphere.makeEmpty();
  visitSward(row,site,(x,y,z,h,width,gx,gz,lush,yaw,tone)=>{
   if(batch.count===limit)return;
   const i=batch.count++;
   p.position.set(x,y,z);
   p.quaternion.setFromAxisAngle(up,yaw);
   axis.set(-gx*.83,1,-gz*.83).normalize();
   p.quaternion.premultiply(rotation.setFromUnitVectors(up,axis));
   p.scale.set(width,h/sizes[row.species],width);
   p.updateMatrix();
   batch.setMatrixAt(i,p.matrix);
   batch.setColorAt(i,colour.setRGB(tone*(.88-.17*lush),tone*(.82+.06*lush),tone*.59));
   sphere.expandByPoint(point.copy(p.position));
  });
  batch.visible=batch.count>0;
  sphere.radius+=1.7;
  batch.instanceMatrix.needsUpdate=batch.instanceColor.needsUpdate=true;
  active.set(row,batch);
 }
 let oldX=Infinity,oldZ=Infinity;
 return {
  update(camera){
   const {x,z}=camera.position;
   if((x-oldX)**2+(z-oldZ)**2<4)return;
   oldX=x;oldZ=z;
   for(const [row,batch] of active){
    if((x-row.x)**2+(z-row.z)**2<(reach+33)**2)continue;
    batch.visible=false;pool.push(batch);active.delete(row);
   }
   for(const row of blocks){
    const d2=(x-row.x)**2+(z-row.z)**2;
    if(d2>(reach+26)**2)continue;
    if(!active.has(row))place(row);
    const batch=active.get(row);
    batch.geometry=form(row,!low&&d2<24**2?'mid':'far');
   }
  },
  dispose(){
   for(const batch of [...pool,...active.values()]){batch.removeFromParent();batch.dispose();}
   for(const geometry of forms.values())geometry.dispose();
   active.clear();forms.clear();pool.length=0;
  }
 };
}
