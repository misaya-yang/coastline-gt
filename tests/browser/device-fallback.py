"""Exercise the CPU WebGL 2 and no-WebGL recovery paths in isolated local Chrome.

These deliberately forced browser modes are not hardware or thermal benchmarks.
"""
import argparse
import json
from pathlib import Path
from time import perf_counter
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import sync_playwright
from local_case import case_url, verify_case


DRIVE = """()=>new Promise(resolve=>{
 const frames=[],start=performance.now();
 let lastTime=0;
 function frame(){
  const s=__coastState(),ms=performance.now()-start;
  if (s.time>lastTime){
   frames.push({ms,time:s.time,s:s.s,kmh:s.speed,buffer:s.drawingBuffer,
    calls:s.drawCalls,triangles:s.triangles,onCourse:s.onCourse,impact:s.impact});
   lastTime=s.time;
  }
  if(s.time>=3||ms>20000)resolve(frames);
  else requestAnimationFrame(frame);
 }
 requestAnimationFrame(frame);
})"""


def recovery(api, url, out):
    with api.chromium.launch(channel='chrome', args=['--disable-webgl']) as browser:
        page = browser.new_page(viewport={'width': 1280, 'height': 720})
        page.goto(url, wait_until='domcontentloaded')
        panel = page.locator('.renderer-failure')
        panel.wait_for()
        assert 'WebGL' in panel.inner_text()
        assert page.evaluate("document.getElementById('hud').inert && !window.__coastReady")
        assert panel.locator('button').evaluate('(e)=>e===document.activeElement')
        page.screenshot(path=out / 'webgl-unavailable.png')
        panel.locator('a').click()
        page.wait_for_function("""()=>document.querySelector('#offline-image')?.naturalWidth>0
         && !document.querySelector('#offline-view').hidden""")
        saved = parse_qs(urlsplit(page.url).query)
        for key in ('car', 'circuit', 'quality', 'resolution', 'lighting'):
            assert saved[key] == parse_qs(urlsplit(url).query)[key]
        page.screenshot(path=out / 'static-garage.png')


def drive(api, url, case, out):
    flags = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    with api.chromium.launch(channel='chrome', args=flags) as browser:
        page = browser.new_page(viewport={'width': 1280, 'height': 720}, device_scale_factor=2)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
        page.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)
        start = perf_counter()
        page.goto(url, wait_until='domcontentloaded')
        page.wait_for_function('()=>window.__coastReady&&__coastState().launchReady', timeout=90000)
        ready = perf_counter() - start
        driver = page.evaluate("""()=>{
         const gl=document.querySelector('#world').getContext('webgl2');
         return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
        }""")
        assert 'SwiftShader' in driver
        antialias = page.evaluate("document.querySelector('#world').getContext('webgl2').getContextAttributes().antialias")
        assert not antialias, 'CPU fallback must not rasterize a multisampled default framebuffer'
        initial = page.evaluate('__coastState()')
        verify_case(initial, {**case, 'quality': 'eco'})
        assert initial['software'] and initial['limited'] and initial['targetHz'] == 30
        assert initial['resolution'] == 'adaptive' and not initial['depthOptics']
        page.locator('#startBtn').dispatch_event('click')
        page.keyboard.down('w')
        frames = page.evaluate(DRIVE)
        page.keyboard.up('w')
        page.screenshot(path=out / 'software-drive.png', scale='css')
        gl_error = page.evaluate("document.querySelector('#world').getContext('webgl2').getError()")
        result = dict(browser=browser.version, driver=driver, antialias=antialias, readySeconds=ready, initial=initial,
                      frames=frames, errors=errors, glError=gl_error)
        (out / 'software-drive.json').write_text(json.dumps(result, ensure_ascii=False, indent=2))
        assert not gl_error and not errors, errors
        assert len(frames) >= 10 and frames[-1]['kmh'] > 35 and frames[-1]['s'] > initial['s'] + 10
        assert all(f['onCourse'] and not f['impact'] for f in frames)
        assert all(f['buffer'][0] * f['buffer'][1] <= 768 * 432 for f in frames)
        print(driver, len(frames), 'driving frames', frames[-1])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default='http://127.0.0.1:8090')
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--weather', choices=['clear', 'rain', 'fog'], default='clear')
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    case = dict(scene='regional', car='930', circuit='ginestre', weather=args.weather, quality='high')
    url = case_url(args.url, case) + '&lighting=ultra&resolution=2160p'
    with sync_playwright() as api:
        recovery(api, url, args.output)
        drive(api, url, case, args.output)
