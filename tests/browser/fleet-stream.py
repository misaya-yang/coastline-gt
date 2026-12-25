"""Record a separate, unedited WebM directly from each live vehicle's stereo limiter.

This is an independent listening take. It does not certify the PCM worklet clock.
Requires Chrome, Playwright, ffprobe and the same line driver as fleet-audio.py.
"""
from pathlib import Path
import argparse
import hashlib
import json
import runpy
import subprocess
from playwright.sync_api import sync_playwright
from local_case import case_url, read_hardware_webgl, verify_case

HERE=Path(__file__).resolve().parent
fixture=runpy.run_path(str(HERE/'fleet-audio.py'))

ARM="""()=>{
 const tap=fleetTap, ctx=tap.context;
 const bus=ctx.createMediaStreamDestination();
 tap.source.connect(bus);
 const recorder=tap.recorder=new MediaRecorder(bus.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:192000});
 const chunks=[];
 recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
 recorder.onstop=()=>{
  const blob=new Blob(chunks,{type:recorder.mimeType});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download='drive.webm';
  a.click();
 };
 tap.rows=[];
 tap.sample=()=>{
  const s=__coastState(),buttons=navigator.getGamepads()[0].buttons;
  tap.rows.push([Math.round(ctx.currentTime*ctx.sampleRate),performance.now(),s.time,s.s,s.speed,s.gear,s.rpm,
   s.redline,s.throttle,s.brake,buttons[7].value,buttons[6].value,tap.phase,s.onCourse,s.impact,s.shiftDirection,s.engineAudioStatus]);
 };
 tap.phase='idle';
 recorder.start();
 tap.start=Math.round(ctx.currentTime*ctx.sampleRate);
 function sampleIdle(){if(tap.phase==='idle'){tap.sample();requestAnimationFrame(sampleIdle);}}
 sampleIdle();
}"""
STOP="""()=>{
 const {recorder,context,start,rows}=fleetTap;
 const end=Math.round(context.currentTime*context.sampleRate);
 recorder.stop();
 return {start,end,rows,sampleRate:context.sampleRate,bankTrace:window.fleetBankTrace,
         glError:document.getElementById("world").getContext('webgl2').getError()};
}"""

def inspect(path):
    result=json.loads(subprocess.check_output(['ffprobe','-loglevel','error','-show_packets','-show_streams',
        '-select_streams','a:0','-show_entries','stream=sample_rate,channels,codec_name:packet=pts_time,duration_time',
        '-of','json',str(path)]))
    packets=result.pop('packets')
    pts=[float(row['pts_time']) for row in packets]
    durations=[float(row['duration_time']) for row in packets]
    result.update(packets=len(pts),durationSec=pts[-1]+durations[-1]-pts[0],
        maxTimestampResidualMs=1000*max(abs(b-a-d) for a,b,d in zip(pts,pts[1:],durations)),
        strictlyIncreasing=all(b>a for a,b in zip(pts,pts[1:])))
    assert result['streams'][0]['channels']==2 and result['strictlyIncreasing']
    return result

def take(browser,opts,model):
    case=dict(circuit='desert',scene='regional',car=model,weather='clear',quality='low')
    errors=[]
    with browser.new_context(viewport={'width':960,'height':540},accept_downloads=True) as ctx:
        ctx.add_init_script(fixture['TAP'])
        ctx.add_init_script(path=HERE.parent/'audio/trace-sound-bank.js')
        page=ctx.new_page()
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
        page.goto(case_url(opts.url,case),wait_until='domcontentloaded')
        page.wait_for_function("window.__coastReady && __coastState().launchReady",timeout=60000)
        hw=read_hardware_webgl(page)
        initial=page.evaluate('__coastState()')
        verify_case(initial,case)
        page.evaluate((HERE/'line-driver.js').read_text(),174)
        if not initial['muted']:page.keyboard.press('m')
        page.keyboard.press('m')
        page.wait_for_function("window.fleetTap?.context.state==='running' && __coastState().engineAudioStatus==='native-ready'")
        page.evaluate(ARM)
        page.wait_for_timeout(1250)
        page.locator('#startBtn').click()
        drive=page.evaluate(fixture['DRIVE'],opts.hold)
        with page.expect_download() as download:
            timeline=page.evaluate(STOP)
        path=opts.output/(model+'.webm')
        download.value.save_as(path)
        timeline['shiftCues']=fixture['shift_cues'](page,model)
        events=fixture['event_summary'](timeline)
        events['nativeShifts']=fixture['native_shifts'](timeline,events['shifts'],model)
        assert not drive['problem'] and not timeline['glError'] and not errors,(drive['problem'],errors)
        assert events['unbrakedCoast'] and events['firstBrakeAssist']
        assert all(any((e['fromGear']<e['toGear'])==up for e in events['shifts']) for up in [True,False])
        assert len(events['nativeShifts'])==len(events['shifts']),events['shifts']
        report=dict(case=case,browser=browser.version,hardware=hw,actualUrl=page.url,columns=fixture['COLUMNS'],
            method='Live game limiter, MediaStreamDestination to Chrome Opus, no microphone or PCM edits. Packet PTS and AudioContext are distinct clocks.',
            sha256=hashlib.sha256(path.read_bytes()).hexdigest(),container=inspect(path),drive=drive,timeline=timeline,events=events)
        (opts.output/(model+'.json')).write_text(json.dumps(report,ensure_ascii=False,separators=(',',':')))
        print(model,report['container'],len(events['shifts']),'shifts',flush=True)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url',default='http://127.0.0.1:8090')
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--only',nargs='+',choices=fixture['CARS'])
    parser.add_argument('--hold',type=float,default=3.2)
    opts=parser.parse_args()
    opts.output.mkdir(exist_ok=True,parents=True)
    with sync_playwright() as pw:
        with pw.chromium.launch(channel='chrome',headless=True,args=['--mute-audio','--enable-gpu']) as browser:
            for model in opts.only or fixture['CARS']:take(browser,opts,model)

if __name__=='__main__':main()
