// Optional CC0 Bayin AI grid. No racer-page boot path imports this module.
// All source units have been normalized to the same 4.06 m × 1.70 m collision envelope as the AI.
const instances=new WeakMap();
async function read(file){const r=await fetch(new URL(file,import.meta.url));if(!r.ok)throw Error('Rally art: '+r.status+' '+file);return r}
const inOrder=['coupe_basalto','hatchback_agata','wagon_chapada'];
export function parseGridGeometry(T,records,data){
 const a=new DataView(data),result=[];
 for(const m of records){
  const parts={};
  for(const [name,start,n,ni] of m.parts){
   let offset=start;
   const pos=new Float32Array(n*3);for(let i=0;i<pos.length;i++,offset+=2)pos[i]=a.getInt16(offset,true)/4096;
   const norm=new Int8Array(data.slice(offset,offset+n*3));offset+=n*3;
   const uv=new Uint16Array(n*2);for(let i=0;i<uv.length;i++,offset+=2)uv[i]=a.getUint16(offset,true);
   const color=new Uint8Array(data.slice(offset,offset+n*3));offset+=n*3;
   const idx=new Uint16Array(ni);for(let i=0;i<ni;i++,offset+=2)idx[i]=a.getUint16(offset,true);
   const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('normal',new T.BufferAttribute(norm,3,true));geo.setAttribute('uv',new T.BufferAttribute(uv,2,true));geo.setAttribute('color',new T.BufferAttribute(color,3,true));geo.setIndex(new T.BufferAttribute(idx,1));geo.computeBoundingSphere();parts[name]=geo;
  }
  result.push({...m,parts});
 }
 return result;
}
export async function loadRallyKits(T){
 let pending=instances.get(T);if(pending)return pending;
 pending=(async()=>{
  const [rows,bin,...maps]=await Promise.all([(await read('grid.json')).json(),(async()=>{const res=await read('grid.bin.gz');const ab=await res.arrayBuffer();if(new Uint8Array(ab,0,2)[0]!==31)return ab;return new Response(new Blob([ab]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()})(),...inOrder.map(id=>new T.TextureLoader().loadAsync(new URL(id+'.webp',import.meta.url).href))]);
  const resources=parseGridGeometry(T,rows,bin);
  return resources.map((row,i)=>{
   const map=maps[i];map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;map.needsUpdate=true;
   return {row,paint:new T.MeshStandardMaterial({map,vertexColors:true,roughness:.53,metalness:.12}),tyre:new T.MeshStandardMaterial({map,vertexColors:true,roughness:.73,metalness:.09}),brakeTemplate:new T.MeshStandardMaterial({map,color:0xef5155,vertexColors:true,roughness:.4,emissive:0xea2617,emissiveIntensity:.10})};
  })
 })();instances.set(T,pending);try{return await pending}catch(e){instances.delete(T);throw e}
}
export function buildRallyKit(T,{row:r,paint,tyre,brakeTemplate}){
 const origin=new T.Group(),shell=new T.Group(),brakes=brakeTemplate.clone();origin.name='Bayin grid | '+r.id;
 const skin=new T.Mesh(r.parts.shell,paint);skin.castShadow=true;skin.receiveShadow=true;shell.add(skin,new T.Mesh(r.parts.stop,brakes));origin.add(shell);
 const wheels=r.wheels.map(([kind,x,y,z])=>{const pivot=new T.Group(),wheel=new T.Mesh(r.parts[kind],tyre);pivot.position.set(x,y,z);pivot.add(wheel);origin.add(pivot);return{pivot,wheel,front:z>0}});
 return {origin,shell,wheels,update({roll,pitch,spin,turn,brake}){shell.rotation.set(pitch,0,roll);brakes.emissiveIntensity=.10+1.70*brake;for(const w of wheels){w.pivot.rotation.y=w.front?turn:0;w.wheel.rotation.x=spin}}};
}
