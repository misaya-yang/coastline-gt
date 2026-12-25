"""Run full playable alignments, save real WebGL frames and verify the finish and ghost.

Use a separate unmodified rAF run for performance. Browser time here advances
in constant increments, never by editing game state or injecting car poses.
"""
import argparse
import base64
import hashlib
import math
import struct
import json
import os
from pathlib import Path
import runpy
from playwright.sync_api import sync_playwright
from local_case import REGIONAL_CARS, case_url, read_hardware_webgl, verify_case

HERE = Path(__file__).parent
CARS = {**REGIONAL_CARS, 'desert':'f40'}
COURSES = [c for c in CARS if c!='akina']
CLOCK = runpy.run_path(str(HERE/'drive-replay.py'))['CLOCK'].replace("toDataURL('image/jpeg',0.95)", "toDataURL('image/png')")
FOLLOW = """([target,hz])=>{
 for(let i=0;i<50;i++){
   const s=__coastState();
   if(s.postHits || s.telemetry.rail || s.telemetry.offroad || !s.onCourse || s.impact>=.05)
      throw Error('contact at '+s.s+' m, '+s.speed+' km/h');
   window.topKmh=Math.max(window.topKmh||0,s.speed);
   if(s.mode==='finished'||s.s>=target)return true;
   if(s.mode!=='drive')throw Error(s.mode+' at '+s.s);
   advance(1,1000/hz);
 }
 return false;
}"""


def verify_ghost(page, dest, data, initial):
    """Verify recovery from persisted data and observe the rendered ghost on the next grid."""
    assert data and data['raw']
    rec=json.loads(data['raw'])
    assert len(rec['splits'])==5 and all(a<b for a,b in zip(rec['splits'],rec['splits'][1:]))
    assert all(a[0]<b[0] for a,b in zip(rec['frames'],rec['frames'][1:]))
    assert abs(rec['frames'][-1][0]-rec['time'])<.002
    original=hashlib.sha256(data['raw'].encode()).hexdigest()
    (dest/'record.json').write_text(data['raw'])
    page.reload(wait_until='domcontentloaded')
    page.wait_for_function("()=>{advance(1);return window.__coastReady&&__coastState().launchReady}",polling=25,timeout=120000)
    loaded=page.evaluate('__coastState()')
    assert (loaded['grip'],loaded['layout'])==(initial['grip'],initial['layout'])
    assert abs(loaded['best']-rec['time'])<.000001
    assert page.evaluate('(key)=>localStorage[key]',data['key'])==data['raw']
    page.evaluate('''async()=>{
      const T=await import('three');
      const draw=T.Scene.prototype.onAfterRender;
      T.Scene.prototype.onAfterRender=function(...args){
        draw.apply(this,args);
        const ghost=this.getObjectByName('Best lap ghost');
        if(!ghost || !ghost.visible) return;
        window.renderedGhost={
          time:__coastState().time,position:ghost.position.toArray(),
          yaw:ghost.rotation.y,children:ghost.children.length
        };
      };
    }''')
    page.locator('#startBtn').dispatch_event('click')
    samples=page.evaluate('''()=>{
      const output=[];
      for(let i=0;i<155;i++){
        advance(1,1000/30);
        if(window.renderedGhost&&(!output.length||renderedGhost.time>output.at(-1).time+.20))
          output.push(renderedGhost);
      }
      return output;
    }''')
    assert len(samples)>2 and all(item['children']>0 for item in samples)
    distances=[]
    for frame in samples:
        left,right=rec['frames'][0:2]
        for a,b in zip(rec['frames'],rec['frames'][1:]):
            if a[0]<=max(0,frame['time']-1/120)<=b[0]:
                left,right=a,b
                break
        damp=max(0,min(1,(max(0,frame['time']-1/120)-left[0])/(right[0]-left[0])))
        expected=[a+(b-a)*damp for a,b in zip(left[1:4],right[1:4])]
        distances.append(sum((a-b)**2 for a,b in zip(frame['position'],expected))**.5)
    assert max(distances)<1.10, distances
    png=page.evaluate("()=>{advance(1);return document.querySelector('#world').toDataURL('image/png').split(',')[1]}")
    (dest/'ghost-reloaded.png').write_bytes(base64.b64decode(png))
    (dest/'ghost-reloaded.json').write_text(json.dumps(dict(
      sourceSha256=original,storageKey=data['key'],reloadedBest=loaded['best'],checkpointSplits=rec['splits'],
      recordedFrames=len(rec['frames']),renderedSamples=samples,maxPositionErrorM=max(distances)
    ),indent=2))
    print('Ghost reloaded','samples',len(samples),'maxPositionErrorM',round(max(distances),3),flush=True)


def drive(browser,args,route):
    case=dict(circuit=route,scene='regional',quality=args.quality,car=args.car or CARS[route],weather=args.weather)
    if not args.classic:
        case['layout']='grand'
    url=case_url(args.url,case)+'&resolution=native'
    if route=='akina' and args.time:
        url+='&time='+args.time
    if args.grip!='classic':
        url+='&grip='+args.grip
    dest=args.output/route
    dest.mkdir(exist_ok=True,parents=True)
    errors,warnings,frames=[],[],[]
    viewport=dict(width=args.width,height=round(args.width*9/16))
    context=browser.new_context(viewport=viewport,device_scale_factor=1,locale='zh-CN')
    context.add_init_script(CLOCK)
    context.add_init_script("localStorage.setItem('coast-gt-mute','1')")
    page=context.new_page()
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('console',lambda m:errors.append(m.text) if m.type=='error' else warnings.append(m.text) if m.type=='warning' else None)
    page.on('response',lambda r:errors.append(str(r.status)+' '+r.url) if r.status>=400 else None)
    page.on('requestfailed',lambda req:errors.append(req.url))
    report=dict(case=case,url=url,viewport=viewport,browser=browser.version,controlledHz=args.hz,
                frames=frames,errors=errors,warnings=warnings,feedback=args.feedback,targetKmh=args.speed)
    try:
        page.goto(url,wait_until='domcontentloaded')
        page.wait_for_function("()=>{advance(1);return window.__coastReady&&__coastState().launchReady}",polling=25,timeout=120000)
        start=page.evaluate('__coastState()')
        verify_case(start,case)
        if route=='akina' and args.time:
            assert start['timeOfDay']==args.time
        assert start['grip']==args.grip
        if args.grip=='wheel':
            assert [q['id'] for q in start['wheels']]==['FL','FR','RL','RR']
        assert start['layout']==case.get('layout','classic')
        report.update(length=start['trackLength'],gpu=read_hardware_webgl(page))
        page.evaluate((HERE/'line-driver.js').read_text(),dict(goalKmh=args.speed,feedback=args.feedback))
        page.locator('#startBtn').dispatch_event('click')
        if args.cockpit:
            page.keyboard.press('b')
            page.wait_for_function("()=>{advance(1);return !!__coastState().cockpit}",polling=30,timeout=20000)
        stations=args.stations or list(range(92,int(start['trackLength'])-25,args.station_spacing))
        assert sorted(stations)==stations and stations[-1]<start['trackLength']-8
        last=0
        for slot,goal in enumerate([*stations,float(start['trackLength']+5)]):
            finish=goal>start['trackLength']
            if not finish:
                if args.varied and slot%3==1:page.keyboard.down('v')
                if args.varied and slot%3==2:
                    page.keyboard.press('c')
                    page.keyboard.press('c')
            for _ in range(int(40+(goal-last)*args.hz/150)):
                if page.evaluate(FOLLOW,[goal,args.hz]):
                    break
            else:
                raise RuntimeError('Unreached station '+str(goal))
            if errors:raise RuntimeError(errors[0])
            if finish:break
            state,payload=page.evaluate('replayFrame()')
            extra=page.evaluate('__coastState()')
            assert extra['mode']=='drive'
            expected=list(viewport.values())
            if args.quality=='low':
                # A DPR 1 desktop in low mode always uses the adaptive 720p
                # budget, even if the URL requests native high resolution.
                scale=extra['renderScale']
                assert extra['resolution']=='adaptive' and .55<=scale<=1, extra
                ratio=scale*min(1.,math.sqrt((1280*720)/(viewport['width']*viewport['height'])))
                expected=[math.floor(d*ratio) for d in viewport.values()]
            actual=page.evaluate("""()=>{const gl=document.getElementById('world').getContext('webgl2');
                return [gl.drawingBufferWidth,gl.drawingBufferHeight]}""")
            png=list(struct.unpack('>II',base64.b64decode(payload[:32])[16:24]))
            assert actual==extra['drawingBuffer']==png==expected,(actual,extra['drawingBuffer'],png,expected)
            assert state['onCourse'] and state['speed']>5
            if args.cockpit:
                assert extra['camera']=='驾驶舱'
            name=f'{goal:04d}.png'
            (dest/name).write_bytes(base64.b64decode(payload))
            frames.append(dict(state,file=name,position=extra['position'],cameraPosition=extra['cameraPosition'],
                               cameraFov=extra['cameraFov'],wheels=extra.get('wheels'),cockpit=extra.get('cockpit'),surface=extra['roadSurface'],buffer=extra['drawingBuffer']))
            if args.varied and slot%3==1:page.keyboard.up('v')
            if args.varied and slot%3==2:page.keyboard.press('c')
            last=goal
            print(route,name,round(state['s'],1),round(state['speed'],1),state['camera'],flush=True)
        end=page.evaluate('__coastState()')
        verify_case(end,case)
        report.update(end=end,peakKmh=page.evaluate('topKmh'),glError=page.evaluate(
            "document.getElementById('world').getContext('webgl2').getError()"))
        slots=page.evaluate("""()=>Object.keys(localStorage).filter(k=>/^coast-gt-(lap|record)/.test(k)).map(k=>{
          const t=JSON.parse(localStorage[k]);return {key:k,time:t.time,last:t.frames.at(-1)[0],count:t.frames.length}
        })""")
        report['records']=slots
        assert end['mode']=='finished' and end['lapProgress']==1 and end['checkpoint']==end['checkpointTotal']==5
        assert end['newBest'] and len(slots)==1 and abs(slots[0]['last']-end['time'])<.002
        assert (':grand-v1' in slots[0]['key'])!=args.classic
        assert (':wheel-v1' in slots[0]['key'])==(args.grip=='wheel')
        assert (':grip-advanced' in slots[0]['key'])==(args.grip=='advanced')
        assert report['glError']==0 and not errors
        if args.reload_ghost:
            key=slots[0]['key']
            verify_ghost(page,dest,dict(key=key,raw=page.evaluate('(k)=>localStorage[k]',key)),start)
            assert not errors
        print(route,'finished',round(end['time'],3),slots[0]['key'],len(warnings),'warnings',flush=True)
    except Exception as e:
        errors.append(str(e))
        raise
    finally:
        (dest/'drive.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
        context.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url',default='http://127.0.0.1:8090')
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--chrome',default=os.environ.get('CHROME_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    parser.add_argument('--circuits',choices=list(CARS),nargs='+')
    parser.add_argument('--weather',choices=['clear','rain','fog'],default='clear')
    parser.add_argument('--quality',choices=['low','high'],default='high')
    parser.add_argument('--speed',type=int,default=134)
    parser.add_argument('--hz',type=int,choices=[15,20,30,60],default=30)
    parser.add_argument('--width',type=int,default=1440)
    parser.add_argument('--car')
    parser.add_argument('--grip',choices=['classic','advanced','wheel'],default='classic')
    parser.add_argument('--cockpit',action='store_true')
    parser.add_argument('--reload-ghost',action='store_true',help='Reload and measure the displayed ghost against saved frames')
    parser.add_argument('--feedback',choices=['none','yaw','slip'],default='none',help='Optional closed-loop steering and throttle feedback on the test controller')
    parser.add_argument('--classic',action='store_true')
    parser.add_argument('--varied',action='store_true')
    stations=parser.add_mutually_exclusive_group()
    stations.add_argument('--stations',nargs='+',type=int)
    stations.add_argument('--station-spacing',type=int,default=460,
                          help='Sample the entire lap at this interval in metres, starting at 92 m')
    parser.add_argument('--time',choices=['day','night'],help='Override time on the Akina pass only')
    args=parser.parse_args()
    if args.station_spacing<1:
        parser.error('Station spacing must be a positive whole number of metres')
    if args.cockpit and (args.varied or args.car not in ('chiron','f40')):
        parser.error('Cockpit requires --car f40 or chiron, without --varied')
    if not args.circuits:
        args.circuits=list(CARS) if args.classic else COURSES
    if 'akina' in args.circuits and not args.classic:
        parser.error('Akina has only its original pass')
    failed=[]
    with sync_playwright() as api:
        browser=api.chromium.launch(executable_path=args.chrome,args=['--enable-gpu','--mute-audio'])
        for route in args.circuits:
            try:
                drive(browser,args,route)
            except Exception as e:
                print(route,'FAIL',str(e)[:250],flush=True)
                failed.append(route)
        browser.close()
    if failed:raise SystemExit('Failed on '+','.join(failed))

if __name__=='__main__':
    main()
