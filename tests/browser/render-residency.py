"""Inspect GL first-use stalls and cleanup on a real local game page.

Run once per build with identical arguments and an idle display. Each session
uses a fresh hardware Chrome context, the usual Gamepad fixture, real rAF and
an actual menu navigation. No gameplay state, vehicle timing or poses patched.
"""
import argparse
import hashlib
import json
from pathlib import Path
from statistics import mean
from urllib.parse import urljoin

from playwright.sync_api import sync_playwright
from local_case import case_url, read_hardware_webgl, verify_case

HERE = Path(__file__).resolve().parent
LOG = 'cgt-render-residency'
# Only wrap operations which first inspect a shader or upload a decoded
# texture. Deliberately no finish, readback or blocking query per frame.
COUNTERS = """
(()=>{
 const gl=WebGL2RenderingContext.prototype;
 const phases={},uploads=[];
 let stage='setup';
 for(const key of ['getProgramInfoLog','texSubImage2D','texImage2D']){
  const original=gl[key];
  gl[key]=function(...args){
   const t=performance.now(),value=original.apply(this,args),duration=performance.now()-t;
   const entries=phases[stage]??={};
   const row=entries[key]??={count:0,wallMs:0,maxMs:0};
   row.count++;row.wallMs+=duration;row.maxMs=Math.max(row.maxMs,duration);
   if(duration>3)uploads.push({stage,key,at:t,duration,source:args.at(-1)?.src??null});
   return value;
  };
 }
 window.__timingPhase=name=>{stage=name;};
 window.__timingResult=()=>({phases,uploads});
 localStorage.setItem('coast-gt-mute','1');
})();
"""
PROBE = """
{
 const clocks={frames:0,sceneUpdates:0,matrixMs:0,poses:[]};
 const update=scene.updateMatrixWorld;
 scene.updateMatrixWorld=function(...args){
  if(mode!=='drive'||countdown!==0)return update.apply(this,args);
  const start=performance.now();
  try{return update.apply(this,args);}
  finally{clocks.sceneUpdates++;clocks.matrixMs+=performance.now()-start;}
 };
 let last=-1;
 const count=()=>{
  const m=renderer.info.memory;
  return {textures:m.textures,geometries:m.geometries,programs:renderer.info.programs?.length??0};
 };
 window.__residencyFrame=now=>{
  if(mode!=='drive'||countdown!==0)return;
  if(!clocks.frames)window.__timingPhase('drive');
  const gl=renderer.getContext(),m=count();
  clocks.poses.push([now,last<0?null:now-last,state.s,state.speed*3.6,
    gl.drawingBufferWidth,gl.drawingBufferHeight,m.textures,m.geometries,m.programs,state.onCourse,state.impact]);
  last=now;clocks.frames++;
 };
 window.__residency=()=>({clocks,driver:window.__timingResult(),resources:count()});
 addEventListener('pagehide',()=>sessionStorage.setItem('cgt-render-residency',JSON.stringify(count())));
}
"""

def measure(browser,args):
    case=dict(scene='regional',circuit=args.circuit,layout=args.layout,
              car=args.car,weather=args.weather,quality=args.quality)
    url=case_url(args.url,case)
    if args.quality=='high':
        url+='&resolution=native'
    viewport=dict(width=args.width,height=args.width*9//16)
    report={'case':case,'url':url,'errors':[],'viewport':viewport,'chrome':browser.version}
    with browser.new_context(viewport=viewport,screen=viewport,device_scale_factor=1) as ctx:
        page=ctx.new_page()
        page.add_init_script(COUNTERS)
        def inject(route):
            res=route.fetch()
            raw=res.body()
            report['sourceSha256']=hashlib.sha256(raw).hexdigest()
            src=raw.decode()
            start='const frame=now=>step(now);'
            finish='   drawAt=clock;'
            assert src.count(start)==src.count(finish)==1
            src=src.replace(start,'const frame=now=>{window.driveInput?.();step(now);};')
            src=src.replace(finish,finish+'window.__residencyFrame?.(now);')
            route.fulfill(response=res,body=src+'\n'+PROBE)
        page.route('**/src/app/main.mjs',inject)
        page.on('pageerror',lambda e:report['errors'].append(str(e)))
        page.on('console',lambda msg:report['errors'].append(msg.text) if msg.type=='error' else None)
        page.on('response',lambda r:report['errors'].append(f'{r.url} {r.status}') if r.status>=400 else None)
        page.goto(url,wait_until='domcontentloaded')
        page.wait_for_function('window.__coastState?.().launchReady',timeout=90000)
        report['hardware']=read_hardware_webgl(page)
        initial=page.evaluate('__coastState()')
        verify_case(initial,case)
        report['loading']=initial['loading']
        report['initial']=initial['gpuMemory']
        page.evaluate((HERE/'line-driver.js').read_text(),args.speed)
        page.locator('#startBtn').click()
        page.wait_for_function('window.__coastState().time>=0.25', timeout=18000)
        page.wait_for_function('goal=>window.__coastState().time>=goal',arg=args.seconds,
                               timeout=(args.seconds+15)*1000)
        page.keyboard.press('Escape')
        page.locator('#pauseMenuBtn').click()
        page.wait_for_function("window.__coastState().mode==='menu'")
        report.update(page.evaluate('__residency()'))
        report['gl']=page.evaluate("""()=>{
          const gl=document.querySelector('#world').getContext('webgl2');
          return {error:gl.getError(),lost:gl.isContextLost()};
        }""")
        # A same-origin static response is enough for pagehide. It neither
        # opens the garage nor loads another scene into the measurement.
        page.goto(urljoin(url,'assets/road/credits.json'),wait_until='domcontentloaded')
        report['retired']=page.evaluate('key=>JSON.parse(sessionStorage.getItem(key))',LOG)
    rows=report['clocks'].pop('poses')
    report['samples']={'columns':['rAF timestamp','interval ms','station m','km/h','width','height',
                                  'textures','geometries','programs','onCourse','impact'],'rows':rows}
    intervals=sorted(row[1] for row in rows[1:])
    if not intervals:
        raise RuntimeError('No driving frames')
    pct=lambda q:intervals[round((len(intervals)-1)*q)]
    report['timing']={'meanMs':mean(intervals),'p50Ms':pct(.50),'p95Ms':pct(.95),
                      'p99Ms':pct(.99),'maxMs':intervals[-1],'over50Ms':sum(t>50 for t in intervals)}
    report['buffers']=sorted(set((r[4],r[5]) for r in rows))
    report['lastStationM']=rows[-1][2]
    if any(not r[9] or r[10]>.05 for r in rows):
        report['errors'].append('Driver contact or departure')
    if report['gl']['lost'] or report['gl']['error'] or report['retired'] is None:
        report['errors'].append('GL or exit probe failed')
    return report

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url',default='http://127.0.0.1:8090')
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--chrome',default='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    parser.add_argument('--circuit',default='forest')
    parser.add_argument('--layout',choices=['classic','grand'],default='grand')
    parser.add_argument('--weather',choices=['clear','rain','fog'],default='clear')
    parser.add_argument('--quality',choices=['high','low','eco'],default='high')
    parser.add_argument('--car',default='f40')
    parser.add_argument('--width',type=int,default=1440)
    parser.add_argument('--speed',type=int,default=113)
    parser.add_argument('--seconds',type=int,default=12)
    opts=parser.parse_args()
    if opts.seconds<1 or opts.speed<1 or opts.width<320:
        parser.error('Use a positive duration, target speed and a viewport at least 320 px wide')
    with sync_playwright() as api,api.chromium.launch(
            executable_path=opts.chrome,args=['--enable-gpu','--mute-audio']) as chrome:
        data=measure(chrome,opts)
    opts.output.parent.mkdir(parents=True,exist_ok=True)
    opts.output.write_text(json.dumps(data,ensure_ascii=False,indent=1)+'\n')
    print(data['case'],data['timing'],data['retired'],data['errors'])
    if data['errors']:
        raise SystemExit(1)
