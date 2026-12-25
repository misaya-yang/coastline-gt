"""Compare the loaded production audio graphs without exporting PCM.

The delta is a Chrome renderer-process proxy per offline audio second. It
includes automation and main-thread work and is not a realtime callback timer.
"""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import statistics
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

spec=importlib.util.spec_from_file_location('dyno',Path(__file__).with_name('engine-dyno.py'))
dyno=importlib.util.module_from_spec(spec)
spec.loader.exec_module(dyno)

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--baseline',required=True)
parser.add_argument('--url',required=True)
parser.add_argument('--out',type=Path,required=True)
parser.add_argument('--chrome',default=os.environ.get('CHROME_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
args=parser.parse_args()
for origin in (args.baseline,args.url):
    if urlsplit(origin).hostname not in ('localhost','127.0.0.1','::1'):
        parser.error('Serve both builds on localhost')
variants={'original':(args.baseline,False),'standard':(args.url,False),'low':(args.url,True)}
data={variant:[] for variant in variants}
sr=48000
cycle=11.75

def render(page,car,low):
    return page.evaluate(dyno.RENDER,{'car':car,'sampleRate':sr,'phases':dyno.PHASES,
                                      'fixedRpm':4200,'low':low,'timingOnly':True})

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=args.chrome,
        args=['--disable-gpu','--disable-dev-shm-usage'])
    cdp=browser.new_browser_cdp_session()
    pages={}
    for label,(origin,low) in variants.items():
        page=browser.new_page()
        route=origin+'/__coastline_bench_audio_cpu__'
        page.route(route,lambda r:r.fulfill(content_type='text/html',body='<!doctype html><title>Audio CPU bench</title>'))
        page.goto(route)
        pages[label]=page
    cars=pages['standard'].evaluate(dyno.CATALOG)
    source_cars=pages['original'].evaluate(dyno.CATALOG)
    assert [x['id'] for x in cars]==[x['id'] for x in source_cars]
    for name,(_,low) in variants.items(): render(pages[name],cars[0],low)
    order=list(variants)
    for run in range(2):
        for i,car in enumerate(cars):
            shift=(i+2*run)%len(order)
            sequence=order[shift:]+order[:shift]
            for label in sequence:
                _,low=variants[label]
                before=dyno.cpu_snapshot(cdp)
                payload=render(pages[label],car,low)
                delta=dyno.cpu_delta(before,dyno.cpu_snapshot(cdp))
                assert payload['frames']==int(cycle*sr)
                data[label].append({
                    'car':car['id'],'repeat':run,'renderWallMs':payload['offlineWallMs'],
                    'updateWallMs':payload['updateMs'],'setupWallMs':payload['setupMs'],
                    'cpuMs':delta,
                })
            print(run,car['id'],[round(data[label][-1]['renderWallMs'],1) for label in order],flush=True)
    browser_version=browser.version
    browser.close()

def summary(rows):
    wall=[x['renderWallMs']/cycle for x in rows]
    renderer=[x['cpuMs'].get('renderer',0)/cycle for x in rows]
    setup=[x['setupWallMs'] for x in rows]
    updates=[x['updateWallMs']/cycle for x in rows]
    return dict(n=len(rows), seconds=len(rows)*cycle,
                wallMedianMsPerAudioSecond=statistics.median(wall),
                rendererCpuMedianMsPerAudioSecond=statistics.median(renderer),
                updateMedianMsPerAudioSecond=statistics.median(updates),
                setupMedianWallMs=statistics.median(setup))
out={key:summary(v) for key,v in data.items()}
result={'chrome':browser_version,'rate':sr,'framesPerStereoRender':int(cycle*sr),'durationSeconds':cycle,
        'summary':out,'runs':data,'pcmSerialization':'excluded'}
args.out.write_text(json.dumps(result,indent=2)+'\n')
result.pop('runs')
print(json.dumps(result,indent=2))
