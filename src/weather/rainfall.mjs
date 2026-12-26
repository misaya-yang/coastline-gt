import {banks,showerSource} from './rain-banks.mjs';
import {fruitaPrecipitation,mountFruitaRainSky} from './fruita-precipitation.mjs';

// Local rain in repeating 3D parcels. Each drop has its own terminal speed,
// wind response, projected width and relative travel during one exposure.
// Geometry is depth-tested, so the car and rock faces occlude distant drops.
export function rainfall(T,scene,low,track,{canyon=false,bankClock,dynamic=false}={}){
 const g=new T.InstancedBufferGeometry();
 const region=track?.day?'haruna':dynamic&&track?.circuitId==='yunling'?'alpine':track?.circuitId;
 const weather=banks[region]??(dynamic&&!canyon&&region==='desert'?{wind:[2.24,.61],drop:0xacc2d1}:null);
 const layered=canyon||!!weather;
 const near=layered?(low?1980:6580):(low?1510:4730);
 const middle=layered?(low?3680:14360):0,cells=near+middle;
 const seed=new Float32Array(cells*4);
 let a=43119;
 for(let i=0;i<seed.length;i++)seed[i]=(a=(Math.imul(1664525,a)+1013904223)>>>0)/4294967296;
 g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3));
 g.setIndex([0,1,2,1,3,2]);g.setAttribute('drip',new T.InstancedBufferAttribute(seed,4));g.instanceCount=cells;
 if(layered)g.setAttribute('midAir',new T.InstancedBufferAttribute(new Uint8Array(cells).fill(1,near),1));
 const u={rainAmount:{value:1},rainTime:{value:0},roadFloor:{value:0},velocity:{value:new T.Vector3()},screen:{value:810}};
 if(canyon){
  u.rainLight={value:new T.Color(0xa3b1bb).multiplyScalar(.84)};
  if(!dynamic)mountFruitaRainSky(scene,u.rainTime,low);
 }
 if(weather){
  u.windXZ={value:new T.Vector2(...weather.wind)};
  u.rainLight={value:new T.Color(weather.drop).multiplyScalar(region==='akina'?.51:.84)};
  u.mesaWeatherClock=bankClock??u.rainTime;
 }
 const covered=track?.circuitId==='alpine';
 if(covered){
  const bays=[],height=new T.Vector3();
  for(let i=0;i<3;i++){
   const s=.24*track.length+26*i,a=track.sample(s),b=track.sample(s+26);
   bays.push(new T.Vector4(a.x,a.z,b.x,b.z));
   height.setComponent(i,(a.y+b.y)*.5+5.95);
  }
  u.rainBay={value:bays};u.rainRoof={value:height};
 }
 const m=new T.ShaderMaterial({
  defines:{...(covered?{RAIN_SHED:1}:{}),...(canyon?{CANYON_DROPS:1}:{}),...(layered?{DEPTH_DROPS:1}:{}),...(weather?{REGION_DROPS:1}:{})},
  uniforms:u,depthWrite:false,transparent:true,side:T.DoubleSide,forceSinglePass:true,
  vertexShader:`
   attribute vec4 drip;
   uniform float rainTime,roadFloor,screen,rainAmount;
   uniform vec3 velocity;
   #ifdef RAIN_SHED
    uniform vec4 rainBay[3];
    uniform vec3 rainRoof;
   #endif
   varying vec2 coord;
   varying float strength;
   #ifdef DEPTH_DROPS
    attribute float midAir;
    varying float diameter;
    varying float distanceTone;
    ${canyon?fruitaPrecipitation:showerSource(region)}
    #ifdef REGION_DROPS
     uniform vec2 windXZ;
    #endif
   #endif
   void main(){
    vec3 parcel=vec3(20.,11.,20.);
    float size=pow(drip.w,2.25);
    float phase=.71*rainTime+6.2831853*(.7*drip.x+.3*drip.z);
    vec3 wind=vec3(1.77+.67*drip.z,-4.45-4.65*size,.47+.59*drip.x);
    vec3 gust=vec3(.64*sin(phase),0.,.37*sin(phase+1.48));
    #ifdef DEPTH_DROPS
    // Different drop sizes see different advection. The small diffuse
    // droplets travel with gusts, larger drops fall closer to vertical.
    parcel=mix(vec3(25.,14.,26.),vec3(71.,37.,73.),midAir);
    size=pow(drip.w,1.82);
    wind=vec3(1.63+.67*drip.z+.94*(1.-size),-3.00-6.80*sqrt(size),
              .31+.73*drip.x+.66*(1.-size));
    #ifdef REGION_DROPS
     // Large drops cross the wind field quickly and accelerate less.
     wind.xz=windXZ*(.61+.42*(1.-size))+.22*(drip.xz-.5);
    #endif
    gust=vec3(.83*sin(phase+.8*size),.19*cos(phase*1.23),.81*sin(phase+1.48));
    #endif
    vec3 local=mod(drip.xyz*parcel+rainTime*wind+gust-cameraPosition+.5*parcel,parcel)-.5*parcel;
    float h=local.y+cameraPosition.y-roadFloor;
    vec3 v=mat3(viewMatrix)*local;
    vec3 speed=mat3(viewMatrix)*(wind+vec3(.45*cos(phase),0.,.26*cos(phase+1.48))-velocity);
    float z=max(.25,-v.z);
    vec2 travel=(speed.xy+v.xy*speed.z/z)*(.0046+.0016*drip.z+.0011*size);
    #ifdef DEPTH_DROPS
    float exposureTime=.0028+.0022*drip.z+.0013*size;
    travel=(speed.xy+v.xy*speed.z/z)*exposureTime;
    #endif
    vec2 across=normalize(vec2(-travel.y,travel.x)+vec2(1.e-6));
    float pixel=2.*z/(screen*projectionMatrix[1][1]);
    float width=.00045+.00130*size;
    float support=max(width,pixel*.92);
    #ifdef DEPTH_DROPS
    // A few out-of-focus drops near the housing. Subpixel far drops are
    // integrated over one pixel of support, with the correct energy loss.
    width=.00036+.00186*size;
    support=max(width,pixel*mix(.64,1.26,1.-smoothstep(.73,3.40,z)));
    diameter=size;
    #endif
    float lengthM=length(travel);
    float blur=min(1.,.082/max(.001,lengthM));
    v.xy+=position.x*support*across+position.y*.5*travel;
    coord=position.xy;
    float lightPocket=.72+.28*sin(.50*local.x+.28*local.z+phase*.42);
    strength=(.18+.39*size)*min(1.,width/support)*blur*(.71+.29*lightPocket);
    strength*=smoothstep(.62,2.35,z)*(1.-smoothstep(7.8,10.6,length(local)))*smoothstep(.04,.36,h);
    #ifdef DEPTH_DROPS
    vec3 world=cameraPosition+local;
    ${canyon?'vec3 cell=fruitaRainField(world,rainTime);':weather?.front?
     'vec3 cell=showerAt(world);':'vec3 cell=vec3(.17+.22*sin(dot(world.xz,vec2(.04,.016))-.114*rainTime),0.,0.);'}
    float gustPocket=.83+.17*sin(.273*world.x-.19*world.z-.43*rainTime)*
              sin(.151*world.z+.27*world.y+.26*rainTime);
    float closeDefocus=.54+.46*smoothstep(.77,2.9,z);
    float dist=length(local);
    float reachNear=1.-smoothstep(9.8,12.75,dist);
    float reachMiddle=smoothstep(7.6,10.4,dist)*(1.-smoothstep(24.,35.,dist));
    float rainShaft=gustPocket*(1.12+.74*smoothstep(.07,1.24,cell.x));
    strength=(.23+.62*size)*min(.96,width/support)*blur*rainShaft*closeDefocus;
    strength*=smoothstep(.62,1.86,z)*mix(reachNear,reachMiddle,midAir)*smoothstep(.03,.53,h);
    distanceTone=mix(1.,.79,smoothstep(9.,30.,dist));
    ${region==='akina'?`// Droplets scatter headlamp light inside the two forward lobes.
    vec2 lamp=v.xy/z;
    float inside=exp(-pow(abs((abs(lamp.x)-.114)*3.7),2.)-pow(abs((lamp.y+.116)*9.),2.));
    distanceTone*=.46+1.63*inside*smoothstep(2.,6.,z);`:''}
    #endif
    #ifdef RAIN_SHED
     vec3 at=cameraPosition+local;
     for(int i=0;i<3;i++){
      vec2 chord=rainBay[i].zw-rainBay[i].xy,ab=at.xz-rainBay[i].xy;
      float along=clamp(dot(ab,chord)/max(.01,dot(chord,chord)),0.,1.);
      if(at.y<rainRoof[i])strength*=smoothstep(7.3,8.4,length(ab-chord*along));
     }
    #endif
    // Stable thinning by drop ID leaves the largest isolated drops
    // readable as rain eases. No geometry or random arrays are rebuilt.
    float rank=fract(dot(drip.xyz,vec3(17.3,31.7,53.2)));
    strength*=1.-smoothstep(rainAmount,rainAmount+.08,rank+.08*(1.-rainAmount));
    gl_Position=projectionMatrix*vec4(v,1.);
   }`,
  fragmentShader:`varying vec2 coord;varying float strength;
   #ifdef DEPTH_DROPS
    uniform vec3 rainLight;
    varying float diameter;
    varying float distanceTone;
   #endif
   void main(){
    float exposure=(1.-smoothstep(.24,1.,abs(coord.y)))*(.82+.18*smoothstep(-.45,.63,coord.y));
    float a=strength*(1.-smoothstep(.02,1.,abs(coord.x)))*exposure;
    #ifdef DEPTH_DROPS
     // Faded shutter tail and a broader drop head avoid hard line ends.
     float tip=.77+.23*smoothstep(-.17,.68,coord.y);
     a*=tip*(.73+.27*smoothstep(.05,.40,diameter));
    #endif
    if(a<.003)discard;
    #ifdef DEPTH_DROPS
    gl_FragColor=vec4(rainLight*(.95+.28*diameter)*distanceTone,a);
    #else
    gl_FragColor=vec4(.52,.63,.72,a);
    #endif
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
 const rain=new T.Mesh(g,m);
 rain.name='Weather / wind-driven rainfall';rain.frustumCulled=false;rain.renderOrder=12;
 scene.add(rain);
 const previous=new T.Vector3(),motion=new T.Vector3();
 let last=null;
 return (camera,state,t,calm)=>{
  u.rainAmount.value=state?.precipitation??1;
  rain.visible=!calm&&u.rainAmount.value>.001;
  if(!camera?.position||!state)return;
  u.screen.value=globalThis.innerHeight||810;u.rainTime.value=t;
  u.roadFloor.value=state.y-(state.groundClearance||0);
  const dt=last===null?0:t-last;
  motion.set(Math.sin(state.yaw),0,Math.cos(state.yaw)).multiplyScalar(state.speed);
  if(dt>.001&&dt<.16&&previous.distanceToSquared(camera.position)<Math.max(2.1,Math.abs(state.speed)*dt*2.15+.8)**2){
   motion.subVectors(camera.position,previous).multiplyScalar(1/dt);
  }
  if(last===null||calm||dt<0)u.velocity.value.copy(motion);
  else u.velocity.value.lerp(motion,1-Math.exp(-11*Math.min(.08,dt)));
  previous.copy(camera.position);
  last=t;
 };
}
