#!/usr/bin/env python3
"""Replay timed key presses from rest before each junction. No line follower."""

import argparse
import json
from pathlib import Path
import runpy

from playwright.sync_api import sync_playwright
from local_case import case_url, read_hardware_webgl, verify_case

JUNCTION = runpy.run_path(str(Path(__file__).with_name('junction-drive.py')))
# Metres on the main alignment, seconds of throttle, steering intervals, duration.
# The last two approaches curve in the opposite direction before the turn-off.
ROUTES = {
    'alpine-kept-road': ('alpine', 773, 2.65, [('a', 2.35, 5.15)], 5.5),
    'alpine-melt-shelf': ('alpine', 1256, 2.65, [('a', 2.35, 4.7)], 5.1),
    'painted-shelf': ('desert', 5627, 3, [('d', 1.5, 2.1), ('a', 4, 4.4)], 5.7),
    'bonded-scale': ('city', 1982, 3, [('a', 2.1, 2.7), ('d', 3.3, 5.1)], 5.2)
}


def replay(browser, base, output, edge):
    course, start, throttle, turns, duration = ROUTES[edge]
    case = dict(circuit=course, layout='classic' if course == 'alpine' else 'grand',
                scene='regional', car='r8', weather='clear', quality='standard')
    errors, rows = [], []
    url = case_url(base, case) + '&grip=normal'

    def place_grid(route):
        # Test-only start grid before the countdown. Production handles all
        # subsequent inputs, steering, suspension, collisions and projection.
        response = route.fetch()
        source = response.text()
        marker = 'modeGeneration++;selectRace(next);hardReset();tour.start();'
        assert source.count(marker) == 1
        place = f'vehicle.reset({start});race.reset({start});props.reset(state);resetVisual();car.update(state,0);'
        route.fulfill(response=response, body=source.replace(marker, marker+place))

    with browser.new_context(viewport=dict(width=1280, height=720), service_workers='block') as ctx:
        ctx.add_init_script(JUNCTION['CLOCK'])
        page = ctx.new_page()
        page.route('**/src/app/main.mjs*', place_grid)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url, wait_until='domcontentloaded')
        verify_case(JUNCTION['wait_for_start'](page, False), case)
        gpu = read_hardware_webgl(page)
        page.locator('#startBtn').dispatch_event('click')
        page.wait_for_function("""()=>{
          advance(1);const q=__coastState();return q.mode==='drive' && q.countdown<=0;
        }""", polling=5, timeout=60000)
        assert abs(page.evaluate('__coastState().s')-start) < .1
        commands = [('w', 0, throttle), *turns]
        for frame in range(round(duration*60)):
            for key, begin, end in commands:
                if frame == round(begin*60):
                    page.keyboard.down(key)
                if frame == round(end*60):
                    page.keyboard.up(key)
            rows.append(page.evaluate("""()=>{
              advance(1);
              const {time,s,branchId,branchS,roadSurface,speed,steer,throttle,routeBlocked,
                     impact,postHits,onCourse,wrongWay}=__coastState();
              return {time,s,branchId,branchS,roadSurface,speed,steer,throttle,routeBlocked,
                      impact,postHits,onCourse,wrongWay};
            }"""))
        gl = page.evaluate("document.querySelector('#world').getContext('webgl2').getError()")
        page.screenshot(path=output/(edge+'.png'))
        (output/(edge+'.json')).write_text(json.dumps(dict(
            case=case, browser=browser.version, gpu=gpu, fixedHz=60, startM=start,
            commands=commands, trace=rows, gl=gl, errors=errors), ensure_ascii=False))
        end = rows[-1]
        print(edge, round(end['s'],1), end['branchId'], round(end['branchS'],1), round(end['speed'],1), flush=True)
        assert not errors and not gl
        assert end['branchId'] == edge and end['branchS'] > 42
        assert all(r['onCourse'] and not any(r[k] for k in ('routeBlocked','impact','postHits','wrongWay'))
                   for r in rows)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default='http://127.0.0.1:8090')
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--edges', nargs='+', choices=ROUTES, default=list(ROUTES))
    args = parser.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        with pw.chromium.launch(channel='chrome', headless=True, args=['--enable-gpu','--mute-audio']) as chrome:
            for edge in args.edges:
                replay(chrome, args.url, args.output, edge)
