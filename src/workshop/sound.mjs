import {mountNativeEngine} from '../../assets/audio/sound/native-engine.mjs';
import {workshopSoundProfile} from './sound-profile.mjs';
import {inductionEnvelope,torqueAt} from './performance.mjs';

let preview=null;
const fadeSeconds=.055;
// Elapsed seconds, fraction of usable rev range, throttle, and engine braking.
const cycle=[
 [0,.00,0,0],[.48,.018,.03,0],[.78,.095,.35,0],[1.36,.27,.78,0],[2.04,.59,.95,0],
 [2.82,.92,1,0],[2.94,.93,.26,0],[3.08,.59,.43,0],[3.31,.62,.92,0],[4.30,.85,.99,0],
 [4.44,.84,.04,.28],[4.79,.68,.02,.85],[5.30,.47,.02,.98],[5.92,.29,.03,.74],
 [6.04,.52,.64,.16],[6.21,.49,.04,.68],[6.84,.29,.01,.89],[7.55,.075,.01,.38],[8.08,0,0,0]
];
const events=[{at:2.94,name:'up'},{at:4.44,name:'lift'},{at:6.04,name:'down'}];
const end=cycle.at(-1)[0];
const blend=(a,b,t)=>a+(b-a)*t;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{const q=clamp(x);return q*q*(3-2*q);};

function close(session){
 clearTimeout(session.timer);
 session.engine?.dispose();
 session.master?.disconnect();
 if(session.context&&session.context.state!=='closed'){
  try { void Promise.resolve(session.context.close()).catch(()=>{}); }
  catch {}
 }
}

function stopPreview(reason){
 const session=preview;
 if(!session)return false;
 preview=null;
 if(session.frame!==null)cancelAnimationFrame(session.frame);
 session.cancelLoad?.('stopped');
 session.onFinish?.(reason);
 clearTimeout(session.timer);
 if(session.started&&session.context.state==='running'){
  const gain=session.master.gain,now=session.context.currentTime;
  gain.cancelScheduledValues(now);
  gain.setTargetAtTime(0,now,fadeSeconds*.33);
  session.timer=setTimeout(()=>close(session),fadeSeconds*1000);
 }else close(session);
 return true;
}

export function stopAudition(){
 return stopPreview('stopped');
}

export async function audition(carId,build,performance){
 stopAudition();
 const tuning=workshopSoundProfile(carId,build,performance);
 const Context=globalThis.AudioContext??globalThis.webkitAudioContext;
 const donorId=tuning?.donorId??null;
 if(!tuning||!Context)return {status:'unavailable',donorId};

 const session={context:null,frame:null,timer:null,started:false};
 preview=session;
 try {
  const ctx=session.context=new Context({latencyHint:'interactive'});
  const master=session.master=ctx.createGain(), engineCut=ctx.createGain();
  const compressor=ctx.createDynamicsCompressor();
  master.gain.value=0;
  engineCut.gain.value=1;
  compressor.threshold.value=-14;
  compressor.knee.value=10;
  compressor.ratio.value=4;
  compressor.attack.value=.004;
  compressor.release.value=.16;
  engineCut.connect(master);
  master.connect(compressor);
  compressor.connect(ctx.destination);

  // Before decoding anything, resume in the originating click's activation.
  const resumed=ctx.state==='running'?Promise.resolve():ctx.resume();
  const engine=session.engine=mountNativeEngine(ctx,engineCut,master,tuning.bank,tuning);
  const cancelled=new Promise(resolve=>{session.cancelLoad=resolve;});
  session.timer=setTimeout(()=>session.cancelLoad('unavailable'),12000);
  const status=await Promise.race([Promise.all([resumed,engine.start()]).then(([,state])=>state),cancelled]);
  if(preview!==session)return {status:'stopped',donorId};
  if(status!=='ready'||ctx.state!=='running'){
   stopAudition();
   return {status:'unavailable',donorId};
  }
  clearTimeout(session.timer);
  session.started=true;
  const finished=new Promise(resolve=>{session.onFinish=resolve;});
  master.gain.setTargetAtTime(.34,ctx.currentTime,.034);
  const start=ctx.currentTime;
  const scheduled=new WeakMap();
  const slide=(parameter,value,speed=.055)=>{
   const last=scheduled.get(parameter);
   if(last!==undefined&&Math.abs(last-value)<=Math.max(.00001,Math.abs(value)*.00008))return;
   scheduled.set(parameter,value);
   parameter.setTargetAtTime(value,ctx.currentTime,speed);
  };
  let point=0,cue=0,last=0,pressure=0;
  const tick=()=>{
   if(preview!==session)return;
   const now=ctx.currentTime,t=now-start;
   if(t>=end){stopPreview('ended');return;}
   while(point+1<cycle.length-1&&t>cycle[point+1][0])point++;
   const [a,revA,gasA,brakeA]=cycle[point], [b,revB,gasB,brakeB]=cycle[point+1];
   const phase=smooth((t-a)/(b-a)),rev=blend(revA,revB,phase);
   const rpm=blend(tuning.idle,tuning.redline,rev);
   const throttle=blend(gasA,gasB,phase),engineBrake=blend(brakeA,brakeB,phase);
   const delivered=performance?.curve?.length&&performance.peakNm>0?
    clamp(torqueAt(performance.curve,rpm)/performance.peakNm):1;
   const load=throttle*(.69+.31*delivered);
   const belt=tuning.induction==='supercharger',boost=performance?.boost;
   const envelope=boost?inductionEnvelope(boost,rpm):
    smooth((rpm-tuning.idle)/(tuning.redline*(belt?.32:.61)-tuning.idle));
   const desired=tuning.induction==='na'?0:throttle*envelope;
   const elapsed=Math.max(0,Math.min(.15,t-last));
   const rate=desired>pressure?(boost?.rise??(belt?28:4.6)):(boost?.fall??(belt?24:6.3));
   pressure+=(desired-pressure)*(-Math.expm1(-elapsed*rate));
   last=t;
   while(cue<events.length&&t>=events[cue].at){
    const {name}=events[cue++];
    if(name==='lift'){
     engine.event('lift',.55,.008);
     if(tuning.vent&&pressure>.18)engine.event('vent',.43*pressure*tuning.vent,.016);
    }else{
     const down=name==='down',cut=engineCut.gain, duration=tuning.shiftDuration*(down?.78:1);
     cut.cancelScheduledValues(now);
     cut.setValueAtTime(1,now);
     cut.linearRampToValueAtTime(down?.68:tuning.gearbox.cutFloor,now+duration*.11);
     cut.linearRampToValueAtTime(down?.82:.46,now+duration*.49);
     cut.linearRampToValueAtTime(1,now+duration);
     engine.event(name,.66*tuning.gearbox.eventLevel,.004,tuning.gearbox.rate);
     if(!down&&tuning.vent&&pressure>.30)engine.event('vent',.25*pressure*tuning.vent,.020);
    }
   }
   engine.update({rpm,redline:tuning.redline,load,engineBrake,boostPressure:pressure,
     frontMounted:tuning.frontMounted,view:'low',stagedTurboRpm:tuning.stagedTurboRpm},slide);
   session.frame=requestAnimationFrame(tick);
  };
  session.timer=setTimeout(()=>{if(preview===session)stopPreview('ended');},(end+1)*1000);
  tick();
  return {status:'playing',donorId,duration:end,finished};
 }catch {
  if(preview!==session)return {status:'stopped',donorId};
  stopAudition();
  return {status:'unavailable',donorId};
 }
}
