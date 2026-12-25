#!/usr/bin/env python3
"""Capture and inspect the actual WebGL 2 grid without injecting vehicle poses."""
import argparse
import base64
import json
import math
import runpy
import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright
from local_case import case_url, read_hardware_webgl, verify_case

HERE=Path(__file__).resolve().parent
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("--url",default="http://127.0.0.1:8090")
parser.add_argument("--output",type=Path,required=True)
parser.add_argument("--course",default="ginestre")
parser.add_argument("--car",default="930")
parser.add_argument("--quality",choices=("high","low"),default="high")
parser.add_argument("--weather",choices=("clear","rain","fog"),default="clear")
parser.add_argument("--film",action="store_true",help="Also record a controlled-clock silent video of the pass and chase")
parser.add_argument("--chrome",default="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
args=parser.parse_args()
case=dict(scene="regional",circuit=args.course,car=args.car,quality=args.quality,weather=args.weather)
args.output.mkdir(exist_ok=True,parents=True)
url=case_url(args.url,case)
clock=runpy.run_path(str(HERE/"drive-replay.py"))["CLOCK"]
source_probe="""
window.gridVisualProbe=()=>{
 const info=[];
 scene.traverseVisible(node=>{
  if(!node.userData.rivalId)return;
  const result={id:node.userData.rivalId,faces:0,draws:0};
  node.traverseVisible(o=>{
   if(!o.isMesh)return;
   result.faces+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
   result.draws++;
  });
  info.push(result);
 });
 return {info,diagnostics:rivalView?.diagnostics?.()??null};
};
"""

with sync_playwright() as playwright:
    browser=playwright.chromium.launch(executable_path=args.chrome,headless=True,args=["--enable-gpu"])
    with browser.new_context(viewport={"width":1440,"height":810},device_scale_factor=1,locale="zh-CN") as context:
        context.add_init_script(clock)
        context.add_init_script("localStorage.setItem('coast-gt-mute','1')")
        page=context.new_page()
        assets,errors,shots=[],[],[]
        movies=[]
        page.on("response",lambda r:assets.append(dict(status=r.status,url=r.url))
                if "/assets/rival" in r.url or "/assets/rally/" in r.url else None)
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.on("console",lambda msg:errors.append(msg.text) if msg.type=="error" else None)

        def instrument(route):
            reply=route.fetch()
            route.fulfill(response=reply,body=reply.text()+"\n"+source_probe)
        page.route("**/src/app/main.mjs",instrument)
        page.goto(url,wait_until="domcontentloaded")
        page.wait_for_function("()=>{advance(1);return window.__coastReady&&__coastState().launchReady;}",
                               polling=25,timeout=75000)
        verify_case(page.evaluate("__coastState()"),case)
        gl=read_hardware_webgl(page)
        assert not assets, "the ordinary menu fetched opponent art"
        page.evaluate((HERE/"line-driver.js").read_text(),122)
        page.evaluate("""() => {
          const steering=window.driveInput;
          window.gridHold=true;
          window.driveInput=()=>{
           const r=steering();
           if(gridHold){
            const pad=navigator.getGamepads()[0];
            pad.buttons[7].value=0;pad.buttons[7].pressed=false;pad.axes[0]=0;
           }
           return r;
          };
        }""")
        page.locator("#raceAiBtn").dispatch_event("click")
        page.wait_for_function("""()=>{
          advance(1);
          const q=__coastState();
          return q.raceMode==="rivals"&&q.mode==="drive";
        }""",polling=25,timeout=75000)

        def shot(tag,steps):
            q,frame,detail=page.evaluate("""
              n=>{
               advance(n);
               return [__coastState(),document.querySelector('#world').toDataURL('image/png').split(',')[1],
                       gridVisualProbe()];
              }""",steps)
            (args.output/(tag+".png")).write_bytes(base64.b64decode(frame))
            report=dict(tag=tag,s=q["s"],speed=q["speed"],time=q["time"],view=q["camera"],
                        cameraPosition=q["cameraPosition"],rivals=q["rivals"],render=detail)
            verify_case(q,case)
            assert len(q["rivals"])==len(detail["info"])==3
            assert detail["diagnostics"] is not None
            drivers={r["id"]:r for r in q["rivals"]}
            for visual in detail["diagnostics"]:
                source=visual["source"]
                if args.course=="bayin":
                    assert source=="rally" and not visual["fidelity"],visual
                elif source=="distance":
                    contender=drivers[visual["id"]]
                    distance=math.hypot(contender["x"]-q["cameraPosition"][0],contender["z"]-q["cameraPosition"][2])
                    assert tag!="staged" and distance>=60.9 and not visual["fidelity"],(visual,distance)
                else:
                    assert source!="rally" and visual["fidelity"]==(args.quality=="high"),visual
            shots.append(report)
            print(tag,round(q["speed"]),[(x["source"],x["fidelity"]) for x in detail["diagnostics"]],flush=True)

        shot("staged",10)
        if args.film:
            page.evaluate("advance(234)")
            dest=args.output/"grid.mp4"
            with subprocess.Popen(["ffmpeg","-nostdin","-loglevel","error","-y","-f","mjpeg",
                  "-framerate","30","-i","pipe:0","-an","-c:v","libx264","-preset","veryfast",
                  "-crf","17","-pix_fmt","yuv420p","-movflags","+faststart",str(dest)],
                  stdin=subprocess.PIPE) as encoder:
                for i in range(190):
                    if i==39:
                        page.evaluate("gridHold=false")
                    if i==122:
                        page.keyboard.down("v")
                    data=page.evaluate("replayFrame()")
                    encoder.stdin.write(base64.b64decode(data[1]))
                    if i==37:
                        shot("alongside",2)
                    movies.append(dict(time=data[0]["time"],speed=data[0]["speed"],s=data[0]["s"]))
                encoder.stdin.close()
                assert encoder.wait()==0
            page.keyboard.up("v")
            shot("chase",2)
        else:
            shot("passing",312)
            page.evaluate("gridHold=false")
            shot("rolling",52)
            shot("chase",127)
            page.keyboard.down("v")
            shot("quarter",76)
            page.keyboard.up("v")
        assert any(s["speed"]>30 and all(r["speed"]>15 for r in s["rivals"]) for s in shots)
        assert all(a["status"]==200 for a in assets) and not errors,(assets,errors)
        if args.quality=="low":
            assert not any(a["url"].endswith("/finish.mjs") for a in assets),assets
        report=dict(case=case,url=url,gl=gl,browser=browser.version,assets=assets,
                    errors=errors,frames=shots,videoDriving=movies)
        (args.output/"capture.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
    browser.close()
