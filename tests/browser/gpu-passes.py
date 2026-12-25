"""Profile work at one real WebGL driving frame. Does not estimate play FPS.

Mac ANGLE can return overlapping Metal command buffer times for sequential
TIME_ELAPSED_EXT queries. Instead repeat draws from the same frozen pose and read a default-framebuffer
pixel after each draw. This keeps tile-based drivers from discarding passes. Each measurement
includes JS submission, driver, GPU and final readback. Compare matched work
only, never add these durations as if they were exclusive hardware timings.
"""
import argparse
from collections import defaultdict
import json
from pathlib import Path
import runpy
import statistics
from playwright.sync_api import sync_playwright
from local_case import REGIONAL_CARS,case_url,read_hardware_webgl,verify_case

HERE=Path(__file__).resolve().parent
CLOCK=runpy.run_path(HERE/'drive-replay.py')['CLOCK']

# Use the real renderer, shaders, transforms, visibility and attachments. The
# harness is injected only in the local Playwright page. A variant with one
# effect bypassed is a profiling control, not an alternative runtime setting.
PROBE=r"""
if(window.measureHere&&!window.workloads){
 const ctx=renderer.getContext(),pixel=new Uint8Array(4),jobs={};
 const drain=()=>ctx.readPixels(0,0,1,1,ctx.RGBA,ctx.UNSIGNED_BYTE,pixel);
 const shadow=renderer.shadowMap;
 const main=(refresh)=>{
   const update=shadow.autoUpdate;
   shadow.autoUpdate=false;shadow.needsUpdate=refresh;
   renderer.setRenderTarget(target);
   renderer.render(scene,camera);
   renderer.setRenderTarget(null);shadow.autoUpdate=update;
 };
 const composite=mat=>{quad.material=mat;renderer.render(screen,view);quad.material=surface};
 jobs.empty=()=>{};
 jobs.all=()=>{main(true);mirror?.update(scene,camera,pose,car,track);composite(surface)};
 const copy=new T.ShaderMaterial({uniforms,vertexShader:surface.vertexShader,
   fragmentShader:'varying vec2 uvScreen;uniform sampler2D radiance;void main(){gl_FragColor=texture2D(radiance,uvScreen);}',
   depthTest:false,depthWrite:false,blending:T.NoBlending});
 jobs.copy=()=>composite(copy);
 jobs.world=()=>{main(true);composite(copy)};
 jobs.staticShadow=()=>{main(false);composite(copy)};
 if(mirror)jobs.noMirror=()=>{main(true);composite(surface)};
 const without=(name,test)=>{
  const items=[];
  scene.traverseVisible(o=>{if(o.isMesh&&test(o))items.push(o)});
  if(items.length)jobs[name]=()=>{
   items.forEach(o=>o.visible=false);main(true);composite(copy);items.forEach(o=>o.visible=true);
  };
 };
 without('noSky',o=>o.name.startsWith('Atmosphere /'));
 without('noRoad',o=>o.userData.drivingSurface==='asphalt');
 without('noField',o=>o.name==='Fruita / 3DEP terrain'||o.material?.name?.includes('survey / slope splat'));
 without('noInstanced',o=>o.isInstancedMesh);
 without('noCanopy',o=>o.isInstancedMesh&&/bark|tree|canopy|spray|needle|conifer/i.test(o.name));
 jobs.screen=()=>composite(surface);
 function variant(name,pattern,replacement){
   const fragmentShader=surface.fragmentShader.replace(pattern,replacement);
   if(fragmentShader===surface.fragmentShader)throw Error('No matching shader section: '+name);
   const mat=new T.ShaderMaterial({defines:{...surface.defines},uniforms,fragmentShader,
    vertexShader:surface.vertexShader,depthTest:false,depthWrite:false,blending:T.NoBlending});
   jobs[name]=()=>composite(mat);
 }
 variant('noMotion','col=integrateMotion(col,point);','col=col;');
 variant('noContact','contact(point,norm)','0.');
 variant('noGlow',/vec3 glare=vec3\(0\.\);[^}]+\}\s*col\+=glare\*mix\([^;]+;/,'');
 if(mirror){
   variant('noTrace','rainReflection(col,point,norm,1.-src.a)','col');
   variant('noVehicleFilm',/col=vehicleFilm\(col,rainReflection\(col,point,norm,1\.-src\.a\),point,norm,1\.-src\.a\);/,'col=rainReflection(col,point,norm,1.-src.a);');
   variant('noLensRain','col=mesaLensRain(col,uv);','col=col;');
 }
 window.workloads={names:Object.keys(jobs),test(name,count){
   const job=jobs[name];
   quad.material=surface;
   job();drain();
   const begin=performance.now();
   let submitted=0;
   for(let i=0;i<count;i++){
    const at=performance.now();job();submitted+=performance.now()-at;
    drain();
   }
   return {name,count,submitMs:submitted/count,elapsedMs:(performance.now()-begin)/count};
 }};
}
"""

def patch(route):
    response=route.fetch()
    src=response.text()
    token='renderer.render(screen,view);'
    assert src.count(token)==1
    route.fulfill(response=response,body=src.replace(token,token+PROBE))

def run(playwright,args,screen,wx):
    size={'width':1440,'height':810} if screen=='desktop' else {'width':1512,'height':982}
    case=dict(scene='regional' if args.circuit else 'mesa',circuit=args.circuit or 'desert',
              car=REGIONAL_CARS.get(args.circuit,'f40'),weather=wx,quality='high')
    url=case_url(args.url,case)+('&resolution=native' if screen=='native' else '')
    with playwright.chromium.launch(executable_path=args.chrome,headless=True,args=['--enable-gpu']) as browser:
        page=browser.new_page(viewport=size,screen=size,device_scale_factor=1 if screen=='desktop' else 2)
        page.add_init_script(CLOCK)
        page.add_init_script("localStorage.setItem('coast-gt-mute','1')")
        issues=[]
        page.on('pageerror',lambda error:issues.append(str(error)))
        page.on('console',lambda msg:issues.append(msg.text) if msg.type=='error' else None)
        page.route('**/src/render/optics.mjs',patch)
        page.goto(url,wait_until='domcontentloaded')
        page.wait_for_function('()=>{advance(1);return window.__coastReady&&__coastState().launchReady}',polling=30,timeout=60000)
        verify_case(page.evaluate('__coastState()'),case)
        hardware=read_hardware_webgl(page)
        page.evaluate((HERE/'line-driver.js').read_text(),146)
        page.locator('#startBtn').dispatch_event('click')
        n=args.ticks-1
        while n>0:
            page.evaluate('n=>advance(n)',min(n,32))
            n-=32
        names=page.evaluate('()=>{window.measureHere=true;advance(1);return workloads.names}')
        end=page.evaluate('__coastState()')
        samples=[]
        for i in range(4):
            for name in (names if i%2==0 else reversed(names)):
                sample=page.evaluate('name=>workloads.test(name,4)',name)
                if i>0:samples.append(sample)
        if issues:raise RuntimeError(issues[0][:400])
        timing={k:round(statistics.median(row['elapsedMs'] for row in samples if row['name']==k),3)
                for k in names}
        data=dict(url=url,hardware=hardware,errors=issues,medianMs=timing,samples=samples,end=end,
                  method='Fixed camera repeated 4 draws with readPixels after each draw. Median of three batches, not additive.')
        key=(args.circuit+'-' if args.circuit else '')+screen+'-'+wx
        (args.output/(key+'.json')).write_text(json.dumps(data,ensure_ascii=False)+'\n')
        print(screen,wx,end['drawingBuffer'],round(end['s'],1),timing,flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--url',default='http://127.0.0.1:8090')
    p.add_argument('--chrome',default='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    p.add_argument('--output',type=Path,required=True)
    p.add_argument('--circuit',choices=(*REGIONAL_CARS,'desert'))
    p.add_argument('--screen',choices=['dynamic','native','desktop'],nargs='+',default=['dynamic','native'])
    p.add_argument('--weather',choices=['clear','rain','fog'],nargs='+',default=['rain','clear'])
    p.add_argument('--ticks',type=int,default=523)
    args=p.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as playwright:
        for s in args.screen:
            for w in args.weather:run(playwright,args,s,w)
