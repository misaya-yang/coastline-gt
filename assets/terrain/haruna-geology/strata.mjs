// Blend the editable Blender formations into the rendered Haruna survey.
// The packed heights are measured relief, so both terrain grids seat the
// same sculpted skirts. The nine batches follow the open gulches and cuts.
import { decodeCoastalGeometry } from '../coastal-scans.mjs';

export function decodeHarunaStrata(T,buffer,ground,{contact=false}={}) {
  const bytes=new DataView(buffer);
  if (bytes.byteLength<8 || bytes.getUint32(0,false)!==0x48475354) {
    throw new Error('Invalid Haruna strata header');
  }
  const count=bytes.getUint32(4,true),tiles=[];
  let cursor=8;
  for(let i=0;i<count;i++) {
    if (cursor+16>bytes.byteLength) throw new Error('Truncated Haruna strata descriptor');
    const cx=bytes.getFloat32(cursor,true),cz=bytes.getFloat32(cursor+4,true);
    const scale=bytes.getFloat32(cursor+8,true),n=bytes.getUint32(cursor+12,true);
    cursor+=16;
    if (n<12 || cursor+n>bytes.byteLength || ![cx,cz,scale].every(Number.isFinite) || scale<=0) {
      throw new Error('Invalid Haruna strata sector');
    }
    const geometry=decodeCoastalGeometry(T,buffer.slice(cursor,cursor+n));
    const position=geometry.attributes.position;
    const gaps=contact?new Float32Array(position.count):null;
    for(let j=0;j<position.count;j++) {
      // Query at the exact Float32 coordinates read by the renderer.
      const x=Math.fround(cx+scale*position.getX(j)),z=Math.fround(cz+scale*position.getZ(j));
      const gap=scale*position.getY(j);
      if(contact)gaps[j]=gap;
      position.setXYZ(j,x,ground(x,z)+gap,z);
    }
    if(contact){
      geometry.setAttribute('seam',new T.BufferAttribute(gaps,1));
      // The high and low DEM triangle planes differ from the offline grid.
      // Recompute the final normal after fitting, without accumulating into
      // the normalized byte attribute from the packed model.
      geometry.deleteAttribute('normal');
      geometry.computeVertexNormals();
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    tiles.push(geometry);
    cursor+=n;
  }
  if (cursor!==bytes.byteLength) throw new Error('Unexpected Haruna strata suffix');
  return tiles;
}

function basaltMaterial(T,[map,normalMap],wet) {
  const material=new T.MeshStandardMaterial({
    name:'Haruna / cooling joints and oxidised breccia',
    map,normalMap,normalScale:new T.Vector2(.65,.65),roughness:wet?.88:.96,
    envMapIntensity:wet?.26:.18,
  });
  material.customProgramCacheKey=()=>'haruna-strata-scans-v2';
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      // Keep moss and fine pores from the scan while matching the parent
      // lava beds and weathered ash in the surrounding terrain material.
      vec3 pores=diffuseColor.rgb;
      float mineral=dot(pores,vec3(.213,.715,.072));
      float pigment=smoothstep(.026,.245,mineral);
      vec3 andesite=mix(vec3(.037,.044,.036),vec3(.158,.154,.126),pigment);
      vec3 visibleColor=clamp(pores/max(.045,mineral),.68,1.34);
      diffuseColor.rgb=andesite*mix(vec3(1.),visibleColor,.30);
      `);
  };
  return material;
}

export async function installHarunaStrata(T,root,ground,surfaces,low,wet) {
  const path=low?new URL('./strata-low.bin.gz',import.meta.url):new URL('./strata-high.bin.gz',import.meta.url);
  const response=await fetch(path,{signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw new Error('Haruna strata HTTP '+response.status);
  let data=await response.arrayBuffer();
  const signature=new Uint8Array(data,0,2);
  if (signature[0]===31&&signature[1]===139) {
    data=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  const material=basaltMaterial(T,surfaces,wet);
  for(const geometry of decodeHarunaStrata(T,data,ground)) {
    const mesh=new T.Mesh(geometry,material);
    mesh.name='Haruna / rooted andesite and breccia beds';
    mesh.userData.range=low?116:167;
    mesh.receiveShadow=true;
    mesh.castShadow=!low;
    root.add(mesh);
  }
}
