// CPU WebGL 2 only. Draw the live meshes, not a second track or a still.
// Original material hooks, camera layers and geometries remain untouched.
const vertex=`
 varying vec3 tint;
 varying vec2 st;
 varying float haze;
 uniform vec3 base, sun, key, fill, emission;
 uniform float density, gloss;
 uniform mat3 transformUV;
 void main(){
   vec4 p=vec4(position,1.);
   vec3 n=normal;
   vec3 col=base;
   #ifdef USE_COLOR
    col*=color.rgb;
   #endif
   #ifdef USE_INSTANCING
    p=instanceMatrix*p;
    n=mat3(instanceMatrix)*n;
   #endif
   #ifdef USE_INSTANCING_COLOR
    col*=instanceColor;
   #endif
   vec4 world=modelMatrix*p;
   vec4 eye=viewMatrix*world;
   n=normalize(mat3(modelMatrix)*n);
   float d=max(.1,-eye.z);
   float spec=0.;
   if(gloss>.04){
    vec3 halfVec=normalize(sun+normalize(cameraPosition-world.xyz));
    spec=max(0.,dot(halfVec,n));
    spec*=spec;spec*=spec;spec*=spec;spec*=spec;
   }
   vec3 light=fill*(.75+.25*n.y)+key*max(0.,dot(n,sun));
   // A dipped headlight pool on unlit sections, in the viewing direction.
   float head=(1.-smoothstep(.09,.38,fill.g))*(1.-smoothstep(15.,80.,d));
   light+=vec3(1.,.93,.77)*head*(1.-smoothstep(.32,.64,abs(eye.x)/(d+2.)));
   tint=col*light+emission+key*gloss*spec;
   st=(transformUV*vec3(uv,1.)).xy;
   haze=smoothstep(.15,1.,d*density);
   gl_Position=projectionMatrix*eye;
 }`;
const fragment=`
 varying vec3 tint;
 varying vec2 st;
 varying float haze;
 uniform vec3 air;
 uniform float opacity, cut;
 uniform sampler2D albedo;
 void main(){
  #ifdef PAINT_MAP
   vec4 texel=texture2D(albedo,st);
  #else
   vec4 texel=vec4(1.);
  #endif
  #ifdef MASK_EDGES
   if(texel.a<cut)discard;
  #endif
   gl_FragColor=vec4(mix(texel.rgb*tint,air,haze),opacity*texel.a);
   #include <colorspace_fragment>
 }`;

// Sample the same registered overcast panorama. Resolve the horizon
// against the software landscape's haze instead of marching a rain volume.
const overcast=`
 varying vec3 wxDir;
 uniform vec3 air,wxSun;
 uniform float wxClock;
 uniform sampler2D wxCapture;
 void main(){
   vec3 d=normalize(wxDir);
   float h=clamp(d.y,0.,1.);
   vec2 uv=vec2(atan(d.z,d.x)*.159154943+.5+wxSun.x+.00016*wxClock,asin(h)*.63662);
   vec3 sky=(exp2(texture2D(wxCapture,uv).rgb*7.6)-1.)*.2*wxSun.y;
   gl_FragColor=vec4(mix(air,sky,smoothstep(.0,.22,h)),1.);
   #include <colorspace_fragment>
 }`;

// Weld very dense local meshes on a grid in their own coordinates. Keep
// complete triangles, not every nth triangle (which would punch holes).
function compactIndex(geo,step){
 const p=geo.attributes.position,map=new Map(),v=new Uint32Array(p.count);
 for(let i=0;i<p.count;i++){
  const key=Math.round(p.getX(i)/step)+65536*(Math.round(p.getY(i)/step)+65536*Math.round(p.getZ(i)/step));
  if(!map.has(key))map.set(key,i);
  v[i]=map.get(key);
 }
 const ids=geo.index?.array,n=ids?.length??p.count,out=[],seen=new Set();
 for(let i=0;i<n;i+=3){
  const a=v[ids?ids[i]:i],b=v[ids?ids[i+1]:i+1],c=v[ids?ids[i+2]:i+2];
  if(a===b||a===c||b===c)continue;
  // Adjacent folded leaves can collapse into the same face. Only one
  // needs drawing, including when two triangles have opposite winding.
  const lo=Math.min(a,b,c),hi=Math.max(a,b,c);
  const mid=a+b+c-lo-hi;
  const hash=p.count<208000?(lo*p.count+mid)*p.count+hi:[lo,mid,hi].join('/');
  if(!seen.has(hash)){seen.add(hash);out.push(a,b,c);}
 }
 return out;
}

// Long meshes cover an entire winding road. Partition indices only, so
// vaults, signs, asphalt, branches and hinged posts use the original vertices.
function tileIndex(T,geo,copy,ids=geo.index?.array){
 const pos=geo.attributes.position,n=ids?.length??pos.count;
 const cells=new Map(),point=new T.Vector3();
 for(let i=0;i<n;i+=3){
  const a=ids?ids[i]:i,b=ids?ids[i+1]:i+1,c=ids?ids[i+2]:i+2;
  const key=Math.floor(pos.getX(a)/14)+65536*Math.floor(pos.getZ(a)/14);
  let cell=cells.get(key);
  if(!cell)cells.set(key,cell={box:new T.Box3(),ids:[]});
  cell.ids.push(a,b,c);
  cell.box.expandByPoint(point.fromBufferAttribute(pos,a));
  cell.box.expandByPoint(point.fromBufferAttribute(pos,b));
  cell.box.expandByPoint(point.fromBufferAttribute(pos,c));
 }
 const ranges=[];
 for(const {box,ids} of cells.values()){
  const sphere=box.getBoundingSphere(new T.Sphere());
  ranges.push({sphere,ids:new Uint32Array(ids),visible:false});
 }
 const index=new T.BufferAttribute(new Uint32Array(n),1).setUsage(T.DynamicDrawUsage);
 copy.setIndex(index);copy.setDrawRange(0,0);
 return (test,world)=>{
  let changed=false,count=0;
  for(const cell of ranges){
   const visible=test(cell.sphere,world);
   if(cell.visible!==visible){changed=true;cell.visible=visible;}
   if(!visible)continue;
   // Indices preceding the first changed tile are already correct.
   if(changed)index.array.set(cell.ids,count);
   count+=cell.ids.length;
  }
  if(!changed)return count>0;
  copy.setDrawRange(0,count);
  if(count){
   index.clearUpdateRanges();index.addUpdateRange(0,count);index.needsUpdate=true;
  }
  return count>0;
 };
}

export function softwareDrive(T,renderer,source){
 const stage=new T.Scene(),frustum=new T.Frustum(),clip=new T.Matrix4(),matrix=new T.Matrix4(),sphere=new T.Sphere();
 const objects=new WeakMap(),materials=new WeakMap(),geometries=new WeakMap(),samplers=new WeakMap(),owned=new Set();
 stage.matrixWorldAutoUpdate=false;
 const uniform=value=>({value});
 const white=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);
 white.needsUpdate=true;
 const env={sun:uniform(new T.Vector3()),key:uniform(new T.Color()),fill:uniform(new T.Color()),
   air:uniform(new T.Color()),density:uniform(1/175)};
 stage.background=env.air.value;
 let light,eye;
 function own(item,origin){
  const release=()=>{origin.removeEventListener('dispose',release);owned.delete(release);item.dispose();};
  origin.addEventListener('dispose',release);
  owned.add(release);
  return item;
 }
 function albedo(m){
  const t=m.map;
  if(!t)return white;
  if(t.anisotropy<=1)return t;
  // Retain the authored albedo and mip chain. Sampling a painted stripe
  // at 8x/16x anisotropy in a CPU fragment shader is prohibitively slow.
  if(!samplers.has(t)){
   const texture=own(t.clone(),t);
   texture.anisotropy=1;
   if(texture.generateMipmaps)texture.minFilter=T.LinearMipmapNearestFilter;
   samplers.set(t,texture);
  }
  return samplers.get(t);
 }
 function material(m){
  let result=materials.get(m);
  if(!result){
   const map=albedo(m);
   if(map.matrixAutoUpdate)map.updateMatrix();
   result=own(new T.ShaderMaterial({
    defines:{...(m.map?{PAINT_MAP:1}:{}),...(m.alphaTest?{MASK_EDGES:1}:{})},
    uniforms:{...env,albedo:uniform(map),transformUV:uniform(map.matrix),
      base:uniform(m.color??new T.Color()),emission:uniform(new T.Color(0)),
      cut:uniform(m.alphaTest||0),opacity:uniform(m.opacity),
      gloss:uniform(.38*(1-(m.roughness??1)))},
    vertexShader:vertex,fragmentShader:fragment,vertexColors:!!m.vertexColors,
    transparent:m.transparent,blending:m.blending,side:m.side,depthWrite:m.depthWrite,depthTest:m.depthTest,
    polygonOffset:m.polygonOffset,polygonOffsetFactor:m.polygonOffsetFactor,polygonOffsetUnits:m.polygonOffsetUnits
   }),m);
   result.defaultAttributeValues.normal=[0,1,0];
   materials.set(m,result);
  }
  result.uniforms.opacity.value=m.opacity;
  if(m.emissive)result.uniforms.emission.value.copy(m.emissive).multiplyScalar(m.emissiveIntensity);
  return result;
 }
 function geometry(o){
  const g=o.geometry,instanced=o.isInstancedMesh;
  let data=geometries.get(g);
  if(data)return data;
  if(!g.boundingSphere)g.computeBoundingSphere();
  const radius=g.boundingSphere.radius,count=(g.index?.count??g.attributes.position.count)/3;
  data={mesh:g};
  if(count>180&&g.drawRange.count===Infinity){
   const copy=new T.BufferGeometry();
   for(const name of ['position','normal','color','uv'])if(g.attributes[name])copy.setAttribute(name,g.attributes[name]);
   if(radius>14&&!instanced){
    // Preserve the exact surface strips, lane paint and roadside rails.
    // Only large collections of small masonry and natural detail need a
    // coarser index. Their position/UV buffers remain shared with source.
    const surface=o.userData.drivingSurface||g.attributes.railRunOrigin||g.attributes.vergeBand||o.material.polygonOffset;
    const reduced=!surface&&count>1000&&radius/count<.028?compactIndex(g,.62):null;
    data.update=tileIndex(T,g,copy,reduced?.length?reduced:undefined);
   }else if(radius>0&&(count>450||instanced)){
    const step=instanced?radius*.40:Math.min(.075,Math.max(.018,radius*.185));
    const ids=compactIndex(g,step);
    if(ids.length)copy.setIndex(ids);
   }
   if(copy.index)data.mesh=own(copy,g);
  }
  geometries.set(g,data);
  return data;
 }
 function inView(bound,world,detail=false){
  sphere.copy(bound).applyMatrix4(world);
  const reach=Math.min(1/env.density.value,detail?Math.max(17,sphere.radius*38):Math.max(45,sphere.radius*220))+sphere.radius;
  return sphere.center.distanceToSquared(eye)<reach*reach&&frustum.intersectsSphere(sphere);
 }
 function instances(proxy,o){
  const colour=o.instanceColor;
  const detailed=(o.geometry.index?.count??o.geometry.attributes.position.count)>120;
  const band=o.geometry.attributes.standBand;
  if(colour&&!proxy.instanceColor)proxy.instanceColor=new T.InstancedBufferAttribute(new Float32Array(o.instanceMatrix.count*3),3);
  let count=0;
  for(let i=0;i<o.count;i++){
   o.getMatrixAt(i,matrix);matrix.premultiply(o.matrixWorld);
   if(!inView(o.geometry.boundingSphere,matrix,detailed))continue;
   if(band){
    const b=Math.floor(i/band.meshPerAttribute);
    const range=(matrix.elements[12]-eye.x)**2+(matrix.elements[14]-eye.z)**2;
    if(band.getZ(b)>0&&(range<band.getX(b)**2||range>band.getW(b)**2))continue;
   }
   proxy.instanceMatrix.copyAt(count,o.instanceMatrix,i);
   if(colour)proxy.instanceColor.copyAt(count,colour,i);
   count++;
  }
  proxy.count=count;
  if(count){
   for(const a of [proxy.instanceMatrix,proxy.instanceColor])if(a){
    a.clearUpdateRanges();a.addUpdateRange(0,count*a.itemSize);a.needsUpdate=true;
   }
  }
  return count>0;
 }
 function weather(o){
  let proxy=objects.get(o);
  const m=o.material,g=o.geometry,u=m.uniforms;
  if(u.wxCapture&&u.wxTop)env.air.value.lerp(u.wxTop.value,.44);
  if(!proxy){
   if(g.isInstancedBufferGeometry&&g.attributes.drip){
    // Subsample both near and mid-distance parcels. Retain their real
    // wind, exposure, precipitation and tunnel-occlusion uniforms.
    const copy=own(g.clone(),g);
    const stride=Math.max(1,Math.ceil(g.instanceCount/900));
    copy.instanceCount=Math.ceil(g.instanceCount/stride);
    for(const [name,a] of Object.entries(copy.attributes))if(a.isInstancedBufferAttribute){
     for(let i=0;i<copy.instanceCount;i++)a.copyAt(i,g.attributes[name],i*stride);
    }
    proxy=new T.Mesh(copy,m);proxy.renderOrder=o.renderOrder;
   }else if(u.wxCapture&&u.wxSun){
    proxy=new T.Mesh(g,own(new T.ShaderMaterial({
     uniforms:{...u,air:env.air},vertexShader:m.vertexShader,fragmentShader:overcast,
     side:m.side,depthWrite:false
    }),m));
    proxy.renderOrder=9000;
   }else return o;
   proxy.matrixWorld=o.matrixWorld;proxy.frustumCulled=false;
   objects.set(o,proxy);
  }
  return proxy;
 }
 function visit(o){
  if(!o.isMesh){
   if(o.isLine||o.isSprite||o.isPoints)stage.children.push(o);
   return;
  }
  const m=o.material,g=o.geometry;
  if(o.renderOrder<=-9900||m.visible===false||!g.attributes.position||o.isInstancedMesh&&!o.count)return;
  if(!g.boundingSphere)g.computeBoundingSphere();
  // Weather domes, rain sheets and headlamp volumes use eye-relative
  // positions in their original shaders, not the CPU bounding sphere.
  if(!o.isInstancedMesh&&o.frustumCulled&&!inView(g.boundingSphere,o.matrixWorld))return;
  if(m.isShaderMaterial||Array.isArray(m)){
   stage.children.push(m.isShaderMaterial?weather(o):o);return;
  }
  const shape=geometry(o);
  if(shape.update&&!shape.update(inView,o.matrixWorld))return;
  let proxy=objects.get(o);
  if(!proxy){
   proxy=o.isInstancedMesh?own(new T.InstancedMesh(shape.mesh,material(m),o.instanceMatrix.count),o):new T.Mesh(shape.mesh,material(m));
   proxy.frustumCulled=false;proxy.matrixWorld=o.matrixWorld;
   objects.set(o,proxy);
  }
  if(o.isInstancedMesh&&!instances(proxy,o))return;
  proxy.geometry=shape.mesh;proxy.material=material(m);proxy.renderOrder=o.renderOrder;proxy.layers.mask=o.layers.mask;
  stage.children.push(proxy);
 }
 function render(camera){
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  eye=camera.position;
  light??=source.getObjectByProperty('isDirectionalLight',true);
  if(light){
   env.sun.value.subVectors(light.position,light.target.position).normalize();
   env.key.value.copy(light.color).multiplyScalar(Math.min(1,light.intensity*.32));
  }
  const sky=source.fog?.color;
  if(sky)env.air.value.copy(sky);
  else env.air.value.set(0xc7d9e8);
  env.fill.value.copy(env.air.value).multiplyScalar(.69).addScalar(.09);
  env.density.value=Math.max(1/175,(source.fog?.density??0)*.77);
  stage.children.length=0;
  source.traverseVisible(visit);
  renderer.render(stage,camera);
  stage.children.length=0;
 }
 return {render,dispose(){for(const release of owned)release();white.dispose();}};
}
