#!/usr/bin/env python3
"""Drive the same live practice corner with axle-based and four-wheel physics."""
import argparse
import base64
import json
import math
import os
from pathlib import Path
import runpy

from playwright.sync_api import sync_playwright

from local_case import case_url, read_hardware_webgl, verify_case

HERE = Path(__file__).resolve().parent
GRIP = runpy.run_path(str(HERE / 'grip-strategies.py'))
WHEEL_IDS = ['FL', 'FR', 'RL', 'RR']


def drive(browser, args, grip):
    circuit = 'bayin' if args.gravel else 'desert'
    model = 'r8' if args.gravel else 'f40'
    section_id = 'ridge' if args.gravel else 'hairpin'
    target, apex = (74, 43) if args.gravel else (86, 53 if args.weather == 'rain' else 61)
    case = dict(scene='regional', circuit=circuit, car=model, weather=args.weather, quality='high')
    fixture = dict(sectionId=section_id, targetKmh=target, apexKmh=apex, loose=args.gravel, hz=30)
    url = case_url(args.url, case) + '&resolution=native&grip=' + grip
    viewport = {'width': args.width, 'height': round(args.width * 9/16)}
    issues, rows, wheel_rows = [], [], []
    folder = args.output / grip
    folder.mkdir(parents=True, exist_ok=True)
    with browser.new_context(viewport=viewport, device_scale_factor=1) as context:
        context.add_init_script(GRIP['CLOCK'])
        context.add_init_script("localStorage.setItem('coast-gt-mute','1')")
        page = context.new_page()
        page.on('pageerror', lambda error: issues.append(str(error)))
        page.on('console', lambda msg: issues.append(msg.text) if msg.type == 'error' else None)
        page.goto(url, wait_until='domcontentloaded')
        page.wait_for_function('()=>{advance(1);return window.__coastReady&&__coastState().launchReady}',
                               polling=25, timeout=90_000)
        initial = page.evaluate('__coastState()')
        verify_case(initial, case)
        assert initial['grip'] == grip
        assert (initial.get('wheels') is not None) == (grip == 'wheel')
        section = page.evaluate((HERE / 'grip-strategy-input.js').read_text(), fixture)
        gpu = read_hardware_webgl(page)
        page.locator('#bendPreset').select_option(section_id, force=True)
        page.evaluate('resetStrategy', args.strategy)
        page.locator('#practiceBtn').dispatch_event('click')
        page.wait_for_function("()=>__coastState().mode==='drive'&&__coastState().raceMode==='practice'", polling=20)
        for _ in range(270):
            batch, sample = page.evaluate("""()=>{
                const batch=strategyFrames(6,false), state=__coastState();
                return [batch,{s:state.s,speed:state.speed,time:state.time,wheels:state.wheels}];
            }""")
            rows.extend(batch['frames'])
            if sample.get('wheels') and sample['time'] > 0:
                wheel_rows.append(sample)
            for shot in batch['stills']:
                (folder / (shot['key'] + '.png')).write_bytes(base64.b64decode(shot['file']))
            if batch['done']:
                break
        final = page.evaluate('__coastState()')
        result = GRIP['report_run'](rows, final, section, 30)
        gl_error = page.evaluate("document.querySelector('#world').getContext('webgl2').getError()")
        assert final['drawingBuffer'] == list(viewport.values())
        assert not issues and not gl_error, (issues, gl_error)
        assert not result['contacts'] and result['offCourseSec'] == 0 and result['cleanSec'], result
        data = dict(case=case, result=result, gpu=gpu, browser=browser.version, strategy=args.strategy,
                    grip=grip, url=url, drawingBuffer=final['drawingBuffer'], section=section)
        if grip == 'wheel':
            assert wheel_rows and [wheel['id'] for wheel in wheel_rows[0]['wheels']] == WHEEL_IDS
            axle_load_gap, axle_slip_gap, lateral_force = [], [], []
            for sample in wheel_rows:
                fl, fr, rl, rr = sample['wheels']
                axle_load_gap.append(max(abs(fl['normalLoad']-fr['normalLoad']), abs(rl['normalLoad']-rr['normalLoad'])))
                axle_slip_gap.append(max(abs(fl['slipAngle']-rl['slipAngle']), abs(fr['slipAngle']-rr['slipAngle'])))
                lateral_force.extend(abs(wheel['forceLat']) for wheel in sample['wheels'])
                for wheel in sample['wheels']:
                    assert all(math.isfinite(wheel[field]) for field in
                               ('normalLoad', 'omega', 'compression', 'slipRatio', 'slipAngle', 'forceLong', 'forceLat'))
                    if wheel['longLimit'] > 0 and wheel['latLimit'] > 0:
                        ellipse = (wheel['forceLat']/wheel['latLimit'])**2 + (wheel['forceLong']/wheel['longLimit'])**2
                        assert ellipse <= 1.0000001, wheel
            data['maxSideLoadGapN'] = max(axle_load_gap)
            data['maxAxleSlipGapRad'] = max(axle_slip_gap)
            data['maxWheelLateralForceN'] = max(lateral_force)
            assert data['maxSideLoadGapN'] > 100 and data['maxAxleSlipGapRad'] > .01 and data['maxWheelLateralForceN'] > 400
        (folder / 'run.json').write_text(json.dumps(dict(data, wheelSamples=wheel_rows, frames=rows), indent=2))
        print(json.dumps(data, ensure_ascii=False), flush=True)
        return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default='http://127.0.0.1:18308')
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--weather', choices=['clear', 'rain'], default='rain')
    parser.add_argument('--strategy', choices=['early', 'trail', 'late'], default='early')
    parser.add_argument('--gravel', action='store_true')
    parser.add_argument('--width', type=int, default=864)
    parser.add_argument('--chrome', default=os.environ.get(
        'CHROME_BIN', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    args = parser.parse_args()
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=args.chrome, headless=True, args=['--enable-gpu'])
        try:
            runs = [drive(browser, args, grip) for grip in ('advanced', 'wheel')]
        finally:
            browser.close()
    assert abs(runs[0]['result']['commonEntry']['speed'] - runs[1]['result']['commonEntry']['speed']) < 3.0
    (args.output / 'comparison.json').write_text(json.dumps(runs, indent=2) + '\n')


if __name__ == '__main__':
    main()
