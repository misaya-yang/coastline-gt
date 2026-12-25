"""Record the composited HUD on a repeatable drive, including the layout under braking.

A previous static package can be sampled using --reference. Compare the driving
poses in the two JSON files. The entry lens is deliberately different in the menu.
"""
import argparse
import json
import runpy
import struct
from pathlib import Path
from playwright.sync_api import sync_playwright
from local_case import case_url, read_hardware_webgl, verify_case

HERE = Path(__file__).resolve().parent
CLOCK = runpy.run_path(HERE/'drive-replay.py')['CLOCK']
SIZES = {'desktop': (1440,810,1), 'window': (792,916,1.4),
         'phone': (393,852,2), 'landscape': (844,390,2), 'small': (320,568,2)}


def capture(browser, args, layout):
    w,h,dpr=SIZES[layout]
    touch=layout in ('phone','landscape','small')
    case=dict(scene='mesa', circuit='desert', car='f40', weather=args.weather,
              quality='low' if touch else 'high')
    name=layout+'-'+args.weather
    errors=[]
    with browser.new_context(viewport=dict(width=w,height=h), device_scale_factor=dpr,
                             has_touch=touch, locale='zh-CN') as ctx:
        ctx.add_init_script(CLOCK)
        ctx.add_init_script("localStorage.setItem('coast-gt-mute','1')")
        page=ctx.new_page()
        ctx.new_cdp_session(page).send('Emulation.setFocusEmulationEnabled', {'enabled':True})
        page.on('pageerror', lambda e:errors.append(e.stack))
        page.on('console', lambda msg:errors.append(msg.text) if msg.type=='error' else None)
        page.on('response', lambda r:errors.append(r.url) if r.status>=400 else None)
        page.goto(case_url(args.url,case),wait_until='domcontentloaded')
        page.wait_for_function('()=>{advance(1);return window.__coastReady&&__coastState().launchReady}',
                               polling=35, timeout=75000)
        verify_case(page.evaluate('__coastState()'),case)
        report=dict(case=case,viewport=[w,h],dpr=dpr,webgl=read_hardware_webgl(page),
                    browser=browser.version,shots={},errors=errors)

        def advance(n):
            while n>0:
                step=min(36,n)
                page.evaluate('n=>advance(n)',step)
                n-=step

        def click(button):
            page.locator('#'+button).dispatch_event('click')

        def snap(label):
            page.evaluate('document.fonts.ready.then(()=>true)')
            page.wait_for_timeout(420 if label in ('menu','setup','pause') else 135)
            image=page.screenshot(type='png',scale='device',timeout=8000)
            size=struct.unpack('>II',image[16:24])
            if size!=(round(w*dpr),round(h*dpr)):
                raise RuntimeError('Unexpected screenshot pixel size '+str(size))
            (args.output/(name+'-'+label+'.png')).write_bytes(image)
            record=page.evaluate("""()=>{
                const s=__coastState(),rect={};
                for(const key of ['.tools','.race-live','#lapTime','.map-rail','#routeMap',
                    '.speed-rail','.analog-dial','#revCounter','#gear','#speed','#slidePlate',
                    '#nitroReadout','.touch-pad','#startBtn','#setupBtn','#resumeBtn']){
                  const e=document.querySelector(key);
                  if(!e||!e.getClientRects().length||getComputedStyle(e).visibility==='hidden')continue;
                  const r=e.getBoundingClientRect();rect[key]=[r.left,r.top,r.right,r.bottom];
                }
                return {rect,time:s.time,s:s.s,speed:s.speed,position:s.position,mode:s.mode,
                  camera:s.cameraPosition,fov:s.cameraFov,buffer:s.drawingBuffer,rpm:s.rpm,gear:s.gear,
                  typeLoaded:document.fonts.check('italic 700 52px "Barlow Condensed"')};
            }""")
            record['pixels']=size
            report['shots'][label]=record
            print(name,label,round(record['speed'],2),size,flush=True)
            if args.reference or record['mode']!='drive':
                return
            rect=record['rect']
            if label!='hidden':
                assert record['typeLoaded']
                for key in ('.tools','.race-live','.speed-rail','.map-rail'):
                    l,t,r,b=rect[key]
                    assert l>=0 and t>=0 and r<=w and b<=h, (name,label,key,rect[key])
                assert rect['.map-rail'][2]<rect['.speed-rail'][0]
                if touch:
                    assert rect['.touch-pad'][1]>max(rect['.speed-rail'][3],rect['.map-rail'][3])
                if label=='brake':
                    assert rect['#slidePlate'][3]<rect['.analog-dial'][1]
            else:
                assert '.speed-rail' not in rect and '#routeMap' not in rect
                assert ('.touch-pad' in rect)==touch

        advance(12)
        snap('menu')
        click('setupBtn')
        advance(2)
        snap('setup')
        click('cancelSetup')
        page.evaluate((HERE/'line-driver.js').read_text(),146)
        click('startBtn')
        advance(73)
        snap('start')
        advance(115+167)
        snap('drive')
        page.keyboard.down('Space')
        advance(12)
        snap('brake')
        page.keyboard.up('Space')
        advance(370)
        snap('fast')
        if args.reference:
            click('pauseBtn')
        else:
            bounds=page.locator('#openRoadBook').bounding_box()
            point=(bounds['x']+bounds['width']*.5, bounds['y']+bounds['height']*.5)
            if touch:
                page.touchscreen.tap(*point)
            else:
                page.mouse.click(*point)
            assert page.evaluate('__coastState().mode')=='paused'
            assert page.locator('#roadCursor').evaluate('e=>e===document.activeElement')
            if w<940:
                click('returnToTiming')
        advance(4)
        snap('pause')
        if not args.reference:
            assert page.locator('#surveyMount #routeMap').count()==1
            cursor=page.locator('#roadCursor')
            before=page.evaluate('__coastState().s')
            cursor.evaluate("e=>{e.scrollIntoView({block:'center'});e.focus()}")
            cursor.press('End')
            cursor.press('ArrowLeft')
            assert cursor.input_value()=='999'
            bar=cursor.bounding_box()
            page.mouse.click(bar['x']+bar['width']*.64,bar['y']+bar['height']*.5)
            assert 615<int(cursor.input_value())<665
            assert page.locator('[data-map=survey-cursor]').get_attribute('display')=='inline'
            advance(4)
            assert page.evaluate('__coastState().s')==before
            snap('profile')
        click('hudCompact')
        click('resumeBtn')
        advance(12)
        snap('compact')
        if not args.reference:
            assert page.locator('#mapMount #routeMap').count()==1
            assert page.locator('[data-map=survey-cursor]').get_attribute('display')=='none'
        click('displayBtn')
        advance(3)
        snap('hidden')
        (args.output/(name+'.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
        if errors:
            raise RuntimeError(errors[0][:400])


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url',default='http://127.0.0.1:8090')
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--chrome',default='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    parser.add_argument('--weather',choices=['clear','rain','fog'],default='clear')
    parser.add_argument('--layout',choices=SIZES,nargs='+',default=list(SIZES))
    parser.add_argument('--reference',action='store_true',help='Capture an earlier build without enforcing the new layout')
    args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as playwright:
        browser=playwright.chromium.launch(executable_path=args.chrome,headless=True,args=['--enable-gpu'])
        for layout in args.layout:
            capture(browser,args,layout)
        browser.close()
