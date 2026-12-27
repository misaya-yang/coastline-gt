import {reflectionTiles} from './reflector-terrain.mjs';
import {filmStands} from './film-stands.mjs';
import {PORT_WATER_RETURN_GLSL} from './port-water-optics.mjs';
// A short-range specular return for the pixels hidden from the chase camera.
// Trace the car from under the tangent plane of the wet road. Distant land beyond the
// local grade continues to use the depth resolve and the weather probe.
const layer=26;
export function deckPlane(T,track,s,plane){
 const p=track.sample(s),h=track.surfaceY(s,0);
 const grade=(track.surfaceY(s+.8,0)-track.surfaceY(s-.8,0))/1.6;
 const bank=(track.surfaceY(s,1)-track.surfaceY(s,-1))*.5;
 const sn=Math.sin(p.yaw),cs=Math.cos(p.yaw);
 plane.normal.set(-sn*grade-cs*bank,1,-cs*grade+sn*bank).normalize();
 plane.constant=-(plane.normal.x*p.x+plane.normal.y*h+plane.normal.z*p.z);
 return plane;
}

export function mirrorCamera(T,source,plane,camera,lookAt){
 // Clip the reflected frustum against the road. With a conventional near
 // plane, ditches and foundations between the eye and the water show through.
 const n=plane.normal;
 source.updateMatrixWorld();
 camera.position.copy(source.position).addScaledVector(n,-2*plane.distanceToPoint(source.position));
 camera.up.setFromMatrixColumn(source.matrixWorld,1).reflect(n);
 source.getWorldDirection(lookAt).reflect(n).add(camera.position);
 camera.lookAt(lookAt);camera.updateMatrixWorld();
 camera.near=source.near;camera.far=source.far;
 camera.projectionMatrix.copy(source.projectionMatrix);
 const clip=plane.clone().applyMatrix4(camera.matrixWorldInverse);
 const eq=new T.Vector4(clip.normal.x,clip.normal.y,clip.normal.z,clip.constant-.012);
 const corner=new T.Vector4(Math.sign(eq.x)||1,Math.sign(eq.y)||1,1,1)
  .applyMatrix4(source.projectionMatrixInverse);
 const d=eq.dot(corner);
 if(d>1e-4){
  eq.multiplyScalar(2/d);
  const m=camera.projectionMatrix.elements;
  m[2]=eq.x;m[6]=eq.y;m[10]=eq.z+1;m[14]=eq.w;
 }
 camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

// The linear RGBA layer is premultiplied over transparent black. Sample a
// wider cone for porous patches than for the smooth pool between aggregate.
// The wave coordinates are fixed on the road. Off-plane crests taper back
// to the depth solve instead of dragging the reflection up the hillside.
const shader=`
 uniform sampler2D underside,returnDepth;
 uniform mat4 returnInverse;
 uniform mat4 returnClip;
 uniform vec4 roadPlane;
 uniform float returnEnabled;
 vec3 vehicleFilm(vec3 asphalt,vec3 background,vec3 p,vec3 n,float film){
  if(returnEnabled<.5||film<.026||dot(n,upView)<.84||-p.z>28.)return background;
  vec4 world=wetWorld*vec4(p,1.);
  float offset=dot(roadPlane,world);
  float fade=(1.-smoothstep(.073,.23,abs(offset)))*(1.-smoothstep(14.,28.,-p.z));
  if(fade<.01)return background;
  vec4 clip=returnClip*vec4(world.xyz-offset*roadPlane.xyz,1.);
  vec2 uv=clip.xy*.5/clip.w+.5;
  if(max(abs(uv.x-.5),abs(uv.y-.5))>.494)return background;
  vec2 xz=world.xz;
  vec2 slope=vec2(waveHeight(xz*vec2(6.42,9.33)),waveHeight(xz.yx*vec2(14.1,10.1)))-.5;
  float facing=clamp(dot(-normalize(p),n),.0,1.);
  float grazing=.0204+.9796*pow(1.-facing,5.);
  float layer=smoothstep(.024,.45,film);
  float rough=1.-smoothstep(.05,.52,film);
  #ifdef MESA_LENS
   // The rain solves water depth in the pavement material. Short waves
   // are exposed between aggregate tips. Attenuate their slope as the
   // film rises above those tips. A wheel in contact still has zero arm.
   layer=smoothstep(.105,.74,film);
   rough=1.-layer;
   slope*=vec2(.015,.046)*(.24+.76*rough);
  #else
   slope*=vec2(.008,.031)*(1.-.62*layer);
  #endif
  // Invert the oblique near plane. A few cm of rough water preserve a
  // sharp tyre contact but integrate many metres of distant foliage.
  float depth=texture2D(returnDepth,uv).x;
  vec4 hit=returnInverse*vec4(2.*vec3(uv,depth)-1.,1.);
  float beyond=depth<.99999?max(0.,-hit.z/max(1.e-6,hit.w)+p.z):240.;
  float reach=beyond/(beyond-p.z);
  float cone=(.003+.024*rough)*reach;
  #ifdef MESA_LENS
   cone+=.039*rough*reach;
  #endif
  float blur=clamp(log2(1.15+cone*float(textureSize(underside,0).x)),.26,4.6);
  vec2 axis=vec2(.0,cone*.46);
  vec2 sampleAt=uv+slope*(.52+reach*.74);
  #ifdef MESA_LENS
   sampleAt=uv+slope*smoothstep(.003,.22,reach);
  #endif
  vec4 reflected=.5*textureLod(underside,sampleAt,blur);
  reflected+=.25*textureLod(underside,sampleAt-axis,blur);
  reflected+=.25*textureLod(underside,sampleAt+axis,blur);
  // Peaks in the exposed aggregate only carry a small water meniscus.
  // A graded bank can also hide objects that the auxiliary camera sees.
  float presence=1.-smoothstep(54.,110.,beyond);
  fade*=presence;
  float alpha=clamp(reflected.a,.0,1.);
  float waterCoherence=mix(sqrt(layer),film*(1.-.38*rough),reach);
  #ifdef MESA_LENS
   // The wet aggregate and its water fill are subpixel. An occluded
   // screen-space ray must not cut a black copy of the car into the road.
   // A tiny reflected path at a contact patch traverses very little
   // broken binder. Use the full rough lobe further out in the wheel wake.
   float local=mix(.88,.39,smoothstep(.015,.32,reach));
   waterCoherence=mix(film,sqrt(film),local)*(.79+.21*layer)*(1.-.34*rough*reach);
   fade*=smoothstep(.012,.16,film);
  #endif
  float effective=fade*(.039+grazing*.961)*waterCoherence;
  // In a meniscus the planar camera sees only the connected fraction.
  // Preserve the rough environment for the rest of the footprint.
  return mix(background,asphalt,alpha*fade*layer)+effective*(max(reflected.rgb,vec3(0.))-alpha*asphalt);
 }`;

export function installVehicleReturn(T,renderer,material,uniforms,{port=false,ultra=false}={}){
 const layerTarget=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,
  generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,depthBuffer:true});
 layerTarget.texture.name=port?'Port Meridian / reflected waterfront':'Wheel wells and sill reflections';
 layerTarget.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);
 layerTarget.depthTexture.name='Oblique reflection depth';
 const reflected=new T.PerspectiveCamera(),look=new T.Vector3();
 const plane=new T.Plane(),vp=new T.Matrix4(),coeff=new T.Vector4();
 const clear=new T.Color();
 const enabled={value:0};
 reflected.layers.set(layer);
 Object.assign(uniforms,{underside:{value:layerTarget.texture},returnClip:{value:vp},
  returnDepth:{value:layerTarget.depthTexture},returnInverse:{value:reflected.projectionMatrixInverse},
  roadPlane:{value:coeff},returnEnabled:enabled});
 material.defines.ROUGH_WATER=1;
 material.fragmentShader=material.fragmentShader
  .replace('// A wet chip-seal',shader+(port?PORT_WATER_RETURN_GLSL:'')+'\n // A wet chip-seal')
  .replace('col=rainReflection(col,point,norm,1.-src.a);',
   port?'col=portWaterReturn(col,point,norm,dx,dy,1.-src.a);':
   'col=vehicleFilm(col,rainReflection(col,point,norm,1.-src.a),point,norm,1.-src.a);');
 let mounted=false,terrain,stands,waterfront;
 const size=new T.Vector3();
 function addReflector(o,cityFacility=false){
  if(o.isLight){o.layers.enable(layer);return;}
  if(!o.isMesh||!o.layers.isEnabled(0)||o.userData.auditMeshOnly||o.userData.drivingSurface||o.material?.transparent||
     o.geometry.isInstancedBufferGeometry||o.userData.mesaDetail)return;
  const m=o.material,g=o.geometry;
  if(!m?.isMeshStandardMaterial&&!m?.isMeshBasicMaterial)return;
  if(o.isInstancedMesh){
   if(o.userData.skyOccluders){if(!cityFacility)stands.register(o);return;}
   if(o.instanceMatrix.usage===T.DynamicDrawUsage||g.attributes.position.count>1500)return;
   if(!g.boundingBox)g.computeBoundingBox();
   g.boundingBox.getSize(size);
   if(size.x+size.y+size.z<.7)return;
  }else{
   if(g.attributes.position.count>(cityFacility?108000:35000))return;
   if(!g.boundingSphere)g.computeBoundingSphere();
   if(g.boundingSphere.radius<.5||g.boundingSphere.radius>330)return;
  }
  o.layers.enable(layer);
 }
 let registeredRoot;
 return {
  resize(width,height){
   const scale=ultra?Math.min(.67,1536/width,960/height):Math.min(port?.54:.44,864/width,540/height);
   layerTarget.setSize(Math.max(1,Math.floor(width*scale)),Math.max(1,Math.floor(height*scale)));
  },
  update(scene,camera,pose,car,track){
   enabled.value=0;
   if(!car?.root||!track||!Number.isFinite(pose?.s))return;
   // Warm the reflection on the grid. Skip the second view on dry laps.
   if(pose.weather==='dynamic'&&pose.weatherTime>0&&pose.roadFilm<.02)return;
   if(!mounted){
    // Nearby opaque walls, tree crowns, docks, lamps and road furniture
    // may reflect even when they lie just outside the normal camera.
    // Omit the receiver, tiny fasteners, background sky and dense surveys.
    stands=filmStands(T,scene,layer);
    scene.traverse(o=>addReflector(o));
    stands.mount();
    terrain=material.defines.MESA_LENS?reflectionTiles(scene):null;
    mounted=true;
   }
   if(registeredRoot!==car.root){
    registeredRoot=car.root;
    registeredRoot.traverse(o=>{
     if(o.isMesh&&o.material?.isMeshStandardMaterial)o.layers.enable(layer);
    });
   }
   // Operating facilities may mount after the first menu render. Set their
   // existing meshes on the same reflection layer when the district arrives.
   if(port&&!waterfront){
    waterfront=scene.getObjectByName('Port Meridian / working waterfront');
    waterfront?.traverse(o=>addReflector(o,true));
   }
   const edge=pose.branchId&&track.branchById?.get(pose.branchId);
   deckPlane(T,edge||track,edge?pose.branchS:pose.s,plane);
   if(plane.distanceToPoint(camera.position)<.13)return;
   mirrorCamera(T,camera,plane,reflected,look);
   coeff.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
   vp.multiplyMatrices(reflected.projectionMatrix,reflected.matrixWorldInverse);
   const current=renderer.getRenderTarget(),shadow=renderer.shadowMap;
   const auto=shadow.autoUpdate,due=shadow.needsUpdate,bg=scene.background,alpha=renderer.getClearAlpha();
   renderer.getClearColor(clear);
   try{
    shadow.autoUpdate=false;shadow.needsUpdate=false;
    scene.background=null;renderer.setClearColor(0,0);
    renderer.setRenderTarget(layerTarget);
    terrain?.begin(reflected);
    stands.update(reflected);
    renderer.render(scene,reflected);
    enabled.value=1;
   }finally{
    stands.hide();
    terrain?.end();
    renderer.setRenderTarget(current);renderer.setClearColor(clear,alpha);
    scene.background=bg;shadow.autoUpdate=auto;shadow.needsUpdate=due;
   }
   return renderer.info.render;
  },
  dispose(){stands?.dispose();layerTarget.dispose();}
 };
}
