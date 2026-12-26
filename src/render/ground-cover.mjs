import {bakeRidgeVisibility} from './ridge-visibility.mjs';
// Bake hemispherical visibility once, in metres. The short-range directional
// shadow still moves with the player. Use the original plant locations here,
// since the live instance buffers only hold the current camera's visible LOD.
const plants=new WeakMap();
export function noteCanopy(group,x,z,key,width,height){
 if(height<.75)return;
 if(!plants.has(group))plants.set(group,[]);
 const radius=Math.max(.42,Math.min(width*.40,height*(key==='cypress'?.15:.46)));
 plants.get(group).push({x,z,radius,height});
}

const SIZE=1280;
function makeField(track){
 let left=Infinity,right=-Infinity,front=Infinity,back=-Infinity;
 for(let s=0;s<track.length;s+=17){
  const {x,z}=track.sample(s);
  left=Math.min(left,x);right=Math.max(right,x);front=Math.min(front,z);back=Math.max(back,z);
 }
 const scale=(SIZE-1)/(Math.max(right-left,back-front)+284);
 left-=142;front-=142;
 const pixels=new Uint8Array(SIZE*SIZE);
 function stamp(x,z,a,b,strength,cos=1,sin=0){
  const u=(x-left)*scale,v=(z-front)*scale;
  const rx=Math.max(1.45,a*scale),rz=Math.max(1.45,b*scale);
  const range=Math.max(rx,rz);
  const i1=Math.min(SIZE-2,Math.ceil(u+range)),j1=Math.min(SIZE-2,Math.ceil(v+range));
  for(let j=Math.max(1,Math.floor(v-range));j<=j1;j++){
   for(let i=Math.max(1,Math.floor(u-range));i<=i1;i++){
    const du=i+.5-u,dv=j+.5-v;
    const t=1-((du*cos-dv*sin)/rx)**2-((du*sin+dv*cos)/rz)**2;
    if(t<=0)continue;
    const k=j*SIZE+i;
    pixels[k]+=Math.round((255-pixels[k])*strength*t*t);
   }
  }
 }
 return {stamp,pixels,left,front,scale:scale/SIZE};
}

// Only take static, ground-intersecting instance bounds. Skip suspended parts
// (roofs, utility wires), transparent cards and the sightline-dependent LODs.
export function bakeGroundCover(T,group,mat,ground,track){
 const field=makeField(track),trees=plants.get(group)||[];
 const relief=track.circuitId!=='city'&&bakeRidgeVisibility(T,group,mat);
 const direction=track.circuitId==='forest'?.41:.78;
 for(const {x,z,radius,height} of trees){
  field.stamp(x,z,radius*1.4,radius*1.32,.72*direction);
  field.stamp(x,z,.37+height*.061,.37+height*.061,.82*direction);
 }
 plants.delete(group);
 const m=new T.Matrix4(),p=new T.Vector3(),dims=new T.Vector3(),base=new T.Vector3();
 let solids=0;
 const parked=[];
 group.updateMatrixWorld(true);
 group.traverse(o=>{
  if(!o.layers.isEnabled(0)||!o.material?.visible||o.userData.auditMeshOnly)return;
  if(!o.isInstancedMesh||!o.frustumCulled||!o.count||o.material.transparent||o.material.alphaTest>.01||o.userData.groundOccluder===false)return;
  if(o.userData.axlesPerVehicle){
   // Read real tyre centres. The broad terrain field is too coarse for a
   // 30 cm contact patch, especially under the overcast pier lighting.
   const axles=o.userData.axlesPerVehicle;
   const hub=i=>{
    o.getMatrixAt(i,m);
    return new T.Vector3().setFromMatrixPosition(m.premultiply(o.matrixWorld));
   };
   for(let i=0;i<o.count;i+=2*axles){
    const origin=hub(i).lerp(hub(i+1),.5);
    const axis=hub(i+2*axles-2).lerp(hub(i+2*axles-1),.5).sub(origin);
    axis.y=0;axis.normalize();
    const axleOffsets=Array.from({length:axles},(_,a)=>hub(i+2*a).sub(origin).dot(axis));
    parked.push({pose:new T.Vector4(origin.x,origin.z,axis.x,axis.z),axles:new T.Vector4(...axleOffsets)});
   }
  }
  const g=o.geometry;
  if(!g.boundingBox)g.computeBoundingBox();
  if(g.boundingBox.isEmpty())return;
  g.boundingBox.getCenter(base);
  g.boundingBox.getSize(dims);
  for(let i=0;i<o.count;i++){
   o.getMatrixAt(i,m);m.premultiply(o.matrixWorld);
   const e=m.elements,axis=Math.hypot(e[0],e[2]);
   const w=axis*dims.x,d=Math.hypot(e[8],e[10])*dims.z;
   const height=Math.abs(e[5])*dims.y;
   if(Math.min(w,d)<.32||height<.23||Math.max(w,d)>55)continue;
   p.copy(base).applyMatrix4(m);
   const floor=ground(p.x,p.z);
   if(!Number.isFinite(floor)||p.y-height*.5>floor+.23||p.y+height*.5<floor)continue;
   const margin=Math.min(3.1,.32+height*.34);
   field.stamp(p.x,p.z,.78*w+margin,.78*d+margin,Math.min(.8,.27+height*.23),e[0]/axis,-e[2]/axis);
   solids++;
  }
 });
 if(!trees.length&&!solids&&!relief)return;
 const tex=new T.DataTexture(field.pixels,SIZE,SIZE,T.RedFormat);
 tex.name='Landscape / indirect sky visibility';
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
 tex.generateMipmaps=true;tex.needsUpdate=true;
 const rect=new T.Vector3(field.left,field.front,field.scale);
 const prev=mat.onBeforeCompile,key=mat.customProgramCacheKey();
 mat.customProgramCacheKey=()=>key+'|ground-cover'+(relief?'|horizon':'')+'|parked'+parked.length;
 mat.userData.groundCover={solids,trees:trees.length};
 mat.onBeforeCompile=function(s,r){
  prev.call(this,s,r);
  s.uniforms.coverRect={value:rect};
  s.uniforms.coverMap={value:tex};
  s.vertexShader=s.vertexShader.replace('#include <common>',
   '#include <common>\nuniform vec3 coverRect;varying vec2 coverUV;')
   .replace('#include <begin_vertex>',`#include <begin_vertex>
    coverUV=((modelMatrix*vec4(position,1.)).xz-coverRect.xy)*coverRect.z;`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>',
   '#include <common>\nuniform highp sampler2D coverMap;varying vec2 coverUV;')
   .replace('#include <aomap_fragment>',`#include <aomap_fragment>
    float cover=texture2D(coverMap,coverUV).r;
    reflectedLight.indirectDiffuse*=1.-.81*cover;
    reflectedLight.indirectSpecular*=1.-.73*cover;
    reflectedLight.directDiffuse*=1.-.39*cover;`);
  if(parked.length){
   s.uniforms.yardPose={value:parked.map(o=>o.pose)};
   s.uniforms.yardAxles={value:parked.map(o=>o.axles)};
   s.uniforms.yardField={value:rect};
   s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
    uniform vec4 yardPose[${parked.length}], yardAxles[${parked.length}];
    uniform vec3 yardField;`)
    .replace('#include <opaque_fragment>',`
     vec2 yardPoint=coverUV/yardField.z+yardField.xy;
     for(int i=0;i<${parked.length};i++){
      vec2 offset=yardPoint-yardPose[i].xy,forward=yardPose[i].zw;
      if(dot(offset,offset)>125.)continue;
      vec2 local=vec2(abs(dot(offset,vec2(forward.y,-forward.x))),dot(offset,forward));
      vec4 gaps=abs(yardAxles[i]-local.y);
      float toAxle=min(min(gaps.x,gaps.y),min(gaps.z,gaps.w));
      float axle=1.-smoothstep(.0,.68,toAxle);
      float tyre=1.-smoothstep(.09,.48,abs(local.x-1.06));
      float body=(1.-smoothstep(.58,1.98,local.x))*smoothstep(-2.36,-.73,local.y)
                 *(1.-smoothstep(.17,1.54,local.y-yardAxles[i].w));
      outgoingLight*=1.-min(.94,.73*body+axle*(.52*tyre+.21*body));
     }
     #include <opaque_fragment>`);
  }
  if(relief){
   s.vertexShader='attribute vec2 ridgeLight;varying vec2 skyView;\n'+s.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\nskyView=ridgeLight;');
   s.fragmentShader='varying vec2 skyView;\n'+s.fragmentShader.replace(
    '#include <aomap_fragment>',`#include <aomap_fragment>
     vec2 ridgeAccess=skyView;
     #ifdef STATIC_SITE_LIGHT
      // Let the coarse terrain horizon take over beyond the visibility
      // atlas. Inside it, applying both masks would double shade a slope.
      vec3 siteCoord=(siteClip[0]*vec4(cameraPosition-vViewPosition*mat3(viewMatrix),1.)).xyz;
      float boundary=max(abs(siteCoord.x),abs(siteCoord.y));
      ridgeAccess=mix(vec2(1.),skyView,smoothstep(.86,.997,boundary));
      #ifdef TERRAIN_SUN
       // Only the sky term falls back at the road chart edge. Direct sun
       // has a second depth chart with a different footprint.
       ridgeAccess.y=mix(1.,skyView.y,terrainBoundary(cameraPosition-vViewPosition*mat3(viewMatrix)));
      #endif
     #endif
     reflectedLight.directDiffuse*=ridgeAccess.y;
     reflectedLight.directSpecular*=ridgeAccess.y;
     reflectedLight.indirectDiffuse*=ridgeAccess.x;
     reflectedLight.indirectSpecular*=ridgeAccess.x;`);
  }
 };
 mat.addEventListener('dispose',()=>tex.dispose());
 mat.needsUpdate=true;
}
