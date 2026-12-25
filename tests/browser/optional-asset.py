"""WebGL startup recovery with a missing optional or required local module."""

import argparse
import json
import os
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from playwright.sync_api import expect, sync_playwright

from local_case import case_url, read_hardware_webgl, verify_case


CASE = dict(scene='regional', circuit='ginestre', car='930', weather='fog', quality='low')
MODULES = {
    'optional': '**/assets/terrain/ginestre-outcoast.mjs',
    'required': '**/src/driving/physics.mjs',
}
PANEL = '.renderer-failure[role=alert]'


def drive(page, destination):
    page.wait_for_function('window.__coastState?.().launchReady', timeout=110_000)
    before = page.evaluate('__coastState()')
    verify_case(before, CASE)
    gpu = read_hardware_webgl(page)
    expect(page.locator(PANEL)).to_have_count(0)
    expect(page.locator('#startBtn')).to_be_enabled()
    page.locator('#startBtn').click()
    page.wait_for_function("__coastState().mode==='drive' && __coastState().countdown===0", timeout=25_000)
    page.keyboard.down('w')
    try:
        page.wait_for_function('__coastState().throttle===1 && __coastState().speed>25', timeout=25_000)
    finally:
        page.keyboard.up('w')
    live = page.evaluate('__coastState()')
    verify_case(live, CASE)
    assert live['s']>before['s'] and live['onCourse'] and live['time']>0, live
    gl_error = page.evaluate("document.getElementById('world').getContext('webgl2').getError()")
    assert gl_error == 0, gl_error
    page.screenshot(path=destination, animations='disabled')
    return {'renderer':gpu, 'speedKmh':live['speed'], 'station':live['s'], 'time':live['time'], 'glError':gl_error}


def run(browser, args, subject, result):
    url = case_url(args.url, CASE)
    pattern = MODULES[subject]
    with browser.new_context(viewport={'width':960,'height':540}, locale='zh-CN', reduced_motion='reduce') as context:
        page = context.new_page()
        blocked = result['blocked'] = []
        failures = result['pageErrors'] = []
        messages = result['console'] = []
        responses = result['unplannedHttpErrors'] = []

        def reject(route):
            blocked.append(route.request.url)
            route.fulfill(status=404, content_type='text/plain', headers={'cache-control':'no-store'},
                          body='Startup recovery test fixture')

        def check_response(response):
            if response.status >= 400 and response.url not in blocked:
                responses.append({'status':response.status,'url':response.url})

        page.on('pageerror', lambda error:failures.append(str(error)))
        page.on('console', lambda row:messages.append({'type':row.type,'message':row.text})
                if row.type in ('warning','error') else None)
        page.on('response', check_response)
        page.route(pattern, reject)
        page.goto(url, wait_until='domcontentloaded')

        if subject == 'required':
            panel = page.locator(PANEL)
            expect(panel).to_be_visible(timeout=20_000)
            retry = panel.get_by_role('button', name='重新载入', exact=True)
            garage = panel.get_by_role('link', name='查看车库', exact=True)
            expect(retry).to_be_visible()
            expect(retry).to_be_enabled()
            expect(garage).to_be_visible()
            expect(page.locator('#startBtn')).to_be_disabled()
            assert page.evaluate("document.getElementById('hud').inert"), 'Background menu must be inert'
            assert not page.evaluate('Boolean(window.__coastState?.().launchReady)'), 'Broken entry should not claim launch readiness'
            link = urlsplit(urljoin(page.url, garage.get_attribute('href')))
            assert link.netloc==urlsplit(page.url).netloc and link.path.endswith('/garage.html'), link
            assert blocked, 'The essential module was never requested'
            result['recovery'] = {'heading':panel.get_by_role('heading').inner_text(),'garage':garage.get_attribute('href')}
            page.screenshot(path=args.output/'required-recovery.png', animations='disabled')
            page.unroute(pattern, reject)
            previous_errors = len(failures)
            with page.expect_navigation(wait_until='domcontentloaded', timeout=25_000):
                retry.click()
            assert page.url == url, (page.url,url)
            result['drive'] = drive(page, args.output/'required-retried-drive.png')
            assert len(failures)==previous_errors, failures
        else:
            result['drive'] = drive(page, args.output/'optional-fallback-drive.png')
            assert blocked, 'The optional module was never requested'
            assert not failures, failures
            assert any(row['type']=='warning' and 'local coastal relief' in row['message'] for row in messages), messages
        assert not responses, responses


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default='http://127.0.0.1:18308')
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--chrome', default=os.environ.get('CHROME_BIN', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    parser.add_argument('--only', choices=MODULES)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    report = {'url':args.url, 'case':CASE, 'cases':{}}
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=args.chrome, args=['--enable-gpu','--mute-audio'])
        report['browser'] = browser.version
        try:
            for subject, pattern in MODULES.items():
                if args.only and args.only != subject:
                    continue
                result = report['cases'][subject] = {'pattern':pattern}
                try:
                    run(browser, args, subject, result)
                except Exception as error:
                    result['status'] = 'failed'
                    result['error'] = str(error)
                    raise
                result['status'] = 'passed'
        finally:
            (args.output/'optional-asset.json').write_text(json.dumps(report, indent=2, ensure_ascii=False)+'\n')
            browser.close()


if __name__ == '__main__':
    main()
