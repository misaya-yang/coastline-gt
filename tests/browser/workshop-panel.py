"""Load the real Coastline GT workshop, edit a build, and verify local persistence."""
import argparse
import json
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright


SCREENS = {'desktop': (1440, 900, 1, False), 'landscape': (844, 390, 2, True)}


def run(browser, args, title):
    width, height, dpr, touch = SCREENS[title]
    context = browser.new_context(viewport={'width': width, 'height': height},
                                  device_scale_factor=dpr, is_mobile=touch, has_touch=touch,
                                  locale='zh-CN', reduced_motion='reduce')
    context.add_init_script("""{
      const Original=window.Worker;
      const stats=window.__benchWorkers={started:0,ended:0,live:0};
      window.Worker=class extends Original{
        constructor(url,options){super(url,options);this.measuring=String(url).endsWith('/estimate-worker.mjs');
          if(this.measuring){stats.started++;stats.live++;}}
        terminate(){if(this.measuring){this.measuring=false;stats.live--;stats.ended++;}super.terminate();}
      };
    }""")
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console',lambda event: errors.append(event.text) if 'Workshop ' in event.text or 'THREE.WebGLProgram' in event.text else None)

    def press(selector):
        action = page.locator(selector)
        (action.tap if touch else action.click)()

    def inactive(key):
        expect(page.locator(key)).to_have_attribute('aria-pressed', 'false')

    def snap(name):
        page.evaluate('() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))')
        page.screenshot(path=args.output / f'{title}-{name}.png', animations='disabled')

    def saved():
        return page.evaluate("JSON.parse(localStorage.getItem('coast-gt-workshop-v1:f40'))")

    page.goto(args.url.rstrip('/')+'/garage.html?car=f40&circuit=forest&layout=grand&quality=low',
              wait_until='domcontentloaded')
    expect(page.locator('#garage-workshop')).to_be_enabled(timeout=70000)
    press('#garage-workshop')
    expect(page.locator('#wk-panel-title')).to_have_text('外观改件', timeout=15000)
    assert page.locator('#wk-panel-body').is_visible()
    geometry = page.evaluate("""() => {
      const p=document.querySelector('#garage-view').getBoundingClientRect(),
        body=document.querySelector('#wk-panel-body'),a=document.querySelector('#wk-apply').getBoundingClientRect(),
        gl=document.querySelector('#garage-view').getContext('webgl2'),ext=gl?.getExtension('WEBGL_debug_renderer_info');
      return {preview:[p.width,p.height],panel:[body.clientWidth,body.scrollWidth],
        previewHit:document.elementFromPoint(p.x+p.width/2,p.y+p.height/2)?.id,
        applyVisible:document.elementFromPoint(a.x+a.width/2,a.y+a.height/2)?.id,
        renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)};
    }""")
    assert min(geometry['preview'])>=185 and abs(geometry['panel'][1]-geometry['panel'][0])<=2, geometry
    assert geometry['previewHit']=='garage-view' and geometry['applyVisible']=='wk-apply', geometry
    assert geometry['renderer'] and 'swiftshader' not in geometry['renderer'].lower(), geometry
    if not touch:
        expect(page.locator('#wk-tab-exterior')).to_be_focused()
        page.locator('#wk-tab-exterior').press('ArrowDown')
        expect(page.locator('#wk-tab-paint')).to_be_focused()
    else:
        press('#wk-tab-paint')
    expect(page.locator('#wk-open-detail')).to_have_attribute('aria-expanded','false')
    press('#wk-open-detail')
    expect(page.locator('#wk-open-detail')).to_have_attribute('aria-expanded','true')
    factory_paint=page.locator('#wk-hex').input_value()
    assert factory_paint.startswith('#') and factory_paint!='#E5E5E5',factory_paint
    hue_geometry=None
    if touch:
        hue_geometry=page.evaluate("""() => {
          const panel=document.querySelector('#wk-panel-body'),input=document.querySelector('#wk-h');
          const box=panel.getBoundingClientRect(),hue=input.getBoundingClientRect();
          return {height:hue.height,scrollTop:panel.scrollTop,fullyVisible:hue.top>=box.top && hue.bottom<=box.bottom,
            hit:document.elementFromPoint(hue.left+hue.width*.75,hue.top+hue.height/2)?.id};
        }""")
        assert hue_geometry=={'height':44,'scrollTop':0,'fullyVisible':True,'hit':'wk-h'},hue_geometry
        hue=page.locator('#wk-h')
        before_hue=hue.input_value()
        width_hue=hue.bounding_box()['width']
        hue.tap(position={'x':width_hue*.75,'y':22})
        assert hue.input_value()!=before_hue
        press('#wk-undo')
        expect(hue).to_have_value(before_hue)
        press('#wk-more-paint')
        expect(hue).to_be_focused()
        assert page.locator('#wk-panel-body').evaluate('(el)=>el.scrollTop')>0
        press('#wk-close-detail')
        press('#wk-open-detail')
    page.locator('#wk-hex').fill('#2799A2')
    press('.wk-hex-form button')
    expect(page.locator('#wk-hex')).to_have_value('#2799A2')
    press('#wk-finish-pearl')
    expect(page.locator('#wk-finish-pearl')).to_have_attribute('aria-pressed', 'true')
    page.locator('#wk-h').press('ArrowRight')
    updated_hex=page.locator('#wk-hex').input_value()
    assert updated_hex.lower()!='#2799a2', updated_hex
    press('#wk-undo')
    expect(page.locator('#wk-hex')).to_have_value('#2799A2')
    press('#wk-redo')
    expect(page.locator('#wk-hex')).to_have_value(updated_hex)
    snap('paint')
    press('#wk-close-detail')
    expect(page.locator('#wk-open-detail')).to_have_attribute('aria-expanded','false')
    snap('paint-collapsed')
    press('#wk-open-detail')
    press('#wk-paint-zone-hood')
    expect(page.locator('#wk-camera-hood')).to_have_attribute('aria-pressed', 'true')
    expect(page.locator('#wk-hex')).to_have_value(updated_hex)
    expect(page.locator('.wk-panel-scope')).to_contain_text('引擎盖')

    press('#wk-tab-decals')
    press('#wk-decal-add')
    page.locator('#wk-decal-shape').select_option('number')
    page.locator('#wk-decal-zone').select_option('left')
    page.locator('#wk-decal-text').fill('52')
    page.locator('#wk-decal-text').press('Tab')
    press('#wk-decal-mirror')
    expect(page.locator('#wk-decal-mirror')).to_have_attribute('aria-pressed', 'true')
    press('#wk-undo')
    inactive('#wk-decal-mirror')
    press('#wk-redo')
    expect(page.locator('#wk-decal-mirror')).to_have_attribute('aria-pressed', 'true')
    press('#wk-camera-sideRight')
    expect(page.locator('#wk-camera-sideRight')).to_have_attribute('aria-pressed', 'true')
    snap('livery')

    press('#wk-tab-power')
    options=page.locator('#wk-engine option').evaluate_all('(items)=>items.map(x=>x.value)')
    assert len(options)>1, options
    donor=options[1]
    page.locator('#wk-engine').select_option(donor)
    original_hp=page.locator('#wk-peakHp').text_content()
    press('#wk-ecu-race')
    assert page.locator('#wk-peakHp').text_content()!=original_hp
    press('#wk-tab-tune')
    page.locator('#wk-finalDrive').press('ArrowRight')
    final_drive=float(page.locator('#wk-finalDrive').input_value())
    assert final_drive>1, final_drive
    press('.wk-gears summary')
    expect(page.locator('#wk-gear-1')).to_be_visible()
    page.locator('#wk-gear-1').press('ArrowLeft')
    first_gear=float(page.locator('#wk-gear-1').input_value())
    assert first_gear<1, first_gear

    press('#wk-tab-saves')
    page.locator('#wk-save-name').fill('海岸试车')
    press('#wk-save')
    store=saved()
    assert store['current']['engine']=='stock', store
    design=store['saves'][0]['build']
    assert design['tune']['finalDrive']==final_drive and design['tune']['gears'][0]==first_gear, design
    assert design['engine']==donor and design['ecu']=='race' and design['paint']['body']['color'].upper()==updated_hex, design
    assert design['decals'][0]['text']=='52' and design['decals'][0]['mirror'], design
    compact = page.evaluate("""() => {
      const panel=document.querySelector('.wk-panel'),body=document.querySelector('.wk-panel-body'),
        stats=getComputedStyle(document.querySelector('.wk-stat-strip')),
        tool=document.querySelector('#wk-preset-rally').getBoundingClientRect(),
        item=document.querySelector('#wk-load-0').getBoundingClientRect(),
        dock=document.querySelector('.wk-dock').getBoundingClientRect();
      return {scrollable:body.scrollHeight-body.clientHeight,belowLast:panel.getBoundingClientRect().bottom-item.bottom,
        dockHeight:dock.height,statsBackdrop:stats.backgroundImage,
        presetHit:document.elementFromPoint(tool.x+tool.width/2,tool.y+tool.height/2)?.id};
    }""")
    assert compact['belowLast']<45 and not compact['dockHeight'],compact
    assert compact['scrollable']<=(38 if touch else 2),compact
    assert compact['statsBackdrop']!='none' and compact['presetHit']=='wk-preset-rally',compact
    snap('saves')
    press('#wk-preset-rally')
    press('#wk-load-0')
    expect(page.locator('.wk-feedback')).to_contain_text('海岸试车')
    press('#wk-tab-compare')
    expect(page.locator('.wk-chart path.wk-curve')).to_have_count(4)
    curves=page.locator('.wk-chart path.wk-curve').evaluate_all('(p)=>p.map(e=>e.getAttribute("d"))')
    assert all(curves) and len(set(curves))==4, curves
    press('#wk-compare-view-reference')
    expect(page.locator('.wk-preview-tag')).to_be_visible()
    press('#wk-compare-view-draft')
    expect(page.locator('.wk-preview-tag')).not_to_be_visible()
    snap('dyno')
    cancelled=page.evaluate("""() => {
      document.querySelector('#wk-estimate').click();
      const before=__benchWorkers.live;
      document.querySelector('#wk-close-detail').click();
      return [before,__benchWorkers.live];
    }""")
    assert cancelled==[1,0],cancelled
    press('#wk-open-detail')
    expect(page.locator('#wk-estimate')).to_be_enabled()
    press('#wk-estimate')
    expect(page.locator('.wk-result-table tbody tr')).to_have_count(4,timeout=45000)
    workers=page.evaluate('__benchWorkers')
    assert workers['started']==workers['ended']>=2 and workers['live']==0,workers
    snap('compare')

    if not touch:
        press('#wk-listen')
        expect(page.locator('#wk-listen')).to_contain_text('试听中',timeout=25000)
    press('#wk-apply')
    expect(page.locator('#workshop')).not_to_be_visible(timeout=25000)
    assert saved()['current']==design
    link=page.locator('#garage-drive').get_attribute('href')
    assert parse_qs(urlsplit(link).query)['layout']==['grand'], link
    press('#garage-workshop')
    expect(page.locator('#wk-panel-title')).to_have_text('外观改件')
    press('#wk-preset-drift')
    press('#wk-cancel')
    expect(page.locator('#workshop')).not_to_be_visible(timeout=25000)
    assert saved()['current']==design and not errors, errors
    if args.drive:
        press('#garage-drive')
        page.wait_for_function('window.__coastState?.().launchReady',timeout=120000)
        state=page.evaluate('__coastState()')
        assert state['layout']=='grand' and state['carModel']=='f40', state
        assert state['workshop']['tuned'] and state['workshop']['engine']==donor, state
        assert state['workshop']['paint']==['body'] and state['workshop']['layers']==1,state
        press('#startBtn')
        page.wait_for_function("__coastState().mode==='drive' && __coastState().countdown===0",timeout=28000)
        snap('track')
    context.close()
    return dict(geometry=geometry,donor=donor,drive=final_drive,gear=first_gear,paint=updated_hex,factory=factory_paint,hue=hue_geometry,workers=workers,compact=compact,errors=errors)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url',default='http://127.0.0.1:8090')
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--layout',nargs='+',choices=SCREENS,default=list(SCREENS))
    parser.add_argument('--chrome',default='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    parser.add_argument('--drive',action='store_true')
    args=parser.parse_args();args.output.mkdir(exist_ok=True,parents=True)
    with sync_playwright() as playwright:
        browser=playwright.chromium.launch(executable_path=args.chrome,headless=True,args=['--enable-gpu','--mute-audio'])
        results={}
        for layout in args.layout:
            results[layout]=run(browser,args,layout)
            print(json.dumps({layout:results[layout]},ensure_ascii=False),flush=True)
        browser.close()
    (args.output/'workshop-panel.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
