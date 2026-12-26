"""On-track check of the selected fitted cockpit. Native rAF, unmodified game loop and actual pad input."""
import argparse
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
from local_case import read_hardware_webgl, case_url

def run(play, args):
    case = dict(circuit=args.circuit, car=args.car, layout=args.layout or ('classic' if args.circuit in ('akina','yunling') else 'grand'),
                weather=args.weather, quality=args.quality, scene='regional')
    url = case_url(args.url,case)+'&grip=wheel'
    if args.quality=='high':
        url+='&resolution=1080p'
    if args.day:
        url+='&time=day'
    out = args.output
    out.mkdir(exist_ok=True,parents=True)
    errors=[]
    viewport=dict(width=844,height=390) if args.phone else dict(width=1920,height=1080)
    review=dict(url=url,case=case,viewport=viewport,touch=args.touch,frames={},errors=errors)
    with play.chromium.launch(channel='chrome',headless=True,args=['--enable-gpu','--mute-audio']) as browser:
        opts=dict(record_video_dir=out,record_video_size=viewport) if args.video else {}
        ctx=browser.new_context(viewport=viewport,device_scale_factor=2 if args.phone else 1,has_touch=args.touch,is_mobile=args.phone,**opts)
        page=ctx.new_page()
        page.set_default_timeout(42000)
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text[:950]) if m.type=='error' else None)
        page.on('console',lambda m:print(m.text[:400],flush=True) if m.type in ('error','warning') and 'GL Driver Message' not in m.text else None)
        page.goto(url)
        page.wait_for_function('window.__coastState?.().launchReady')
        review['gpu']=read_hardware_webgl(page)
        page.evaluate(Path(__file__).with_name('line-driver.js').read_text(),106)
        page.locator('#startBtn').click()
        page.evaluate("""()=>{window.samples=[];let t=-1;function pump(){
          driveInput();const s=__coastState();
          if(s.mode==='drive'&&s.time>t){
            t=s.time;samples.push([performance.now(),t,s.s,s.speed,s.camera,s.cockpit?.turn,s.cockpit?.wiper?.angle,
              s.wheels?.map(q=>q.normalLoad),s.onCourse,s.impact,s.cockpit?.driver,s.cockpit?.speedNeedle])}
          requestAnimationFrame(pump);
        }pump()}""")
        page.keyboard.press('b')
        page.wait_for_function("window.__coastState().cockpit!==null")
        def snap(tag):
            state=page.evaluate('''()=>({...__coastState(),gl:document.querySelector('#world').getContext('webgl2').getError()})''')
            print(tag,state['camera'],state['drawingBuffer'],round(state['speed'],2),state['cockpit'],flush=True)
            review['frames'][tag]=state
            page.screenshot(path=out/(tag+'.png'))
            assert state['gl']==0 and state['grip']=='wheel' and len(state['wheels'])==4
            assert state['carModel']==args.car and state['weather']==args.weather and state['layout']==case['layout']
            if args.quality=='high':
                assert state['drawingBuffer']==[1920,1080]
        page.wait_for_function('__coastState().time>0.3')
        snap('grid')
        page.wait_for_function('__coastState().time>3')
        snap('accelerate')
        if args.weather=='rain':
            page.wait_for_function("goal=>Math.abs(__coastState().cockpit?.wiper?.angle-goal)<.105",
                                   arg=-.25 if args.car=='gtr' else .51)
            snap('wipe')
        page.wait_for_function('t=>__coastState().time>t',arg=args.seconds)
        snap('driving')
        page.keyboard.down('v')
        page.wait_for_function("__coastState().camera==='侧后跟拍'&&!__coastState().cockpit")
        snap('exterior')
        page.keyboard.up('v')
        page.wait_for_function('__coastState().cockpit!==null')
        page.keyboard.press('c')
        page.wait_for_function("__coastState().camera==='追车'&&__coastState().cameraNear===.12")
        snap('chase')
        button=page.locator('#viewBtn')
        if args.touch:
            session=ctx.new_cdp_session(page)
            b=button.bounding_box()
            session.send('Input.dispatchTouchEvent', dict(type='touchStart',touchPoints=[
                dict(x=b['x']+.5*b['width'],y=b['y']+.5*b['height'])]))
            page.wait_for_timeout(570)
            session.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
        else:
            button.click(delay=560)
        page.wait_for_function('__coastState().cockpit!==null')
        page.evaluate("()=>{navigator.getGamepads()[0].buttons[11].value=1}")
        page.wait_for_function("__coastState().camera==='追车'&&!__coastState().cockpit")
        page.evaluate("()=>{navigator.getGamepads()[0].buttons[11].value=0}")
        button.tap() if args.touch else button.click()
        page.wait_for_function("__coastState().camera==='低机位'")
        review['samples']=page.evaluate('samples')
        if args.video:
            page.close()
            page.video.save_as(out/'drive.webm')
            page.video.delete()
        ctx.close()
    (out/'drive.json').write_text(json.dumps(review,ensure_ascii=False,indent=1))
    assert not errors,errors
    assert review['frames']['driving']['speed']>32 and (review['frames']['driving']['cockpit'].get('speedNeedle') or review['frames']['driving']['cockpit'].get('tachNeedle'))
    assert all(q[8] and not q[9] for q in review['samples'])
    cabin=review['frames']['driving']['cockpit']
    assert cabin['driver']
    assert max(abs(q[5] or 0) for q in review['samples'])<=1.10
    if args.quality!='high':
        assert not cabin['mirrors']
    elif args.circuit=='forest' and args.car in ('chiron','f40'):
        assert cabin['mirrors'] and cabin['mirrors']['drawn']>0
    if args.weather=='rain':
        angles=[q[6] for q in review['samples'] if q[6] is not None]
        blades=review['frames']['driving']['cockpit']['wiper']['blades']
        assert blades==(1 if args.car in ('f40','svj') else 2)
        if args.car=='gtr':
            assert max(angles)>.18 and min(angles)<-1.46
        else:
            assert max(angles)>1.12 and min(angles)<(-1.4 if blades==1 else .02)
    else:
        assert all(q[6] is None for q in review['samples'])

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--url',required=True)
    p.add_argument('--output',type=Path,required=True)
    p.add_argument('--car',choices=['f40','chiron','930','r8','svj','amggt','gtr','gt3'],default='f40')
    p.add_argument('--weather',choices=['rain','fog','clear'],default='rain')
    p.add_argument('--circuit',default='forest')
    p.add_argument('--layout',choices=['classic','grand'],help='Override the legacy camera test route')
    p.add_argument('--quality',choices=['high','eco','low'],default='high')
    p.add_argument('--seconds',type=float,default=8)
    p.add_argument('--day',action='store_true')
    p.add_argument('--video',action='store_true')
    p.add_argument('--touch',action='store_true')
    p.add_argument('--phone',action='store_true',help='Emulate 844×390 CSS with a touch screen at 2x DPR')
    args=p.parse_args()
    if args.phone:
        if args.quality=='high' or args.video:
            p.error('For landscape captures select --quality low or eco without --video')
        args.touch=True
    with sync_playwright() as pw:
        run(pw,args)
