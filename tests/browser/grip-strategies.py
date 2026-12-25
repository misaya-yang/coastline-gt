#!/usr/bin/env python3
"""Four production-input strategies against the same physical practice corner."""

import argparse
import base64
import hashlib
import json
import math
import os
from pathlib import Path
import runpy
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
from local_case import case_url, read_hardware_webgl, verify_case

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
SOLVER_FILES = ('src/app/main.mjs','src/driving/physics.mjs','src/driving/grip-assists.mjs',
                'src/driving/driver-settings.mjs','src/driving/workshop-drive.mjs','src/workshop/performance.mjs')
CLOCK = runpy.run_path(str(HERE / 'drive-replay.py'))['CLOCK']
STRATEGIES = ('full', 'early', 'late', 'trail')
CASES = {
    'desert-dry-stock': ('desert', 'f40', 'clear', 'hairpin', 86, 61, None),
    'desert-wet-stock': ('desert', 'f40', 'rain', 'hairpin', 86, 53, None),
    'desert-dry-tuned': ('desert', 'f40', 'clear', 'hairpin', 86, 61, {
        'engine': 'r8', 'gearbox': 'race', 'tires': 'track', 'brakes': 'race', 'suspension': 'track'}),
    'desert-wet-tuned': ('desert', 'f40', 'rain', 'hairpin', 86, 53, {
        'engine': 'r8', 'gearbox': 'race', 'tires': 'street', 'brakes': 'sport'}),
    'bayin-gravel-stock': ('bayin', 'r8', 'clear', 'ridge', 77, 43, None),
    'bayin-gravel-tuned': ('bayin', 'r8', 'clear', 'ridge', 77, 43, {
        'engine': 'f40', 'gearbox': 'sport', 'tires': 'rally', 'brakes': 'sport', 'suspension': 'rally'}),
}
PRIMARY_CASES = list(CASES)
CASES['bayin-gravel-rally-stock-engine'] = ('bayin', 'r8', 'clear', 'ridge', 77, 43, {
    'gearbox': 'sport', 'tires': 'rally', 'brakes': 'sport', 'suspension': 'rally'})



def crossing(rows, point):
    for a, b in zip(rows, rows[1:]):
        if a['s'] <= point < b['s'] and b['s'] - a['s'] < 5:
            ratio = (point-a['s']) / (b['s']-a['s'])
            return {k: a[k]+ratio*(b[k]-a[k]) for k in ('time', 'speed', 'lateral')}
    return None


def report_run(rows, final, section, hz):
    gates = {name: crossing(rows, section[key]) for name, key in
             [('commonEntry','gate'),('turnIn','entry'),('apex','apex'),('exit','exit')]}
    window = [row for row in rows if section['gate'] <= row['s'] <= section['end']]
    if not window:
        window = rows
    peak_angle = max(math.degrees(abs(row['driftAngle'])) for row in window)
    contacts = []
    for a,b in zip(rows,rows[1:]):
        if b['impact']>.12 and b['impact']-a['impact']>.035 and (not contacts or b['time']-contacts[-1]['time']>.38):
            contacts.append({'time':b['time'],'s':b['s'],'speed':b['speed'],'impact':b['impact']})
    complete = final['mode']=='finished'
    result = final['practice']['result']
    no_departure = all(r['onCourse'] and r['impact'] <= .12 for r in rows)
    details = {**gates,'finished':complete,'timedSec':final['time'] if complete else None,
               'cleanSec':final['time'] if complete and no_departure else None,
               'validSec':final['time'] if complete and result and result['status']!='unranked' else None,
               'classification':result,'contacts':contacts,
               'recordedSec':final['time'],'maxStation':max(r['s'] for r in rows),
               'maxImpact':max(r['impact'] for r in rows),'maxLatM':max(abs(r['lateral']) for r in rows),
               'offCourseSec':sum(not r['onCourse'] for r in rows)/hz,
               'bodySlipOver8DegSec':sum(abs(r['driftAngle'])>math.radians(8) and r['speed']>15 for r in window)/hz,
               'peakBodySlipDeg':peak_angle,'hardestBrakeMS2':min(r['longitudinalAccel'] for r in window),
               'lowestLateralReserve':{
                    key:min(r['tyres'][key] for r in window)
                    for key in ('frontLateralReserve','rearLateralReserve') if key in window[0]['tyres']},
               'assistSeconds':{key:sum(r[key] for r in window)/hz for key in ('absActive','tcsActive','espActive')},
               'apexSurface':min(rows,key=lambda row:abs(row['s']-section['apex']))['roadSurface']}
    return details


def dispatch_end(page):
    mode = page.evaluate('__coastState().mode')
    if mode=='drive':
        page.keyboard.press('Escape')
        mode = page.evaluate('__coastState().mode')
    if mode=='paused':
        page.locator('#pauseMenuBtn').dispatch_event('click')
    elif mode=='finished':
        page.locator('#soloBtn').dispatch_event('click')
    assert page.evaluate('__coastState().mode')=='menu'


def run_case(browser,args,name):
    route,car,weather,section_id,target,apex,build=CASES[name]
    case=dict(scene='regional',circuit=route,car=car,weather=weather,quality='high')
    url=case_url(args.url,case)+'&resolution=native&grip=advanced'
    if args.without_assists:
        url+='&abs=0&tcs=0&esp=0'
    dest=args.output/name
    dest.mkdir(exist_ok=True,parents=True)
    viewport={'width':args.width,'height':round(args.width*9/16)}
    with browser.new_context(viewport=viewport,device_scale_factor=1) as ctx:
        ctx.add_init_script(CLOCK)
        ctx.add_init_script("localStorage.setItem('coast-gt-mute','1')")
        if build:
            data=json.dumps(dict(version=1,carId=car,current=build,saves=[]))
            ctx.add_init_script(f"localStorage.setItem('coast-gt-workshop-v1:{car}',{json.dumps(data)})")
        page=ctx.new_page()
        issues=[]
        page.on('pageerror',lambda error:issues.append(str(error)))
        page.on('console',lambda msg:issues.append(msg.text) if msg.type=='error' else None)
        page.on('response',lambda r:issues.append(f'{r.status} {r.url}') if r.status>=400 else None)
        page.goto(url,wait_until='domcontentloaded')
        page.wait_for_function('()=>{advance(1);return window.__coastReady&&__coastState().launchReady}',polling=25,timeout=90_000)
        initial=page.evaluate('__coastState()')
        verify_case(initial,case)
        assert initial['assists'] is not None,'Advanced driving solver was not selected'
        assert all(initial['assists'][k] is not args.without_assists for k in ('abs','tcs','esp'))
        assert not initial['manualTransmission']
        assert initial['engineAudioDonor']==((build or {}).get('engine',car))
        sections=page.evaluate((HERE/'grip-strategy-input.js').read_text(),
                               dict(sectionId=section_id,targetKmh=target,apexKmh=apex,loose=route=='bayin',hz=args.hz))
        gpu=read_hardware_webgl(page)
        solver = {p: hashlib.sha256((REPO/p).read_bytes()).hexdigest() for p in SOLVER_FILES}
        summary=dict(case=case,build=build,url=url,section=sections,assists=initial['assists'],solver=solver,
                     gpu=gpu,browser=browser.version,viewport=viewport,drawingBuffer=initial['drawingBuffer'],
                     controlledHz=args.hz,targetApproachKmh=target,targetApexKmh=apex,strategies={},errors=issues)
        for strategy in STRATEGIES:
            page.locator('#bendPreset').select_option(section_id,force=True)
            page.evaluate('resetStrategy',strategy)
            page.locator('#practiceBtn').dispatch_event('click')
            page.wait_for_function("""()=>__coastState().mode==='drive'&&__coastState().raceMode==='practice'""",polling=20)
            before=page.evaluate('__coastState()')
            assert before['practice']['id']==section_id and before['position'] and before['speed']<.01
            video=name in args.video and strategy=='trail'
            enc=None
            if video:
                enc=subprocess.Popen([
                    'ffmpeg','-nostdin','-v','error','-y','-f','mjpeg','-framerate',str(min(30,args.hz)),
                    '-i','pipe:0','-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p',
                    '-movflags','+faststart',str(dest/f'{strategy}.mp4')
                ],stdin=subprocess.PIPE)
            rows,frames=[],[]
            try:
                for _ in range(90):
                    batch=page.evaluate('([n,video])=>strategyFrames(n,video)',[18,video])
                    rows.extend(batch['frames'])
                    for shot in batch['stills']:
                        frame=base64.b64decode(shot.pop('file'))
                        assert frame.startswith(b'\x89PNG\r\n\x1a\n')
                        filename=f'{strategy}-{shot["key"]}.png'
                        (dest/filename).write_bytes(frame)
                        frames.append(dict(shot,file=filename))
                    if enc:
                        for frame in batch['video']:
                            enc.stdin.write(base64.b64decode(frame))
                    if batch['done']:
                        break
                else:
                    raise RuntimeError('The controlled driver exceeded the iteration limit')
            finally:
                if enc:
                    enc.stdin.close()
                    assert enc.wait()==0
            final=page.evaluate('__coastState()')
            assert rows and final['practice']['id']==section_id
            assert final['drawingBuffer']==list(viewport.values())
            result=report_run(rows,final,sections,args.hz)
            (dest/f'{strategy}.json').write_text(json.dumps(
                dict(result=result,frames=frames,initial=before,final=final,rows=rows),ensure_ascii=False,indent=2)+'\n')
            summary['strategies'][strategy]=result
            print(name,strategy,result['classification'],round(result['recordedSec'],3),
                  [round(v['speed'],1) if v else '-' for v in
                   (result['commonEntry'],result['turnIn'],result['apex'],result['exit'])],
                  'impact',round(result['maxImpact'],3),'offcourse',round(result['offCourseSec'],2),flush=True)
            dispatch_end(page)
        common=[v['commonEntry'] for v in summary['strategies'].values()]
        summary['commonEntryMaxKmhGap']=max(x['speed'] for x in common)-min(x['speed'] for x in common)
        summary['glError']=page.evaluate("document.querySelector('#world').getContext('webgl2').getError()")
        summary['worktreeChangedDuringCase']=any(
            hashlib.sha256((REPO/p).read_bytes()).hexdigest()!=expected for p,expected in solver.items())

        (dest/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
        assert summary['commonEntryMaxKmhGap']<.12,'Strategies had different pre-corner entry speed'
        assert max(x['lateral'] for x in common)-min(x['lateral'] for x in common)<.06,'Different start trajectory'
        assert not summary['glError'] and not issues


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url',default='http://127.0.0.1:8090')
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--cases',nargs='+',choices=CASES,default=PRIMARY_CASES)
    parser.add_argument('--video',nargs='+',choices=CASES,default=['desert-wet-stock'])
    parser.add_argument('--width',type=int,default=864)
    parser.add_argument('--hz',type=int,choices=[30,60],default=30)
    parser.add_argument('--without-assists',action='store_true')
    parser.add_argument('--chrome',default=os.environ.get(
        'CHROME_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    args=parser.parse_args()
    if urlsplit(args.url).hostname not in ('localhost','127.0.0.1','::1'):
        parser.error('Use a local game server')
    failures=[]
    with sync_playwright() as api:
        browser=api.chromium.launch(executable_path=args.chrome,headless=True,args=['--enable-gpu'])
        try:
            for name in args.cases:
                try:
                    run_case(browser,args,name)
                except Exception as ex:
                    failures.append(name)
                    print(name,'FAILED',str(ex),flush=True)
        finally:
            browser.close()
    if failures:
        raise SystemExit('Incomplete cases: '+', '.join(failures))


if __name__=='__main__':
    main()
