"""Drive the eight released routes in Chrome with an earlier game's storage keys.

Only isolated loopback browser profiles are used. No player data is read.
"""
import argparse
import json
from pathlib import Path
import os
import subprocess

from playwright.sync_api import sync_playwright
from local_case import case_url, read_hardware_webgl, verify_case

CASES=[
 ('ginestre','930','clear'), ('alpine','chiron','fog'), ('forest','gt3','rain'),
 ('city','amggt','rain'), ('bayin','r8','clear'), ('desert','f40','clear'),
 ('akina','gtr','fog'), ('akina','svj','rain'), ('yunling','r8','clear'),
]
IDS="""const {GAME_CATALOG:c} = await import('node:url').then(({pathToFileURL})=>
  import(pathToFileURL(process.argv[1]+'/src/catalog/game-catalog.mjs')));
const keys={};
for (const {id} of c.circuits)for(const {id:carId} of c.cars)for(const weather of ['clear','rain','fog']){
 const eventId=id===c.defaultCircuitId?'solo':id+'-solo';
 keys[[id,carId,weather].join('/')]=c.recordKey({eventId,carId,weather,handling:'grip-v96'});
}
console.log(JSON.stringify(keys))"""

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url',default='http://127.0.0.1:8090')
    parser.add_argument('--baseline',required=True,type=Path)
    parser.add_argument('--output',required=True,type=Path)
    parser.add_argument('--chrome',default=os.environ.get('CHROME_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    args=parser.parse_args()
    args.output.mkdir(exist_ok=True,parents=True)
    def keys(root):
        return json.loads(subprocess.check_output(['node','--input-type=module','-e',IDS,str(root.resolve())]))
    previous=keys(args.baseline)
    current=keys(Path(__file__).resolve().parents[2])
    existing={k:v for k,v in current.items() if not k.startswith('yunling/')}
    assert len(existing)==len(set(existing.values()))==168
    assert len(current)==len(set(current.values()))==192
    # A seven-circuit release cannot have a best time on the new network.
    assert previous==(existing if len(previous)==168 else current)
    seed={key:json.dumps({'time':187+i/10,'frames':[[0,0,0,0,0],[1,0,0,5,0]]}) for i,key in enumerate(previous.values())}
    summary=[]
    with sync_playwright() as api:
        browser=api.chromium.launch(executable_path=args.chrome,args=['--enable-gpu','--mute-audio'])
        context=browser.new_context(viewport={'width':1440,'height':810},locale='zh-CN')
        # Seed once. All further navigations must use the real persisted data.
        context.add_init_script("""performance.setResourceTimingBufferSize(2000);
        if(!localStorage.getItem('fixtureReady')){
          for(const [key,value] of Object.entries("""+json.dumps(seed)+"""))localStorage.setItem(key,value);
          localStorage.setItem('fixtureReady','1');
        }""")
        for circuit,car,weather in CASES:
            case=dict(scene='regional',circuit=circuit,car=car,weather=weather,quality='high')
            url=case_url(args.url,case)
            if circuit=='akina' and weather=='fog':
                url+='&time=day'
            page=context.new_page()
            errors=[]
            page.set_default_timeout(75_000)
            page.on('pageerror',lambda error:errors.append(str(error)))
            page.on('console',lambda msg:errors.append(msg.text) if msg.type=='error' else None)
            page.on('response',lambda r:errors.append(str(r.status)+' '+r.url) if r.status>=400 else None)
            page.on('requestfailed',lambda req:errors.append(req.url))
            page.goto(url,wait_until='domcontentloaded')
            page.wait_for_function("window.__coastReady && __coastState().launchReady && !document.querySelector('#startBtn').disabled")
            loaded=page.evaluate('performance.now()')
            hardware=read_hardware_webgl(page)
            state=page.evaluate('__coastState()')
            verify_case(state,case)
            expected=previous.get('/'.join((circuit,car,weather)))
            assert state['best']==(json.loads(seed[expected])['time'] if expected else None), (case,state['best'])
            race=car=='svj'
            page.locator('#raceAiBtn' if race else '#startBtn').click()
            page.keyboard.down('w')
            page.wait_for_function("__coastState().speed>=32",timeout=20_000)
            page.keyboard.up('w')
            page.wait_for_function("__coastState().engineAudioStatus==='native-ready'",timeout=8_000)
            page.keyboard.press('c')
            page.wait_for_timeout(330)
            driven=page.evaluate('__coastState()')
            verify_case(driven,case)
            assert driven['mode']=='drive' and driven['onCourse'] and driven['impact']<.05
            if race:
                assert len(driven['rivals'])==3
            page.keyboard.press('Escape')
            page.wait_for_function("__coastState().mode==='paused'")
            page.locator('#resumeBtn').click()
            page.wait_for_function("__coastState().mode==='drive'")
            gl=page.evaluate("document.getElementById('world').getContext('webgl2').getError()")
            files=page.evaluate("performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname)")
            assert gl==0 and not errors, errors
            assert [file for file in files if file.endswith('.mp3')]==[f'/assets/audio/sound/{car}.mp3']
            if circuit!='akina':
                assert not any('/haruna-' in file and file.endswith(('.gz','.webp','.svg')) for file in files)
            saves=page.evaluate("k=>Object.fromEntries(k.map(s=>[s,localStorage.getItem(s)]))",list(seed))
            assert saves==seed
            entry=dict(case=case,hardware=hardware,errors=errors,record=driven['best'],mode=driven['raceMode'],
                       gl=gl,loadMs=loaded,speed=driven['speed'],audio=driven['engineAudioStatus'],
                       rivals=len(driven['rivals']),buffer=driven['drawingBuffer'],slotsPreserved=len(seed))
            summary.append(entry)
            (args.output/'saves.json').write_text(json.dumps(summary,indent=2,ensure_ascii=False))
            print(circuit,car,weather,entry['mode'],round(loaded),round(driven['speed'],1),flush=True)
            page.close()
        browser.close()

if __name__=='__main__':
    main()
