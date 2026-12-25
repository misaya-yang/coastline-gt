#!/usr/bin/env python3
"""Record actual WebGL2 frames with deterministic input, or measure unmodified real RAF in a separate run.
Requires Python Playwright, installed Chrome and ffmpeg. Use a local copy of the static package.
"""
import argparse
import base64
import json
import os
import statistics
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

CASES = [
    ('desert','f40','clear'), ('bayin','r8','clear'), ('akina','gtr','clear'),
    ('forest','gt3','clear'), ('city','amggt','rain'), ('ginestre','930','clear'),
    ('alpine','chiron','clear'), ('forest','svj','fog')
]
# Advance the same animation loop as production. Copy a rendered frame synchronously
# before the WebGL compositor discards it. No replacement renderer or pose injection.
CLOCK = """(() => {
 let stamp=1000, next=1, jobs=new Map(), seed=0x9347601;
 Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 window.requestAnimationFrame=fn=>{const id=next++; jobs.set(id,fn); return id};
 window.cancelAnimationFrame=id=>jobs.delete(id);
 window.advance=(n,dt=1000/60)=>{
   for(let i=0;i<n;i++){
     window.driveInput?.();
     stamp+=dt;
     const queue=jobs; jobs=new Map();
     for(const fn of queue.values())fn(stamp);
   }
 };
 window.replayFrame=()=>{
   advance(2);
   const {time,camera,speed,s,position,yaw,onCourse,renderScale,shadows,impact,longitudinalAccel,lateralAccel,landingImpact}=__coastState();
   return [{time,camera,speed,s,position,yaw,onCourse,renderScale,shadows,impact,longitudinalAccel,lateralAccel,landingImpact},
      document.querySelector('#world').toDataURL('image/jpeg',0.95).split(',')[1]];
 };
})()"""
STATE = 'window.__coastState()'

def drive(page, dest, bends, quarter, load, section):
    quarter = quarter or load
    bends = bends or quarter or bool(section)
    if bends:
        page.evaluate(Path(__file__).with_name('line-driver.js').read_text(),145)
    if section:
        page.locator('#bendPreset').select_option(section,force=True)
        page.locator('#practiceBtn').dispatch_event('click')
        page.evaluate('advance(68)')
        assert page.evaluate(STATE)['practice']['id']==section
    else:
        page.locator('#startBtn').dispatch_event('click')
        page.evaluate('advance(204)')
    assert page.evaluate(STATE)['mode']=='drive'
    if section:
        page.evaluate('advance(60)')
    elif bends:
        page.evaluate('advance(240)')
    else:
        page.keyboard.down('w')
    if load:
        # Keep steering through a heavy stop, then return throttle to the preview
        # controller. The brake key still goes through the production handler.
        page.evaluate("""()=>{
            const preview=driveInput;
            window.driveInput=()=>{
                const input=preview();
                if(window.liftOff)navigator.getGamepads()[0].buttons[7].value=0;
                return input;
            };
            advance(390);
        }""")
    if quarter:
        page.keyboard.down('v')
    rows=[]
    with subprocess.Popen(['ffmpeg','-nostdin','-v','error','-y','-f','mjpeg','-framerate','30',
              '-i','pipe:0','-an','-c:v','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p',
              '-movflags','+faststart',str(dest.with_suffix('.mp4'))],stdin=subprocess.PIPE) as enc:
        count=150 if section else 360 if load or (bends and not quarter) else 180
        for i in range(count):
            if load and i==21:
                page.evaluate('window.liftOff=true')
                page.keyboard.down('s')
            if load and i==60:
                page.keyboard.up('s')
                page.evaluate('window.liftOff=false')
            if not bends and i in (65,120):
                page.keyboard.press('c')
            if not bends and i==83:
                page.keyboard.down('n')
            if not bends and i==136:
                page.keyboard.up('n')
                page.keyboard.up('w')
            if not bends and i==151:
                page.keyboard.down('s')
            state,frame=page.evaluate('replayFrame()')
            data=base64.b64decode(frame)
            rows.append(state)
            enc.stdin.write(data)
            if i in ((45,165,320) if count==360 else (42,98,149)):
                dest.with_name(dest.name+f'-{i}.jpg').write_bytes(data)
        enc.stdin.close()
        assert enc.wait()==0
    assert max(s['speed'] for s in rows)>35 and len({s['camera'] for s in rows})==(1 if bends else 3)
    assert all(s['shadows'] and s['renderScale']==1 for s in rows)
    if bends:
        assert all(s['onCourse'] and s['impact']<.05 for s in rows), 'driver left course or hit barrier'
    if load:
        assert min(s['longitudinalAccel'] for s in rows)<-7.5
        assert max(abs(s['lateralAccel']) for s in rows)>3.0
    if quarter:
        assert all(s['camera']=='侧后跟拍' for s in rows)
        page.keyboard.up('v')
        page.evaluate('advance(2)')
        assert page.evaluate(STATE)['camera']=='追车'
    return rows

def tour(page):
    """Measure an entire lap on real rAF. Consume game state and return pad input, never a forced pose."""
    page.evaluate(Path(__file__).with_name('line-driver.js').read_text(),172)
    page.locator('#startBtn').click()
    return page.evaluate("""()=>new Promise((resolve,reject)=>{
        const start=performance.now(),samples=[],trace=[];
        let last=0,lowScale=1,peak=0,impact=0,offroad=0,noShadows=0,noOptics=0;
        function frame(now){
          driveInput();
          const q=__coastState();
          if(now-start>300000||q.mode==='paused'){
            reject(new Error('Tour interrupted at '+q.s+', mode '+q.mode));return;
          }
          if(q.time>0){
            if(last)samples.push(now-last);
            last=now;
            peak=Math.max(peak,q.speed);
            impact=Math.max(impact,q.impact);
            offroad+=+!q.onCourse;
            noShadows+=+!q.shadows;
            noOptics+=+!q.depthOptics;
            lowScale=Math.min(lowScale,q.renderScale);
            if(samples.length%60===0)trace.push([q.time,q.s,q.speed,q.checkpoint,q.renderScale,q.drawCalls,q.triangles]);
          }
          if(q.mode==='finished')resolve({samples,trace,peak,impact,offroad,noOptics,noShadows,lowScale});
          else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
    })""")


def live(page,mode):
    """Record the compositor including the DOM HUD. No clock or render hooks."""
    page.evaluate(Path(__file__).with_name('line-driver.js').read_text(),145)
    page.locator('#raceAiBtn' if mode=='rivals' else '#startBtn').click()
    page.evaluate("""()=>{
        window.liveTrace=[];
        function next(){
            driveInput();
            const s=__coastState();
            if(s.time>0)liveTrace.push([s.time,s.s,s.speed,s.camera,s.rank,s.onCourse,s.impact]);
            if(s.mode!=='finished')requestAnimationFrame(next);
        }
        requestAnimationFrame(next);
    }""")
    page.wait_for_function('__coastState().time>4')
    page.keyboard.down('v')
    page.wait_for_function('__coastState().time>8')
    page.keyboard.up('v')
    page.wait_for_function('__coastState().time>12')
    page.keyboard.press('c')
    page.wait_for_function('__coastState().time>16')
    page.keyboard.press('c')
    page.wait_for_function('__coastState().time>20')
    assert page.evaluate(STATE)['raceMode']==mode
    return page.evaluate('liveTrace')


def run(browser,args,case):
    route,car,weather=case
    dest=args.output/'-'.join(case)
    issues=[]
    viewport=dict(width=args.width,height=args.height)
    video=dict(record_video_dir=args.output,record_video_size=viewport) if args.live else {}
    with browser.new_context(viewport=viewport,device_scale_factor=args.dpr,locale='zh-CN',**video) as ctx:
        ctx.add_init_script("localStorage.setItem('coast-gt-mute','1')")
        if not (args.perf or args.lap or args.live):
            ctx.add_init_script(CLOCK)
            # Record submission of optional shader code separately from network success.
            ctx.add_init_script("""(()=>{
              const proto=WebGL2RenderingContext.prototype, source=proto.shaderSource;
              window.auditSources={};
              proto.shaderSource=function(shader,code){
                for(const marker of ['aerialTriplanar','#define HAS_LINEAR_SKY','#define ROAD_RAIN','integrateMotion','coverMap','skyView=ridgeLight','shelfMix','wxChannel','stemCover','uniform vec4 yardPose'])
                  if(code.includes(marker))auditSources[marker]=true;
                return source.call(this,shader,code);
              };
            })()""")
        page=ctx.new_page()
        page.set_default_timeout(60000)
        def error(msg):
            issues.append(msg)
            print(msg[:900],flush=True)
        page.on('pageerror',lambda e:error(str(e)))
        page.on('console',lambda m:error(m.text) if m.type=='error' else None)
        page.on('response',lambda r:error(f'{r.status} {r.url}') if r.status>=400 else None)
        page.on('requestfailed',lambda r:error(f'{r.failure} {r.url}'))
        extra=f'&scene=mesa&quality={args.mesa}' if args.mesa else ''
        page.goto(f'{args.url}/?circuit={route}&car={car}&weather={weather}{extra}',wait_until='domcontentloaded')
        page.wait_for_function('window.__coastReady===true',polling=20)
        menu=page.evaluate('performance.now()')
        tick='' if args.perf or args.lap or args.live else 'advance(1);'
        page.wait_for_function('()=>{'+tick+'return __coastState().launchReady && !document.querySelector("#startBtn").disabled}',polling=20)
        ready=page.evaluate('performance.now()')
        start=page.evaluate(STATE)
        assert (start['circuitId'],start['carModel'],start['weather'])==case and not start['carFallback']
        if args.mesa:
            assert start['scene']=='mesa' and start['quality']==args.mesa
        gpu=page.evaluate("""()=>{const gl=document.querySelector('#world').getContext('webgl2');
        const ext=gl.getExtension('WEBGL_debug_renderer_info');
        return gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER)}""")
        print(case,gpu,round(ready),'ms',flush=True)
        data=dict(case=case,menu=menu,ready=ready,browser=browser.version,gpu=gpu,viewport=[args.width,args.height],dpr=args.dpr,coldContext=True,
                  errors=issues,start=start,controlledClock=not (args.perf or args.lap or args.live))
        if args.lap:
            data['lap']=tour(page)
            result=data['lap'].pop('samples')
        elif args.perf:
            page.locator('#startBtn').click()
            page.keyboard.down('w')
            page.wait_for_function('__coastState().time>.2')
            result=page.evaluate("""n=>new Promise(resolve=>{let prev=0,d=[];const tick=x=>{
                if(prev)d.push(x-prev);prev=x;
                if(d.length>=n)resolve(d);else requestAnimationFrame(tick)};
                requestAnimationFrame(tick)})""",args.perf)
        if args.live:
            data['live']=live(page,args.live)
        elif args.perf or args.lap:
            data.update(raf=result,p50=statistics.median(result),p95=sorted(result)[round((len(result)-1)*.95)],
                        p99=sorted(result)[round((len(result)-1)*.99)])
        else:
            data['frames']=drive(page,dest,args.bends,args.quarter,args.load,args.section)
            data['shaderSource']=page.evaluate('window.auditSources')
        data['end']=page.evaluate(STATE)
        if args.live:
            recording=page.video
            page.close()
            recording.save_as(dest.with_suffix('.webm'))
            recording.delete()
        dest.with_suffix('.json').write_text(json.dumps(data,ensure_ascii=False,indent=2))
        print(dest.name,'end',round(data['end']['speed']),data['end']['renderScale'], 'p95',data.get('p95'),flush=True)
        assert not issues and data['end']['speed']>5
        if args.lap:
            assert data['end']['mode']=='finished' and data['end']['lapProgress']==1
            assert data['end']['checkpoint']==data['end']['checkpointTotal']
            assert data['lap']['impact']<.05 and data['lap']['offroad']==0

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--url',default='http://127.0.0.1:8090')
    p.add_argument('--chrome',default=os.environ.get('CHROME_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    p.add_argument('--output',type=Path,required=True)
    p.add_argument('--width',type=int,default=1280)
    p.add_argument('--height',type=int,default=720)
    p.add_argument('--dpr',type=float,default=1)
    p.add_argument('--live',choices=['solo','rivals'],help='Actual browser clock and visible HUD, WebM')
    p.add_argument('--mesa',choices=['high','low'],help='Drive the Fruita F40 sample')
    p.add_argument('--mesa-weather',choices=['clear','rain','fog'],default='clear')
    p.add_argument('--lap',action='store_true',help='Benchmark the whole timed lap on native rAF with a virtual pad')
    p.add_argument('--load',action='store_true',help='Rear-quarter braking, turn and exit')
    p.add_argument('--section',choices=['coastal','ridge','hairpin'],help='Drive an existing practice sector')
    p.add_argument('--quarter',action='store_true',help='Brief hold/release of the V rear-quarter rig with test gamepad')
    p.add_argument('--bends',action='store_true',help='Steer with a test gamepad through corners, continuous chase')
    p.add_argument('--perf',type=int,default=0,help='Real RAF frames, no recording')
    p.add_argument('--only',nargs='*',type=int,help='Indices into CASES (zero based)')
    args=p.parse_args()
    if sum(bool(x) for x in (args.live,args.lap,args.quarter,args.bends,args.perf,args.load,args.section))>1:
        p.error('Choose one driving mode per run')
    args.output.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chrome,headless=True,args=['--enable-gpu'])
        try:
            if args.mesa:
                run(browser,args,('desert','f40',args.mesa_weather))
            else:
                for i in args.only or range(len(CASES)):
                    run(browser,args,CASES[i])
        finally:
            browser.close()

if __name__=='__main__':
    main()
