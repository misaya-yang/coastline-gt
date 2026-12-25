"""Cold and return visits with one Chrome process and one live game at a time.
Reuse the existing route driver and camera schedule. An empty browser profile
does not purge OS caches. Visit two retains the origin and the HTTP cache.
"""
import argparse
from collections import Counter
import json
from pathlib import Path
import runpy
from playwright.sync_api import sync_playwright
from local_case import case_url, read_hardware_webgl, verify_case

HERE=Path(__file__).resolve().parent
DRIVER=runpy.run_path(HERE/'mesa-drive.py')
SCREENS={'standard':(1440,810,1),'dynamic':(1512,982,2),'native':(1512,982,2),
         'phone':(393,852,2),'landscape':(844,390,2),'low':(1440,810,1)}

def measure(playwright,args,screen,weather):
    width,height,dpr=SCREENS[screen]
    touch=screen in ('phone','landscape')
    quality='low' if touch or screen=='low' else 'high'
    case=dict(scene='mesa',circuit='desert',car='f40',quality=quality,weather=weather)
    url=case_url(args.url,case)+('&resolution=native' if screen=='native' else '')
    with playwright.chromium.launch(executable_path=args.chrome,headless=True,
             args=['--enable-gpu','--disable-background-networking']) as browser:
        size=dict(width=width,height=height)
        context=browser.new_context(viewport=size,screen=size,device_scale_factor=dpr,
                                    has_touch=touch,locale='zh-CN')
        context.add_init_script("if(location.protocol==='http:')localStorage.setItem('coast-gt-mute','1');performance.setResourceTimingBufferSize(10000)")
        page=context.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda msg:errors.append(msg.text) if msg.type=='error' else None)
        page.on('response',lambda r:errors.append(r.url) if r.status>=400 else None)
        report={'version':browser.version,'url':url,'case':case,'dpr':dpr,'viewport':size,
                'touchEmulation':touch,'columns':DRIVER['FRAME_COLUMNS'],'errors':errors}
        for visit in ('cold','warm'):
            if visit=='warm':
                page.goto('about:blank')
                page.wait_for_timeout(500)
            page.goto(url,wait_until='domcontentloaded')
            page.wait_for_function("()=>window.__coastReady&&__coastState().launchReady&&!document.querySelector('#startBtn').disabled",
                                   polling=20,timeout=60000)
            ready=page.evaluate('performance.now()')
            initial=page.evaluate('__coastState()')
            verify_case(initial,case)
            report['gpu']=read_hardware_webgl(page)
            config=page.evaluate("""()=>{
              const gl=document.getElementById('world').getContext('webgl2');
              return {backbufferAA:gl.getContextAttributes().antialias,
                  gpuTimer:gl.getSupportedExtensions().includes('EXT_disjoint_timer_query_webgl2')};
            }""")
            page.evaluate((HERE/'line-driver.js').read_text(),DRIVER['TARGET_KMH'])
            page.locator('#startBtn').click()
            run=page.evaluate(DRIVER['DRIVE'],args.seconds)
            verify_case(run['end'],case)
            frames=run.pop('frames')
            assert all(row[11] and row[12]<.05 for row in frames)
            transfers=page.evaluate("""()=>{const rows=performance.getEntriesByType('resource');
                return {entries:rows.length,local:rows.filter(e=>e.transferSize===0).length,
                    bytes:rows.reduce((sum,r)=>sum+r.transferSize,0)}}""")
            stats=DRIVER['frame_stats']([row[0] for row in frames])
            cameras={cam:DRIVER['frame_stats']([row[0] for row in frames if row[4]==cam])
                     for cam in DRIVER['CAMERAS']}
            sizes=Counter((r[5],r[6],r[7]) for r in frames)
            report[visit]=dict(readyMs=ready,gl=config,transfers=transfers,stats=stats,cameras=cameras,
                   sizes=[dict(width=w,height=h,scale=s,frames=k) for (w,h,s),k in sizes.items()],
                   frames=frames,drive=run)
            print(screen,weather,visit,round(ready),'ms',round(stats['meanFps'],2),'fps',
                  [round(stats[k],2) for k in ['p50Ms','p95Ms','p99Ms']],list(sizes),config,flush=True)
        (args.output/(screen+'-'+weather+'.json')).write_text(json.dumps(report,ensure_ascii=False)+'\n')
        if errors:raise RuntimeError(errors[0][:220])
        context.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--url',default='http://127.0.0.1:8090')
    parser.add_argument('--chrome',default='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    parser.add_argument('--screen',nargs='+',choices=SCREENS,default=['standard','dynamic','native'])
    parser.add_argument('--weather',nargs='+',choices=['clear','rain','fog'],default=['clear','rain'])
    parser.add_argument('--seconds',type=float,default=9)
    args=parser.parse_args()
    args.output.mkdir(exist_ok=True,parents=True)
    with sync_playwright() as playwright:
        for screen in args.screen:
            for weather in args.weather:measure(playwright,args,screen,weather)
