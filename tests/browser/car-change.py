"""Live WebGL car exchanges, same-build studio returns, and failure recovery."""
import argparse
import json
import os
from pathlib import Path
from time import perf_counter
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright
from local_case import case_url, read_hardware_webgl


def exchange(page, output, quality):
    ready = """id=>{const s=window.__coastState?.();return s?.launchReady&&s.carModel===id&&
              s.mode==='menu'&&!document.querySelector('#startBtn').disabled}"""
    report = {'hardware': read_hardware_webgl(page), 'changes': []}
    page.evaluate("""()=>{
      const canvas=document.querySelector('#world'),gl=canvas.getContext('webgl2'),reader=window.__coastState;
      window.sameWorld=()=>reader===window.__coastState&&document.querySelector('#world')===canvas&&
        gl===canvas.getContext('webgl2')&&!gl.isContextLost()&&gl.getError()===gl.NO_ERROR;
    }""")
    before = page.evaluate('__coastState()')
    assert before['quality']==quality and before['drawingBuffer']==[1280,720]
    requests,studio_requests = [],[]
    def observe(r):
        # The showroom imports the route survey modules for its SVG and two
        # existing city scans for the floor. It must never load a race scene.
        (requests if r.frame==page.main_frame else studio_requests).append(urlsplit(r.url).path)
    page.on('request', observe)

    def verify(model):
        assert page.evaluate('window.sameWorld?.()'), 'Track document, canvas or WebGL context changed'
        s = page.evaluate('__coastState()')
        for key in ['loading', 'layout', 'circuitId', 'weather', 'weatherSeed', 'trackLength', 'drawingBuffer', 'grip']:
            assert s.get(key) == before.get(key), key
        assert s['carModel'] == model == s['requestedCarModel'] and not s['carFallback']
        if not s['workshop']:
            assert s['engineAudioDonor'] == model
        assert s['recordKey'] != before['recordKey'] or model == '930'
        for url in [page.url, page.locator('#garageLink').evaluate('a=>a.href')]:
            assert parse_qs(urlsplit(url).query)['car'] == [model], url
        world = [r for r in requests if r.startswith(('/assets/terrain/', '/assets/track/', '/src/world/'))]
        assert not world, world
        assert not [r for r in studio_requests if r.startswith(('/assets/terrain/','/assets/track/'))
                    and not r.endswith('.mjs') and r not in ('/assets/terrain/regions/city-albedo.webp',
                                                           '/assets/terrain/regions/city-relief.webp')]
        assert '/src/app/main.mjs' not in studio_requests
        return s

    def select(model, fail=False):
        page.click('#setupBtn')
        assert page.locator('#setupCar').input_value() == page.evaluate('__coastState().carModel')
        page.click('#setupCar-'+model)
        expect(page.locator('#applySetup')).to_have_text('原地换车')
        requests.clear()
        start = perf_counter()
        page.click('#applySetup')
        if fail:
            expect(page.locator('#setupWarning')).to_contain_text('未能装配', timeout=30000)
            return
        page.wait_for_function(ready, arg=model, timeout=60000)
        ms = round((perf_counter()-start)*1000)
        s = verify(model)
        report['changes'].append({'model':model,'wait_ms':ms,'network':len(requests),
                                  'gpu':s['gpuMemory'],'slot':s['recordKey'],'phases':s['carSwitch']})
        print('exchange:', report['changes'][-1], flush=True)

    def drive(model, mode, view):
        page.click({'solo':'#startBtn','rivals':'#raceAiBtn','practice':'#practiceBtn'}[mode])
        page.wait_for_function("window.__coastState().mode==='drive'", timeout=80000)
        page.keyboard.press(view)
        page.keyboard.down('w')
        page.wait_for_function("__coastState().speed>26&&__coastState().camera.includes('驾驶')", timeout=30000)
        page.keyboard.up('w')
        s=verify(model)
        assert s['raceMode']==mode and s['cockpit'] and s['onCourse'], s
        if mode=='rivals':
            assert len({r['model'] for r in s['rivals']})==3
        page.screenshot(path=output/(model+'-'+mode+'.png'))
        page.keyboard.press('Escape')
        page.click('#pauseMenuBtn')
        page.wait_for_function(ready,arg=model)

    # A failed third-party asset may not substitute some other vehicle, throw
    # away a working selection, or leave a stale loader promise on retry.
    fail_path='**/assets/cars/gtr/model.bin.gz'
    page.route(fail_path,lambda route: route.abort('failed'))
    select('gtr',fail=True)
    assert verify('930')['carSwitch']['failed']==1
    page.unroute(fail_path)
    for model in ['gtr','gt3','svj','chiron','r8','amggt','f40','930','f40']:
        select(model)
        if model=='gt3':
            drive(model,'practice','b')
        if model=='amggt':
            drive(model,'rivals','f')
    page.screenshot(path=output/'back-on-grid.png')
    requests.clear()
    page.keyboard.press('x')
    studio=page.frame_locator('#gtStudio')
    expect(studio.locator('#garage-stage')).to_have_attribute('data-model','f40',timeout=60000)
    studio.locator('#garage-workshop').click()
    studio.locator('#wk-preset-track').click()
    studio.locator('#wk-apply').click()
    expect(studio.locator('#workshop')).to_be_hidden(timeout=30000)
    studio.locator('#garage-drive').click()
    page.wait_for_function(ready,arg='f40',timeout=60000)
    expect(page.locator('#gtStudio')).to_have_count(0)
    tuned=verify('f40')
    assert tuned['workshop']['tuned'] and tuned['recordKey']!=report['changes'][-1]['slot']
    assert '改装' in page.locator('#eventCar').inner_text()
    drive('f40','solo','f')
    # Change only the driver rules, with the same fitted car, and return.
    for active in [True,False]:
        page.click('#setupBtn')
        page.click('#setupAdvancedToggle')
        if active:
            page.locator('#setupGrip').select_option('wheel')
        page.click('label:has(#setupManual)')
        if not active:
            page.locator('#setupGrip').select_option('classic')
        page.click('#applySetup')
        page.wait_for_function('enabled=>__coastState().launchReady && !!__coastState().manualTransmission===enabled',arg=active)
        assert page.evaluate('sameWorld()')
        assert page.locator('.manual-shifts').count()==int(active)
        trial=page.evaluate('__coastState()')
        assert trial['grip']==('wheel' if active else 'classic')
        assert (trial['recordKey']!=tuned['recordKey'])==active
        assert trial['workshop']==tuned['workshop']
    select('930')
    select('f40')
    assert verify('f40')['recordKey']==tuned['recordKey']
    page.click('#garageLink')
    expect(page.locator('#gtStudio')).to_be_visible()
    page.go_back()
    expect(page.locator('#gtStudio')).to_have_count(0)
    page.wait_for_function(ready,arg='f40')
    report['end']=verify('f40')['carSwitch']
    assert report['end']['count']==len(report['changes'])+3
    report['tunedSlot']=tuned['recordKey']
    print('passed',report['end'])
    return report


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url',default='http://127.0.0.1:8090')
    parser.add_argument('--output',required=True,type=Path)
    parser.add_argument('--quality',default='standard',choices=['high','standard','eco'])
    parser.add_argument('--chrome',default=os.environ.get('CHROME_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    url=case_url(args.url,dict(car='930',circuit='akina',scene='regional',layout='grand',weather='dynamic',quality=args.quality))+'&forecast=4&resolution=720p'
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=args.chrome,args=['--enable-gpu','--mute-audio'])
        p=b.new_page(viewport={'width':1440,'height':900})
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.on('console',lambda m: errors.append(m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None)
        try:
            p.goto(url,wait_until='domcontentloaded')
            p.wait_for_function('window.__coastState?.().launchReady',timeout=100000)
            report=exchange(p,args.output,args.quality)
            assert not errors,errors
            (args.output/'switches.json').write_text(json.dumps(report,indent=2,ensure_ascii=False))
        except Exception:
            print('errors',errors)
            p.screenshot(path=args.output/'failure.png')
            raise
        finally:
            b.close()


if __name__=='__main__':
    main()
