import {reliefOcclusion} from './relief-occlusion.mjs';

/**
 * One linear colour + depth resolve for desktop WebGL2. No extra geometry pass.
 * Compute contact darkening in metres and trace rain reflections only on film
 * marked by the wet material. The road's photographic probe survives misses.
 * Keep the original direct path for coarse pointers and unsupported targets.
 */
const fullscreen = `
 varying vec2 uvScreen;
 void main(){
   uvScreen=position.xy*.5+.5;
   gl_Position=vec4(position.xy,0.,1.);
 }`;
const resolve = `
 uniform sampler2D radiance, depthMap;
 uniform vec2 texel, tangent, clipRange;
 uniform vec3 upView;
 uniform float night, measuredBackground, shutter;
 uniform mat4 wetWorld;
 uniform mat4 lastClipFromEye;
 uniform vec3 carEye;
 uniform vec4 hub[4],spin[4];
 uniform float exposureTime;
 varying vec2 uvScreen;
 float distanceAt(vec2 uv){
   float d=texture2D(depthMap,uv).r;
   return clipRange.x*clipRange.y/(clipRange.x+(1.-d)*(clipRange.y-clipRange.x));
 }
 vec3 pointAt(vec2 uv){
   return vec3((uv*2.-1.)*tangent,-1.)*distanceAt(uv);
 }
 // Choose the neighbour on the same side of a depth discontinuity. Central
 // differences turn the contour of the car into a halo against the asphalt.
 vec3 localAxis(vec2 delta,vec3 p){
   vec3 a=p-pointAt(uvScreen-delta),b=pointAt(uvScreen+delta)-p;
   return abs(a.z)<abs(b.z)?a:b;
 }
 ${reliefOcclusion}
 float contact(vec3 p,vec3 n){
   // Two rings, with a smaller support close to the car. Stable sample pattern
   // tied to pixel centres; no temporal noise or previous-frame ghosting.
   float r=clamp(.16-.022*p.z,.24,1.55);
   vec2 radius=min(vec2(.065),vec2(r)/(-2.*p.z*tangent));
   vec2 spoke=vec2(.94,.341);
   mat2 turn=mat2(.5,.8660254,-.8660254,.5);
   float occ=0.;
   for(int i=0;i<6;i++){
     for(int j=0;j<2;j++){
       vec2 arc=j==0?spoke:mat2(.8660254,.5,-.5,.8660254)*spoke;
       vec2 stepUV=round(arc*radius*(j==0?.155:.56)/texel)*texel;
       vec3 toSample=pointAt(uvScreen+stepUV)-p;
       float d2=dot(toSample,toSample);
       float cosine=dot(n,toSample)*inversesqrt(max(1e-6,d2));
       occ+=max(0.,cosine-.115)*max(0.,1.-d2/(r*r));
     }
     spoke=turn*spoke;
   }
   #ifdef DEEP_LIGHT
   // Near-field ring between the tyre and ground. Keep the same overall
   // energy so more samples do not simply darken the entire frame.
   if(-p.z<22.) {
     float micro=0.;
     vec2 dir=vec2(.7933533,.6087614);
     float cutoff=clamp(r*.32,.08,.24);
     for(int k=0;k<6;k++){
       vec2 offset=round(dir*radius*.066/texel)*texel;
       vec3 s=pointAt(uvScreen+offset)-p;
       float d2=dot(s,s);
       micro+=max(0.,dot(n,s)*inversesqrt(max(1.e-6,d2))-.125)*max(0.,1.-d2/(cutoff*cutoff));
       dir=turn*dir;
     }
     occ=mix(occ,2.*micro,.31*(1.-smoothstep(12.,22.,-p.z)));
   }
   #endif
   return min(.51,occ*.19)*(1.-smoothstep(42.,98.,-p.z));
 }
 #if defined(ROAD_RAIN) || defined(BASIN_RETURN)
 vec2 projectPoint(vec3 p){
   return .5-.5*p.xy/(p.z*tangent);
 }
 bool finiteReturn(vec3 light){
   // An invalid HDR tap must not turn the receiving road pixel black.
   return !any(isnan(light))&&!any(isinf(light));
 }
 #endif
 #ifdef BASIN_RETURN
 // Reproject the opposite bank, mountain and bridge from the same
 // exposure. A failed or off-frame ray leaves the measured sky and
 // four directional bank horizons from the water material untouched.
 vec3 kaiduReturn(vec3 base,vec3 p,float mark){
   vec3 eye=normalize(p);
   float slope=(mark-3.5)/3.8;
   vec3 ray=normalize(reflect(eye,upView)+slope*upView);
   float elevation=dot(ray,upView);
   if(elevation<.009||ray.z>-.04)return base;
   float previous=.0,dist=max(.42,-p.z*.012);
   vec3 start=p+upView*.068;
   for(int i=0;i<24;i++){
     vec3 q=start+dist*ray;
     vec2 at=projectPoint(q);
     if(any(greaterThan(abs(at-.5),vec2(.498))))break;
     if(-q.z>distanceAt(at)){
       float lo=previous,hi=dist;
       for(int j=0;j<5;j++){
         float s=(lo+hi)*.5;
         vec3 testPoint=start+s*ray;
         if(-testPoint.z>distanceAt(projectPoint(testPoint)))hi=s;else lo=s;
       }
       q=start+hi*ray;
       at=projectPoint(q);
       float gap=abs(-q.z-distanceAt(at));
       float accept=1.-smoothstep(.14+.018*hi,.32+.071*hi,gap);
       float edge=1.-smoothstep(.462,.499,max(abs(at.x-.5),abs(at.y-.5)));
       vec4 centre=texture2D(radiance,at);
       if(centre.a>1.05||accept<.01)break;
       vec2 scatter=texel*vec2(.73,1.82)*mix(.8,3.4,smoothstep(1.,125.,hi));
       vec3 colour=.46*centre.rgb+.27*(texture2D(radiance,at+scatter).rgb+
                      texture2D(radiance,at-scatter).rgb);
       if(!finiteReturn(colour))break;
       float facing=clamp(.5*(elevation-dot(eye,upView)),.0,1.);
       float fresnel=.0204+.9796*pow(1.-facing,5.);
       float reach=smoothstep(.35,2.1,hi)*(1.-smoothstep(165.,390.,-p.z));
       return mix(base,colour,accept*edge*reach*(.083+.72*fresnel));
     }
     previous=dist;
     dist=dist*1.34+.28;
   }
   return base;
 }
 #endif
 #ifdef ROAD_RAIN
 vec3 skyReturn(vec3 base,vec3 p,vec3 dir,float facing,float film){
     vec2 uv=projectPoint(dir);
     if(any(greaterThan(abs(uv-.5),vec2(.49))))return base;
     float z=distanceAt(uv);
     if(z<max(6.,-1.23*p.z))return base;
     uv=projectPoint(p+dir*((z+p.z)/(-dir.z)));
     if(any(greaterThan(abs(uv-.5),vec2(.49))))return base;
     float contact=distanceAt(uv);
     if(contact<-1.12*p.z)return base;
     vec2 blur=texel*vec2(2.3,4.1)*(1.1-film);
     vec3 distant=.44*texture2D(radiance,uv).rgb
                  +.28*texture2D(radiance,uv+blur).rgb
                  +.28*texture2D(radiance,uv-blur).rgb;
     if(!finiteReturn(distant))return base;
     float edge=1.-smoothstep(.39,.49,max(abs(uv.x-.5),abs(uv.y-.5)));
     float view=.02+.98*pow(1.-clamp(facing,0.,1.),5.);
     return mix(base,distant,edge*view*film*.57);
 }
 #ifdef ROUGH_WATER
 float waveHeight(vec2 x){
   vec2 p=floor(x),t=fract(x);
   t=t*t*(3.-2.*t);
   vec4 a=fract(dot(p,vec2(.1213,.1037))+vec4(.0,.1213,.1037,.225));
   a*=a+31.7;a=fract(a*a);
   return mix(mix(a.x,a.y,t.x),mix(a.z,a.w,t.x),t.y);
 }
 #endif
 #ifdef LOCAL_WET_SKY
 uniform highp samplerCube wetSky;
 uniform float wetSkyWidth;
 // The rough fraction sees the valley, canopy and gantries even when a
 // surface lies outside the chase frustum. The wet plane already resolves
 // nearby contacts, so the upper cube lobes carry no sharp second image.
 vec3 reflectedSurroundings(vec3 base,vec3 p,vec3 n,float water){
   if(water<.019||dot(n,upView)<.80)return base;
   float nearWeight=1.-smoothstep(24.,63.,-p.z);
   vec3 ray=normalize(p);
   float cosine=clamp(dot(-ray,n),0.,1.);
   float fresnel=.0204+.9796*pow(1.-cosine,5.);
   vec3 reflected=mat3(wetWorld)*reflect(ray,n);
   float continuity=smoothstep(.06,.52,water);
   float spread=mix(.096,.024,continuity)+.052*(1.-nearWeight);
   float lod=clamp(log2(1.+wetSkyWidth*spread),1.,5.);
   vec3 incoming=textureLod(wetSky,reflected,lod).rgb;
   if(!finiteReturn(incoming))return base;
   float coverage=water*(.36+.64*nearWeight);
   return mix(base,incoming,coverage*(.11+.76*fresnel)*(1.-.46*continuity));
 }
 #endif
 // A wet chip-seal surface has a rough, broken reflection. March in eye
 // space and bisect a crossing. Reject occluded, off-frame and grazing hits.
 vec3 rainReflection(vec3 base,vec3 p,vec3 n,float film){
   #ifdef ROUGH_WATER
    // Sample slopes in world metres, independent of the screen-space depth
    // derivative. A thin wet coat follows rough binder. A pool is smoother.
    vec2 xz=(wetWorld*vec4(p,1.)).xz;
    vec2 wave=vec2(waveHeight(xz*vec2(11.3,8.1)),waveHeight(xz.yx*vec2(6.7,10.5)+4.7))-.5;
    float steep=mix(.022,.004,film)*(1.-smoothstep(6.,19.,-p.z));
    n=normalize(n+vec3(wave.x,0.,wave.y)*mat3(wetWorld)*steep);
   #endif
   float facing=max(.0,dot(-normalize(p),n));
   vec3 dir=reflect(normalize(p),n);
   if(dir.z>-.02||dot(n,upView)<.78)return base;
   // Far environment lookup uses the actual projected reflected ray. A
   // second depth sample corrects the parallax of a wall above the verge.
   // Do not march all the way to the skyline for each damp asphalt pore.
   float traceWeight=smoothstep(.22,.47,film)*(1.-smoothstep(19.,27.,-p.z));
   #ifndef ROUGH_WATER
    traceWeight=step(.35,film)*step(-24.,p.z);
   #endif
   #ifdef BALANCED_OPTICS
    // Resolve contact with nearby scenery. Farther along the road use
    // the same projected sky and prefiltered probe as a grazing ray.
    const int traceSteps=12;
    traceWeight*=1.-smoothstep(9.,16.,-p.z);
   #else
    const int traceSteps=22;
   #endif
   vec3 fallback=base;
   if(traceWeight<1.)fallback=skyReturn(base,p,dir,facing,film);
   if(traceWeight<=.0)return fallback;
   float dist=.12,previous=.0;
   vec3 origin=p+n*.038;
   for(int i=0;i<traceSteps;i++){
     vec3 q=origin+dir*dist;
     vec2 uv=projectPoint(q);
     if(any(greaterThan(abs(uv-.5),vec2(.499))))break;
     float crossing=-q.z-distanceAt(uv);
     if(crossing>=.0){
       float lo=previous,hi=dist;
       for(int k=0;k<4;k++){
         float mid=(lo+hi)*.5;
         vec3 testPoint=origin+dir*mid;
         if(-testPoint.z>distanceAt(projectPoint(testPoint)))hi=mid;else lo=mid;
       }
       q=origin+hi*dir;uv=projectPoint(q);
       float gap=-q.z-distanceAt(uv);
       if(gap>.24+.043*hi||hi<.22)break;
       vec2 fringe=texel*vec2(1.,1.8)*min(6.,1.25+hi*.17)*(1.35-film);
       vec3 light=.34*texture2D(radiance,uv).rgb
                 +.22*texture2D(radiance,uv+vec2(fringe.x,0.)).rgb
                 +.22*texture2D(radiance,uv-fringe).rgb
                 +.22*texture2D(radiance,uv+vec2(0.,fringe.y)).rgb;
       if(!finiteReturn(light))break;
       float fade=1.-smoothstep(.43,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
       float fresnel=.04+.96*pow(1.-clamp(facing,0.,1.),5.);
       // Fade grazing misses and partial intersections on thin rails.
       float valid=1.-smoothstep(.06+.007*hi,.24+.043*hi,abs(gap));
       return mix(fallback,mix(base,light,valid*fade*film*(.13+.64*fresnel)),traceWeight);
     }
     previous=dist;
     dist=dist*1.30+.095;
   }
   return mix(fallback,base,traceWeight);
 }
 #endif
 // Use the current instant's visible rim and its measured angular velocity.
 // Samples follow the projected circular arc. Reject foreground wheel arches.
 vec3 wheelArc(vec3 src,vec3 p){
   for(int i=0;i<4;i++){
     vec3 d=p-hub[i].xyz,a=spin[i].xyz;
     vec3 radial=d-a*dot(a,d);
     float r=length(radial)/max(.01,hub[i].w);
     if(abs(dot(a,d))>.23||r>.95)continue;
     float angle=clamp(exposureTime*spin[i].w,-.48,.48);
     if(abs(angle)<.02)continue;
     vec3 tangentDir=cross(a,radial);
     vec3 sum=src;float count=1.;
     for(int j=-3;j<=3;j++){
       if(j==0)continue;
       float t=angle*float(j)/6.;
       vec3 q=p+(cos(t)-1.)*radial+sin(t)*tangentDir;
       vec2 look=.5-.5*q.xy/(q.z*tangent);
       float k=1.-smoothstep(.03,.12,abs(distanceAt(look)+q.z));
       vec4 sampleColor=texture2D(radiance,look);
       // A caliper visible through a spoke stays at its single mounted angle.
       k*=1.-smoothstep(1.01,1.18,sampleColor.a);
       count+=k;sum+=k*sampleColor.rgb;
     }
     return mix(src,sum/count,1.-smoothstep(.82,.95,r));
   }
   return src;
 }
 // Project a stationary world point into the last camera, then integrate
 // a short exposure along its screen velocity. Do not drag the vehicle, the
 // horizon, a foreground edge or a previous frame's colour into this pixel.
 vec3 integrateMotion(vec3 src,vec3 p){
   if(shutter<=.0||-p.z>110.)return src;
   float rangeToCar=distance(p,carEye);
   if(rangeToCar<2.72)return wheelArc(src,p);
   float weightWorld=smoothstep(2.72,4.15,rangeToCar)*(1.-smoothstep(65.,110.,-p.z));
   vec4 last=lastClipFromEye*vec4(p,1.);
   if(last.w<.12)return src;
   vec2 motion=(uvScreen-(.5+.5*last.xy/last.w))*shutter;
   float pixels=length(motion/texel);
   if(pixels<.85)return src;
   #ifdef MESA_LENS
    motion*=min(1.,7.6/max(pixels,.0001));
   #else
    motion*=min(1.,4.4/max(pixels,.0001));
   #endif
   vec3 sum=src;float weight=1.;
   #ifdef MESA_LENS
    const int extent=4;
   #else
    const int extent=2;
   #endif
   for(int i=-extent;i<=extent;i++){
     if(i==0)continue;
     vec2 uv=uvScreen+motion*(float(i)*.44/float(extent));
     float dz=abs(distanceAt(uv)+p.z);
     float w=1.-smoothstep(.07-.022*p.z,.14-.046*p.z,dz);
     sum+=w*texture2D(radiance,uv).rgb;
     weight+=w;
   }
   return mix(src,sum/weight,weightWorld*.76*smoothstep(.85,2.,pixels));
 }
 void main(){
   vec2 uv=uvScreen;
   vec4 src=texture2D(radiance,uv);
   vec3 col=max(vec3(0.),src.rgb);
   vec3 point=pointAt(uv);
   if(src.a<1.01)col=integrateMotion(col,point);
   #ifdef BASIN_RETURN
    if(src.a>3.06&&src.a<3.94&&-point.z<390.)col=kaiduReturn(col,point,src.a);
   #endif
   #ifndef LIGHT_PASS
   #ifdef LANDSCAPE_CONTACT
    if(-point.z<850.){
   #else
    if(-point.z<98.){
   #endif
     vec3 dx=localAxis(vec2(texel.x,0.),point);
     vec3 dy=localAxis(vec2(0.,texel.y),point);
     vec3 norm=cross(dx,dy);
     norm*=inversesqrt(max(1e-15,dot(norm,norm)));
     #ifdef ROAD_RAIN
       if(src.a<.99&&-point.z<98.){
        vec3 unresolved=col;
        #ifdef LOCAL_WET_SKY
         col=reflectedSurroundings(col,point,norm,1.-src.a);
        #endif
        col=rainReflection(col,point,norm,1.-src.a);
        // Hand both lobes back to the material before the depth budget ends.
        col=mix(col,unresolved,smoothstep(70.,98.,-point.z));
       }
     #endif
     #ifdef LANDSCAPE_CONTACT
      col=shelterLight(col,point,norm,clamp(1.-src.a,0.,1.));
      if(-point.z<28.){
       float ao=contact(point,norm)*(1.-smoothstep(7.,28.,-point.z));
       col*=1.-ao*(1.-.55*min(col,vec3(1.)));
      }
     #else
      float slope=1.-smoothstep(.41,.86,abs(dot(norm,upView)));
      float ao=contact(point,norm)*(1.-.92*slope*smoothstep(7.,16.,-point.z));
      col*=1.-ao*(1.-.55*min(col,vec3(1.)));
     #endif
   }
   // Short optical spread from bright sources in linear light, before the
   // display curve. A lamp can illuminate adjacent pixels without lifting blacks.
   vec3 glare=vec3(0.);
   for(int i=0;i<6;i++){
     float a=float(i)*2.4;
     vec2 o=vec2(cos(a),sin(a))*(1.6+float(i)*1.15)*texel;
     vec3 tap=texture2D(radiance,uv+o).rgb;
     glare+=clamp(tap-vec3(mix(.94,.46,night)),vec3(0.),vec3(2.4));
   }
   col+=glare*mix(.005,.012,night);
   #endif
   // The coast uses a finished photographic plate. Leave its display exposure
   // intact. The rest of the scene is still in linear HDR at this point.
   gl_FragColor=vec4(col,1.);
   if(measuredBackground<.5||-point.z<clipRange.y*.999){
     #include <tonemapping_fragment>
   }
   #include <colorspace_fragment>
 }`;

// Keep the scene in the same colour pipeline when resizing the browser.
// A full-resolution Retina back buffer can overspend the four-sample colour
// and depth budget. CSS, instruments and controls stay at display resolution.
export function nativePixelRatio(width,height,dpr){
 // Bound explicit capture on larger external displays to one UHD buffer.
 // Callers report the real target dimensions even if that bound is reached.
 return Math.min(dpr||1,Math.sqrt(8294400/Math.max(1,width*height)));
}
// Drive quality may fluctuate for a few seconds after a tunnel or camera
// change. Keep the tyres, rail posts and moving canopy attached to the road
// on desktop high. Small touch screens and the low tier keep their fallback.
export function drivingDetail(low,coarse,mesa){
 const full=!low&&!coarse;
 return {floor:full?.85:.55,canDropShadow:!full&&!coarse&&!mesa};
}
export function drawingPixelRatio(width,height,dpr,scale,coarse,resolve){
 const retina=!!resolve&&!coarse&&dpr>=1.75;
 // Phone-sized touch screens were allocating only ~420k pixels of the
 // existing 720p budget. Spend the unused pixels on contours. Larger tablets
 // retain their original ceiling and the frame-time controller still applies.
 const touchLimit=coarse?Math.max(1.12,Math.min(1.6,Math.sqrt(880000/Math.max(1,width*height)))):1;
 const requested=Math.min(dpr||1,coarse?touchLimit:retina?1.5:1.35);
 if(!resolve)return Math.max(.5,requested*scale);
 const limit=Math.sqrt((retina?3100000:1920*1080)/(Math.max(1,width)*Math.max(1,height)));
 return Math.min(requested,limit)*scale;
}

// The offscreen target stores coverage in its alpha channel. A value
// above one identifies fixed brake hardware behind a rotating wheel.
export function markBrakeHardware(root){
 const seen=new Set();
 root.traverse(group=>{
   if(!group.name.endsWith(' | stationary caliper'))return;
   group.traverse(mesh=>{
     const m=mesh.material;
     if(!m?.isMeshStandardMaterial||seen.has(m)||m.transparent)return;
     seen.add(m);
     const hook=m.onBeforeCompile,prior=m.customProgramCacheKey();
     m.customProgramCacheKey=()=>prior+'|brake-hardware';
     m.onBeforeCompile=function(shader,r){
       hook.call(this,shader,r);
       shader.fragmentShader=shader.fragmentShader.replace('#include <dithering_fragment>',
        '#include <dithering_fragment>\ngl_FragColor.a=2.;');
     };
     m.needsUpdate=true;
   });
 });
 return seen.size;
}

export function createOptics(T,renderer,{circuit,weather,day=false,coarse=false,mesa=false,low=false,lensRain=null,vehicleReturn=null,native=false,ultra=false,samples=low?0:4,balanced=false}){
 if(coarse||!renderer.getContext)return null;
 const gl=renderer.getContext();
 if(!gl.getExtension('EXT_color_buffer_float')||
    !low&&(!samples||!gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)?.includes(samples)))return null;
 const size=new T.Vector2(),up=new T.Vector3();
 const target=new T.WebGLRenderTarget(1,1,{
   samples,type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),
   generateMipmaps:false,depthBuffer:true,stencilBuffer:false,resolveDepthBuffer:true
 });
 target.texture.name='Coastline / road radiance';
 const uniforms={
   wetWorld:{value:new T.Matrix4()},radiance:{value:target.texture},depthMap:{value:target.depthTexture},
   tangent:{value:new T.Vector2()},clipRange:{value:new T.Vector2()},texel:{value:new T.Vector2()},
   upView:{value:up},night:{value:+(circuit==='akina'&&!day)},
   measuredBackground:{value:0},shutter:{value:0},
   lastClipFromEye:{value:new T.Matrix4()},carEye:{value:new T.Vector3()},
   hub:{value:Array.from({length:4},()=>new T.Vector4())},
   spin:{value:Array.from({length:4},()=>new T.Vector4())},exposureTime:{value:0}
 };
 const surface=new T.ShaderMaterial({
   name:'Road optics / depth contacts and wet surface reflections',
   defines:{...(ultra?{DEEP_LIGHT:1}:{}),...(!low&&weather==='rain'?{ROAD_RAIN:1}:{}),...(!mesa&&!low&&weather==='rain'?{ROUGH_WATER:1}:{}),...(mesa&&!low?{MESA_LENS:1}:{}),...(low?{LIGHT_PASS:1}:{})},vertexShader:fullscreen,fragmentShader:resolve,
   uniforms,depthTest:false,depthWrite:false,blending:T.NoBlending
 });
 if(!low&&!mesa)surface.defines.LANDSCAPE_CONTACT=1;
 if(!low&&circuit==='bayin')surface.defines.BASIN_RETURN=1;
 if(balanced&&weather==='rain')surface.defines.BALANCED_OPTICS=1;
 const mirror=weather==='rain'&&!low&&!balanced?vehicleReturn?.(T,renderer,surface,uniforms,{port:circuit==='city',ultra}):null;
 const updateLens=lensRain?.(T,surface,uniforms);
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
 const quad=new T.Mesh(geo,surface),screen=new T.Scene(),view=new T.OrthographicCamera();
 quad.frustumCulled=false;
 screen.add(quad);
 const lastVp=new T.Matrix4(),lastEye=new T.Vector3();
 let active=false,continuous=false,column=null,airDensity=null,rainAirMounted=false;
 function airlight(setup,visibility,air,projectors){
  if(column||!visibility||weather!=='fog'||low)return;
  column=setup(T,surface,uniforms,visibility,day?'haruna':circuit,projectors);
  airDensity=air.mainDensity;
  surface.needsUpdate=true;
 }
 function rainAir(setup,projectors){
  if(rainAirMounted||weather!=='rain'||low||!projectors)return;
  setup(surface,uniforms,projectors);
  rainAirMounted=true;
  surface.needsUpdate=true;
 }
 function setWetSky(texture){
  if(!texture?.isCubeTexture||!surface.defines.ROUGH_WATER||uniforms.wetSky?.value===texture)return;
  uniforms.wetSky={value:texture};
  uniforms.wetSkyWidth={value:texture.image[0].width};
  surface.defines.LOCAL_WET_SKY=1;surface.needsUpdate=true;
 }
 function resetMotion(){continuous=false;uniforms.shutter.value=0;}
 const totals={calls:0,triangles:0};
 function resize(){
   resetMotion();
   renderer.getDrawingBufferSize(size);
   // Bound the MSAA attachment footprint on high-DPI external displays.
   active=size.x*size.y<=3200000||(native&&size.x*size.y<=8294400);
   if(!active){target.setSize(1,1);return;}
   target.setSize(size.x,size.y);mirror?.resize(size.x,size.y);
   uniforms.texel.value.set(1/size.x,1/size.y);
 }
 function withWorldTarget(work){
  if(!active)return work();
  const previous=renderer.getRenderTarget();
  try{renderer.setRenderTarget(target);return work();}
  finally{renderer.setRenderTarget(previous);}
 }
 async function compile(scene,camera){
   if(!active)return renderer.compileAsync(scene,camera);
   let world;
   const previous=renderer.getRenderTarget();
   try{
     renderer.setRenderTarget(target);
     world=renderer.compileAsync(scene,camera);
   }finally{renderer.setRenderTarget(previous);}
   await Promise.all([world,renderer.compileAsync(screen,view)]);
 }
 function render(scene,camera,hasPlate,pose,dt,drive,car,track){
   if(!active){renderer.render(scene,camera);return;}
   const previous=renderer.getRenderTarget(),rho=airDensity?.value;
   try{
     if(column)airDensity.value=0;
     renderer.setRenderTarget(target);
     renderer.render(scene,camera);
     const stats=renderer.info.render;
     totals.calls=stats.calls;totals.triangles=stats.triangles;
   }finally{
     if(column)airDensity.value=rho;
     renderer.setRenderTarget(previous);
   }
   if(drive)column?.advance(dt);
   const returns=mirror?.update(scene,camera,pose,car,track);
   if(returns){totals.calls+=returns.calls;totals.triangles+=returns.triangles;}
   uniforms.wetWorld.value.copy(camera.matrixWorld);
   const m=camera.projectionMatrix.elements;
   uniforms.tangent.value.set(1/m[0],1/m[5]);
   uniforms.clipRange.value.set(camera.near,camera.far);
   uniforms.measuredBackground.value=+hasPlate;
   up.set(0,1,0).transformDirection(camera.matrixWorldInverse);
   const stable=continuous&&drive&&dt>0&&dt<.07&&camera.position.distanceToSquared(lastEye)<16;
   const exposure=stable?Math.min(dt,mesa?.0038:.0032)*T.MathUtils.smoothstep(Math.abs(pose.speed),10,33):0;
   uniforms.shutter.value=exposure?exposure/dt:0;
   uniforms.exposureTime.value=exposure;
   uniforms.lastClipFromEye.value.multiplyMatrices(lastVp,camera.matrixWorld);
   if(car?.root.visible&&exposure){
     uniforms.carEye.value.set(pose.x,pose.y+.65,pose.z).applyMatrix4(camera.matrixWorldInverse);
     car.wheelExposure(camera.matrixWorldInverse,uniforms.hub.value,uniforms.spin.value);
   }else{
     // Disable the body exemption when the scene omits the player model
     // or when the exposure has not started after changing views.
     uniforms.carEye.value.set(0,0,1000);
   }
   lastVp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
   lastEye.copy(camera.position);
   continuous=!!drive;
   updateLens?.(dt,pose,camera,drive&&!camera.userData.cockpit);
   renderer.render(screen,view);
   totals.calls+=renderer.info.render.calls;
   totals.triangles+=renderer.info.render.triangles;
 }
 function lanternAir(setup,fixtures){
   if(!low && fixtures && uniforms.night.value)setup(surface,fixtures,weather);
 }
 return {resize,compile,withWorldTarget,render,resetMotion,setWetSky,airlight,rainAir,lanternAir,get active(){return active;},
   get volumeLights(){return active&&!!column;},
   get stats(){return active?totals:renderer.info.render;},
   dispose(){column?.dispose();mirror?.dispose();geo.dispose();surface.dispose();target.dispose();}};
}
