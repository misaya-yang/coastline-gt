import {roadSupport} from '../world/road-network.mjs';
// Eight locally bundled vehicle designs. Only the selected model is loaded.
// Each feeds metric axle, tyre, lamp and paint data into a shared road rig.
import {AXLES} from '../driving/vehicle-specs.mjs';
import {createTyreFlex,tyreDeflection} from './tyre-flex.mjs';
import {createAxleLinks,loadWheelhouse,mountWheelhouse} from '../../assets/cars/axles/structure.mjs';
import {fitTyreStagger} from '../../assets/cars/axles/stagger.mjs';
import {fitAxleOpenings,limitCompression} from '../../assets/cars/axles/clearance.mjs';
import {makeTyreFinish} from '../../assets/cars/tyre-finish.mjs';
import {mountPrisms} from '../../assets/cars/prism-guides.mjs';
import {mountRegistration} from '../../assets/cars/registration.mjs';
let meta,data,slPromise;
const resources=new WeakMap();
async function prepareSVJ(){
 return slPromise??=(async()=>{
  const [{unpackStream},{default:description}]=await Promise.all([import('../../assets/cars/geometry-stream.mjs'),import('../../assets/cars/svj-v3.mjs')]);
  const entries=Object.values(description.groups).flat(),rows=[];
  for(const e of entries){rows.push([e.v,e.n,e.c?9:6,2],[e.i,e.l,1,e.w?4:2]);if(e.ll)rows.push([e.li,e.ll,1,e.w?4:2]);}
  data=await unpackStream(new URL('../../assets/cars/svj-model.bin.gz',import.meta.url),rows,description.rawBytes);
  meta=description;
 })().catch(error=>{slPromise=null;throw error;});
}
const tau=2*Math.PI,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const unit=x=>clamp(Number.isFinite(x)?x:0,0,1);
const val=(x,f=0)=>Number.isFinite(x)?x:f;
const smooth=(a,b,x)=>{const k=unit((x-a)/(b-a));return k*k*(3-2*k);};
const damp=(x,y,hz,dt)=>x+(y-x)*(-Math.expm1(-hz*dt));
function spring(o,target,rate,dt,snap){
 // Analytic critically damped step: no oscillating under a slow browser frame.
 if(snap){o.x=target;o.v=0;return o.x;}
 const d=o.x-target,k=o.v+rate*d,e=Math.exp(-rate*dt);
 o.x=target+(d+k*dt)*e;o.v=(o.v-rate*k*dt)*e;return o.x;
}
function buffers(T){
 if(resources.has(T))return resources.get(T);
 const groups={};
 for(const [key,entries] of Object.entries(meta.groups)) groups[key]=entries.map(e=>{
   const g=new T.BufferGeometry(),stride=e.c?9:6,src=new Int16Array(data,e.v,e.n*stride);
   const p=new Float32Array(e.n*3),n=new Int16Array(e.n*3),rgb=e.c?new Uint16Array(e.n*3):null;
   for(let i=0,j=0,k=0;i<e.n;i++,j+=stride,k+=3){
    p[k]=src[j]*.0001;p[k+1]=src[j+1]*.0001;p[k+2]=src[j+2]*.0001;
    n[k]=src[j+3];n[k+1]=src[j+4];n[k+2]=src[j+5];
    if(rgb){rgb[k]=src[j+6];rgb[k+1]=src[j+7];rgb[k+2]=src[j+8];}
   }
   g.setAttribute('position',new T.BufferAttribute(p,3));
   g.setAttribute('normal',new T.BufferAttribute(n,3,true));
   if(rgb)g.setAttribute('color',new T.BufferAttribute(rgb,3,true));
   const IT=e.w?Uint32Array:Uint16Array;
   g.setIndex(new T.BufferAttribute(new IT(data,e.i,e.l),1));
   g.computeBoundingBox();g.computeBoundingSphere();
   let rolling=g;
   if(e.ll){rolling=new T.BufferGeometry();for(const [key,attr] of Object.entries(g.attributes))rolling.setAttribute(key,attr);rolling.setIndex(new T.BufferAttribute(new IT(data,e.li,e.ll),1));rolling.boundingBox=g.boundingBox;rolling.boundingSphere=g.boundingSphere;}
   return {g,rolling,e};
 });
 resources.set(T,groups);return groups;
}
// Tailpipe anchors sampled from the actual loaded mesh (metres, local chassis).
// Each port has independent size and phase, rather than duplicate glowing billboards.
export const EXHAUST_PORTS=Object.freeze({
 '930':[[.554,.262,-2.119,.041,.041]],
 svj:[[.30,.73,-2.20,.048,.048],[-.30,.73,-2.20,.048,.048]],
 f40:[[0,.332,-2.161,.024,.024],[.083,.332,-2.161,.039,.027],[-.083,.332,-2.161,.039,.027]],
 gt3:[[.060,.319,-2.236,.032,.038],[-.060,.319,-2.236,.032,.038]],
 chiron:[[-.166,.354,-2.151,.041,.026],[-.058,.354,-2.158,.041,.026],[.058,.354,-2.158,.041,.026],[.166,.354,-2.151,.041,.026]],
 gtr:[[.714,.312,-2.297,.045,.045],[.577,.305,-2.345,.045,.045],[-.702,.312,-2.297,.045,.045],[-.565,.305,-2.345,.045,.045]],
 r8:[[.665,.353,-2.020,.087,.036],[-.665,.353,-2.020,.087,.036]],
 amggt:[[.546,.335,-2.232,.087,.028],[-.550,.335,-2.224,.087,.028]]
});
function makeExhaustFX(T,parent,liner,ports,model){
 const positions=[],ribbon=[],uv=[],indices=[],phase=[],N=12;
 for(const [portId,[x,y,z0,rx=.041,ry=rx]] of ports.entries()){
  const base=positions.length/3;
  for(const [z,w] of [[0,1],[.095,1.28],[.26,1.13],[.54,.79],[.81,.32],[1,.035]]){
   for(let j=0;j<=N;j++){
    const a=tau*j/N;positions.push(x,y,z0);ribbon.push(rx*w*Math.cos(a),ry*w*Math.sin(a),z);uv.push(j/N,z);phase.push(portId*.61803399);
   }
  }
  for(let k=0;k<5;k++)for(let j=0;j<N;j++){const i=base+k*(N+1)+j;indices.push(i,i+1,i+N+1,i+N+1,i+1,i+N+2);}
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geo.setAttribute('gasRing',new T.Float32BufferAttribute(ribbon,3));geo.setAttribute('portPhase',new T.Float32BufferAttribute(phase,1));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeBoundingSphere();
 geo.boundingSphere.radius+=.60; // Include shader displacement, also at the frustum edge.
 const u={flamePower:{value:0},flameReach:{value:0},flameTime:{value:0}};
 const mat=new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`attribute vec3 gasRing;attribute float portPhase;uniform float flamePower,flameReach,flameTime;varying vec2 gas;varying float ph;
   void main(){
    float z=gasRing.z;vec3 p=position;
    p.xy+=gasRing.xy*(.67+.33*flamePower);
    p.x+=.019*z*z*sin(7.*z-16.*flameTime+portPhase*6.28318);p.y+=.015*z*z; p.z-=z*flameReach;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);gas=uv;ph=portPhase;
   }`,
  fragmentShader:`uniform float flamePower,flameTime;varying vec2 gas;varying float ph;
   void main(){
    float z=gas.y;
    // A violet-blue root, a small incandescent middle, a loose amber tip.
    float seat=1.-smoothstep(.035,.29,z);
    float heart=exp(-27.*(z-.22)*(z-.22));
    float edge=.86+.14*cos(6.28318*(gas.x*3.+z*.8+ph)-flameTime*13.);
    float a=flamePower*edge*(.17+.26*seat+.16*heart)*(1.-smoothstep(.36,1.,z));
    if(a<.010)discard;
    vec3 amber=mix(vec3(.87,.26,.055),vec3(.99,.72,.40),heart);
    gl_FragColor=vec4(mix(amber,vec3(.24,.34,.82),seat),a);
    #include <colorspace_fragment>
   }`
 });
 mat.forceSinglePass=true;
 const plume=new T.Mesh(geo,mat);plume.name=model==='930'?'930 | period tailpipe boost plume':model==='svj'?'V3 | twin nitro exhaust':model+' | '+ports.length+'-port nitro exhaust';plume.userData.exhaustPorts=ports.map(p=>p.slice());plume.renderOrder=8;plume.visible=false;parent.add(plume);
 const base=liner?.emissive.clone(),intensity=liner?.emissiveIntensity,tint=new T.Color(0xcc8054);
 let age=0,wasActive=false,wasShifting=false,release=0,flare=0,strength=0;
 return (state,dt,snap)=>{
  const active=state.boostActive===true,shifting=state.shifting===true;
  if(snap){age=strength=flare=release=0;wasActive=false;wasShifting=false;}
  if(active&&!wasActive){age=0;flare=1;}
  // Give a short second catch on an upshift, not an always-on rocket or strobe.
  if(active&&shifting&&!wasShifting&&state.shiftDirection>0&&age>.25)flare=Math.max(flare,.67);
  if(!active&&wasActive)release=Math.min(.16,strength);
  age+=dt;wasActive=active;wasShifting=shifting;
  const flow=unit(state.boostAmount??1);
  const target=active?flare*(.77+.12*flow)+(.035+.055*flow):release;
  strength=snap?target:damp(strength,target,target>strength?65:20,dt);
  flare*=Math.exp(-dt/.113);release*=Math.exp(-dt/.063);
  if(strength<.008&&!active){strength=0;}
  u.flamePower.value=strength;u.flameReach.value=.09+.48*strength;u.flameTime.value=age%45;
  plume.visible=strength>.025;
  if(liner){liner.emissive.copy(base).lerp(tint,strength*.35);liner.emissiveIntensity=intensity+.25*strength;}
 };
}
export async function createCar(T,scene,{track=null,model='930',progressive=false}={}){
 let kit=null,fallback=false;
 const housing=loadWheelhouse(T,model).catch(error=>{
  console.warn('Wheelhouse detail unavailable',error.message);return null;
 });
 if(model==='chiron'){
  const mod=await import('../../assets/cars/chiron/loader.mjs');kit=await mod.loadCar(T,{progressive});
 }else if(model==='gt3'){
  const mod=await import('../../assets/cars/gt3/loader.mjs');kit=await mod.loadCar(T,{progressive});
 }else if(model==='gtr'){
  const mod=await import('../../assets/cars/gtr/loader.mjs');kit=await mod.loadCar(T,{progressive});
 }else if(model==='r8'){
  const mod=await import('../../assets/cars/r8/loader.mjs');kit=await mod.loadCar(T,{progressive});
 }else if(model==='amggt'){
  const mod=await import('../../assets/cars/amggt/loader.mjs');kit=await mod.loadCar(T,{progressive});
 }else if(model==='f40'){
  const mod=await import('../../assets/cars/f40/loader.mjs');kit=await mod.loadF40(T);
 }else if(model==='svj'){
  try{const mod=await import('../../assets/cars/svj/loader.mjs');kit=await mod.loadCar(T,{progressive});}
  catch(e){fallback=true;console.warn('SVJ external mesh unavailable; using original silhouette.',e);}
 }else{
  try{const module=await import('../../assets/cars/930/loader.mjs');kit=await module.load930(T,{progressive});}
  catch(e){fallback=true;console.warn('930 asset unavailable; using the original SVJ.',e);}
 }
 if(!kit)await prepareSVJ();
 const sets=kit?null:buffers(T),loader=new T.MaterialLoader(),materials=kit?null:meta.materials.map(desc=>loader.parse({...desc,uuid:T.MathUtils.generateUUID()}));
 if(!kit){const {finishSVJ}=await import('../../assets/cars/svj/finish.mjs');finishSVJ(T,materials);}
 const adjustable=[],brakes=kit?kit.brakes:meta.brakes.map(i=>materials[i]),reverse=kit?kit.reverse:meta.reverse.map(i=>materials[i]);
 const corners=kit?.corners??meta.corners, wheelBase=kit?.wheelBase??2.70,halfTrack=kit?.halfTrack??.84;
 const footprint=kit?.footprint??{length:4.97,width:2.06,model:'svj',axles:[{z:1.35,r:.34,halfTrack:.84},{z:-1.35,r:.355,halfTrack:.84}]};
 function group(name,parent){const g=new T.Group();g.name=name;if(parent)parent.add(g);return g;}
 const root=group('V3 | playable coupe',scene),suspension=group('V3 | road plane',root);
 // Rotate around a low CG, not around the asphalt; tyres are on the independent
 // road plane, so this small amount of body roll never drags a tyre underground.
 const chassis=group('V3 | sprung chassis CG',suspension);chassis.position.y=.38;
 const skin=group(kit?(kit.footprint.model+' | coachwork'):'V3 | unmodified body shell',chassis);skin.position.y=-.38;
 function meshSet(entries,parent,wheel=false){for(const a of entries){const {g,e}=a;const o=new T.Mesh(g,materials[e.m]);o.name=e.label;
  // Closed body/tyres cast the silhouette. Internal fittings, coloured optics,
  // brake bolts and steering-wheel stitches cannot improve a road shadow.
  o.castShadow=wheel?(e.m===58||e.m===59):(e.m===0||e.m===2||e.m===3||e.m===50);
  o.receiveShadow=e.m<4||wheel||e.m===50;parent.add(o);
  if(g!==a.rolling)adjustable.push([o,g,a.rolling]);}}
 if(kit){kit.mount('body',skin);fitAxleOpenings(T,footprint.model,skin,footprint);mountRegistration(T,footprint.model,skin);}
 else meshSet(sets.shell,skin);
 // Keep the body's original lens locations after a powertrain swap, independent of paint.
 const guides=await mountPrisms(T,footprint.model,skin).catch(error=>{
  console.warn('Using the standard lamp lens',error.message);return null;
 });
 const exhaust=kit?makeExhaustFX(T,skin,null,EXHAUST_PORTS[kit.footprint.model]??[kit.exhaust??[.554,.262,-2.119,.041,.041]],kit.footprint.model):makeExhaustFX(T,skin,materials[sets.shell.find(p=>p.e.label.startsWith('Sooted pipe throat'))?.e.m],[[.14,.494,-2.466,.041,.041],[-.14,.494,-2.466,.041,.041]],'svj');
 const finishTyre=kit&&makeTyreFinish(T,footprint.model);
 const hubs=corners.map(c=>{
  const loc=group(c.axle+' | '+(c.sign<0?'driver right':'driver left')+' steering pivot',suspension);
  loc.position.fromArray(c.xyz);
  const mirror=group('carrier handedness',loc);mirror.rotation.y=!kit&&c.sign<0?Math.PI:0;
  const spin=group(c.axle+' | spin',mirror),fixed=group(c.axle+' | stationary caliper',mirror);
  if(kit){kit.mount(c.id,spin);kit.mountCaliper?.(c,fixed);}else{fixed.rotation.x=c.caliperAngle;meshSet(sets[c.axle+'Spin'],spin,true);meshSet(sets[c.axle+'Brake'],fixed);}
  // The tyre has the largest radial extent of the mounted spinning parts.
  // Use its actual width for the ground contact shadow.
  let tyre,tyreWidth=.235,radialSpan=0;
  spin.traverse(o=>{
   const b=o.geometry?.boundingBox;
   if(b&&b.max.y-b.min.y>radialSpan){
    radialSpan=b.max.y-b.min.y;
    tyre=o;
    tyreWidth=b.max.x-b.min.x;
   }
  });
  if(finishTyre&&tyre)finishTyre(tyre,c);
  return {c,loc,spin,tyre,tyreWidth,steer:0,contact:0,lastContact:0};
 });
 if(kit)fitTyreStagger(footprint.model,hubs);
 const articulate=kit?createAxleLinks(T,footprint.model,suspension,chassis,skin,hubs):null;
 let freeHeave=0,freePitch=0,freeRoll=0;
 function updateLinks(){
  chassis.position.y=.38+freeHeave;
  chassis.rotation.set(freePitch,0,freeRoll);
  if(!articulate)return;
  limitCompression(footprint.model,chassis,skin,hubs);
  articulate();
 }
 const fitted=housing.then(mesh=>{if(!fallback&&mesh)mountWheelhouse(T,skin,mesh);});
 if(!progressive)await fitted;
 let grounded=!!(track?.project&&track?.surfaceY);
 let paintContactShadow,tyresBound=false;
 function bindTyres(parked=false){
  if(tyresBound||!grounded&&!parked)return;
  const flex=createTyreFlex(T);
  hubs.forEach((w,index)=>{w.tyreLoad=flex.bind(w.tyre,index,w.c.r,adjustable);});
  tyresBound=true;
 }
 function setTrack(next){
  track=next;grounded=!!(track?.project&&track?.surfaceY);planes.valid=false;
  bindTyres();
 }
 // Read only after the scene has updated its world matrices. The exposure
 // follows actual hub travel and wheel lock, independently of chassis speed.
 const eyeFromHub=new T.Matrix4();
 function wheelExposure(eye,centres,axes){
  for(let i=0;i<hubs.length;i++){
   const {loc,c,radiansPerSecond}=hubs[i];
   const m=eyeFromHub.multiplyMatrices(eye,loc.matrixWorld).elements;
   centres[i].set(m[12],m[13],m[14],c.r);
   axes[i].set(m[0],m[1],m[2],radiansPerSecond);
  }
 }
 function bindContactShadow(paint){paintContactShadow=paint;return hubs;}
 const pitch={x:0,v:0},roll={x:0,v:0},heave={x:0,v:0};
 const stroke=.14;
 const planes={height:0,grade:0,bank:0,slope:0,cross:0,valid:false};
 let rolling=false,brakeBlend=0,lockBlend=0,phase=0,phaseSpeed=0,last=null,steer=0;
 let impactTime=1,impactPower=0,impactSign=0;
 for(const m of reverse)m.emissive.setHex(0xd8f4ff);
 function groundAt(x,z,fallback){
   const p=track?.project?.(x,z);
   if(!p||!track?.surfaceY)return fallback;
   // Share the road crown, shoulder and verge blend with the four wheel queries.
   const d=Math.abs(p.lateral),edge=(p.width??p.halfWidth??track.width??6.2)+1.95;
   const roadY=val(roadSupport(track,p),fallback);
   if(d<=edge||!track.groundY)return roadY;
   const ground=val(track.groundY(x,z),roadY);
   return roadY+(ground-roadY)*smooth(edge,edge+.62,d);
 }
 function readRoad(x,y,z,cs,sn,s){
  const slope=Math.tan(val(s.roadPitch)),cross=Math.tan(val(s.roadBank));
  let front=0,rear=0,left=0,right=0,total=0;
  for(const wheel of hubs){
   const [dx,,dz]=wheel.c.xyz;
   let h=y+slope*dz+cross*dx;
   if(grounded&&!s.airborne)h=groundAt(x+cs*dx+sn*dz,z+cs*dz-sn*dx,h);
   h=clamp(h,y-.94,y+.94);wheel.contact=h;total+=h;
   if(dz>0)front+=h;else rear+=h;
   if(dx>0)left+=h;else right+=h;
  }
  // A tyre hanging off an apron can extend to its rebound stop, but it
  // cannot pull the other three tyres through the concrete. Fit the body
  // to the supported triangle. Keep the real contact for wheel travel.
  if(grounded&&s.onCourse===false&&!s.airborne){
   let low=Infinity,next=Infinity,corner;
   for(const wheel of hubs){
    const h=wheel.contact;
    if(h<low){next=low;low=h;corner=wheel;}
    else next=Math.min(next,h);
   }
   if(next-low>2*stroke){
    const [dx,,dz]=corner.c.xyz;
    const adjacent=(dz>0?front:rear)+(dx>0?left:right)-2*low;
    // On a plane, the sums across the diagonals agree. A steep incline
    // alone has no residual, even when its lowest tyre is far below centre.
    const gap=clamp(2*adjacent-total,0,next-low);
    const lift=gap*smooth(2*stroke,4*stroke,gap);
    total+=lift;
    if(dz>0)front+=lift;else rear+=lift;
    if(dx>0)left+=lift;else right+=lift;
   }
  }
  planes.height=total*.25;
  planes.slope=clamp((front-rear)/(2*wheelBase),-.68,.68);planes.cross=clamp((left-right)/(4*halfTrack),-.56,.56);
  planes.grade=Math.atan(planes.slope);planes.bank=Math.atan(planes.cross*Math.cos(planes.grade));
  planes.valid=true;
 }
 function update(s,dt=.016){
  dt=clamp(val(dt),0,.10);
  const x=val(s.x),y=val(s.y),z=val(s.z),yaw=val(s.yaw),v=val(s.speed),a=Math.abs(v);
  const dx=last?x-last.x:0,dz=last?z-last.z:0,dH=last?y-last.y:0,dYaw=last?Math.atan2(Math.sin(yaw-last.yaw),Math.cos(yaw-last.yaw)):0;
  const d=Math.hypot(dx,dz),snap=!last||!dt||d>Math.max(6,a*dt*3.9)||Math.abs(dH)>.94||Math.abs(dYaw)>.57;
  const moved=snap||d>1e-7||Math.abs(dYaw)>1e-7||Math.abs(dH)>1e-7;
  const sy=Math.sin(yaw),cy=Math.cos(yaw);
  root.position.set(x,y,z);root.rotation.y=yaw;
 exhaust(s,dt,snap);
  // Cached while parked / paused; query the four tyres only as the body moves.
  const supportChanged=moved||!planes.valid||!grounded||s.airborne!==last?.airborne;
  if(supportChanged)readRoad(x,y,z,cy,sy,s);
  const surfaceRate=s.surface==='asphalt'?32:26;
  const grade=snap?planes.grade:damp(-suspension.rotation.x,planes.grade,surfaceRate,dt);
  const bank=snap?planes.bank:damp(suspension.rotation.z,planes.bank,surfaceRate,dt);
  const targetY=clamp(planes.height-y,-.49,.49);
  suspension.position.y=snap?targetY:damp(suspension.position.y,targetY,surfaceRate,dt);
  suspension.rotation.set(-grade,0,bank);
  const axlePlaneY=suspension.position.y+y,pitchCos=Math.cos(grade),pitchSin=Math.sin(grade),bankSin=Math.sin(bank),bankCos=Math.cos(bank);
  const contactJac=Math.max(.68,pitchCos*bankCos+planes.cross*bankSin+planes.slope*pitchSin*bankCos);

  // Meter-scale travel for dampers and weight transfer. Clamp rough shoulder
  // geometry to the stroke a low, stiff car can actually take.
  const brake=unit(s.brake??s.braking),rawBrake=unit(s.braking??brake),hand=unit(s.handbrake),rev=s.gear<0;
  const accel=clamp(val(s.longitudinalAccel,val(s.accel)),-19,14),loaded=smooth(1.6,7.5,a);
  const brakeLoad=Math.max(brake,rev?brake:rawBrake*.84,hand*.59);
  const normal=val(s.normalLoad,1),support=s.airborne?0:clamp(normal,0,1);
  const basePitch=accel*.00305;
  // The axle load is already filtered by the chassis. Mix its pitch moment
  // into the mount without moving the four wheel contact positions.
  const axlePitch=Number.isFinite(s.staticFrontLoad)?.21*(s.staticFrontLoad-val(s.frontLoad,s.staticFrontLoad)):basePitch;
  const desiredPitch=clamp(.65*basePitch+.35*axlePitch,-.045,.032)*support;
  const rollScale=clamp(val(s.centreOfGravityHeight,.46)/.46,.88,1.22);
  const desiredRoll=clamp(val(s.lateralAccel, val(s.roll)/.0042)*.0045*rollScale,-.067,.067)*support;
  const impact=unit(s.impact);
  if(snap){phase=0;phaseSpeed=0;impactTime=1;impactPower=impactSign=0;}
  else if(moved){
   phase=(phase+d*2.5)%tau;phaseSpeed=damp(phaseSpeed,smooth(.9,11,a),7,dt);
   const deltaImpact=impact-last.impact;
   if(impact>.15&&deltaImpact>.08){
    impactTime=0;impactPower=impact;impactSign=Math.sign(val(s.lateral));
   }
   impactTime+=dt;
  }
  const roughness=Math.max(s.surface==='gravel'?.0038:s.surface==='grass'?.0067:0,Math.min(.008,Math.max(0,s.roadRoughness??0)*.008));
  const airLoad=smooth(12,64,a)*-.013,roughRide=roughness*phaseSpeed*(.72*Math.sin(phase*3)+.28*Math.sin(phase*7));
  const bodyPitch=spring(pitch,desiredPitch,brakeLoad>.33?21:16.5,dt,snap);
  const bodyRoll=spring(roll,desiredRoll,19,dt,snap);
  const compression=Number.isFinite(s.staticFrontLoad)?-.016*clamp(normal-1,0,1.5):0;
  const bodyHeave=spring(heave,airLoad+roughRide+(s.suspensionTravel??0)*.20-.004*brakeLoad*loaded+compression,22,dt,snap);
  const thump=impactTime<.45?impactPower*Math.exp(-13*impactTime)*Math.sin(42*impactTime):0;
  freeHeave=bodyHeave-.008*thump;
  freePitch=-bodyPitch+.009*thump;
  freeRoll=bodyRoll-.018*impactSign*thump;

  // Direction of travel at each hub, projected onto the wheel heading. This
  // is different from speed / radius when the chassis is sliding sideways.
  const control=clamp(val(s.steer),-.71,.71);steer=snap?control:damp(steer,control,38,dt);
  const tan=Math.tan(steer),ymid=yaw-dYaw*.5,cs=Math.cos(ymid),sn=Math.sin(ymid);
  const localX=cs*dx-sn*dz,localZ=sn*dx+cs*dz;
  const wheelArc=2*Math.sin(dYaw*.5);
  // Handbrake unloads/locks the rears only; braking alone never freezes the
  // fronts. Lock releases over a few frames rather than snapping spokes.
  const targetLock=smooth(.20,.97,hand)*smooth(1,6,a);
  lockBlend=snap?targetLock:damp(lockBlend,targetLock,targetLock>lockBlend?30:20,dt);
  const tractionSlip=unit(s.slip),power=unit(s.throttle);
  const driveScrub=power*(.15*unit(s.drift)+.045*tractionSlip)*loaded*(1-lockBlend);
  const limit=.16+Math.max(a,last?Math.abs(last.v):a)*Math.max(dt,1/120)*1.46;
  for(const w of hubs){
   const {c,loc,spin}=w,isFront=c.axle==='front',[offX,,offZ]=c.xyz;
   // Contact relative to the fitted support plane, after its filtered pitch and bank.
   const planeY=axlePlaneY+pitchCos*bankSin*offX+pitchSin*offZ;
   const planeX=bankCos*offX,planeZ=pitchCos*offZ-pitchSin*bankSin*offX;
   const contactY=w.contact+planes.cross*(planeX-offX)+planes.slope*(planeZ-offZ);
   const lift=clamp((contactY-planeY)/contactJac,-stroke,stroke);
   w.lastContact=snap?lift:damp(w.lastContact,lift,surfaceRate+14,dt);
   loc.position.y=c.r+w.lastContact;
   // Ackermann: positive steering points −X, with more lock on the inner tyre.
   const patch=s.wheels?.[(isFront?0:2)+(c.sign>0?0:1)];
   const angle=patch?.steerAngle??(isFront?-Math.atan(tan/(1+c.sign*halfTrack*tan/wheelBase)):0);
   loc.rotation.y=angle;
   w.radiansPerSecond=0;
   if(snap)spin.rotation.x=0;
   else if(moved){
    const mean=(angle+w.steer)*.5;
    const ahead=clamp((localX+wheelArc*offZ)*Math.sin(mean)+(localZ-wheelArc*offX)*Math.cos(mean),-limit,limit);
    const gripRatio=isFront?1-.05*brake*tractionSlip:(1-.992*lockBlend)*(1+.47*driveScrub-.075*brake*tractionSlip);
    // Optional physical wheel spin includes a locking inside wheel and a
    // powered outside wheel without applying the arcade scrub a second time.
    const swept=patch?patch.omega*dt:ahead*gripRatio/c.r;
    w.radiansPerSecond=swept/Math.max(dt,1e-4);
    spin.rotation.x=(spin.rotation.x+swept*(kit?1:c.sign))%tau;
   }
   if(w.tyreLoad){
    const flex=w.tyreLoad;
    const target=tyreDeflection(s,isFront,c.sign,wheelBase,2*halfTrack,c.r);
    flex.x=Math.cos(spin.rotation.x);
    flex.y=-Math.sin(spin.rotation.x);
    flex.w=snap||s.airborne?target:damp(flex.w,target,30,dt);
   }
   w.steer=angle;
  }
  updateLinks();
  paintContactShadow?.(groundAt,s,supportChanged);
  // Physical emissive optics already in the V3 geometry, no billboards.
  const need=Math.max(brake,rev?0:rawBrake*.82,hand*.52);
  brakeBlend=snap?need:damp(brakeBlend,need,need>brakeBlend?32:16,dt);
  const night=track?.circuitId==='akina'&&!track.day,tail=night?.28:.11;
  // The GT-R's thin light guides need enough output to survive a subpixel
  // contour at night. Keep its established full-brake output.
  const marker=night&&footprint.model==='gtr'?.88:tail;
  for(let j=0;j<brakes.length;j++){
   const stop=tail+(j===0?3.15:3.8);
   brakes[j].emissiveIntensity=marker+(stop-marker)*brakeBlend;
  }
  if(guides)guides.emissiveIntensity=(night?.29:.055)+brakeBlend*2.45;
  for(const light of reverse)light.emissiveIntensity=rev?1.65:0;
  // Retain every original parked detail; use the baked alternate index set
  // for tyre tread microgeometry / panels during drive, with hysteresis.
  const next=rolling?a>5:a>8;
  if(next!==rolling){rolling=next;for(const [m,full,low] of adjustable)m.geometry=rolling?low:full;}
  if(last){last.x=x;last.y=y;last.z=z;last.yaw=yaw;last.v=v;last.impact=impact;last.airborne=s.airborne;}else last={x,y,z,yaw,v,impact,airborne:s.airborne};
 }
 // In the showroom the slab is level and both axle loads are static.
 // Use the racing tyre deformation without attaching a fictitious race track.
 function park(){
  bindTyres(true);
  const frontLoad=AXLES[footprint.model]?.frontMass??.5;
  update({x:0,y:0,z:0,yaw:0,speed:0,gear:1,frontLoad,staticFrontLoad:frontLoad,normalLoad:1},0);
  root.updateMatrixWorld(true);
  const centre=new T.Vector3();
  root.userData.studioPatches=hubs.map(({c,tyre,tyreWidth,tyreLoad})=>{
   const depth=tyreLoad?.w??0;
   centre.set(0,0,0);
   if(tyre?.geometry.boundingBox)tyre.geometry.boundingBox.getCenter(centre);
   tyre?.localToWorld(centre);
   return [centre.x,centre.z,.435*tyreWidth,Math.sqrt(Math.max(0,depth*(2*c.r-depth)))];
  });
 }
 bindTyres();
 update({x:0,y:0,z:0,yaw:0},0);
 root.userData.model=kit?kit.footprint.model:'svj';return {root,update,park,updateLinks,setTrack,bindContactShadow,wheelExposure,roadPlane:suspension,model:root.userData.model,footprint,fallback,visualsReady:Promise.all([kit?.visualsReady,fitted])};
}
