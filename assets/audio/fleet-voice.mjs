// Per-car sound design. Timing/layout families are physical; colors, mix, and
// shift/boost constants below are design values, not claims of dyno measurement.
import {MURCIELAGO_PCM,parseEnginePCM} from './recorded-engine.mjs';
import {ENGINE_ORDERS} from './engine-orders.mjs';
import {R8_CAPTURE} from './captures/r8-engine.mjs';
const TAU=2*Math.PI, clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
// Same manufacturer's earlier V12. Only the filtered exhaust texture is
// borrowed. The SVJ firing, throttle behaviour and intake remain its own.
const SVJ_TEXTURE=Object.freeze({...MURCIELAGO_PCM,anchors:Object.freeze(MURCIELAGO_PCM.anchors.slice(2))});
const SVJ_TEXTURE_LOW=Object.freeze({...SVJ_TEXTURE,anchors:Object.freeze(SVJ_TEXTURE.anchors.slice(0,2))});
function make(label,bankSlots,o){
 const n=bankSlots.length*2;
 return Object.freeze({label,n,slots:Object.freeze([Object.freeze(bankSlots),Object.freeze(Array.from({length:n},(_,n)=>n).filter(x=>!bankSlots.includes(x)))]), ...o});
}
// Each slot is a 720°/number-of-cylinders firing interval; summing banks keeps
// the correct firing frequency while the bank itself retains its own rhythm.
const VOICES=Object.freeze({
 '930':make('930 · old single-turbo boxer-six',[0,2,4],{red:6700,idle:880,grain:.22,head:22,edge:2.0,body:234,bark:8.4,throat:590,pres:1.0,bass:.077,intake:.84,turbo:1.00,lag:.48,bov:1.06,shift:.225,crack:.25,tyre:.92,tyreHowl:.88,scale:1.10}),
 svj:make('SVJ · naturally aspirated V12',[0,2,4,6,8,10],{red:8700,idle:950,grain:.105,head:39,edge:5.4,body:450,bark:6.1,throat:1470,pres:1.3,bass:.052,intake:1.24,turbo:0,lag:.12,bov:0,shift:.125,crack:.65,tyre:1.08,tyreHowl:1.08,scale:1.15,sample:SVJ_TEXTURE,lowSample:SVJ_TEXTURE_LOW,familyTexture:true}),
 f40:make('F40 · twin-turbo flat-plane V8',[0,2,4,6],{red:7750,idle:1000,grain:.13,head:29,edge:4.1,body:376,bark:7.5,throat:940,pres:4.5,bass:.060,intake:.92,turbo:.87,lag:.39,bov:1.20,shift:.212,crack:.85,tyre:.98,tyreHowl:.96,scale:1.16}),
 gt3:make('GT3 · individual-throttle flat-six',[0,2,4],{red:9000,idle:1000,grain:.055,head:46,edge:6.1,body:420,bark:6.2,throat:1720,pres:2.2,bass:.040,intake:1.34,turbo:0,lag:.12,bov:0,shift:.098,crack:.40,tyre:1.12,tyreHowl:1.1,scale:1.16}),
 chiron:make('Chiron · quad-turbo W16',[0,2,4,6,8,10,12,14],{red:6800,idle:820,grain:.16,head:19,edge:2.1,body:208,bark:9,throat:630,pres:.7,bass:.116,intake:.63,turbo:.67,lag:.23,bov:.63,shift:.116,crack:.10,tyre:.85,tyreHowl:.93,scale:1.13}),
 r8:make('R8 · high-register naturally aspirated V10',[0,2,4,6,8],{red:8500,idle:880,secondBankAdvance:18,grain:.115,head:42,edge:5.1,body:475,bark:5.1,throat:1240,pres:5.2,bass:.053,intake:1.15,turbo:0,lag:.12,bov:0,shift:.105,crack:.51,tyre:1.03,tyreHowl:1.01,scale:1.13,sample:R8_CAPTURE}),
 amggt:make('AMG GT · twin-turbo cross-plane V8',[0,3,5,6],{red:7000,idle:810,grain:.29,head:22,edge:2.1,body:213,bark:8.2,throat:890,pres:.9,bass:.098,intake:.82,turbo:.49,lag:.17,bov:.47,shift:.120,crack:.65,tyre:.94,tyreHowl:1.05,scale:1.19}),
 gtr:make('GT-R · twin-turbo V6',[0,2,4],{red:7100,idle:850,grain:.085,head:36,edge:3.0,body:321,bark:5.0,throat:1020,pres:2.4,bass:.058,intake:.87,turbo:1.12,lag:.25,bov:1.0,shift:.109,crack:.27,tyre:.99,tyreHowl:1.04,scale:1.13}),
});
export const FLEET_VOICES=Object.freeze(Object.fromEntries(
  Object.entries(VOICES).map(([id,voice])=>[id,Object.freeze({...voice,order:ENGINE_ORDERS[id]})])
));
// One 720° clock per bank. Load changes the colour downstream of the pulse.
export function modelBankWave(ctx,voice,b){
 const n=112, re=new Float32Array(n+1), im=new Float32Array(n+1), slots=voice.slots[b];
 const order=voice.order, width=voice.head*(order?.pressure??1);
 const returned=(order?.reflected??.13)*.63;
 // The common-pin R8 V10 alternates 54°/90° between exhaust banks.
 const bankAdvance=b*(voice.secondBankAdvance??0)/720;
 for(let h=1;h<=n;h++){
  const high=h/width,low=h/voice.edge;let c=0,s=0;
  const env=low/Math.sqrt(1+low*low)/(1+high*high);
  for(let j=0;j<slots.length;j++){
   // Model unequal path lengths and cylinder pressure without a free-running detuned oscillator.
   const tim=(.74*Math.sin((j+1)*2.31+b)+.26*Math.cos((j+2)*4.19-b))*voice.grain;
   const strength=1+voice.grain*(1.12*Math.cos(j*3.1+b)-.49*Math.sin(j*1.61+2*b));
   const a=TAU*((slots[j]+tim)/voice.n-bankAdvance)*h;
   c+=strength*Math.cos(a);s+=strength*Math.sin(a);
  }
  // Reflected pressure in a short runner/collector has a delayed lobe.
  // This skew describes its shape, while the filters place cavity modes in Hz.
  const a=TAU*h*.26/voice.n;
  const direct=1+returned*Math.cos(a), delayed=returned*Math.sin(a);
  re[h]=env*(direct*c-delayed*s)/slots.length;
  im[h]=env*(direct*s+delayed*c)/slots.length;
 }
 // A fitted Fourier pulse train has a large crest factor. Normalize once
 // ourselves so both native browsers and lightweight offline renderers see
 // equivalent calibrated pressure before the filters; never normalize per RPM.
 let peak=0;
 for(let j=0;j<1024;j++){
  const a=TAU*j/1024,c=Math.cos(a),s=Math.sin(a);let ch=1,sh=0,v=0;
  for(let h=1;h<=n;h++){const next=ch*c-sh*s;sh=sh*c+ch*s;ch=next;v+=re[h]*ch+im[h]*sh;}
  peak=Math.max(peak,Math.abs(v));
 }
 for(let h=1;h<=n;h++){re[h]*=.95/peak;im[h]*=.95/peak;}
 return ctx.createPeriodicWave(re,im,{disableNormalization:true});
}

// The recorded exhaust texture is limited to its captured range. The model
// carries the firing orders continuously and still responds when a fetch fails.
export function mountFleetPCM(ctx,output,profile){
 const {url,sampleRate,anchors}=profile;
 const smooth=t=>{const x=clamp(t,0,1);return x*x*(3-2*x);};
 let status='unloaded',disposed=false,nodes=[],request;
 async function start(){
  if(status!=='unloaded')return;
  status='loading';
  try{
   request=new AbortController();
   const response=await fetch(url,{signal:request.signal});
   if(!response.ok)throw Error('missing engine capture');
   const bytes=await response.arrayBuffer();
   if(disposed||ctx.state==='closed')return;
   const parts=parseEnginePCM(bytes,profile);
   const now=ctx.currentTime;
   for(const {hz,wave} of parts){
    const buffer=ctx.createBuffer(1,wave.length,sampleRate);
    buffer.getChannelData(0).set(wave);
    const source=ctx.createBufferSource(), level=ctx.createGain();
    source.buffer=buffer;source.loop=true;source.loopEnd=buffer.duration;
    source.playbackRate.value=anchors[0][0]/hz;
    level.gain.value=0;source.connect(level);level.connect(output);
    nodes.push({source,level,hz});
    source.start(now);
   }
   status='ready';
  }catch{
   clear();if(!disposed)status='unavailable';
  }
 }
 function update(hz,slide){
  if(status!=='ready')return 0;
  const low=nodes[0].hz, high=nodes.at(-1).hz;
  const coverage=smooth((hz/low-.78)/.22)*smooth((1.16-hz/high)/.16);
  let j=0;while(j+1<nodes.length&&hz>=nodes[j+1].hz)j++;
  const a=nodes[j], b=nodes[j+1];
  const f=b?smooth(Math.log(Math.max(hz,a.hz)/a.hz)/Math.log(b.hz/a.hz)):0;
  for(let i=0;i<nodes.length;i++){
   const node=nodes[i], weight=i===j?Math.sqrt(1-f):i===j+1?Math.sqrt(f):0;
   slide(node.source.playbackRate,clamp(hz/node.hz,.34,2.52),.025);
   slide(node.level.gain,weight/(1+.14*Math.sqrt(f*(1-f))),.044);
  }
  return coverage;
 }
 function clear(){
  for(const {source,level} of nodes){try{source.stop();}catch{}source.disconnect();level.disconnect();}
  nodes=[];
 }
 return {start,update,dispose(){disposed=true;request?.abort();status='disposed';clear();},get status(){return status;}};
}
