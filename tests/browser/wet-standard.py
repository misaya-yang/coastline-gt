"""Replay immutable driver commands on the real animation loop of a local wet corner."""
import argparse
import base64
import hashlib
import json
import math
import os
from pathlib import Path
from statistics import mean
from time import perf_counter, sleep
from playwright.sync_api import sync_playwright
from local_case import case_url, read_hardware_webgl, verify_case

CASE = dict(scene='regional', circuit='desert', layout='classic', car='f40', weather='rain', quality='high')
MODES = ('classic', 'advanced', 'wheel')
VIEW = {'width': 960, 'height': 540}
MOBILE = {'width': 852, 'height': 393}
OBSERVER = """({commands, keepFrames, capture})=>{
 const pad={id:'Fixed standard gamepad fixture',index:0,mapping:'standard',connected:true,
   axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
 if(commands)Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad,null,null,null]});
 const set=(i,value)=>{pad.buttons[i].pressed=value>.5;pad.buttons[i].value=value;};
 const rows=[],samples=[],frames={};
 let index=0,previous=null,startStamp=null,finishedAt=null;
 const exposure=(key,row)=>{
   frames[key]={row,image:document.querySelector('#world').toDataURL('image/png').split(',')[1]};
 };
 const watch=stamp=>{
   const q=window.__coastState?.();
   if(capture&&q?.mode==='drive'&&q.countdown>0&&q.countdown<.20&&!frames.grid){
     exposure('grid',{s:q.s,position:q.position,camera:q.camera,cameraPosition:q.cameraPosition,fov:q.cameraFov});
   }
   if(q?.mode==='drive'&&q.countdown<=0){
     if(startStamp===null)startStamp=stamp;
     if(previous!==null&&stamp>previous)samples.push(stamp-previous);
     previous=stamp;
     if(commands){
       while(index+1<commands.length&&commands[index+1][0]<=q.time+1e-8)index++;
       const [at,steer,gas,brake]=commands[index];
       pad.axes[0]=Math.sign(steer)*(.13+.87*Math.abs(steer));
       set(6,brake);set(7,gas);
     }
     const row={time:q.time,stamp,s:q.s,speed:q.speed,yaw:q.yaw,driftAngle:q.driftAngle,
       steer:q.steer,brake:q.brake,throttle:q.throttle,impact:q.impact,
       onCourse:q.onCourse,postHits:q.postHits,rail:q.telemetry.rail,offroad:q.telemetry.offroad,
       longitudinalAccel:q.longitudinalAccel,lateralAccel:q.lateralAccel,
       abs:q.absActive,tcs:q.tcsActive,esp:q.espActive,position:q.position,camera:q.camera,
       cameraPosition:q.cameraPosition,fov:q.cameraFov,drawingBuffer:q.drawingBuffer,
       renderScale:q.renderScale,airborne:q.airborne,inputIndex:commands?index:null};
     rows.push(row);
     if(keepFrames&&q.wheels&&rows.length%4===1)row.wheels=q.wheels;
     if(capture){
       for(const [key,s] of [['approach',1785],['apex',1840],['exit',1868]]){
         if(!frames[key]&&q.s>=s)exposure(key,row);
       }
       if(!frames['first-loss']&&(!q.onCourse||q.impact>=.05||q.telemetry.rail>0||q.postHits>0)){
         exposure('first-loss',row);
       }
     }
   }
   if(q?.mode==='finished'&&finishedAt===null)finishedAt=stamp;
   window.wetAudit.finished=finishedAt!==null;
   window.wetAudit.seconds=startStamp===null?0:(stamp-startStamp)/1000;
   requestAnimationFrame(watch);
 };
 window.wetAudit={rows,samples,frames,finished:false,seconds:0};
 requestAnimationFrame(watch);
}"""


def load_inputs(path):
    data=json.loads(path.read_text())
    for name in ('early','full'):
        rows=data[name]
        assert len(rows)>100 and rows[0][0]==0
        assert all(a[0]<=b[0] for a,b in zip(rows,rows[1:]))
        assert all(math.isfinite(value) for row in rows for value in row)
    return data


def timing(samples):
    values=sorted(samples)
    if not values:
        return None
    n=len(values)
    p=lambda x:values[max(0,math.ceil(n*x)-1)]
    return dict(samples=n,avgFps=1000/mean(values),p50Ms=p(.5),p95Ms=p(.95),p99Ms=p(.99),
                onePercentLowFps=1000/mean(values[-max(1,math.ceil(n*.01)):]),maxMs=values[-1])


def set_up(browser,args,mode,device):
    mobile=device=='touch'
    view=MOBILE if mobile else VIEW
    context=browser.new_context(viewport=view,screen=view,device_scale_factor=2 if mobile else 1,
                                has_touch=mobile,is_mobile=mobile,locale='zh-CN')
    context.add_init_script("localStorage.setItem('coast-gt-mute','1')")
    page=context.new_page()
    issues=[]
    page.on('pageerror',lambda error:issues.append(str(error)))
    page.on('console',lambda msg:issues.append(msg.text) if msg.type=='error' else None)
    page.on('response',lambda r:issues.append(str(r.status)+' '+r.url) if r.status>=400 else None)
    url=case_url(args.url,CASE)+'&resolution=native'
    if mode!='classic':
        url+='&grip='+mode
    began=perf_counter()
    page.goto(url,wait_until='domcontentloaded')
    page.wait_for_function('window.__coastReady && __coastState().launchReady',timeout=120000)
    elapsed=(perf_counter()-began)*1000
    q=page.evaluate('__coastState()')
    verify_case(q,CASE)
    assert q['grip']==mode
    assert (q.get('wheels') is not None)==(mode=='wheel')
    assert q['camera']=='追车'
    gpu=read_hardware_webgl(page)
    stats=page.evaluate("""()=>{
      const t=performance.getEntriesByType('navigation')[0], c=document.querySelector('#world'),
        gl=c.getContext('webgl2');
      return {domMs:t.domContentLoadedEventEnd,loadMs:t.loadEventEnd,readyObservedMs:performance.now(),
        width:innerWidth,height:innerHeight,dpr:devicePixelRatio,
        css:[c.clientWidth,c.clientHeight],drawingBuffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],
        realRaf:Function.prototype.toString.call(window.requestAnimationFrame).includes('[native code]'),
        pointer:matchMedia('(pointer:coarse)').matches};
    }""")
    assert stats['realRaf']
    assert stats['pointer']==mobile
    return context,page,dict(url=url,mode=mode,device=device,gpu=gpu,cssViewport=view,nav=stats,
                            browser=browser.version,loadObservedWallMs=elapsed,appLoading=q['loading'],
                            initialBuffer=q['drawingBuffer'],initialScale=q['renderScale'],
                            errors=issues),issues


def start(page, mobile):
    page.locator('#bendPreset').select_option('hairpin',force=True)
    (page.locator('#practiceBtn').tap if mobile else page.locator('#practiceBtn').click)()
    page.wait_for_function("()=>__coastState().mode==='drive'&&__coastState().countdown===0",timeout=30000)


def brief_input(context,page,kind):
    # A fixed in/pedals/out sequence around the initial bend entry. All
    # controls use the real input bindings; the script never reads the pose.
    if kind=='keyboard':
        events=[(0,'KeyW',True),(2.30,'KeyD',True),(2.70,'KeyD',False),
                (2.75,'KeyW',False),(2.80,'KeyS',True),(3.30,'KeyS',False),(3.58,'KeyW',True),(4.50,'KeyW',False)]
        epoch=perf_counter()
        for at,key,down in events:
            sleep(max(0,epoch+at-perf_counter()))
            (page.keyboard.down if down else page.keyboard.up)(key)
        return events
    session=context.new_cdp_session(page)
    coords={}
    for i,name in enumerate(('throttle','right','brake')):
        css=('button[data-pedal="right"]' if name=='right' else f'[data-pedal="{name}"]')
        b=page.locator(css).bounding_box()
        assert b and b['width']>5 and b['height']>5, name
        coords[name]=dict(x=b['x']+b['width']*.50,y=b['y']+b['height']*.66,id=i)
    events=[(0,'touchStart',['throttle']),(2.30,'touchStart',['throttle','right']),
            (2.70,'touchEnd',['throttle']),(2.75,'touchEnd',[]),
            (2.80,'touchStart',['brake']),(3.30,'touchEnd',[]),
            (3.58,'touchStart',['throttle']),(4.50,'touchEnd',[])]
    epoch=perf_counter()
    for at,kind,points in events:
        sleep(max(0,epoch+at-perf_counter()))
        session.send('Input.dispatchTouchEvent',dict(type=kind,touchPoints=[coords[p] for p in points]))
    return events


def run(browser,args,mode,kind,trace):
    label=f'{mode}-{kind}'
    folder=args.output/label
    folder.mkdir(parents=True,exist_ok=True)
    device=kind if kind in ('keyboard','touch') else 'gamepad'
    context,page,meta,issues=set_up(browser,args,mode,device)
    try:
        commands=trace.get(kind)
        meta['input']={'samples':len(commands),'sourceSha256':args.input_sha} if commands else None
        page.evaluate(OBSERVER,dict(commands=commands,keepFrames=True,capture=args.screens))
        start(page,device=='touch')
        if not commands:
            meta['input']=brief_input(context,page,device)
        limit=args.seconds if commands else 5.0
        page.wait_for_function('n=>wetAudit.finished || wetAudit.seconds>=n',arg=limit,timeout=(limit+18)*1000)
        audit=page.evaluate('wetAudit')
        final=page.evaluate('__coastState()')
        rows=audit['rows']
        assert len(rows)>30 and all(row['camera']=='追车' for row in rows)
        assert rows[0]['s']==1753 or abs(rows[0]['s']-1753)<.5
        assert all(row['drawingBuffer']==rows[0]['drawingBuffer'] for row in rows)
        outside=lambda r:not r['onCourse'] or r['impact']>=.05 or r['rail']>0 or r['postHits']>0
        loss=next((row for row in rows if outside(row)),None)
        active=next((row for row in rows if row['s']>=1840),None)
        exit_sample=next((row for row in rows if row['s']>=1868),None)
        if device in ('keyboard','touch'):
            assert max(r['throttle'] for r in rows)>.4 and max(r['steer'] for r in rows)>.1
            assert max(r['brake'] for r in rows)>.4
            assert any(r['time']>4.5 and r['throttle']==0 and r['brake']==0 and abs(r['steer'])<.01 for r in rows)
        for key,shot in audit['frames'].items():
            (folder/f'{key}.png').write_bytes(base64.b64decode(shot.pop('image')))
        gl_error=page.evaluate("document.querySelector('#world').getContext('webgl2').getError()")
        meta.update(frames=rows,firstLoss=loss,apex=active,exit=exit_sample,final=final,
                    firstWorldImageMs=meta['appLoading'].get('warm'),controlCapture=args.screens,
                    actualBuffer=rows[0]['drawingBuffer'],shots=audit['frames'],glError=gl_error,
                    intervalsMs=audit['samples'],frameTimes=None if args.screens else timing(audit['samples']))
        assert not issues and not gl_error,(issues,gl_error)
        info=dict(mode=mode,kind=kind,finished=final['mode']=='finished',apex=active is not None,
                  exit=exit_sample is not None,loss=None if loss is None else [loss['s'],loss['speed']],
                  perf=meta['frameTimes'],readyMs=meta['firstWorldImageMs'],buffer=meta['actualBuffer'])
        print(json.dumps(info),flush=True)
        return info
    finally:
        (folder/'run.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
        context.close()


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--url',default='http://127.0.0.1:18315')
    p.add_argument('--inputs',type=Path,required=True)
    p.add_argument('--output',type=Path,required=True)
    p.add_argument('--modes',nargs='+',choices=MODES,default=MODES)
    p.add_argument('--inputs-kind',nargs='+',choices=('early','full','keyboard','touch'),default=('early','full'))
    p.add_argument('--seconds',type=int,default=13)
    p.add_argument('--screens',action='store_true',help='Capture station PNGs and omit performance statistics')
    p.add_argument('--chrome',default=os.getenv('CHROME_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    a=p.parse_args()
    trace=load_inputs(a.inputs)
    a.input_sha=hashlib.sha256(a.inputs.read_bytes()).hexdigest()
    a.output.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=a.chrome,headless=True,args=['--enable-gpu','--mute-audio'])
        summaries=[run(browser,a,mode,kind,trace) for mode in a.modes for kind in a.inputs_kind]
        browser.close()
    (a.output/'summary.json').write_text(json.dumps(summaries,indent=2)+'\n')


if __name__=='__main__':
    main()
