"""Check one layout's real breakaway furniture, paired near miss, signs and steel."""

import argparse
import base64
import json
import os
import runpy
from pathlib import Path

from playwright.sync_api import sync_playwright

from local_case import REGIONAL_CARS, case_url, read_hardware_webgl, verify_case


HERE = Path(__file__).resolve().parent
CONTROLLER = (HERE/'roadside-all-input.js').read_text()
CLOCK = runpy.run_path(str(HERE/'drive-replay.py'))['CLOCK']
CARS = {**REGIONAL_CARS, 'desert':'f40'}


def good(result):
    t = result['test']
    observed = result['startedWith']
    remaining = result['then']
    target_events = [event for event in result['events'] if event['id'] in observed]
    if (not result['complete'] or result['glError'] or result['penetratingTicks'] or
            not observed or result['resetPresent'] != observed or result['resetDifference'] != 0):
        return False
    if t in ('graze','sign'):
        first = result['first']
        floor = result['restClearance']
        supported = floor is None or -.035 < floor < .035
        # An open sign can sit in a short gap in the steel. Distinguish a
        # later run-in with the next beam from a rigid hit at the sign itself.
        rail_clear = result['peakRail'] < .05 or (t=='sign' and result['peakRail'] < .22
                     and all(abs(hit['s']-result['target']['s'])>4 for hit in result['railHits']))
        return (len(target_events) == 1 and remaining == [] and result['visualDelta'] > .1 and supported
                and rail_clear and first is not None and first['angle'] < (12 if t=='graze' else 22)
                and 0 < first['impulse'] <= 390 and target_events[0]['speed']*3.6-first['velocity'] < 1.6)
    if t == 'clear':
        return (not target_events and remaining == observed and result['visualDelta'] == 0
                and result['peakRail'] == 0 and .06 < result['minGap'] < .72)
    beam = result['beam']
    return (not target_events and remaining == observed and result['visualDelta'] == 0
            and result['peakRail'] >= .09 and beam is not None and -.09 < beam['delta'] < .12)


def collect(page, args, report):
    case = report['case']
    errors, warnings = report['errors'], report['warnings']
    page.on('pageerror', lambda error:errors.append(str(error)))
    page.on('console', lambda msg:(errors if msg.type=='error' else warnings).append(msg.text)
            if msg.type in ('error','warning') else None)
    page.on('response', lambda reply:errors.append(f'{reply.status} {reply.url}') if reply.status>=400 else None)

    def observe(route):
        # Pin the served production code and expose read-only scene references.
        # Skip drawing between evidence frames. Physics and input run unchanged.
        response = route.fetch()
        source = response.text()
        anchor = 'const gripCamera=createGripCamera();'
        draw = 'if(worldPaintAllowed&&'
        if source.count(anchor) != 1 or source.count(draw) != 1:
            raise RuntimeError('Update the roadside inspector anchors for the served entry')
        source = source.replace(anchor, 'window.roadsideAudit={track,props,scene};\n'+anchor, 1)
        source = source.replace(draw, 'if(!window.roadsideSkip&&worldPaintAllowed&&', 1)
        route.fulfill(response=response, body=source)

    page.route('**/src/app/main.mjs', observe)
    url = case_url(args.url,case)+'&resolution=native'
    if args.circuit=='akina':
        url+='&time=day'
    page.goto(url,wait_until='domcontentloaded')
    page.wait_for_function('()=>{advance(1);return window.__coastState?.().launchReady}',polling=25,timeout=120_000)
    state = page.evaluate('__coastState()')
    verify_case(state,case)
    assert state['layout']==case.get('layout','classic'), state['layout']
    report['renderer'] = read_hardware_webgl(page)
    plan = page.evaluate(CONTROLLER)
    report['inventory'] = plan['inventory']
    report['targets'] = plan['targets']
    report['url'] = url

    def run(test, targets, margins):
        attempts = report['attempts'][test] = []
        for target in targets:
            for margin in margins:
                result = page.evaluate('plan=>roadsideReplay(plan)',
                                       dict(target=target,test=test,margin=margin,stills=True))
                pictures = result.pop('stills')
                result['margin'] = margin
                attempts.append(result)
                if good(result):
                    assert set(pictures)=={'before','after'},(test,pictures.keys())
                    for name,picture in pictures.items():
                        (args.output/f'{test}-{name}.png').write_bytes(base64.b64decode(picture))
                    print(test,target['id'],round(target['s'],2),'PASS',flush=True)
                    return result
        print(test,'FAIL',[(r['target']['id'],r['margin'],round(r['minGap'] or 0,3),round(r['peakRail'],3),
                            r['complete'],r['visualDelta']) for r in attempts],flush=True)
        return None

    targets = plan['targets']
    hit = run('graze',targets['post'],[0,.12,-.08])
    if hit:
        miss = run('clear',[hit['target']],[0,-.1,.12])
    else:
        miss = None
    sign = run('sign',targets['sign'],[0,.12])
    rail = run('rail',targets['rail'],[0])
    report['passed'] = dict(graze=bool(hit),clear=bool(miss),sign=bool(sign),rail=bool(rail))
    assert all(report['passed'].values()) and not errors, (report['passed'],errors)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url',default='http://127.0.0.1:18308')
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--circuit',choices=CARS,required=True)
    parser.add_argument('--grand',action='store_true')
    parser.add_argument('--weather',choices=('clear','rain','fog'),default='clear')
    parser.add_argument('--chrome',default=os.environ.get('CHROME_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    args = parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    case = dict(scene='regional',circuit=args.circuit,car=CARS[args.circuit],quality='high',weather=args.weather)
    if args.grand:
        case['layout']='grand'
    report = dict(case=case,attempts={},errors=[],warnings=[])
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=args.chrome,args=['--enable-gpu','--mute-audio'])
        try:
            context = browser.new_context(viewport={'width':960,'height':540},locale='zh-CN')
            context.add_init_script(CLOCK)
            context.add_init_script("localStorage.setItem('coast-gt-mute','1')")
            collect(context.new_page(),args,report)
        except Exception as error:
            report['failure']=str(error)
            raise
        finally:
            (args.output/'contacts.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
            browser.close()


if __name__ == '__main__':
    main()
