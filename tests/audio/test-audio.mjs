// Offline contract test: no device, permission, browser or downloads involved.
import assert from 'node:assert/strict';
import {createAudio} from '../../src/presentation/audio.mjs';
import {performanceFor} from '../../src/workshop/performance.mjs';
import {BANKS} from '../../assets/audio/sound/banks.mjs';
const observations={ctx:0}, finite=x=>Number.isFinite(x);
class Param{
 constructor(v=0){this.v=v;this.events=[]}
 get value(){return this.v} set value(v){assert.ok(finite(v));this.v=v}
 e(op,n,t,c){assert.ok(finite(n)&&finite(t)&&t>=0);if(c!=null)assert.ok(finite(c)&&c>0);this.events.push({op,n,t,c});this.v=n}
 setValueAtTime(n,t){this.e('set',n,t)}
 setTargetAtTime(n,t,tc){this.e('target',n,t,tc)}
 exponentialRampToValueAtTime(n,t){assert.ok(n>0);this.e('exp',n,t)}
 linearRampToValueAtTime(n,t){this.e('lin',n,t)}
 cancelScheduledValues(t){assert.ok(finite(t))}
 cancelAndHoldAtTime(t){assert.ok(finite(t))}
}
class Node{
 constructor(ctx,kind){this.ctx=ctx;this.kind=kind;this.links=[];ctx.nodes.push(this)}
 connect(to){assert.ok(to);this.links.push(to);return to}disconnect(){this.links=[]}
 setPeriodicWave(p){this.wave=p}
 start(t=0,off=0){assert.ok(!this.started);assert.ok(finite(t)&&finite(off)&&off>=0);this.started=true}
 stop(t=0){assert.ok(this.started);assert.ok(finite(t));this.stopped=true;if(this.onended)this.onended()}
}
class Context{
 constructor(){observations.ctx++;observations.c=this;this.sampleRate=32000;this.currentTime=0;this.state='suspended';this.nodes=[];this.destination=new Node(this,'destination')}
 n(k,ps=[]){let n=new Node(this,k);for(const p of ps)n[p]=new Param();return n}
 createGain(){return this.n('gain',['gain'])}
 createBiquadFilter(){return this.n('filter',['frequency','Q','gain'])}
 createDynamicsCompressor(){return this.n('limiter',['threshold','knee','ratio','attack','release'])}
 createStereoPanner(){return this.n('pan',['pan'])}
 createBufferSource(){return this.n('source')}
 createBuffer(k,l,r){const list=Array.from({length:k},()=>new Float32Array(l));return {getChannelData:i=>list[i],sampleRate:r}}
 createOscillator(){return this.n('osc',['frequency','detune'])}
 createPeriodicWave(re,im){assert.equal(re.length,im.length);assert.ok(re.every(finite)&&im.every(finite));return {re,im}}
 resume(){this.state='running';return Promise.resolve()}
 suspend(){this.state='suspended';return Promise.resolve()}
 close(){this.state='closed';return Promise.resolve()}
}
const params=(ctx,p)=>ctx.nodes.map(n=>n[p]).filter(Boolean);
const d={rpm:950,gear:1,speed:0,throttle:0,slip:0,impact:0,surface:'asphalt'};
const a=createAudio();
assert.equal(await a.start(),false,'no Web Audio must not stop gameplay');
globalThis.AudioContext=Context;
a.update(d,.016); a.cue('finish');a.mute(true);a.pause(true);a.pause(false);
assert.equal(observations.ctx,0,'no context without explicit start');
assert.equal(await a.start(),true);const c=observations.c;
const master=c.nodes.find(n=>n.links.some(x=>x.kind==='limiter')&&n.kind==='gain');
assert.equal(master.gain.value,0,'pre-start saved mute respected');
a.mute(false); await a.start();assert.ok(master.gain.value>0 && master.gain.value<.75);assert.equal(observations.ctx,1);
const sources=()=>c.nodes.filter(n=>(n.kind==='source'||n.kind==='osc')&&n.started);
const base=sources().length;
assert.ok(base>=9&&base<=15);
const bank=sources().filter(n=>n.wave?.re?.length===93);assert.equal(bank.length,2);
const step=(m={})=>{c.currentTime+=1/60;a.update({...d,...m},1/60)};
step();const idleLevels=params(c,'gain').map(p=>p.value);
assert.ok(bank.every(n=>n.frequency.value>7&&n.frequency.value<8.1));
for(let i=0;i<90;i++)step({rpm:7200,speed:44,gear:3,throttle:1,slip:.85});
assert.ok(bank.every(n=>Math.abs(n.frequency.value-60)<.01),'7200rpm = 60 four-stroke cycles/s');
assert.ok(params(c,'gain').some((p,i)=>p.value-idleLevels[i]>.15),'load audible above idle');
const beforeShift=sources().length;step({gear:4,rpm:5900,speed:44,throttle:1});
assert.ok(sources().length>beforeShift,'gear change creates transient');
for(let i=0;i<35;i++)step({gear:4,rpm:6100,speed:43,throttle:1});
const beforeLift=sources().length;step({gear:4,rpm:6100,speed:43,throttle:0});
assert.ok(sources().length>beforeLift,'throttle lift at speed audible');
const beforeHit=sources().length;step({gear:4,speed:38,impact:.8});
assert.equal(sources().length-beforeHit,2,'impact = short bass/filtered noise pair');
for(let i=0;i<80;i++)step({gear:4,speed:38,impact:.8});
assert.equal(sources().length-beforeHit,2,'persistent impact not repeated each frame');
const beforeCue=sources().length;a.cue('finish');a.cue('finish');
assert.equal(sources().length-beforeCue,4,'finish motif/cooldown');
const beforeMuted=sources().length;a.mute(true);step({gear:5,speed:43,impact:.9});a.cue('checkpoint');
assert.equal(master.gain.value,0);assert.equal(sources().length,beforeMuted);a.mute(false);
step({gear:-1,speed:-3,surface:'grass'});step({gear:'R',speed:-10,surface:'gravel'});step({gear:'N',speed:NaN,rpm:Infinity,slip:Infinity});a.update(null,NaN);
const t=bank[0].frequency.events.length;a.pause(true);step({rpm:5500});assert.equal(bank[0].frequency.events.length,t);
await new Promise(r=>setTimeout(r,204));assert.equal(c.state,'suspended','paused tab suspends audio after anti-click fade');
a.pause(false);assert.equal(c.state,'running');
a.dispose();assert.equal(c.state,'closed');
console.log('Audio passed: gesture-only init; stereo V12 banks order/rpm & load; upshift/lift; impact dedup; result cue; mute, suspend/resume & disposal; invalid and reverse state.');
const dry=createAudio({model:'gt3',arcade:true,weather:'clear'});await dry.start();const dryCtx=observations.c;
const wet=createAudio({model:'gt3',arcade:true,weather:'rain'});await wet.start();const wetCtx=observations.c;
const drySource=dryCtx.nodes.filter(n=>n.kind==='source'&&n.started).length,wetSource=wetCtx.nodes.filter(n=>n.kind==='source'&&n.started).length;
assert.equal(wetSource,drySource+1,'only rainy conditions add one dedicated spray ambience');
const wetNode=wetCtx.nodes.find(n=>n.kind==='filter'&&n.frequency.value===1700);assert(wetNode);
for(let i=0;i<90;i++){wetCtx.currentTime+=.016;wet.update({...d,speed:44,rpm:4000,throttle:.7,roadGravelRatio:.5},.016);}
assert.ok(wetNode.frequency.value>1800);assert.ok(wetNode.links[0].gain.value>.08,'spray layer grows with speed');
function wheelWash(view,water,loose=0,airborne=false){
 wet.setView(view);
 for(let i=0;i<30;i++){
  wetCtx.currentTime+=.016;
  wet.update({...d,speed:28,rpm:3500,throttle:.5,roadGravelRatio:loose,airborne},.016,water);
 }
 return [wetNode.links[0].gain.value,wetNode.frequency.value];
}
const puddle=wheelWash('chase',.95),damp=wheelWash('chase',.17),cabin=wheelWash('cockpit',.95);
assert.ok(puddle[0]>damp[0]&&puddle[1]>damp[1]);
assert.ok(puddle[0]>cabin[0]&&puddle[1]>cabin[1]);
assert.ok(puddle[0]>wheelWash('chase',.95,1)[0]);
assert.equal(wheelWash('chase',.95,0,true)[0],wheelWash('chase',0)[0]);
dry.dispose();wet.dispose();console.log('Weather sound: dedicated speed-linked wet road spray and no dry extra source PASS');

const f40=createAudio({model:'f40',arcade:true});
await f40.start();
const fleet=observations.c;
const standardNodeCount=fleet.nodes.length;
const pressure=fleet.nodes.filter(n=>n.wave?.re?.length===113);
assert.equal(pressure.length,2,'one phase-matched oscillator per bank supplies all engine pressure');
const drive={...d,gear:3,speed:42,rpm:7000,redline:7750,throttle:1,boostPressure:.86};
const run=(telemetry,frames=1)=>{
  for(let i=0;i<frames;i++){fleet.currentTime+=1/60;f40.update(telemetry,1/60);}
};
run(drive,55);
const exhaustCutoff=pressure[0].links[0].links[0].links[0].frequency;
const exhaustStages=fleet.nodes.filter(n=>n.kind==='pan');
assert.equal(exhaustStages.length,2);
const chaseSpread=exhaustStages[1].pan.value-exhaustStages[0].pan.value;
f40.setView('hood');run(drive,18);
assert.ok(exhaustStages[1].pan.value-exhaustStages[0].pan.value<chaseSpread);
const loadedBandwidth=exhaustCutoff.value;
run({...drive,throttle:0,boostPressure:0},33);
assert.ok(exhaustCutoff.value<loadedBandwidth*.55,'overrun changes the pressure spectrum at constant RPM');
assert.ok(pressure.every(n=>Math.abs(n.frequency.value-drive.rpm/120)<.01),'both banks use the true firing cycle');
assert.ok(pressure.every(n=>n.frequency.value===pressure[0].frequency.value),'the two oscillators track the same clock');
run({...drive,rpm:7800},20);
const controlled=fleet.nodes.filter(n=>n.gain?.events.some(e=>e.op==='lin'&&e.n===.32));
assert.equal(controlled.length,1,'only the combustion circuit cuts at the redline');
f40.dispose();
const economy=createAudio({model:'f40',arcade:true,low:true});
await economy.start();
const economyGraph=observations.c;
assert.ok(economyGraph.nodes.length+5<=standardNodeCount,
  'low quality omits the collector and audio-rate texture branches');
assert.equal(economyGraph.nodes.filter(n=>n.wave?.re?.length===113).length,2,'low quality keeps both engine banks');
economy.dispose();
console.log('Fleet audio: rpm-locked power and overrun, hood perspective, redline combustion cut, lower-cost graph PASS');


// Upgraded cars use the selected donor bank even when the rendered car is
// still the host. A naturally aspirated donor only borrows the packaged
// compressor layer when an induction kit supplies the pressure signal.
class SampleContext extends Context {
 createBufferSource(){return this.n('source',['playbackRate']);}
 async decodeAudioData(){
  const sampleRate=12000,length=sampleRate*24;
  const data=new Float32Array(length).fill(.075);
  return {sampleRate,length,duration:length/sampleRate,numberOfChannels:1,getChannelData:()=>data};
 }
}

const originalFetch=globalThis.fetch;
globalThis.AudioContext=SampleContext;
const urls=[];
let available=true;
globalThis.fetch=async url=>{
 urls.push(url);
 return {ok:available,arrayBuffer:async()=>new ArrayBuffer(1)};
};
const donorSetup={engine:'r8',gearbox:'race',exhaust:'race'};
const readAudio=async build=>{
 const performance=performanceFor('f40',build);
 const audio=createAudio({model:'f40',recorded:true,arcade:true,build,performance});
 const fetches=urls.length;
 audio.update(d);
 assert.equal(urls.length,fetches,'A saved build never prefetches sound');
 await audio.start();
 for(let i=0;i<6&&audio.recordingStatus==='loading';i++)await new Promise(resolve=>setImmediate(resolve));
 return {audio,ctx:observations.c,performance,fetched:urls.slice(fetches)};
};
try{
 const swapped=await readAudio(donorSetup);
 assert.equal(swapped.audio.engineDonorId,'r8');
 assert.equal(swapped.audio.engineStatus,'native-ready');
 assert.deepEqual(swapped.fetched,[BANKS.r8.url]);
 assert.equal(swapped.ctx.nodes.filter(n=>n.kind==='osc').length,2,'Only tire foley has oscillators');
 const track={rpm:6000,redline:swapped.performance.redline,throttle:1,gear:2,speed:38,surface:'asphalt'};
 for(let i=0;i<60;i++){swapped.ctx.currentTime+=1/60;swapped.audio.update(track);}
 const now=swapped.ctx.currentTime+=1/60;
 swapped.audio.update({...track,gear:3,shifting:true,shiftDirection:1});
 const cut=swapped.ctx.nodes.find(n=>n.gain?.events.some(e=>e.op==='lin'&&e.n===.43));
 assert.ok(cut,'The upgraded gearbox uses its own cut envelope');
 assert.ok(Math.abs(cut.gain.events.at(-1).t-now-swapped.performance.shiftDuration)<1e-8);
 const event=swapped.ctx.nodes.filter(n=>n.kind==='source'&&n.loop!==true).at(-1);
 assert.equal(event.playbackRate.value,1.29);
 swapped.audio.dispose();

 const turboKit=await readAudio({...donorSetup,intake:'turbo'});
 const beltKit=await readAudio({...donorSetup,intake:'supercharger'});
 for(const tested of [turboKit,beltKit]){
  assert.equal(tested.audio.engineStatus,'native-ready');
  assert.deepEqual(tested.fetched,[BANKS.r8.url,BANKS.f40.url]);
  const t={...track,boostPressure:.94};
  for(let i=0;i<60;i++){tested.ctx.currentTime+=1/60;tested.audio.update(t);}
  tested.ctx.currentTime+=1/60;
  tested.audio.update({...t,throttle:0});
 }
 const shotCount=ctx=>ctx.nodes.filter(n=>n.kind==='source'&&n.loop!==true).length;
 assert.equal(shotCount(turboKit.ctx),shotCount(beltKit.ctx)+1,'Only the turbo kit vents on a loaded lift');
 turboKit.audio.dispose();
 beltKit.audio.dispose();

 available=false;
 const missing=await readAudio(donorSetup);
 assert.equal(missing.audio.engineStatus,'native-unavailable');
 assert.equal(missing.ctx.nodes.filter(n=>n.kind==='osc').length,2,'Unavailable donor bank never produces a substitute engine');
 missing.audio.dispose();
}finally{
 globalThis.AudioContext=Context;
 globalThis.fetch=originalFetch;
}
console.log('Workshop audio: exact donor, lazy shared compressor, measured gearbox cut and no synthetic engine fallback PASS');
