#!/usr/bin/env python3
"""Record the actual workshop audition button and the tuned car's in-race master bus."""

import argparse
import json
import os
from pathlib import Path
import runpy
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
FLEET = runpy.run_path(str(HERE / 'fleet-audio.py'))
TRACE = HERE.parent / 'audio' / 'trace-sound-bank.js'
TRACE_STAGES = """
async processor=>{
 const tap=fleetTap;
 const url=URL.createObjectURL(new Blob([processor],{type:'text/javascript'}));
 try { await tap.context.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
 const node=tap.node=new AudioWorkletNode(tap.context,'fleet-pcm',{
  channelCount:2,channelCountMode:'explicit',outputChannelCount:[2],
  processorOptions:{serial:false,seconds:12}
 });
 tap.rows=[];
 tap.stopped=new Promise(resolve=>{
  node.port.onmessage=({data})=>{
   if(data.done)resolve(data);
   else if(data.started)tap.started=true;
  };
 });
 tap.source.connect(node);
 node.connect(tap.context.destination);
 node.port.postMessage('arm');
}"""


def observe(context, page):
    context.add_init_script(FLEET['TAP'])
    context.add_init_script(path=TRACE)
    problems, assets = [], []
    page.on('pageerror', lambda error: problems.append(str(error)))
    page.on('console', lambda msg: problems.append(msg.text) if msg.type == 'error' else None)

    def on_response(response):
        name = urlsplit(response.url).path
        if response.status >= 400:
            problems.append(f'{response.status} {name}')
        if name.startswith('/assets/audio/sound/') and name.endswith('.mp3'):
            assets.append(name)

    page.on('response', on_response)
    return problems, assets


def save(page, root, name):
    with page.expect_download(timeout=30_000) as download:
        timeline = page.evaluate(FLEET['SAVE'])
    path = root / (name + '.wav')
    download.value.save_as(path)
    stats = FLEET['audio_stats'](path, timeline, timeline['end'] - timeline['start'])
    if (stats['durationSec'] < 5 or stats['rms'] < .002 or stats['clippedSamples']
            or timeline['gaps'] or timeline['overlaps'] or timeline['delivery']['overflow']):
        raise RuntimeError(f'Invalid WAV take {name}: {stats}, gaps={timeline["gaps"]}, overlaps={timeline["overlaps"]}')
    return timeline, stats


def check_sources(report, donor, air):
    paths = {f'/assets/audio/sound/{donor}.mp3'}
    if air:
        paths.add('/assets/audio/sound/f40.mp3')
    assert not report['errors'], report['errors']
    assert set(report['assets']) == paths
    sample_starts = report['timeline']['bankTrace']
    assert {sample['path'] for sample in sample_starts} == paths
    if air:
        auxiliary = [sample for sample in sample_starts if sample['path'].endswith('/f40.mp3')]
        assert sum(sample['loop'] for sample in auxiliary) == 1, 'one compressor loop'
    assert len([sample for sample in sample_starts if not sample['loop']
                and sample['path'].endswith('/' + donor + '.mp3')]) >= 3


def garage(browser, args, name, donor, intake, exhaust, gearbox):
    with browser.new_context(viewport={'width': 1380, 'height': 820}, accept_downloads=True) as context:
        page = context.new_page()
        errors, assets = observe(context, page)
        page.goto(args.url + '/garage.html?car=f40&circuit=desert', wait_until='domcontentloaded')
        page.locator('#garage-workshop').click(timeout=70_000)
        page.locator('#wk-tab-power').click()
        page.locator('#wk-engine').select_option('stock' if donor == 'f40' else donor)
        for key, value in [('intake', intake), ('exhaust', exhaust), ('gearbox', gearbox)]:
            if value != 'stock':
                page.locator(f'#wk-{key}-{value}').click()
        assert not assets, 'Garage engine PCM must not load before a play gesture'
        page.locator('#wk-listen').click()
        page.wait_for_function("window.fleetTap?.context.state==='running'", timeout=15_000)
        page.evaluate(TRACE_STAGES, FLEET['PROCESSOR'])
        page.wait_for_function('fleetTap.started')
        page.wait_for_function('fleetBankTrace.filter(sample=>sample.loop).length>=5')
        # Keep the worklet's final message ahead of the natural preview ending.
        page.wait_for_timeout(7200)
        timeline, stats = save(page, args.output, name)
        report = {'browser': browser.version, 'carId': 'f40', 'donorId': donor, 'intake': intake,
                  'exhaust': exhaust, 'gearbox': gearbox, 'assets': assets, 'timeline': timeline,
                  'audio': stats, 'errors': errors}
        (args.output / (name + '.json')).write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
        check_sources(report, donor, donor != 'f40' and intake != 'stock')
        auxiliary_shots = [sample for sample in timeline['bankTrace']
                           if sample['path'].endswith('/f40.mp3') and not sample['loop']]
        if donor != 'f40' and intake == 'turbo':
            assert auxiliary_shots, 'A charged turbo blows off on shift or lift'
        if intake == 'supercharger':
            assert not auxiliary_shots, 'The belt kit has no blowoff valve cue'
        page.locator('#wk-cancel').click()
        page.wait_for_function("fleetTap.context.state==='closed'", timeout=4000)
        print(name, round(stats['durationSec'], 2), round(stats['rms'], 4), assets, flush=True)


def track(browser, args):
    name = 'f40-r8-track'
    build = {'engine': 'r8', 'intake': 'turbo', 'exhaust': 'race', 'gearbox': 'race'}
    record = json.dumps({'version': 1, 'carId': 'f40', 'current': build, 'saves': []})
    with browser.new_context(viewport={'width': 1250, 'height': 704}, accept_downloads=True) as context:
        context.add_init_script(f"localStorage.setItem('coast-gt-workshop-v1:f40',{json.dumps(record)});"
                                "localStorage.setItem('coast-gt-mute','1');")
        page = context.new_page()
        errors, assets = observe(context, page)
        page.goto(args.url + '/?car=f40&circuit=desert&quality=low', wait_until='domcontentloaded')
        page.wait_for_function('window.__coastReady&&__coastState().launchReady', timeout=80_000)
        before = page.evaluate('__coastState()')
        assert before['carModel'] == 'f40' and before['engineAudioDonor'] == 'r8'
        assert sum(1 for path in assets if path.endswith('.mp3')) == 0
        page.evaluate((HERE / 'line-driver.js').read_text(), 165)
        page.keyboard.press('m')
        page.wait_for_function("window.fleetTap?.context.state==='running'&&__coastState().engineAudioStatus==='native-ready'")
        page.evaluate(FLEET['ATTACH'], {'processor': FLEET['PROCESSOR'], 'telemetry': 'state',
                                       'serial': False, 'seconds': 40})
        page.evaluate("fleetTap.phase='idle'; fleetTap.node.port.postMessage('arm')")
        page.wait_for_function('fleetTap.started')
        page.wait_for_timeout(750)
        page.locator('#startBtn').click()
        drive = page.evaluate(FLEET['DRIVE'], 2.0)
        timeline, stats = save(page, args.output, name)
        summary = FLEET['event_summary'](timeline)
        shifts = summary['shifts']
        native = FLEET['native_shifts'](timeline, shifts, 'r8')
        report = {'browser': browser.version, 'previewedBuild': build, 'initial': before, 'drive': drive,
                  'events': summary, 'nativeShifts': native, 'assets': assets, 'timeline': timeline,
                  'audio': stats, 'errors': errors}
        (args.output / (name + '.json')).write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
        check_sources(report, 'r8', True)
        assert not drive['problem'], drive['problem']
        assert all(row[13] and row[14] < .05 for row in timeline['rows'])
        assert any(s['toGear'] > s['fromGear'] for s in shifts) and any(s['toGear'] < s['fromGear'] for s in shifts)
        assert any(s['toGear'] > s['fromGear'] for s in native) and any(s['toGear'] < s['fromGear'] for s in native)
        assert summary['unbrakedCoast']
        print(name, round(stats['durationSec'], 2), [(s['fromGear'], s['toGear']) for s in shifts], flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default='http://127.0.0.1:8090')
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--chrome', default=os.environ.get(
        'CHROME_BIN', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    parser.add_argument('--only', choices=('garage', 'track'))
    args = parser.parse_args()
    args.url = args.url.rstrip('/')
    if urlsplit(args.url).hostname not in ('localhost', '127.0.0.1', '::1'):
        parser.error('Use a local game server')
    args.output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=args.chrome, headless=True, args=['--enable-gpu'])
        try:
            if args.only != 'track':
                garage(browser, args, 'f40-stock-preview', 'f40', 'stock', 'stock', 'stock')
                garage(browser, args, 'f40-r8-preview', 'r8', 'stock', 'stock', 'stock')
                garage(browser, args, 'f40-r8-turbo-preview', 'r8', 'turbo', 'race', 'race')
                garage(browser, args, 'f40-r8-belt-preview', 'r8', 'supercharger', 'race', 'race')
            if args.only != 'garage':
                track(browser, args)
        finally:
            browser.close()


if __name__ == '__main__':
    main()
