"""Check an actual regional shower using the production gamepad reader and real rAF.
Serve the package on loopback and run with --output /path/to/captures.
This test does not change the simulation clock, road position or atmosphere.
"""
from argparse import ArgumentParser
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
from local_case import case_url, read_hardware_webgl

parser = ArgumentParser(description=__doc__)
parser.add_argument('--url', default='http://127.0.0.1:8090')
parser.add_argument('--output', type=Path, required=True)
parser.add_argument('--chrome', default='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
parser.add_argument('--quality', choices=('low', 'high'), default='high')
parser.add_argument('--stationary', action='store_true', help='Hold the same start view for the four weather stages')
args = parser.parse_args()
args.output.mkdir(parents=True, exist_ok=True)
case = dict(circuit='ginestre', scene='regional', car='f40', weather='dynamic', quality=args.quality)
url = case_url(args.url, case) + '&forecast=1&resolution=native'
driver = Path(__file__).with_name('line-driver.js').read_text()
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=args.chrome, headless=True)
    try:
        page = browser.new_page(viewport={'width': 1280, 'height': 720}, device_scale_factor=1)
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: errors.append(e.stack))
        page.on('response', lambda r: errors.append(f'{r.status} {r.url}') if r.status >= 400 else None)
        page.goto(url, wait_until='domcontentloaded')
        page.wait_for_function('()=>window.__coastState?.().launchReady', timeout=120000)
        hardware = read_hardware_webgl(page)
        first = page.evaluate('__coastState()')
        assert first['weatherSeed'] == 1 and first['carModel'] == 'f40' and first['weatherLight']
        assert not first['carFallback'] and first['drawingBuffer'] == [1280, 720]
        if not args.stationary:
            page.evaluate(driver, {'goalKmh': 92, 'feedback': 'slip'})
        page.locator('#startBtn').click()
        page.evaluate("""()=>{
            window.showerTrace=[];
            function observe(){
                const q=__coastState();
                if(q.time>0 && !showerTrace[q.time|0])
                  showerTrace[q.time|0]=[q.time,q.s,q.speed,q.precipitation,q.roadFilm,q.puddles,q.wetness,
                    q.waterPickup,q.weatherLight.extinction,q.weatherLight.sun,q.onCourse,q.impact];
                window.driveInput?.();
                if(q.mode==='drive')requestAnimationFrame(observe);
            }
            observe();
        }""")
        frames = {}
        for name, seconds in [('clear', 3), ('rain', 26), ('runoff', 39), ('drying', 63)]:
            page.wait_for_function('t=>__coastState().time>=t', arg=seconds, timeout=75000)
            s = page.evaluate('__coastState()')
            assert s['mode'] == 'drive' and s['weather'] == 'dynamic'
            assert abs(s['time'] - s['weatherTime']) < .009
            frames[name] = s
            page.screenshot(path=str(args.output / (name + '.png')))
            print(name, round(s['s']), 'm', round(s['speed']), 'km/h',
                  'rain', round(s['precipitation'], 3), 'wet', round(s['wetness'], 3), flush=True)
        assert frames['clear']['wetness'] == 0
        assert frames['rain']['precipitation'] > .5 and frames['rain']['puddles'] > .55
        assert frames['runoff']['precipitation'] == 0 and frames['runoff']['wetness'] > .5
        assert frames['drying']['wetness'] < .05
        if args.stationary:
            assert max(abs(s['s']-first['s']) for s in frames.values()) < .1
        else:
            assert frames['drying']['s'] > 850 and frames['rain']['waterPickup'] > .01
        trace = page.evaluate('showerTrace')
        result = dict(url=url, hardware=hardware, loading=first['loading'], frames=frames,
                      stationary=args.stationary, trace=trace, errors=errors)
        (args.output / 'front.json').write_text(json.dumps(result, ensure_ascii=False, indent=2))
        assert not errors, errors[:1]
    finally:
        browser.close()
