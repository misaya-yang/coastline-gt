#!/usr/bin/env python3
"""Instrument hill response in real WebGL, using only the player's pedals and stick.

    python tests/browser/junction-grades.py --output /tmp/classic
    python tests/browser/junction-grades.py --output /tmp/twin --layout grand

Run a local server and pass --url plus --output. Each trial starts on the grid.
Use --stations to select comparable straights on another alignment. The fixed
animation clock makes commands repeatable and cannot measure rendering speed.
"""
import argparse
import json
import math
import os
from pathlib import Path
import runpy
from urllib.parse import urlencode
from playwright.sync_api import sync_playwright
from local_case import case_url, read_hardware_webgl, verify_case

HERE = Path(__file__).resolve().parent
CLOCK = runpy.run_path(str(HERE / 'drive-replay.py'))['CLOCK']
PILOT = (HERE/'line-driver.js').read_text()

# Keep a read-only reference to the perspective camera actually used for
# the world pass. Match its pose and FOV to the public snapshot before use.
OBSERVE = """async ({stations,hz,targetKmh,pedal}) => {
  const [T, {createTrack}] = await Promise.all([import('three'),import('/src/world/track.mjs')]);
  const {circuitId, layout} = __coastState();
  const track = createTrack(T,null,{circuitId,layout});
  const cameras = new Set(), after = T.Scene.prototype.onAfterRender;
  T.Scene.prototype.onAfterRender = function(renderer,scene,camera,...args) {
    if (camera.isPerspectiveCamera && camera.far>1000) cameras.add(camera);
    return after.call(this,renderer,scene,camera,...args);
  };
  const steer = window.driveInput;
  const clamp = n=>Math.max(0,Math.min(1,n));
  let station, trial, index, integral, entry, events, rows, active;
  function sample(q) {
    const [x,y,z]=q.cameraPosition;
    const camera = [...cameras].find(c=>Math.abs(c.fov-q.cameraFov)<.001 &&
        Math.hypot(x-c.position.x,y-c.position.y,z-c.position.z)<.001);
    if (!camera) throw Error('No matching camera for '+q.camera);
    const forward = camera.getWorldDirection(new T.Vector3());
    const pitch = Math.asin(forward.y);
    const a=track.sample(q.s-2), b=track.sample(q.s+2), ahead=track.sample(q.s+40);
    const grade = (b.y-a.y)/Math.hypot(b.x-a.x,b.z-a.z);
    const marker = new T.Vector3(ahead.x,ahead.y,ahead.z).project(camera);
    return {s:q.s, t:q.time, v:q.speed/3.6, gear:q.gear, rpm:q.rpm, shifting:q.shifting,
      road:q.roadSurface, position:q.position, grade, roadDeg:Math.atan(grade)*180/Math.PI,
      yaw:q.yaw, camera:q.camera, cameraPosition:q.cameraPosition, fov:q.cameraFov,
      pitchDeg:pitch*180/Math.PI, horizonY:.5+.5*Math.tan(pitch)/Math.tan(q.cameraFov*Math.PI/360),
      road40Y:(1-marker.y)/2, throttle:q.throttle, brake:q.brake, steer:q.steer,
      longitudinalAccel:q.longitudinalAccel, lateralAccel:q.lateralAccel, slip:q.slip,
      driftAngle:q.driftAngle, tyres:q.tyres, abs:q.absActive, airborne:q.airborne, buffer:q.drawingBuffer};
  }
  window.gradeTrial = {
    begin(name) {
      trial=name; index=0; station=stations[0]; integral=0; entry=null; rows=[]; events=[];
      active=true;
    },
    get results(){return events;},
    advanceBatch(){
      for(let i=0; i<40 && active; ++i) {
        advance(1,1000/hz);
        const q=__coastState();
        if(q.mode!=='drive' || q.branchId || q.wrongWay || q.routeBlocked || !q.onCourse ||
           q.telemetry.offroad || q.telemetry.contacts || q.time>track.length/6)
          throw Error('Interrupted at '+q.s+' m, time '+q.time+' mode '+q.mode);
        if(!entry && q.s>=station) {
          entry=sample(q); rows=[entry];
          return {capture:station};
        }
        if(entry) {
          const row=sample(q);
          rows.push(row);
          if(trial==='brake' ? row.v<.03 : rows.length===2*hz+1) {
            events.push({station,rows});
            station=stations[++index]; entry=null; rows=[]; integral=0;
            if(!station)active=false;
          } else if(row.t-entry.t>5) throw Error('Did not stop at '+station);
        }
      }
      return {done:!active};
    }
  };
  window.driveInput = () => {
    steer();
    if(!active) return;
    const q=__coastState();
    if(station-q.s>105)return;
    let gas=0, brake=0;
    if(!entry) {
      // Pedal feedback only before the marker. The measured interval runs
      // open-loop on both inclines, with steering for lane keeping.
      const error=(targetKmh-q.speed)/3.6;
      if(Math.abs(error)<.65)integral+=error*.70/hz;
      const command=.08+.53*error+integral;
      gas=clamp(command); brake=clamp(-command*.77);
    } else if(trial==='brake')brake=1;
    else if(trial==='pedal')gas=pedal;
    const {buttons}=navigator.getGamepads()[0];
    for(const [button,value] of [[6,brake],[7,gas]])Object.assign(buttons[button],{value,pressed:value>.5});
  };
}"""


def metrics(event, action, args):
    rows = event['rows']
    start, end = rows[0], rows[-1]
    target = args.pedal if action == 'pedal' else 0
    assert all(v['throttle'] == target and v['brake'] == int(action == 'brake') for v in rows[1:])
    assert not any(v['airborne'] for v in rows)
    assert all(v['road'] == start['road'] for v in rows)
    # Skip the pedal filter transient for acceleration. Include it in braking distance.
    a = start if action == 'brake' else next(v for v in rows if v['t']-start['t'] >= .35)
    if action != 'brake':
        assert all(v['gear'] == a['gear'] and not v['shifting'] for v in rows), (action, event['station'])
    elapsed = end['t']-a['t']
    dx, dy, dz = [b-c for b,c in zip(end['position'],a['position'])]
    measured = dy/math.hypot(dx,dz)
    distance = sum(math.dist(v['position'],u['position']) for v,u in zip(rows, rows[1:]))
    return dict(station=event['station'], startKmh=3.6*start['v'], endKmh=3.6*end['v'],
                road=start['road'], gear=start['gear'], grade=measured,
                expectedGravity=-9.81*math.sin(math.atan(measured)), acceleration=(end['v']-a['v'])/elapsed,
                seconds=end['t']-start['t'], distanceM=distance, pitchDeg=start['pitchDeg'],
                roadDeg=start['roadDeg'], horizonY=start['horizonY'], road40Y=start['road40Y'],
                peakSlip=max(abs(v['slip']) for v in rows), peakLateral=max(abs(v['lateralAccel']) for v in rows),
                absFrames=sum(v['abs'] for v in rows))


def drive(page, args, report):
    page.goto(report['url'], wait_until='domcontentloaded')
    page.wait_for_function('()=>{advance(1);return window.__coastReady && __coastState().launchReady}',
                           polling=20, timeout=120000)
    start = page.evaluate('__coastState()')
    verify_case(start, report['case'])
    assert start['grip'] == args.grip
    if args.circuit == 'akina':
        assert start['timeOfDay'] == args.time
    if args.quality == 'high':
        assert start['drawingBuffer'] == [args.width, round(args.width*9/16)]
    report.update(gpu=read_hardware_webgl(page), trackLength=start['trackLength'], loading=start['loading'])
    page.evaluate(PILOT, dict(goalKmh=128, feedback='yaw'))
    page.evaluate(OBSERVE, dict(stations=args.stations, hz=args.hz, targetKmh=args.speed, pedal=args.pedal))
    for i, action in enumerate(args.actions):
        if i:
            page.keyboard.press('Escape')
            assert page.evaluate('__coastState().mode') == 'paused'
        page.locator('#restartBtn' if i else '#startBtn').dispatch_event('click')
        if args.cockpit and page.evaluate('__coastState().camera') != '驾驶舱':
            page.keyboard.press('b')
            page.wait_for_function("()=>{advance(1);return __coastState().camera==='驾驶舱'}",polling=25)
        page.evaluate('action=>gradeTrial.begin(action)', action)
        while True:
            progress = page.evaluate('gradeTrial.advanceBatch()')
            if progress.get('capture') and not i and not args.no_images:
                page.screenshot(path=args.output/f"grade-{progress['capture']}.png")
            if report['errors']:
                raise RuntimeError(report['errors'][0])
            if progress.get('done'):
                break
        trials = page.evaluate('gradeTrial.results')
        (args.output/f'{action}.json').write_text(json.dumps(trials,ensure_ascii=False))
        measurements = [metrics(trial,action,args) for trial in trials]
        report['results'][action] = measurements
        for v in measurements:
            print(action, v['station'], 'grade %.2f%% / speed %.2f → %.2f km/h, a %.3f, d %.2f m, pitch %.2f°' %
                  (v['grade']*100, v['startKmh'], v['endKmh'], v['acceleration'], v['distanceM'], v['pitchDeg']), flush=True)
        assert len({v['gear'] for v in measurements}) == 1
        assert max(abs(v['startKmh']-args.speed) for v in measurements) < .5
        assert len({v['road'] for v in measurements}) == 1
        up, down = max(measurements,key=lambda v:v['grade']), min(measurements,key=lambda v:v['grade'])
        assert up['grade'] > .03 and down['grade'] < -.03
        if action == 'brake':
            assert up['distanceM'] < down['distanceM']
        else:
            delta = down['acceleration']-up['acceleration']
            expected = down['expectedGravity']-up['expectedGravity']
            assert delta > .5
            if action == 'coast':
                # Gravity is not the only force. Allow for small differences
                # in drag, rolling loss and cornering at matching entry speed.
                assert abs(delta-expected) < .3, (delta, expected)
                report['gravity'] = dict(measured=delta, expected=expected, residual=delta-expected)
                report['camera'] = dict(roadDeltaDeg=up['roadDeg']-down['roadDeg'],
                                        pitchDeltaDeg=up['pitchDeg']-down['pitchDeg'],
                                        road40DeltaY=up['road40Y']-down['road40Y'])
    report['glError'] = page.evaluate("document.querySelector('#world').getContext('webgl2').getError()")
    assert report['glError'] == 0 and not report['errors']


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--chrome', default=os.environ.get('CHROME_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    p.add_argument('--url', default='http://127.0.0.1:8090')
    p.add_argument('--output', type=Path, required=True)
    p.add_argument('--circuit', default='akina')
    p.add_argument('--layout', default='classic')
    p.add_argument('--car', default='r8')
    p.add_argument('--weather', choices=['clear','rain','fog'], default='clear')
    p.add_argument('--time', choices=['night','day'], default='day')
    p.add_argument('--quality', choices=['high','low'], default='high')
    p.add_argument('--grip', choices=['classic','advanced','wheel'], default='classic')
    p.add_argument('--stations', nargs='+', type=int)
    p.add_argument('--actions', nargs='+', choices=['coast','pedal','brake'], default=['coast','pedal','brake'])
    p.add_argument('--hz', type=int, choices=[15,20,30,60], default=20)
    p.add_argument('--width', type=int, default=1440)
    p.add_argument('--speed', type=float, default=54)
    p.add_argument('--pedal', type=float, default=.20)
    p.add_argument('--cockpit', action='store_true')
    p.add_argument('--no-images', action='store_true')
    args = p.parse_args()
    if not args.stations:
        if args.circuit != 'akina':
            p.error('Specify surveyed grade stations outside Akina')
        args.stations = [1210,1450,4230,4944,6194,6922] if args.layout == 'grand' else [220,2478,2950,3612]
    if any(b-a<160 for a,b in zip(args.stations,args.stations[1:])) or len(args.stations) < 2:
        p.error('Select both slopes, in driving order, with room for the 105 m approach and test interval')
    case = dict(scene='regional', circuit=args.circuit, car=args.car, weather=args.weather, quality=args.quality)
    url = case_url(args.url,case)+'&'+urlencode(dict(layout=args.layout, grip=args.grip, time=args.time, resolution='native'))
    case['layout']=args.layout
    args.output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=args.chrome, args=['--enable-gpu','--mute-audio'])
        report = dict(case=case,url=url,browser=browser.version,clock='Controlled rAF, not rendering speed',
                      settings=vars(args),errors=[],warnings=[],results={})
        context = browser.new_context(viewport=dict(width=args.width,height=round(args.width*9/16)), device_scale_factor=1)
        context.add_init_script(CLOCK)
        context.add_init_script("localStorage.setItem('coast-gt-mute','1')")
        page = context.new_page()
        page.on('pageerror',lambda e:report['errors'].append(str(e)))
        page.on('console',lambda m:report['errors'].append(m.text) if m.type=='error' else
                report['warnings'].append(m.text) if m.type=='warning' else None)
        page.on('response',lambda r:report['errors'].append(f'{r.status} {r.url}') if r.status>=400 else None)
        try:
            drive(page,args,report)
        except Exception as exc:
            report['errors'].append(str(exc))
            report['failure'] = page.evaluate('window.__coastState?.()')
            page.screenshot(path=args.output/'failure.png', timeout=10000)
            raise
        finally:
            (args.output/'grades.json').write_text(json.dumps(report,ensure_ascii=False,indent=2,default=str))
            browser.close()


if __name__ == '__main__':
    main()
