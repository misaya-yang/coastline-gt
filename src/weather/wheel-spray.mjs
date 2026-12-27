import {roadSupport} from '../world/road-network.mjs';
import {banks} from './rain-banks.mjs';
// Splash stays near the bow/side of each contact patch. Tread pickup breaks
// into millimetre-scale drops and an entrained rear wake. These are separate
// mechanisms (FHWA-HRT-15-062), all driven by the real wheel pose.
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const smooth=(a,b,n)=>{const f=clamp((n-a)/(b-a),0,1);return f*f*(3-2*f);};
const finite=(n,f=0)=>Number.isFinite(n)?n:f;
const lerp=(a,b,t)=>a+(b-a)*t;
const steps=6;

function riggedWheels(car){
 const hubs=car?.roadPlane?.children?.filter(o=>o.name.includes('steering pivot'))??[];
 return hubs.map(hub=>{
  let width=.24,radius=0;
  hub.traverse(o=>{
   const b=o.geometry?.boundingBox;
   if(!b)return;
   const h=b.max.y-b.min.y,w=b.max.x-b.min.x;
   if(h>radius&&w>.12&&w<.49){radius=h;width=w;}
  });
  return {hub,width};
 });
}

function makeCrown(T,lighting,low,canyon,alderWake){
 // Curved skirts flank each contact patch. The Canyon model adds a short
 // sheet of tread water at the back of each skirt, before it atomizes.
 const slices=low?4:canyon?9:steps,fans=canyon?16:8,count=fans*(slices+1)*3;
 const positions=new Float32Array(count*3),data=new Float32Array(count*3),indices=[];
 const geometry=new T.BufferGeometry();
 const p=new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage);
 const field=new T.BufferAttribute(data,3).setUsage(T.DynamicDrawUsage);
 geometry.setAttribute('position',p);geometry.setAttribute('waterSheet',field);
 for(let fan=0;fan<fans;fan++)for(let u=0;u<slices;u++)for(let v=0;v<2;v++){
  const a=(fan*(slices+1)+u)*3+v,b=a+3;
  indices.push(a,a+1,b,b,a+1,b+1);
 }
 geometry.setIndex(indices);
 const material=new T.ShaderMaterial({
  name:'Tyre bow and side waves',side:T.DoubleSide,transparent:true,depthWrite:false,
  defines:{...(canyon?{CANYON_SPRAY:1}:{}),...(alderWake?{ALDER_WAKE:1}:{})},
  uniforms:lighting,
  vertexShader:`
   attribute vec3 waterSheet;varying vec3 waterPoint,sheet;
   void main(){
    waterPoint=position;sheet=waterSheet;
    gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   uniform vec3 skyIrradiance,keyTint,toLight;
   varying vec3 waterPoint,sheet;
   void main(){
    vec3 eye=normalize(cameraPosition-waterPoint);
    vec3 n=normalize(cross(dFdx(waterPoint),dFdy(waterPoint)));
    if(n.y<0.)n=-n;
    float V=clamp(dot(n,eye),0.,1.);
    float fresnel=.0204+.9796*pow(1.-V,5.);
    float light=pow(max(dot(reflect(-eye,n),toLight),0.),92.);
    float t=sheet.x,d=sheet.y,amount=abs(sheet.z);
    float shape=smoothstep(0.,.10,t)*(1.-smoothstep(.52,1.,t))*
                smoothstep(.03,.30,d)*(1.-smoothstep(.42,1.,d));
    float curve=.77+.23*sin(t*29.+dot(waterPoint.xz,vec2(8.4,9.8))+5.*d);
    #ifdef CANYON_SPRAY
    // Several torn lobes leave the tread, then the rim breaks into drops.
    float tear=.51+.30*sin(t*25.+dot(waterPoint.xz,vec2(17.3,-13.7)))+
                    .19*sin(t*51.+dot(waterPoint.xz,vec2(-17.9,26.9)));
    curve*=mix(1.,smoothstep(.12,.67,tear),smoothstep(.28,.67,t));
    shape*=.55+.45*smoothstep(.02,.38,d);
    if(sheet.z<0.){
      // Each strip is the footprint of one sidewall's spray. The short
      // coherent root feeds the fine wake aft, behind the spinning tread.
      float veil=.20+.80*smoothstep(-.09,.73,tear);
      shape=.48*smoothstep(0.,.055,t)*(1.-smoothstep(.15,.77,t))*
        smoothstep(.04,.31,d)*(1.-smoothstep(.55,.96,d))*veil;
      fresnel=min(.27,.11+.18*fresnel);
      light*=.16;
    }else{
      shape*=.28+.44*smoothstep(.17,.77,tear);
      fresnel*=.49;
      light*=.21;
    }
    #endif
    #ifdef ALDER_WAKE
    // A deeper patch forms a narrow lip before the film breaks into drops.
    // Thin sheet elsewhere stays mostly transparent beneath the canopy.
    if(sheet.z>0.){
     float lip=smoothstep(.32,.49,d)*(1.-smoothstep(.54,.85,d));
     shape+=.58*lip*smoothstep(.15,.49,amount)*smoothstep(.08,.29,t)*
       (1.-smoothstep(.38,.82,t))*curve;
    }
    #endif
    float separation=length(cameraPosition-waterPoint);
    float a=shape*amount*curve*(.38+.51*fresnel+.16*light)
           *(1.-smoothstep(13.,42.,separation));
    if(a<.003)discard;
    vec3 c=skyIrradiance*(.66+.41*fresnel)+keyTint*(.32*light);
    gl_FragColor=vec4(c,a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
 material.forceSinglePass=true;
 const mesh=new T.Mesh(geometry,material);
 mesh.frustumCulled=false;mesh.renderOrder=5;mesh.visible=false;
 return {mesh,p,field,slices};
}

function makeParticles(T,lighting,limit,low,canyon){
 const geometry=new T.InstancedBufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3));
 geometry.setIndex([0,1,2,2,1,3]);
 const buffer=(name,size)=>{
  const a=new T.InstancedBufferAttribute(new Float32Array(limit*size),size).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute(name,a);return a;
 };
 const origin=buffer('birthPosition',3),velocity=buffer('ejection',3),info=buffer('sprayState',4);
 const shape=buffer('sprayShape',4);
 info.array.fill(-1e6);geometry.instanceCount=limit;
 const clock={value:0},bodyVelocity={value:new T.Vector2()},screen={value:810},mat=new T.ShaderMaterial({
  name:'Ballistic drops and wheel wake',side:T.DoubleSide,transparent:true,depthWrite:false,
  uniforms:{...lighting,sprayClock:clock,sprayBodyVelocity:bodyVelocity,sprayScreen:screen},
  defines:{...(low?{LIGHT_SPRAY:1}:{}),...(canyon?{CANYON_SPRAY:1}:{})},
  vertexShader:`
   attribute vec3 birthPosition,ejection;
   attribute vec4 sprayState;
   attribute vec4 sprayShape;
   uniform float sprayClock,sprayScreen;
   uniform vec2 sprayBodyVelocity;
   varying vec2 local;
   varying vec4 vapour;
   varying vec3 toEye;
   varying float aboveRoad;
   void main(){
    local=position.xy;vapour=vec4(0.);toEye=vec3(0.,1.,0.);aboveRoad=0.;
    float age=sprayClock-sprayState.x;
    if(age<0.||age>=sprayState.y){gl_Position=vec4(2.,2.,2.,1.);return;}
    float ml=sprayState.z, f=age/sprayState.y;
    float travel=age*mix(1.,1.-.061*f,ml);
    float fall=mix(4.905,.34,ml)*age*age;
    vec3 flight=birthPosition+ejection*travel;
    flight.y-=fall;
    vec4 q=viewMatrix*vec4(flight,1.);
    float r=max(-q.z,.01);
    if(r<.46){gl_Position=vec4(2.,2.,2.,1.);return;}
    // Shape the wake along the air's motion relative to the car. Using its
    // world speed here made round columns in the head-on chase view.
    vec2 motion=ejection.xz-sprayBodyVelocity;
    float slope=(ejection.y-sprayShape.w)/max(.01,dot(ejection.xz,ejection.xz));
    vec2 gradient=ejection.xz*slope;
    vec3 rate=vec3(motion.x,dot(gradient,motion),motion.y);
    rate.y+=(1.-ml)*(sprayShape.w-9.81*age);
    vec2 facing=(viewMatrix*vec4(rate,0.)).xy;
    vec2 axis=dot(facing,facing)>.0002?normalize(facing):vec2(0.,1.);
    // Drops are short motion streaks. Mist expands laterally inside a flat
    // wake, and at close range can never fill the chase camera with quads.
    float radius=sprayShape.x;
    float pixel=2.*r/(sprayScreen*projectionMatrix[1][1]);
    float support=max(radius,.80*pixel);
    float width=mix(support,radius*(1.+.52*f),ml);
    float line=mix(width+min(.039,.0056*length(facing)),
                   radius*(2.2+3.5*f),ml);
    #ifdef CANYON_SPRAY
    // Fine aerosol occupies a connected wheel-width wake. A short exposure
    // elongates individual splash droplets, never the whole aerosol cloud.
    width=mix(support,radius*(1.12+1.71*f),ml);
    line=mix(width+min(.023,.0031*length(facing)),radius*(1.97+1.71*f),ml);
    float waft=sin(sprayShape.y*61.+13.*f)*.22*ml*f*f;
    q.xy+=vec2(-axis.y,axis.x)*waft;
    #endif
    float clipNear=smoothstep(.46,mix(.86,2.7,ml),r);
    width*=mix(1.,smoothstep(.46,1.8,r),ml);
    line*=mix(1.,smoothstep(.46,2.4,r),ml);
    float fadeIn=mix(smoothstep(0.,.013,age),smoothstep(.015,.12,f),ml);
    #ifdef CANYON_SPRAY
    fadeIn=mix(fadeIn,smoothstep(0.,.064,f),ml);
    #endif
    float fadeOut=1.-smoothstep(mix(.49,.41,ml),.98,f);
    float resolved=mix(min(1.,radius/support),1.,ml);
    float visible=clipNear*resolved*(1.-smoothstep(mix(16.,30.,ml),mix(36.,66.,ml),r));
    vec2 offset=vec2(-axis.y,axis.x)*local.x*width+axis*local.y*line;
    vec3 worldOffset=vec3(dot(viewMatrix[0].xy,offset),dot(viewMatrix[1].xy,offset),dot(viewMatrix[2].xy,offset));
    // Approximate the local road tangent across the quad. A soft intersection
    // keeps the lighting continuous where the mist meets the opaque asphalt.
    aboveRoad=sprayShape.z+sprayShape.w*travel-fall+worldOffset.y-dot(gradient,worldOffset.xz);
    q.xy+=offset;
    gl_Position=projectionMatrix*q;
    toEye=cameraPosition-flight;
    vapour=vec4(ml,sprayState.w*fadeIn*fadeOut*visible,sprayShape.y,f);
   }`,
  fragmentShader:`
   uniform vec3 skyIrradiance,keyTint,toLight;
   varying vec2 local;
   varying vec4 vapour;
   varying vec3 toEye;
   varying float aboveRoad;
   void main(){
    float mist=vapour.x,seed=vapour.z;
    vec2 q=local;
    q.x+=mist*(.18*sin(3.6*q.y+seed*13.+vapour.w*1.6)+.09*sin(8.7*q.y-seed*21.));
    float d=dot(q,q);
    if(d>1.)discard;
    float fibre=.70+.30*sin(5.4*q.x-5.3*q.y+seed*23.+vapour.w);
    #ifndef LIGHT_SPRAY
      fibre*=.77+.23*sin(14.7*q.y+q.x*6.0+seed*43.);
    #endif
    float plume=exp(-2.52*d)*(1.-smoothstep(.38,1.,d))*fibre;
    float drop=pow(max(0.,1.-d),1.8)*(.54+.46*smoothstep(-.48,.48,q.y));
    float softContact=smoothstep(.005,mix(.024,.064,mist),aboveRoad);
    float settling=mix(1.,1.-smoothstep(.21,.49,aboveRoad),mist);
    #ifdef CANYON_SPRAY
    // Continuous density across the body of each filament. Most variation
    // is across the wake, where water dragged by the tire meets clean air.
    float band=.65+.35*sin(6.1*q.x+2.2*q.y+29.*seed+2.*vapour.w);
    // Expand a fixed amount of aerosol into a widening wake. The short
    // near-wheel filaments stay visible while old spray loses column density.
    float dispersion=1./(1.+1.83*vapour.w);
    plume=dispersion*exp(-2.9*q.x*q.x-.52*q.y*q.y)*(1.-smoothstep(.38,1.,d))*
       mix(.56,1.,band)*(.78+.22*fibre);
    softContact=smoothstep(.006,mix(.029,.079,mist),aboveRoad);
    settling=mix(1.,1.-smoothstep(.31,.65,aboveRoad),mist);
    #endif
    // Convert overlapping aerosol columns to transmittance before blending.
    float depth=plume*vapour.y*softContact*settling;
    float a=mix(drop*vapour.y*softContact*settling,1.-exp(-depth),mist);
    if(a<.002)discard;
    float g=.56,mu=clamp(-dot(normalize(toEye),toLight),-.99,.995);
    float phase=clamp((1.-g*g)/pow(1.+g*g-2.*g*mu,1.5),.24,3.1);
    vec3 beadNormal=normalize(vec3(q.x,q.y,.51));
    vec3 lightEye=(viewMatrix*vec4(toLight,0.)).xyz;
    float sparkle=pow(max(dot(beadNormal,normalize(lightEye+vec3(0.,0.,1.))),0.),22.);
    float edgeLight=.25+.75*smoothstep(.08,.66,d+q.y*.16);
    vec3 dropLight=skyIrradiance*(.55+.82*edgeLight)+keyTint*(.17*phase+.82*sparkle);
    vec3 mistLight=skyIrradiance*(.76+.12*fibre)+keyTint*.10*phase;
    #ifdef CANYON_SPRAY
    mistLight=(skyIrradiance*(.89+.075*fibre)+keyTint*(.16+.55*phase))*
      mix(.76,1.05,smoothstep(.015,.28,aboveRoad));
    #endif
    vec3 c=mix(dropLight,mistLight,mist);
    gl_FragColor=vec4(c,a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
 mat.forceSinglePass=true;
 const mesh=new T.Mesh(geometry,mat);mesh.frustumCulled=false;mesh.renderOrder=6;mesh.visible=false;
 return {mesh,origin,velocity,info,shape,clock,bodyVelocity,screen};
}

export function createWheelSpray(T,scene,track,car,{low=false,canyon=false,stormLight=null}={}){
 const climate=banks[track.circuitId==='yunling'?'alpine':track.circuitId];
 // All six regional routes use the wheel-load and tread pickup model.
 // Preserve the lightweight path for unconfigured and synthetic courses.
 const detailed=canyon||!!climate;
 const forest=track.circuitId==='forest',night=track.circuitId==='akina'&&!track.day;
 const alderWake=forest&&!low;
 const canopy=forest||night;
 const ceiling=canopy?scene.getObjectByName('Weather / cloud ceiling')?.material?.uniforms:null;
 const toLight=new T.Vector3(-.24,.86,.45).normalize();
 const skyIrradiance=new T.Color(0xa7b7c2),keyTint=new T.Color(0x9ea9b1);
 const lighting={toLight:{value:toLight},skyIrradiance:{value:skyIrradiance},keyTint:{value:keyTint}};
 let key=null,fill=null;
 scene.traverse(o=>{
  if(o.isDirectionalLight&&(!key||o.intensity>key.intensity))key=o;
  if(o.isHemisphereLight&&(!fill||o.intensity>fill.intensity))fill=o;
 });
 const limit=detailed?(low?94:336):(low?56:140);
 const crown=makeCrown(T,lighting,low,detailed,alderWake),drops=makeParticles(T,lighting,limit,low,detailed);
 crown.mesh.name='Weather / tyre water sheets';drops.mesh.name='Weather / tyre wake and splash';
 const dropLimit=detailed?(low?36:114):(low?25:68),mistLimit=limit-dropLimit;
 scene.add(crown.mesh,drops.mesh);
 const identity=new T.Matrix4(),centres=Array.from({length:4},()=>new T.Vector4());
 const axles=Array.from({length:4},()=>new T.Vector4());
 let hubs;
 const widths=new Float32Array(4);
 const aWorld=new T.Vector3(),aTarget=new T.Vector3();
 const carries=new Float32Array(8);
 const history=Array.from({length:4},()=>({x:0,z:0,y:0}));
 const work=Array.from({length:4},()=>({x:0,y:0,z:0,fx:0,fz:0,sx:0,sz:0,speed:0,width:0}));
 let pickup=0;
 let clock=0,dropHead=0,mistHead=0,lastBorn=-1e6,prevX=NaN,prevZ=NaN,rng=621183,dirty=false;
 const rand=()=>((rng=(Math.imul(1664525,rng)+1013904223)>>>0)/4294967296);
 function setCar(next){
  car=next;hubs=riggedWheels(car);
  widths.fill(.243);hubs.forEach((r,i)=>{widths[i]=r.width;});
 }
 setCar(car);
 function reset(){
  pickup=0;
  dropHead=0;mistHead=0;lastBorn=-1e6;prevX=NaN;prevZ=NaN;
  carries.fill(0);drops.info.array.fill(-1e6);drops.info.needsUpdate=true;
  crown.mesh.visible=false;drops.mesh.visible=false;
 }
 const diffuse=stormLight?new T.Color().setRGB(...stormLight.diffuse):null;
 const opening=stormLight?new T.Color().setRGB(...stormLight.tint).multiplyScalar(stormLight.openingRadiance):null;
 function refreshLight(s){
  if(stormLight&&s.weather!=='dynamic'){
   toLight.fromArray(stormLight.direction);
   skyIrradiance.copy(diffuse);
   keyTint.copy(opening);
   // The airborne water shares the same occluded horizon as the treetops.
   if(canopy){
    const horizon=ceiling?.alderSkyHorizon?.value??ceiling?.wxAir?.value;
    if(horizon)skyIrradiance.lerp(horizon,.26);
    keyTint.multiplyScalar(night?.12:.57);
   }
   return;
  }
  if(key){
   key.getWorldPosition(aWorld);key.target.getWorldPosition(aTarget);
   toLight.subVectors(aWorld,aTarget).normalize();
   keyTint.copy(key.color).multiplyScalar(Math.min(1.2,Math.sqrt(Math.max(0,key.intensity))*.66));
  }
  if(fill){
   skyIrradiance.copy(fill.color).lerp(fill.groundColor,.10).multiplyScalar(.33+.52*Math.sqrt(Math.max(0,fill.intensity)));
  }
  if(scene.fog?.color)skyIrradiance.lerp(scene.fog.color,.15);
  if(stormLight){
   // The wet wake sees the sky, not a solid object's hemisphere fill.
   // Follow the measured rain plate under cloud, then let low sunlight
   // catch lingering spray while the road drains after the shower.
   skyIrradiance.lerp(diffuse,s.cloudCover);
   keyTint.lerp(opening,s.cloudCover);
  }
  // The hemispheric fill also represents diffuse bounce on solid objects.
  // Beneath a closed canopy the wake sees only a strip of open sky. Use
  // the actual rain ceiling so the rear tyres do not glow in headlamp shade.
  if(canopy){
   const horizon=ceiling?.alderSkyHorizon?.value??ceiling?.wxAir?.value;
   if(horizon)skyIrradiance.lerp(horizon,night?.58:.43);
   keyTint.multiplyScalar(night?.24:.53);
  }
 }
 function fourWheels(s){
  if(hubs.length===4&&car.wheelExposure){
   // Update just the four carriers and their parents. The full car contains
   // optical detail and wheels and should not be traversed twice each frame.
   for(const {hub} of hubs)hub.updateWorldMatrix(true,false);
   car.wheelExposure(identity,centres,axles);
   return;
  }
  const wheelbase=car?.footprint?.axles??[];
  const sn=Math.sin(s.yaw),cs=Math.cos(s.yaw);
  for(let i=0;i<4;i++){
   const axle=wheelbase[i>>1],side=i%2===0?-1:1;
   const x=side*finite(axle?.halfTrack,.83),z=finite(axle?.z,i<2?1.2:-1.2);
   const r=finite(axle?.r,.33),yaw=s.yaw-(z>0?finite(s.steer):0);
   centres[i].set(s.x+cs*x+sn*z,s.y+r,s.z-sn*x+cs*z,r);
   axles[i].set(Math.cos(yaw),0,-Math.sin(yaw),s.speed/r);
  }
 }
 function emit(mist,w,pre,dt,vx,vz,power,puddle,direction,edgeSide,grade,bank,rear){
  const i=mist?dropLimit+mistHead++%mistLimit:dropHead++%dropLimit;
  const r=rand(),hint=rand(),sample=rand(),f=.10+.88*rand();
  const fore=w.speed*direction;
  const edge=edgeSide*(w.width*(detailed&&mist?.16+.40*hint:.5)+.008)+.045*(sample-.5);
  const pickup=mist||sample>(detailed?.65:.78);
  const offset=pickup?-.145-.10*r-(detailed?.15*hint:0):.012-.12*r;
  const x=lerp(pre.x,w.x,f)+w.sx*edge+w.fx*offset*direction;
  const z=lerp(pre.z,w.z,f)+w.sz*edge+w.fz*offset*direction;
  const baseHeight=detailed?(mist?.047+.209*hint**2.2:pickup?.052+.103*hint:.018+.026*hint):
    mist?.084+.076*hint:pickup?.045+.079*hint:.019+.038*hint;
  const ly=alderWake&&mist?.033+.11*hint**2.4+.050*puddle:baseHeight;
  const y=lerp(pre.y,w.y,f)+grade*offset*direction+bank*edge+ly;
  const lateral=edgeSide*(mist?.41+1.49*r:1.49+3.85*r)*(.59+.39*power+.36*puddle)*
    (detailed?(mist?.67+.30*hint+.22*puddle:1.05+.29*puddle):1)*
    (alderWake&&!mist?1+.28*puddle:1);
  const travel=detailed?(mist?.65+.26*r:.43+.384*r):(mist?.81+.158*r:.65+.255*r);
  const lift=detailed?(mist?.10+.40*hint+.26*puddle:pickup?.39+1.19*hint+.83*puddle:.21+.52*hint+.66*puddle):
    mist?.135+.38*hint+.18*puddle:.32+.83*hint+.83*puddle;
  const launch=alderWake?
    mist?.06+.27*hint+.19*puddle:lift+(.29+.53*hint)*puddle:lift;
  // Fine aerosol follows the body flow. Larger drops peel sideways off
  // the tread and return rapidly to the road under gravity.
  drops.origin.setXYZ(i,x,y,z);
  // The dense bow splash follows the tyre. Entrained spray is carried
  // downwind, with less crosswind in the shelter of the canopy.
  const drift=mist&&climate?(.09+.22*hint)*(canopy?.43:1.):0.;
  const moveX=(drift?drift*climate.wind[0]:0)+vx*travel+w.sx*lateral-w.fx*fore*.016;
  const moveZ=(drift?drift*climate.wind[1]:0)+vz*travel+w.sz*lateral-w.fz*fore*.016;
  const slope=grade*(moveX*w.fx+moveZ*w.fz)+bank*(moveX*w.sx+moveZ*w.sz);
  drops.velocity.setXYZ(i,moveX,launch+slope,moveZ);
  const gravityTime=(launch+Math.sqrt(launch*launch+2*9.81*(ly+.023)))/9.81;
  const mistLife=detailed?(low?.380:.427)+.195*hint+.101*puddle:(low?.365:.39)+.24*hint+.08*puddle;
  const life=mist?(alderWake?mistLife*(.78+.22*puddle):mistLife):
    Math.min(.37,gravityTime);
  const alpha=mist?power*(detailed?(rear?(low?.151:.112):(low?.093:.059)):(low?.167:.155))*
     (.62+r*.68)*(1.+.20*puddle):power*(.47+.35*r);
  const radius=detailed?(mist?(low?.118:.089)+.092*hint**1.6+.040*puddle:
    .0008+.0036*r**2.15+.0037*puddle):
    mist?(low?.091:.096)+.080*hint**1.7+.027*puddle:.0009+.0081*r**2.15+.005*puddle;
  // Spread a given volume of aerosol into more, thinner filaments.
  // Individual splashes still depend on each tyre's true water depth.
  // Optical thickness rises with the volume entrained between the
  // wheels. In shelter, the wake shears less and stays near the tyre.
  const column=canopy?(alderWake?.85+.42*puddle:.67+.33*puddle):1.21+.34*puddle;
  const coverage=mist&&stormLight?alpha*column:alpha;
  drops.info.setXYZW(i,clock-(1-f)*dt,life,Number(mist),coverage);
  const wetRadius=alderWake&&!mist?radius+.0012*puddle:radius;
  drops.shape.setXYZW(i,wetRadius,rand(),ly,launch);
  lastBorn=clock;dirty=true;
 }
 function paintSheet(i,w,amount,grade,bank,direction){
  if(amount<.011)return false;
  const {p,field,slices}=crown;
  for(const side of [-1,1])for(let j=0;j<=slices;j++)for(let k=0;k<3;k++){
   const u=j/slices,v=k*.5,frac=Math.sin(Math.PI*v);
   const a=detailed?.065-u*(.28+.16*amount):.10-u*(.47+.22*amount);
   const flare=detailed?(.061+u*.31)*(.61+amount*.66):(.068+.22*u)*(.66+amount*.65);
   const shell=w.width*.47+v*flare+u*u*.18*amount;
   const offsetX=w.fx*a*direction+w.sx*shell*side;
   const offsetZ=w.fz*a*direction+w.sz*shell*side;
   const rim=alderWake?.019+.18*amount:detailed?.023+.114*amount:.045+.076*amount;
   const y=.016+rim*frac*Math.sin(u*Math.PI)**.64;
   const q=((i*2+(side>0?1:0))*(slices+1)+j)*3+k;
   p.setXYZ(q,w.x+offsetX,w.y+grade*a*direction+bank*shell*side+y,w.z+offsetZ);
   field.setXYZ(q,u,v,amount);
  }
  return true;
 }
 function paintWake(i,w,amount,grade,bank,direction,rear){
  if(amount<.044)return false;
  const {p,field,slices}=crown;
  const length=(.14+w.speed*.018)*(rear?1:.68);
  const phase=w.x*11.7-w.z*9.31;
  for(let j=0;j<=slices;j++)for(let k=0;k<3;k++){
   const u=j/slices,v=k*.5,a=-(.086+length*u)*direction;
   const spread=.025+(.24+amount*.57)*u;
   for(const side of [-1,1]){
    const breakup=Math.sin(phase+11.*u+side*2.2)*u*u;
    const across=side*(w.width*(.39-v*.14)+spread*(v-.17)+.10*breakup);
    const height=.016+Math.sin(v*Math.PI)*(.028+amount*.13)*Math.sin(u*Math.PI)**.62;
    const q=((8+i*2+(side>0?1:0))*(slices+1)+j)*3+k;
    p.setXYZ(q,w.x+w.fx*a+w.sx*across,w.y+grade*a+bank*across+height,w.z+w.fz*a+w.sz*across);
    field.setXYZ(q,u,v,-amount);
   }
  }
  return true;
 }
 function update(camera,s,h,reducedEffects=false){
  const d=clamp(finite(h),0,.072);
  if(reducedEffects||!s||![s.x,s.y,s.z,s.yaw,s.speed].every(Number.isFinite)){
   if(Number.isFinite(prevX)||drops.mesh.visible)reset();
   pickup=undefined;
   return;
  }
  if(!d)return;
  clock+=d;drops.clock.value=clock;
  drops.screen.value=globalThis.innerHeight||810;
  const speed=Math.abs(s.speed);
  pickup=0;
  const jump=Number.isFinite(prevX)&&Math.hypot(s.x-prevX,s.z-prevZ)>Math.max(2.4,d*speed*2.38+.6);
  if(jump)reset();
  const prime=!Number.isFinite(prevX);prevX=s.x;prevZ=s.z;
  crown.mesh.visible=false;
  const lingering=detailed?1:.78;
  if(s.airborne||speed<1.1||!camera?.position){
   carries.fill(0);prevX=NaN;drops.mesh.visible=clock-lastBorn<lingering;
   return;
  }
  const direction=s.speed<0?-1:1,co=Math.cos(s.yaw),si=Math.sin(s.yaw);
  const vx=finite(s.vx,si*s.speed),vz=finite(s.vz,co*s.speed);
  drops.bodyVelocity.value.set(vx,vz);
  const grade=Math.tan(finite(s.roadPitch)),bank=Math.tan(finite(s.roadBank));
  fourWheels(s);
  let active=false;dirty=false;
  crown.field.array.fill(0);
  for(let i=0;i<4;i++){
   const c=centres[i],axis=axles[i],w=work[i],previous=history[i];
   const wide=Math.hypot(axis.x,axis.z)||1;
   w.sx=axis.x/wide;w.sz=axis.z/wide;w.fx=-w.sz;w.fz=w.sx;
   w.x=c.x;w.z=c.z;w.width=widths[i];
   const q=track.project?.(c.x,c.z),across=Math.abs(finite(q?.lateral,s.lateral??0));
   const width=finite(q?.width??track.width,6.2),support=finite(q&&track.surfaceY?roadSupport(track,q):undefined,c.y-c.w);
   w.y=across>width+2.1?finite(track.groundY?.(c.x,c.z),c.y-c.w):support;
   const film=track.roadWetness?.(q?.s,q?.lateral,w.x,w.z,q);
   const base=.21+.24*smooth(.21,.84,.51+.43*Math.sin(w.x*.089+w.z*.073)*
        Math.sin(w.x*.032-w.z*.104))+.12*smooth(width-.96,width+.07,across);
   const wet=clamp(finite(film,base),0,1)*(1.-smooth(width+1.0,width+3.12,across));
   const traverse=Math.abs(vx*w.fx+vz*w.fz),spin=Math.abs(finite(axis.w))*c.w;
   w.speed=Math.max(1.1,traverse*.84+Math.min(spin,speed*1.40)*.16);
   const rolling=smooth(2.4,22,w.speed),filmGain=smooth(.045,.30,wet);
   // Spray density comes from emission rate. Coverage from shallow film must
   // not also disappear by scaling each emitted drop's opacity by film depth.
   const pooling=alderWake?smooth(.24,.80,wet):smooth(.35,.80,wet),drive=rolling*filmGain;
   const tyreYaw=Math.abs(vx*w.sx+vz*w.sz);
   const rear=(w.x-s.x)*si+(w.z-s.z)*co<0;
   const outside=(w.x-s.x)*w.sx+(w.z-s.z)*w.sz>=0?1:-1;
   // Hubs are in donor mesh order, which differs between cars. Register
   // the solver corner by its local contact position (FL, FR, RL, RR).
   const left=(w.x-s.x)*co-(w.z-s.z)*si>0;
   const patch=s.wheels?.[(rear?2:0)+(left?0:1)];
   const contact=patch?clamp(patch.normalLoad/1350,0,1):1;
   pickup+=.25*wet*contact;
   const load=contact*(detailed?clamp(1.-.027*outside*finite(s.lateralAccel)+(rear?.018:-.012)*finite(s.longitudinalAccel),.67,1.34):1);
   const crownGain=rolling*(.35*filmGain+.55*pooling)*clamp(.87+w.width*.61+.020*tyreYaw,.75,1.16)*load;
   if(paintSheet(i,w,crownGain,grade,bank,direction))active=true;
   if(detailed&&paintWake(i,w,crownGain*(rear?.86:.48),grade,bank,direction,rear))active=true;
   if(prime){previous.x=w.x;previous.y=w.y;previous.z=w.z;}
   const scale=(low?.58:1)*clamp(w.width/.245,.62,1.45)*load;
   const cluster=.83+.17*Math.sin(w.x*.70+w.z*.82+2.29*i)*Math.sin(w.x*.42-w.z*.39);
   for(let kind=0;kind<2;kind++){
    const slot=i*2+kind;
    const dose=kind?drive*(rear?(detailed?2.51:1.38):(detailed?.89:.68))*
      (detailed?7.9+w.speed*.72:6.4+w.speed*.57)*(1.+.51*pooling)*cluster:
      rolling*(1.05*filmGain+1.14*pooling)*(detailed?8.4+w.speed*.87:6.0+w.speed*.65);
    const entrained=kind&&canopy?1.48:1;
    carries[slot]=Math.min(4,carries[slot]+d*dose*scale*entrained);
    const count=Math.floor(carries[slot]);carries[slot]-=count;
    for(let n=0;n<count;n++){
      const bias=detailed&&kind?.57+.18*smooth(4.,30.,w.speed):kind?.86:.91;
      const side=rand()<bias?outside:-outside;
      const power=clamp((kind?.66:.57)+.23*rolling+.23*pooling,0,1);
      emit(kind===1,w,previous,d,vx,vz,power,pooling,direction,side,grade,bank,rear);
    }
   }
   previous.x=w.x;previous.y=w.y;previous.z=w.z;
  }
  if(dirty)for(const a of [drops.origin,drops.velocity,drops.info,drops.shape])a.needsUpdate=true;
  if(active){crown.p.needsUpdate=true;crown.field.needsUpdate=true;}
  crown.mesh.visible=active;
  drops.mesh.visible=clock-lastBorn<lingering;
  if(active||drops.mesh.visible)refreshLight(s);
 }
 function dispose(){
  for(const {mesh} of [crown,drops]){
   scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();
  }
 }
 return {update,reset,dispose,setCar,get pickup(){return pickup;}};
}
