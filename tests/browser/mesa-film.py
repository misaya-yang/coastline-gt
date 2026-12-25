"""Capture the actual WebGL canvas and the game's final stereo mix."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import argparse
import os
import json
from local_case import REGIONAL_CARS, case_url, verify_case, read_hardware_webgl
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('directory',type=Path)
parser.add_argument('weather',choices=['clear','rain','fog'])
parser.add_argument('--url',default='http://127.0.0.1:8090')
parser.add_argument('--chrome',default=os.environ.get('CHROME_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
parser.add_argument('--circuit',choices=(*REGIONAL_CARS,'desert'),help='Drive an ordinary course. Omit for the surveyed Mesa route.')
parser.add_argument('--car',help='Override the course fixture with a catalog vehicle ID')
parser.add_argument('--native',action='store_true',help='Use the desktop native drawing buffer throughout the shot')
parser.add_argument('--time', choices=['day','night'],help='Time on the Akina pass')
parser.add_argument('--loop',action='store_true',help='Capture a complete timed lap with native sound and a compact driving trace')
parser.add_argument('--hud',action='store_true',help='Record the whole browser surface with the live stereo bus. Requires ffmpeg.')
parser.add_argument('--section', choices=['coastal','ridge','hairpin'],
                    help='Drive a complete built-in practice section instead of starting at the grid')
args=parser.parse_args()
if args.time and args.circuit!='akina':
    parser.error('--time requires --circuit akina')
if args.section and (not args.circuit or args.loop):
    parser.error('Practice footage needs a circuit and cannot be combined with --loop')
case=dict(scene='regional' if args.circuit else 'mesa',circuit=args.circuit or 'desert',
          car=args.car or REGIONAL_CARS.get(args.circuit,'f40'),weather=args.weather,quality='high')
DEST=args.directory
DEST.mkdir(parents=True,exist_ok=True)
MOVIE=args.weather+('-'+args.section if args.section else '')+('-hud' if args.hud else '')
RIG="""(()=>{
const connect=AudioNode.prototype.connect;
AudioNode.prototype.connect=function(destination,...args){
 if(destination===this.context.destination && this instanceof DynamicsCompressorNode){
  window.stereo=this.context.createMediaStreamDestination();
  connect.call(this,stereo);
 }
 return connect.call(this,destination,...args);
};
})()"""
with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=args.chrome,headless=True,args=['--enable-gpu','--autoplay-policy=no-user-gesture-required'])
  page=browser.new_page(viewport={'width':1440,'height':810},accept_downloads=True)
  issues=[]
  page.on('pageerror',lambda e:issues.append(str(e)))
  page.on('console',lambda m:issues.append(m.text) if m.type=='error' else None)
  page.add_init_script(RIG)
  url=case_url(args.url,case)+('&time='+args.time if args.time else '')+('&resolution=native' if args.native else '')
  page.goto(url, wait_until='domcontentloaded')
  page.wait_for_function('window.__coastReady&&__coastState().launchReady')
  verify_case(page.evaluate('__coastState()'),case)
  if args.time and page.evaluate('__coastState().timeOfDay') != args.time:
    raise RuntimeError('Time of day mismatch')
  hardware=read_hardware_webgl(page)
  print(hardware['renderer'],case,flush=True)
  page.evaluate(Path(__file__).with_name('line-driver.js').read_text(),146)
  if args.section:
    page.locator('#bendPreset').select_option(args.section, force=True)
    page.locator('#practiceBtn').dispatch_event('click')
    section=page.evaluate('__coastState().practice')
    if not section or section['id'] != args.section:
      raise RuntimeError('Unexpected practice section')
  else:
    page.locator('#startBtn').click()
  page.evaluate("""()=>{
    const drive=window.driveLog={peakKmh:0,impact:0,offroad:0,frames:0,trace:[],buffers:{}};
    function steer(){
      driveInput();
      const q=__coastState();
      if(q.mode==='drive' && q.time>0){
        const size=q.drawingBuffer.join('x');
        drive.buffers[size]=(drive.buffers[size]||0)+1;
        drive.peakKmh=Math.max(drive.peakKmh,q.speed);
        drive.impact=Math.max(drive.impact,q.impact);
        drive.offroad+=+!q.onCourse;
        if(!(drive.frames++%30))drive.trace.push([q.time,q.s,q.speed,q.camera,q.checkpoint,q.roadSurface,q.gear,q.rpm]);
      }
      if(q.mode!=='finished')requestAnimationFrame(steer);
    }
    requestAnimationFrame(steer);
  }""")
  if args.weather=='rain':page.keyboard.down('v')
  if args.hud:
   from page_film import PageFilm
   screen=PageFilm(page)
   page.wait_for_function("window.stereo && __coastState().countdown<2.85")
   screen.start()
  else:
   page.wait_for_function("__coastState().countdown<.18")
   page.evaluate("""()=>{
     let stream=document.querySelector('#world').captureStream(30);
     if(!window.stereo)throw Error("Missing master bus");
     stream.addTrack(stereo.stream.getAudioTracks()[0]);
     const codec=MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')?'video/webm;codecs=vp9,opus':'video/webm';
     const recorder=window.take=new MediaRecorder(stream,{mimeType:codec,videoBitsPerSecond:16500000,audioBitsPerSecond:192000});
     const parts=[];recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
     recorder.onstop=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(parts,{type:'video/webm'}));a.download='drive.webm';a.click()};
     recorder.start(1000);
   }""")
  def wait(s):
   page.wait_for_function('__coastState().s>='+str(s),timeout=52000)
   q=page.evaluate('window.__coastState()')
   print(MOVIE,'at',round(q['s']),round(q['speed']),q['camera'],q['onCourse'],q['telemetry']['rail'],flush=True)
   if not q['onCourse'] or q['telemetry']['rail'] or q['telemetry']['offroad']:
    raise RuntimeError(f'Drive lost at {s}m')
  if args.section:
   start,span=section['start'],section['end']-section['start']
   wait(start+.14*span)
   page.keyboard.up('v')
   wait(start+.37*span)
   page.keyboard.press('c')
   wait(start+.65*span)
   page.keyboard.press('c')
   wait(start+.86*span)
   page.wait_for_function("__coastState().mode==='finished'",timeout=20_000)
  elif args.circuit:
   wait(32)
   if args.weather=='clear':page.keyboard.down('v')
   else:page.keyboard.up('v')
   wait(118);page.keyboard.up('v');page.keyboard.press('c')
   wait(185);page.keyboard.press('c')
   wait(272)
  elif args.weather=='clear':
   wait(44);page.keyboard.down('v')
   wait(155);page.keyboard.up('v');page.keyboard.press('c')
   wait(276);page.keyboard.press('c')
   wait(375);page.keyboard.down('v')
   wait(443);page.keyboard.up('v')
   wait(550);page.keyboard.press('c')
   wait(652)
  else:
   wait(51);page.keyboard.up('v')
   wait(126);page.keyboard.press('c');page.keyboard.press('c')
   wait(276);page.keyboard.press('c')
   wait(385);page.keyboard.down('v')
   wait(442);page.keyboard.up('v');page.keyboard.press('c');page.keyboard.press('c')
   wait(540);page.keyboard.press('c')
   wait(652)
  if args.loop and args.circuit:
   distance=page.evaluate('__coastState().trackLength')
   page.keyboard.press('c')
   for portion,key in [(.26,'v+'),(.31,'v-'),(.40,'c'),(.50,'c'),(.59,'c'),
                       (.73,'v+'),(.79,'v-'),(.85,'c'),(.93,'c'),(.965,'c')]:
    wait(portion*distance)
    if key=='c':page.keyboard.press('c')
    elif key=='v+':page.keyboard.down('v')
    else:page.keyboard.up('v')
  elif args.loop:
   if args.weather=='clear':page.keyboard.press('c');page.keyboard.press('c')
   wait(820);page.keyboard.press('c')
   wait(1060);page.keyboard.press('c')
   wait(1300);page.keyboard.press('c')
   wait(1520);page.keyboard.down('v')
   wait(1675);page.keyboard.up('v')
   wait(1820);page.keyboard.press('c')
   wait(2010);page.keyboard.press('c')
   wait(2170);page.keyboard.press('c')
   wait(2412)
  if args.loop:
   page.wait_for_function("__coastState().mode==='finished'",timeout=30_000)
  result=page.evaluate('({end:__coastState(),drive:driveLog})')
  end,log=result['end'],result['drive']
  result.update(case=case,browser=browser.version,gl=hardware,url=url,recording=True,errors=issues,
                traceColumns=['time','s','kmh','camera','checkpoint','surface','gear','rpm'])
  if args.hud:
   if args.loop:
    page.wait_for_timeout(1450)
    page.screenshot(path=str(DEST/f'{MOVIE}-finish.png'))
   result['surface']=screen.stop()
   print(result['surface'],flush=True)
  (DEST/f'{MOVIE}.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
  if log['frames']<=0 or end['muted'] or log['offroad'] or log['impact']>=.05:
   raise RuntimeError('Invalid driving trace or muted audio')
  if args.native and (end['resolution']!='fixed' or log['buffers']!={'1440x810':log['frames']}):
   raise RuntimeError('Unexpected drawing buffer change during native recording')
  if args.section:
   if end['raceMode']!='practice' or end['practice']['contact'] or end['lapProgress']!=1:
    raise RuntimeError('Practice capture failed its finish or contact check')
  if args.loop:
   if end['checkpoint']!=end['checkpointTotal'] or end['lapProgress']!=1:
    raise RuntimeError('Incomplete clean lap or muted audio')
  if issues: raise RuntimeError(issues[0])
  with page.expect_download(timeout=30000) as dl:
   page.evaluate("take.stop()")
  dl.value.save_as(DEST/f'{MOVIE}.webm')
  browser.close()
if args.hud:
  screen.encode(DEST/f'{MOVIE}.webm',DEST/f'{MOVIE}.mp4')
