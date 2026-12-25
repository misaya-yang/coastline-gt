"""Four-way mobile edge comparison in one desktop Chrome browser, plus production frames.

The matrix overrides the two chosen variables in the test page only. Never use
a matrix capture as the unmodified production screenshot.
"""
import argparse
import base64
import json
import math
from pathlib import Path
import runpy
from playwright.sync_api import sync_playwright
from local_case import case_url,read_hardware_webgl,verify_case

HERE=Path(__file__).resolve().parent
CLOCK=runpy.run_path(HERE/'drive-replay.py')['CLOCK']
EDGE="""()=>{
 advance(2);
 const world=document.getElementById('world'),gl=world.getContext('webgl2'),state=__coastState();
 return {image:world.toDataURL('image/png').split(',')[1],camera:state.cameraPosition,fov:state.cameraFov,
   s:state.s,time:state.time,position:state.position,speed:state.speed,scale:state.renderScale,
   buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],aa:gl.getContextAttributes().antialias,
   samples:gl.getParameter(gl.SAMPLES),coarse:matchMedia('(pointer:coarse)').matches};
}"""

def shoot(browser,args,variant,ratio=None,aa=None):
    # Actual touch driving is landscape; portrait now deliberately stops before the grid.
    size={'width':852,'height':393}
    case=dict(scene='mesa',circuit='desert',car='f40',quality=args.quality,weather=args.weather)
    with browser.new_context(viewport=size,screen=size,device_scale_factor=2,has_touch=True,
                             locale='zh-CN') as ctx:
        ctx.add_init_script(CLOCK)
        ctx.add_init_script("localStorage.setItem('coast-gt-mute','1')")
        page=ctx.new_page()
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.on('console',lambda msg:errors.append(msg.text) if msg.type=='error' else None)
        if aa is not None:
            page.add_init_script("""(()=>{
              const get=HTMLCanvasElement.prototype.getContext;
              HTMLCanvasElement.prototype.getContext=function(name,settings){
                if(this.id==='world'&&name==='webgl2')settings={...settings,antialias:OVERRIDE_AA};
                return get.call(this,name,settings);
              };
            })()""".replace('OVERRIDE_AA',json.dumps(aa)))
            def override(route):
                response=route.fetch()
                token='export function drawingPixelRatio(width,height,dpr,scale,coarse,resolve){'
                src=response.text()
                assert src.count(token)==1
                route.fulfill(response=response,body=src.replace(token,token+'if(coarse)return '+str(ratio)+'*scale;'))
            page.route('**/src/render/optics.mjs',override)
        page.goto(case_url(args.url,case),wait_until='domcontentloaded')
        page.wait_for_function('()=>{advance(1);return window.__coastReady&&__coastState().launchReady}',polling=30,timeout=70000)
        verify_case(page.evaluate('__coastState()'),case)
        meta={'variant':variant,'case':case,'gpu':read_hardware_webgl(page),'shots':{},'viewport':size,'dpr':2}
        page.evaluate((HERE/'line-driver.js').read_text(),146)
        page.locator('#startBtn').dispatch_event('click')
        def snap(label,n):
            while n>0:
                now=min(40,n)
                page.evaluate('n=>advance(n)',now)
                n-=now
            record=page.evaluate(EDGE)
            image=record.pop('image')
            meta['shots'][label]=record
            if aa is not None:
                assert record['aa']==aa
                assert record['buffer']==[int(dim*ratio) for dim in size.values()]
            assert record['scale']==1 and record['coarse']
            base=variant+'-'+label
            (args.output/(base+'-canvas.png')).write_bytes(base64.b64decode(image))
            page.wait_for_timeout(110)
            page.screenshot(type='png',scale='device',path=str(args.output/(base+'.png')))
            print(variant,label,record['buffer'],record['samples'],round(record['speed'],2),flush=True)
        snap('chase',353)
        page.keyboard.down('v')
        snap('side',86)
        if errors:raise RuntimeError(errors[0])
        (args.output/(variant+'.json')).write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
        return meta

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--chrome',default='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--url',default='http://127.0.0.1:8090')
    parser.add_argument('--weather',choices=['clear','rain'],default='clear')
    parser.add_argument('--quality',choices=['high','low'],default='low')
    parser.add_argument('--matrix',action='store_true')
    args=parser.parse_args()
    args.output.mkdir(exist_ok=True,parents=True)
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=args.chrome,headless=True,args=['--enable-gpu'])
        production=shoot(browser,args,'game')
        if args.matrix:
            for ratio in [1.12,1.6]:
                for enabled in [False,True]:
                    m=shoot(browser,args,str(ratio)+'-'+('aa' if enabled else 'off'),ratio,enabled)
                    for label,shot in m['shots'].items():
                        for key in ['time','s','speed','camera','fov','position']:
                            # Camera-vector transforms may differ in the last
                            # few double precision bits even at fixed input.
                            ref=production['shots'][label][key]
                            if key in ('camera','position'):
                                assert math.dist(shot[key],ref)<1e-10,(key,shot[key],ref)
                            else:
                                assert shot[key]==ref,(key,shot[key],ref)
        browser.close()
