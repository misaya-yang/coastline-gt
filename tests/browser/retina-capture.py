#!/usr/bin/env python3
"""Freeze the native F40 hood view on the 500 m turn. No camera or vehicle overrides.
Save the WebGL drawing buffer losslessly, plus the browser's JPEG from the same draw.
Crops must be byte-identical to the selected RGBA pixel rectangles, at source scale.
"""
import argparse
import base64
import json
import math
import os
from pathlib import Path
import runpy
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright
from local_case import read_hardware_webgl

HERE=Path(__file__).resolve().parent
CLOCK=runpy.run_path(str(HERE/'drive-replay.py'))['CLOCK']
REGIONS={'asphalt':(660,491),'rail':(1115,385),'face':(314,158),'ridge':(1074,283),
         'talus':(246,292)}

# Observe actual WebGL texture and MSAA allocations, including the world target.
# Do not substitute timing data or alter any texture / geometry choice.
TRACE="""(()=>{
 const gl=WebGL2RenderingContext.prototype,orig=gl.renderbufferStorageMultisample;
 window.targetHistory=[];
 gl.renderbufferStorageMultisample=function(t,n,format,w,h){
   const result=orig.apply(this,arguments);
   if(format===this.RGBA16F){
    const query=k=>this.getRenderbufferParameter(t,k);
    targetHistory.push({format:'RGBA16F',width:query(this.RENDERBUFFER_WIDTH),
      height:query(this.RENDERBUFFER_HEIGHT),samples:query(this.RENDERBUFFER_SAMPLES)});
   }
   return result;
 };
})()"""

def run(browser,args,weather,mode):
    native=mode=='native'
    folder=args.output/(weather+'-'+mode)
    folder.mkdir(parents=True,exist_ok=True)
    size={'width':args.width,'height':args.height}
    messages=[]
    with browser.new_context(viewport=size,screen=size,device_scale_factor=args.dpr,locale='zh-CN') as context:
        context.add_init_script(CLOCK)
        context.add_init_script(TRACE)
        context.add_init_script("localStorage.setItem('coast-gt-mute','1')")
        page=context.new_page()
        page.set_default_timeout(150000)
        page.on('pageerror',lambda error:messages.append(str(error)))
        page.on('console',lambda m:messages.append(m.text) if m.type=='error' else None)
        page.on('response',lambda r:messages.append(f'{r.status} {r.url}') if r.status>=400 else None)
        # Historical frozen builds have no opt-in native mode. In that case
        # change only the playback context's pixel budgets, never its files.
        if args.legacy and native:
            def native_budget(route):
                response=route.fetch()
                body=response.text()
                for old,new in [
                    ('const requested=Math.min(dpr||1,coarse?1.12:1.35);','const requested=dpr||1;'),
                    ('1920*1080','8294400'),('<=3200000','<=8294400')]:
                    assert body.count(old)==1,old
                    body=body.replace(old,new)
                route.fulfill(response=response,body=body)
            page.route('**/src/render/optics.mjs',native_budget)
        url=f'{args.url.rstrip("/")}/?scene=mesa&car=f40&circuit=desert&quality=high&weather={weather}'
        if native and not args.legacy:url+='&resolution=native'
        page.goto(url,wait_until='domcontentloaded')
        page.wait_for_function('()=>{advance(1);return window.__coastReady&&__coastState().launchReady}',polling=24)
        hardware=read_hardware_webgl(page)
        page.evaluate((HERE/'line-driver.js').read_text(),146)
        page.locator('#startBtn').dispatch_event('click')
        # Same keystrokes, step count and cameras as mesa-frames.py --station.
        for key,n in [('',190),('+v',152),('-v',145),('cc',181),('c',120),('+v',133),('-vcc',205)]:
            if key.startswith('+v'):page.keyboard.down('v')
            if key.startswith('-v'):page.keyboard.up('v')
            for _ in range(key.count('c')):page.keyboard.press('c')
            page.evaluate('n=>advance(n)',n)
        result=page.evaluate("""()=>{
          for(let i=0;i<120;i++){
            const q=__coastState();
            if(q.s+2.5*q.speed/(3.6*60)>=500)break;
            advance(1);
          }
          advance(2);
          const q=__coastState(),c=document.querySelector('#world'),gl=c.getContext('webgl2');
          return {q,png:c.toDataURL('image/png').split(',')[1],jpeg:c.toDataURL('image/jpeg',.95).split(',')[1],
             display:{logicalScreen:[screen.width,screen.height],cssViewport:[innerWidth,innerHeight],
               dpr:devicePixelRatio,drawingBuffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],
               renderScale:q.renderScale,pixelRatio:q.pixelRatio,allocationHistory:targetHistory,
               target:targetHistory.at(-1)}};
        }""")
        if messages:raise RuntimeError(messages[0][:1800])
        q,display=result['q'],result['display']
        assert q['camera']=='引擎盖' and abs(q['s']-500)<.5 and not q['carFallback'] and q['onCourse']
        assert q['depthOptics'] and display['target']['samples']==4
        w,h=display['drawingBuffer']
        assert [w,h]==[display['target']['width'],display['target']['height']]==q['drawingBuffer']
        if native:assert [w,h]==[int(args.width*args.dpr),int(args.height*args.dpr)] and q['renderScale']==1
        (folder/'original.png').write_bytes(base64.b64decode(result.pop('png')))
        (folder/'browser-q95.jpg').write_bytes(base64.b64decode(result.pop('jpeg')))
        result.update(gl=hardware,browser=browser.version,weather=weather,mode=mode,url=url,
                      historicalOverride=bool(args.legacy and native),controlledClockHz=60,errors=messages,
                      panelPixels=[round(args.width*args.dpr),round(args.height*args.dpr)])
    result['crops']={}
    for kind,source in [('png','original.png'),('jpeg','browser-q95.jpg')]:
        raw=subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(folder/source),
                                     '-f','rawvideo','-pix_fmt','rgba','-frames:v','1','-'])
        assert len(raw)==4*w*h
        for name,(x,y) in REGIONS.items():
            cx=round(w/2+(x-720)*h/810)
            cy=round(y*h/810)
            x0,y0=max(0,min(w-384,cx-192)),max(0,min(h-216,cy-108))
            assert 0<=x0<=w-384 and 0<=y0<=h-216
            data=b''.join(raw[4*((y0+i)*w+x0):4*((y0+i)*w+x0+384)] for i in range(216))
            filename=folder/f'{name}-{kind}.png'
            subprocess.run(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pixel_format','rgba',
                            '-video_size','384x216','-i','-','-frames:v','1','-compression_level','0',
                            str(filename)],input=data,check=True)
            assert subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(filename),'-f','rawvideo',
                                            '-pix_fmt','rgba','-frames:v','1','-'])==data
            result['crops'][name]=[x0,y0,384,216]
    (folder/'capture.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(weather,mode,w,h,q['s'],q['speed'],q['renderScale'],flush=True)
    return q

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--url',default='http://127.0.0.1:8090')
    p.add_argument('--output',required=True,type=Path)
    p.add_argument('--legacy',action='store_true')
    p.add_argument('--weather',choices=['clear','rain','both'],default='both')
    p.add_argument('--mode',choices=['dynamic','native','both'],default='both')
    p.add_argument('--width',type=int,default=1512)
    p.add_argument('--height',type=int,default=982)
    p.add_argument('--dpr',type=float,default=2)
    p.add_argument('--chrome',default=os.getenv('CHROME_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    args=p.parse_args()
    if urlsplit(args.url).hostname not in ('localhost','127.0.0.1'):p.error('Local static build required')
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chrome,headless=True,args=['--enable-gpu'])
        try:
            for wx in (['clear','rain'] if args.weather=='both' else [args.weather]):
                samples=[run(browser,args,wx,mode) for mode in
                         (['dynamic','native'] if args.mode=='both' else [args.mode])]
                for a,b in zip(samples,samples[1:]):
                    assert math.dist(a['position'],b['position'])<1e-7
                    assert math.dist(a['cameraPosition'],b['cameraPosition'])<1e-7
                    assert all(abs(a[key]-b[key])<1e-7 for key in ('yaw','cameraFov','s','speed','time'))
        finally:browser.close()

if __name__=='__main__':main()
