#!/usr/bin/env python3
"""Drive installed workshop builds on one production track with the same virtual pad."""
import argparse
import base64
import json
import os
from pathlib import Path
import runpy
import subprocess

from playwright.sync_api import sync_playwright

from local_case import case_url, read_hardware_webgl, verify_case

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CLOCK = runpy.run_path(str(HERE / "drive-replay.py"))["CLOCK"].replace(
    "toDataURL('image/jpeg',0.95)", "toDataURL('image/png')"
)
DRIVER = (HERE / "line-driver.js").read_text()
STATE = "__coastState()"
BUILDS = ("stock", "track", "drift")
PAD_INPUT = """
async () => {
  const [T,{createTrack}]=await Promise.all([import('three'),import('/src/world/track.mjs')]);
  const track=createTrack(T,null,{circuitId:'city'});
  const section=track.practiceSections.find(q=>q.id==='ridge');
  const input=window.driveInput;
  const pad=navigator.getGamepads()[0];
  const set=(i,value)=>Object.assign(pad.buttons[i],{value,pressed:value>.5});
  const sign=-Math.sign(Math.sin(track.sample(section.apex+19).yaw-track.sample(section.apex-21).yaw));
  window.testInput='launch';
  window.testKick=null;
  window.driveInput=()=>{
    const state=__coastState();
    if(window.testInput==='launch'||window.testInput==='stop'){
      pad.axes[0]=0;
      set(0,0);
      set(7,window.testInput==='launch'?1:0);
      set(6,window.testInput==='stop'?1:0);
      return;
    }
    input();
    set(0,0);
    if(window.testInput!=='slide'||state.s<section.apex-16)return;
    window.testKick??=state.time;
    const t=state.time-window.testKick;
    if(t<.18){
      pad.axes[0]=sign*(.13+.87*.58);
      set(0,1);
      set(7,.42);
      set(6,0);
    }else if(t<.35){
      pad.axes[0]=-sign*(.13+.87*.28);
      set(7,.39);
      set(6,0);
    }
  };
  return section;
}
"""
LAUNCH = """() => {
  window.testInput='launch';
  let prev=__coastState();
  for(let step=0;step<1100;step++){
    window.workshopSkip=prev.speed<98.75;
    advance(1,1000/120);
    const q=__coastState();
    if(q.speed>=100){
      const f=(100-prev.speed)/(q.speed-prev.speed);
      const png=document.querySelector('#world').toDataURL('image/png').split(',')[1];
      window.workshopSkip=true;
      return {s:q.s,time:prev.time+(q.time-prev.time)*f,actual:q.speed,z:q.position[2],png};
    }
    prev=q;
  }
  throw Error('Vehicle failed to reach 100 km/h');
}"""
STOP = """() => {
  window.testInput='stop';
  const start=__coastState();
  for(let step=0;step<900;step++){
    advance(1,1000/120);
    const now=__coastState();
    if(now.speed<.09)return {metres:now.position[2]-start.position[2],s:now.s,t:now.time-start.time};
  }
  throw Error('Vehicle failed to stop');
}"""
PRACTICE = """slide => {
  window.testInput=slide?'slide':'line';
  window.testKick=null;
  let entry=null,peak=0,peakAt=null,impact=0,offroad=0;
  for(let step=0;step<2400;step++){
    const now=__coastState();
    if(now.mode==='finished'){
      const p=now.practice;
      return {time:now.time,apexKmh:p.apexKmh,peakSlipDegrees:p.peakAngle,slipAfterKick:peak,peakAt,entry,impact,
       offroad,rank:p.result.status,result:p.result,practice:p.id,tire:now.workshop?.tires??'stock'};
    }
    if(now.countdown===0){
      impact=Math.max(impact,now.impact);
      offroad+=+!now.onCourse;
      if(window.testKick!==null){
        if(!entry)entry={speed:now.speed,s:now.s,t:now.time};
        if(now.time-window.testKick<=1.1){
          const slip=Math.abs(now.driftAngle)*180/Math.PI;
          if(slip>peak){peak=slip;peakAt={s:now.s,speed:now.speed,t:now.time};}
        }
      }
    }
    advance(1,1000/120);
  }
  throw Error('Practice run not finished at '+__coastState().s);
}"""


def encode_builds():
    script = """import {preset} from './src/workshop/build.mjs';
console.log(JSON.stringify(Object.fromEntries(['stock','track','drift'].map(name=>[name,preset(name)]))));
"""
    return json.loads(subprocess.check_output(["node", "--input-type=module", "-e", script], cwd=ROOT, text=True))


def collect(browser, args, car, variant, build):
    case = dict(scene="regional", circuit="city", car=car, weather="clear", quality=args.quality)
    output = args.output / f"{car}-{variant}"
    output.mkdir(exist_ok=True, parents=True)
    errors, warnings = [], []
    with browser.new_context(viewport={"width": 960, "height": 540}, device_scale_factor=1) as ctx:
        ctx.add_init_script(CLOCK)
        ctx.add_init_script("localStorage.setItem('coast-gt-mute','1')")
        if variant != "stock":
            book = json.dumps(dict(version=1, carId=car, current=build, saves=[]))
            ctx.add_init_script(f"localStorage.setItem({json.dumps('coast-gt-workshop-v1:' + car)}, {json.dumps(book)})")
        p = ctx.new_page()
        p.on("pageerror", lambda error: errors.append(str(error)))
        p.on("console", lambda m: (errors if m.type == "error" else warnings).append(m.text)
             if m.type in ("error", "warning") else None)
        p.on("response", lambda r: errors.append(f"{r.status} {r.url}") if r.status >= 400 else None)
        # Preserve every production input and physics tick. Avoid the expense
        # of submitting thousands of unused identical-rate draw calls.
        source = (ROOT / "src/app/main.mjs").read_text()
        sampled = source.replace("if(worldPaintAllowed&&", "if(!window.workshopSkip&&worldPaintAllowed&&")
        assert sampled != source
        p.route("**/src/app/main.mjs", lambda r: r.fulfill(status=200, content_type="text/javascript", body=sampled))
        p.goto(case_url(args.url, case) + "&resolution=native", wait_until="domcontentloaded")
        p.wait_for_function("()=>{advance(1);return window.__coastReady&&__coastState().launchReady}", polling=25, timeout=110_000)
        start = p.evaluate(STATE)
        verify_case(start, case)
        gl = read_hardware_webgl(p)
        equipped = start["workshop"]
        if variant == "stock":
            assert equipped is None
        else:
            assert equipped and equipped["tuned"] and equipped["tires"] == build["tires"], equipped
        estimate = p.evaluate("""async ([car,build])=>{
           const {estimate}=await import('/src/workshop/estimate.mjs');
           return await estimate(car,build);
        }""", [car, build])
        p.evaluate(DRIVER, 108)
        section = p.evaluate(PAD_INPUT)
        p.locator("#startBtn").dispatch_event("click")
        p.evaluate("window.workshopSkip=true")
        launch = p.evaluate(LAUNCH)
        (output / "launch-100.png").write_bytes(base64.b64decode(launch.pop("png")))
        brake = p.evaluate(STOP)
        launch_state = p.evaluate(STATE)
        assert not launch_state["telemetry"]["rail"] and not launch_state["telemetry"]["offroad"]
        p.keyboard.press("Escape")
        p.locator("#pauseMenuBtn").dispatch_event("click")

        def turn(slide):
            assert p.evaluate(STATE)["mode"] in ("menu", "finished")
            p.locator("#bendPreset").select_option("ridge", force=True)
            p.locator("#practiceBtn").dispatch_event("click")
            result = p.evaluate(PRACTICE, slide)
            assert result["practice"] == "ridge" and result["apexKmh"] > 10
            if not slide:
                assert result["rank"] != "unranked" and result["offroad"] == 0 and result["impact"] < .05, result
            return result

        timed = turn(False)
        p.keyboard.press("Escape")
        if p.evaluate(STATE)["mode"] == "paused":
            p.locator("#pauseMenuBtn").dispatch_event("click")
        else:
            p.locator("#soloBtn").dispatch_event("click")
        slide = turn(True)
        assert slide["entry"] and slide["slipAfterKick"] > 0, slide
        error = p.evaluate("document.querySelector('#world').getContext('webgl2').getError()")
        assert error == 0 and not errors, (error, errors)
        report = dict(case=case, variant=variant, equipped=equipped, estimate=estimate, launch=launch,
                      brake=brake, timed=timed, slide=slide, section=section, gl=gl,
                      browser=browser.version, errors=errors, warnings=warnings)
        (output / "drive.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
        print(car, variant, round(launch["time"], 3), round(brake["metres"], 2), round(timed["time"], 3),
              round(slide["slipAfterKick"], 2), slide["rank"], flush=True)
        return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:18308")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--cars", nargs="+", default=["f40", "gt3", "gtr"])
    parser.add_argument("--builds", nargs="+", choices=BUILDS, default=BUILDS)
    parser.add_argument("--quality", choices=["low", "high"], default="low")
    parser.add_argument("--chrome", default=os.environ.get(
        "CHROME_BIN", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"))
    args = parser.parse_args()
    builds = encode_builds()
    complete, failures = [], []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chrome, args=["--enable-gpu", "--mute-audio"])
        for car in args.cars:
            for variant in args.builds:
                try:
                    complete.append(collect(browser, args, car, variant, builds[variant]))
                except Exception as error:
                    failures.append(dict(car=car, variant=variant, error=str(error)))
                    print(car, variant, "FAILED", error, flush=True)
        browser.close()
    (args.output / "workshop-performance.json").write_text(json.dumps(dict(cases=complete, failures=failures),
                                                                        ensure_ascii=False, indent=2) + "\n")
    if failures:
        raise SystemExit("Workshop performance matrix incomplete")


if __name__ == "__main__":
    main()
