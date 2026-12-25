// Racing can continue using the original SVJ silhouette on a transient mesh
// failure; the model studio must never present/cache that substitute as the authored car.
export function requireShowroomCar(item,car){
 const root=car.root;
 if(car.model!==item.id||car.fallback===true){root.removeFromParent();throw Error('showroom model unavailable: '+item.id);}
 return root;
}
// Only retain two complete showroom rigs. Individual loaders may cache source
// buffers for the session, but obsolete rigs no longer own live GPU objects.
export function createShowroomCache(limit=2){
 const entries=new Map();let serial=0,closed=false;
 async function get(key,build,retire,isSelected){
  if(closed)throw new Error('showroom closed');
  let e=entries.get(key);
  if(!e){
   e={pending:null,root:null,stamp:0,retire};entries.set(key,e);
   e.pending=Promise.resolve().then(build).then(root=>{
    if(closed){retire(root,[]);throw new Error('showroom closed');}
    e.root=root;return root;
   });
  }
  e.stamp=++serial;
  try{
   const root=await e.pending;
   while([...entries.values()].filter(a=>a.root).length>limit){
    const old=[...entries].filter(([k,v])=>v.root&&!isSelected(k)).sort((a,b)=>a[1].stamp-b[1].stamp)[0];
    if(!old)break;
    const [victim,row]=old;entries.delete(victim);
    retire(row.root,[...entries.values()].map(o=>o.root).filter(Boolean));
   }
   return root;
  }catch(error){if(entries.get(key)===e)entries.delete(key);throw error;}
 }
 function dispose(){
  closed=true;
  for(const [key,e] of entries){
   entries.delete(key);
   if(e.root)e.retire(e.root,[...entries.values()].map(o=>o.root).filter(Boolean));
  }
 }
 return {get,dispose,get retained(){return [...entries.values()].filter(e=>e.root).length;}};
}
export function retireShowroomCar(root,retained){
 const keep=new Set(),retired=new Set();
 const refs=(object,yieldRef)=>object.traverse(o=>{
  if(o.geometry)yieldRef(o.geometry);
  // The tyre flex pass owns a custom shadow material shared by the
  // four corners. Follow the same references on both sides of an eviction.
  for(const source of [o.material,o.customDepthMaterial,o.customDistanceMaterial]){
   if(!source)continue;
   for(const mat of Array.isArray(source)?source:[source]){
    if(!mat)continue;
    yieldRef(mat);for(const val of Object.values(mat))if(val?.isTexture)yieldRef(val);
   }
  }
 });
 for(const a of retained)refs(a,v=>keep.add(v));
 root.removeFromParent();refs(root,v=>{if(!keep.has(v)&&!retired.has(v)){retired.add(v);v.dispose?.();}});
}
