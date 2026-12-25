"""Offline Web Audio DSP QA, except for the loopback module server.
Uses Chromium / Playwright; neither is a runtime game dependency.
"""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import functools, json, os, shutil, threading
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[2]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
http=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root)))
threading.Thread(target=http.serve_forever,daemon=True).start()
try:
 with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN') or shutil.which('chromium'),headless=True,args=['--no-sandbox','--disable-gpu'])
    page=browser.new_page()
    url=f'http://127.0.0.1:{http.server_port}'
    page.goto(url+'/src/presentation/audio.mjs')
    # Render the real gain graph, oscillators, filters and compressor. This is
    # not an AudioParam mock; use one second of audio per state, drop attack time.
    result=page.evaluate('''async ()=>{
      const {createAudio}=await import('/src/presentation/audio.mjs');
      const sr=44100,frames=sr;
      async function shot(cylinders,base,opt={}){
        let ctx;
        window.AudioContext=class extends OfflineAudioContext{constructor(){super(2,frames,sr);ctx=this} resume(){return Promise.resolve()}};
        const a=createAudio({cylinders,turbo:cylinders===6});if(!await a.start())throw new Error('audio init');
        const d={rpm:6000,gear:3,speed:42,throttle:1,slip:0,impact:0,frontScrub:0,rearScrub:0,surface:'asphalt',...base};
        for(let i=0;i<150;i++)a.update(d,1/60);a.mute(!!opt.mute);
        const buf=await ctx.startRendering();return [buf.getChannelData(0),buf.getChannelData(1)];
      }
      const rms=v=>Math.sqrt(v.reduce((v,n)=>v+n*n,0)/v.length);
      const late=v=>v.slice(sr*.55,sr*.8),peak=v=>v.reduce((v,n)=>Math.max(v,Math.abs(n)),0);
      function energy(w,samples){
        let re=0,im=0;for(let i=0;i<samples.length;i++){
         const t=2*Math.PI*w*i/sr,h=.5-.5*Math.cos(i*2*Math.PI/(samples.length-1));
         re+=h*samples[i]*Math.cos(t);im+=h*samples[i]*Math.sin(t);
        }
        return Math.hypot(re,im);
      }
      const results={};
      for (const n of [6,12]){
        const [L,R]=await shot(n,{});const s=late(L);let hz=0,best=0;
        for(let f=Math.floor(n*50*.92);f<=Math.ceil(n*50*1.08);f++){
         const x=energy(f,s);if(x>best){best=x;hz=f};
        }
        if(Math.abs(hz-n*50)>2)throw Error('wrong firing order: '+n+' '+hz);
        const diff=(a,b)=>{const s=late(b);return rms(late(a).map((v,i)=>v-s[i]));};
        const idle=await shot(n,{rpm:925,gear:1,throttle:0,speed:0});
        const muted=await shot(n,{},{mute:true});
        const boost=await shot(n,{boostAmount:1});
        const front=await shot(n,{frontScrub:.88,slip:.2});
        const rear=await shot(n,{rearScrub:.88,slip:.9});
        results[n]={expectedFiringHz:n*50,measuredFiringHz:hz,loadedRMS:rms(s),idleRMS:rms(late(idle[0])),
        peak:peak(L),stereoRMS:diff(L,R),muteRMS:rms(late(muted[0])),nitroDiffRMS:diff(L,boost[0]),
        frontVsRearDiffRMS:diff(front[0],rear[0])};
        const q=results[n];
        if(!L.every(Number.isFinite)||!R.every(Number.isFinite)||q.peak>=.99||q.loadedRMS<q.idleRMS*2||q.muteRMS>.0003||
         q.stereoRMS<.002||q.nitroDiffRMS<.002||q.frontVsRearDiffRMS<.003)throw Error(JSON.stringify(q));
      }
      return results;
    }''')
    print(json.dumps(result,indent=2))
    browser.close()
finally:
 http.shutdown()
