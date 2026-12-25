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
parser.add_argument('--full-hd',action='store_true',help='1920 by 1080 native WebGL video')
parser.add_argument('--kit',choices=['street','track','drift','rally'],help='Install a game workshop preset in the isolated profile')
parser.add_argument('--grand',action='store_true',help='Drive the long regional loop')
parser.add_argument('--cockpit',action='store_true',help='Use the fitted cockpit, real wheel solver and live audio')
parser.add_argument('--station', type=int, help='Local scenery check. Spawn parked at this metre before the countdown.')
parser.add_argument('--span', type=int, default=225, help='Length of a station take in metres')
parser.add_argument('--speed', type=float, help='Speed target of the Gamepad fixture in km/h')
parser.add_argument('--loop',action='store_true',help='Capture a complete timed lap with native sound and a compact driving trace')
parser.add_argument('--hud',action='store_true',help='Record the whole browser surface with the live stereo bus. Requires ffmpeg.')
parser.add_argument('--section', choices=['coastal','ridge','hairpin'],
                    help='Drive a complete built-in practice section instead of starting at the grid')
args=parser.parse_args()
if args.station is not None and (not args.circuit or args.station<0 or args.span<90 or args.loop or args.section):
    parser.error('Use a regional circuit, a nonnegative station and a span of at least 90 m without --loop or --section')
if args.speed is not None and not 30<=args.speed<=240:
    parser.error('Choose a speed target in the range 30–240 km/h')
if args.cockpit and (args.loop or args.section):
    parser.error('Choose a driver rig and a grid start for the cockpit film')
if args.full_hd:
    if args.hud: parser.error('Full HD captures the WebGL canvas without the separate HUD')
    args.native=True
if args.time and args.circuit!='akina':
    parser.error('--time requires --circuit akina')
if args.section and (not args.circuit or args.loop):
    parser.error('Practice footage needs a circuit and cannot be combined with --loop')
case=dict(scene='regional' if args.circuit else 'mesa',circuit=args.circuit or 'desert',
          car=args.car or REGIONAL_CARS.get(args.circuit,'f40'),weather=args.weather,quality='high')
if args.grand:case['layout']='grand'
DEST=args.directory
DEST.mkdir(parents=True,exist_ok=True)
MOVIE=args.weather+('-driver' if args.cockpit else '')+('-grand' if args.grand else '')+('-'+args.section if args.section else '')+('-hud' if args.hud else '')
if args.station is not None:
    MOVIE+='-s'+str(args.station)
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
  browser=p.chromium.launch(executable_path=args.chrome,headless=True,args=['--enable-gpu','--mute-audio','--autoplay-policy=no-user-gesture-required'])
  viewport={'width':1920,'height':1080} if args.full_hd else {'width':1440,'height':810}
  page=browser.new_page(viewport=viewport,accept_downloads=True)
  issues=[]
  page.on('pageerror',lambda e:issues.append(str(e)))
  page.on('console',lambda m:issues.append(m.text) if m.type=='error' else None)
  page.add_init_script(RIG)
  url=case_url(args.url,case)+('&grip=wheel' if args.cockpit else '')+('&time='+args.time if args.time else '')+('&resolution=native' if args.native else '')
  if args.kit:
    # Use the normal preset and library logic, preserving the actual race's bootstrap.
    page.goto(args.url.rstrip('/')+'/garage.html?car='+case['car'])
    page.evaluate('''async ([id,kit])=>{
     const {library,preset}=await import('/src/workshop/build.mjs');
     const b=preset(kit);
     b.paint={body:{color:'#184951',finish:'metallic'},rims:{color:'#bca084',finish:'satin'}};
     b.decals=[{zone:'left',shape:'number',text:'48',color:'#faf0d0',mirror:true}];
     library(localStorage,id,[]).apply(b);
    }''',[case['car'],args.kit])
  if args.station is not None:
    # The hook only selects a starting point in the isolated test profile.
    # No scripted animation, pose resets, or fixed-timestep playback during a take.
    def expose_station(route):
      response=route.fetch()
      source=response.text()
      assert 'window.__coastState=' in source
      route.fulfill(response=response,body=source+'''
window.startSceneryFilm=station=>{
 if(countdown<=0||mode!=='drive')throw Error('Require a fresh race countdown');
 vehicle.reset(station);race.reset(station);resetVisual();
 delete window.startSceneryFilm;
};''')
    page.route('**/src/app/main.mjs',expose_station)
  page.goto(url, wait_until='domcontentloaded')
  page.wait_for_function('window.__coastReady&&__coastState().launchReady')
  initial=page.evaluate('__coastState()')
  verify_case(initial,case)
  if args.station is not None and args.station+args.span+8>=initial['trackLength']:
    parser.error('The camera take must fit inside a single lap')
  if args.kit:
    assert initial['workshop']['aero']==args.kit and initial['workshop']['tuned']
  if args.time and page.evaluate('__coastState().timeOfDay') != args.time:
    raise RuntimeError('Time of day mismatch')
  hardware=read_hardware_webgl(page)
  print(hardware['renderer'],case,flush=True)
  page.evaluate(Path(__file__).with_name('line-driver.js').read_text(),args.speed or (106 if args.cockpit else 146))
  if args.section:
    page.locator('#bendPreset').select_option(args.section, force=True)
    page.locator('#practiceBtn').dispatch_event('click')
    section=page.evaluate('__coastState().practice')
    if not section or section['id'] != args.section:
      raise RuntimeError('Unexpected practice section')
  else:
    page.locator('#startBtn').click()
    if args.station is not None:
      page.evaluate('s=>startSceneryFilm(s)',args.station)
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
  if args.cockpit:
   page.keyboard.press('b')
   page.wait_for_function("__coastState().cockpit?.driver")
  elif args.weather=='rain' and args.station is None:page.keyboard.down('v')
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
   page.wait_for_function('__coastState().s>='+str(s),timeout=100_000 if args.grand else 52_000)
   q=page.evaluate('window.__coastState()')
   print(MOVIE,'at',round(q['s']),round(q['speed']),q['camera'],q['onCourse'],q['telemetry']['rail'],flush=True)
   if not q['onCourse'] or q['telemetry']['rail'] or q['telemetry']['offroad']:
    raise RuntimeError(f'Drive lost at {s}m')
  if args.station is not None:
   wait(args.station+.30*args.span)
   page.keyboard.down('v')
   wait(args.station+.53*args.span)
   page.keyboard.up('v')
   if not args.cockpit:
    page.keyboard.press('c')
    page.keyboard.press('c')
   wait(args.station+args.span)
   if args.cockpit:assert page.evaluate('!!__coastState().cockpit?.driver')
  elif args.section:
   start,span=section['start'],section['end']-section['start']
   wait(start+.14*span)
   page.keyboard.up('v')
   wait(start+.37*span)
   page.keyboard.press('c')
   wait(start+.65*span)
   page.keyboard.press('c')
   wait(start+.86*span)
   page.wait_for_function("__coastState().mode==='finished'",timeout=20_000)
  elif args.cockpit:
   wait(145);page.keyboard.down('v')
   wait(189);page.keyboard.up('v')
   wait(308)
   assert page.evaluate("!!__coastState().cockpit?.driver && __coastState().engineAudioStatus==='native-ready'")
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
  result['kit']=args.kit
  if args.station is not None:
   result['sceneryTake']={'stationM':args.station,'spanM':args.span,'speedTargetKmh':args.speed or (106 if args.cockpit else 146),
                          'clock':'requestAnimationFrame','input':'Gamepad fixture','start':'parked before countdown'}
   assert abs(log['trace'][0][1]-args.station)<3
  (DEST/f'{MOVIE}.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
  if log['frames']<=0 or end['muted'] or log['offroad'] or log['impact']>=.05:
   raise RuntimeError('Invalid driving trace or muted audio')
  if args.native and (end['resolution']!='fixed' or log['buffers']!={f"{viewport['width']}x{viewport['height']}":log['frames']}):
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
