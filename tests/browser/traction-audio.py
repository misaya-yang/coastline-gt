#!/usr/bin/env python3
"""Real-time Chrome/AudioWorklet capture using the production gamepad, tyres and master bus."""
import argparse
import json
import os
from pathlib import Path
import runpy
from urllib.parse import urlsplit, urlencode

from playwright.sync_api import sync_playwright

HERE=Path(__file__).resolve().parent
FLEET=runpy.run_path(str(HERE/'fleet-audio.py'))
CASES={
    'braking': ('f40','desert','grand','clear',0),
    'coast': ('930','ginestre','classic','rain',0),
    'scree': ('svj','alpine','grand','clear',0),
    'harbour': ('amggt','city','grand','rain',0),
    'pines': ('gt3','forest','grand','clear',0),
    'ridge': ('gtr','akina','classic','rain',0),
    'prairie': ('r8','bayin','grand','clear',3030),
    'gorge': ('chiron','yunling','classic','rain',1510),
    'slide': ('f40','desert','grand','clear',0),
    'swap': ('f40','desert','classic','clear',0),
}

INJECT="""
window.roadTelemetry=()=>{
 const {frontScrub,rearScrub,frontTyreWork,rearTyreWork,slip,driftAngle,surface,roadSurface,
   roadGravelRatio,boostActive,boostAmount,wetness,precipitation,wheels,handbrake}=state;
 return {drifting:state.drifting,frontScrub,rearScrub,frontTyreWork,rearTyreWork,slip,driftAngle,surface,roadSurface,
  roadGravelRatio,boostActive,boostAmount,wetness,precipitation,handbrake,
  contact:wheels?.map(w=>[w.normalLoad,w.slipAngle,w.slipRatio,w.surface]),
  pickup:rainSystem?.pickup,traction:audio.tractionStatus,donor:audio.engineDonorId};
};
window.gravelStart=s=>{if(s){vehicle.reset(s);race.reset(s);resetVisual();}};
"""
TRACE="""
(()=>{
 const start=AudioBufferSourceNode.prototype.start;
 const decoded=BaseAudioContext.prototype.decodeAudioData;
 const buffers=new WeakSet(),events=window.contactTrace=[],assets=new WeakSet();
 const fetch=window.fetch;
 window.fetch=async function(...args){
  const r=await fetch.apply(this,args);
  if(new URL(r.url).pathname==='/assets/audio/traction/tread.mp3'){
   const read=r.arrayBuffer.bind(r);
   r.arrayBuffer=async()=>{const bytes=await read();assets.add(bytes);return bytes};
  }
  return r;
 };
 BaseAudioContext.prototype.decodeAudioData=function(bytes,...args){
  const result=decoded.call(this,bytes,...args);
  if(assets.has(bytes))result.then(buf=>buffers.add(buf),()=>{});
  return result;
 };
 AudioBufferSourceNode.prototype.start=function(...args){
  const ok=start.call(this,...args);
  if(buffers.has(this.buffer)){
   const e={at:this.context.currentTime,loop:this.loop,start:this.loop?this.loopStart:args[1],
    stop:this.loop?this.loopEnd:args[2],rate:this.playbackRate.value};
   events.push(e);
   this.addEventListener('ended',()=>e.ended=this.context.currentTime,{once:true});
  }
  return ok;
 };
})();
"""

DRIVE="""([station,longSlide,overrun])=>new Promise((resolve,reject)=>{
 const pad=navigator.getGamepads()[0],tap=fleetTap;
 const rows=[],now=()=>tap.context.currentTime;
 const cmd=(i,v)=>{pad.buttons[i].value=v;pad.buttons[i].pressed=v>.5};
 const begin=performance.now();
 let ready=false,start=null,direction=1,initiated=false;
 function tick(){
  if(performance.now()-begin>26000)return reject(Error('drive exceeded 26 seconds'));
  const s=__coastState();
  if(!ready){
   if(s.mode!=='drive'||s.countdown>.001)return requestAnimationFrame(tick);
   gravelStart(station);ready=true;start=now();
   tap.node.port.postMessage('arm');
  }
  const t=now()-start;
  driveInput();
  const boost=t>=1.65&&t<3.16;
  if(t<3.25){cmd(7,1);cmd(6,0)}
  cmd(1,Number(boost));
  const brakeRelease=longSlide?(overrun?4.36:4.19):4.09;
  if(t>=3.72&&t<brakeRelease){
   if(!initiated){direction=Math.sign(pad.axes[0])||1;initiated=true}
   cmd(0,1);cmd(6,0);cmd(7,.21);
   pad.axes[0]=direction*(longSlide?.65:.71);
  }else{
   cmd(0,0);
   if(t>5.9&&t<6.54){cmd(6,.59);cmd(7,0)}
  }
  tap.phase=t<1.65?'accel':boost?'nitrous':t<3.72?'release':t<brakeRelease?'handbrake':t<5.9?'catch':'exit';
  tap.sample();
  rows.push({frame:Math.round(now()*tap.context.sampleRate),time:s.time,s:s.s,kmh:s.speed,rpm:s.rpm,
    impact:s.impact,onCourse:s.onCourse,engine:s.engineAudioStatus,phase:tap.phase,...roadTelemetry()});
  if(t>=7.38)return resolve(rows);
  requestAnimationFrame(tick);
 }
 requestAnimationFrame(tick);
})"""


def capture(browser,args,label):
    car,route,layout,weather,station=CASES[label]
    if route=='akina' and args.akina_grand: layout='grand'
    if args.overrun and label=='gorge':station=1340
    grip='wheel' if label in ('scree','gorge','coast') else 'advanced' if label=='pines' else None
    params=dict(car=car,circuit=route,layout=layout,weather=weather,quality=args.quality)
    if grip:params['grip']=grip
    query=urlencode(params)
    folder=args.output
    with browser.new_context(viewport={'width':896,'height':504},accept_downloads=True) as context:
        context.add_init_script(FLEET['TAP'])
        context.add_init_script(TRACE)
        context.add_init_script("localStorage.setItem('coast-gt-mute','1')")
        if label=='swap':
            build=dict(engine='r8',intake='turbo',exhaust='race',gearbox='race')
            record=json.dumps(dict(version=1,carId='f40',current=build,saves=[]))
            context.add_init_script("localStorage.setItem('coast-gt-workshop-v1:f40',"+json.dumps(record)+")")
        page=context.new_page()
        page.set_default_timeout(100000)
        def expose(route):
            r=route.fetch()
            route.fulfill(response=r,body=r.text()+INJECT)
        page.route('**/src/app/main.mjs',expose)
        errors=[];assets=[]
        page.on('pageerror',lambda msg:errors.append(str(msg)))
        def response(r):
            path=urlsplit(r.url).path
            if r.status>=400:errors.append((path,r.status))
            elif path.endswith('.mp3'):assets.append(path)
        page.on('response',response)
        page.goto(args.url.rstrip('/')+'/?'+query,wait_until='domcontentloaded')
        page.wait_for_function('window.__coastReady&&__coastState().launchReady')
        st=page.evaluate('__coastState()')
        assert (st['carModel'],st['circuitId'],st['layout'],st['weather'])==(car,route,layout,weather),str(st)[:400]
        assert not assets,'no bank before the first audio gesture'
        page.evaluate((HERE/'line-driver.js').read_text(),{'goalKmh':107,'feedback':'slip'})
        page.keyboard.press('m')
        page.wait_for_function('window.fleetTap?.context.state==="running"&&__coastState().engineAudioStatus==="native-ready"')
        page.evaluate(FLEET['ATTACH'],dict(processor=(HERE/'pcm-clock-audit.mjs').read_text(),telemetry='state',serial=False,seconds=30,quantumAudit=True))
        page.locator('#startBtn').click()
        rows=page.evaluate(DRIVE,[station,label=='slide',args.overrun])
        with page.expect_download() as download:
            timeline=page.evaluate(FLEET['SAVE_AUDIT'])
        clock=FLEET['verify_quantum_audit'](timeline)
        file=folder/(label+'.wav')
        download.value.save_as(file)
        atlas=page.evaluate("""async()=>{
         const {RATE,TREAD}=await import('/assets/audio/traction/slices.mjs');
         return contactTrace.map(row=>({...row,key:Object.keys(TREAD).find(k=>Math.abs(row.start-TREAD[k][0]/RATE)<.001)}))
        }""")
        stats=FLEET['audio_stats'](file,timeline,timeline['end']-timeline['start'])
        report=dict(car=car,circuit=route,layout=layout,weather=weather,quality=args.quality,overrun=args.overrun,engine=rows[-1]['donor'],
                    browser=browser.version,clock=clock,grip=grip,errors=errors,assets=assets,rows=rows,timeline=timeline,events=atlas,stats=stats)
        (folder/(label+'.json')).write_text(json.dumps(report,separators=(',',':')))
        keys=[e['key'] for e in atlas]
        print(label,len(rows),stats['rms'],'gaps',len(timeline['gaps']),len(timeline['overlaps']),'impacts',
              round(max(r['impact'] for r in rows),2),'slip',round(max(r['rearScrub'] for r in rows),2),
              'events',keys,'errors',errors,flush=True)
        assert not errors and rows[-1]['traction']=='ready' and rows[-1]['engine']=='native-ready'
        assert rows[-1]['donor']==('r8' if label=='swap' else car)
        assert not stats['clippedSamples'] and stats['rms']>.001 and not timeline['delivery']['overflow']
        assert keys.count('open')==1 and keys.count('vent')==1 and 'jet' in keys
        if weather=='rain':assert 'spray' in keys
        if station: assert 'gravel' in keys
        if label in ('braking','slide'): assert 'slide' in keys
        if label=='slide':assert any(r['drifting'] for r in rows)
        assert clock['sequenceContinuous'] and clock['witnessContinuous']
        if grip=='wheel':assert any((r.get('contact') or []) for r in rows)
        return clock['currentFrameContinuous']


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--url',default='http://127.0.0.1:8090')
    p.add_argument('--output',type=Path,required=True)
    p.add_argument('--cases',nargs='+',choices=tuple(CASES),default=tuple(CASES))
    p.add_argument('--akina-grand',action='store_true')
    p.add_argument('--overrun',action='store_true',help='Exercise a longer handbrake pull and a tighter wet gravel approach with contact risk')
    p.add_argument('--quality',choices=('low','high'),default='low')
    p.add_argument('--strict-clock',action='store_true')
    args=p.parse_args()
    if urlsplit(args.url).hostname not in ('localhost','127.0.0.1','::1'):p.error('requires a local build')
    args.output.mkdir(parents=True,exist_ok=True)
    failed=[]
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),
                               args=['--enable-gpu','--mute-audio']) as browser:
            for name in args.cases:
                try:
                    continuous=capture(browser,args,name)
                    if args.strict_clock and not continuous:failed.append((name,'clock gaps'))
                except Exception as e:
                    print(name,type(e).__name__,str(e)[:490],flush=True)
                    failed.append((name,type(e).__name__))
    if failed:raise SystemExit(str(failed))


if __name__=='__main__':main()
