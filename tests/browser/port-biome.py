#!/usr/bin/env python3
"""Drive short Port Meridian reaches with fixed inputs; capture native WebGL PNGs."""
import argparse
import base64
import json
from pathlib import Path
import runpy

from playwright.sync_api import sync_playwright

from local_case import case_url, read_hardware_webgl, verify_case

HERE = Path(__file__).parent
CLOCK = runpy.run_path(str(HERE / 'grand-drive.py'))['CLOCK']
DRIVER = (HERE / 'line-driver.js').read_text()
PROBE = """
window.portReady=false;
Promise.resolve(terrain.scansReady).finally(()=>window.portReady=true);
window.portStart=(s,shot)=>{
 vehicle.reset(s);race.reset(s);resetVisual();countdown=0;
 while(view!==shot)changeView();
};
window.portGround=(s)=>{
 const result=[];
 for(let i=-42;i<=76;i+=12){const q=track.sample(s+i);
  for(const d of [-51,-33,-22,-14,14,22,33,51]){
    const x=q.x+d*Math.cos(q.yaw),z=q.z-d*Math.sin(q.yaw);
    result.push([s+i,d,x,terrain.renderedGroundY(x,z),z]);
  }
 }
 return result;
};
window.portLots=()=>terrain.group.getObjectByName('Meridian Freight Belt / eastern reclaimed shore')?.userData.estuary;
window.portBankHits=()=>{
 const ground=terrain.group.children.filter(o=>o.name==='Harbour apron and dredged basin');
 const ray=new T.Raycaster();
 return [.37,.42,.47,.52,.57].flatMap(v=>[.12,.22,.63,.73,.83,.93].map(u=>{
  ray.setFromCamera(new T.Vector2(u*2-1,1-v*2),camera);
  const hit=ray.intersectObjects(ground,false)[0];
  if(!hit)return null;
  const q=track.project(hit.point.x,hit.point.z);
  return [u,v,q.s,q.lateral,...hit.point.toArray()];
 })).filter(Boolean);
};
window.portWorks=()=>{
 const result=[];
 terrain.group.traverse(o=>{if(o.userData.renewal)result.push(o.userData.renewal);});
 return result;
};
"""
FOLLOW = """at=>{
 for(let i=0;i<12;i++){
  const s=__coastState();
  if(!s.onCourse || s.impact>=.05 || s.telemetry.rail || s.telemetry.offroad)
    throw Error('Contact at '+s.s);
  if(s.s>=at)return true;
  advance(1,1000/30);
 }
 return false;
}"""


def save_frame(page, output, name):
    state, payload = page.evaluate('replayFrame()')
    actual = page.evaluate('__coastState()')
    state.update(file=name, cameraPosition=actual['cameraPosition'], cameraFov=actual['cameraFov'],
                 buffer=actual['drawingBuffer'], mode=actual['mode'], surface=actual['roadSurface'],
                 drawCalls=actual['drawCalls'], triangles=actual['triangles'],
                 glError=page.evaluate("document.querySelector('#world').getContext('webgl2').getError()"))
    assert state['onCourse'] and state['impact'] < .05 and state['glError'] == 0 and state['mode'] == 'drive'
    (output / name).write_bytes(base64.b64decode(payload))
    return state


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--weather', nargs='+', choices=('clear', 'rain'), default=['clear', 'rain'])
    parser.add_argument('--stations', nargs='+', type=int, required=True)
    parser.add_argument('--width', type=int, default=1920)
    parser.add_argument('--quality', choices=('low', 'high'), default='high')
    parser.add_argument('--camera', choices=('chase', 'hood'), default='chase')
    parser.add_argument('--classic', action='store_true')
    parser.add_argument('--motion', type=int)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    view = 2 if args.camera == 'hood' else 0
    viewport = dict(width=args.width, height=round(args.width*9/16))
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
                                     args=['--enable-gpu', '--mute-audio'])
        for weather in args.weather:
            case = dict(scene='regional', circuit='city', car='amggt', quality=args.quality, weather=weather)
            if not args.classic:
                case['layout'] = 'grand'
            url = case_url(args.url, case)+'&resolution=native'
            with browser.new_context(viewport=viewport, device_scale_factor=1) as ctx:
                ctx.add_init_script(CLOCK)
                errors = []
                page = ctx.new_page()
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
                page.on('response', lambda r: errors.append(f'{r.status} {r.url}') if r.status >= 400 else None)

                def probe(route):
                    response = route.fetch()
                    route.fulfill(response=response, body=response.text()+PROBE)

                page.route('**/src/app/main.mjs', probe)
                page.goto(url, wait_until='domcontentloaded')
                page.wait_for_function(
                    '()=>{advance(1);return window.__coastReady&&__coastState().launchReady&&window.portReady}',
                    polling=35, timeout=120000)
                verify_case(page.evaluate('__coastState()'), case)
                gpu = read_hardware_webgl(page)
                page.evaluate(DRIVER, 82)
                page.locator('#startBtn').dispatch_event('click')
                data = dict(case=case, url=url, gpu=gpu, frames=[], terrain={}, errors=errors,
                            estuary=page.evaluate('portLots()'), works=page.evaluate('portWorks()'))
                for station in args.stations:
                    page.evaluate('([s,view])=>portStart(s,view)', [station-65, view])
                    for _ in range(40):
                        if page.evaluate(FOLLOW, station):
                            break
                    else:
                        raise RuntimeError(f'Station {station} not reached')
                    frame = save_frame(page, args.output, f'{weather}-{station:04}.png')
                    data['frames'].append(frame)
                    data['terrain'][station] = page.evaluate('portGround', station)
                    if 2720 <= station <= 2940:
                        data['bankSightlines'] = page.evaluate('portBankHits()')
                    if args.motion == station:
                        for i in range(1, 10):
                            page.evaluate('advance(8)')
                            state = save_frame(page, args.output, f'{weather}-{station:04}-motion-{i:02}.png')
                            data['frames'].append(state)
                    print(weather, station, round(frame['s'], 2), round(frame['speed'], 1), flush=True)
                (args.output / f'{weather}.json').write_text(json.dumps(data, indent=2)+'\n')
                assert not errors, errors
        browser.close()


if __name__ == '__main__':
    main()
