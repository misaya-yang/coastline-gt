"""Smoke-test the real menu, showroom and driving controls in WebGL Chrome."""

import argparse
import json
import os
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

from local_case import case_url, read_hardware_webgl


CARS = {'930', 'f40', 'svj', 'gt3', 'chiron', 'r8', 'amggt', 'gtr'}
OLD_SLOT = 'coast-gt-lap-930-v1:grip-v96'
WORKSHOP_SLOT = 'coast-gt-workshop-v1:f40'
BEST = 187.125
READY = 'window.__coastState?.().launchReady'
DRIVING = "__coastState().mode === 'drive' && __coastState().countdown === 0"

# The browser has no standard virtual HID API. Feed the same standard
# Gamepad object and events the app reads, leaving the frame loop untampered.
GAMEPAD = """() => {
  let connected=false, reads=0;
  const buttons=Array.from({length:17},()=>({pressed:false,touched:false,value:0}));
  const pad={id:'Playwright standard Gamepad',index:0,mapping:'standard',axes:[0,0,0,0],
    buttons,get connected(){return connected;},get timestamp(){return performance.now();}};
  Object.defineProperty(navigator,'getGamepads',{value:()=>{reads++;return [connected?pad:null,null,null,null];}});
  window.testPad={get reads(){return reads;},connect(on){
    connected=on;
    const event=new Event(on?'gamepadconnected':'gamepaddisconnected');
    Object.defineProperty(event,'gamepad',{value:pad});window.dispatchEvent(event);
  },button(index,value){Object.assign(buttons[index],{value,touched:value>0,pressed:value>.5});},
  axis(index,value){pad.axes[index]=value;}};
}"""

GHOST_OBSERVER = """async () => {
  const {Object3D}=await import('/vendor/three/build/three.module.js');
  const update=Object3D.prototype.updateMatrixWorld;
  window.renderedGhostFrames=0;
  Object3D.prototype.updateMatrixWorld=function(...args){
    const result=update.apply(this,args);
    if(this.isScene){
      const ghost=this.getObjectByName('Best lap ghost');
      if(ghost?.visible&&ghost.children.length)window.renderedGhostFrames++;
    }
    return result;
  };
}"""

OLD_LAP = """async ([key,time]) => {
  const [T,{createTrack}]=await Promise.all([import('three'),import('/src/world/track.mjs')]);
  const track=createTrack(T,null,{circuitId:'ginestre'});
  const frames=[0,1,3,5,10].map(t=>{const p=track.sample(28+t*8);return [t,p.x,p.y+.04,p.z,p.yaw];});
  const raw=JSON.stringify({time,frames});localStorage.setItem(key,raw);return raw;
}"""


class Flow:
    def __init__(self, browser, args, label, viewport, touch):
        self.args = args
        self.label = label
        self.context = browser.new_context(viewport=dict(zip(('width', 'height'), viewport)),
                                           has_touch=touch, is_mobile=touch, device_scale_factor=2 if touch else 1,
                                           reduced_motion='reduce', locale='zh-CN')
        self.context.add_init_script(f'({GAMEPAD})()')
        self.page = self.context.new_page()
        self.surface = self.page
        self.errors = []
        self.warnings = []
        self.steps = {}
        self.models = set()
        self.page.on('pageerror', lambda error: self.errors.append(str(error)))
        self.page.on('console', self.console)
        self.page.on('response', self.response)
        self.touch = touch

    def console(self, event):
        if event.type == 'warning':
            self.warnings.append(event.text)
        if event.type == 'error' or 'THREE.WebGLProgram' in event.text:
            self.errors.append(event.text)

    def response(self, response):
        if response.url.startswith(self.args.url) and response.status >= 400:
            self.errors.append(f'HTTP {response.status} {response.url}')

    def hit(self, selector):
        control = self.surface.locator(selector)
        (control.tap if self.touch else control.click)()

    def wait(self, condition, arg=None, timeout=20_000):
        self.surface.wait_for_function(condition, arg=arg, timeout=timeout)

    def state(self):
        return self.page.evaluate('__coastState()')

    def save(self, name):
        self.wait('() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))')
        self.page.screenshot(path=self.args.output / f'{self.label}-{name}.png', animations='disabled')

    def record(self, name, data):
        self.steps[name] = data
        print(f'{self.label} {name} {json.dumps(data, ensure_ascii=False)}', flush=True)

    def set_pad(self, index, value, axis=False):
        method = 'axis' if axis else 'button'
        self.surface.evaluate(f'([index,value])=>testPad.{method}(index,value)', [index, value])

    def connect_pad(self):
        self.surface.evaluate('testPad.connect(true)')

    def button(self, index, condition, arg=None):
        self.set_pad(index, 1)
        try:
            self.wait(condition, arg)
        finally:
            before = self.surface.evaluate('testPad.reads')
            self.set_pad(index, 0)
            self.wait('reads=>testPad.reads>=reads+2', before)

    def ready(self):
        self.wait(READY, timeout=110_000)
        return self.state()

    def open_studio(self, pad=False):
        if self.args.baseline:
            self.hit('#garageLink')
            self.page.wait_for_url('**/garage.html?*')
            return self.page
        self.page.evaluate("""() => {
            const canvas=document.querySelector('#world');
            window.testRace={canvas,gl:canvas.getContext('webgl2'),state:__coastState};
        }""")
        if pad:
            self.set_pad(2, 1)
        else:
            self.hit('#garageLink')
        frame = self.page.locator('#gtStudio')
        expect(frame).to_be_visible(timeout=12_000)
        if pad:
            self.set_pad(2, 0)
        self.wait("""() => __coastState().carSwitch.studioOpen &&
            document.activeElement === document.querySelector('#gtStudio') &&
            document.querySelector('.race-studio > div[hidden]')""", timeout=60_000)
        assert frame.evaluate("""el => {
            const r=el.getBoundingClientRect();
            return Math.abs(r.width-innerWidth)<2 && Math.abs(r.height-innerHeight)<2 &&
                Math.abs(r.left)<2 && Math.abs(r.top)<2;
        }"""), frame.bounding_box()
        self.surface = frame.element_handle().content_frame()
        assert self.surface and self.surface != self.page.main_frame
        return self.surface

    def return_to_grid(self, model, pad=False):
        if pad:
            self.set_pad(9, 1)  # Start acts in the frame that will be removed.
        else:
            self.hit('#garage-drive')
        self.surface = self.page
        if not self.args.baseline:
            expect(self.page.locator('#gtStudio')).to_have_count(0, timeout=12_000)
            self.wait("""model => {
                const s=__coastState();
                return s.launchReady && s.carModel===model && !s.carSwitch.switching && !s.carSwitch.studioOpen;
            }""", model, timeout=60_000)
            # An identical URL, cache hit or freshly replaced canvas is not a
            # retained course. Verify the original live closure and GL context.
            assert self.page.evaluate("""() => {
                const canvas=document.querySelector('#world');
                return window.testRace && testRace.canvas===canvas && testRace.state===__coastState &&
                    testRace.gl===canvas.getContext('webgl2') && !testRace.gl.isContextLost();
            }""")
        grid = self.ready()
        assert grid['carModel'] == model and not grid['carFallback'], grid
        return grid

    def garage(self, model):
        studio = self.surface
        expect(studio.locator('#garage-stage')).to_have_attribute('data-model', model, timeout=60_000)
        assert studio.title() == 'Coastline GT · ' + studio.locator('#garage-title').inner_text() + ' · 车库'
        expect(studio.locator('#garage-view')).to_be_visible()
        expect(studio.locator('#garage-workshop')).to_be_enabled()
        expect(studio.locator('#garage-car')).to_have_value(model)
        expect(studio.locator('#garage-lineup .car-card[aria-pressed=true]')).to_have_count(1)
        query = parse_qs(urlsplit(studio.locator('#garage-drive').get_attribute('href')).query)
        assert query['car'] == [model], query
        if not self.args.baseline:
            assert studio.evaluate("""() => {
                const box=sel=>document.querySelector(sel).getBoundingClientRect();
                const title=box('#garage-title'),stats=box('.specs');
                const clipped=Array.from(document.querySelectorAll('.car-card-name')).some(el=>{
                    const card=el.closest('.car-card').getBoundingClientRect(),text=el.getBoundingClientRect();
                    return el.scrollWidth>el.clientWidth+1 || text.right>card.right+1;
                });
                const n=id=>Number(document.getElementById(id).textContent);
                return !clipped && (title.right<=stats.left || title.bottom<=stats.top) &&
                    n('garage-ratio')===Math.round(n('garage-power')*1000/n('garage-weight')) &&
                    document.querySelector('#garage-view').getContext('webgl2').getError()===0;
            }"""), model
        self.models.add(model)
        return query

    def finish(self):
        self.record('runtime', {'errors': self.errors, 'warnings': self.warnings})
        assert not self.errors, self.errors


def old_workshop(page):
    stock = {'paint': {'body': {'color': '#452d19', 'finish': 'gloss'}}}
    raw = json.dumps({'version': 1, 'carId': 'f40', 'current': stock,
                      'saves': [{'name': '旧车库涂装', 'build': stock}]}, ensure_ascii=False)
    page.evaluate('([key,raw])=>localStorage.setItem(key,raw)', [WORKSHOP_SLOT, raw])
    return raw


def desktop(flow):
    page, args = flow.page, flow.args
    url = case_url(args.url, {'car': '930', 'circuit': 'ginestre', 'weather': 'clear', 'quality': 'low', 'scene': 'regional'})
    # A direct showroom bookmark remains a full page with ordinary links.
    page.goto(args.url+'/garage.html?'+urlsplit(url).query, wait_until='domcontentloaded')
    flow.garage('930')
    assert page.evaluate('window.top===window && !document.querySelector("#gtStudio")')
    flow.hit('#garage-drive')
    page.wait_for_url('**/?*')
    assert flow.ready()['carModel'] == '930'
    gpu = read_hardware_webgl(page)
    flow.record('webgl', gpu)
    expect(page.locator('#startBtn')).to_be_enabled()
    expect(page.locator('#raceAiBtn')).to_be_enabled()
    expect(page.locator('#practiceBtn')).to_be_enabled()
    flow.save('menu')
    lap = page.evaluate(OLD_LAP, [OLD_SLOT, BEST])
    workshop = old_workshop(page)

    flow.hit('#setupBtn')
    expect(page.locator('#setupDialog')).to_be_visible()
    expect(page.locator('#setupCircuitCards button')).to_have_count(8)
    expect(page.locator('#setupCarCards button')).to_have_count(8)
    expect(page.locator('#setupWeatherCards button')).to_have_count(4)
    if args.baseline:
        page.keyboard.press('Escape')
    else:
        flow.connect_pad()
        flow.button(1, "!document.querySelector('#setupDialog').open")

    studio = flow.open_studio(pad=not args.baseline)
    flow.garage('930')
    showroom_order = studio.locator('#garage-car option').evaluate_all('items=>items.map(item=>item.value)')
    assert len(showroom_order) == 8 and set(showroom_order) == CARS, showroom_order
    if not args.baseline:
        for i in range(1, len(showroom_order)):
            page.keyboard.press('BracketRight')
            flow.garage(showroom_order[i])
        page.keyboard.press('BracketLeft')
        flow.garage(showroom_order[-2])

    chosen = studio.locator('#garage-lineup .car-card[aria-pressed=true]')
    chosen.press('Home')
    flow.garage('930')
    chosen.press('ArrowRight')
    flow.garage(showroom_order[1])
    chosen.press('Home')
    flow.garage('930')
    if not args.baseline:
        flow.connect_pad()
        flow.button(5, "model=>document.querySelector('#garage-stage').dataset.model===model", showroom_order[1])
        flow.garage(showroom_order[1])
        flow.button(4, "document.querySelector('#garage-stage').dataset.model==='930'")
        flow.garage('930')
        flow.button(3, "document.querySelector('[data-view=front]').getAttribute('aria-pressed')==='false'")
        flow.save('controller-camera')
    studio.locator('#garage-lineup .car-card').filter(has_text='F40').click()
    flow.garage('f40')
    if not args.baseline:
        assert flow.models == CARS, flow.models
    flow.record('fleet', {'order': showroom_order, 'showroomModelsLoaded': sorted(flow.models),
                          'keys': ['Home', 'ArrowRight'], 'candidateCarControls': not args.baseline})
    if args.baseline:
        flow.hit('#garage-workshop')
    else:
        flow.button(2, "!document.querySelector('#workshop').hidden")
    expect(studio.locator('#wk-tab-exterior')).to_be_visible()
    if not args.baseline:
        flow.button(5, "document.querySelector('#wk-tab-paint').getAttribute('aria-selected')==='true'")
    flow.hit('#wk-tab-saves')
    expect(studio.get_by_text('旧车库涂装', exact=True)).to_be_visible()
    flow.save('legacy-workshop')
    if args.baseline:
        flow.hit('#wk-cancel')
    else:
        flow.button(1, "document.querySelector('#workshop').hidden")
    expect(studio.locator('#workshop')).not_to_be_visible()
    assert page.evaluate('key=>localStorage.getItem(key)', WORKSHOP_SLOT) == workshop
    if not args.baseline:
        painted = flow.return_to_grid('f40', pad=True)
        assert painted['workshop']['paint'] == ['body'] and not painted['workshop']['tuned'], painted
        assert painted['carSwitch']['count'] == 1
        studio = flow.open_studio()
        flow.garage('f40')
    studio.locator('#garage-lineup .car-card[aria-pressed=true]').press('Home')
    query = flow.garage('930')
    assert query == {'car': ['930'], 'circuit': ['ginestre'], 'quality': ['low']}, query
    flow.save('garage')
    grid = flow.return_to_grid('930')
    if not args.baseline:
        assert grid['carSwitch']['count'] == 2 and not grid['carSwitch']['failed'], grid
        flow.record('hotSwaps', {'f40': painted['carSwitch'], '930': grid['carSwitch'], 'retainedWorld': True})
    assert grid['best'] == BEST and grid['assists'] is None and grid['layout'] == 'classic', grid
    page.evaluate(GHOST_OBSERVER)
    flow.connect_pad()
    if args.baseline:
        flow.hit('#startBtn')
    else:
        flow.button(0, "__coastState().mode==='drive'")
    flow.wait(DRIVING)
    page.keyboard.down('w')
    flow.wait('__coastState().throttle===1 && __coastState().speed>24 && renderedGhostFrames>0')
    keyboard = flow.state()
    page.keyboard.up('w')
    flow.wait('__coastState().throttle===0')
    page.keyboard.press('Escape')
    expect(page.locator('#resumeBtn')).to_be_visible()
    page.keyboard.press('Enter')
    flow.wait(DRIVING)

    flow.set_pad(7, .72)
    flow.wait('Math.abs(__coastState().throttle-.72)<.01 && __coastState().speed>30')
    powered = flow.state()
    flow.set_pad(0, 1)
    flow.set_pad(0, .65, axis=True)
    flow.wait('__coastState().handbrake && __coastState().steer>.45')
    steered = flow.state()
    flow.set_pad(7, 0)
    flow.set_pad(0, 0)
    flow.set_pad(0, 0, axis=True)
    flow.set_pad(6, .8)
    flow.wait('speed=>Math.abs(__coastState().brake-.8)<.01 && __coastState().speed<speed-4', steered['speed'])
    braked = flow.state()
    flow.set_pad(6, 0)
    page.evaluate('testPad.connect(false)')
    assert page.evaluate('key=>localStorage.getItem(key)', OLD_SLOT) == lap
    assert page.evaluate('key=>localStorage.getItem(key)', WORKSHOP_SLOT) == workshop
    flow.save('legacy-ghost-drive')
    flow.record('drive', {'best': keyboard['best'], 'visibleGhostFrames': page.evaluate('renderedGhostFrames'),
                          'keyboardKmh': keyboard['speed'], 'padKmh': powered['speed'],
                          'padThrottle': powered['throttle'], 'padSteer': steered['steer'],
                          'padBrake': braked['brake'], 'brakedKmh': braked['speed'],
                          'handbrake': steered['handbrake'], 'storedRecordsByteIdentical': True})


def mobile(flow):
    page, args = flow.page, flow.args
    url = case_url(args.url, {'car': 'f40', 'circuit': 'ginestre', 'weather': 'clear', 'quality': 'low', 'scene': 'regional'})
    page.goto(url + '&manual=1&tcs=0', wait_until='domcontentloaded')
    initial = flow.ready()
    assert initial['carModel'] == 'f40' and not initial['carFallback'], initial
    assert initial['manualTransmission'] and initial['assists']['tcs'] is False, initial
    studio = flow.open_studio()
    route = flow.garage('f40')
    assert route == {'car': ['f40'], 'circuit': ['ginestre'], 'quality': ['low'], 'tcs': ['0'],
                     'manual': ['1'], 'grip': ['advanced']}, route
    flow.hit('[data-view=rear]')
    expect(studio.locator('[data-view=rear]')).to_have_attribute('aria-pressed', 'true')
    flow.save('portrait-garage')
    returned = flow.return_to_grid('f40')
    if not args.baseline:
        assert returned['carSwitch']['count'] == 0 and not returned['carSwitch']['failed'], returned
    assert returned['manualTransmission'] and returned['assists'] == initial['assists'], returned
    assert returned['carModel'] == initial['carModel'] and returned['circuitId'] == initial['circuitId'], returned
    page.set_viewport_size({'width': 844, 'height': 390})
    flow.hit('#startBtn')
    flow.wait(DRIVING)
    cdp = flow.context.new_cdp_session(page)

    def pedal(name):
        bounds = page.locator(f'[data-pedal={name}]').bounding_box()
        assert bounds and min(bounds['width'], bounds['height']) >= 44, bounds
        point = {'x': bounds['x']+bounds['width']/2, 'y': bounds['y']+bounds['height']/2}
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [point]})

    def release():
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})

    pedal('throttle')
    flow.wait('__coastState().speed>27 && __coastState().throttle===1')
    accelerated = flow.state()
    release()
    expect(page.get_by_role('button', name='升挡')).to_be_visible()
    page.get_by_role('button', name='升挡').tap()
    flow.wait('__coastState().gear===2')
    flow.save('landscape-drive')
    before = flow.state()['speed']
    pedal('brake')
    flow.wait('speed=>__coastState().brake===1 && __coastState().speed<speed-4', before)
    slowed = flow.state()
    release()
    flow.hit('#pauseBtn')
    expect(page.locator('#resumeBtn')).to_be_visible()
    flow.record('touch', {'route': route, 'accelerationKmh': accelerated['speed'], 'brakedKmh': slowed['speed'],
                          'secondGear': slowed['gear'], 'pause': True})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default='http://127.0.0.1:18308')
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--chrome', default=os.environ.get('CHROME_BIN', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    parser.add_argument('--baseline', action='store_true', help='Use legacy menu navigation on the comparison build')
    parser.add_argument('--only', choices=['desktop', 'mobile'])
    args = parser.parse_args()
    args.url = args.url.rstrip('/')
    args.output.mkdir(parents=True, exist_ok=True)
    reports = {}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chrome, headless=True, args=['--enable-gpu', '--mute-audio'])
        for name, case, viewport, touch in [('desktop', desktop, (1440, 900), False), ('mobile', mobile, (393, 852), True)]:
            if args.only and args.only != name:
                continue
            flow = Flow(browser, args, name, viewport, touch)
            try:
                case(flow)
                flow.finish()
            except Exception as error:
                flow.steps['failure'] = {'error': str(error), 'url': flow.page.url, 'runtime': flow.errors}
                flow.page.screenshot(path=args.output / f'{name}-failure.png', timeout=5000)
                raise
            finally:
                reports[name] = flow.steps
                (args.output / 'studio-controls.json').write_text(json.dumps(reports, indent=2, ensure_ascii=False) + '\n')
                flow.context.close()
        browser.close()


if __name__ == '__main__':
    main()
