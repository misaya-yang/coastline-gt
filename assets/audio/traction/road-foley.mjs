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
 let front=0,rear=0,spin=0,left=0,right=0,stone=0,grass=0,skate=0;
 const wheels=s.wheels,patches=wheels?.length===4;
 if(patches)for(let i=0;i<4;i++){
  const w=wheels[i];
  if(!w?.grounded)continue;
  const load=Math.max(0,number(w.normalLoad));
  if(i%2)right+=load;else left+=load;
  if(aggregate(w.surface))stone+=load;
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
 out.rub=onRoad*(.13+.87*paved)*(1-.47*wet)*scuff;
 out.slide=onRoad*paved*(1-.72*wet)*ease(.12,.84,slide);
 out.skate=out.slide*ease(.15,.89,Math.max(skate/total,ease(.08,.37,bodySlip)));
 out.spray=onRoad*water*(1-.54*loose)*(1-.79*lawn)*(.34+.55*pass+.39*scuff);
 out.gravel=onRoad*loose*(1-.41*wet)*(.37+.42*pass+.39*scuff);
 out.pan=load?(right-left)/total:Math.max(-1,Math.min(1,number(s.lateralAccel)/10));
 out.pass=pass;out.throttle=throttle;
 out.bite=onRoad*paved*(1-wet);
 out.contact=contact;
 out.boost=s.boostActive&&!s.boostLocked&&number(s.boostReserve,1)>0&&contact?
  clamp(number(s.boostAmount,1)):0;
 return out;
}

export function mountRoadFoley(ctx,master,{weather,voice,low}){
 const state={},loops=new Map(),oneShots=new Set(),scheduled=new WeakMap();
 let buffer,request,bus,filter,pan,status='unloaded',disposed=false;
 let charged=false,release=0,skidding=false,skidStart=0,nextOpen=0,nextGrip=0;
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
  layer.source.disconnect();layer.level.disconnect();
  oneShots.delete(layer);
 }
 function play(key,amount,rate){
  const [first,frames,loop]=TREAD[key],begin=first/RATE,duration=frames/RATE;
  const source=ctx.createBufferSource(),level=ctx.createGain();
  source.buffer=buffer;source.playbackRate.value=rate;
  source.connect(level);level.connect(bus);
  const layer={source,level,quietSince:-1};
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
  if(amount)target(layer.source.playbackRate,rate,.092);
 }
 function clear(){
  charged=skidding=false;release=skidStart=nextOpen=nextGrip=0;silentResume=true;
  if(!bus)return;
  target(bus.gain,0,.009);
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
  control('rub',.318*v.rub*(hood?1.16:1),tyre*(.79+.34*v.pass+.078*v.rub),.036,.087);
  control('slide',.49*howl*v.slide,tyre*(.81+.156*v.pass+.125*v.slide),.043,.069);
  if(!low)control('skate',.154*howl*v.skate,tyre*(.722+.24*v.skate+.067*v.throttle),.067,.075);
  control('spray',.348*v.spray,.76+.53*v.pass,.058,.11);
  control('gravel',.58*v.gravel,.69+.62*v.pass,.036,.078);
  if(v.slide>.53&&!skidding){skidding=true;skidStart=time;}
  else if(skidding&&v.slide<.093){
   if(v.bite>.56&&time-skidStart>.16&&time>=nextGrip){
    play('bite',.092*v.bite,tyre*(.59+.095*v.pass));nextGrip=time+.83;
   }
   skidding=false;
  }
  if(v.boost>.13&&!charged){
   charged=true;
   if(!silentResume&&time>=nextOpen){play('open',.50+.13*v.throttle,.85+.053*v.pass);nextOpen=time+.21;}
  }else if(charged&&v.boost<.035){
   if(release>.16)play('vent',.21+.17*release,.69+.055*v.pass);
   charged=false;release=0;
  }
  if(charged)release=Math.max(release,v.boost);
  control('jet',.47*v.boost*(.76+.24*v.throttle),.67+.16*v.boost+.17*v.pass,.049,.038);
  silentResume=false;
 }
 return {update,clear,get status(){return status;},
  dispose(){
   if(disposed)return;
   disposed=true;request?.abort();clear();
   bus?.disconnect();filter?.disconnect();pan?.disconnect();buffer=null;
  }};
}
