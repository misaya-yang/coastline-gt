const GRAVITY=9.81;
const CG_HEIGHT=.46; // Presentation estimate for the fleet's road-going coupes.

/** Relative wheel load with fore-aft and lateral weight transfer. The game
 * supplies front axle share, normal load, and acceleration in chassis axes. */
export function tyreDeflection(state,front,side,wheelbase,trackWidth,radius){
 if(state.airborne)return 0;
 const normal=Math.max(0,Math.min(2.5,state.normalLoad??1));
 const cgHeight=state.centreOfGravityHeight??CG_HEIGHT;
 const frontShare=Math.max(.21,Math.min(.79,state.frontLoad??(.5-(state.longitudinalAccel??0)*cgHeight/(GRAVITY*wheelbase))));
 const lateral=Math.max(-.42*normal,Math.min(.42*normal,(state.lateralAccel??0)*cgHeight/(GRAVITY*trackWidth)));
 const load=4*(front?frontShare:1-frontShare)*Math.max(0,normal*.5-side*lateral);
 // The rig's radius is already measured to road level. Widen its contact
 // patch within that radius, retaining the existing rolling radius and hub.
 return radius*.046*Math.min(1.9,load);
}

const deformation=`
attribute float coastWheelIndex;
uniform vec4 coastWheelFlex[4];
void coastFlexFrame(out vec3 up,out float radius,out float deflection){
 vec4 wheel=coastWheelFlex[int(coastWheelIndex)];
 up=vec3(0.,wheel.x,wheel.y);
 radius=wheel.z;
 deflection=wheel.w;
}
vec2 coastCompressTyre(vec3 p,vec3 up,float radius,float deflection){
 float height=dot(p,up);
 float mask=smoothstep(.69,.98,-height/radius);
 return vec2(height,height-deflection*mask);
}
`;
function installHook(material,flex,lit){
 const compile=material.onBeforeCompile,priorKey=material.customProgramCacheKey();
 material.customProgramCacheKey=()=>priorKey+'|coastTyreFlex';
 material.onBeforeCompile=function(shader,renderer){
  compile.call(this,shader,renderer);
  shader.uniforms.coastWheelFlex=flex;
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+deformation);
  if(lit)shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',`
  #include <beginnormal_vertex>
  vec3 coastUp;float coastRadius,coastLoad;
  coastFlexFrame(coastUp,coastRadius,coastLoad);
  vec2 coastTyreHeight=coastCompressTyre(position,coastUp,coastRadius,coastLoad);
  float coastFloor=step(.0001,coastLoad)*smoothstep(.86,.98,-coastTyreHeight.x/coastRadius)*
    (1.-smoothstep(-.001,.005,coastTyreHeight.y+coastRadius));
  objectNormal=normalize(mix(objectNormal,-coastUp,.88*coastFloor));
  `);
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
  #include <begin_vertex>
  ${lit?'':`vec3 coastUp;float coastRadius,coastLoad;
  coastFlexFrame(coastUp,coastRadius,coastLoad);
  vec2 coastTyreHeight=coastCompressTyre(position,coastUp,coastRadius,coastLoad);`}
  float coastContactFloor=min(-coastRadius,coastTyreHeight.x);
  transformed+=coastUp*(max(coastContactFloor,coastTyreHeight.y)-coastTyreHeight.x);
  // The radial tyre's casing bows at the shoulder of the contact area.
  transformed.x+=sign(position.x)*coastLoad*.34*
    smoothstep(.65,.985,-coastTyreHeight.x/coastRadius)*smoothstep(.024,.094,abs(position.x));
  `);
 };
 material.needsUpdate=true;
}

/** One shader variant per material, shared across all four wheels. A static
 * byte per rubber vertex selects the wheel's uniform. Positions, normals and
 * indices keep using the original GPU buffers, even on mirrored meshes. */
export function createTyreFlex(T){
 const values=Array.from({length:4},()=>new T.Vector4(1,0,1,0));
 const flex={value:values};
 const materials=new Set();
 let depth;
 function bind(mesh,slot,radius,adjustable){
  if(!mesh||!mesh.material?.isMeshStandardMaterial)return;
  const {material}=mesh;
  if(!materials.has(material)){
   installHook(material,flex,true);
   materials.add(material);
  }
  if(mesh.castShadow){
   if(!depth){
    depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
    installHook(depth,flex,false);
   }
   mesh.customDepthMaterial=depth;
  }
  function geometry(source){
   const mapped=new T.BufferGeometry();
   for(const [name,attribute] of Object.entries(source.attributes))mapped.setAttribute(name,attribute);
   mapped.setAttribute('coastWheelIndex',new T.BufferAttribute(new Uint8Array(source.attributes.position.count).fill(slot),1));
   mapped.setIndex(source.index);
   mapped.boundingBox=source.boundingBox;
   mapped.boundingSphere=source.boundingSphere?.clone();
   if(mapped.boundingSphere)mapped.boundingSphere.radius+=.012;
   mapped.groups=source.groups;
   mapped.drawRange=source.drawRange;
   return mapped;
  }
  mesh.geometry=geometry(mesh.geometry);
  const swap=adjustable.find(row=>row[0]===mesh);
  if(swap){
   swap[1]=mesh.geometry;
   swap[2]=geometry(swap[2]);
  }
  values[slot].z=radius;
  return values[slot];
 }
 return {bind};
}
