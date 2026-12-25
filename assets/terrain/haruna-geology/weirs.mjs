import {decodeCoastalGeometry} from '../coastal-scans.mjs';
import {stoneWeirs} from './forest-ravine-plan.mjs';

export function decodeHarunaWeirs(T,buffer){
 const view=new DataView(buffer),meshes=[];
 let offset=0;
 for(const site of stoneWeirs){
  if(offset+4>view.byteLength)throw Error('Missing Haruna weir geometry');
  const bytes=view.getUint32(offset,true);
  offset+=4;
  if(bytes<12||offset+bytes>view.byteLength)throw Error('Invalid Haruna weir geometry');
  meshes.push(decodeCoastalGeometry(T,buffer.slice(offset,offset+bytes)));
  offset+=bytes;
 }
 if(offset!==view.byteLength)throw Error('Unexpected Haruna weir payload');
 return meshes;
}

export function harunaWeirElevation(site,geometry,ground,low){
 const base=ground(site.x,site.z);
 if(!low)return base;
 const samples=[],{position}=geometry.attributes;
 const c=Math.cos(site.angle),s=Math.sin(site.angle);
 for(let i=0;i<position.count;i+=3){
  const y=position.getY(i),z=position.getZ(i);
  if(y>.03||z<-1.65)continue;
  const x=position.getX(i);
  samples.push(base+y-ground(site.x+c*x+s*z,site.z-s*x+c*z));
 }
 samples.sort((a,b)=>a-b);
 // The wider terrain triangles can cut a little farther into the gully.
 // Set the buried stone course against that tier's actual ground.
 const support=samples[Math.floor(samples.length*.63)]??0;
 return base-Math.max(0,Math.min(.93,support+.19));
}

export function installHarunaWeirs(T,parent,ground,low,wet,surfaces){
 if(!surfaces)return ()=>{};
 const root=new T.Group();
 root.name='Haruna west ravine / two dry-stacked check dams';
 parent.add(root);
 const [{x,z}]=stoneWeirs;
 let load;
 return camera=>{
  if(!camera?.position)return;
  root.visible=Math.hypot(camera.position.x-x,camera.position.z-z)<205;
  if(!root.visible||load)return;
  const file=new URL(low?'./west-weirs-low.bin.gz':'./west-weirs-high.bin.gz',import.meta.url);
  const geometry=fetch(file,{signal:AbortSignal.timeout(14000)}).then(async response=>{
   if(!response.ok)throw Error('Haruna weir HTTP '+response.status);
   const raw=await response.arrayBuffer();
   const magic=new Uint8Array(raw,0,2);
   const buffer=magic[0]===31&&magic[1]===139?await new Response(
    new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():raw;
   return decodeHarunaWeirs(T,buffer);
  });
  load=Promise.all([geometry,surfaces]).then(([geometries,[map,normalMap]])=>{
   const material=new T.MeshStandardMaterial({map,normalMap,color:wet?0x7d8278:0x94978d,
    normalScale:new T.Vector2(.63,.63),roughness:wet?.88:.98,envMapIntensity:.14});
   for(const [i,site] of stoneWeirs.entries()){
    const mesh=new T.Mesh(geometries[i],material);
    mesh.name='West ravine / stepped stone check dam '+(i+1);
    mesh.position.set(site.x,harunaWeirElevation(site,geometries[i],ground,low),site.z);
    mesh.rotation.y=site.angle;
    mesh.receiveShadow=true;
    mesh.castShadow=!low;
    root.add(mesh);
   }
  }).catch(error=>console.warn('Haruna weir asset unavailable',error));
 };
}
