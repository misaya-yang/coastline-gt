"""Exercise assembly cancellation and stock timing through the real browser workshop."""
import argparse
import json
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright
from local_case import read_hardware_webgl


F40_BOOK = 'coast-gt-workshop-v1:f40'
PORSCHE_BOOK = 'coast-gt-workshop-v1:930'
OLD_SLOT = 'coast-gt-lap-930-v1:grip-v96'
TUNED_SLOT = OLD_SLOT + ':workshop-v1'
AERO = '**/assets/workshop/aero/f40.bin.gz'
FIRST_SAVED_SPLIT = 45

# Observe scene data at its ordinary render boundary. UI actions still go
# through their normal handlers, and the observer cannot move or reset a car.
SCENE_OBSERVER = """async () => {
  const {Object3D}=await import('/vendor/three/build/three.module.js');
  if(window.__workshopRecovery) return;
  const snapshot=window.__workshopRecovery={};
  const update=Object3D.prototype.updateMatrixWorld;
  Object3D.prototype.updateMatrixWorld=function(...args){
    const result=update.apply(this,args);
    if(!this.isScene)return result;
    const shell=this.getObjectByName('f40 | coachwork')??this.getObjectByName('V3 | unmodified body shell');
    if(shell){snapshot.shellY=shell.position.y;snapshot.shellFrames=(snapshot.shellFrames??0)+1;}
    const ghost=this.getObjectByName('Best lap ghost');
    if(ghost?.visible&&ghost.children.length){
      snapshot.ghostFrames=(snapshot.ghostFrames??0)+1;
      snapshot.ghostPose=ghost.position.toArray();
    }
    return result;
  };
}"""


def attach_errors(page):
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('console',lambda event:errors.append(event.text) if 'THREE.WebGLProgram' in event.text else None)
    return errors


def ready_garage(page, model):
    expect(page.locator('#garage-stage')).to_have_attribute('data-model',model,timeout=60000)
    expect(page.locator('#garage-workshop')).to_be_enabled()
    expect(page.locator('#garage-view')).to_be_visible()


def open_workshop(page):
    page.locator('#garage-workshop').click()
    expect(page.locator('#wk-panel-title')).to_have_text('外观改件',timeout=15000)


def set_range(page, selector, value):
    page.locator(selector).evaluate("""(input,value)=>{
      input.value=String(value);
      input.dispatchEvent(new Event('input',{bubbles:true}));
      input.dispatchEvent(new Event('change',{bubbles:true}));
    }""",value)
    expect(page.locator(selector)).to_have_value(str(value))


def screenshot(page, output, name):
    page.evaluate('() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    page.screenshot(path=output/f'{name}.png',animations='disabled')


def f40(browser,args,root):
    with browser.new_context(viewport={'width':1440,'height':900},locale='zh-CN',reduced_motion='reduce') as context:
        page=context.new_page()
        errors=attach_errors(page)
        page.goto(root+'garage.html?car=f40&quality=low',wait_until='domcontentloaded')
        ready_garage(page,'f40')
        seeded=page.evaluate("""async key=>{
          const {stockBuild}=await import('/src/workshop/build.mjs');
          const current=stockBuild();
          const raw=JSON.stringify({version:1,carId:'f40',current,saves:[{name:'原厂核对',build:current}]});
          localStorage.setItem(key,raw);return raw;
        }""",F40_BOOK)
        page.evaluate(SCENE_OBSERVER)
        open_workshop(page)
        page.wait_for_function('Number.isFinite(window.__workshopRecovery.shellY)')
        baseline=page.evaluate('__workshopRecovery.shellY')
        screenshot(page,args.output,'f40-01-stock')
        page.locator('#wk-tab-tune').click()
        set_range(page,'#wk-rideHeight',2)
        page.wait_for_function('y=>Math.abs(__workshopRecovery.shellY-y)<1e-6',arg=baseline+.02)
        screenshot(page,args.output,'f40-02-raised-preview')

        held=[]
        page.route(AERO,lambda route: held.append(route),times=1)
        page.locator('#wk-tab-exterior').click()
        with page.expect_request(lambda request:request.url.endswith('/aero/f40.bin.gz'),timeout=15000):
            page.locator('#wk-aero-track').click()
        page.locator('#wk-cancel').click()
        page.wait_for_function("document.querySelector('#workshop').inert && !document.querySelector('#workshop').hidden")
        assert len(held)==1,held
        held[0].abort('failed')
        expect(page.locator('#workshop')).not_to_be_visible(timeout=12000)
        page.wait_for_function('y=>Math.abs(__workshopRecovery.shellY-y)<1e-6',arg=baseline)
        assert page.evaluate('key=>localStorage.getItem(key)',F40_BOOK)==seeded
        expect(page.locator('#garage-workshop')).to_have_text('改装工坊')
        screenshot(page,args.output,'f40-03-cancelled')

        def verify_stock(label):
            previous_frames=page.evaluate('__workshopRecovery.shellFrames??0')
            open_workshop(page)
            expect(page.locator('#wk-aero-stock')).to_have_attribute('aria-pressed','true')
            page.locator('#wk-tab-tune').click()
            expect(page.locator('#wk-rideHeight')).to_have_value('0')
            page.wait_for_function('([y,frame])=>__workshopRecovery.shellFrames>frame && Math.abs(__workshopRecovery.shellY-y)<1e-6',
                                   arg=[baseline,previous_frames])
            screenshot(page,args.output,label)
            page.locator('#wk-cancel').click()
            expect(page.locator('#workshop')).not_to_be_visible()
            assert page.evaluate('key=>localStorage.getItem(key)',F40_BOOK)==seeded

        verify_stock('f40-04-reopened')
        page.locator('#garage-car').select_option('r8')
        ready_garage(page,'r8')
        page.locator('#garage-car').select_option('f40')
        ready_garage(page,'f40')
        verify_stock('f40-05-after-car-switch')
        page.reload(wait_until='domcontentloaded')
        ready_garage(page,'f40')
        page.evaluate(SCENE_OBSERVER)
        verify_stock('f40-06-after-reload')
        # A saved kit can fail after the car is already in the two-car cache.
        # Keep the original book, cancel back to the mounted car and retry by
        # selecting the model again after the part becomes available.
        failed_save=page.evaluate('''key=>{
            const book=JSON.parse(localStorage.getItem(key));
            book.current.aero='rally';book.current.suspension='rally';
            book.current.tune.rideHeight=3;
            const raw=JSON.stringify(book);localStorage.setItem(key,raw);return raw;
        }''',F40_BOOK)
        def reselect():
            for car in ('r8','f40'):
                page.locator('#garage-car').select_option(car)
                ready_garage(page,car)
        def unavailable(route):
            route.fulfill(status=503,body='test part unavailable')
        page.route(AERO,unavailable)
        reselect()
        expect(page.locator('#workshop-notice')).to_contain_text('已保留原方案')
        open_workshop(page)
        expect(page.locator('#wk-aero-stock')).to_have_attribute('aria-pressed','true')
        page.locator('#wk-cancel').click()
        expect(page.locator('#workshop')).not_to_be_visible()
        assert abs(page.evaluate('__workshopRecovery.shellY')-baseline)<1e-6
        assert page.evaluate('key=>localStorage.getItem(key)',F40_BOOK)==failed_save
        page.unroute(AERO,unavailable)
        reselect()
        expect(page.locator('#garage-workshop')).to_have_text('改装工坊 · 已调校')
        expect(page.locator('#workshop-notice')).not_to_be_visible()
        page.wait_for_function('y=>Math.abs(__workshopRecovery.shellY-y)<1e-6',arg=baseline+.061)
        assert page.evaluate('key=>localStorage.getItem(key)',F40_BOOK)==failed_save
        assert not errors,errors
        return dict(assemblyRequestsAborted=len(held),savedKitRecovery=True,stockShellY=baseline,previewShellY=baseline+.02,
                    cancelled=True,saveByteIdentical=True,reopen=True,carSwitch=True,reload=True,errors=errors)


def porsche(browser,args,root):
    with browser.new_context(viewport={'width':1440,'height':900},locale='zh-CN',reduced_motion='reduce') as context:
        page=context.new_page()
        errors=attach_errors(page)
        page.goto(root+'garage.html?car=930&circuit=ginestre&quality=low',wait_until='domcontentloaded')
        ready_garage(page,'930')
        open_workshop(page)
        page.locator('#wk-tab-power').click()
        page.locator('#wk-engine').select_option('gt3')
        page.locator('#wk-tab-tune').click()
        expect(page.locator('.wk-gears summary')).to_contain_text('7 个前进档')
        page.locator('.wk-gears summary').click()
        set_range(page,'#wk-gear-6',1.2)
        screenshot(page,args.output,'930-01-sixth-gear-modified')
        page.locator('#wk-tab-power').click()
        page.locator('#wk-engine').select_option('stock')
        page.locator('#wk-tab-tune').click()
        expect(page.locator('.wk-gears summary')).to_contain_text('4 个前进档')
        expect(page.locator('#wk-gear-6')).to_have_count(0)
        page.locator('#wk-tab-saves').click()
        page.locator('#wk-save-name').fill('原厂四挡核对')
        page.locator('#wk-save').click()
        page.locator('#wk-apply').click()
        expect(page.locator('#workshop')).not_to_be_visible(timeout=15000)
        expect(page.locator('#garage-workshop')).to_have_text('改装工坊')
        build=page.evaluate('key=>JSON.parse(localStorage.getItem(key))',PORSCHE_BOOK)
        assert build['current']['engine']=='stock' and build['current']['tune']['gears']==[1]*8,build
        assert build['saves'][0]['build']==build['current'],build
        screenshot(page,args.output,'930-02-stock-garage')

        keys=[OLD_SLOT,TUNED_SLOT]
        seeded=page.evaluate("""async ([keys,firstSplit])=>{
          const [T,{createTrack}]=await Promise.all([import('/vendor/three/build/three.module.js'),import('/src/world/track.mjs')]);
          const track=createTrack(T,null,{circuitId:'ginestre'});
          const frames=[0,1,3,5].map(t=>{const p=track.sample(26+t*9);return [t,p.x,p.y+.04,p.z,p.yaw];});
          const splits=firstSplit?[firstSplit,75,100,125,150]:undefined;
          if(splits)for(const [i,station] of track.checkpoints.entries()){
            const p=track.sample(station);frames.push([splits[i],p.x,p.y+.04,p.z,p.yaw]);
          }
          const values=[187.125,241.25].map(time=>JSON.stringify({time,frames,splits}));
          keys.forEach((key,i)=>localStorage.setItem(key,values[i]));return values;
        }""",[keys,FIRST_SAVED_SPLIT if args.checkpoint_splits else None])
        query=parse_qs(urlsplit(page.locator('#garage-drive').get_attribute('href')).query)
        assert query.get('car')==['930'] and query.get('circuit')==['ginestre'] and 'layout' not in query,query
        page.locator('#garage-drive').click()
        page.wait_for_function('window.__coastState?.().launchReady',timeout=110000)
        hardware=read_hardware_webgl(page)
        garage_to_grid=page.evaluate('__coastState()')
        assert garage_to_grid['workshop'] is None and garage_to_grid['layout']=='classic',garage_to_grid
        assert garage_to_grid['best']==187.125,garage_to_grid['best']
        page.evaluate(SCENE_OBSERVER)
        page.locator('#startBtn').click()
        page.keyboard.down('w')
        page.wait_for_function("__coastState().countdown===0 && __coastState().time>1 && __coastState().speed>20 && __workshopRecovery.ghostFrames>0",timeout=20000)
        page.keyboard.up('w')
        driven=page.evaluate('__coastState()')
        ghost=page.evaluate('__workshopRecovery')
        assert driven['best']==187.125 and driven['raceMode']=='solo' and driven['workshop'] is None,driven
        assert page.evaluate('keys=>keys.map(key=>localStorage.getItem(key))',keys)==seeded
        gl=page.evaluate("document.getElementById('world').getContext('webgl2').getError()")
        assert gl==0 and not errors,(gl,errors)
        screenshot(page,args.output,'930-03-stock-trial-with-legacy-ghost')
        split=None
        if args.checkpoint_splits:
            # Run the same controller against the browser Gamepad API without
            # skipping frames or moving the car from the test.
            page.evaluate(Path(__file__).with_name('line-driver.js').read_text(),95)
            page.evaluate('''()=>{
              function tick(){if(__coastState().checkpoint===0){window.driveInput();requestAnimationFrame(tick);}}
              requestAnimationFrame(tick);
            }''')
            page.wait_for_function('__coastState().checkpoint===1 && Number.isFinite(__coastState().splitDelta)',timeout=70_000)
            q=page.evaluate('__coastState()')
            assert abs(q['splitDelta']-(q['splitTime']-FIRST_SAVED_SPLIT))<1e-9,q
            assert q['splitDelta']<0 and q['sector']['clean'],q
            expect(page.locator('#splitRow')).to_be_visible()
            expect(page.locator('#splitRow')).to_have_attribute('data-delta','ahead')
            expect(page.locator('#splitLabel')).to_have_text('相对最佳')
            expect(page.locator('#lastSplit')).to_have_text(f"−{abs(q['splitDelta']):.3f} s")
            assert page.evaluate('keys=>keys.map(key=>localStorage.getItem(key))',keys)==seeded
            assert page.evaluate("document.getElementById('world').getContext('webgl2').getError()") == 0 and not errors
            split=dict(saved=FIRST_SAVED_SPLIT,actual=q['splitTime'],delta=q['splitDelta'],clean=q['sector']['clean'],
                       displayed=page.locator('#lastSplit').inner_text())
            screenshot(page,args.output,'930-04-relative-checkpoint')
        return dict(hiddenRatios=build['current']['tune']['gears'][4:],stockLabel=True,trackWorkshop=None,
                    originalSlot=OLD_SLOT,originalBest=driven['best'],tunedSentinel=241.25,recordsByteIdentical=True,
                    raceMode=driven['raceMode'],elapsed=driven['time'],speed=driven['speed'],ghost=ghost,split=split,
                    hardware=hardware,gl=gl,errors=errors)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url',default='http://127.0.0.1:8090')
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--chrome',default='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    parser.add_argument('--only',choices=('f40','930'))
    parser.add_argument('--checkpoint-splits',action='store_true',help='Continue the 930 to the first saved checkpoint delta')
    args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    root=args.url.rstrip('/')+'/'
    with sync_playwright() as api:
        browser=api.chromium.launch(executable_path=args.chrome,args=['--enable-gpu','--mute-audio'])
        result={}
        for name,case in [('f40',f40),('930',porsche)]:
            if args.only and args.only!=name:
                continue
            result[name]=case(browser,args,root)
            print(json.dumps({name:result[name]},ensure_ascii=False),flush=True)
            (args.output/'workshop-recovery.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
        browser.close()
