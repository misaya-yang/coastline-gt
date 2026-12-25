// Headless DSP of the shipped sound path; external test-only dependency and
// optional compact listening sample: node test-feedback-pcm.mjs <web-audio-engine> [demo.wav]
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createAudio} from '../../src/presentation/audio.mjs';
const require=createRequire(import.meta.url);
const {RenderingAudioContext}=require(process.argv[2]||'web-audio-engine');
const rate=32000;
const wave=await readFile(new URL('../../assets/audio/murcielago-v12-loops.wav',import.meta.url));
let ctx;
globalThis.AudioContext=class extends RenderingAudioContext{constructor(){super({numberOfChannels:2,sampleRate:rate,blockSize:128});ctx=this;}};
async function render({boost=false,material='none',side=1,missing=false,escalate=false,demo=false}={}){
 globalThis.fetch=async url=>{assert.ok(String(url).endsWith('/assets/audio/murcielago-v12-loops.wav'));return missing?new Response(null,{status:404}):new Response(wave);};
 const audio=createAudio({cylinders:12,arcade:true,recorded:true});assert.ok(await audio.start());
 for(let i=0;i<10&&audio.recordingStatus==='loading';i++)await new Promise(r=>setImmediate(r));
 assert.equal(audio.recordingStatus,missing?'unavailable':'ready');
 const events=[],ticks=demo?405:164;
 for(let i=0;i<ticks;i++){
  if(i===60&&material!=='none'){
   events.push(audio.hit({material:escalate?'rail':material,severity:escalate?.115:.73,side}));
   events.push(audio.hit({material,severity:escalate?.115:.73,side})); // same fixed/render tick
  }
  if(escalate&&i===64)events.push(audio.hit({material:'wall',severity:.80,side}));
  if(escalate&&i===65)events.push(audio.hit({material:'wall',severity:.80,side}));
  if(demo){const t=i/60;
   const boostActive=t>=2.40&&t<3.42,slip=Math.sin(Math.max(0,Math.min(1,(t-4.16)/.90))*Math.PI);
   let rpm=t<.5?900:t<2.65?1200+(t-.5)*2550:t<3.04?6650:t<4.68?4500+(t-3.04)*510:Math.max(1400,5100-(t-4.68)*1520);
   audio.update({rpm,redline:6650,speed:t<.50?0:Math.min(35,(t-.5)*15),gear:t<3.04?1:2,
    throttle:t>=.5&&t<4.1?.90:.06,surface:'asphalt',shifting:t>=3.04&&t<3.16,boostActive,boostAmount:boostActive?.94:0,slip,rearScrub:slip},1/60);
   if(i===322)audio.hit({material:'rail',severity:.21,side:1});
   if(i===326)audio.hit({material:'wall',severity:.81,side:1});
  }else{
   const on=boost&&i>=60&&i<124;
   audio.update({rpm:5200,redline:8300,speed:38,gear:3,throttle:.87,boostActive:on,boostAmount:on?1:0,surface:'asphalt'},1/60);
  }
  ctx.processTo((i+1)/60);
 }
 const data=ctx.exportAsAudioData().channelData;audio.dispose();return {data,events};
}
const signal=(a,b,k)=>a.data[k].map((v,i)=>v-b.data[k][i]);
const rms=(arr,a,b)=>{let s=0,i=Math.floor(a*rate),j=Math.floor(b*rate);for(let n=i;n<j;n++)s+=arr[n]*arr[n];return Math.sqrt(s/(j-i));};
const db=v=>20*Math.log10(v);
const peak=a=>a.reduce((p,v)=>Math.max(p,Math.abs(v)),0);
const scale=v=>+v.toFixed(3);
const regular=await render(),boost=await render({boost:true}),silentBank=await render({missing:true}),noWavBoost=await render({boost:true,missing:true});
const delta=signal(boost,regular,0),air=signal(noWavBoost,silentBank,0);
const boostOnset=rms(delta,1.035,1.14),withoutWav=rms(air,1.035,1.14),hold=rms(delta,1.62,1.96);
assert.ok(boostOnset>.008&&boostOnset>hold*2.5,'short attack followed by quiet sustain');
assert.ok(withoutWav<boostOnset*.12,'take out the exhaust recording and the boost onset collapses');
assert.ok(rms(delta,.45,.95)<.0000001&&rms(delta,2.52,2.71)<.00045,'effect is absent before/after activation');
const differences=new Map();
for(const m of ['rail','wall','car']){
 const v=await render({material:m}),l=signal(v,regular,0),r=signal(v,regular,1);
 assert.deepEqual(v.events,[true,false],'no duplicate impulse');
 assert.ok(rms(r,1,1.14)>.022&&peak(v.data[1])<.9);
 differences.set(m,{r,l});
}
const eq=await render({material:'rail',side:-1});
const rightHit=differences.get('rail'),leftHit=signal(eq,regular,0);
assert.ok(rms(rightHit.r,1.0,1.13)>rms(rightHit.l,1.0,1.13)*1.12&&rms(leftHit,1.0,1.13)>rms(rightHit.l,1.0,1.13)*1.12,'impact follows stereo contact side');
const gap=(a,b)=>rms(a.map((v,i)=>v-b[i]),1.0,1.15);
const distinct=[];
for(const [x,y] of [['rail','wall'],['wall','car'],['car','rail']]){
 const a=differences.get(x).r,b=differences.get(y).r,dist=gap(a,b)/rms(a,1.0,1.15);
 assert.ok(dist>.12,'distinct impact signatures '+x+'/'+y);distinct.push([x,y,scale(dist)]);
}
const burst=await render({escalate:true,material:'wall'});assert.deepEqual(burst.events,[true,false,true,false],'heavy impact after first brush not masked by cooldown');
const report={sampleRate:rate,boostOnsetOverHoldDb:scale(db(boostOnset/hold)),boostOnsetWithoutEngineVsNormalDb:scale(db(withoutWav/boostOnset)),
 heavyHitAfterGlanceMs:67,matchedMaterialPairs:distinct,rawOutputPeak:scale(Math.max(peak(burst.data[0]),peak(boost.data[0]),peak(burst.data[1])))};
if(process.argv[3]){
 const {data:[l,r]}=await render({demo:true});const n=l.length,b=Buffer.alloc(44+4*n);
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(2,22);
 b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*4,28);b.writeUInt16LE(4,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*4,40);
 for(let i=0;i<n;i++){b.writeInt16LE(Math.round(Math.max(-1,Math.min(1,l[i]))*32767),44+4*i);b.writeInt16LE(Math.round(Math.max(-1,Math.min(1,r[i]))*32767),46+4*i);}
 await writeFile(process.argv[3],b);
}
console.log(JSON.stringify(report));
