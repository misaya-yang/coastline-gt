#!/usr/bin/env python3
import argparse
import base64
from pathlib import Path
import json
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument("url",default="http://127.0.0.1:18308")
parser.add_argument("out",type=Path)
parser.add_argument("--ids",nargs="+",default=["930","f40","amggt","chiron","gt3","gtr","r8","svj"])
parser.add_argument("--kits",nargs="+",default=["stock","track"])
parser.add_argument("--low",action="store_true")
parser.add_argument("--axles",action="store_true",help="Record wheel openings with stock ride, a steering angle and the installed tune")
args=parser.parse_args()
args.out.mkdir(parents=True,exist_ok=True)
fixture='''<!doctype html><html><head><meta charset="utf-8">
<script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
<style>body{margin:0;overflow:hidden;background:#343c44}canvas{display:block}</style></head>
<body><canvas id="world"></canvas><script type="module">
import * as T from 'three';
import {createCar} from '/src/vehicles/car.mjs';
import {createRig} from '/src/workshop/rig.mjs';
import {preset} from '/src/workshop/build.mjs';
import {createShowroomStudio} from '/assets/lighting/studio/showroom.mjs';
const id = new URLSearchParams(location.search).get('model');
const low = new URLSearchParams(location.search).has('low');
const canvas=document.querySelector('canvas');
const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true,alpha:false});
renderer.setSize(1920,1080);
renderer.outputColorSpace=T.SRGBColorSpace;
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.09;
const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,16/9,.065,400);
const studio=createShowroomStudio(T,renderer,scene,()=>new T.PMREMGenerator(renderer),{small:low});
const [car]=await Promise.all([createCar(T,scene,{model:id}),studio.load(()=>{})]);
await car.visualsReady;
if(car.fallback||car.model!==id)throw Error('model fallback '+id);
if(id==='f40'&&!low){ const {loadPanels}=await import('/assets/cars/f40/coachwork.mjs'); (await loadPanels(T))(car);}
car.park?.();
const rig=createRig(T,car,{low});
const height=({930:.54,amggt:.752,chiron:.737,f40:.674,gt3:.77,gtr:.824,svj:.815,r8:.735})[id];
const [front,rear]=car.footprint.axles;
const poses={
  outer:[[2.15,.39,front.z+1.06],[front.halfTrack,.408,front.z],39],
  turn:[[2.15,.39,front.z+1.06],[front.halfTrack,.408,front.z],39],
  rearArch:[[2.04,.443,rear.z+.97],[rear.halfTrack,.375,rear.z],43],
  corner:[[3.81,1.20,5.30],[0,.55,.0],31],
  light:[[.735,height+.09,-3.19],[.55,height,-2.04],29],
  around:[[.08,height+.05,-4.42],[0,height,-2.05],30],
  front:[[3.72,1.56,5.74],[0,.58,.19],36],
  rear:[[3.51,1.56,-5.72],[0,.68,-.20],36],
  side:[[7.48,1.23,.10],[0,.60,.01],36],
  splitter:[[1.26,.492,3.70],[.06,.192,1.95],39],
  exhaust:[[.43,.55,-3.46],[id==='930'?.31:0,id==='svj'?.58:.305,-2.08],39],
  deck:[[1.63,1.62,-3.92],[0,.99,-1.88],39],
};
window.fitView=async({variant,views})=>{
  const exhaust=variant==='stock'?'stock':variant==='street'?'sport':'race';
  const build=preset(variant);
  if (variant!=='stock'){
    build.paint={body:{finish:'metallic',color:'#154a57'},rims:{finish:'satin',color:'#bc8759'},calipers:{finish:'gloss',color:'#ec3c18'}};
    build.decals=[{text:'48',shape:'number',zone:'left',color:'#f4ead0',scale:1.12,x:0,y:0,angle:0,mirror:true}];
  }
  await rig.update(build);
  studio.setCar(car.root);
  scene.updateMatrixWorld(true);
  studio.prepare();
  const root=car.root.getObjectByName('Workshop / aero and exhaust');
  return views.map(view=>{
    if(car.park&&view!=='around')car.park();
    else car.update({x:0,y:0,z:0,yaw:0,speed:0,gear:1,brake:view==='around'?1:0},0);
    if(view==='turn'){
      car.update({x:0,y:0,z:0,yaw:0,speed:0,gear:1,steer:-.31,normalLoad:1},0);
      scene.updateMatrixWorld(true);
    }
    const [p,at,fov]=poses[view];
    camera.position.fromArray(p);camera.lookAt(...at);camera.fov=fov;camera.updateProjectionMatrix();
    renderer.render(scene,camera);
    const gl=renderer.getContext();
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    const result={fov,eye:p,aim:at,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,
      error:gl.getError(),width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,
      webGL2:gl.getParameter(gl.VERSION),renderer:gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
      parts:root?.children?.map(group=>group.name)??[]};
    return [view,result,canvas.toDataURL('image/png').split(',')[1]];
  });
};
window.fitReady=true;
</script></body></html>'''

with sync_playwright() as pw:
    browser=pw.chromium.launch(
        executable_path="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        headless=True,args=["--enable-gpu"])
    with browser.new_context(viewport={"width":1920,"height":1080},device_scale_factor=1) as ctx:
        ctx.route("**/fit-audit.html?*",lambda r:r.fulfill(status=200,content_type="text/html",body=fixture))
        for model in args.ids:
            page=ctx.new_page()
            errors=[]; warnings=[]; packs=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.on("console",lambda m:errors.append(m.text) if m.type=="error" else warnings.append(m.text) if m.type=="warning" else None)
            page.on("response",lambda r:errors.append(f"{r.status} {r.url}") if r.status>=400 else None)
            page.on("request",lambda req:packs.append(req.url) if "/assets/workshop/aero/" in req.url else None)
            dest=args.out/model
            dest.mkdir(exist_ok=True)
            page.goto(args.url+"/fit-audit.html?model="+model+("&low=1" if args.low else ""))
            page.wait_for_function("window.fitReady===true",timeout=40000)
            rows={}
            for kit in args.kits:
                views=["light","around"] if kit=="stock" else ["front","rear","side","splitter","exhaust","deck","light"]
                if args.axles:
                    views=['side','corner','rearArch','outer','turn'] if kit=='stock' else ['side','front','rear','rearArch','outer','turn']
                results=page.evaluate("params=>fitView(params)",dict(variant=kit,views=views))
                for view,res,png in results:
                    assert res["error"]==0 and "WebGL 2.0" in res["webGL2"] and "Apple" in res["renderer"],res
                    (dest/f"{kit}-{view}.png").write_bytes(base64.b64decode(png))
                    rows[f"{kit}-{view}"]=res
                if kit=="stock":
                    assert not packs,packs
            assert all(model in r and r.endswith(("-low" if args.low else "")+".bin.gz") for r in packs),packs
            assert not errors,errors
            (dest/"capture.json").write_text(json.dumps(dict(browser=browser.version,low=args.low,
                errors=errors,warnings=warnings,model=model,packs=packs,frames=rows),indent=2)+"\n")
            print(model,len(rows),len(packs),warnings,flush=True)
            page.close()
    browser.close()
