"""Exercise the production mixer, sources, cut envelopes, contact and filters in Chromium's
native OfflineAudioContext. No microphone, accounts, npm or external requests. Optional CLI
argument writes a JSON report and a real PCM listening strip for all eight cars.
"""
import base64,functools,json,os,shutil,sys,threading,wave,hashlib
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
import numpy as np
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[2];sr=24000;dest=Path(sys.argv[1]) if len(sys.argv)>1 else None
low_graph=os.environ.get('COAST_FLEET_LOW')=='1'
if dest:dest.mkdir(parents=True,exist_ok=True)
class Silent(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
srv=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Silent,directory=str(root)));threading.Thread(target=srv.serve_forever,daemon=True).start()
JS='''async ({car,sr,length,variant,low})=>{
 const {createAudio}=await import('/src/presentation/audio.mjs');
 const events='/assets/audio/captures/vehicle-events.wav';
 let ctx,created=0,decoded=false;
 globalThis.AudioContext=class extends OfflineAudioContext{
  constructor(){super(2,Math.ceil(length*sr),sr);ctx=this;created++}
  resume(){return Promise.resolve()}
  async decodeAudioData(bytes){const sound=await super.decodeAudioData(bytes);decoded=true;return sound;}
 };
 const nativeFetch=window.fetch.bind(window);let fetched=[];
 const blockedCapture=variant==='missing'||variant==='no-events';
 window.fetch=async(a,...rest)=>{const path=new URL(a,location.href).pathname;fetched.push(path);
  return variant==='missing'||(blockedCapture&&path===events)?new Response(null,{status:503}):nativeFetch(a,...rest)};
 const audio=createAudio({model:car,arcade:true,recorded:true,low,nativeSound:false});const pre=audio.recordingStatus;audio.update({rpm:2000}); const eager=created+fetched.length;if(variant==='mute')audio.mute(true);
 if(!await audio.start())throw Error('no graph');await audio.start();
 for(let i=0;i<300&&(audio.recordingStatus==='loading'||(!blockedCapture&&!decoded));i++)await new Promise(r=>setTimeout(r,3));
 if(!blockedCapture&&!decoded)throw Error('recorded transients were not decoded');
 const status=audio.recordingStatus;let hitReturns=[];
 // One input per render block-group: schedule on actual audio clock, not wall-clock intervals.
 const n=128*6,step=n/sr,baseResume=OfflineAudioContext.prototype.resume;
 function apply(t){let d={gear:t<2.50||variant==='dry'?3:4,throttle:t<.54?0:t<1.55?.96:t<2.05?.01:.96,rpm:t<.54?880:t<.78?880+(3600-880)*(t-.54)/.24:t<3?3600:6100,speed:t<.54?0:28,redline:8500,slip:0,rearScrub:0,frontScrub:0,impact:0,shoulderRatio:0};
 if(variant==='full'){
  if(t>=3.8&&t<4.22)d.frontScrub=.96;
  if(t>=4.32&&t<5.22){d.slip=.90;d.rearScrub=.96;if(t>=4.80)d.shoulderRatio=1;}
  if(t>=5.35&&t<5.35+step){const hit={material:'rail',severity:.84,side:.9};hitReturns.push(audio.hit(hit),audio.hit(hit));}
 }
 audio.update(d,step);}
 apply(0);
 const waits=[];for(let i=1;i*n<ctx.length;i++)waits.push(ctx.suspend(i*n/sr).then(()=>{apply(i*step);return baseResume.call(ctx)}));
 const [buffer]=await Promise.all([ctx.startRendering(),Promise.all(waits)]);
 const data=new Int16Array(buffer.length*2);let rawPeak=0,nan=0;
 for(let ch=0;ch<2;ch++){const arr=buffer.getChannelData(ch);for(let i=0;i<arr.length;i++){const v=arr[i];if(!Number.isFinite(v))nan++;rawPeak=Math.max(rawPeak,Math.abs(v));data[2*i+ch]=Math.max(-32767,Math.min(32767,Math.round(v*32767)));}}
 const bytes=new Uint8Array(data.buffer);let b='';for(let i=0;i<bytes.length;i+=24576)b+=String.fromCharCode(...bytes.subarray(i,i+24576));
 audio.dispose();window.fetch=nativeFetch;return {pcm:btoa(b),model:audio.engineModel,pre,status,eager,fetched,nan,rawPeak,hitReturns};
}'''
CARS={'930':6,'svj':12,'f40':8,'gt3':6,'chiron':16,'r8':10,'amggt':8,'gtr':6}
mics={'r8':'/assets/audio/captures/r8-engine.wav','svj':'/assets/audio/murcielago-v12-loops.wav'}
cut=lambda x,a,b:x[round(sr*a):round(sr*b)]; rms=lambda x:np.sqrt(np.mean(x*x)); db=lambda x:20*np.log10(max(x,1e-9))
def orders(x,hz):
 q=x.mean(axis=1); fft=np.abs(np.fft.rfft(q*np.hanning(len(q)),32768));freq=np.fft.rfftfreq(32768,1/sr); idx=(freq>hz-5)&(freq<hz+5);peak=freq[idx][np.argmax(fft[idx])]; b=np.array([fft[(freq>i*hz-5)&(freq<i*hz+5)].max() for i in range(1,8)]); return float(peak),float(b[0]/(np.median(fft[(freq>45)&(freq<1350)])+1e-8)),b/np.linalg.norm(b)
def octave(x):
 v=x.mean(axis=1); f=np.fft.rfftfreq(len(v),1/sr);s=np.abs(np.fft.rfft(v*np.hanning(len(v))))**2;edges=np.geomspace(40,5000,31);vols=np.sqrt(np.array([s[(f>=a)&(f<b)].sum() for a,b in zip(edges,edges[1:])]));return vols/np.linalg.norm(vols)
rows={}; signatures={};strip=[]
try:
 with sync_playwright() as pw:
  br=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN') or shutil.which('chromium'),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']); page=br.new_page();page.goto(f'http://127.0.0.1:{srv.server_port}/audio.mjs');
  def render(car,variant,length=5.85):
   d=page.evaluate(JS,{'car':car,'variant':variant,'length':length,'sr':sr,'low':low_graph}); x=np.frombuffer(base64.b64decode(d.pop('pcm')),dtype='<i2').reshape(-1,2).astype('float64')/32767.;assert not d['nan'] and d['eager']==0 and .0<=d['rawPeak']<.98,(car,variant,d);
   events='/assets/audio/captures/vehicle-events.wav'
   if car in mics:assert d['fetched']==[mics[car],events] and d['status']==('unavailable' if variant=='missing' else 'ready'),(car,d)
   else:assert d['fetched']==[events] and d['status']=='disabled',(car,d)
   return x,d
  for car,n in CARS.items():
   full,rec=render(car,'full'); dry,_=render(car,'dry');delta=full-dry;assert rec['hitReturns']==[True,False],(car,'contact debounce')
   low=cut(full,1.10,1.46); high=cut(full,3.45,3.72); off=cut(full,1.83,2.04)
   lf,c1,_=orders(low,3600*n/120); hf,c2,_=orders(high,6100*n/120); signatures[car]=octave(low)
   q={'kind':rec['model'],'bank':rec['status'],'peak':rec['rawPeak'],'maxStep':float(np.max(abs(np.diff(full,axis=0)))),'maxDC':float(np.max(abs(full.mean(axis=0)))),'idleRms':rms(cut(full,.28,.48)),'loadedRms':rms(low),'loadMinusLiftDb':db(rms(low)/rms(off)),'gearCutDb':db(rms(cut(full,2.536,2.581))/rms(cut(dry,2.536,2.581))),'shiftDeltaRms':rms(cut(delta,2.53,2.65)),'frontScrubDeltaRms':rms(cut(delta,3.96,4.18)),'rearHowlDeltaRms':rms(cut(delta,4.49,4.76)),'shoulderDeltaRms':rms(cut(delta,4.96,5.16)),'railHitDeltaRms':rms(cut(delta,5.38,5.48)),'orderHz':[lf,hf],'orderEvidence':[c1,c2]}
   q={k:[round(t,4) for t in v] if isinstance(v,list) else round(float(v),6) if isinstance(v,(int,float)) else v for k,v in q.items()}; rows[car]=q;print(car,q,flush=True)
   assert q['maxDC']<.003 and q['maxStep']<.54 and .018<q['loadedRms']<.46 and q['loadedRms']>q['idleRms']*1.8,(car,'continuity/levels',q)
   assert q['loadMinusLiftDb']>4.4 and q['gearCutDb']<-1.50 and q['shiftDeltaRms']>.007,(car,'load / shift',q)
   assert min(q['frontScrubDeltaRms'],q['rearHowlDeltaRms'])>.002 and q['rearHowlDeltaRms']>q['frontScrubDeltaRms'] and q['railHitDeltaRms']>.01,(car,'road / impact',q)
   assert abs(lf-3600*n/120)<5 and abs(hf-6100*n/120)<5 and min(c1,c2)>2.8,(car,'firing order',q)
   if car in mics:
    fail,_=render(car,'missing',1.6); assert rms(cut(fail,1.1,1.46))>.009 and rms(cut(fail-full[:len(fail)],1.1,1.46))>.008,(car,'authentic sample layer and safe fallback')
   mu,_=render(car,'mute',.48); assert abs(mu).max()==0,(car,'pre-gesture mute')
   if car in ('f40','gt3'):
    noEvents,_=render(car,'no-events',2.78); difference=full[:len(noEvents)]-noEvents
    assert rms(cut(difference,2.52,2.74))>.00035,(car,'recorded selector transient')
    if car=='f40':assert rms(cut(difference,1.57,1.96))>.00022,(car,'recorded turbo release')
    else:assert rms(cut(difference,1.57,1.96))<.00003,(car,'no recorded turbo release for naturally aspirated motor')
   if dest:strip.append(np.rint(full*32767).astype('<i2'))
  br.close()
finally:srv.shutdown()
from itertools import combinations
pairs=[(a,b,float(np.linalg.norm(signatures[a]-signatures[b]))) for a,b in combinations(CARS,2)]; closest=min(pairs,key=lambda x:x[2]);print('28 paired acoustic comparisons; closest:',closest);assert closest[2]>.09,'two engines sound alike at same actual RPM/load'
if dest:
 (dest/'metrics.json').write_text(json.dumps({'telemetry':'same RPM and load for all 8, native Chromium stereo OfflineAudioContext','sampleRate':sr,'lowGraph':low_graph,'mixerSha256':hashlib.sha256((root/'src/presentation/audio.mjs').read_bytes()).hexdigest(),'voiceSha256':hashlib.sha256((root/'assets/audio/fleet-voice.mjs').read_bytes()).hexdigest(),'cars':rows,'spectralDistances':pairs},indent=2));
 with wave.open(str(dest/'fleet-listening-strip.wav'),'wb') as w:
  w.setparams((2,2,sr,0,'NONE','NONE'));w.writeframes(np.vstack([np.vstack((a,np.zeros((sr//5,2),dtype='<i2'))) for a in strip]).astype('<i2').tobytes());
print('PASS: all eight voices render, no clipping/large discontinuity; two RPM landmarks, power/lift, upshift, front and rear slip, shoulder, material contact, mute and missing recordings.')
