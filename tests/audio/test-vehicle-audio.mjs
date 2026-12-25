// Pure offline QA, with optional WAV export of the same telemetry through both
// engines. Test-only dependency: web-audio-engine@0.13.4 installed elsewhere.
// node test-vehicle-audio.mjs /tmp/audio-qa/node_modules/web-audio-engine /tmp/comparison
import {createRequire} from 'node:module';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {createAudio} from '../../src/presentation/audio.mjs';
import {MURCIELAGO_PCM,parseEnginePCM,validateRecordedProfile} from '../../assets/audio/recorded-engine.mjs';
import {duration,chapters,sampleDrive,sampleHz} from './test-vehicle-audio-inputs.mjs';
const require=createRequire(import.meta.url);
const {RenderingAudioContext}=require(process.argv[2]||'web-audio-engine');
const asset=new URL(MURCIELAGO_PCM.url);
const source=await readFile(asset);
const path=process.argv[3];
const unpack=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length);
const rounds=Math.ceil(duration*sampleHz);
const near=(x,y,e=1e-5)=>Math.abs(x-y)<=e;

const plain=parseEnginePCM(unpack(source),MURCIELAGO_PCM,false);
const locked=parseEnginePCM(unpack(source),MURCIELAGO_PCM);
assert.equal(plain.length,5);
for(let i=0;i<plain.length;i++){
 const a=plain[i].wave,b=locked[i].wave;
 assert.equal(a.length,b.length);
 const find=Array.from(a).concat(Array.from(a)).join(',');
 assert.ok(find.includes(Array.from(b).join(',')),'loop phase alignment only rotates original recording');
}
assert.throws(()=>parseEnginePCM(unpack(source.subarray(0,-37)),MURCIELAGO_PCM),/Incomplete/);
assert.throws(()=>validateRecordedProfile({...MURCIELAGO_PCM,url:'https://example.com/third-party.wav'}),/alongside/);
assert.throws(()=>validateRecordedProfile({...MURCIELAGO_PCM,anchors:[[130,7,890],[140,50,800]]}),/range/);
assert.throws(()=>validateRecordedProfile({...MURCIELAGO_PCM,anchors:[[130,7,800],[120,900,800]]}),/range/);
assert.equal(validateRecordedProfile({...MURCIELAGO_PCM}).url,MURCIELAGO_PCM.url);
// A RIFF file may have a padded metadata chunk before data.
const withNote=Buffer.concat([source.subarray(0,36),Buffer.from([0x4a,0x55,0x4e,0x4b,3,0,0,0,4,2,9,0]),source.subarray(36)]);
withNote.writeUInt32LE(withNote.length-8,4);
assert.deepEqual(parseEnginePCM(unpack(withNote),MURCIELAGO_PCM),locked);

const sr=44100, nextLoop=()=>new Promise(r=>setImmediate(r));
let ctx;
let creations=0;
globalThis.AudioContext=class extends RenderingAudioContext {
 constructor(){super({sampleRate:sr,numberOfChannels:2,blockSize:128});ctx=this;creations++;}
};
async function render({mix='foundation',missing=false,muted=false,patch}={}){
 let fetches=0;
 globalThis.fetch=async url=>{
   fetches++;assert.equal(String(url),MURCIELAGO_PCM.url);
   return missing?new Response('missing',{status:404}):new Response(source);
 };
 const voice=createAudio({recorded:true,recordedMix:mix,cylinders:12,arcade:true});
 if(muted)voice.mute(true);
 const n=creations;
 voice.update(sampleDrive(0)); assert.equal(creations,n,'no context before user gesture');
 assert.equal(voice.recordingStatus,'unloaded');
 assert.ok(await voice.start());
 assert.ok(await voice.start());
 for(let i=0;i<8&&voice.recordingStatus==='loading';i++)await nextLoop();
 assert.equal(fetches,1,'idempotent asynchronous package load');
 assert.equal(voice.recordingStatus,missing?'unavailable':'ready');
 for(let i=0;i<rounds;i++){
   const t=i/sampleHz;
   let d=sampleDrive(t);
   if(patch)d=patch(d,t);
   voice.update(d,1/sampleHz);ctx.processTo((i+1)/sampleHz);
 }
 const [left,right]=ctx.exportAsAudioData().channelData;
 voice.dispose();assert.equal(voice.recordingStatus,'unloaded');
 assert.ok(left.every(Number.isFinite)&&right.every(Number.isFinite));
 return [left,right];
}
const same=(a,b)=>a.every((v,i)=>v===b[i]);
const cut=(a,s,e)=>a.slice(Math.round(s*sr),Math.round(e*sr));
const levels=x=>{
 let peak=0,ss=0;for(let i=0;i<x.length;i++){peak=Math.max(peak,Math.abs(x[i]));ss+=x[i]*x[i];}
 return {peak,rms:Math.sqrt(ss/x.length)};
};
const delta=(a,b)=>a.map((v,i)=>v-b[i]);
const baseline=await render({mix:'baseline'}), baked=await render();
const gone=await render({missing:true}), mute=await render({muted:true});
const noBoost=await render({patch:d=>({...d,boostActive:false,boostAmount:0})});
const noGear=await render({patch:(d,t)=>t>=5.72&&t<8.20?{...d,gear:2,shifting:false}:d});
const unchanged=Array.from({length:rounds},(_,i)=>sampleDrive(i/sampleHz));
const range={idle:[.55,.95],hold:[3.05,3.64],closed:[4.04,4.40],reopen:[4.90,5.47],shift:[5.746,5.81],downshift:[7.30,7.47]};
const db=x=>+(20*Math.log10(Math.max(1e-9,x))).toFixed(2);
const rms=(aud,a,b)=>levels(cut(aud,a,b)).rms;
function table(v){return Object.fromEntries(Object.entries(range).map(([k,w])=>[k,+rms(v,...w).toFixed(5)]));}
const holdOpen=([a,b],x)=>rms(x,a,b);
const rows=Math.floor(sr/20);
function wavVariation(v,a,b){
 const dist=Math.ceil((b-a)*sr/rows);
 const rmsDb=Array.from({length:dist},(_,i)=>Math.log(rms(v,a+i*rows/sr,a+(i+1)*rows/sr)));
 const mean=rmsDb.reduce((s,x)=>s+x,0)/dist;return Math.sqrt(rmsDb.reduce((s,x)=>s+(x-mean)**2,0)/dist)*20/Math.log(10);
}
function spectrumPower(sig,a,b){
 const hop=10, m=sig.length, total=Math.floor((b-a)/hop);
 let sm=0;
 for(let k=0;k<total;k++){
  const f=(a+k*hop)*Math.PI*2/sr;
  let re=0,im=0;
  for(let i=0;i<m;i++){
   const v=sig[i]*(.5-.5*Math.cos(2*Math.PI*i/(m-1)));
   re+=v*Math.cos(f*i);im+=v*Math.sin(f*i);
  }
  sm+=re*re+im*im;
 }
 return sm;
}
const diff=delta(baked[0],noBoost[0]);
const powerRatio=(v,w)=>spectrumPower(cut(v,...w),1800,5000)/spectrumPower(cut(v,...w),95,1500);
const result={
 sameInputs:{seconds:duration,telemetryHz:sampleHz,frames:rounds},
 baselineRMS:table(baseline[0]),foundationRMS:table(baked[0]),
 peakFullMix: +Math.max(...baked.map(x=>levels(x).peak)).toFixed(4),
 closedVsOpenDbAt5900rpm:db(rms(baked[0],...range.closed)/rms(baked[0],...range.hold)),
 closedTrebleVsOpen: +(powerRatio(baked[0],range.closed)/powerRatio(baked[0],range.hold)).toFixed(4),
 steadyEnvelopeVariationDb:{
   baseline:+wavVariation(baseline[0],3.02,3.57).toFixed(3),
   foundation:+wavVariation(baked[0],3.02,3.57).toFixed(3)
 },
 shiftDifferenceDb:db(rms(delta(baked[0],noGear[0]),5.745,5.877)),
 sustainedBoostVsEngineDb:db(rms(diff,9.48,9.82)/rms(noBoost[0],9.48,9.82)),
 boostAirHighVsLow: +powerRatio(diff,[9.10,9.195]).toFixed(4)
};
console.log(JSON.stringify(result,null,2));
assert.ok(!same(baseline[0],baked[0]));
assert.ok(baked[0].length===baseline[0].length);
assert.ok(result.closedVsOpenDbAt5900rpm<-10,'load and lift distinct at the same engine speed');
assert.ok(result.closedTrebleVsOpen<.7,'closed throttle softens high end of the same recording');
assert.ok(result.peakFullMix>.21&&result.peakFullMix<.91,'headroom, with actual audio');
assert.ok(result.foundationRMS.reopen>result.foundationRMS.closed*3);
assert.ok(result.foundationRMS.shift<result.foundationRMS.hold*.72,'ignition cut audible relative to full throttle');
assert.ok(result.shiftDifferenceDb>-49,'independently verified shift; actual underlying RPM trajectory unchanged in this control');
assert.ok(result.steadyEnvelopeVariationDb.foundation<1.7,'no weak beat dropout');
assert.equal(levels(mute[0]).peak,0,'mute before first gesture');
assert.equal(levels(cut(gone[0],.50,1.0)).peak,0,'unavailable recording has no fake engine');
assert.ok(rms(gone[0],3.25,3.45)<rms(baked[0],3.25,3.45)/8,'unavailable recording leaves road, not oscillator');
assert.ok(levels(diff).peak>.002&&result.sustainedBoostVsEngineDb<-22&&result.boostAirHighVsLow<.16,'click-free low/short boost, not a sustained hiss');
assert.ok(near(rms(diff,.2,8.9),0,1e-8)&&near(rms(diff,10.36,10.44),0,.00025),'boost absent outside the intended transient');
if(path){
 const pcm=(pair,gain)=>{
   const [l,r]=pair,b=Buffer.alloc(44+4*l.length);
   b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);
   b.writeUInt16LE(1,20);b.writeUInt16LE(2,22);b.writeUInt32LE(sr,24);b.writeUInt32LE(sr*4,28);
   b.writeUInt16LE(4,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(l.length*4,40);
   for(let i=0;i<l.length;i++){
      b.writeInt16LE(Math.round(Math.max(-1,Math.min(1,l[i]*gain))*32767),44+i*4);
      b.writeInt16LE(Math.round(Math.max(-1,Math.min(1,r[i]*gain))*32767),46+i*4);
   }
   return b;
 };
 // One constant gain match over a steady loud passage, not a compressor
 // and not whole-track normalization. Event-to-event contrast stays intact.
 const gain=holdOpen(range.hold,baked[0])/holdOpen(range.hold,baseline[0]);
 await mkdir(path,{recursive:true});
 await writeFile(join(path,'A-baseline.wav'),pcm(baseline,gain));await writeFile(join(path,'B-foundation.wav'),pcm(baked,1));
 const A=baseline.map(x=>Float32Array.from(x,v=>v*gain));
 const gap=Math.round(.70*sr);
 const comparison=A.map((x,i)=>{const z=new Float32Array(2*x.length+gap);z.set(x);z.set(baked[i],x.length+gap);return z;});
 await writeFile(join(path,'A-then-B.wav'),pcm(comparison,1));
 await writeFile(join(path,'notes.json'),JSON.stringify({baselineGain:gain,timeline:chapters,moveToBSeconds:A[0].length/sr+.70,metrics:result},null,2));
 await writeFile(join(path,'inputs-60hz.json'),JSON.stringify(unchanged));
}
