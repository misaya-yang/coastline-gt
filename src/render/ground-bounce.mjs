import {cloudProjection,cloudUniforms} from './cloud-cover.mjs';
// First diffuse bounce from the key. A light-space texel represents known
// projected area. Its albedo, normal and world position make it a small area
// emitter. Gather once at loading time, not at the car's frame frequency.
const across=112,layers=18,resolution=1536;
const sources=`
 varying vec3 outward;
 varying vec3 groundAlbedo;
 varying vec2 groundUV;
 uniform vec3 pigment;
 uniform mat3 chart;
 void main(){
  vec4 p=vec4(position,1.);
  groundAlbedo=pigment;
  #ifdef USE_COLOR
   groundAlbedo*=color.rgb;
  #endif
  #ifdef USE_INSTANCING
   p=instanceMatrix*p;
  #endif
  #ifdef USE_INSTANCING_COLOR
   groundAlbedo*=instanceColor;
  #elif defined(UNPAINTED)
   groundAlbedo*=UNPAINTED;
  #endif
  groundUV=(chart*vec3(uv,1.)).xy;
  p=modelMatrix*p;
  outward=p.xyz;
  gl_Position=projectionMatrix*viewMatrix*p;
 }`;
const surface=`
 varying vec3 outward;
 varying vec3 groundAlbedo;
 varying vec2 groundUV;
 uniform sampler2D albedo;
 uniform float cut;
 #ifdef CLOUD_FIELD
  ${cloudProjection()}
 #endif
 void main(){
  vec3 rho=groundAlbedo;
  #ifdef HAS_CHART
   vec4 sampleValue=texture2D(albedo,groundUV);
   if(sampleValue.a<cut)discard;
   rho*=sampleValue.rgb;
  #endif
  vec3 n=cross(dFdx(outward),dFdy(outward));
  n*=inversesqrt(max(1.e-8,dot(n,n)));
  // The target has a full 23-bit mantissa. Pack pigment in three bytes
  // and retain the geometric normal even on UV-split, slanted walls.
  vec3 diffuse=clamp(rho,0.,.72);
  #ifdef CLOUD_FIELD
   diffuse*=cloudBeam(outward);
  #endif
  vec3 c=floor(diffuse*255.+.5);
  gl_FragColor=vec4(n,dot(c,vec3(1.,256.,65536.)));
 }`;

function emitter(T,material,mesh,cloud){
 const map=mesh.geometry.attributes.uv&&material.map?.isTexture?material.map:null;
 if(map?.matrixAutoUpdate)map.updateMatrix();
 const tint=material.color?.clone()??new T.Color(.26,.23,.21);
 // White is the multiplier for painted instances. Substitute an average
 // only without an albedo map, vertex pigment or instance pigment.
 const unpainted=!map&&!material.vertexColors&&Math.min(tint.r,tint.g,tint.b)>.82;
 tint.multiplyScalar(1.-Math.min(.96,material.metalness??0));
 return new T.ShaderMaterial({
  side:T.DoubleSide,toneMapped:false,vertexColors:!!(material.vertexColors&&mesh.geometry.attributes.color),
  defines:{...(map?{HAS_CHART:1}:{}),...(cloud?{CLOUD_FIELD:1}:{}),
   ...(unpainted?{UNPAINTED:mesh.userData.drivingSurface?.086:.30}:{})},
  uniforms:{...(cloud?cloudUniforms(cloud):{}),albedo:{value:map},cut:{value:material.alphaTest||0},
   pigment:{value:tint},chart:{value:map?.matrix??new T.Matrix3()}},
  vertexShader:sources,fragmentShader:surface
 });
}

const gather=`
 uniform highp sampler2D sunFilm,sunZ;
 uniform mat4 lightSpace,worldSpace;
 uniform vec3 minimum,extent,flux;
 uniform vec2 aperture;
 const int STEPS=92;
 const float size=${across}.;
 const float count=${layers}.;
 void main(){
  float row=floor(gl_FragCoord.y/size);
  float height=mod(row,count);
  vec3 cell=vec3(gl_FragCoord.x/size,(height+.5)/count,mod(gl_FragCoord.y,size)/size);
  vec3 receiver=minimum+cell*extent;
  vec2 origin=(lightSpace*vec4(receiver,1.)).xy*.5+.5;
  vec3 radiant=vec3(0.),direction=vec3(0.);
  vec2 vector=vec2(.932,.362);
  const mat2 spin=mat2(-.7373689,.6754903,-.6754903,-.7373689);
  for(int i=0;i<STEPS;i++){
   float t=(float(i)+.5)/float(STEPS);
   float radius=1.35+96.*t*t;
   vec2 uv=origin+vector*radius/aperture;
   vector=spin*vector;
   if(any(greaterThan(abs(uv-.5),vec2(.499))))continue;
   vec2 pixel=(floor(uv*${resolution}.)+.5)/${resolution}.;
   float depth=texture2D(sunZ,pixel).x;
   if(depth>=.99999)continue;
   vec4 panel=texture2D(sunFilm,pixel);
   vec3 albedo=mod(floor(panel.a/vec3(1.,256.,65536.)),256.)/255.;
   vec3 arm=(worldSpace*vec4(vec3(pixel,depth)*2.-1.,1.)).xyz-receiver;
   float d2=dot(arm,arm);
   vec3 q=arm*inversesqrt(max(.01,d2));
   // For a directional source cos(theta) cancels the foreshortening
   // of the source patch. Area is 2*pi*r*dr in the projected plane.
   float weight=max(0.,-dot(panel.xyz,q))*radius*(384./float(STEPS))*t/(d2+6.25);
   weight*=1.-smoothstep(45.,128.,sqrt(d2));
   vec3 light=albedo*flux*weight;
   radiant+=light;direction+=q*dot(light,vec3(.213,.715,.072));
  }
  float lum=dot(radiant,vec3(.213,.715,.072));
  float finiteGain=1./(1.+lum*.72);
  gl_FragColor=vec4((row<count?radiant:direction)*finiteGain,1.);
 }`;

// Two continuous bands of a half-float atlas hold total irradiance and
// the first angular moment. Interpolate slices at actual world elevations.
const vertex=`
 uniform highp sampler2D groundRadiance;
 uniform vec3 groundMinimum,groundInvExtent;
 varying vec3 diffuseReturn,returnMoment;
 void sampleGround(vec3 p){
  vec3 f=(p-groundMinimum)*groundInvExtent;
  vec3 inside=smoothstep(vec3(.0),vec3(.045),min(f,1.-f));
  float factor=inside.x*inside.y*inside.z;
  float height=clamp(f.y*${layers}.-.5,0.,${layers-1}.);
  vec2 uv=vec2(f.x,(floor(height)+clamp(f.z,.5/${across}.,1.-.5/${across}.))/${2*layers}.);
  vec2 nextUV=uv+vec2(.0,1./${2*layers}.);
  diffuseReturn=factor*mix(texture2D(groundRadiance,uv).rgb,texture2D(groundRadiance,nextUV).rgb,fract(height));
  uv.y+=.5;nextUV.y+=.5;
  returnMoment=factor*mix(texture2D(groundRadiance,uv).rgb,texture2D(groundRadiance,nextUV).rgb,fract(height));
 }`;
const receive=`
 float incidentY=max(.0005,dot(diffuseReturn,vec3(.213,.715,.072)));
 float solidAngle=clamp(.25+.5*dot(siteN,returnMoment)/incidentY,0.,.9);
 reflectedLight.indirectDiffuse+=material.diffuseColor*diffuseReturn*(solidAngle/PI);
 `;

// Same physical irradiance at static terrain samples. The high-resolution
// relief on these two survey grids already uses all fragment sampler units.
// Their tiles share the same position array, just as for projected clouds.
export function sampleIrradiance(grid,minimum,inv,points,normals){
 const data=new Float32Array(points.count*3);
 const row=across*across,split=4*layers*row;
 for(let i=0;i<points.count;i++){
  const u=(points.getX(i)-minimum.x)*inv.x;
  const v=(points.getY(i)-minimum.y)*inv.y;
  const w=(points.getZ(i)-minimum.z)*inv.z;
  const border=Math.min(u,1-u,v,1-v,w,1-w);
  if(border<=0)continue;
  const clamp=(x,n)=>Math.max(0,Math.min(n-1,x*n-.5));
  const x=clamp(u,across),y=clamp(v,layers),z=clamp(w,across);
  const a=Math.floor(x),b=Math.floor(y),c=Math.floor(z);
  let r=0,g=0,blue=0,resultant=0;
  const nx=normals.getX(i),ny=normals.getY(i),nz=normals.getZ(i);
  for(let k=0;k<8;k++){
   const X=k&1,Y=k>>1&1,Z=k>>2;
   const weight=(X?x-a:1-x+a)*(Y?y-b:1-y+b)*(Z?z-c:1-z+c);
   if(!weight)continue;
   const index=4*(a+X+(c+Z)*across+(b+Y)*row),dir=index+split;
   r+=grid[index]*weight;g+=grid[index+1]*weight;blue+=grid[index+2]*weight;
   resultant+=weight*(nx*grid[dir]+ny*grid[dir+1]+nz*grid[dir+2]);
  }
  const edge=Math.min(1,border/.045);
  const scale=edge*edge*(3-2*edge)*Math.max(0,Math.min(.9,.25+.5*resultant/Math.max(.0005,.213*r+.715*g+.072*blue)));
  data[3*i]=scale*r;data[3*i+1]=scale*g;data[3*i+2]=scale*blue;
 }
 return data;
}

export function groundBounce(T,renderer,track,sun,light,cloud=null){
 if(!renderer.isWebGLRenderer||!renderer.extensions.has('EXT_color_buffer_float'))return null;
 const range=new T.Box3(),p=new T.Vector3();
 for(let s=0;s<track.length;s+=8){
  const q=track.sample(s);
  range.expandByPoint(p.set(q.x,q.y,q.z));
 }
 range.min.add(new T.Vector3(-82,-16,-82));range.max.add(new T.Vector3(82,80,82));
 const extent=range.getSize(new T.Vector3());
 const surveyGrid=['bayin','alpine','desert'].includes(track.circuitId);
 const fields=new Set();
 const target=new T.WebGLRenderTarget(across,across*layers*2,{type:surveyGrid?T.FloatType:T.HalfFloatType,
  ...(!surveyGrid||renderer.extensions.has('OES_texture_float_linear')?{}:{minFilter:T.NearestFilter,magFilter:T.NearestFilter}),depthBuffer:false});
 target.texture.name='Route / first diffuse return and direction';
 const inv=new T.Vector3(1,1,1).divide(extent);
 function attach(s,material){
  if(fields.has(material)){
   s.vertexShader='attribute vec3 surveyReturn;varying vec3 ambientReturn;\n'+s.vertexShader.replace(
    '#include <project_vertex>','#include <project_vertex>\nambientReturn=surveyReturn;');
   s.fragmentShader='varying vec3 ambientReturn;\n'+s.fragmentShader.replace(
    '#include <lights_fragment_end>','#include <lights_fragment_end>\nreflectedLight.indirectDiffuse+=ambientReturn*material.diffuseColor/PI;');
   return;
  }
  s.uniforms.groundRadiance={value:target.texture};
  s.uniforms.groundMinimum={value:range.min};s.uniforms.groundInvExtent={value:inv};
  s.vertexShader=vertex+'\n'+s.vertexShader.replace('#include <project_vertex>',
   '#include <project_vertex>\n sampleGround(cameraPosition+mvPosition.xyz*mat3(viewMatrix));');
  s.fragmentShader='varying vec3 diffuseReturn,returnMoment;\n'+s.fragmentShader.replace(
   'reflectedLight.indirectSpecular*=1.-.59*losses;', 'reflectedLight.indirectSpecular*=1.-.59*losses;\n'+receive);
 }
 function capture(survey){
  const {cam,projection}=light;
  const map=new T.WebGLRenderTarget(resolution,resolution,{type:T.FloatType,
   minFilter:T.NearestFilter,magFilter:T.NearestFilter,
   depthTexture:new T.DepthTexture(resolution,resolution,T.UnsignedIntType)});
  const variants=new Map();
  const plane=new T.PlaneGeometry(2,2);
  const mat=new T.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,
   vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:gather,
   uniforms:{
    sunFilm:{value:map.texture},sunZ:{value:map.depthTexture},
    minimum:{value:range.min},extent:{value:extent},lightSpace:{value:projection},
    worldSpace:{value:projection.clone().invert()},flux:{value:sun.color.clone().multiplyScalar(sun.intensity)},
    aperture:{value:new T.Vector2(cam.right-cam.left,cam.top-cam.bottom)}
   }});
  const pass=new T.Scene(),quad=new T.Mesh(plane,mat);
  quad.frustumCulled=false;pass.add(quad);
  try{
   for(const proxy of survey.scene.children){
    const source=survey.emitters.get(proxy);
    if(!variants.has(source.material))variants.set(source.material,emitter(T,source.material,source,cloud));
    proxy.material=variants.get(source.material);
    if(source.instanceColor&&source.count===proxy.count)proxy.instanceColor=source.instanceColor;
   }
   renderer.setRenderTarget(map);renderer.clear();
   renderer.render(survey.scene,cam);
   renderer.setRenderTarget(target);renderer.render(pass,new T.Camera());
   if(surveyGrid){
    const grid=new Float32Array(target.width*target.height*4),cache=new Map();
    renderer.readRenderTargetPixels(target,0,0,target.width,target.height,grid);
    for(const proxy of survey.scene.children){
     const g=proxy.geometry,attr=g.attributes;
     if(!attr.basinHorizon&&!attr.alpineSurveyWeight&&!(attr.arroyos&&attr.ridgeLight))continue;
     if(!cache.has(attr.position)){
      const values=sampleIrradiance(grid,range.min,inv,attr.position,attr.normal);
      cache.set(attr.position,new T.BufferAttribute(values,3));
     }
     g.setAttribute('surveyReturn',cache.get(attr.position));
     fields.add(survey.emitters.get(proxy).material);
    }
   }
  }finally{
   for(const m of variants.values())m.dispose();
   map.dispose();plane.dispose();mat.dispose();
  }
 }
 return {capture,attach,dispose(){target.dispose();}};
}
