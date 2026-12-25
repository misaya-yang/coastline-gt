#!/usr/bin/env python3
"""Browser WebGL 2 handling replay with production key handlers and an explicit fixed clock."""

import argparse
import base64
import json
import os
import runpy
import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright
from local_case import case_url, read_hardware_webgl, verify_case

CLOCK = runpy.run_path(str(Path(__file__).with_name("drive-replay.py")))["CLOCK"]

KEY_DRIVER = """async ({type, weather})=>{
  const [T,{createTrack}]=await Promise.all([import('three'),import('/src/world/track.mjs')]);
  const track=createTrack(T,null,{circuitId:'akina'});
  const section=track.practiceSections.find(p=>p.id==='hairpin');
  const angle=x=>Math.atan2(Math.sin(x),Math.cos(x));
  const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
  const curvature=(s,d)=>angle(track.sample(s+d).yaw-track.sample(s-d).yaw)/(2*d);
  const fired=[3225.555,3273.966], keys=new Set();
  let manoeuvre=0, ticks=0, direction=0, stillTaken=false;
  function key(code,down) {
    if(down===keys.has(code))return;
    if(down)keys.add(code);else keys.delete(code);
    document.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true,cancelable:true}));
  }
  function input(){
    const state=__coastState(), station=state.s, speed=state.speed/3.6;
    const [x,,z]=state.position;
    const aim=track.sample(station+3.9+.24*speed);
    const error=angle(state.yaw-Math.atan2(aim.x-x,aim.z-z));
    let target=type==='drift'?19.378:18.0;
    for(let ahead=0;ahead<32;ahead+=2){
      const turn=Math.max(.0001,Math.abs(curvature(station+ahead,3)));
      target=Math.min(target,Math.sqrt((weather==='rain'?8.5:11)/turn+5.5*ahead));
    }
    let gas=clamp(.2+(target-speed)*.65,0,1)>(type==='drift'?.752:.46);
    let brake=speed>target+.24+.14/.60;
    let steer=Math.abs(error)>.08/6?Math.sign(error):0, hand=false;
    if(type==='grip'&&station>=3273&&station<3277){brake=true;gas=false;}
    if(type==='drift'&&manoeuvre%2===0&&manoeuvre<4&&station>=fired[manoeuvre/2]){
      manoeuvre++;ticks=0;direction=-Math.sign(curvature(station+9,6));
    }
    if(manoeuvre%2===1){
      ticks+=2;
      if(ticks<15){steer=direction;hand=true;gas=true;brake=false;}
      else if(ticks<49){steer=-direction;gas=false;brake=false;}
      else manoeuvre++;
    }
    key('KeyA',steer===-1);key('KeyD',steer===1);
    key('KeyW',gas);key('KeyS',brake);key('ShiftLeft',hand);
  }
  window.handlingFrames=(n,capture)=>{
    const rows=[];
    for(let i=0;i<n;i++){
      input();
      advance(1);
      const {time,s,position,speed,driftAngle,mode,impact,onCourse,yaw,steer,brake,throttle,handbrake,
        longitudinalAccel,lateralAccel,practice,tyres}=__coastState();
      const canvas=document.querySelector('#world');
      const still=capture&&!stillTaken&&
        (type==='drift'?Math.abs(driftAngle)>.39:brake>.9&&longitudinalAccel<-7);
      if(still)stillTaken=true;
      rows.push({time,s,lateral:track.project(position[0],position[2]).lateral,speed,driftAngle,yaw,
        impact,onCourse,mode,steer,brake,throttle,handbrake,manoeuvre,longitudinalAccel,lateralAccel,practice,tyres,
        source:capture&&i%2===1?canvas.toDataURL('image/jpeg',.95).split(',')[1]:null,
        still:still?canvas.toDataURL('image/png').split(',')[1]:null});
      if(mode==='finished')break;
    }
    return rows;
  };
  return section;
}"""


def run(browser, args):
    width, height = args.width, args.height
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=1) as context:
        context.add_init_script(CLOCK + ";localStorage.setItem('coast-gt-mute','1');")
        page = context.new_page()
        issues = []
        page.on("console", lambda msg: issues.append(msg.text) if msg.type == "error" else None)
        page.on("pageerror", lambda error: issues.append(str(error)))
        page.on("response", lambda response: issues.append(f"{response.status} {response.url}") if response.status >= 400 else None)
        case = dict(scene="regional", circuit="akina", car="f40", weather=args.weather, quality=args.quality)
        url = case_url(args.url, case) + ("&time=day" if args.time == "day" else "")
        page.goto(url, wait_until="domcontentloaded")
        page.wait_for_function("""()=>{
          advance(1);
          return window.__coastReady && __coastState().launchReady;
        }""", timeout=120000, polling=20)
        start = page.evaluate("__coastState()")
        verify_case(start, case)
        if args.time == "day":
            assert start["timeOfDay"] == "day"
        section = page.evaluate(KEY_DRIVER, {"type": args.type, "weather": args.weather})
        page.locator("#bendPreset").select_option(section["id"], force=True)
        page.locator("#practiceBtn").dispatch_event("click")
        page.wait_for_function("()=>{advance(1);return __coastState().mode==='drive' && __coastState().countdown===0}", polling=10)
        initial = page.evaluate("__coastState()")
        assert initial["practice"]["id"] == section["id"] and initial["speed"] < 1
        if args.view == "quarter":
            page.keyboard.down("v")
        output = args.output.with_suffix(".mp4")
        rows = []
        still = None
        cmd = ["ffmpeg", "-nostdin", "-hide_banner", "-v", "error", "-y", "-f", "mjpeg", "-framerate", "30", "-i", "pipe:0",
               "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "fast", "-crf", "18", "-movflags", "+faststart", str(output)]
        enc = subprocess.Popen(cmd, stdin=subprocess.PIPE) if args.video else None
        try:
            for _ in range(100):
                batch = page.evaluate("handlingFrames(12, " + str(args.video).lower() + ")")
                for row in batch:
                    if data := row.pop("source"):
                        enc.stdin.write(base64.b64decode(data))
                    if lossless := row.pop("still"):
                        args.output.with_suffix(".png").write_bytes(base64.b64decode(lossless))
                        still = {"time": row["time"], "station": row["s"], "speed": row["speed"], "driftAngle": row["driftAngle"]}
                rows.extend(batch)
                if rows[-1]["mode"] == "finished" or any(row["impact"] > .15 for row in batch):
                    break
        finally:
            if enc:
                enc.stdin.close()
                assert enc.wait() == 0
            if args.view == "quarter":
                page.keyboard.up("v")
        gpu = read_hardware_webgl(page)
        gpu["error"] = page.evaluate("document.querySelector('#world').getContext('webgl2').getError()")
        deg = 180 / 3.141592653589793
        peak = [max(sign * row["driftAngle"] for row in rows) * deg for sign in [1, -1]]
        report = {
            "type": args.type, "weather": args.weather, "timeOfDay": args.time, "view": args.view,
            "device": gpu, "browser": browser.version, "drawingBuffer": start["drawingBuffer"],
            "finished": rows[-1]["mode"] == "finished", "maxImpact": max(row["impact"] for row in rows),
            "maxLateralM": max(abs(row["lateral"]) for row in rows), "offCourseFrames": sum(not row["onCourse"] for row in rows),
            "peakAngle": peak, "peakKmh": max(row["speed"] for row in rows), "time": rows[-1]["time"],
            "peakBrakingMS2": min(row["longitudinalAccel"] for row in rows),
            "still": still,
            "signedCounterFrames": [
                sum(row["steer"] * sign > 0 and row["driftAngle"] * sign > .10 and not row["handbrake"] for row in rows)
                for sign in [1, -1]
            ], "errors": issues, "rows": rows
        }
        args.output.with_suffix(".json").write_text(json.dumps(report, ensure_ascii=False, indent=2))
        print(json.dumps({k: v for k, v in report.items() if k != "rows"}, ensure_ascii=False), flush=True)
        assert not issues and gpu["error"] == 0
        assert report["finished"] and report["maxImpact"] == 0 and report["offCourseFrames"] == 0
        if args.type == "drift":
            assert min(peak) > 8 and max(peak) < 32 and min(report["signedCounterFrames"]) >= 3
        else:
            assert max(peak) < 7 and report["peakBrakingMS2"] < -6


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8090")
    parser.add_argument("--chrome", default=os.environ.get("CHROME_BIN", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"))
    parser.add_argument("--type", choices=("grip", "drift"), default="drift")
    parser.add_argument("--weather", choices=("clear", "rain", "fog"), default="clear")
    parser.add_argument("--time", choices=("night", "day"), default="night")
    parser.add_argument("--view", choices=("chase", "quarter"), default="chase")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--video", action="store_true")
    parser.add_argument("--width", type=int, default=1280)
    parser.add_argument("--height", type=int, default=720)
    parser.add_argument("--quality", choices=("high", "low"), default="low")
    opts = parser.parse_args()
    with sync_playwright() as playwright:
        instance = playwright.chromium.launch(executable_path=opts.chrome, headless=True, args=["--enable-gpu", "--mute-audio"])
        try:
            run(instance, opts)
        finally:
            instance.close()
