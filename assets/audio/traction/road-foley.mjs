// The shared atlas is separate from the donor-specific engine recording.
// Only a live, player-initiated drive can fetch and decode it.
import {RATE,TREAD} from './slices.mjs';
const url=new URL('./tread.mp3',import.meta.url).href;
const clamp=x=>Math.max(0,Math.min(x,1));
const number=(x,fallback=0)=>Number.isFinite(x)?x:fallback;
const ease=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const aggregate=surface=>surface==='gravel'||surface==='packedGravel';

// Stereo loading, tyre slip and surface are calculated at each actual patch.
// For the compact axle solver use exactly the same signals at the two axles.
export function roadTargets(s,weather,pickup,out={}){
 const speed=Math.abs(number(s.speed)),roll=ease(1.4,10.4,speed);
 const throttle=clamp(number(s.throttle)),pass=ease(5,48,speed);
 let front=0,rear=0,spin=0,left=0,right=0,stone=0,stoneSide=0,grass=0,skate=0;
 const wheels=s.wheels,patches=wheels?.length===4;
 if(patches)for(let i=0;i<4;i++){
  const w=wheels[i];
  if(!w?.grounded)continue;
  const load=Math.max(0,number(w.normalLoad));
  if(i%2)right+=load;else left+=load;
  if(aggregate(w.surface)){stone+=load;stoneSide+=i%2?load:-load;}
  else if(w.surface==='grass')grass+=load;
  const ratio=Math.abs(number(w.slipRatio)),angle=Math.abs(number(w.slipAngle));
  const width=Math.hypot(number(w.forceLat)/Math.max(1,number(w.latLimit,load)),
   number(w.forceLong)/Math.max(1,number(w.longLimit,load)));
  // Lateral scrub begins before sustained slide. A wheel still tracking
  // under braking should not howl just because it uses its longitudinal reserve.
  const sweep=ease(.038,.177,angle)*(.24+.76*ease(.54,.97,width));
  if(i<2)front+=sweep*load;else rear+=sweep*load;
  spin+=load*ease(.14,.70,ratio);
  skate+=load*ease(2.1,12.4,speed*Math.hypot(Math.sin(angle),ratio));
 }
 const load=left+right,contact=!s.airborne&&(!patches||load>0);
 const total=Math.max(1,load),onRoad=contact?roll:0;
 const designated=aggregate(s.surface)||aggregate(s.roadSurface);
 const grit=clamp(Math.max(stone/total,number(s.roadGravelRatio,designated?1:0),
  number(s.shoulderRatio,designated?1:0)));
 const lawn=clamp(Math.max(grass/total,number(s.grassRatio,s.surface==='grass'?1:0)));
 const loose=clamp(grit*(1-lawn)),paved=(1-grit)*(1-lawn);
 const wet=clamp(number(s.wetness,weather==='rain'?1:0));
 const film=clamp(number(pickup,wet*.44)),rain=clamp(number(s.precipitation,weather==='rain'?1:0));
 const water=wet*(.36+.49*ease(.02,.71,film)+.15*rain);
 const fLoad=clamp(number(s.frontLoad,.5)),bodySlip=Math.abs(number(s.driftAngle));
 const fWork=clamp(Math.max(number(s.frontTyreWork),number(s.tireUsage)));
 const turn=ease(2.6,8.4,Math.abs(number(s.lateralAccel)));
 const frontSlide=clamp(Math.max(front*1.73/total,number(s.frontScrub),
  ease(.70,.99,fWork)*turn*.67,ease(.047,.162,Math.abs(number(s.frontSlipAngle)))*fWork));
 const rearSlide=clamp(Math.max(rear*1.92/total,number(s.rearScrub),
  ease(.047,.21,Math.abs(number(s.rearSlipAngle)))*clamp(number(s.rearTyreWork)),
  ease(.048,.33,bodySlip)));
 const longitudinal=clamp(Math.max(spin*1.76/total,number(s.driveWheelspin)*(.54+.46*throttle)));
 const slide=clamp(Math.max(rearSlide*(1.13-.28*fLoad),longitudinal,
  frontSlide*.55*ease(.055,.18,Math.abs(number(s.frontSlipAngle)))));
 const scuff=clamp(Math.max(frontSlide*(.77+.43*fLoad),rearSlide*.64,longitudinal*.72));
 // The driven rear may still be travelling sideways while the rack has
 // reversed. In this solver positive rack turns the car to negative yaw.
 // Use slip speed, not the handbrake button, to drive breakaway and catch.
 const lateral=Math.max(Math.abs(number(s.sideSpeed)),speed*Math.abs(Math.sin(bodySlip)));
 out.scrubSpeed=clamp(Math.max(skate/total,ease(.68,8.9,lateral),longitudinal*.81));
 out.counter=onRoad*ease(.016,.10,number(s.steer)*Math.sign(number(s.driftAngle)))*
  ease(.049,.21,bodySlip)*(1-ease(.18,.64,number(s.handbrake)));
 out.rear=onRoad*Math.max(rearSlide,longitudinal);
 out.paved=paved;out.wet=wet;
 out.rub=onRoad*(.13+.87*paved)*(1-.47*wet)*Math.max(scuff,out.counter*.89);
 out.slide=onRoad*paved*(1-.72*wet)*ease(.12,.84,slide);
 out.skate=out.slide*ease(.15,.89,out.scrubSpeed);
 out.spray=onRoad*water*(1-.54*loose)*(1-.79*lawn)*(.34+.55*pass+.39*scuff+.94*out.scrubSpeed);
 out.gravel=onRoad*loose*(1-.41*wet)*(.37+.42*pass+.39*scuff+.25*out.scrubSpeed);
 // A wheel catching a verge should sound on THAT side, even when the
 // opposite pair is carrying more weight. Whole gravel lanes stay broad.
 const edge=clamp(number(s.shoulderRatio));
 const facing=Math.cos(number(s.yaw)-number(s.roadYaw));
 out.gravelPan=stone?stoneSide/stone:
  -Math.sign(number(s.lateral)*facing)*4*edge*(1-edge)*(1-clamp(number(s.roadGravelRatio)));
 out.grain=clamp(number(s.roadRoughness)+.42*edge)*(1-.52*wet);
 out.pan=load?(right-left)/total:Math.max(-1,Math.min(1,number(s.lateralAccel)/10));
 out.pass=pass;out.throttle=throttle;
 out.bite=onRoad*paved*(1-wet)*(1-ease(.04,.17,number(s.impact)));
 out.contact=contact;
 out.boost=s.boostActive&&!s.boostLocked&&number(s.boostReserve,1)>0&&contact?
  clamp(number(s.boostAmount,1)):0;
 return out;
}

export function mountRoadFoley(ctx,master,{weather,voice,low}){
 const state={},loops=new Map(),oneShots=new Set(),scheduled=new WeakMap();
 let buffer,request,bus,filter,pan,bottle,valve,jetFilter,body,status='unloaded',disposed=false;
 let charged=false,release=0,opened=0,nextVent=0,skidding=false,skidStart=0,nextOpen=0,nextGrip=0;
 let silentResume=false;
 const tyre=voice?.tyre??1,howl=voice?.tyreHowl??1;
 function target(param,value,tau){
  const prior=scheduled.get(param);
  if(prior!==undefined&&Math.abs(prior-value)<Math.max(.000045,.0011*Math.abs(value)))return;
  param.setTargetAtTime(value,ctx.currentTime,tau);
  scheduled.set(param,value);
 }
 async function start(){
  if(status!=='unloaded'||disposed)return;
  status='loading';
  try{
   request=new AbortController();
   const response=await fetch(url,{signal:request.signal});
   if(!response.ok)throw Error('Missing contact bank');
   const decoded=await ctx.decodeAudioData(await response.arrayBuffer());
   if(disposed||ctx.state==='closed')return;
   if(!decoded||!Number.isFinite(decoded.duration)||decoded.duration<(TREAD.vent[0]+TREAD.vent[1])/RATE)
    throw Error('Short contact bank');
   buffer=decoded;
   filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=9200;filter.Q.value=.58;
   if(!low&&typeof ctx.createStereoPanner==='function'){
    pan=ctx.createStereoPanner();pan.connect(master);filter.connect(pan);
   }else filter.connect(master);
   bus=ctx.createGain();bus.gain.value=0;bus.connect(filter);
   status='ready';
  }catch{
   if(!disposed)status='unavailable';
  }
 }
 function detach(layer){
  layer.source.disconnect();layer.level.disconnect();layer.side?.disconnect();
  oneShots.delete(layer);
 }
 // Keep the pressure circuit centered. Panning it with the outside tyre
 // makes the valve jump across the car on a steering correction.
 function bottleBus(){
  if(bottle)return;
  bottle=ctx.createGain();bottle.gain.value=0;bottle.connect(master);
  valve=ctx.createBiquadFilter();valve.type='lowpass';valve.Q.value=.58;valve.frequency.value=8800;
  valve.connect(bottle);
  jetFilter=ctx.createBiquadFilter();jetFilter.type='lowpass';jetFilter.Q.value=.66;jetFilter.frequency.value=5400;
  jetFilter.connect(bottle);
  body=ctx.createBiquadFilter();body.type='peaking';body.frequency.value=335;body.Q.value=.82;
  body.gain.value=4.8;
  body.connect(jetFilter);
 }
 function play(key,amount,rate){
  const [first,frames,loop]=TREAD[key],begin=first/RATE,duration=frames/RATE;
  const source=ctx.createBufferSource(),level=ctx.createGain();
  source.buffer=buffer;source.playbackRate.value=rate;
  const side=key==='gravel'&&ctx.createStereoPanner?ctx.createStereoPanner():null;
  source.connect(level);level.connect(key==='jet'?body:key==='open'||key==='vent'?valve:side??bus);side?.connect(bus);
  const layer={source,level,side,quietSince:-1};
  source.onended=()=>detach(layer);
  if(loop){
   level.gain.value=0;
   source.loop=true;source.loopStart=begin;source.loopEnd=begin+duration;
   // Free-running phase keeps repeated turns from starting on the same stone.
   source.start(ctx.currentTime,begin+(ctx.currentTime*.781+duration*.37)%duration);
   loops.set(key,layer);
  }else{
   level.gain.value=amount;
   oneShots.add(layer);
   source.start(ctx.currentTime,begin,duration);
  }
  return layer;
 }
 function control(key,amount,rate,rise,fall){
  let layer=loops.get(key);
  if(amount<.00045){
   if(!layer)return;
   if(layer.quietSince<0)layer.quietSince=ctx.currentTime;
   if(ctx.currentTime-layer.quietSince>fall*8+.09){
    loops.delete(key);layer.source.stop();return;
   }
   amount=0;
  }else{
   layer??=play(key,0,rate);
   layer.quietSince=-1;
  }
  const param=layer.level.gain;
  target(param,amount,amount>(scheduled.get(param)??0)?rise:fall);
  if(layer.side)target(layer.side.pan,.67*state.gravelPan,.042);
  if(amount||key==='jet')target(layer.source.playbackRate,rate,key==='slide'||key==='jet'?.035:.071);
 }
 function clear(){
  charged=skidding=false;release=opened=skidStart=nextVent=nextOpen=nextGrip=0;silentResume=true;
  if(!bus)return;
  target(bus.gain,0,.009);
  if(bottle)target(bottle.gain,0,.009);
  const stop=layer=>{
   target(layer.level.gain,0,.006);
   layer.source.stop(ctx.currentTime+.044);
  };
  for(const layer of loops.values())stop(layer);
  for(const layer of oneShots)stop(layer);
  loops.clear();oneShots.clear();
 }
 function update(s,pickup,view,road){
  if(disposed)return;
  if(status==='unloaded'&&(s.wheels||Number.isFinite(s.frontScrub)||Math.abs(number(s.speed))>1.1))void start();
  if(status!=='ready')return;
  const v=roadTargets(s,weather,pickup,state),time=ctx.currentTime;
  const cabin=view==='cockpit',hood=view==='hood';
  target(bus.gain,road,.039);
  target(filter.frequency,cabin?3000:hood?6700:9800,.11);
  if(pan)target(pan.pan,.43*v.pan,.065);
  // Wet and loose surfaces can slide just as far, but the same motion
  // expels water or throws stone instead of producing a dry high squeal.
  if(!v.contact||v.paved<.46||number(s.impact)>.17)skidding=false;
  else if(v.rear>.52&&!skidding){skidding=true;skidStart=time;}
  const age=skidding?time-skidStart:0;
  const breakaway=skidding?(1-ease(.05,.26,age)):0;
  const sustain=1-.20*ease(.85,2.2,age);
  const tyrePitch=.71+.16*v.pass+.35*v.scrubSpeed+.12*breakaway-.14*v.counter-.06*v.wet;
  control('rub',.352*v.rub*(hood?1.16:1)*(1+.28*v.counter),
   tyre*(.75+.35*v.pass+.12*v.rub+.12*v.counter),.024,.080);
  control('slide',(.61+.113*breakaway)*howl*v.slide*sustain*(1-.37*v.counter),
   tyre*tyrePitch,.023,.047);
  if(!low)control('skate',.204*howl*v.skate*sustain*(1-.65*v.counter),
   tyre*(.73+.27*v.scrubSpeed+.064*v.throttle),.047,.056);
  control('spray',.365*v.spray,.76+.53*v.pass+.22*v.scrubSpeed,.029,.081);
  control('gravel',.58*v.gravel,.83+.62*v.pass-.27*v.grain,.036,.078);
  if(skidding&&v.rear<.18&&v.scrubSpeed<.19){
   if(v.bite>.37&&age>.15&&time>=nextGrip){
    play('bite',.219*v.bite,tyre*(.638+.134*v.pass));nextGrip=time+.68;
   }
   skidding=false;
  }
  if(v.boost>.10&&!charged){
   bottleBus();charged=true;opened=time;
   if(!silentResume&&time>=nextOpen){
    // Compress only the quiet lead-in of the valve clip. Its pressure
    // transient reaches the ear in the same beat as the initial impulse.
    const latch=play('open',.68+.10*v.throttle,1.97);
    target(latch.source.playbackRate,1.04+.07*v.pass,.041);nextOpen=time+.28;
   }
  }else if(charged&&v.boost<.035){
   if(release>.34&&time-opened>.068&&time>=nextVent){
    const tail=play('vent',(.30+.29*release)*(.64+.36*ease(.09,.56,time-opened)),1.11);
    target(tail.source.playbackRate,.69+.09*v.pass,.109);nextVent=time+.32;
   }
   charged=false;release=0;
  }
  if(charged)release=Math.max(release,v.boost);
  if(bottle&&(charged||loops.has('jet')||oneShots.size)){
   const pressure=charged?v.boost:0;
   const force=ease(.3,11,number(s.longitudinalAccel));
   const onset=charged?1-ease(.08,.48,time-opened):0;
   const flow=.59+.23*v.throttle+.18*force;
   target(bottle.gain,cabin?.75:hood?.90:1,.031);
   target(valve.frequency,cabin?4100:8500,.048);
   // Initial pressure rush falls back to a lower, throttle-dependent band.
   // A loaded shift momentarily reduces the jet without opening a new valve.
   target(jetFilter.frequency,(2960+1380*force+2460*onset)*(cabin?.72:1),.048);
   target(body.frequency,239+79*pressure+78*force,.061);
   control('jet',pressure*(.54+.18*onset)*flow*(s.shifting?.62:1),
    charged?.53+.14*v.pass+.167*pressure+.095*force-.107*onset:.51,.021,.053);
  }
  silentResume=false;
 }
 return {update,clear,get status(){return status;},
  dispose(){
   if(disposed)return;
   disposed=true;request?.abort();clear();
   bus?.disconnect();filter?.disconnect();pan?.disconnect();buffer=null;
   bottle?.disconnect();valve?.disconnect();jetFilter?.disconnect();body?.disconnect();
  }};
}
