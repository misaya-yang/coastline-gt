#!/usr/bin/env python3
"""Exercise one actual Forest roadside delineator from its production start grid."""
import argparse
import base64
import json
import os
import runpy
from pathlib import Path

from playwright.sync_api import sync_playwright

from local_case import case_url, read_hardware_webgl, verify_case

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CLOCK = runpy.run_path(str(HERE / "drive-replay.py"))["CLOCK"]
CONFIG = dict(scene="regional", circuit="forest", car="gt3", weather="clear", quality="high")
CASES = (("slow", 22, 6.45), ("fast", 80, 6.50), ("graze", 57, 5.93),
         ("miss", 57, 5.49), ("rail", 56, 8.35))
CONTROLLER = """
async ([goal,lateral])=>{
 const [T,{createTrack},{createSkillProps},{VEHICLE_DYNAMICS},{createBarrierContact}]=await Promise.all([
   import('three'),import('/src/world/track.mjs'),import('/src/render/skill-props.mjs'),
   import('/src/driving/physics.mjs'),import('/src/driving/barrier-contact.mjs')
 ]);
 const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 const rendered=__coastState();
 const track=createTrack(T,null,{circuitId:rendered.circuitId,layout:rendered.layout});
 const props=createSkillProps(T,null,track);
 const pole=props.markers.find(m=>m.kind==='bollard');
 const instance=props.markers.filter(m=>m.kind==='bollard').indexOf(pole);
 props.dispose();
 const spec=VEHICLE_DYNAMICS[rendered.carModel],side=Math.sign(pole.lateral);
 const rail=createBarrierContact(track,{halfWidth:spec.half,halfLength:spec.span});
 const axes=[0,0,0,0],buttons=Array.from({length:17},()=>({value:0,pressed:false}));
 const pad={id:'Forest post test',index:0,connected:true,mapping:'standard',axes,buttons};
 Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad,null,null,null]});
 window.driveInput=()=>{
   const q=__coastState(),[x,,z]=q.position,u=q.speed/3.6;
   const d=clamp((q.s+7+.31*u-16)/73,0,1);
   const aim=track.sample(q.s+6+.38*u);
   const want=side*lateral*d*d*(3-2*d);
   const a=aim.x+Math.cos(aim.yaw)*want,b=aim.z-Math.sin(aim.yaw)*want;
   const delta=wrap(Math.atan2(a-x,b-z)-q.yaw);
   const maxLock=.045+spec.lock/(1+(Math.abs(u)/10.3)**1.42);
   const curve=2*Math.sin(delta)/Math.hypot(a-x,b-z);
   const need=clamp(-Math.atan(spec.wheelbase*curve)/maxLock,-1,1);
   const error=goal/3.6-u;
   // Invert the production gamepad dead zone.
   axes[0]=Math.abs(need)<.002?0:Math.sign(need)*(.13+.87*Math.abs(need));
   buttons[7].value=clamp(.18+error*.34,0,1);
   buttons[6].value=clamp(-.27*(error+.4),0,.9);
 };
 const visual={writes:0,initial:null,latest:null,minUpY:1,maxHeight:0};
 const setMatrixAt=T.InstancedMesh.prototype.setMatrixAt;
 T.InstancedMesh.prototype.setMatrixAt=function(index,matrix){
   const result=setMatrixAt.call(this,index,matrix);
   if(this.name==='Breakaway roadside delineators'&&index===instance){
     const e=matrix.elements,current=[e[12],e[13],e[14]];
     visual.initial??=current;visual.latest=current;visual.writes++;
     visual.minUpY=Math.min(visual.minUpY,e[5]);
     visual.maxHeight=Math.max(visual.maxHeight,current[1]-visual.initial[1]);
   }
   return result;
 };
 window.postFixture={pole,track,rail,visual};
 return pole;
}
"""
REPLAY = """() => {
 const {pole,track,rail,visual}=window.postFixture;
 const states=[],stills={},gl=document.querySelector('#world').getContext('webgl2');
 let maxRail=0,first=null,penetrations=0;
 const capture=()=>document.querySelector('#world').toDataURL('image/png').split(',')[1];
 for(let i=0;i<120*35;i++){
   const prior=__coastState();
   window.postSkip=true;
   if(!stills.before&&prior.s>=pole.s-5||!stills.at&&prior.s>=pole.s-1.48||
     !stills.after&&prior.s>=pole.s+3.35)window.postSkip=false;
   advance(1,1000/120);
   const q=__coastState(),[x,,z]=q.position,r=track.project(x,z);
   if(q.impactType==='rail')maxRail=Math.max(maxRail,q.impact);
   if(q.s>=pole.s-35&&rail.intersectsBody(x,z,q.yaw,.007))penetrations++;
   if(q.postHits>prior.postHits&&!first){
     first={station:q.s,before:prior.speed,after:q.speed,lateral:r.lateral,event:q.lastPostHit,time:q.time};
   }
   if(q.s>pole.s-10&&i%5===0)states.push({s:q.s,lateral:r.lateral,speed:q.speed,hit:q.postHits,
     pulse:q.impact,type:q.impactType,offroad:q.telemetry.offroad,rail:q.telemetry.rail});
   if(!window.postSkip){
     if(!stills.before)stills.before=capture();
     else if(!stills.at)stills.at=capture();
     else if(!stills.after)stills.after=capture();
   }
   if(q.mode!=='drive')throw Error('Unexpected '+q.mode+' at '+q.s);
   if(q.s>pole.s+22){
     return {pole,states,stills,maxRail,first,penetrations,posts:q.postHits,visual,final:q,
       glError:gl.getError()};
   }
 }
 throw Error('The car failed to pass the post by 22 m');
}"""


def collect(browser, args, case):
    name, speed, target = case
    errors, warnings = [], []
    dest = args.output / name
    dest.mkdir(exist_ok=True, parents=True)
    with browser.new_context(viewport={"width": 1440, "height": 810}, device_scale_factor=1) as ctx:
        ctx.add_init_script(CLOCK)
        ctx.add_init_script("localStorage.setItem('coast-gt-mute','1')")
        p = ctx.new_page()
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("console", lambda m: (errors if m.type == "error" else warnings).append(m.text)
             if m.type in ("error", "warning") else None)
        p.on("response", lambda r: errors.append(f"{r.status} {r.url}") if r.status >= 400 else None)
        main = (ROOT / "src/app/main.mjs").read_text()
        sampled = main.replace("if(worldPaintAllowed&&", "if(!window.postSkip&&worldPaintAllowed&&")
        assert sampled != main
        p.route("**/src/app/main.mjs", lambda route: route.fulfill(
            status=200, content_type="text/javascript", body=sampled
        ))
        p.goto(case_url(args.url, CONFIG) + "&resolution=native", wait_until="domcontentloaded")
        p.wait_for_function("()=>{advance(1);return window.__coastReady&&__coastState().launchReady}",
                            polling=25, timeout=120_000)
        verify_case(p.evaluate("__coastState()"), CONFIG)
        renderer = read_hardware_webgl(p)
        p.evaluate(CONTROLLER, [speed, target])
        p.locator("#startBtn").dispatch_event("click")
        report = p.evaluate(REPLAY)
        pixels = report.pop("stills")
        for key, image in pixels.items():
            (dest / f"{key}.png").write_bytes(base64.b64decode(image))
        report.update(errors=errors, warnings=warnings, renderer=renderer, case=name, browser=browser.version)
        (dest / "contact.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
        assert set(pixels) == {"before", "at", "after"} and report["glError"] == 0 and not errors, report
        assert report["penetrations"] == 0, report["penetrations"]
        visual = report["visual"]
        assert visual["initial"] is not None, visual
        if name == "miss":
            near = [f for f in report["states"] if abs(f["s"] - report["pole"]["s"]) < 5]
            assert report["posts"] == 0 and report["maxRail"] == 0
            assert max(f["speed"] for f in near)-min(f["speed"] for f in near)<.4
            assert visual["writes"] == 1 and visual["latest"] == visual["initial"] and visual["minUpY"] == 1, visual
        elif name == "rail":
            assert report["maxRail"] > .10
        else:
            assert report["posts"] == 1 and report["maxRail"] == 0
            f = report["first"]
            assert f["event"]["id"] == report["pole"]["id"]
            assert 0<f["event"]["speed"]*3.6-f["after"]<1.6
            assert .80*speed<f["before"]<1.15*speed
            assert visual["writes"] > 8 and visual["minUpY"] < .95 and visual["maxHeight"] > .1, visual
        print(name, report["posts"], report["first"], "peak true-rail pulse", round(report["maxRail"], 3), flush=True)
        return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8090")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--only", nargs="+", choices=[c[0] for c in CASES])
    parser.add_argument("--chrome", default=os.environ.get(
        "CHROME_BIN", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    ))
    args = parser.parse_args()
    rows = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chrome, args=["--enable-gpu", "--mute-audio"])
        for case in CASES:
            if args.only and case[0] not in args.only:
                continue
            rows.append(collect(browser, args, case))
        browser.close()
    (args.output / "posts.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
