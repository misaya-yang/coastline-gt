"""Fixed Chrome keyboard tapes on the real grid and two practice starts.

Use --baseline to record the same inputs on an older build, including crashes.
The presentation clock is stepped for reproducibility. Do not use this as FPS.
"""
import argparse
import json
import os
from pathlib import Path
import runpy

from playwright.sync_api import sync_playwright
from local_case import case_url, read_hardware_webgl

CLOCK = runpy.run_path(str(Path(__file__).with_name('drive-replay.py')))['CLOCK']
# Times in sixtieths. No target-speed or line controller. The film frames
# are taken at the same elapsed input time regardless of travel or contact.
CASES = {
    'ginestre': ('f40', 'clear', None, 336, '306w,18wd,90w,66wd,48d,66s,120a,105wa,60w', 744),
    'akina': ('gtr', 'clear', 'coastal', 1164, '156w,48as,324a,135aw,90w', 444),
    'bayin': ('930', 'rain', 'hairpin', 1998, '126w,126wa,18a,54as,252a,180wa,54w', 480),
}
# Continue the steady line to the finish. No feedback controller or
# corrections from the road survey. The last key adds nitrous on exit.
COAST_LAP = CASES['ginestre'][4] + (
    ',42w,42s,135d,65wa,120a,35sa,122a,115wa,65a,24s,240d,96wd'
    ',45d,60wd,68sd,286a,45wa,98a,118wa,51a,39s,303d,149wd,38w'
    ',70wa,127a,49sa,126a,54wa,74w,22s,230d,60wd,199a,143wa,105a'
    ',32sa,61a,35w,135wd,63s,18,84wa,255a,91wa,26,65a,107wa'
    ',205wn'
)
BATCH = """count=>{
 const rows=[];
 while(count>0){
  const n=Math.min(count,2);
  advance(1,n*1000/60);count-=n;
  const {speed,s,time,mode,onCourse,drifting,driftAngle,impact,postHits,roadOffset,
         roadSteerLimit,throttle,steer,brake,roadSurface}=__coastState();
  rows.push({speed,s,time,mode,onCourse,drifting,driftAngle,impact,postHits,roadOffset,
             roadSteerLimit,throttle,steer,brake,roadSurface});
  if(mode==='finished')break;
 }
 return rows;
}"""


def replay(page, circuit, args):
    car, weather, section, apex, tape, frame = CASES[circuit]
    label = circuit
    if args.line == 'lap':
        tape, frame, label = COAST_LAP, 532, 'ginestre-lap'
    elif args.line != 'steady':
        # On this open sweeper a well placed lift carries more speed. On
        # the other run the left key comes in 0.2 s earlier. No S input.
        assert circuit == 'ginestre'
        tape = '306w,18wd,90w,66wd,' + ('48d,120wa,60a,27d,45w' if args.line == 'attack'
                                          else '36d,120wa,66a,27d,45w')
        frame = 666
        label += '-' + args.line
    url = case_url(args.url, dict(car=car, circuit=circuit, weather=weather, scene='regional', quality='low'))
    page.add_init_script(CLOCK + ";localStorage.setItem('coast-gt-mute','1')")
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.goto(url + '&time=day', wait_until='domcontentloaded')
    page.wait_for_function('()=>{advance(1);return window.__coastState?.().launchReady}', polling=16, timeout=120000)
    gpu = read_hardware_webgl(page)
    initial = page.evaluate('__coastState()')
    assert initial['carModel'] == car and not initial['carFallback']
    assert initial['circuitId'] == circuit and initial['weather'] == weather
    if section:
        page.locator('#bendPreset').select_option(section, force=True)
    page.locator('#practiceBtn' if section else '#startBtn').dispatch_event('click')
    page.wait_for_function("""()=>{advance(1);const q=__coastState();
      return q.mode==='drive'&&q.countdown===0}""", timeout=30000, polling=2)
    if not args.baseline and circuit == 'ginestre' and args.line == 'steady':
        page.keyboard.press('Escape')
        page.evaluate('advance(1)')
        setting = page.locator('#roadSteer')
        assert setting.is_visible() and page.evaluate('__coastState().paused')
        page.screenshot(path=args.output / 'pause.png', animations='disabled')
        for active in [False, True]:
            setting.dispatch_event('click')
            page.evaluate('advance(1)')
            assert setting.get_attribute('aria-pressed') == str(active).lower()
            assert page.evaluate('__coastState().roadSteering') == active
            assert page.evaluate("localStorage.getItem('coast-gt-road-steering')") == str(int(active))
        page.keyboard.press('Escape')
    rows, held, elapsed = [], set(), 0
    for command in tape.split(','):
        ticks = int(command.rstrip('wasdn'))
        keys = set(command.lstrip('0123456789'))
        for key in sorted(held - keys):
            page.keyboard.up(key)
        for key in sorted(keys - held):
            page.keyboard.down(key)
        held = keys
        while ticks:
            count = min(ticks, 36, frame - elapsed if elapsed < frame else ticks)
            if args.line == 'lap' and elapsed % 2:
                count = 1  # rejoin the 30 Hz cadence after a half-frame key edge
            rows.extend(page.evaluate(BATCH, count))
            ticks -= count
            elapsed += count
            if elapsed == frame:
                page.screenshot(path=args.output / f'{label}.png')
            if rows[-1]['mode'] == 'finished':
                break
        if rows[-1]['mode'] == 'finished':
            break
    for key in held:
        page.keyboard.up(key)
    final = page.evaluate('__coastState()')
    summary = dict(car=car, circuit=circuit, weather=weather, section=section, line=args.line, tape=tape, frame=frame,
                   peak=max(r['speed'] for r in rows), brakeAt=next((r['s'] for r in rows if r['brake'] > 0), None),
                   sectorSeconds=next((r['time'] for r in rows if r['s'] >= apex + 55), None),
                   apex=next((r['speed'] for r in rows if r['s'] >= apex), None),
                   end=rows[-1]['s'], exit=rows[-1]['speed'], impact=max(r['impact'] for r in rows),
                   postHits=final['postHits'], off=any(not r['onCourse'] for r in rows),
                   drift=any(r['drifting'] for r in rows), buffer=initial['drawingBuffer'],
                   gl=page.evaluate("document.querySelector('#world').getContext('webgl2').getError()"))
    if args.line == 'lap':
        summary.update(time=final['time'], checkpoints=final['checkpoint'], telemetry=final['telemetry'])
        page.evaluate('advance(24)')
        page.screenshot(path=args.output / 'lap-result.png', animations='disabled')
    print(summary, errors, flush=True)
    data = {**summary, 'browser': page.context.browser.version, 'gpu': gpu, 'errors': errors, 'rows': rows}
    (args.output / f'{label}.json').write_text(json.dumps(data, ensure_ascii=False, indent=2))
    assert not errors and not summary['gl']
    if not args.baseline:
        if args.line == 'lap':
            assert final['roadSteering'] and final['mode'] == 'finished' and final['checkpoint'] == 5
            assert not any(summary[k] for k in ('impact', 'postHits', 'off', 'drift')), summary
            assert final['telemetry']['contacts'] == 0 and final['telemetry']['usedBoost'] > 0
            page.keyboard.press('Enter')
            page.evaluate('advance(20)')
            assert page.evaluate('__coastState().mode') == 'drive'
            page.reload(wait_until='domcontentloaded')
            page.wait_for_function('()=>{advance(1);return window.__coastState?.().launchReady}',
                                   polling=16, timeout=120000)
            assert abs(page.evaluate('__coastState().best') - final['time']) < .001
            assert not errors, errors
            return
        assert final['roadSteering'] and summary['end'] >= apex + 55
        if args.line == 'early':
            assert summary['off'], 'a driver must still choose the right line'
            return
        if args.line == 'attack':
            assert summary['apex'] > 150 and summary['brakeAt'] is None
        assert not any(summary[k] for k in ('impact', 'postHits', 'off', 'drift')), summary
        if section:
            assert final['mode'] == 'finished' and final['practice']['id'] == section


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default='http://127.0.0.1:8090')
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--baseline', action='store_true')
    parser.add_argument('--circuit', choices=CASES)
    parser.add_argument('--line', choices=('steady', 'attack', 'early', 'lap'), default='steady',
                        help='attack, early and lap use the coast circuit')
    parser.add_argument('--chrome', default=os.getenv('CHROME_BIN', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    args = parser.parse_args()
    if args.line != 'steady':
        if args.circuit not in (None, 'ginestre'):
            parser.error('Additional lines use the same coast bend')
        args.circuit = 'ginestre'
    args.output.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chrome, args=['--enable-gpu', '--mute-audio'])
        for circuit in [args.circuit] if args.circuit else CASES:
            with browser.new_context(viewport=dict(width=1280, height=720)) as ctx:
                replay(ctx.new_page(), circuit, args)
        browser.close()


if __name__ == '__main__':
    main()
