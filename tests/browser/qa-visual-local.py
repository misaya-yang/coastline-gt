#!/usr/bin/env python3
"""Ordinary developer machine / CI ONLY. A/B screenshot and real keyboard smoke test.
Provide the before/after URLs of builds you already serve. Does not install a browser,
start a server, open an external site, publish, or use an existing browser session.
Managed Sites must use its documented CUA preview, not this path.
Example:
python3 tests/browser/qa-visual-local.py --before http://localhost:8001 --after http://localhost:8002 --output /tmp/coast-ab
Requires Python Playwright + a compatible installed Chromium (see --chromium), Pillow.
"""
import argparse, contextlib, json, os, statistics
from pathlib import Path
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--before');parser.add_argument('--after');parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--chromium',default=os.environ.get('CHROME_BIN'))
    parser.add_argument('--width',type=int,default=1280);parser.add_argument('--height',type=int,default=720)
    parser.add_argument('--perf-frames',type=int,default=0,help='Optional real-time RAF sample; 120 suggested, 0 disables. This measures this machine only.')
    args=parser.parse_args()
    if os.environ.get('SITES_MANAGED_LINUX_CONTAINER')=='1':
        parser.error('Managed Sites requires its supported preview and CUA; this CLI is only for an independent local/CI build.')
    if not args.before and not args.after:parser.error('one or both URLs required')
    if args.perf_frames and args.perf_frames<30:parser.error('--perf-frames must be 0 or >=30')
    from PIL import Image,ImageStat,ImageDraw
    from playwright.sync_api import sync_playwright
    args.output.mkdir(parents=True,exist_ok=True)
    fixed_raf=r"""
    (()=>{let tick=performance.now(), next=1, jobs=new Map();
      window.requestAnimationFrame=fn=>{const key=next++;jobs.set(key,fn);return key};
      window.cancelAnimationFrame=key=>jobs.delete(key);
      // Virtual clock for screenshot ONLY. Real frame pacing is measured in a
      // separate, untouched browser context below. All marks use actual 3D drawing.
      window.advanceCoastFrames=(n,dt)=>{for(let i=0;i<n;i++){
        tick+=dt;const queue=jobs;jobs=new Map();for(const f of queue.values())f(tick);
      }};
      let seed=0x9347601;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    })()
    """
    all_metrics={}
    shots=['01-entry','02-front','03-chase','04-low','05-hood']
    def context(browser):
        return browser.new_context(viewport={'width':args.width,'height':args.height},
          device_scale_factor=1, reduced_motion='reduce',locale='zh-CN',timezone_id='UTC')
    def setup(page,url,errors,failed,frozen=False):
        page.set_default_timeout(180000)
        page.on('pageerror',lambda err:errors.append(str(err)))
        # Exclude expected routine lifecycle pseudo-requests, but fail any real asset load.
        page.on('requestfailed',lambda r:failed.append(f'{r.failure} {r.url}'))
        page.on('response',lambda r:failed.append(f'{r.status} {r.url}') if r.status>=400 else None)
        # RAF is frozen in image comparison, so use explicit interval polling.
        page.goto(url,wait_until='domcontentloaded',timeout=180000)
        page.wait_for_function('window.__coastReady===true',polling=50,timeout=180000)
        # A real GPU waits for several paints, projected optional uploads and final shader warm-up.
        # A frozen RAF plus 'networkidle' used to deadlock or test the loading poster.
        if frozen:
            page.wait_for_function('''()=>{window.advanceCoastFrames(1,1000/60);
                return window.__coastState().launchReady && !document.querySelector('#startBtn').disabled}''',polling=25,timeout=180000)
        else:
            page.wait_for_function('()=>window.__coastState().launchReady && !document.querySelector("#startBtn").disabled',polling=50,timeout=180000)
        page.wait_for_load_state('networkidle',timeout=90000)
        assert page.title() and page.locator('#startBtn').is_enabled()
    def validate_image(path):
        im=Image.open(path).convert('RGB')
        w,h=im.size
        core=im.crop((int(w*.30),int(h*.15),int(w*.82),int(h*.78))).resize((96,64))
        assert max(ImageStat.Stat(core).stddev)>8, 'blank or flat world, '+str(path)
    def shoot(page,dest,name,clean):
        # Temporarily hide DOM chrome (never 3D content). Same crop for both epochs.
        style=page.add_style_tag(content='#hud{visibility:hidden!important;}.sheet,.cockpit,.mast,.touch-pad{visibility:hidden!important}') if clean else None
        try:
            path=dest/(name+'.png');page.screenshot(path=path,timeout=180000);validate_image(path)
        finally:
            if style:style.evaluate('(e)=>e.remove()')
    def percentile(v,p):
        return sorted(v)[min(len(v)-1,round((len(v)-1)*p))]
    with sync_playwright() as pw:
        with contextlib.ExitStack() as stack:
            browser=pw.chromium.launch(headless=True,executable_path=args.chromium)
            stack.callback(browser.close)
            for label,url in [('before',args.before),('after',args.after)]:
                if not url:continue
                dest=args.output/label;dest.mkdir(exist_ok=True);errors=[];failed=[]
                with context(browser) as ctx:
                    ctx.add_init_script(fixed_raf)
                    ctx.add_init_script("try{localStorage.setItem('coast-gt-mute','1')}catch{}")
                    page=ctx.new_page();setup(page,url,errors,failed,frozen=True)
                    def state():return page.evaluate('window.__coastState()')
                    def advance(n,dt=1000/60):page.evaluate('([n,dt])=>window.advanceCoastFrames(n,dt)',[n,dt])
                    # Screenshot at fixed elapsed time and pose. If JS schedules
                    # fewer render calls at high FPS that does not change elapsed time.
                    advance(37);q=state();assert q['mode']=='menu'
                    if label=='after':
                        from urllib.parse import urlsplit,parse_qs
                        sel=parse_qs(urlsplit(url).query); car=sel.get('car',['930'])[0]; circ=sel.get('circuit',['ginestre'])[0]
                        assert q.get('carModel')==car and q.get('circuitId')==circ, 'requested content differs from actual selection'
                        assert q.get('contactOcclusion') is True,'car contact shadow not mounted'
                        if circ=='ginestre' and sel.get('weather',['clear'])[0]=='clear':
                            assert q.get('photographicSky') is True,'coastal HDR capture missing'
                    shoot(page,dest,shots[0],False);shoot(page,dest,shots[1],True)
                    # Trigger production DOM handler directly without Playwright's
                    # two-RAF stable-element requirement in the paused-clock context.
                    page.locator('#startBtn').dispatch_event('click');advance(34,100)
                    assert state()['mode']=='drive' and state()['countdown']==0
                    advance(50);shoot(page,dest,shots[2],False)
                    if label=='after':
                        page.keyboard.press('h');assert page.locator('#hud').get_attribute('data-clean')=='yes'
                        page.keyboard.press('h');assert page.locator('#hud').get_attribute('data-clean')=='no'
                    page.keyboard.press('c');advance(54);shoot(page,dest,shots[3],True)
                    page.keyboard.press('c');advance(54);shoot(page,dest,shots[4],True)
                    page.keyboard.down('w');advance(140);pre=state();assert pre['speed']>15
                    page.keyboard.down('n');advance(22);boost=state();assert boost['boostActive'] and boost['boostReserve']<1
                    page.keyboard.up('n');page.keyboard.up('w');page.keyboard.press('Escape')
                    paused=state()['time'];advance(30);assert state()['mode']=='paused' and state()['time']==paused
                    metrics={'viewport':[args.width,args.height],'renderer':page.evaluate("""()=>{const gl=document.getElementById('world').getContext('webgl2');const d=gl.getExtension('WEBGL_debug_renderer_info');return d?gl.getParameter(d.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)}"""),
                             'model':q.get('carModel'),'photoSky':q.get('photographicSky'),'sourceState':q['mode'],
                             'moving':pre,'boostSpeedKmh':boost['speed'],'drawCalls':boost['drawCalls']}
                if args.perf_frames:
                    # Actual rAF; do NOT feed artificial time or disable quality adaptation.
                    with context(browser) as ctx:
                        ctx.add_init_script("try{localStorage.setItem('coast-gt-mute','1')}catch{}")
                        page=ctx.new_page();setup(page,url,errors,failed);page.locator('#startBtn').click()
                        page.keyboard.down('w');page.wait_for_function('window.__coastState().time>1',polling=50,timeout=180000)
                        result=page.evaluate("""n=>new Promise(resolve=>{let prev=0,d=[];const t=x=>{if(prev)d.push(x-prev);prev=x;if(d.length>=n)resolve({samples:d,state:window.__coastState()});else requestAnimationFrame(t)};requestAnimationFrame(t)})""",args.perf_frames)
                        d=result['samples'];metrics['realRafMs']={'median':statistics.median(d),'p95':percentile(d,.95),'p99':percentile(d,.99),'n':len(d),'finalRenderScale':result['state']['renderScale']}
                metrics.update({'pageErrors':errors,'failedResponses':failed})
                (dest/'result.json').write_text(json.dumps(metrics,indent=2,ensure_ascii=False))
                assert not errors and not failed, (errors,failed)
                all_metrics[label]=metrics
    if len(all_metrics)==2:
        print('Producing dark contact sheets; no forced change metric is interpreted as artistic quality.')
        for name in shots:
            src=[Image.open(args.output/k/(name+'.png')).convert('RGB') for k in ['before','after']]
            thumb_w=600;thumb_h=round(thumb_w*args.height/args.width)
            sheet=Image.new('RGB',(2*thumb_w+27,thumb_h+47),(19,22,20));draw=ImageDraw.Draw(sheet)
            for i,(img,label) in enumerate(zip(src,['BEFORE','AFTER'])):
                x=9+i*(thumb_w+9);draw.text((x,9),label,fill=(216,210,190));sheet.paste(img.resize((thumb_w,thumb_h),Image.Resampling.LANCZOS),(x,33))
            sheet.save(args.output/(name+'-ab.jpg'),quality=92)
    print(json.dumps(all_metrics,indent=2,ensure_ascii=False))
if __name__=='__main__':main()
