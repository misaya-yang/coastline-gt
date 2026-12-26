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

// The cut sod forms connected stands on the wide lower benches. Jittered
// samples divide the short turf between the taller, separately rooted seed
// heads. A shared continuous cover field crosses sector boundaries.
export function visitSward(block,{track,surface,datum,river,habitat,low},emit){
 const {id,s,step,side,moisture}=block;
 const rng=random(Math.imul(id+7301,0x9e3779b1)),profile={},soil=[0,0];
 const lanes=low?14:24;
 for(let i=0;i<lanes;i++){
  const along=s+step*((i+.5)/lanes-.5);
  const q=track.sample(along),dx=Math.sin(q.yaw),dz=Math.cos(q.yaw);
  const shelter=.5+.29*Math.cos(q.x*.126+q.z*.079+side)+.21*Math.sin(q.x*.047-q.z*.042);
  const depth=(low?12.1:14.7)+(low?6.3:7.1)*shelter;
  let growth=0,erosion=0;
  for(let j=0,start=3.37;start<depth;j++){
   const stride=(low?1.19:.72)+.038*start;
   const offset=side*(track.width+start+stride*rng());
   start+=stride;
   const jitter=(rng()-.5)*step/lanes;
   const x=q.x+dz*offset+dx*jitter,z=q.z-dx*offset+dz*jitter;
   const y=surface(x,z);
   if(!Number.isFinite(y))continue;
   if(j%6===0){
    const site=habitat?.(x,z,y,Math.abs(offset),profile);
    habitat?.soil?.(x,z,soil);
    const moistureAtRoot=Math.max((site?.damp||0),soil[0]/255);
    erosion=clamp(.65*(site?.incision||0)+.41*(site?.sediment||0)+soil[1]/313);
    growth=clamp(.26+.39*moisture+.37*moistureAtRoot+.27*(site?.meadowCover||0)
     +.19*shelter-.71*erosion);
   }
   const wind=.44*Math.sin(.31*x-.17*z+.79*Math.cos(.19*z))+
    .32*Math.cos(.48*x+.36*z)+.24*Math.sin(.73*x+.94*z);
   const cover=clamp(.14+.65*growth+.56*wind-.18*erosion+.10*shelter);
   if(rng()>.24+.76*cover)continue;
   const margin=datum.near(x,z).d-track.width;
   if(margin<3.40)continue;
   const a=river.at(x,z);
   if(Math.abs(a.u)<712&&Math.abs(a.d)<a.width+1.66)continue;
   if(bayinPools.some(p=>y<p.y+.16&&bayinPoolSpan(p,x,z)<1.06))continue;
   const gx=(surface(x+.4,z)-surface(x-.4,z))*1.25;
   const gz=(surface(x,z+.4)-surface(x,z-.4))*1.25;
   const grade=Math.hypot(gx,gz);
   if(grade>.57)continue;
   // Low, close-cropped grass turns into a deeper windward mat. The random
   // rotation is a perturbation of the leaning direction of each stand.
   const edge=clamp((margin-3.40)/2.16);
   const h=(.22+.30*growth+.20*wind+.10*shelter)*(.70+.58*rng())*(.64+.36*edge);
   const width=(.96+.53*rng()+.25*cover)*(low?1.18:1)*(1.-.43*grade);
   const tone=.58+.32*rng()+.09*wind+.13*shelter;
   emit(x,y-.027-.104*grade,z,Math.max(.17,h),width,gx,gz,growth,
    -.36+.62*wind+4.08*(rng()-.5),tone);
  }
 }
}

export function mountSward(T,parent,meshes,material,options){
 const {track,low}=options,blocks=swardBlocks(track,low);
 const site={...options,river:bayinRiverFrame(track)};
 const turf=meshes.has('tussock-0-mid');
 const limit=low?208:504,reach=low?43:63;
 const pool=[],active=new Map(),forms=new Map();
 const p=new T.Object3D(),up=new T.Vector3(0,1,0),axis=new T.Vector3();
 const rotation=new T.Quaternion(),colour=new T.Color(),point=new T.Vector3();
 const sizes={needle:.48,meadow:.27,fescue:.31};
 function form(row,detail){
  const key=(turf?'tussock':row.species)+'-'+row.motif+'-'+detail;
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
   axis.set(-gx*.96,1,-gz*.96).normalize();
   p.quaternion.premultiply(rotation.setFromUnitVectors(up,axis));
   p.scale.set(width,h/(turf?.52:sizes[row.species]),width);
   p.updateMatrix();
   batch.setMatrixAt(i,p.matrix);
   batch.setColorAt(i,colour.setRGB(tone*(1.13-.32*lush),tone*(.85+.014*lush),tone*(.56+.14*lush)));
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
    batch.geometry=form(row,!low&&d2<32**2?'mid':'far');
   }
  },
  dispose(){
   for(const batch of [...pool,...active.values()]){batch.removeFromParent();batch.dispose();}
   for(const geometry of forms.values())geometry.dispose();
   active.clear();forms.clear();pool.length=0;
  }
 };
}
