// Check the physical firing templates and the active R8 capture bank.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {FLEET_VOICES,modelBankWave} from '../../assets/audio/fleet-voice.mjs';
import {MURCIELAGO_PCM,parseEnginePCM,validateRecordedProfile} from '../../assets/audio/recorded-engine.mjs';
import {R8_CAPTURE} from '../../assets/audio/captures/r8-engine.mjs';

const ids=['930','svj','f40','gt3','chiron','r8','amggt','gtr'];
assert.deepEqual(Object.keys(FLEET_VOICES).sort(),ids.sort());
function crossed(slots,n){
  return [...slots].sort((a,b)=>a-b).map((x,i,a)=>(a[(i+1)%a.length]-x+n)%n);
}
for(const [id,voice] of Object.entries(FLEET_VOICES)){
  const slots=voice.slots.flat().sort((a,b)=>a-b);
  assert.equal(slots.length,voice.n);
  assert.ok(slots.every((x,i)=>x===i));
  assert.ok(voice.red>2*voice.idle&&voice.shift>0&&voice.shift<.3);
  assert.ok(voice.tyre>0&&voice.tyreHowl>0);
  const fake={createPeriodicWave:(a,b,o)=>({a,b,o})};
  const bank=modelBankWave(fake,voice,0);
  assert.ok(bank.o.disableNormalization);
  assert.equal(bank.a[0],0);
  assert.ok(bank.a.every(Number.isFinite)&&bank.b.every(Number.isFinite));
  if(id==='f40')assert.ok(crossed(voice.slots[0],voice.n).every(x=>x===2));
  if(id==='amggt')assert.ok(new Set(crossed(voice.slots[0],voice.n)).size>=3);
  if(id==='svj'){
    assert.equal(voice.sample.url,MURCIELAGO_PCM.url,'SVJ uses the approved same-manufacturer V12 texture');
    assert.deepEqual(voice.sample.anchors,MURCIELAGO_PCM.anchors.slice(2));
    assert.equal(voice.lowSample.anchors.length,2,'low quality uses fewer live loop players');
    assert.equal(validateRecordedProfile(voice.sample).pulsesPerRev,voice.n/2);
    continue;
  }
  if(id!=='r8'){
    assert.equal(voice.sample,undefined,'this model has no licensed engine recording');
    continue;
  }
  const b=modelBankWave(fake,voice,1), phase=wave=>Math.atan2(wave.b[5],wave.a[5]);
  const offset=(phase(b)-phase(bank)+2*Math.PI)%(2*Math.PI);
  assert.ok(Math.abs(offset-.75*Math.PI)<.22,'common-pin V10 alternates 54°/90° instead of firing evenly');
  assert.equal(voice.sample,R8_CAPTURE);
}
const profile=validateRecordedProfile(R8_CAPTURE);
assert.equal(profile.pulsesPerRev,FLEET_VOICES.r8.n/2);
const bytes=await readFile(new URL(profile.url));
const loops=parseEnginePCM(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),profile,false);
assert.equal(loops.length,4);
assert.ok(bytes.length<55*1024);
let maxRel=0;
for(const [i,[hz,start,length]] of profile.anchors.entries()){
  const before=profile.anchors[i-1], wave=loops[i].wave;
  const cycles=hz*length/profile.sampleRate;
  assert.ok(Math.abs(cycles-Math.round(cycles))<.0001);
  assert.equal(start,before?before[1]+before[2]:0);
  const steps=[];let mean=0,square=0;
  for(let j=0;j<wave.length;j++){
    mean+=wave[j];square+=wave[j]*wave[j];
    if(j)steps.push(Math.abs(wave[j]-wave[j-1]));
  }
  steps.sort((a,b)=>a-b);
  const rel=Math.abs(wave[0]-wave.at(-1))/(steps[Math.floor(steps.length*.99)]+1e-8);
  maxRel=Math.max(maxRel,rel);
  assert.ok(Math.abs(mean/wave.length)<1e-4&&Math.sqrt(square/wave.length)>.06,'centered PCM and no silent loop');
  assert.ok(rel<1.65,'no seam discontinuity outlier');
}
console.log(JSON.stringify({models:ids.length,sourceLoops:loops.length,newPCMBytes:bytes.length,maxWrapStepVs99thPercentile:maxRel}));
