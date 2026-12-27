// Coast Racer | per-car exhaust voices, locally packed recordings, tire/contact/UI sound.
// start() is the ONLY entry point that creates/resumes Web Audio on first use;
// call it in the synchronous part of an explicit player gesture.
import {mountRoadFoley} from '../../assets/audio/traction/road-foley.mjs';
import {gripFoley} from '../driving/grip-feedback.mjs';
import { MURCIELAGO_PCM, mountRecordedEngine, validateRecordedProfile } from '../../assets/audio/recorded-engine.mjs';
import {FLEET_VOICES,modelBankWave,mountFleetPCM} from '../../assets/audio/fleet-voice.mjs';
import {ENGINE_LISTENERS} from '../../assets/audio/engine-orders.mjs';
import {mountVehicleCaptures} from '../../assets/audio/captures/loader.mjs';
import {BANKS} from '../../assets/audio/sound/banks.mjs';
import {mountNativeEngine} from '../../assets/audio/sound/native-engine.mjs';
import {workshopSoundProfile} from '../workshop/sound-profile.mjs';
import {mountRaceSound} from './race-sound.mjs';

const TAU = Math.PI * 2;
const MASTER = .46; // Mix headroom even on engines with no compressor implementation.
const limit = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const finite = (v, d = 0) => typeof v === 'number' && Number.isFinite(v) ? v : d;
const up = (a,b,x) => { const t = limit((x-a)/(b-a),0,1); return t*t*(3-2*t); };
const gearNumber = g => g === 'R' ? -1 : g === 'N' ? 0 : limit(finite(Number(g), 1), -1, 9);
// One oscillator cycle is a whole 720° firing cycle. For a V12 each bank
// contributes six pulses; V10 and flat-plane V8 profiles use five/four.
// The second bank fires halfway between the first bank's pulses.
// A little unequal header length and gain leaves audible lower engine orders,
// instead of a single six-per-rev sine buzz (or an unrelated detuned saw chord).
function bankWave(ctx, bank, bankSize) {
  const n = 92, re = new Float32Array(n+1), im = new Float32Array(n+1);
  const timing = bank ? [.024, -.012, .010, -.020, .018, -.006] : [-.016,.011,-.024,.018,-.008,.019];
  const amp = bank ? [.98,.91,1.07,.92,1.12,.94] : [1.10,.90,1.02,.92,1.08,.96];
  for (let k=1;k<=n;k++) {
    const a = k / 7, b = k / 40;
    // A compact pressure lobe + negative scavenging tail: zero DC, fewer shrill highs.
    const shape = (a / Math.sqrt(1+a*a)) / (1+b*b);
    let c=0, s=0;
    for (let j=0;j<bankSize;j++) {
      const angle = TAU * ((j + bank*.5 + timing[j])/bankSize) * k;
      c += amp[j] * Math.cos(angle); s += amp[j] * Math.sin(angle);
    }
    re[k]=c*shape/bankSize; im[k]=s*shape/bankSize;
  }
  return ctx.createPeriodicWave(re,im);
}
function toneWave(ctx, harmonics) {
  return ctx.createPeriodicWave(new Float32Array(harmonics.length), Float32Array.from(harmonics));
}
function airBuffer(ctx) {
  const sr = ctx.sampleRate || 44100, len = Math.ceil(sr*2.17);
  const b = ctx.createBuffer(2,len,sr);
  let seed = 0x4cf5ad43;
  for(let ch=0;ch<2;ch++) {
    const a = b.getChannelData(ch);
    for(let i=0;i<len;i++) {
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
      a[i] = (seed >>> 0) / 2147483648 - 1;
    }
  }
  return b;
}
// Contact makes a damped structural response, not an explosion. Modes represent
// several lengths of bodywork (and rails, for a scrape). The first crack,
// uneven rebound, and panel resonance are baked once; no decoding or files.
function contactBuffer(ctx, type) {
  const sr=ctx.sampleRate||44100, buf=ctx.createBuffer(1,Math.ceil(sr*.375),sr);
  const samples=buf.getChannelData(0);
  const modes=type==='rail'
    ? [[213,.16,16],[397,.20,18],[639,.14,23],[992,.10,28],[1550,.064,33],[2215,.033,43]]
    : type==='glance'
    ? [[210,.17,25],[358,.16,36],[655,.13,32],[1060,.12,44],[1810,.072,48]]
    : type==='stone'
      ? [[77,.22,37],[144,.24,41],[252,.19,38],[412,.11,48],[831,.054,56]]
      : [[94,.22,27],[166,.24,39],[303,.18,27],[536,.14,33],[885,.093,42],[1430,.068,47]];
  let state=0x37f9a024,low=0,last=0,mid=0;
  const decaySlow=type==='glance'?26:type==='rail'?54:66;
  for(let i=0;i<samples.length;i++){
    const t=i/sr;
    state^=state<<13;state^=state>>>17;state^=state<<5;
    const rand=(state>>>0)/2147483648-1;
    low+=(rand-low)*.052;mid+=(rand-mid)*.20;
    const crack=(.37*mid+1.25*low)*Math.exp(-decaySlow*t)+(mid-last)*.42*Math.exp(-92*t);
    last=mid;
    const attack=1-Math.exp(-950*t);
    let resonance=0;
    for(let j=0;j<modes.length;j++){
      const [hz,weight,decay]=modes[j];
      const recoil=Math.max(0,t-.028-.004*j);
      // Small end-of-panel rebound; no periodic machine-gun loop.
      const bounce=recoil>0?(1-Math.exp(-286*recoil))*.35*Math.exp(-76*recoil):0;
      resonance+=weight*(Math.sin(TAU*hz*t+j*.66)*Math.exp(-decay*t)
        +Math.sin(TAU*hz*.84*recoil+j*.33)*bounce);
    }
    samples[i]=limit(attack*(resonance+crack),-.98,.98);
  }
  return buf;
}
// An original, deterministic loop of many irregular aggregate contacts. Two
// wheel arches hear different, short decaying grains. No impulse scheduling,
// network sample, per-frame node construction or global camera rumble.
function aggregateBed(ctx){
 const sr=ctx.sampleRate||44100,n=Math.floor(sr*1.63),b=ctx.createBuffer(2,n,sr);let seed=5121239;
 const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let ch=0;ch<2;ch++){
  const a=b.getChannelData(ch);for(let k=0;k<119;k++){
   const start=Math.floor(rnd()*n),dur=.012+.021*rnd(),f=460+1140*rnd(),amt=.045+.27*rnd()**2,ph=rnd()*6.28;
   const len=Math.ceil(dur*sr);
   for(let i=0;i<len;i++){const t=i/sr,l=i/len,e=(1-Math.exp(-t*1550))*Math.exp(-5.8*l);
    a[(start+i)%n]+=amt*e*(.62*Math.sin(6.283*f*t+ph)+.25*Math.sin(6.283*f*1.79*t)+.18*(rnd()*2-1));}
  }
 }
 return b;
}
function makeGraph(ctx,bankSize,arcade,recordProfile,baseline,voice,allowFleetSamples,wet=false,low=false,soundBank,tuning) {
  const recording=!!recordProfile;
  const synthesizeEngine=!recording&&!tuning;
  const orders=recording?null:voice?.order;
  const now=ctx.currentTime;
  const held=[];
  const gain=(v,to) => { const n=ctx.createGain(); n.gain.value=v; if(to)n.connect(to); return n; };
  const filter=(type,f,q,to) => {
    const n=ctx.createBiquadFilter(); n.type=type;n.frequency.value=f;n.Q.value=q;if(to)n.connect(to);return n;
  };
  const osc=(wave,f,to) => {
    const n=ctx.createOscillator();
    if (typeof wave==='string') n.type=wave; else n.setPeriodicWave(wave);
    n.frequency.value=f; n.connect(to);n.start(now); held.push(n);return n;
  };
  const limiter=ctx.createDynamicsCompressor();
  limiter.threshold.value=-12;limiter.knee.value=10;limiter.ratio.value=4;
  limiter.attack.value=.004;limiter.release.value=.16;limiter.connect(ctx.destination);
  const master=gain(0,limiter), hitDuck=gain(1,master), engineCut=gain(1,hitDuck);
  const native=soundBank&&typeof ctx.decodeAudioData==='function'?
    mountNativeEngine(ctx,engineCut,hitDuck,soundBank,tuning):null;
  const legacyEngine=native||tuning?gain(0,engineCut):engineCut;
  const combustion=orders?gain(1,legacyEngine):legacyEngine;
  const noise=airBuffer(ctx);
  const contact={body:contactBuffer(ctx,'body'),stone:contactBuffer(ctx,'stone'),glance:contactBuffer(ctx,'glance'),rail:contactBuffer(ctx,'rail')};
  const noiseSource=(to,offset) => {
    const n=ctx.createBufferSource(); n.buffer=noise;n.loop=true;n.connect(to);
    n.start(now,offset);held.push(n);return n;
  };
  // The nonlinear collector can rectify asymmetric pressure lobes. Strip only
  // its sub-audible DC before it joins the crank and calibrated recording mix.
  const extraCollector=!tuning&&arcade&&(!orders||!low);
  const collectorReturn=extraCollector&&voice?filter('highpass',22,.707,combustion):combustion;
  const collectorGain=extraCollector?gain(0,collectorReturn):null;
  const collector=collectorGain?filter('lowpass',440,.66,collectorGain):null;
  let collectInput=collector;
  if(collector&&!orders&&typeof ctx.createWaveShaper==='function'){
    // A little load-dependent collector compression fattens the pulses.
    // It is applied only to the low-mid centre channel, not bright transients.
    const curve=Float32Array.from({length:129},(_,i)=>Math.tanh(1.7*(i/64-1))/.935);
    const paint=ctx.createWaveShaper();paint.curve=curve;paint.oversample='2x';paint.connect(collector);collectInput=paint;
  }
  // The original pressure waves modulate a shared air source. The wider
  // texture moves with crank pressure without adding a bank of pitched tones.
  const textureLevel=synthesizeEngine&&orders?gain(0,combustion):null;
  const textureValve=textureLevel&&!low?gain(.56,textureLevel):null;
  const textureBand=textureLevel?filter('bandpass',orders.flow.center,.54,textureValve??textureLevel):null;
  const pressureBus=textureValve?gain(.24,textureValve.gain):null;
  const cyclePressure=voice?.familyTexture&&!low&&synthesizeEngine?filter('bandpass',78,.50):null;
  const banks=!synthesizeEngine?[]:[0,1].map(i=>{
    let dest=combustion, pan=null;
    if(typeof ctx.createStereoPanner==='function') {
      pan=ctx.createStereoPanner();pan.pan.value=i?.36:-.36;pan.connect(dest);dest=pan;
    }
    const volume=gain(.025,dest);
    // Small broadband changes in cylinder pressure produce sidebands without
    // detuning the firing orders or inventing a second pitch.
    const pressureVariation=cyclePressure?gain(0,volume.gain):null;
    if(pressureVariation)cyclePressure.connect(pressureVariation);
    const body=filter('peaking',voice?voice.body*(i?1.12:.91):arcade?(i?412:346):(i?390:320),.75,volume);body.gain.value=voice?voice.bark:arcade?(i?4.5:5.4):(i?2.7:3.8);
    const head=filter('lowpass',800,.66,body);
    const formant=voice?filter('peaking',voice.throat,.92,head):head;
    if(voice)formant.gain.value=voice.pres;
    const hp=filter('highpass',voice?.n===16?29:42,.6,formant);
    if(collectInput)volume.connect(collectInput);
    const pressure=osc(voice?modelBankWave(ctx,voice,i):bankWave(ctx,i,bankSize),7.5,hp);
    if(pressureBus)pressure.connect(pressureBus);
    return {v:volume.gain,fc:head.frequency,f:pressure.frequency,pan:pan?.pan,
      formant:voice?formant.gain:null,body:body.gain,variation:pressureVariation?.gain};
  });
  // Broad structural resonance carries crank torque and valve chatter.
  const crankGain=!synthesizeEngine?null:gain(.008,legacyEngine);
  const crankBody=crankGain&&orders?filter('lowpass',245,.75,crankGain):crankGain;
  const crank=crankBody?osc(toneWave(ctx,orders?.crank.harmonics??(arcade?[0,1,.46,.26,.12,.06]:[0,1,.32,.24,.13,.06])),30,crankBody):null;
  const gearGain=!synthesizeEngine?null:gain(0,legacyEngine),gearMesh=gearGain?osc(toneWave(ctx,[0,1,.18,.12,.04]),85,gearGain):null;
  const intakeGain=!synthesizeEngine?null:gain(0,legacyEngine),intakeLp=intakeGain?filter('lowpass',1350,.60,intakeGain):null;
  const intakeBp=intakeLp?filter('bandpass',670,.78,intakeLp):null;
  const engineAir=intakeBp?noiseSource(intakeBp,.11):null;
  if(textureBand)engineAir.connect(textureBand);
  if(cyclePressure)engineAir.connect(cyclePressure);
  let recordedOut=engineCut,recordedBark=null,recordedColour=null;
  if(recording&&!baseline){
    // Parallel, band-limited exhaust attack. The input to both paths is the
    // *same* recorded engine; never pitch-sweep a noise source over a V12.
    recordedOut=gain(1,engineCut);recordedBark=gain(0,engineCut);
    recordedColour=filter('bandpass',815,.69,recordedBark);recordedOut.connect(recordedColour);
  }
  const samples=recording?mountRecordedEngine(ctx,recordedOut,recordProfile,{baseline}):null;
  const profile=allowFleetSamples?((low?voice?.lowSample:null)??voice?.sample):null;
  const micGain=profile?gain(0,combustion):null;
  const micFilter=micGain?filter('lowpass',2260,.68,micGain):null;
  const micInput=profile&&voice.familyTexture?filter('highpass',215,.73,micFilter):micFilter;
  const fleetSamples=micInput?mountFleetPCM(ctx,micInput,profile):null;
  const captures=allowFleetSamples&&voice&&typeof ctx.decodeAudioData==='function'?
    mountVehicleCaptures(ctx,hitDuck):null;
  const turboAirGain=synthesizeEngine&&orders?.vent?gain(0,legacyEngine):null;
  const turboAir=turboAirGain?filter('bandpass',1950,.82,turboAirGain):null;
  if(turboAir)engineAir.connect(turboAir);
  const legacySources=native?held.splice(0):[];
  const airGain=gain(0,master), air=filter('lowpass',640,.5,airGain);
  const airHp=filter('highpass',102,.55,air);noiseSource(airHp,.58);
  const rollGain=gain(0,master), roll=filter('bandpass',255,.50,rollGain);noiseSource(roll,1.17);
  const fallbackStart=held.length;
  const aggregateGain=gain(0,master),aggregate=ctx.createBufferSource();
  aggregate.buffer=aggregateBed(ctx);aggregate.loop=true;aggregate.connect(aggregateGain);aggregate.start(now);held.push(aggregate);
  const scrubGain=gain(0,master), scrub=filter('bandpass',1250,1.02,scrubGain);noiseSource(scrub,1.69);
  const squealGain=gain(0,master), squeal=osc(toneWave(ctx,[0,1,.13,.17,.04]),618,squealGain);
  const warbleAmp=gain(9,squeal.detune);osc('sine',7.8,warbleAmp);
  const fallbackTyres=held.slice(fallbackStart);
  // Blend a very quiet low-band body of air underneath the short boost onset.
  // No swept pitch or sustained bright hiss (the natural spool is separate).
  const wetGain=wet?gain(0,master):null,wetFilter=wetGain?filter('bandpass',1700,.56,wetGain):null;if(wetFilter)noiseSource(wetFilter,.87);
  const boostGain=gain(0,master),boostJet=filter('lowpass',360,.65,boostGain);
  fallbackTyres.push(noiseSource(boostJet,.36));
  return {ctx,master,held,limiter,traction:null,fallbackTyres,engineCut,hitDuck,noise,banks,crankGain,crank,gearGain,gearMesh,intakeGain,intakeBp,
    airGain,air,airHp,rollGain,roll,aggregateGain,aggregate,scrubGain,scrub,squealGain,squeal,boostGain,boostJet,collector,collectorGain,contact,recordedBark,recordedColour,recordedOut,
    wetGain,wetFilter,samples,fleetSamples,micGain,micFilter,captures,voice,orders,
    combustion,crankBody,textureLevel,textureBand,textureMix:low ? .56 : 1,intakeLp,turboAir,turboAirGain,
    native,legacyEngine,legacySources,transients:new Map()};
}

function fade(param,value,time,tau){
  // cancelAndHold is not universal. Drop future ramps before releasing a cue.
  if(typeof param.cancelAndHoldAtTime==='function')param.cancelAndHoldAtTime(time);
  else param.cancelScheduledValues(time);
  param.setTargetAtTime(value,time,tau);
}

// A transient's nodes are stopped and released. Event gates in update()/cue() avoid per-frame allocation.
function transient(g, kind, amount=1, delay=0, pitch=1, side=0) {
  const {ctx,master,noise}=g, start=ctx.currentTime+delay;
  let node, f, peak, tail, atk, shaped=null,panned=null;
  if (Object.hasOwn(g.contact,kind)) {
    peak=kind==='glance'?.64:kind==='rail'?.88:.98;tail=kind==='glance'?.23:kind==='rail'?.32:.29;atk=.003;
    node=ctx.createBufferSource();node.buffer=g.contact[kind];
    if(node.playbackRate)node.playbackRate.value=pitch*(g.voice?limit(g.voice.tyre,.86,1.1):1);
  } else if (kind==='vent'||kind==='seal') {
    // A damped compressor release and collector afterfire, not a generic boost siren.
    node=ctx.createBufferSource();node.buffer=noise;
    const vent=kind==='vent', circuit=g.voice?.order;
    const [a,b,duration,loud]=circuit?.vent??[2260,620,.19,.28];
    peak=vent?loud:.37;tail=vent?duration:.073;atk=vent?.009:.004;
    shaped=ctx.createBiquadFilter();shaped.type='bandpass';shaped.Q.value=vent?.92:.86;
    shaped.frequency.setValueAtTime((vent?a:circuit?g.voice.body*1.27:380)*pitch,start);
    shaped.frequency.exponentialRampToValueAtTime((vent?b:circuit?Math.max(90,g.voice.body*.41):125)*pitch,start+tail);
    node.connect(shaped);
  } else if (kind==='shift' || kind==='lift' || kind==='boost') {
    const options = kind==='shift' ? [425,.13,.060,.004] :
                    kind==='lift' ? [610,.084,.105,.007] : [505,.20,.196,.017];
    [f,peak,tail,atk]=options;
    node=ctx.createBufferSource();node.buffer=noise;
    shaped=ctx.createBiquadFilter();shaped.type=kind==='boost'?'lowpass':'bandpass';
    shaped.frequency.value=(f+90*amount)*pitch;shaped.Q.value=kind==='boost'?.58:kind==='lift'?.72:.83;
    node.connect(shaped);
  } else {
    [f,peak,tail,atk]=[kind==='bump'?78:kind==='pulse'?102:650,kind==='bump'?.44:kind==='pulse'?.085:.040,kind==='bump'?.18:kind==='pulse'?.085:.115,.009];
    node=ctx.createOscillator();node.type=kind==='tone'?'sine':'triangle';
    node.frequency.setValueAtTime(f*pitch,start);
    if(kind!=='tone')node.frequency.exponentialRampToValueAtTime(Math.max(23,f*.43*pitch),start+tail);
  }
  const env=ctx.createGain(),level=Math.max(.0001,peak*amount);
  env.gain.value=.00001;env.gain.setValueAtTime(.00001,start);
  env.gain.linearRampToValueAtTime(level,start+atk);
  // The contact buffer already contains damped panel modes. Give the
  // first rebound and a few cycles of the low body knock room to sound.
  if(Object.hasOwn(g.contact,kind))env.gain.linearRampToValueAtTime(.53*level,start+tail*.34);
  if(kind==='bump')env.gain.linearRampToValueAtTime(.37*level,start+.046);
  env.gain.exponentialRampToValueAtTime(.00001,start+tail);
  (shaped || node).connect(env);
  if(side&&typeof ctx.createStereoPanner==='function'){
    panned=ctx.createStereoPanner();panned.pan.value=limit(side,-1,1)*.73;env.connect(panned);panned.connect(master);
  }else env.connect(master);
  g.transients.set(node,env.gain);
  node.onended=()=>{g.transients.delete(node);node.disconnect();if(shaped)shaped.disconnect();if(panned)panned.disconnect();env.disconnect();};
  if(shaped)node.start(start,(((start*.723)%1)+1)*.38);else node.start(start);
  node.stop(start+tail+.02);
}

export function createAudio({model,cylinders=12,turbo=false,arcade=false,recorded=false,recordedMix='foundation',engineBank,weather='clear',low=false,reflectionSurface=null,nativeSound=true,build,performance}={}) {
  const configured=build||performance?workshopSoundProfile(model,build,performance):null;
  const tuning=configured?.modified?configured:null;
  const engineModelId=tuning?.donorId??model;
  const voice=Object.hasOwn(FLEET_VOICES,engineModelId)?FLEET_VOICES[engineModelId]:null;
  if(voice){cylinders=voice.n;turbo=tuning?tuning.induction!=='na':voice.turbo>0;}
  // Legacy callers can still use the separate synthetic profiles explicitly.
  // The recorded path will instead stay quiet if its packaged PCM is missing.
  const recordProfile=!tuning&&recorded&&(!voice||engineBank)?validateRecordedProfile(engineBank):null;
  const soundBank=tuning?.bank??(nativeSound&&recorded&&voice&&!engineBank&&Object.hasOwn(BANKS,model)?BANKS[model]:null);
  const baseline=recordedMix==='baseline', refined=!!recordProfile&&!baseline;
  const arcadeLimiter=recordProfile?.arcadeRedline??MURCIELAGO_PCM.arcadeRedline;
  const bankSize=(voice?voice.n:[6,8,10,12].includes(cylinders)?cylinders:12)/2;
  let graph=null, muted=false, paused=false, block=false, timer=null;
  let rpm=tuning?.idle??900, load=0, lastGear=null, releaseArmed=false, prevImpact=0, nextHit=0, nextShift=0, nextLift=0,downBlip=0,spool=0;
  let boostLatch=false,boostBed=0,nextBoost=0,release=0,shiftBlink=0,boostAttack=0,pedalEnvelope=0;
  let view='chase', nextLimit=0, wasShifting=false, needsFrame=false;
  let lastHitSeverity=0,lastHitAt=-10;
  const cueAt=Object.create(null);
  // setTargetAtTime continues until complete. Don't queue thousands of identical
  // Web Audio automation points when idling on the grid or sustaining a note.
  const scheduled=new WeakMap(),gripOut={};
  const glide=(param,value,tau=.055)=>{
    const was=scheduled.get(param);if(was!=null&&Math.abs(value-was)<=Math.max(.000015,Math.abs(value)*.00007))return;
    scheduled.set(param,value);param.setTargetAtTime(value,graph.ctx.currentTime,tau);
  };
  // Resuming can mean the very same corner, a stationary grid, or entirely
  // different telemetry after driving muted. Settle old loop levels and pitch
  // faster than the master fades in, only on that first live frame.
  const catchUp=(param,value,tau=.055)=>glide(param,value,Math.min(tau,.004));
  function interrupt(){
    if(graph){
      if(lastGear!==null)needsFrame=true;
      graph.traction?.clear();graph.raceSound?.clear();graph.native?.clearEvents();
      const now=graph.ctx.currentTime;
      for(const [node,envelope] of graph.transients){
        fade(envelope,0,now,.006);
        node.stop(now+.045);
      }
      graph.transients.clear();
    }
    lastGear=null;releaseArmed=boostLatch=wasShifting=false;
    prevImpact=downBlip=spool=boostBed=release=shiftBlink=boostAttack=pedalEnvelope=0;
    lastHitSeverity=0;lastHitAt=-10;nextHit=nextShift=nextLift=nextBoost=nextLimit=0;
  }
  const stopTimer=()=>{if(timer!==null){clearTimeout(timer);timer=null;}};
  const syncMaster=()=>{
    if (!graph) return;
    fade(graph.master.gain,muted||paused||needsFrame?0:MASTER*(arcade?.82:1),graph.ctx.currentTime,.018);
  };
  const resume=()=>{if(graph && graph.ctx.state==='suspended' && typeof graph.ctx.resume==='function') {
    try { return Promise.resolve(graph.ctx.resume()).then(()=>true,()=>false); } catch { return Promise.resolve(false); }
  } return Promise.resolve(!!graph);};
  function hit(details) {
    const g=graph;
    if(!g||paused||muted||g.ctx.state==='closed')return false;
    const t=g.ctx.currentTime;
    const severity=limit(finite(typeof details==='number'?details:details?.severity),0,1);
    // A light glancing contact must never mask a heavier hit a moment later;
    // duplicates from the fixed-step and render-step hooks are still gated.
    const escalates=t-lastHitAt>.038&&severity>=Math.max(.32,lastHitSeverity+.23,1.65*lastHitSeverity);
    if(severity<.055||(t<nextHit&&!escalates))return false;
    const side=limit(finite(details?.side),-1,1), material=details?.material;
    const kind=material==='stone'||material==='wall'||material==='rock'||material==='building'?'stone':
      material==='car'?'body':details?.glancing===true||severity<.21?'glance':material==='rail'||material==='pole'?'rail':'body';
    const size=Math.pow(severity,.67);
    const pitch=.92+.15*Math.sin(t*418.33)+.17*severity;
    nextHit=t+(kind==='glance'?.16:.23);lastHitAt=t;lastHitSeverity=severity;
    transient(g,kind,.24+.83*size,0,pitch,side);
    const thud=kind==='glance'?.078+.20*size:kind==='rail'?.15+.67*size:.22+.89*size;
    transient(g,'bump',thud,.006,.93+.17*size,side*.65);
    // Clear the exhaust's transient mask very briefly. Does not alter the
    // pitch or the gearbox envelope, and always ramps back to base.
    if(severity>.24){
      const d=g.hitDuck.gain;
      d.cancelScheduledValues(t);d.setValueAtTime(1,t);
      d.linearRampToValueAtTime(1-.37*size,t+.012);
      d.linearRampToValueAtTime(1,t+.17);
    }
    return true;
  }
  return {
    start() {
      stopTimer();
      if (!graph) {
        const C=globalThis.AudioContext||globalThis.webkitAudioContext;
        if(!C || block)return Promise.resolve(false);
        let c;
        try { try{c=new C({latencyHint:'interactive'});}catch{c=new C();}
          graph=makeGraph(c,bankSize,arcade&&!recordProfile,recordProfile,baseline,voice,
            !tuning&&recorded&&!recordProfile,weather==='rain'||weather==='dynamic',low,soundBank,tuning);
          // Engine swaps carry their own combustion bank. The contact patch
          // and wheel-arch tone belong to the receiving chassis.
          if(graph.native)graph.traction=mountRoadFoley(c,graph.master,{weather,voice:FLEET_VOICES[model]??voice,low});
        } catch { block=true; if(c && typeof c.close==='function') Promise.resolve(c.close()).catch(()=>{}); return Promise.resolve(false); }
      }
      syncMaster();
      if(recordProfile)void graph.samples.start();
      const g=graph;
      const startFallback=()=>{
        if(graph!==g||tuning)return;
        void g.fleetSamples?.start();
        void g.captures?.start();
        if(g.native)glide(g.legacyEngine.gain,1,.05);
      };
      if(!g.native)startFallback();
      else if(!muted&&g.native.status==='unloaded'){
        void g.native.start().then(status=>{
          if(graph!==g)return;
          if(status==='unavailable')startFallback();
          if(status==='ready'){
            // The packed Sound clips are already resident. Remove the silent
            // emergency oscillators from the audio render thread.
            for(const source of g.legacySources.splice(0)){
              source.stop();
              source.disconnect();
            }
            g.legacyEngine.disconnect();
          }
        });
      }
      return paused ? Promise.resolve(true) : resume();
    },
    update(d={},dt=1/60,pickup,rivals) {
      if(!graph||paused||muted||!d||graph.ctx.state==='closed')return;
      const time=graph.ctx.currentTime, s=Math.abs(finite(d.speed)), h=limit(finite(dt,1/60),.001,.12);
      const sourceRpm=limit(finite(d.rpm,tuning?.idle??900),600,tuning?11050:9500), throttle=limit(finite(d.throttle),0,1);
      const tach=limit(finite(d.redline,tuning?.redline??8600),4000,12000);
      const targetRpm=voice?sourceRpm:arcade?limit(850+(sourceRpm-850)*((arcadeLimiter-850)/(tach-850)),700,9200):sourceRpm;
      const gear=gearNumber(d.gear);
      const grass=limit(finite(d.grassRatio,d.surface==='grass'?1:0),0,1);
      const shoulder=limit(Math.max(finite(d.shoulderRatio,d.surface==='gravel'||d.surface==='grass'?1:0),finite(d.roadGravelRatio)),grass,1);
      const rough=Math.min(1,Math.max(shoulder-.32*grass,finite(d.roadRoughness)*.50)),boost=d.boostActive===false?0:limit(finite(d.boostAmount),0,1);
      const slip=limit(Math.abs(finite(d.slip)),0,1),impact=limit(finite(d.impact),0,1);
      const slide=needsFrame?catchUp:glide;
      if(needsFrame){
        rpm=targetRpm;load=pedalEnvelope=throttle;prevImpact=impact;
        spool=limit(finite(d.boostPressure),0,1);boostBed=boost;boostLatch=boost>.18;
        needsFrame=false;syncMaster();
      }
      const front=d.airborne?0:limit(finite(d.frontScrub),0,1),rear=d.airborne?0:limit(finite(d.rearScrub,slip),0,1);
      const g=graph;
      const nativeReady=g.native?.status==='ready';
      const useLegacy=!tuning&&(!g.native||g.native.status==='unavailable');
      const orders=g.orders;
      const listener=ENGINE_LISTENERS[view];
      const frontMounted=tuning?.frontMounted??!orders?.rear;
      const nose=view==='hood'&&orders&&frontMounted;
      const exhaust=orders?listener.exhaust:1;
      const induction=orders?(nose?listener.intake*1.20:listener.intake):1;
      const mechanics=orders?(nose?listener.mechanics*1.17:listener.mechanics):1;
      const brake=limit(finite(d.brake),0,1);
      const gearChanged=lastGear!==null&&lastGear>0&&gear>0&&gear!==lastGear&&s>4&&time>=nextShift;
      const interrupted=orders&&Boolean(d.shifting)&&finite(d.shiftDirection)!==0;
      const shiftStarted=interrupted&&!wasShifting&&lastGear!==null&&gear>0&&s>4&&time>=nextShift;
      wasShifting=Boolean(interrupted);
      const shiftLength=tuning?.shiftDuration??voice?.shift;
      const blowOff=tuning?.vent??voice?.bov??0;
      if(gearChanged||shiftStarted){
        const cut=g.engineCut.gain,dn=shiftStarted?d.shiftDirection<0:gear<lastGear;
        cut.cancelScheduledValues(time);cut.setValueAtTime(1,time);
        if(voice){
          const len=shiftLength*(dn?.78:1);
          cut.linearRampToValueAtTime(dn ? .68 : (tuning?.gearbox.cutFloor??.24),time+len*.11);
          cut.linearRampToValueAtTime(dn?.82:.46,time+len*.49);cut.linearRampToValueAtTime(1,time+len);
          if(nativeReady){
            g.native.event(dn?'down':'up',(.30+.35*load)*exhaust*(tuning?.gearbox.eventLevel??1),.004,tuning?.gearbox.rate);
            if(!dn&&spool>.30&&blowOff>0)g.native.event('vent',.25*spool*blowOff*induction,.020);
          }else if(useLegacy){
            transient(g,'shift',(.21+.34*load)*(dn?.76:1)*exhaust,len*.12,voice.tyre);
            const mechanicalShift=voice.shift>.17?1:.29;
            g.captures?.shift(mechanicalShift*(.34+.49*load),view==='hood');
            if(!dn&&spool>.30&&voice.bov>.2)transient(g,'vent',.45*spool*voice.bov*induction,.013,1.02);
          }
        }else if(!refined){
          cut.linearRampToValueAtTime(dn?.58:.30,time+.013);
          cut.linearRampToValueAtTime(.72,time+.078);cut.linearRampToValueAtTime(1,time+.145);
          transient(g,'shift',(recorded?.26:.42)+.42*Math.max(throttle,load),.010);
        }else if(dn){
          // A brief unloading leaves room for the recorded engine rev match.
          cut.linearRampToValueAtTime(.68,time+.012);cut.linearRampToValueAtTime(1,time+.083);
        }else{
          cut.linearRampToValueAtTime(.21,time+.016);cut.linearRampToValueAtTime(.43,time+.065);
          cut.linearRampToValueAtTime(1,time+.158);
          transient(g,'shift',.20+.29*Math.max(throttle,load),.016);
        }
        if(dn)downBlip=.64+.16*brake;
        shiftBlink=shiftLength??(refined?.14:0); nextShift=time+(tuning?Math.max(.14,tuning.shiftDuration+.035):.22);
      }
      lastGear=gear;
      if(throttle>(orders ? .56 : .66))releaseArmed=true;
      if(throttle<.20 && releaseArmed) {
        releaseArmed=false;
        if(rpm>2850 && s>7 && time>nextLift && time>nextShift-.15) {
          if(nativeReady){
            g.native.event('lift',(.15+.48*load)*up(2200,5400,rpm)*exhaust,.008);
            if(spool>.18&&blowOff>0)g.native.event('vent',.43*spool*blowOff*induction,.018);
          }else if(voice&&useLegacy){
            if(spool>.18&&voice.bov>0){
              transient(g,'vent',(.17+.83*spool)*voice.bov*induction,0,.85+.18*spool);
              const capturedVent=voice.bov*up(.22,.86,spool)*induction;
              if(capturedVent>.018)g.captures?.release(.48*capturedVent,view==='hood');
            }
            // The exhaust only has enough energy for afterfire after a loaded
            // high-speed lift. It follows the throttle event, with a quiet tail.
            if(voice.crack>.06){
              const energy=voice.crack*up(2850,voice.red*.79,rpm)*(.32+.51*load)*exhaust;
              if(energy>.035)transient(g,'seal',energy,.025,voice.tyre);
              if(energy>.42)transient(g,'seal',.26*energy,.091,.86*voice.tyre);
            }
          }else if(refined)release=Math.max(release,.86);
          else if(!recorded&&!tuning){transient(g,'lift',.55+.40*up(2800,7400,rpm),0,turbo?1.8:1);transient(g,'pulse',arcade?.56:.42,.030);}
          nextLift=time+.54;
        }
      }
      if(impact>.055&&impact>prevImpact+.04)hit({severity:impact,material:d.impactMaterial,side:-Math.sign(finite(d.lateral))*.8});
      prevImpact=impact;
      if(!g.raceSound&&(rivals?.length||d.railContact)){
        g.raceSound=mountRaceSound(g.ctx,g.hitDuck,g.noise,g.aggregate.buffer,glide,{low,voice,native:g.native});
      }
      g.raceSound?.update(d,rivals,view);
      if(boost>.18&&!boostLatch&&s>2){
        boostLatch=true;
        if(time>=nextBoost){
          boostAttack=1;
          if(!refined&&g.traction?.status!=='ready')transient(g,'boost',.66+.24*boost);
          nextBoost=time+.31;
        }
      } else if(boost<.075)boostLatch=false;
      boostBed+=(boost-boostBed)*(-Math.expm1(-h/(boost>boostBed?.078:refined?.115:.14)));
      // Use a short one-pole on throttle/RPM to remove simulation-step grit;
      // sub-frame gain ramps are scheduled on the audio clock, not wall clock.
      const targetLoad=Math.max(throttle,downBlip);
      if(g.recordedBark){
        // New torque opens the exhaust briefly, then the loop settles. Opening
        // boost at WOT still has one recognizable onset, not a constant hiss.
        const tip=limit((targetLoad-pedalEnvelope)*2.75,0,1);
        const accent=up(1600,4700,rpm)*(.119*tip+.28*boostAttack);
        slide(g.recordedBark.gain,accent,accent>.035?.016:.036);
        pedalEnvelope+=(targetLoad-pedalEnvelope)*(-Math.expm1(-h/.18));
        boostAttack*=Math.exp(-h/.12);
      }
      const releaseGoal=refined?up(.08,.88,load)*(1-up(.04,.36,throttle)):0;
      rpm+=(targetRpm-rpm)*(-Math.expm1(-h/(refined&&shiftBlink>0?.026:targetRpm<rpm?.046:.038)));
      const pedalTau=refined?(downBlip>load?.020:targetLoad>load?.059:.047):
        orders?(downBlip>load?.023:targetLoad>load?.046:.056):(downBlip>load?.033:.076);
      load+=(targetLoad-load)*(-Math.expm1(-h/pedalTau));
      release+=(releaseGoal-release)*(-Math.expm1(-h/(releaseGoal>release?.031:.142)));
      downBlip*=Math.exp(-h/(refined?.077:.085));shiftBlink=Math.max(0,shiftBlink-h);
      const r=up(voice?voice.idle*1.12:1050,voice?voice.red:bankSize===3?6850:8300,rpm), rolling=up(.4,14,s), speedNorm=limit(s/88,0,1.35);
      if(turbo){
        const belt=tuning?.induction==='supercharger';
        const target=orders&&Number.isFinite(d.boostPressure)?limit(d.boostPressure,0,1):
          load*up(belt?1000:1900,belt?3350:5350,rpm);
        const inertia=belt ? .035 : orders&&Number.isFinite(d.boostPressure) ? .042 : (voice?.lag??.29);
        const decay=belt ? .054 : orders ? .105 : .12;
        spool+=(target-spool)*(-Math.expm1(-h/(target>spool?inertia:decay)));
      }
      const engineBrake=orders&&gear!==0?rolling*(1-up(.07,.41,throttle))*(1-downBlip)*
        up((tuning?.idle??voice.idle)*1.50,(tuning?.redline??voice.red)*.73,rpm):0;
      if(nativeReady){
        const injection=d.boostActive&&!d.boostLocked&&!d.airborne?Math.min(boost,boostBed)*(d.shifting?.58:1):0;
        g.native.update({rpm,redline:tach,load,engineBrake,boostPressure:spool,injection,frontMounted,view,
          pose:d,ground:low?null:reflectionSurface,stagedTurboRpm:tuning?tuning.stagedTurboRpm:orders.stagedTurboRpm},slide);
      }
      if(useLegacy){
        const protoVolume=arcade?.032+.132*r+load*(.145+.313*r):.027+.105*r+load*(.105+.245*r);
        const staticCutoff=arcade?660+1450*r+(930+2900*r)*load:590+1620*r+(810+2850*r)*load;
        // At idle all cylinders share the same small fluctuations. No fake phase
        // drift between banks at speed; high-RPM firing frequency stays coherent.
        const lope=(1-up(1020,2300,rpm))*(1-rolling)*(.61*Math.sin(time*5.6)+.39*Math.sin(time*8.87));
        const firingCycle=(rpm+19*lope)/120;
        if(g.fleetSamples){
          const coverage=g.fleetSamples.update(firingCycle*voice.n,slide);
          const sampleLevel=voice.familyTexture ? .21+.53*load : .07+.38*load;
          slide(g.micGain.gain,coverage*sampleLevel*exhaust,.045);
          slide(g.micFilter.frequency,1150+1540*load+350*listener.focus,.078);
        }
        const pressure=orders?up(.055,.74,load):1;
        const volume=voice?protoVolume*voice.scale*exhaust*(.83+.17*pressure+.13*engineBrake):protoVolume;
        const cutoff=voice?staticCutoff*(.51+voice.head/69)*
          (.79+.21*pressure+listener.focus*.32-.19*orders.reverse*engineBrake):staticCutoff;
        // Close to the real limiter, briefly skip combustion in the currently
        // engaged gear. Shifting and coasting never trigger the limiter sound.
        if(orders&&sourceRpm>=tach*.997&&throttle>.88&&gear>0&&!d.shifting&&time>nextShift&&time>=nextLimit){
          const cut=g.combustion.gain, period=limit(9/firingCycle,.075,.155);
          cut.setValueAtTime(1,time);
          cut.linearRampToValueAtTime(.32,time+.008);
          cut.linearRampToValueAtTime(.53,time+period*.29);
          cut.linearRampToValueAtTime(1,time+period*.53);
          nextLimit=time+period;
        }
        if(g.turboAir){
          const [a]=orders.vent;
          // The Chiron opens a second pair of turbines around 3800 rpm. Their
          // flow broadens the noise band, with no sudden torque or volume step.
          const second=orders.stagedTurboRpm?up(orders.stagedTurboRpm-330,orders.stagedTurboRpm+260,rpm)*spool:0;
          slide(g.turboAir.frequency,a*(.66+.33*spool+.18*second),.091);
          slide(g.turboAir.Q,.77-.22*second,.091);
          slide(g.turboAirGain.gain,induction*voice.turbo*(.058+.027*second)*spool**1.6,.076);
        }
        // The cross-plane AMG keeps its unequal bank cadence.
        // Small changes in the pressure envelope disperse a sustained low-mid
        // whine while adding no oscillator, filter or running source.
        const pulse=orders?.flow.sweepPulse?
          orders.flow.sweepPulse*up(1900,3700,rpm)*(1-up(5900,7100,rpm))*(.22+.78*pressure):0;
        for(let i=0;i<g.banks.length;i++){
          const b=g.banks[i];slide(b.f,firingCycle,.024);slide(b.fc,cutoff*(i?1.04:.96),.065);
          const idleRattle=orders?Math.sin(time*(orders.flow.flutter+i*.63))*(1-r)*.032:0;
          const uneven=pulse?pulse*(.58*Math.sin(time*(44.7+i*3.9))+.42*Math.sin(time*(67.3+i*7.3))):0;
          slide(b.v,volume*(1+.07*lope+idleRattle+uneven)*(i?.97:1),pulse ? .023 : .055);
          if(orders){
            slide(b.formant,voice.pres*(.22+.78*pressure)+2.4*listener.focus,.092);
            slide(b.body,voice.bark*(.68+.32*pressure)+orders.reverse*engineBrake*2.50,.078);
            if(b.variation)slide(b.variation,volume*(1.5+4.5*pressure)*(.52+.48*(1-r)),.065);
            if(b.pan)slide(b.pan,(i?1:-1)*listener.pan+(view==='quarter'?.16:0),.132);
          }
        }
        if(g.crank){
          const crankOrder=orders?.crank.cycleOrder??(bankSize===3?2:4);
          slide(g.crank.frequency,crankOrder*firingCycle,.042);
          // Transaxle mesh under torque; straight-cut reversing whine rises with wheel speed.
          slide(g.gearMesh.frequency,gear<0?140+66*s:164+11.2*s,.072);
          slide(g.gearGain.gain,mechanics*(gear<0?up(.55,6,s)*(.022+.017*load):up(24,70,s)*(.002+.005*load+.003*engineBrake)));
          slide(g.crankGain.gain,orders?mechanics*orders.crank.gain*(.012+voice.bass*(.26+.83*load+.22*engineBrake)*(.89+.11*r)):arcade?.016+.024*r+.072*load*(1-.24*r)+.032*boostBed:.012+.025*r+.042*load*(1-.38*r));
          slide(g.intakeBp.frequency,voice?voice.throat*(.52+.83*r)+185*spool:290+1310*r+240*spool,.09);
          slide(g.intakeGain.gain,induction*(load*load*(.022+.075*r)+(orders ? .039 : .064)*spool)*(voice?.intake??1),.07);
          if(orders){
            slide(g.crankBody.frequency,voice.body*(.91+.24*load),.083);
            const flow=orders.flow, flutter=1+.11*Math.sin(time*flow.flutter)+.075*Math.sin(time*flow.flutter*2.29);
            slide(g.textureBand.frequency,flow.center*(.76+.44*r+.23*pressure-.12*engineBrake),.086);
            slide(g.textureLevel.gain,g.textureMix*flutter*(mechanics*flow.idle*(.64+.36*engineBrake)+
              induction*flow.power*pressure*(.33+.67*r)),.065);
            slide(g.intakeLp.frequency,660+voice.throat*(.46+.67*pressure+.18*r),.091);
          }
        }
        // Keep vehicle telemetry and non-engine foley outside the voice mount.
        // A recorded bank has no cylinder oscillators, including while loading.
        g.samples?.update({rpm:firingCycle*120,rpmFraction:r,load,boost:boostBed,release,
          shift:!!d.shifting||shiftBlink>0},slide);
        if(g.collector){
          slide(g.collector.frequency,240+430*r+112*load,.06);
          slide(g.collectorGain.gain,.086+.12*r+.21*load+.085*boostBed,.074);
        }
      }else if(nativeReady&&sourceRpm>=tach*.997&&throttle>.88&&gear>0&&!d.shifting&&time>nextShift&&time>=nextLimit){
        const cut=g.engineCut.gain;
        cut.setValueAtTime(1,time);
        cut.linearRampToValueAtTime(.54,time+.012);
        cut.linearRampToValueAtTime(1,time+.065);
        nextLimit=time+.105;
      }
      if(g.wetGain){
        // Shape the existing weather bed with the same four contact samples
        // as the visible wake. The roof rain remains while the car is airborne.
        const dynamic=weather==='dynamic';
        const rain=dynamic?finite(d.precipitation,0):1;
        const residual=dynamic?finite(d.wetness,0):1;
        const film=limit(finite(pickup,.32*residual),0,1);
        const loose=limit(Math.max(shoulder,grass),0,1);
        const water=Number.isFinite(pickup)?up(.015,.30,film)*(.83+.54*up(.20,.86,film))*(1-.52*loose):residual;
        const cabin=view==='cockpit';
        const spray=d.airborne?0:(.105*speedNorm+.035*rolling)*water;
        slide(g.wetFilter.frequency,(1360+1550*speedNorm+510*film-710*loose)*(cabin?.61:1),.09);
        slide(g.wetGain.gain,(cabin?.013:.022)*rain+spray*(cabin?.56:1),d.airborne?.035:.083);
      }
      // Aerodynamic pressure persists in a jump. Glass damps the high end
      // more than the low-frequency buffeting around the cab and mirrors.
      const road=orders?listener.road:1,cabin=view==='cockpit';
      const airSpeed=Math.min(1.08,s/75),rush=up(25,72,s),crossflow=up(1,11,Math.abs(finite(d.sideSpeed)));
      slide(g.airHp.frequency,(93+86*rush)*(cabin?.64:1),.14);
      slide(g.air.frequency,(590+1520*airSpeed+780*rush+260*crossflow)*(cabin?.45:1),.12);
      slide(g.airGain.gain,.269*airSpeed**1.86*(1+.24*crossflow)*(cabin?.61:view==='low'?1.10:1),.127);
      // The tread atlas carries individual grains, skids and water. Below
      // that, shape the existing unsprung broadband resonance by real load
      // on the verge, road roughness and the measured gutter cut.
      const groove=d.gutterContact?up(.003,.066,finite(d.gutterDepth)):0;
      const corrugation=limit(finite(d.roadRoughness)-.055,0,1);
      const rumble=1+limit(finite(d.suspensionTravel)*11,-.23,.23);
      const rollingGain=(.026+speedNorm*.054)*(1+rough*1.65+.46*corrugation+1.12*groove)*(1-.39*grass);
      slide(g.roll.frequency,(285+260*speedNorm)*(1-rough)+(210+110*rolling)*rough-68*grass-70*groove,.071);
      slide(g.roll.Q,.50+.46*grass+1.09*groove,.061);
      slide(g.rollGain.gain,d.airborne?0:road*rolling*(rollingGain*rumble+.046*rear),d.airborne?.035:groove?.024:.076);
      g.traction?.update(d,pickup,view,road);
      if(g.traction?.status==='ready'){
        // Retire the fallback oscillators once, after crossfading their tails.
        if(g.fallbackTyres.length){
          for(const node of [g.aggregateGain,g.scrubGain,g.squealGain,g.boostGain])slide(node.gain,0,.031);
          for(const source of g.fallbackTyres.splice(0))source.stop(time+.24);
        }
        return;
      }
      const grip=gripFoley(d,weather,gripOut);
      slide(g.aggregateGain.gain,grip.pebbles,.060);if(g.aggregate.playbackRate)slide(g.aggregate.playbackRate,grip.pebblePitch,.095);
      // Scrubbing the front on entry sounds airy; a stepped-out rear builds a
      // more tonal howl. Both die away on the soft shoulder rather than abruptly
      // switching from asphalt to gravel at the centre of the car.
      const scuff=d.airborne?0:Math.max(.60*front,up(.13,.93,slip))*up(2.0,11,s);
      const howl=up(.15,.91,rear)*up(3,12,s);
      slide(g.scrub.frequency,(570+760*front+255*howl+410*grip.front)*(voice?.tyre??1),.07);
      slide(g.scrubGain.gain,Math.max(scuff*(.226-.105*rough),.126*grip.front),.055);
      slide(g.squeal.frequency,(535+305*howl+80*front+95*speedNorm-135*grip.rear)*(voice?.tyre??1),.050);
      slide(g.squealGain.gain,((.039-.030*rough)*howl*howl+.038*grip.rear)*(voice?.tyreHowl??1),.060);
      slide(g.boostGain.gain,(refined?.008:.033)*boostBed*(.72+.28*rolling),.090);
    },
    setView(next) {
      if(Object.hasOwn(ENGINE_LISTENERS,next))view=next;
    },
    hit,
    get tractionStatus(){return graph?.traction?.status??'unloaded';},
    get recordingStatus(){return graph?.native?.status??graph?.fleetSamples?.status??graph?.samples?.status??(soundBank||recordProfile||recorded&&voice?.sample?'unloaded':'disabled');},
    get engineStatus(){return soundBank?`native-${graph?graph.native?.status??'unavailable':'unloaded'}`:'legacy';},
    get engineModel(){return voice?.label??'legacy';},
    get engineDonorId(){return voice?engineModelId:null;},
    mute(value) {
      const m=!!value;if(muted===m)return;muted=m;
      if(m)interrupt();
      syncMaster();
    },
    pause(value) {
      const p=!!value;if(paused===p)return;paused=p;
      if(p)interrupt();
      stopTimer();syncMaster();
      if(!graph)return;
      if(paused){
        const ctx=graph.ctx;
        timer=setTimeout(()=>{timer=null;
          if(paused && graph?.ctx===ctx && ctx.state==='running' && typeof ctx.suspend==='function') {
            try{Promise.resolve(ctx.suspend()).catch(()=>{});}catch{}
          }
        },180);
      } else void resume();
    },
    cue(type) {
      if(!graph||paused||muted)return;
      const t=graph.ctx.currentTime;
      const k=String(type).toLowerCase(), id=k==='check'?'checkpoint':k;
      if((cueAt[id]??-1)>t)return;cueAt[id]=t+.09;
      if(id==='countdown'||id==='count'||id==='tick')transient(graph,'tone',.62,0,.82);
      if(id==='go'||id==='start') {transient(graph,'tone',.80,0,1.24);transient(graph,'tone',.47,.11,1.56);}
      if(id==='checkpoint'||id==='lap') {transient(graph,'tone',.48,0,.99);transient(graph,'tone',.45,.079,1.25);}
      if(id==='skill')transient(graph,'tone',.16,0,1.13);
      if(id==='skill-bank'){transient(graph,'tone',.28,0,1.32);transient(graph,'tone',.22,.07,1.59);}
      if(id==='finish'||id==='best'||id==='win'){[1,1.25,1.5,2].forEach((p,i)=>transient(graph,'tone',i===3?.70:.47,i*.092,p));}
      if(id==='reset'||id==='respawn'){
        interrupt();
      }
    },
    dispose() {
      stopTimer();
      if(!graph)return;
      const g=graph;graph=null;g.raceSound?.dispose();g.traction?.dispose();g.native?.dispose();g.fleetSamples?.dispose();g.samples?.dispose();g.captures?.dispose();
      for(const n of [...g.held,...g.legacySources]){try{n.stop?.();n.disconnect();}catch{}}
      if(g.recordedBark){g.recordedOut.disconnect();g.recordedBark.disconnect();g.recordedColour.disconnect();}
      g.master.disconnect();g.limiter.disconnect();
      try{if(g.ctx.close)Promise.resolve(g.ctx.close()).catch(()=>{});}catch{}
      interrupt();needsFrame=false;rpm=tuning?.idle??900;load=0;
      for(const k of Object.keys(cueAt))delete cueAt[k];
    }
  };
}
