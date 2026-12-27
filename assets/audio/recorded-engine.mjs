// Playback for a co-located PCM bank. No oscillator, generative audio, browser
// storage, or network other than fetching the selected asset alongside the app.
// Frequencies identify pitch anchors in the supplied waveform, not speed or load.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const unit=v=>clamp(v,0,1);
const smooth=x=>{x=unit(x);return x*x*(3-2*x);};
const TAU=2*Math.PI;
const referenceRpm=920;
export const MURCIELAGO_PCM=Object.freeze({
  url:new URL('./murcielago-v12-loops.wav',import.meta.url).href,
  sampleRate:24000,pulsesPerRev:6,arcadeRedline:8730,
  anchors:Object.freeze([[119.28,60,4829],[144.88,5009,7951],[256.69,13080,1122],
    [478.67,14322,3610],[700.56,18052,3700]].map(Object.freeze))
});

export function validateRecordedProfile(p=MURCIELAGO_PCM){
  if(p===MURCIELAGO_PCM)return p;
  if(!p||!(typeof p.url==='string'||p.url instanceof URL)||!String(p.url).trim()||
    !Number.isInteger(p.sampleRate)||p.sampleRate<8000||p.sampleRate>96000||
    !Number.isFinite(p.pulsesPerRev)||p.pulsesPerRev<1||p.pulsesPerRev>12||
    !Array.isArray(p.anchors)||p.anchors.length<2||p.anchors.length>10)throw new TypeError('Invalid engine PCM profile');
  const packageRoot=new URL('./',import.meta.url), url=new URL(p.url,packageRoot);
  if(url.origin!==packageRoot.origin||url.protocol!==packageRoot.protocol||!url.pathname.startsWith(packageRoot.pathname))
    throw new TypeError('Engine PCM must be packaged alongside the game');
  let low=16,stop=0;
  const anchors=p.anchors.map(a=>{
    if(!Array.isArray(a)||a.length!==3)throw new TypeError('Invalid engine loop row');
    const [hz,start,len]=a;
    if(!Number.isFinite(hz)||hz<=low||hz>2400||!Number.isInteger(start)||start<stop||
      !Number.isInteger(len)||len<Math.max(p.sampleRate*.024,p.sampleRate*3/hz)||
      start+len>p.sampleRate*24)throw new TypeError('Invalid engine loop range');
    low=hz;stop=start+len;return Object.freeze([hz,start,len]);
  });
  return Object.freeze({url:url.href,sampleRate:p.sampleRate,pulsesPerRev:p.pulsesPerRev,
    arcadeRedline:clamp(Number.isFinite(p.arcadeRedline)?p.arcadeRedline:8730,4000,12000),anchors:Object.freeze(anchors)});
}

// Walk RIFF chunks instead of assuming any metadata choices in the encoder.
// Only use PCM16, mono at the profile's declared sample rate. Wrong response,
// truncation and invalid loop spans fail closed, not into a synthesized engine.
export function parseEnginePCM(bytes,profile,phaseLock=true){
  const {sampleRate:sr,anchors}=profile;
  const v=new DataView(bytes);
  if(v.byteLength<44||v.getUint32(0)!==0x52494646||v.getUint32(8)!==0x57415645)
    throw new Error('Not a RIFF PCM file');
  const end=v.getUint32(4,true)+8;
  if(end>v.byteLength)throw new Error('Incomplete engine WAV');
  let header=0,data=0,length=0;
  for(let i=12;i+8<=end;){
    const size=v.getUint32(i+4,true),n=i+8,tag=v.getUint32(i);
    if(n+size>end)throw new Error('Incomplete PCM chunk');
    if(tag===0x666d7420&&size>=16)header=n;
    if(tag===0x64617461){data=n;length=size;}
    i=n+size+(size&1);
  }
  if(!header||!data||v.getUint16(header,true)!==1||v.getUint16(header+2,true)!==1||
     v.getUint32(header+4,true)!==sr||v.getUint16(header+12,true)!==2||
     v.getUint16(header+14,true)!==16||length%2||length/2>sr*24)
     throw new Error('Unexpected PCM encoding');
  return anchors.map(([key,start,n])=>{
    if((start+n)*2>length)throw new Error('Engine loop exceeds PCM data');
    const wave=new Float32Array(n);
    for(let i=0;i<n;i++)wave[i]=v.getInt16(data+(start+i)*2,true)/32768;
    const cycles=Math.max(1,Math.round(key*n/sr));
    const hz=cycles*sr/n, exact=Math.abs(key-hz)<=.008*key;
    if(!phaseLock||!exact)return {hz:key,wave};
    // Built-in loop endpoints are cut at integer firing cycles. Key all clips
    // from the same measured pulse phase, so their pitch never slowly walks
    // out of sync at a sustained RPM or creates very slow beat drops.
    let real=0,imag=0,sum=0;
    const step=TAU*cycles/n;
    for(let j=0;j<n;j++){
      real+=wave[j]*Math.cos(step*j);imag-=wave[j]*Math.sin(step*j);sum+=wave[j]*wave[j];
    }
    const coherence=2*Math.hypot(real,imag)/(Math.sqrt(sum/n)*n+1e-8);
    const offset=coherence>.055?Math.round((((-Math.atan2(imag,real)-Math.PI/2)/step)%n+n)%n)%n:0;
    const rotated=new Float32Array(n);
    rotated.set(wave.subarray(offset));rotated.set(wave.subarray(0,offset),n-offset);
    return {hz,wave:rotated};
  });
}

export function mountRecordedEngine(ctx,to,profile,{baseline=false}={}){
  const filter=(type,f,q)=>{const b=ctx.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;return b;};
  const body=filter('peaking',350,.74), low=filter('lowpass',4000,.63);
  body.gain.value=1.7;
  const mid=baseline?null:filter('peaking',1120,.71);
  const high=baseline?null:filter('highpass',37,.66);
  if(mid){mid.gain.value=-1.1;low.connect(mid);mid.connect(body);body.connect(high);high.connect(to);}
  else{low.connect(body);body.connect(to);}
  const nodes=[];
  let status='unloaded',sources=[],disposed=false,request;
  async function start(){
    if(status!=='unloaded')return;
    status='loading';
    try{
      request=new AbortController();
      const response=await fetch(profile.url,{signal:request.signal});
      if(!response.ok)throw new Error('Engine PCM was not found');
      const bytes=await response.arrayBuffer();
      if(disposed||ctx.state==='closed')return;
      const parts=parseEnginePCM(bytes,profile,!baseline);
      const now=ctx.currentTime;
      sources=parts.map(({hz,wave})=>{
        const node=ctx.createBufferSource(),buf=ctx.createBuffer(1,wave.length,profile.sampleRate),amp=ctx.createGain();
        buf.getChannelData(0).set(wave);node.buffer=buf;node.loop=true;node.loopStart=0;node.loopEnd=wave.length/profile.sampleRate;
        // Positive frequencies are common Web Audio playbackRate values; even
        // inactive layers run the common clock to keep later overlaps coherent.
        if(!baseline)node.playbackRate.value=(referenceRpm*profile.pulsesPerRev/60)/hz;
        amp.gain.value=0;node.connect(amp);amp.connect(low);nodes.push([node,amp]);node.start(now);
        return {hz,gain:amp.gain,rate:node.playbackRate};
      });
      status='ready';
    }catch{
      stopSources();
      if(!disposed)status='unavailable';
    }
  }
  function stopSources(){
    for(const [node,amp] of nodes){try{node.stop();}catch{}node.disconnect();amp.disconnect();}
    nodes.length=0;sources=[];
  }
  return {
    start,
    update({rpm,rpmFraction,load,boost,release,shift},slide){
      if(status!=='ready')return;
      const {pulsesPerRev:p}=profile;
      const hz=Math.max(baseline?76:(760*p)/60,rpm*p/60),r=rpmFraction;
      let hi=sources.findIndex(n=>n.hz>=hz);if(hi<0)hi=sources.length-1;
      const lo=Math.max(0,hi-1);
      const x=lo!==hi?smooth(Math.log(hz/sources[lo].hz)/Math.log(sources[hi].hz/sources[lo].hz)):0;
      const a=Math.sqrt(1-x),b=Math.sqrt(x);
      const open=baseline?load:Math.pow(load,.86);
      const gain=baseline
        ?.11+.17*r+(.63+.82*r)*load+.057*boost
        : .097+.113*r+(.74+.73*r)*open +.024*boost;
      const compensation=baseline?1:1/Math.sqrt(1+.53*a*b);
      for(let i=0;i<sources.length;i++){
        const n=sources[i],w=i===lo?a:i===hi?b:0;
        // Even faded-out clips keep the same target firing clock. Clamping
        // those voices to a nearer speed incurs phase jumps when they return.
        slide(n.rate,baseline?clamp(hz/n.hz,.42,2.55):clamp(hz/n.hz,.018,16),shift?.018:.026);
        slide(n.gain,gain*w*compensation,baseline?.035:release>.12?.024:.027);
      }
      if(baseline)slide(low.frequency,620+2450*r+3050*load,.063);
      else{
        // Closing the pedal brings the microphone back behind the closed
        // exhaust without a canned pop. The same raw sample stays running.
        slide(low.frequency,680+870*r+open*(1480+2820*r)-214*release,.042);
        slide(body.frequency,260+126*r,.062);
        slide(body.gain,1.10+2.0*open+.32*boost-1.15*release,.044);
        slide(mid.frequency,1000+414*r,.051);
        slide(mid.gain, -.88-1.52*release+2.0*open,.047);
      }
    },
    dispose(){
      disposed=true;request?.abort();status='disposed';stopSources();body.disconnect();low.disconnect();mid?.disconnect();high?.disconnect();
    },
    get status(){return status;}
  };
}
