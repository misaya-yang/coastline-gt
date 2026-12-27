#!/usr/bin/env python3
"""Drive a branching circuit in local Chrome. Requires Python Playwright and hardware WebGL 2.

    python tests/browser/junction-drive.py --output /tmp/junctions
    python tests/browser/junction-drive.py --output /tmp/grades --runs shortcuts --coast 2920 5126
    python tests/browser/junction-drive.py --output /tmp/touge --circuit akina --layout grand --time day
    python tests/browser/junction-drive.py --output /tmp/snow --circuit alpine --runs main shortcuts
    python tests/browser/junction-drive.py --output /tmp/shelf --circuit desert --layout grand --runs main shortcuts
    python tests/browser/junction-drive.py --output /tmp/yard --circuit city --layout grand --weather rain --driver --runs main shortcuts
    python tests/browser/junction-drive.py --output /tmp/timing --live --runs shortcuts --seconds 55

Default runs use controlled rAF and standard Gamepad input, plus the player's R
key after hitting the dead-end rail. --live measures normal rAF without captures
or clock patches. Use --runs followed by a branch id to take just that route.
"""
import argparse
import gzip
import hashlib
import json
import math
import os
from pathlib import Path
import runpy
import statistics
from urllib.parse import urlencode

from playwright.sync_api import sync_playwright

from local_case import case_url, read_hardware_webgl, verify_case


HERE = Path(__file__).resolve().parent
PILOT = (HERE / 'junction-pilot.mjs').read_text()
CLOCK = runpy.run_path(str(HERE / 'drive-replay.py'))['CLOCK']
SLOTS = """() => Object.keys(localStorage).filter(k => /^coast-gt-(lap|record)/.test(k))"""


def wait_for_start(page, live):
    page.wait_for_function("""live => {
        if (!live) advance(1);
        return window.__coastReady && __coastState().launchReady;
    }""", arg=live, polling=25, timeout=120000)
    return page.evaluate('__coastState()')


def check_save(page, report, live, dest, reload_ghost):
    plan, end = report['plan'], report['end']
    slots = page.evaluate(SLOTS)
    if end['raceMode'] == 'rivals' or end['mode'] != 'finished':
        assert not slots, slots
        return
    assert slots == [plan['key']] and end['newBest'], (slots, plan['key'])
    via = ':via-'+'+'.join(plan['selected']) if plan['separateRecords'] and plan['selected'] else ''
    assert end['recordKey'] == plan['baseKey']
    assert slots[0] == plan['baseKey']+via, slots
    assert (':grand-v1' in slots[0]) == (end['layout'] == 'grand'), slots
    raw = page.evaluate('key => localStorage[key]', slots[0])
    record = json.loads(raw)
    frames, splits = record['frames'], record['splits']
    assert len(splits) == len(plan['gates']) and all(a < b for a, b in zip([0]+splits, splits+[end['time']]))
    assert all(a[0] < b[0] for a, b in zip(frames, frames[1:]))
    assert abs(frames[-1][0] - end['time']) < .002 and abs(record['time'] - end['time']) < 1e-6
    if plan['separateRecords']:
        assert slots[0] == end['lapRecordKey'], slots
        # Every clean split goes to the roads actually taken before that
        # gate. In particular, the two alpine forks have a gate between them.
        sectors = page.evaluate("""() => Object.fromEntries(Object.keys(localStorage)
            .filter(k=>k.startsWith('coast-gt-sectors-v1:')).map(k=>[k,JSON.parse(localStorage[k])]))""")
        lines, boundaries = [], [0, *splits, end['time']]
        for index, gate in enumerate(plan['gates']+[plan['length']]):
            taken = [b['id'] for b in plan['edges'] if b['id'] in plan['selected'] and b['end'] < gate]
            slot = 'coast-gt-sectors-v1:'+plan['baseKey']+(':via-'+'+'.join(taken) if taken else '')
            elapsed = boundaries[index+1]-boundaries[index]
            assert abs(sectors[slot][index]-elapsed) < 1e-6, (slot, index, sectors)
            lines.append(slot)
        assert sum(t is not None for line in sectors.values() for t in line) == len(lines), sectors
        report['sectorSlots'] = lines
    # A replay saved only on the main spline must fail even if its time is correct.
    distances = {}
    for branch in plan['edges']:
        mid = branch['midpoint']
        if branch['id'] in plan['selected']:
            distances[branch['id']] = min(math.dist(f[1:4], [mid[k] for k in 'xyz']) for f in frames)
    assert all(x < 5 for x in distances.values()), distances
    if reload_ghost:
        verify_ghost = runpy.run_path(str(HERE/'grand-drive.py'))['verify_ghost']
        verify_ghost(page, dest, dict(key=slots[0], raw=raw), end)
        report['captures'].append('ghost-reloaded.png')
        menu = page.evaluate('__coastState()')
    else:
        page.reload(wait_until='domcontentloaded')
        menu = wait_for_start(page, live)
    verify_case(menu, report['case'])
    assert menu['best'] == record['time']
    assert page.evaluate('key => localStorage[key]', slots[0]) == raw
    # Ask the production ghost interpolator for the reloaded racing line.
    # Compare with physical positions recorded during this lap, not with
    # the nominal spline, or a ghost travelling the wrong road could pass.
    probes = [e for e in report['events'] if e['name'].endswith(('-middle', '-approach'))]
    replay = page.evaluate("""async ([key, probes]) => {
        const [T, {createTrack}, {createRace}] = await Promise.all([
            import('three'), import('/src/world/track.mjs'), import('/src/race/race.mjs')
        ]);
        const {circuitId, layout} = __coastState();
        const race = createRace(createTrack(T, null, {circuitId, layout}), localStorage, key);
        return Object.fromEntries(probes.map(({name,time,position:[x,y,z]})=>{
            const pose = race.ghost(time);
            return [name, Math.hypot(pose.x-x, pose.y-y, pose.z-z)];
        }));
    }""", [plan['baseKey'], probes])
    assert replay and all(error < .5 for error in replay.values()), replay
    report['save'] = dict(key=slots[0], time=menu['best'], sha256=hashlib.sha256(raw.encode()).hexdigest(),
                          frames=len(frames), splits=splits, ghostMidpointErrorM=distances, replayErrorM=replay)


def drive_backwards(page):
    # Cross the line backwards, then forwards without visiting any checkpoint.
    events = []
    for key in ('s', 'w'):
        page.keyboard.down(key)
        q = page.evaluate("""key => {
            for (let i=0; i<250; ++i) {
                advance(1, 1000/20);
                const q = __coastState();
                if (key === 's' ? q.s > q.trackLength-25 : q.s < 8) return q;
            }
            throw Error('Did not cross the line using '+key);
        }""", key)
        page.keyboard.up(key)
        assert q['mode'] == 'drive' and not q['routeBlocked'] and not q['checkpoint'] and not q['lapProgress']
        assert q['wrongWay'] == (key == 's') and not page.evaluate(SLOTS)
        events.append({k:q[k] for k in ('s','gear','speed','time','wrongWay','checkpoint','lapProgress')})
    return events


def check_coasting(report):
    intervals = []
    for at in report['options']['coast']:
        run = report['coasts'][str(at)]
        assert all(v['throttle'] == v['brake'] == 0 for v in run[1:])
        a, b = next(v for v in run if v['time']-run[0]['time'] >= .35), run[-1]
        dt = b['time']-a['time']
        assert dt > 1 and all(v['gear'] == a['gear'] and v['surface'] == a['surface'] for v in run)
        dx, dy, dz = [y-x for x,y in zip(a['position'], b['position'])]
        intervals.append(dict(at=at, grade=dy/math.hypot(dx,dz), seconds=dt, gear=a['gear'],
                              surface=a['surface'], releaseKmh=run[0]['v']*3.6, initialKmh=a['v']*3.6, finalKmh=b['v']*3.6,
                              acceleration=(b['v']-a['v'])/dt))
    up, down = intervals
    report['coasting'] = intervals
    assert up['surface'] == down['surface'] and up['gear'] == down['gear']
    assert abs(up['releaseKmh']-down['releaseKmh']) < 1.5, intervals
    assert up['grade'] > .04 and down['grade'] < -.04 and down['acceleration'] > up['acceleration']+0.5, intervals
    print('Coasting', intervals, flush=True)


def check_lap(report):
    plan, end, runs = report['plan'], report['end'], report['segments']
    selected = plan['selected']
    events = {event['name']: event for event in report['events']}
    gates = [event for name, event in events.items() if name.startswith('gate-')]
    assert end['mode'] == 'finished' and end['lapProgress'] == 1 and not end.get('branchId')
    assert len(gates) == end['checkpoint'] == end['checkpointTotal'] == len(plan['gates']) > 0
    assert [g['checkpoint'] for g in gates] == list(range(1, len(gates)+1))
    if end['raceMode'] == 'solo':
        dirty = [g['checkpoint'] for g in gates if not g['clean']]
        assert dirty == ([report['reset']['checkpoint']+1] if 'reset' in report else []), gates
        if 'reset' not in report:
            assert end['telemetry']['contacts'] == end['telemetry']['offroad'] == end['postHits'] == 0
    if 'clearance' in report:
        assert set(report['clearance']) == set(selected)
        for name, sweep in report['clearance'].items():
            assert sweep['samples'] > 0 and sweep['worst']['riseM'] < .003, (name, sweep)
            assert sweep['maxDeckErrorM'] < .026, (name, sweep)
    if end['raceMode'] == 'rivals':
        assert len(end['rivals']) == 3 and len(end['standings']) == 4
        assert end['standings'][end['rank']-1]['id'] == 'player'
        assert all(r['next'] >= 1 and r['time'] > 0 for r in end['rivals']), end['rivals']
        if plan.get('separateRecords'):
            traffic = {r['id']: set() for r in end['rivals']}
            edges = {b['id']: b for b in plan['edges']}
            for row in report['trace']:
                assert len(row['opponents']) == 3
                for car in row['opponents']:
                    assert not car['routeBlocked'], car
                    if car['branchId']:
                        road = edges[car['branchId']]
                        assert 0 <= car['branchS'] <= road['length'] + .01
                        assert road['start'] - 1 <= car['s'] <= road['end'] + 1
                        traffic[car['id']].add(road['id'])
            report['opponentRoutes'] = {k: sorted(v) for k,v in traffic.items()}
    expected = plan['length'] - report['startStation']
    for b in plan['edges']:
        name = b['id']
        selected_edge = name in selected
        assert (name+'-entered' in events) == selected_edge
        assert name+'-approach' in events
        if not b['deadEnd']:
            s = runs[name]
            s['elapsedSec'] = s['exit']['time'] - s['entry']['time']
            s['metres'] = s['exit']['distance'] - s['entry']['distance']
            s['averageKmh'] = 3.6*s['metres']/s['elapsedSec']
            surveyed = b['length'] if selected_edge else b['end']-b['start']
            assert abs(s['metres'] - (surveyed+90)) < .03*surveyed+6, s
        if selected_edge:
            middle = events[name+'-middle']
            assert middle['surface'] == b['surface'], middle
            if b['deadEnd'] and 'returnDistance' in plan:
                assert name+'-turn' in events and name+'-return' in events and name+'-left' in events
                expected = plan['returnDistance'] - report['startStation']
            elif b['deadEnd']:
                stop = events[name+'-stop']
                assert stop['impact'] > .05 and 0 < b['length']-stop['d'] < 6, stop
                assert report['reset']['checkpoint'] == stop['checkpoint']
                expected += b['length']+b['start']-report['reset']['s']
            else:
                assert name+'-left' in events and name+'-merge' in events
                expected -= b['end']-b['start']-b['length']
    assert abs(report['pathMetres']-expected) < .015*expected, (report['pathMetres'], expected)
    report['surveyMetres'] = expected
    for name, event in events.items():
        if 'cue' not in event:
            continue
        edge, instant = name.rsplit('-', 1)
        dead = next(b['deadEnd'] for b in plan['edges'] if b['id'] == edge)
        phase = {'approach':'approach', 'fork':'active', 'merge':'merge', 'middle':'dead' if dead else 'active', 'stop':'dead',
                 'turn':'dead', 'return':'return'}[instant]
        cue = event['cue']
        assert cue and cue['visible'] and cue['text'] and (cue['id'], cue['phase']) == (edge, phase), event
        if instant == 'middle':
            assert event['pinErrorPx'] < 3, event
            if report['case']['circuit'] == 'akina':
                reading = event['terrain']
                grade = reading['grade']
                assert ('上坡' if grade > 0 else '下坡') in reading['label'], reading
                assert abs(float(reading['label'].split()[-1].rstrip('%'))-abs(grade)) < 1, reading
                assert abs(float(reading['detail'].split()[0])-reading['height']) < 1.5, reading
        if phase == 'dead':
            assert '不通' in cue['text'] and ('掉头' in cue['text'] or '返回主路' in cue['text']), cue


def live_timing(samples):
    values = sorted(samples)
    n = len(values)
    def quantile(p):
        return values[math.ceil(n*p)-1]
    return dict(frames=n, meanMs=statistics.mean(values), p50Ms=quantile(.5), p95Ms=quantile(.95),
                p99Ms=quantile(.99), worstMs=values[-1], meanFps=1000/statistics.mean(values),
                onePercentLowFps=1000/statistics.mean(values[-math.ceil(.01*n):]),
                over50Ms=sum(dt > 50 for dt in values), over100Ms=sum(dt > 100 for dt in values))


def drive(browser, args, run):
    case = dict(scene='regional', circuit=args.circuit, car=args.car, weather=args.weather, quality=args.quality)
    url = case_url(args.url, case)+'&'+urlencode(dict(layout=args.layout, grip=args.grip,
                                                    resolution='720p' if args.quality=='eco' else 'native'))
    if args.time:
        url += '&'+urlencode(dict(time=args.time))
    if args.weather=='dynamic':
        url += '&'+urlencode(dict(forecast=args.forecast or 1))
    cabin = '竞速驾驶员' if args.driver else '驾驶舱' if args.cockpit else None
    case['layout'] = args.layout
    dest = args.output / run
    dest.mkdir(exist_ok=True, parents=True)
    viewport = dict(width=args.width, height=round(args.width*9/16))
    context = browser.new_context(viewport=viewport, device_scale_factor=1, locale='zh-CN')
    if not args.live:
        context.add_init_script(CLOCK)
    context.add_init_script("localStorage.setItem('coast-gt-mute','1')")
    page = context.new_page()
    errors, warnings, shots = [], [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else
            warnings.append(m.text) if m.type == 'warning' else None)
    page.on('response', lambda r: errors.append(f'{r.status} {r.url}') if r.status >= 400 else None)
    page.on('requestfailed', lambda r: errors.append(f'{r.failure} {r.url}'))
    options = dict(run=run, speed=args.speed, hz=0 if args.live else args.hz, seconds=args.seconds,
                   coast=args.coast, earlyTurn=args.early_turn)
    report = dict(case=case, options=options, url=url, browser=browser.version, viewport=viewport,
                  errors=errors, warnings=warnings, captures=shots,
                  clock='browser rAF' if args.live else 'controlled rAF, not a performance test')
    try:
        page.goto(url, wait_until='domcontentloaded')
        initial = wait_for_start(page, args.live)
        verify_case(initial, case)
        assert initial['grip'] == args.grip and initial['best'] is None
        if args.weather=='dynamic':
            assert initial['weatherSeed']==(args.forecast or 1)
        if args.time:
            assert initial['timeOfDay'] == args.time
        report.update(gpu=read_hardware_webgl(page), loading=initial['loading'], startStation=initial['s'])
        report['plan'] = page.evaluate(PILOT, options)
        page.locator('#raceAiBtn' if run == 'race' else '#startBtn').dispatch_event('click')
        page.wait_for_function("""live => {
            if (!live) advance(1);
            return __coastState().mode === 'drive';
        }""", arg=args.live, polling=25, timeout=90000)
        if run == 'guard':
            report['reverseLine'] = drive_backwards(page)
        if cabin:
            page.keyboard.press('f' if args.driver else 'b')
            page.wait_for_function("""([live, label]) => {
                if (!live) advance(1);
                return __coastState().camera === label;
            }""", arg=[args.live,cabin], polling=20, timeout=30000)
        if args.live:
            page.evaluate('junction.live()')
        else:
            while True:
                event = page.evaluate('junction.tick()')
                if event['pending']:
                    name = event['pending']
                    if not args.no_images:
                        page.screenshot(path=dest/(name+'.png'))
                        shots.append(name+'.png')
                    if name.endswith('-stop') or (run == 'guard' and name.endswith('-middle')):
                        page.keyboard.press('r')
                        page.evaluate('junction.resetAfterKey()')
                    print(run, name, flush=True)
                if event['finished']:
                    break
                if errors:
                    raise RuntimeError(errors[0])
        report.update(page.evaluate('junction.data'))
        report['glError'] = page.evaluate("document.querySelector('#world').getContext('webgl2').getError()")
        end = report['end']
        verify_case(end, case)
        assert end['raceMode'] == ('rivals' if run == 'race' else 'solo') and end['grip'] == args.grip
        if args.quality in ('high', 'standard'):
            assert end['drawingBuffer'] == [viewport['width'], viewport['height']], end['drawingBuffer']
        if args.quality == 'eco':
            assert end['drawingBuffer'] == [1280, 720] and end['targetHz'] == 30
        if cabin:
            assert end['camera'] == cabin and end['cockpit'] is not None
            assert end['cockpit']['seat'] == ('race' if args.driver else 'standard')
        if args.live:
            report['timing'] = live_timing(report['samples'])
        if run == 'guard':
            mid = next(event for event in report['events'] if event['name'].endswith('-middle'))
            assert report['reset'] and end['mode'] == 'drive' and end['checkpoint'] == mid['checkpoint']
            assert end['lapProgress'] < mid['progress'] and not end['routeBlocked']
            report['partial'] = True
        elif args.seconds and end['mode'] == 'drive':
            assert end['time'] >= args.seconds and report['pathMetres'] > 0
            report['partial'] = True
        else:
            check_lap(report)
            if args.coast:
                check_coasting(report)
        check_save(page, report, args.live, dest, args.reload_ghost)
        assert not errors and report['glError'] == 0, (errors, report['glError'])
        print(run, end['mode'], round(report['pathMetres'], 2), 'm', round(end['time'], 3), 's', flush=True)
    except Exception as exc:
        errors.append(str(exc))
        if not page.is_closed():
            report.update(page.evaluate('window.junction?.data ?? {}'))
            report['failureState'] = page.evaluate('window.__coastState?.()')
            page.screenshot(path=dest/'failure.png', timeout=10000)
        raise
    finally:
        for key in ['trace', 'samples']:
            data = report.pop(key, [])
            if data:
                with gzip.open(dest/(key+'.json.gz'), 'wt') as f:
                    json.dump(data, f, separators=(',', ':'))
        (dest/'drive.json').write_text(json.dumps(report, ensure_ascii=False, indent=2))
        context.close()
    return report


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--url', default='http://127.0.0.1:8090')
    p.add_argument('--output', type=Path, required=True)
    p.add_argument('--chrome', default=os.environ.get('CHROME_BIN', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    p.add_argument('--circuit', default='yunling')
    p.add_argument('--layout', default='classic')
    p.add_argument('--time', choices=['day','night'], help='Akina daylight or night lighting')
    p.add_argument('--car', default='r8')
    p.add_argument('--weather', choices=['clear', 'rain', 'fog', 'dynamic'], default='clear')
    p.add_argument('--forecast', type=int, choices=range(1,10))
    p.add_argument('--grip', choices=['classic', 'advanced', 'wheel'], default='classic')
    p.add_argument('--quality', choices=['low', 'eco', 'standard', 'high'], default='high')
    p.add_argument('--width', type=int, default=1440)
    p.add_argument('--speed', type=float, default=135)
    p.add_argument('--early-turn', action='store_true',
                   help='Faster pad strategy using 30 m of road and a 7.5 m/s² dry asphalt corner target')
    p.add_argument('--runs', nargs='+', help='main, shortcuts, recovery, return (physical U-turn), race, guard or any through branch id')
    p.add_argument('--coast', type=int, nargs=2, metavar=('UP','DOWN'),
                   help='Coast uphill and downhill for 2 seconds at matched speed, using main-route metres')
    seats=p.add_mutually_exclusive_group()
    seats.add_argument('--cockpit', action='store_true')
    seats.add_argument('--driver', action='store_true')
    p.add_argument('--no-images', action='store_true')
    p.add_argument('--reload-ghost', action='store_true', help='Also measure the rendered ghost on the next grid')
    p.add_argument('--hz', type=int, choices=[15, 20, 24, 30, 60])
    p.add_argument('--live', action='store_true')
    p.add_argument('--seconds', type=float, help='Partial live run in game seconds')
    args = p.parse_args()
    # The cockpit driver mirror disables itself on steps longer than 48 ms.
    args.hz = args.hz or (30 if args.cockpit or args.driver else 20)
    if args.forecast and args.weather!='dynamic':
        p.error('--forecast requires --weather dynamic')
    if args.time and args.circuit != 'akina':
        p.error('Only Akina has a day/night selection')
    spur = ['recovery','return'] if args.circuit == 'yunling' else []
    runs = args.runs or (['shortcuts'] if args.live else ['main', 'shortcuts', *spur, 'race', 'guard'])
    if args.speed <= 0 or not math.isfinite(args.speed):
        p.error('Specify a positive target speed')
    if args.seconds is not None and (not args.live or args.seconds < 1):
        p.error('Partial duration requires --live and at least one second')
    if args.live and {'recovery', 'guard'} & set(runs):
        p.error('Use controlled rAF for the manual recovery check')
    if args.reload_ghost and (args.live or args.no_images):
        p.error('--reload-ghost needs the controlled clock and image captures')
    if args.coast and (args.seconds or len(runs) != 1 or runs[0] in ('recovery', 'guard', 'race')):
        p.error('--coast requires a single complete timed run')
    if any(not r.isascii() or not r.replace('-', '').isalnum() for r in runs):
        p.error('Expected branch IDs or test names')
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=args.chrome, args=['--enable-gpu', '--mute-audio'])
        reports = {name: drive(browser, args, name) for name in runs}
        browser.close()
    if 'main' in reports and 'shortcuts' in reports and not args.seconds:
        a, b = reports['main'], reports['shortcuts']
        assert a['plan']['baseKey'] == b['plan']['baseKey']
        assert (a['save']['key'] != b['save']['key']) == a['plan']['separateRecords']
        for edge in a['plan']['edges']:
            if edge['deadEnd']:
                continue
            x, y = (d['segments'][edge['id']] for d in (a,b))
            delta = y['elapsedSec']-x['elapsedSec']
            print(edge['id'], round(x['metres']-y['metres'],1), 'm shorter,',
                  round(abs(delta),3), 's slower' if delta > 0 else 's faster')


if __name__ == '__main__':
    main()
