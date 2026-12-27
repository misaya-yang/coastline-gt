"""Check advanced launch settings against the actual renderer and manual gears."""
import argparse
import json
from math import isfinite
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright
from local_case import read_hardware_webgl


SCREENS = {'desktop': (1440, 900, 1, False), 'landscape': (844, 390, 2, True)}
ASSISTS = dict(abs=True, tcs=False, esp=True, manual=True)
CLASSIC_RECORD = 'coast-gt-lap-930-v1:grip-v96'
LONG_RECORD = 'coast-gt-record-forest-solo:f40:v2:grip-v96:grand-v1'
RECORDS = {CLASSIC_RECORD: 137.25, LONG_RECORD: 381.5,
           LONG_RECORD + ':grip-advanced': 380.5, LONG_RECORD + ':wheel-v1': 382.75}


def run(browser, args, name):
    width, height, dpr, touch = SCREENS[name]
    with browser.new_context(viewport={'width': width, 'height': height}, device_scale_factor=dpr,
                             has_touch=touch, is_mobile=touch, reduced_motion='reduce', locale='zh-CN') as context:
        page=context.new_page()
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))

        def tap(selector):
            button=page.locator(selector)
            (button.tap if touch else button.click)()

        def screenshot(label):
            page.evaluate('() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
            page.screenshot(path=args.output/f'{name}-{label}.png',animations='disabled')

        def ready():
            page.wait_for_function('window.__coastState?.().launchReady',timeout=110000)
            return page.evaluate('__coastState()')

        quality='eco' if touch else 'high'
        root=args.url.rstrip('/')+'/'
        page.goto(root+'?circuit=ginestre&car=930&quality=low',wait_until='domcontentloaded')
        initial=ready()
        assert initial['assists'] is None and initial['grip']=='classic' and not initial.get('wheels'),initial
        if args.grip=='wheel':
            fixtures=page.evaluate("""async records => {
              const [T,{createTrack}]=await Promise.all([import('three'),import('/src/world/track.mjs')]);
              return Object.fromEntries(Object.entries(records).map(([key,time])=>{
                const long=key.includes(':grand-v1');
                const track=createTrack(T,null,{circuitId:long?'forest':'ginestre',layout:long?'grand':undefined});
                const frames=[0,1,3,5,10].map(t=>{const p=track.sample(28+t*8);return [t,p.x,p.y+.04,p.z,p.yaw];});
                const raw=JSON.stringify({time,frames});localStorage.setItem(key,raw);return [key,raw];
              }));
            }""",RECORDS)
            page.reload(wait_until='domcontentloaded')
            assert ready()['best']==RECORDS[CLASSIC_RECORD]
        hardware=read_hardware_webgl(page)
        tap('#setupBtn')
        expect(page.locator('#setupAdvanced')).not_to_be_visible()
        tap('#setupCircuit-forest')
        tap('#setupLayout-grand')
        tap('#setupCar-f40')
        tap('#setupAdvancedToggle')
        expect(page.locator('#setupAdvanced')).to_be_visible()
        expect(page.locator('#setupGrip')).to_have_value('classic')
        expect(page.locator('#setupABS')).to_be_checked()
        expect(page.locator('#setupTCS')).to_be_checked()
        expect(page.locator('#setupESP')).to_be_checked()
        expect(page.locator('#setupManual')).not_to_be_checked()
        if args.grip=='wheel':
            page.locator('#setupGrip').select_option('wheel')
        page.locator('#setupQuality').select_option(quality)
        page.locator('#setupResolution').select_option('1080p')
        tap('label:has(#setupTCS)')
        tap('label:has(#setupManual)')
        expect(page.locator('#setupGrip')).to_have_value(args.grip)
        expect(page.locator('#setupGripNote')).to_be_visible()
        layout=page.evaluate('''() => {
            const scroller=document.querySelector('.setup-scroller'), rect=document.querySelector('#applySetup').getBoundingClientRect();
            return {overflow:scroller.scrollWidth>scroller.clientWidth,
                    apply:!!document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)?.closest('#applySetup')};
        }''')
        assert layout == {'overflow':False,'apply':True},layout
        screenshot('settings')
        tap('#applySetup')
        page.wait_for_url(lambda url:'manual=1' in url)
        state=ready()
        expected=dict(layout=['grand'],quality=[quality],resolution=['1080p'],tcs=['0'],manual=['1'],grip=[args.grip])
        for key, value in expected.items():
            assert parse_qs(urlsplit(page.url).query)[key]==value,page.url
        assert state['layout']=='grand' and state['circuitId']=='forest' and state['carModel']=='f40',state
        assert state['trackLength']>6500 and state['grip']==args.grip,state
        assert state['assists']==ASSISTS and state['quality']==quality,state
        if args.grip=='wheel':
            assert state['best']==RECORDS[LONG_RECORD+':wheel-v1'],state
        else:
            assert not state.get('wheels'),state
        if touch:
            assert state['targetHz']==30,state
            assert state['resolution']=='fixed' and state['drawingBuffer']==[1920,1080],state
        else:
            assert state['resolution']=='fixed' and state['drawingBuffer']==[1920,1080],state

        tap('#startBtn')
        page.wait_for_function("__coastState().mode==='drive' && __coastState().countdown===0 && __coastState().gear===1",timeout=25000)
        if touch:
            cdp=context.new_cdp_session(page)
            throttle=page.locator('[data-pedal="throttle"]').bounding_box()
            assert throttle and throttle['width']>=44 and throttle['height']>=44,throttle
            point={'x':throttle['x']+throttle['width']/2,'y':throttle['y']+throttle['height']/2}
            cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[point]})
        else:
            page.keyboard.down('w')
        page.wait_for_function('__coastState().speed>25',timeout=18000)
        assert page.evaluate('__coastState().gear')==1
        wheels=page.evaluate('__coastState().wheels')
        if args.grip=='wheel':
            assert [wheel['id'] for wheel in wheels]==['FL','FR','RL','RR'],wheels
            assert all(wheel['grounded'] and wheel['normalLoad']>0 and wheel['omega']>0 for wheel in wheels),wheels
            assert all(isfinite(wheel[field]) for wheel in wheels for field in ('slipRatio','slipAngle','forceLong','forceLat','compression')),wheels
            assert sum(wheel['forceLong'] for wheel in wheels[2:])>0,wheels
        else:
            assert wheels is None,wheels
        if touch:
            cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
            tap('[aria-label="升挡"]')
        else:
            page.keyboard.press('e')
            page.keyboard.up('w')
        page.wait_for_function('__coastState().gear===2',timeout=12000)
        shift_speed=page.evaluate('__coastState().speed')
        assert shift_speed>15,shift_speed
        screenshot('shift')
        tap('#pauseBtn')
        tap('#pauseMenuBtn')
        tap('#garageLink')
        garage=page.frame_locator('#gtStudio')
        expect(garage.locator('#garage-stage')).to_have_attribute('data-model','f40',timeout=45000)
        garage.locator('#garage-lineup .car-card').filter(has_text='R8 V10').click()
        garage.locator('#garage-circuit').select_option('alpine')
        back=parse_qs(urlsplit(garage.locator('#garage-drive').get_attribute('href')).query)
        assert back==dict(expected,car=['r8'],circuit=['alpine']),back
        if args.grip=='wheel':
            link=garage.locator('#garage-drive')
            (link.tap if touch else link.click)()
            page.wait_for_url(lambda url:'circuit=alpine' in url)
            returned=ready()
            assert returned['circuitId']=='alpine' and returned['carModel']=='r8' and returned['assists']==ASSISTS and returned['grip']=='wheel',returned
            tap('#setupBtn')
            tap('#setupAdvancedToggle')
            expect(page.locator('#setupGrip')).to_have_value('wheel')
            screenshot('round-trip')
            for mode,suffix in [('advanced',':grip-advanced'),('classic','')]:
                query='&grip=advanced' if mode=='advanced' else ''
                page.goto(root+'?car=f40&circuit=forest&layout=grand&quality=low'+query,wait_until='domcontentloaded')
                legacy=ready()
                assert legacy['grip']==mode and not legacy.get('wheels') and legacy['best']==RECORDS[LONG_RECORD+suffix],legacy
            assert page.evaluate('(keys)=>Object.fromEntries(keys.map(key=>[key,localStorage.getItem(key)]))',list(fixtures))==fixtures
        assert not errors,errors
        return dict(grip=args.grip,quality=quality,target_hz=state['targetHz'],buffer=state['drawingBuffer'],
                    assists=state['assists'],secondGear=True,shiftKmh=shift_speed,wheels=wheels,
                    recordsVerified=RECORDS if args.grip=='wheel' else None,trackLength=state['trackLength'],
                    garage=back,hardware=hardware,layout=layout)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url',default='http://127.0.0.1:8090')
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--layout',nargs='+',choices=SCREENS,default=list(SCREENS))
    parser.add_argument('--grip',choices=['advanced','wheel'],default='advanced')
    parser.add_argument('--chrome',default='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as playwright:
        browser=playwright.chromium.launch(executable_path=args.chrome,headless=True,args=['--enable-gpu','--mute-audio'])
        reports={}
        for name in args.layout:
            reports[name]=run(browser,args,name)
            print(json.dumps({name:reports[name]},ensure_ascii=False),flush=True)
            (args.output/f'{name}.json').write_text(json.dumps(reports[name],indent=2,ensure_ascii=False)+'\n')
        browser.close()
    (args.output/'advanced-settings.json').write_text(json.dumps(reports,indent=2,ensure_ascii=False)+'\n')
