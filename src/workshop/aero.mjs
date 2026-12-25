import {exteriorSurface} from '../vehicles/exterior.mjs';

const models=['930','f40','amggt','chiron','gt3','gtr','r8','svj'];
const styles=['street','track','drift','rally'];
const exhausts=['sport','race'];
const variants=[...styles,...exhausts];
const finishes=['composite','paint','hardware','stainless','titanium','inside'];

export function decodeAero(T,bytes){
  const stream=new DataView(bytes);
  if(bytes.byteLength<8||stream.getUint32(0)!==0x41455232||stream.getUint32(4,true)!==variants.length){
    throw new Error('Invalid workshop aero header');
  }
  let offset=8;
  const decoded=new Map();
  const allocated=[];
  try{
    for(const [id,variant] of variants.entries()){
      if(offset+8>stream.byteLength||stream.getUint32(offset,true)!==id)throw Error('Invalid aero variant');
      const batchCount=stream.getUint32(offset+4,true);
      if(!batchCount||batchCount>finishes.length)throw Error('Invalid aero batch count');
      offset+=8;
      const groups=[];
      for(let i=0;i<batchCount;i++){
        if(offset+12>stream.byteLength)throw Error('Incomplete aero geometry');
        const mat=stream.getUint32(offset,true),count=stream.getUint32(offset+4,true),total=stream.getUint32(offset+8,true);
        offset+=12;
        if(mat>=finishes.length||groups.some(g=>g.mat===mat)||count<3||count>12000||total<3||total%3||
           offset+count*9+total*2>stream.byteLength)throw Error('Invalid aero geometry');
        const positions=new Float32Array(count*3),normals=new Int8Array(count*3);
        for(let vertex=0;vertex<count;vertex++,offset+=9){
          for(let component=0;component<3;component++){
            positions[vertex*3+component]=stream.getInt16(offset+component*2,true)*.0001;
            normals[vertex*3+component]=stream.getInt8(offset+6+component);
          }
        }
        const indices=new Uint16Array(total);
        for(let index=0;index<total;index++,offset+=2){
          const value=stream.getUint16(offset,true);
          if(value>=count)throw Error('Invalid aero index');
          indices[index]=value;
        }
        const geometry=new T.BufferGeometry();
        allocated.push(geometry);
        geometry.setAttribute('position',new T.BufferAttribute(positions,3));
        geometry.setAttribute('normal',new T.BufferAttribute(normals,3,true));
        geometry.setIndex(new T.BufferAttribute(indices,1));
        geometry.computeBoundingBox();
        geometry.computeBoundingSphere();
        groups.push({mat,geometry});
      }
      decoded.set(variant,groups);
    }
    if(offset+4>stream.byteLength)throw Error('Missing exhaust outlet positions');
    const count=stream.getUint32(offset,true);
    offset+=4;
    if(count<1||count>4||offset+count*20!==stream.byteLength)throw Error('Invalid exhaust outlet count');
    const outlets=new Map();
    for(const preset of exhausts){
      const rows=[];
      for(let i=0;i<count;i++,offset+=10){
        const point=Array.from({length:5},(_,axis)=>stream.getInt16(offset+axis*2,true)*.0001);
        if(Math.abs(point[0])>1.15||point[1]<.12||point[1]>.85||point[2]>-1.8||point[2]<-2.65||
            point[3]<.012||point[4]<.012)throw Error('Invalid tailpipe fitting coordinate');
        rows.push(point);
      }
      outlets.set(preset,rows);
    }
    return {decoded,outlets};
  }catch(error){
    for(const geometry of allocated)geometry.dispose();
    throw error;
  }
}

async function loadAero(T,model,low,signal){
  const url=new URL(`../../assets/workshop/aero/${model}${low?'-low':''}.bin.gz`,import.meta.url);
  const response=await fetch(url,{signal});
  if(!response.ok)throw Error('Workshop aero asset HTTP '+response.status);
  let bytes=await response.arrayBuffer();
  if(bytes.byteLength>=2&&new DataView(bytes).getUint16(0)===0x1f8b){
    bytes=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  return decodeAero(T,bytes);
}

function buildFinishes(T,base,low){
  const matte=(name,color,roughness,metalness)=>
    new T.MeshStandardMaterial({name:'Workshop / '+name,color,roughness,metalness,envMapIntensity:.84});
  const composite=matte('satin carbon composite',0x232731,.36,.24);
  const paint=new T.MeshPhysicalMaterial({
    name:'Workshop / paint-matched aero',color:base?.color??0x6c6570,roughness:.26,metalness:.53,
    clearcoat:.91,clearcoatRoughness:.16,envMapIntensity:.98
  });
  paint.userData.coastWorkshopPaint='aero';
  const hardware=matte('machined anodized brackets and fasteners',0x686c71,.41,.64);
  const stainless=matte('rolled brushed stainless',0xbbb6ac,.31,.83);
  const titanium=matte('heat-coloured titanium',0x827883,.36,.79);
  const inside=matte('recessed silencer throat',0x211e20,.91,.08);
  // At close range the weave follows the part-local composite laminate.
  // Smoothly filtered frequencies avoid tyre-height moire at chase distance.
  if(!low){
    composite.customProgramCacheKey=()=> 'coast-aero-weave';
    composite.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <common>',
        '#include <common>\nvarying vec3 vCoastPart,vCoastPartNormal;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvCoastPart=position;vCoastPartNormal=normal;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',
        '#include <common>\nvarying vec3 vCoastPart,vCoastPartNormal;')
        .replace('#include <color_fragment>',`#include <color_fragment>
vec3 fabNormal=abs(normalize(vCoastPartNormal));
vec2 fabPosition=fabNormal.y>.68 ? vCoastPart.xz :
                 (fabNormal.x>fabNormal.z ? vCoastPart.zy : vCoastPart.xy);
vec2 fibre=mat2(.7071,-.7071,.7071,.7071)*fabPosition*317.;
float resolved=1.-smoothstep(.22,.61,max(fwidth(fibre.x),fwidth(fibre.y)));
float weave=(sin(fibre.x*6.28318)*cos(fibre.y*6.28318))*.5+.5;
diffuseColor.rgb*=1.+(weave-.50)*.18*resolved;
        `);
    };
  }
  return [composite,paint,hardware,stainless,titanium,inside];
}

function fittedPlume(T,stock,originalPorts,ports){
  const stride=stock.attributes.position.count/originalPorts.length;
  const segmentIndices=stock.index.count/originalPorts.length;
  const ring=stock.attributes.gasRing,uv=stock.attributes.uv;
  const xyz=new Float32Array(stride*ports.length*3),shape=new Float32Array(xyz.length);
  const uvs=new Float32Array(stride*ports.length*2),phase=new Float32Array(stride*ports.length);
  const indices=new Uint16Array(segmentIndices*ports.length);
  const [,,,originalRx,originalRy]=originalPorts[0];
  for(let j=0;j<ports.length;j++){
    const [x,y,z,rx,ry]=ports[j],base=j*stride;
    for(let i=0;i<stride;i++){
      const v=base+i;
      xyz.set([x,y,z],v*3);
      shape.set([ring.getX(i)*rx/originalRx,ring.getY(i)*ry/originalRy,ring.getZ(i)],v*3);
      uvs.set([uv.getX(i),uv.getY(i)],v*2);
      phase[v]=j*.61803399;
    }
    for(let i=0;i<segmentIndices;i++)indices[j*segmentIndices+i]=stock.index.getX(i)+base;
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(xyz,3));
  geometry.setAttribute('gasRing',new T.BufferAttribute(shape,3));
  geometry.setAttribute('portPhase',new T.BufferAttribute(phase,1));
  geometry.setAttribute('uv',new T.BufferAttribute(uvs,2));
  geometry.setIndex(new T.BufferAttribute(indices,1));
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius+=.60;
  return geometry;
}

/** Mount selected geometry under the sprung body. Returns promptly for stock. */
export async function createAero(T,car,carId,{low=false}={}){
  const model=carId??car?.model;
  const skin=car?.root?.getObjectByName(model+' | coachwork');
  if(!models.includes(model)||car?.fallback||!skin){
    return {async update(){},dispose(){}};
  }
  const controller=new AbortController();
  const root=new T.Group();
  root.name='Workshop / aero and exhaust';
  skin.add(root);
  let materials,loaded,loading,revision=0,closed=false;
  const groups=new Map();
  const plume=skin.children.find(child=>child.userData.exhaustPorts&&child.geometry?.attributes.gasRing);
  const stockPlume=plume?.geometry,stockPorts=plume?.userData.exhaustPorts;
  const plumeVariants=new Map();

  function applyPlume(variant){
    if(!plume)return;
    if(!variant){
      plume.geometry=stockPlume;
      plume.userData.exhaustPorts=stockPorts;
      return;
    }
    const ports=loaded.outlets.get(variant);
    if(!plumeVariants.has(variant))plumeVariants.set(variant,fittedPlume(T,stockPlume,stockPorts,ports));
    plume.geometry=plumeVariants.get(variant);
    plume.userData.exhaustPorts=ports;
  }

  function install(variant){
    if(groups.has(variant))return groups.get(variant);
    const group=new T.Group();
    group.name='Workshop / '+variant;
    for(const {mat,geometry} of loaded.decoded.get(variant)){
      const mesh=new T.Mesh(geometry,materials[mat]);
      mesh.name=group.name+' / '+finishes[mat];
      mesh.castShadow=mat<=1&&!low;
      mesh.receiveShadow=true;
      group.add(mesh);
    }
    groups.set(variant,group);
    return group;
  }

  return {
    async update(build={}){
      if(closed)return;
      const request=++revision;
      const aero=styles.includes(build?.aero)?build.aero:null;
      const exhaust=exhausts.includes(build?.exhaust)?build.exhaust:null;
      if(!aero&&!exhaust){
        root.clear();
        applyPlume(null);
        return;
      }
      if(!loaded){
        loading??=loadAero(T,model,low,controller.signal).then(result=>{
          if(closed){
            for(const entries of result.decoded.values())for(const part of entries)part.geometry.dispose();
          }else{
            loaded=result;
          }
        }).catch(error=>{
          if(!controller.signal.aborted)throw error;
        }).finally(()=>{loading=null;});
        await loading;
      }
      if(closed||request!==revision)return;
      if(!materials){
        const base=skin.children.find(child=>child.isMesh&&exteriorSurface(model,child.material)==='paint');
        materials=buildFinishes(T,base?.material,low);
      }
      root.clear();
      if(aero)root.add(install(aero));
      if(exhaust)root.add(install(exhaust));
      applyPlume(exhaust);
    },
    dispose(){
      if(closed)return;
      closed=true;
      controller.abort();
      root.removeFromParent();
      root.clear();
      applyPlume(null);
      for(const geometry of plumeVariants.values())geometry.dispose();
      if(loaded)for(const entries of loaded.decoded.values())for(const part of entries)part.geometry.dispose();
      for(const mat of materials??[])mat.dispose();
      groups.clear();
    }
  };
}
