"""Reproduce the exact F40 near/approach/ridge frames of the Fruita driving sample."""
import argparse, base64, json, runpy
from pathlib import Path
from playwright.sync_api import sync_playwright
from local_case import read_hardware_webgl, verify_case, case_url

here=Path(__file__).resolve().parent
clock=runpy.run_path(here/'drive-replay.py')['CLOCK']
parser=argparse.ArgumentParser()
parser.add_argument('--url',default='http://127.0.0.1:8090')
parser.add_argument('--output',type=Path,required=True)
parser.add_argument('--quality',default='high',choices=['high','low'])
parser.add_argument('--weather',default='both',choices=['both','clear','rain','fog'])
parser.add_argument('--lossless',action='store_true',help='Save original WebGL frames as PNG')
parser.add_argument('--chrome',default='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
parser.add_argument('--short',action='store_true')
parser.add_argument('--loop',action='store_true',help='Continue through the far rim, basin and return valley')
parser.add_argument('--station',action='store_true',help='Also capture both weathers near the 500 m marker')
args=parser.parse_args()
args.output.mkdir(parents=True,exist_ok=True)
if args.lossless:
    clock=clock.replace("toDataURL('image/jpeg',0.95)", "toDataURL('image/png')")
    # Bound outstanding WebGL submissions while advancing a long replay.
    # This controlled clock is never used for performance measurements.
    clock=clock.replace("window.driveInput?.();", """window.driveInput?.();
     if (i>0 && i%24===0) {
        const gl=document.getElementById('world').getContext('webgl2');
        if (gl.isContextLost()) throw Error('WebGL lost during capture');
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
     }""")

def shoot(browser,weather):
    with browser.new_context(viewport={'width':1440,'height':810},device_scale_factor=1) as ctx:
        ctx.add_init_script(clock)
        ctx.add_init_script("localStorage.setItem('coast-gt-mute','1')")
        page=ctx.new_page()
        ctx.new_cdp_session(page).send('Emulation.setFocusEmulationEnabled', {'enabled':True})
        errors=[]
        def fail(s):
            if not errors: print(s[:1800],flush=True)
            errors.append(s)
        page.on('pageerror',lambda e:fail(e.stack))
        page.on('console',lambda m:fail(m.text) if m.type=='error' else None)
        page.on('response',lambda r:fail(f'{r.status}: {r.url}') if r.status>=400 else None)
        case=dict(scene='mesa',circuit='desert',car='f40',weather=weather,quality=args.quality)
        page.goto(case_url(args.url,case),wait_until='domcontentloaded')
        page.wait_for_function('()=>{advance(1);return window.__coastReady&&__coastState().launchReady}',polling=25,timeout=75000)
        hardware=read_hardware_webgl(page)
        verify_case(page.evaluate('__coastState()'),case)
        page.evaluate((here/'line-driver.js').read_text(),146)
        page.locator('#startBtn').dispatch_event('click')
        page.evaluate('advance(188)')
        captures=[]
        def expose(label,n):
            if errors:raise RuntimeError(errors[0][:1800])
            data,image=page.evaluate('(n)=>{advance(n);return replayFrame()}',n)
            pose=page.evaluate("""()=>{const q=__coastState();
              if(q.mode!=='drive'||!q.launchReady)throw Error('Replay interrupted at '+q.s+' in '+q.mode);
              return [q.cameraPosition,q.cameraFov,q.drawingBuffer]}""")
            if not data['onCourse'] or data['impact']>=.05 or pose[2]!=[1440,810]:
                raise RuntimeError(f'Invalid frame {label} {pose} {data}')
            ext='png' if args.lossless else 'jpg'
            pixels=base64.b64decode(image)
            if args.lossless and not pixels.startswith(b'\x89PNG\r\n\x1a\n'):
                raise RuntimeError('Missing PNG payload')
            captures.append(dict(name=label,pose=pose,**data))
            (args.output/f'{weather}-{label}.{ext}').write_bytes(pixels)
            print(weather,label,round(data['s'],2),round(data['speed'],2),flush=True)
        expose('start',0)
        page.keyboard.down('v')
        expose('near',150)
        page.keyboard.up('v')
        expose('approach',143)
        page.keyboard.press('c')
        page.keyboard.press('c')
        expose('ridge',179)
        if not args.short:
            page.keyboard.press('c')
            expose('shadow',118)
            page.keyboard.down('v')
            expose('speed',131)
            page.keyboard.up('v')
            page.keyboard.press('c')
            page.keyboard.press('c')
            expose('bend',203)
            if args.station:
                # replayFrame takes two frames. Advance with real inputs until
                # the next sample straddles 500 m, without setting any pose.
                page.evaluate('''() => {
                  for(let i=0;i<120;i++){
                    const car=__coastState();
                    if(car.s+2.5*car.speed/(3.6*60)>=500)return;
                    advance(1);
                  }
                  throw Error('500 m station not reached at '+__coastState().s+' m in '+__coastState().mode);
                }''')
                expose('station',0)
                assert abs(captures[-1]['s']-500)<.5
            if args.loop:
                page.keyboard.press('c')
                for station,label in [(728,'turn'),(921,'inner'),(1185,'cut'),(1480,'basin'),(1790,'pass'),(2050,'gate'),(2290,'return')]:
                    page.evaluate('''s=>{
                      for(let i=0;i<1800;i++){
                        const state=__coastState();
                        if(state.s+2.5*state.speed/(3.6*60)>=s)return;
                        advance(1);
                      }
                      throw Error('Missed loop station '+s);
                    }''', station)
                    expose(label,0)
                    assert abs(captures[-1]['s']-station)<1
        if errors:raise RuntimeError(errors[0][:1800])
        (args.output/f'{weather}.json').write_text(json.dumps(captures,indent=2)+'\n')
        (args.output/f'{weather}-meta.json').write_text(json.dumps(
            dict(hardware=hardware,browser=browser.version,url=page.url,case=case,errors=errors),
            indent=2)+'\n')

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=args.chrome,headless=True,args=['--enable-gpu'])
    for weather in (['clear','rain'] if args.weather=='both' else [args.weather]):
        shoot(browser,weather)
    browser.close()
