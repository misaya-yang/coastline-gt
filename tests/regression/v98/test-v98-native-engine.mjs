import assert from 'node:assert/strict';
import {mountNativeEngine,prepareSlice} from '../../../assets/audio/sound/native-engine.mjs';
import {mountFleetPCM,FLEET_VOICES} from '../../../assets/audio/fleet-voice.mjs';
import {mountRecordedEngine,MURCIELAGO_PCM} from '../../../assets/audio/recorded-engine.mjs';

// DSP fixture with deterministic sample values. No generated sound assets.
class Buffer {
  constructor(channels, length, sampleRate) {
    this.length = length;
    this.sampleRate = sampleRate;
    this.duration = length / sampleRate;
    this.numberOfChannels = channels;
    this.data = Array.from({length: channels}, () => new Float32Array(length));
  }
  getChannelData(index) { return this.data[index]; }
}
const param = value => ({value});
class Node {
  constructor(){
    this.frequency=param(0);
    this.Q=param(0);
    this.gain=param(0);
    this.pan=param(0);
    this.playbackRate=param(1);
  }
  connect(dest){this.dest=dest;}
  disconnect(){this.dest=null;}
  start(when){this.started=when??0;}
  stop(){this.stopped=true;}
}
const sampleRate=12000;
const bank=new Buffer(2,sampleRate*3,sampleRate);
for(let channel=0;channel<2;channel++){
  const signal=bank.getChannelData(channel);
  for(let i=0;i<signal.length;i++){
    // Off-period cuts with deliberate gain changes near the seam.
    signal[i]=.40*Math.cos(i*.097+channel*.44)*(.77+.13*Math.sin(i*.00089))+.03;
  }
}
const sources=[];
const context={
  currentTime:2, state:'running',
  createBiquadFilter:()=>new Node(),
  createStereoPanner:()=>new Node(),
  createBuffer:(...args)=>new Buffer(...args),
  createBufferSource(){const node=new Node();sources.push(node);return node;},
  createGain:()=>new Node(),
  async decodeAudioData(){return bank;},
};
const range={start:.073,end:.677,rpm:860};
const result=prepareSlice(context,bank,range,true);
for(let ch=0;ch<2;ch++){
  const track=result.getChannelData(ch);
  const reference=bank.getChannelData(ch);
  const start=Math.round(range.start*sampleRate)+Math.floor(.040*sampleRate);
  assert.equal(track[0],reference[start]);
  assert.equal(track.at(-1),reference[start-1], 'wrap follows adjacent source samples');
}
const shot=prepareSlice(context,bank,{start:.13,end:.37},false).getChannelData(0);
assert.equal(Math.abs(shot[0]),0);
assert.equal(Math.abs(shot.at(-1)),0);
assert.throws(()=>prepareSlice(context,bank,{start:.03,end:3.2,rpm:1000},true));

const profile={
  url:'/engine',
  idle:range,low:{start:.68,end:1.06,rpm:2400},mid:{start:1.07,end:1.39,rpm:4500},
  high:{start:1.4,end:1.72,rpm:7400},coast:{start:1.76,end:2.11,rpm:4300},
  up:{start:2.12,end:2.36},down:{start:2.38,end:2.62},lift:{start:2.66,end:2.88}
};
const hooks=[];
const previous=globalThis.fetch;
const slide=(p,value)=>{p.value=value;};
const state={rpm:4200,redline:7800,load:1,engineBrake:0,boostPressure:0,view:'chase'};
try{
  globalThis.fetch=async(url,{signal})=>{
    hooks.push({url,signal});
    return {ok:true,arrayBuffer:async()=>new ArrayBuffer(1)};
  };
  const engine=mountNativeEngine(context,new Node(),new Node(),profile);
  assert.equal(engine.status,'unloaded');
  assert.equal(hooks.length,0);
  assert.equal(await engine.start(),'ready');
  assert.equal(await engine.start(),'ready');
  assert.deepEqual(hooks.map(h=>h.url),['/engine']);
  assert.equal(sources.length,5);
  assert.equal(engine.passSample.buffer,sources[2].buffer,'nearby engines may reuse only resident PCM');
  assert.equal(engine.passSample.rpm,profile.mid.rpm);
  engine.update(state,slide);
  assert.equal(sources[1].playbackRate.value,1.75);
  assert.ok(sources[2].dest.gain.value>sources[1].dest.gain.value);
  assert.equal(sources[4].dest.gain.value,0);
  const loaded=sources[2].dest.gain.value;
  const firing=sources[2].playbackRate.value;
  engine.update({...state,injection:1},slide);
  assert(sources[2].dest.gain.value>loaded*1.09,'effective injection adds combustion load');
  assert.equal(sources[2].playbackRate.value,firing,'the bottle does not fake a higher engine speed');
  engine.update({...state,load:0,engineBrake:.96},slide);
  assert.ok(sources[4].dest.gain.value>sources[2].dest.gain.value);
  assert.ok(sources[2].dest.gain.value<loaded*.35);
  assert.equal(sources[4].playbackRate.value,4200/4300);
  engine.event('up',.5,.008);
  assert.equal(sources.at(-1).started,2.008);
  assert.equal(sources.at(-1).dest.gain.value,.5);
  engine.event('vent',.5,.010);
  assert.equal(sources.length,6, 'naturally aspirated car has no compressor event');
  engine.dispose();
  assert.equal(engine.passSample,null,'car swaps release the shared sample');
  assert.ok(sources.every(node=>node.stopped && !node.dest));
  const failed=mountNativeEngine(context,new Node(),new Node(),{...profile,up:{start:2.12,end:7}});
  assert.equal(await failed.start(),'unavailable');
  assert.ok(sources.every(node=>node.stopped && !node.dest));
  failed.dispose();
  let fetchCompleted;
  globalThis.fetch=(_,{signal})=>new Promise(resolve=>{
    signal.addEventListener('abort',()=>resolve({ok:false}));
    fetchCompleted=resolve;
  });
  const pending=mountNativeEngine(context,new Node(),new Node(),profile);
  const promise=pending.start();
  assert.equal(typeof fetchCompleted,'function');
  pending.dispose();
  assert.equal(await promise,'disposed');
  for(const voice of [mountFleetPCM(context,new Node(),FLEET_VOICES.r8.sample),
                     mountRecordedEngine(context,new Node(),MURCIELAGO_PCM)]){
    let signal;
    globalThis.fetch=(_,options)=>new Promise(resolve=>{
      signal=options.signal;
      signal.addEventListener('abort',()=>resolve({ok:false}));
    });
    const loading=voice.start();
    voice.dispose();
    assert(signal?.aborted,'an outgoing car also cancels pending fallback audio');
    await loading;
    assert.equal(voice.status,'disposed');
  }
} finally {
  globalThis.fetch=previous;
}
console.log('Native Sound bank: seamless sample wrap, load and RPM response, lazy fetch, shift clock and disposal PASS');
