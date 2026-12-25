#!/usr/bin/env python3
"""A/B test the desktop scene resolution budget on a local package.

The native pass overrides only the two pixel limits on the HTTP response in
one throwaway browser context. It does not write to the game or the package.
This is a load experiment, not a playable configuration or a visual sign-off.
"""
import argparse
import json
import os
from pathlib import Path
import statistics
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

CASES=[('forest','gt3','clear'),('city','amggt','rain')]


def run(browser, base, out, case, native, frames):
    route,car,weather=case
    state='__coastState()'
    messages=[]
    with browser.new_context(viewport={'width':3840,'height':2160}, device_scale_factor=1) as ctx:
        ctx.add_init_script("localStorage.setItem('coast-gt-mute','1')")
        page=ctx.new_page()
        page.on('pageerror',lambda e:messages.append(str(e)))
        page.on('console',lambda m:messages.append(m.text) if m.type=='error' else None)
        def target(request):
            response=request.fetch()
            body=response.text()
            if native:
                for old,new in [('1920*1080','3840*2160'),('<=3200000','<=8294400')]:
                    assert body.count(old)==1, 'optics module changed, recheck experiment'
                    body=body.replace(old,new)
            request.fulfill(response=response,body=body)
        page.route('**/src/render/optics.mjs',target)
        page.goto(f'{base}/?circuit={route}&car={car}&weather={weather}')
        page.wait_for_function('window.__coastReady && __coastState().launchReady',timeout=60000)
        info=page.evaluate("""()=>{
            const gl=document.getElementById('world').getContext('webgl2');
            const e=gl.getExtension('WEBGL_debug_renderer_info');
            return {driver:gl.getParameter(e?e.UNMASKED_RENDERER_WEBGL:gl.RENDERER),
                    timerQuery:!!gl.getExtension('EXT_disjoint_timer_query_webgl2'),
                    samples:gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES).join(',')};
        }""")
        initial=page.evaluate(state)
        expected=[3840,2160] if native else [1920,1080]
        assert initial['drawingBuffer']==expected and initial['depthOptics'] and not initial['carFallback']
        page.locator('#startBtn').click()
        page.keyboard.down('w')
        sample=page.evaluate("""n=>new Promise(resolve=>{
          const drive=[],countdown=[],quality=[];
          let last=0,prevKey='';
          function next(t){
            const s=__coastState();
            const key=[...s.drawingBuffer,s.renderScale,s.shadows,s.depthOptics].join('/');
            if(key!==prevKey){
              quality.push({time:s.time,countdown:s.countdown,buffer:s.drawingBuffer,
                scale:s.renderScale,shadows:s.shadows,optics:s.depthOptics});
              prevKey=key;
            }
            if(last){
              if(s.time>.2)drive.push(t-last);
              else if(s.countdown>0)countdown.push(t-last);
            }
            last=t;
            if(drive.length>=n)resolve({drive,countdown,quality});
            else requestAnimationFrame(next);
          }
          requestAnimationFrame(next);
        })""",frames)
        end=page.evaluate(state)
        assert end['speed']>5 and end['circuitId']==route and end['carModel']==car
        intervals=sample['drive']
        sample.update(browser=browser.version,context=info,case=case,viewport=[3840,2160],
                      nativeOverride=native,errors=messages,initial=initial,end=end,
                      p50=statistics.median(intervals),p95=sorted(intervals)[round(.95*(frames-1))],
                      p99=sorted(intervals)[round(.99*(frames-1))],fps=1000*frames/sum(intervals))
        tag=route+('-native' if native else '-default')
        (out/(tag+'.json')).write_text(json.dumps(sample,ensure_ascii=False,indent=2))
        print(tag,'FPS',round(sample['fps'],1),'p95',round(sample['p95'],1),'transitions',len(sample['quality']),flush=True)
        assert not messages


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url',default='http://127.0.0.1:8090')
    parser.add_argument('--chrome',default=os.environ.get('CHROME_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--frames',type=int,default=240)
    args=parser.parse_args()
    if urlparse(args.url).hostname not in ('localhost','127.0.0.1','::1'):
        parser.error('Use a local test server')
    args.output.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chrome,headless=True,args=['--enable-gpu'])
        try:
            for i,case in enumerate(CASES):
                for native in (bool(i),not bool(i)):
                    run(browser,args.url,args.output,case,native,args.frames)
        finally:
            browser.close()
