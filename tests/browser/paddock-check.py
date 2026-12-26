"""Exercise race setup and drive the selected combination in hardware Chrome."""
import argparse
import json
from pathlib import Path
from time import perf_counter
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import sync_playwright, expect
from local_case import case_url, read_hardware_webgl, verify_case

START = dict(scene='regional', circuit='ginestre', car='930', weather='clear', quality='low')
TARGET = dict(START, circuit='akina', car='f40', weather='rain')
LAYOUTS = {
    'desktop': (1440, 900, 1, False),
    'landscape': (844, 390, 2, True),
    'portrait': (393, 852, 2, True),
}


def check(browser, args, name):
    width, height, dpr, touch = LAYOUTS[name]
    with browser.new_context(viewport={'width': width, 'height': height},
                             device_scale_factor=dpr, has_touch=touch, is_mobile=touch,
                             reduced_motion='reduce', locale='zh-CN') as context:
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('response', lambda result: errors.append(result.url) if result.status >= 400 else None)

        def activate(selector):
            locator = page.locator(selector)
            if touch:
                locator.tap()
            else:
                locator.click()

        ready = 'window.__coastState?.().launchReady'
        page.goto(case_url(args.url, START), wait_until='domcontentloaded')
        page.wait_for_function(ready, timeout=100_000)
        gpu = read_hardware_webgl(page)
        verify_case(page.evaluate('__coastState()'), START)
        page.screenshot(path=args.output / f'{name}-entry.png')
        opened = perf_counter()
        activate('#setupBtn')
        expect(page.locator('#setupDialog')).to_be_visible()
        first_open_ms = round((perf_counter() - opened) * 1000, 1)

        routes = page.locator('#setupCircuitCards button')
        cars = page.locator('#setupCarCards button')
        expect(routes).to_have_count(8)
        expect(page.locator('#setupWeatherCards button')).to_have_count(4)
        expect(cars).to_have_count(8)
        expect(page.locator('#applySetup')).to_be_disabled()
        if not touch:
            expect(routes.first).to_be_focused()
            routes.first.press('End')
            expect(routes.last).to_be_focused()
            expect(page.locator('#setupRouteLabel')).to_have_text('云岭峡谷穿越')
            expect(page.locator('#setupTimeGroup')).not_to_be_visible()
            page.keyboard.press('Escape')
            expect(page.locator('#setupDialog')).not_to_be_visible()
            expect(page.locator('#setupBtn')).to_be_focused()
            activate('#setupBtn')
            expect(routes.first).to_be_focused()
            expect(page.locator('#applySetup')).to_be_disabled()

        activate('#setupCircuit-akina')
        activate('#setupCar-f40')
        activate('#setupWeather-dynamic')
        expect(page.locator('#setupForecast')).to_be_visible()
        page.locator('#setupForecast').select_option('8')
        activate('#setupWeather-rain')
        expect(page.locator('#setupForecast')).not_to_be_visible()
        activate('#setupTime-day')
        expect(page.locator('#setupRouteLabel')).to_have_text('秋名山')
        expect(page.locator('#setupCarName')).to_have_text('F40')
        expect(page.locator('#setupRouteMap svg')).to_be_visible()
        expect(page.locator('#applySetup')).to_be_enabled()
        page.wait_for_function('''() => {
            const photo=document.getElementById('setupCarPhoto');
            return photo.complete && photo.naturalWidth>0;
        }''')

        layout = page.evaluate("""() => {
          const dialog=document.querySelector('#setupDialog'), body=document.querySelector('.setup-scroller');
          const button=document.querySelector('#applySetup'), d=dialog.getBoundingClientRect(), b=button.getBoundingClientRect();
          body.scrollTop=0;
          return {overflow:body.scrollWidth>body.clientWidth, scrollHeight:body.scrollHeight, bodyHeight:body.clientHeight,
            withinViewport:d.left>=0 && d.right<=innerWidth && d.top>=0 && d.bottom<=innerHeight,
            actionVisible:button.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))};
        }""")
        assert not layout['overflow'] and layout['withinViewport'] and layout['actionVisible'], layout
        page.screenshot(path=args.output / f'{name}-setup.png')
        if name == 'portrait':
            page.locator('#setupCar-f40').scroll_into_view_if_needed()
            page.screenshot(path=args.output / 'portrait-car.png')
            page.set_viewport_size({'width': height, 'height': width})

        activate('#applySetup')
        page.wait_for_function(ready, timeout=100_000)
        query = parse_qs(urlsplit(page.url).query)
        assert query['time'] == ['day'], page.url
        state = page.evaluate('__coastState()')
        verify_case(state, TARGET)
        assert state['timeOfDay'] == 'day'
        assert state['mode'] == 'menu'
        activate('#startBtn')
        page.wait_for_function("__coastState().mode==='drive' && __coastState().countdown===0", timeout=25_000)
        if touch:
            cdp = context.new_cdp_session(page)
            r = page.locator('[data-pedal="throttle"]').bounding_box()
            assert r and r['width']>=44 and r['height']>=44, r
            cdp.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':[
                {'x':r['x']+r['width']/2,'y':r['y']+r['height']/2}
            ]})
        else:
            page.keyboard.down('w')
        page.wait_for_function('__coastState().speed>25', timeout=20_000)
        run = page.evaluate('__coastState()')
        if touch:
            cdp.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]})
        else:
            page.keyboard.up('w')
        page.screenshot(path=args.output / f'{name}-drive.png')
        assert not errors, errors
        return dict(layout=name, viewport=[width, height], dpr=dpr, gpu=gpu, setup=layout,
                    first_open_ms=first_open_ms, speed=run['speed'], drawing_buffer=run['drawingBuffer'],
                    circuit=run['circuitId'], car=run['carModel'], weather=run['weather'],
                    time=run['timeOfDay'], errors=errors)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default='http://127.0.0.1:8090')
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--chrome', default='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    parser.add_argument('--layout', choices=LAYOUTS, nargs='+', default=list(LAYOUTS))
    args=parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chrome,headless=True,args=['--enable-gpu','--mute-audio'])
        result=[]
        for layout in args.layout:
            report=check(browser, args, layout)
            result.append(report)
            print(json.dumps(report), flush=True)
        browser.close()
    (args.output/'paddock-check.json').write_text(json.dumps(result, indent=2)+'\n')
