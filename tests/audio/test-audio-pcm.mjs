// Optional *test-only* offline render, not a browser or runtime dependency.
// Install web-audio-engine@0.13.4 in a temporary directory and pass its absolute package path:
// node test-audio-pcm.mjs /tmp/coast-audio-qa/node_modules/web-audio-engine
// The package's compressor is a pass-through. Headroom here does not depend on limiting.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {createAudio} from '../../src/presentation/audio.mjs';
const require=createRequire(import.meta.url);
const {RenderingAudioContext}=require(process.argv[2] || 'web-audio-engine');
let ctx;
globalThis.AudioContext=class extends RenderingAudioContext{
 constructor(){super({sampleRate:44100,numberOfChannels:2,blockSize:128});ctx=this}
};
const audio=createAudio();assert.equal(await audio.start(),true);
const d={rpm:950,gear:1,speed:0,throttle:0,slip:0,impact:0,surface:'asphalt'};
for(let frame=0;frame<4.3*60;frame++){
 const t=frame/60,rpm=t<1?950:t<2?1000+(t-1)*6100:t<3?7100:t<3.5?5300:2800;
 const gear=t<3?1:2,throttle=t>=1&&t<3.25?1:0;
 audio.update({...d,rpm,throttle,gear,speed:t<1?0:(t-1)*10,slip:t>=3.5?.7:0,impact:Math.abs(t-3.7)<.015?.8:0},1/60);
 if(frame===240)audio.mute(true);
 ctx.processTo((frame+1)/60);
}
const b=ctx.exportAsAudioData(),[L,R]=b.channelData;
const segment=(a,z)=>L.subarray(Math.ceil(a*b.sampleRate),Math.ceil(z*b.sampleRate));
const rms=a=>Math.sqrt(a.reduce((s,x)=>s+x*x,0)/a.length);
const peak=a=>a.reduce((p,x)=>Math.max(p,Math.abs(x)),0);
function energy(hz) {
 const samples=segment(2.60,2.85);let re=0,im=0;
 for(let i=0;i<samples.length;i++){
  const w=.5-.5*Math.cos(2*Math.PI*i/(samples.length-1)),phi=2*Math.PI*hz*i/b.sampleRate;
  re+=w*samples[i]*Math.cos(phi);im+=w*samples[i]*Math.sin(phi);
 }
 return Math.hypot(re,im);
}
const dominantHz=Array.from({length:61},(_,n)=>680+n).map(f=>[f,energy(f)]).sort((a,b)=>b[1]-a[1])[0][0];
const m={sampleRate:b.sampleRate,frames:L.length,peak:peak(L),idleRms:rms(segment(.45,.95)),loadRms:rms(segment(2.60,2.85)),muteRms:rms(segment(4.2,4.29)),stereoRms:rms(L.map((v,i)=>v-R[i])),dominantHz};
assert.ok(L.every(Number.isFinite)&&R.every(Number.isFinite));
assert.ok(m.idleRms>.0005&&m.loadRms>2*m.idleRms);
assert.ok(m.muteRms<.0008&&m.peak<.99&&m.stereoRms>.001);
assert.ok(Math.abs(710-dominantHz)<=1,'A virtual even-firing four-stroke V12 at 7100rpm should fire at 710Hz');
audio.dispose();console.log('Offline PCM:',m);
