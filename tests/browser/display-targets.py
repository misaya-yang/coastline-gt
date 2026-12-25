"""WebGL drawing buffer and GPU time, separately from uninstrumented mesa-drive."""
import argparse
import base64
import json
import os
from pathlib import Path
from statistics import mean
from playwright.sync_api import sync_playwright
from local_case import case_url, read_hardware_webgl, verify_case

QUERY = """(()=>{
 const native=window.requestAnimationFrame.bind(window);
 let gl,ext,waiting=[],count=0;
 const rows=window.samples=[];
 window.requestAnimationFrame=callback=>{
   if(callback.name!=='onAnimationFrame')return native(callback);
   return native(now=>{
     const before=window.__coastReady&&__coastState();
     if(!before||before.mode!=='drive'||!before.time)return callback(now);
     if(!gl){
       gl=document.querySelector('#world').getContext('webgl2');
       ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
       window.hasTimer=!!ext;
     }
     if(ext&&gl.getParameter(ext.GPU_DISJOINT_EXT)){
       for(const item of waiting)gl.deleteQuery(item.q);
       waiting=[];window.disjoint=(window.disjoint||0)+1;
     }
     while(waiting.length&&gl.getQueryParameter(waiting[0].q,gl.QUERY_RESULT_AVAILABLE)){
       const {q,row}=waiting.shift();
       const ns=gl.getQueryParameter(q,gl.QUERY_RESULT);
       if(ns>0)row.gpuMs=ns/1e6;
       gl.deleteQuery(q);
     }
     const q=ext&&waiting.length<10?gl.createQuery():null;
     if(q)gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
     try{callback(now);}finally{if(q)gl.endQuery(ext.TIME_ELAPSED_EXT);}
     const state=__coastState();
     if(before.time===state.time){if(q)gl.deleteQuery(q);return;}
     const row={s:state.s,ms:now,calls:state.drawCalls,triangles:state.triangles,
       buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight]};
     if(q)waiting.push({q,row});
     rows.push(row);
     // Read back only after the timing window. This is the original WebGL
     // render, not a scaled screenshot of the 1440 by 810 browser window.
     if(!window.frameShot&&state.s>=170){
       window.frameShot={png:gl.canvas.toDataURL('image/png'),state};
       window.glError=gl.getError();
     }
   });
 };
})();"""

def run(browser,url,folder,mode,ultra=False,weather="clear"):
    quality='eco' if mode=='eco' else 'high'
    case=dict(circuit='alpine',scene='regional',quality=quality,weather=weather,car='chiron')
    target=case_url(url,case)+('' if mode=='eco' else '&resolution='+mode)
    if ultra:target+='&lighting=ultra'
    with browser.new_context(viewport=dict(width=1440,height=810),device_scale_factor=1) as ctx:
        ctx.add_init_script(QUERY)
        page=ctx.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
        page.goto(target)
        page.wait_for_function('window.__coastReady&&__coastState().launchReady',timeout=60000)
        hardware=read_hardware_webgl(page)
        verify_case(page.evaluate('__coastState()'),case)
        page.evaluate(Path(__file__).with_name('line-driver.js').read_text(),127)
        page.locator('#startBtn').click()
        page.evaluate("""()=>{function pad(){driveInput();if(!window.frameShot)requestAnimationFrame(pad)}pad()}""")
        page.wait_for_function('!!window.frameShot',timeout=60000)
        result=page.evaluate('()=>({samples,hasTimer,disjoint:window.disjoint||0,glError,...frameShot})')
        png=base64.b64decode(result.pop('png').split(',')[1])
        size=[int.from_bytes(png[i:i+4],'big') for i in (16,20)]
        q=result['state']
        if ultra:assert q['lighting']=='ultra' and q['probeSize']==256 and q['sunSize']>=3072
        assert size==q['drawingBuffer']==result['samples'][-1]['buffer']
        if mode!='eco':
            h=int(mode[:-1])
            assert size==[h*16//9,h]
        assert not errors and not result['glError'] and q['onCourse'] and not q['telemetry']['rail']
        times=[r['gpuMs'] for r in result['samples'] if 'gpuMs' in r]
        result.update(renderer=hardware,css=[1440,810],dpr=1,pngSize=size,errors=errors,
                      meanGpuMs=mean(times) if times else None,validQueries=len(times))
        (folder/f'{mode}.png').write_bytes(png)
        (folder/f'{mode}.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
        print(mode,size,len(times),result['meanGpuMs'],q['s'],flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--url',default='http://127.0.0.1:8090')
    p.add_argument('--output',type=Path,required=True)
    p.add_argument('--modes',nargs='+',choices=['1080p','1440p','2160p','eco'])
    p.add_argument('--weather',default='clear',choices=['clear','rain','fog'])
    p.add_argument('--ultra',action='store_true')
    p.add_argument('--chrome',default=os.environ.get('CHROME_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    args=p.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as api:
        for mode in args.modes or (['1080p','1440p','2160p']+([] if args.ultra else ['eco'])):
            if args.ultra and mode=='eco':p.error('Ultra requires high')
            with api.chromium.launch(executable_path=args.chrome,args=['--enable-gpu','--mute-audio']) as browser:
                run(browser,args.url,args.output,mode,args.ultra,args.weather)
