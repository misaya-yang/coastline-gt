#!/usr/bin/env python3
"""Measure continuous rendered laps with real Chrome time and hardware WebGL 2."""

import argparse
from collections import Counter
from hashlib import sha256
import json
import math
import os
from pathlib import Path
import platform
import runpy
from statistics import fmean, median
import subprocess
import tempfile
import threading

from playwright.sync_api import sync_playwright

from local_case import REGIONAL_CARS, case_url, read_hardware_webgl, verify_case

HERE = Path(__file__).resolve().parent
TARGET_MODULE = Path("src/render/targets.mjs")
WORKTREE_TARGETS = HERE.parents[1] / TARGET_MODULE
VIEWPORT = {"width": 1440, "height": 810}
FRAME_COLUMNS = ("wallMs", "nowMs", "lap", "raceSec", "stationM", "kmh", "onCourse", "impact",
                 "calls", "triangles", "textures", "geometries", "width", "height", "scale",
                 "cpuMs", "gpuMs")
STEP = "const frame=now=>step(now);"
DRAW_START = "   reflections?.update(visiblePose,renderScale);"
DRAW_END = "   drawAt=clock;"
FINISH = "if(event==='finish'){skills.bank();rankRacers();"

INIT = """options => {
    performance.setResourceTimingBufferSize(10000);
    localStorage.setItem('coast-gt-mute','1');
    const rows=[], laps=[], heap=[], tasks=[], queryQueue=[], conditions=[];
    const supported = PerformanceObserver.supportedEntryTypes;
    for (const type of ['longtask', 'long-animation-frame']) {
      if (!supported.includes(type)) continue;
      new PerformanceObserver(list => {
        for (const item of list.getEntries())
          tasks.push([type,item.startTime,item.duration,item.blockingDuration??null]);
      }).observe({type,buffered:true});
    }

    let gl, timer, query=null, disjoint=0, lastNow=null, firstNow=null, row=null, result=null;
    let resolve;
    const finished=new Promise(ok=>{resolve=ok;});
    const timerPeriod=8;
    function settleQueries(){
      if (!timer || !queryQueue.length) return;
      if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
        disjoint++;
        for (const [pending] of queryQueue) gl.deleteQuery(pending);
        queryQueue.length=0;
      }
      while (queryQueue.length && gl.getQueryParameter(queryQueue[0][0],gl.QUERY_RESULT_AVAILABLE)) {
        const [pending, frame]=queryQueue.shift();
        const ns=gl.getQueryParameter(pending,gl.QUERY_RESULT);
        if (ns>0) frame[16]=ns/1e6;
        gl.deleteQuery(pending);
      }
    }

    function save(now, reason) {
      if (result) return;
      result={firstNow,endNow:now,reason,laps,rows,heap,tasks,conditions,disjoint,
              timerSupported:!!timer,timerPeriod,performanceObserverTypes:supported,
              timeOrigin:performance.timeOrigin};
      resolve(result);
    }

    window.__endurance={
      finished,
      // Lap timing returns to zero at each finish. Keep camera inputs tied
      // to elapsed driving frames so the next cue survives a lap boundary.
      viewCue(target) {
        if (result) return 'done';
        return firstNow!==null && lastNow-firstNow>=target*1000 ? 'ready' : false;
      },
      arm(){setTimeout(()=>save(performance.now(),'deadline'),options.timeoutMs);},
      begin(renderer){
        if (result) return;
        if (!gl) {
          gl=renderer.getContext();
          timer=gl.getExtension('EXT_disjoint_timer_query_webgl2');
        }
        if (!timer || rows.length%timerPeriod!==0) return;
        settleQueries();
        if (queryQueue.length>=8) return;
        query=gl.createQuery();
        if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT,query);
      },
      draw(now,renderer,info,pose,seconds,scale) {
        if (result) return;
        if (firstNow===null) firstNow=now;
        const memory=renderer.info.memory;
        row=[lastNow===null?null:now-lastNow,now,laps.length+1,seconds,pose.s,
             Math.abs(pose.speed)*3.6,pose.onCourse,pose.impact,
             info.calls,info.triangles,memory.textures,memory.geometries,
             gl.drawingBufferWidth,gl.drawingBufferHeight,scale,null,null];
        rows.push(row);
        if (pose.weatherSeed && rows.length%15===1) {
          const {weatherTime,precipitation,roadFilm,puddles,wetness}=pose;
          conditions.push({now,weatherTime,precipitation,roadFilm,puddles,wetness});
        }
        lastNow=now;
        if (rows.length%30===1 && performance.memory) {
          const {usedJSHeapSize,totalJSHeapSize}=performance.memory;
          heap.push([now,usedJSHeapSize,totalJSHeapSize]);
        }
        if (query) {
          gl.endQuery(timer.TIME_ELAPSED_EXT);
          queryQueue.push([query,row]);
          query=null;
        }
      },
      frame(now,cpuMs){
        if (row) { row[15]=cpuMs; row=null; }
        if (result) { settleQueries(); return; }
        if (firstNow!==null && options.seconds && (now-firstNow)/1000>=options.seconds)
          save(now,'time');
      },
      lap(now,race,pose) {
        if (result) return false;
        laps.push({now,seconds:race.time,checkpoints:race.next,
                   stationM:pose.s,crossingKmh:Math.abs(pose.speed)*3.6});
        if (options.laps && laps.length>=options.laps) {
          save(now,'laps');
          return false;
        }
        return true;
      }
    };
}"""

GL_CHECK = """() => {
    const gl=document.querySelector('#world').getContext('webgl2');
    return {error:gl.getError(),lost:gl.isContextLost(),
            gpuTimer:!!gl.getExtension('EXT_disjoint_timer_query_webgl2'),
            buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight]};
}"""


def instrument(source):
    replacements = {
        STEP: """const frame=now=>{
 window.driveInput?.();
 const started=performance.now();
 step(now);
 window.__endurance.frame(now,performance.now()-started);
};""",
        DRAW_START: """   const timedDraw=mode==='drive'&&countdown===0;
   if(timedDraw)window.__endurance.begin(renderer);
""" + DRAW_START,
        DRAW_END: """   if(timedDraw)window.__endurance.draw(now,renderer,optics?.stats??renderer.info.render,
      state,race.state.time,renderScale);
""" + DRAW_END,
        FINISH: """if(event==='finish'&&raceMode==='solo'&&window.__endurance.lap(now,race.state,state)){
     race.reset(wrap(state.s,track.length));sectors.reset();continue;
    }
    """ + FINISH,
    }
    for original, replacement in replacements.items():
        if source.count(original) != 1:
            raise ValueError(f"Endurance hook must match exactly once: {original}")
        source = source.replace(original,replacement,1)
    return source


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n")


def gl_failures(errors, warnings, health):
    markers = ("shader error", "invalid_operation", "webgl error", "max_texture_image_units",
               "invalid framebuffer", "context lost")
    return [*dict.fromkeys(errors),
            *(msg for msg in dict.fromkeys(warnings) if any(word in msg.lower() for word in markers)),
            *(f"Invalid GL at {phase}: {value}" for phase,value in health.items()
              if value["error"] or value["lost"])]


def counters(values):
    ordered = sorted(values)
    return {"min":ordered[0],"p50":median(ordered),
            "p95":ordered[round((len(ordered)-1)*.95)],"max":ordered[-1]}


def display(args):
    if args.mobile:
        return {"width": 844, "height": 390}, 2
    if args.width:
        return {"width": args.width, "height": round(args.width*9/16)}, 1
    return VIEWPORT, 1


def capture(browser, args, url, case):
    browser_cdp = browser.new_browser_cdp_session()
    viewport, dpr = display(args)
    with browser.new_context(viewport=viewport, screen=viewport, device_scale_factor=dpr,
                             is_mobile=args.mobile, has_touch=args.mobile,
                             locale="zh-CN", service_workers="block") as context:
        options = dict(laps=args.laps, seconds=args.seconds, timeoutMs=args.deadline * 1000)
        context.add_init_script(f"({INIT})({json.dumps(options)})")
        page = context.new_page()
        page.set_default_timeout(90000)
        errors, warnings, instrumentation = [], [], {}
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("console", lambda msg: (errors if msg.type == "error" else warnings).append(msg.text)
                if msg.type in ("error", "warning") else None)
        page.on("response", lambda r: errors.append(f"{r.status} {r.url}") if r.status >= 400 else None)
        page.on("requestfailed", lambda r: errors.append(f"{r.failure} {r.url}"))
        page.on("websocket", lambda s: errors.append(f"Unexpected websocket: {s.url}"))
        page_cdp = context.new_cdp_session(page)
        page_cdp.send("Performance.enable")

        def replace(route):
            response = route.fetch()
            source = response.text()
            instrumentation["originalMainSha256"] = sha256(source.encode()).hexdigest()
            try:
                modified = instrument(source)
                if args.grid_m is not None:
                    marker = "modeGeneration++;selectRace(next);hardReset();tour.start();"
                    if modified.count(marker) != 1:
                        raise ValueError("Missing start-grid hook")
                    grid = f"vehicle.reset({args.grid_m});race.reset({args.grid_m});props.reset(state);"
                    modified = modified.replace(marker, marker.replace("tour.start();",
                        grid+"resetVisual();car.update(state,0);tour.start();"))
                    instrumentation["stationaryGridM"] = args.grid_m
            except ValueError as error:
                errors.append(str(error))
                route.abort()
                return
            route.fulfill(response=response, body=modified)

        page.route("**/src/app/main.mjs", replace)
        if args.isolate_clock:
            replacement = args.isolate_clock.read_bytes()

            def replace_clock(route):
                response = route.fetch()
                original = response.body()
                instrumentation["clockIsolation"] = {
                    "module": str(TARGET_MODULE),
                    "originalSha256": sha256(original).hexdigest(),
                    "replacementSha256": sha256(replacement).hexdigest(),
                }
                if not response.ok or original == replacement:
                    reason = "identical to frozen module" if response.ok else f"HTTP {response.status}"
                    errors.append(f"Clock isolation failed: {reason}")
                    route.fulfill(response=response)
                    return
                route.fulfill(response=response, body=replacement)

            page.route(f"**/{TARGET_MODULE}", replace_clock)
        page.goto(url, wait_until="domcontentloaded")
        page.wait_for_function("window.__coastReady === true", polling=25)
        menu_ms = page.evaluate("performance.now()")
        page.wait_for_function(
            "__coastState().launchReady && !document.querySelector('#startBtn').disabled", polling=25
        )
        launch_ms = page.evaluate("performance.now()")
        initial = page.evaluate("__coastState()")
        verify_case(initial, case)
        if args.grid_m is not None and args.grid_m >= initial["trackLength"]:
            raise ValueError("Test grid is outside the track")
        if args.forecast and initial.get("weatherSeed") != args.forecast:
            raise RuntimeError("Wrong forecast number")
        if "originalMainSha256" not in instrumentation:
            raise RuntimeError("Did not intercept the intended game entry")
        if args.isolate_clock and "clockIsolation" not in instrumentation:
            raise RuntimeError(f"Did not intercept {TARGET_MODULE}")
        hardware = read_hardware_webgl(page)
        health = {"launch":page.evaluate(GL_CHECK)}
        issues = gl_failures(errors,warnings,health)
        report = {"case":case,"url":url,"browser":browser.version,"hardware":hardware,
                  "shaderHealth":health,"menuMs":menu_ms,"launchMs":launch_ms,"initial":initial,
                  "instrumentation":instrumentation,"errors":issues,"warnings":warnings}
        if args.preflight or issues:
            return report

        page.evaluate((HERE / "line-driver.js").read_text(),dict(goalKmh=args.speed,feedback=args.feedback))
        initial_processes = browser_cdp.send("SystemInfo.getProcessInfo")["processInfo"]
        initial_cpu = page_cdp.send("Performance.getMetrics")["metrics"]
        page.evaluate("window.__endurance.arm()")
        start = page.locator("#startBtn")
        if args.mobile:
            start.tap()
        else:
            start.click()
        if args.sound or args.views:
            page.wait_for_function("__coastState().mode==='drive' && __coastState().countdown===0")
        if args.sound and page.evaluate("__coastState().muted"):
            page.keyboard.press("m")
        report["viewChanges"] = []
        for i, key in enumerate(args.views):
            cue = page.wait_for_function("target=>window.__endurance.viewCue(target)",
                                         arg=(i+1)*args.interval, timeout=(args.deadline+2)*1000)
            if cue.json_value() == "done":
                break
            at = page.evaluate("performance.now()")
            page.keyboard.press(key)
            page.wait_for_timeout(380)
            state = page.evaluate("__coastState()")
            report["viewChanges"].append(dict(atMs=at,key=key,camera=state["camera"],
                car=state["carModel"],speed=state["speed"],buffer=state["drawingBuffer"],
                sound=state["engineAudioStatus"],muted=state["muted"],memory=state["gpuMemory"]))
        drive = page.evaluate("window.__endurance.finished")
        end = page.evaluate("__coastState()")
        verify_case(end,case)
        if end["mode"]=="drive":
            page.keyboard.press("Escape")
        health["finish"] = page.evaluate(GL_CHECK)
        after_processes = browser_cdp.send("SystemInfo.getProcessInfo")["processInfo"]
        report.update(
            errors=gl_failures(errors,warnings,health),drive=drive,end=end,
            cpuCdpBefore=initial_cpu,cpuCdpAfter=page_cdp.send("Performance.getMetrics")["metrics"],
            processesBefore=initial_processes,processesAfter=after_processes,
            resources=page.evaluate("performance.getEntriesByType('resource').map(e=>e.toJSON())"),
            navigation=page.evaluate("performance.getEntriesByType('navigation')[0].toJSON()"),
        )
        return report


def statistics(report, args, mesa, rss_rows, rss_errors):
    drive = report["drive"]
    rows = drive["rows"]
    if len(rows) < 2:
        report["errors"].append("Insufficient rendered frame samples")
        return report
    if drive["reason"]=="deadline":
        report["errors"].append("Requested drive did not finish before the real-time deadline")
    first_now,end_now = drive["firstNow"],drive["endNow"]
    wall = [row[0] for row in rows if row[0] is not None]
    worst = sorted(wall,reverse=True)[:math.ceil(len(wall)*.01)]
    buffer_counts = Counter((row[12],row[13],row[14]) for row in rows)
    heap = drive["heap"]
    gpu = [row[16] for row in rows if row[16] is not None]
    gpu_pids = {p["id"] for p in report["processesBefore"]+report["processesAfter"] if p["type"]=="GPU"}
    # Some CDP versions use the lowercase GPU process label.
    if not gpu_pids:
        gpu_pids = {p["id"] for p in report["processesAfter"] if p["type"].lower()=="gpu"}
    started = {p["id"]:p["cpuTime"] for p in report["processesBefore"]}
    active_tasks = [task for task in drive["tasks"] if first_now <= task[1] <= end_now]
    long_task_counts = Counter(task[0] for task in active_tasks)
    reports = report["resources"]
    viewport, dpr = display(args)
    report.update(
        method={"frameColumns":FRAME_COLUMNS,"viewport":viewport,
                "dpr":dpr,"targetKmh":args.speed,
                "emulatedTouch":args.mobile,"feedback":args.feedback,"audioEnabled":args.sound,
                "laps":args.laps,"seconds":args.seconds,"hardwareOnly":True,"coldBrowserProfile":True,
                "clock":"Real rAF timestamps between submitted driving frames, excluding countdown.",
                "cpu":"Elapsed performance.now within the game frame, including the measurement hooks.",
                "gpu":"EXT_disjoint_timer_query_webgl2 around every eighth submitted frame, including reflections.",
                "lapContinuation":"On an actual finish event before final lap, reset only race timing and sector counters. Vehicle motion and scene persist.",
                "rss":"Resident sizes sampled for the Chrome process tree; shared pages can be counted repeatedly.",
                "gcProxy":"JS heap drops of at least 1 MiB between periodic samples; not measured GC pauses."},
        frameTiming={**mesa["frame_stats"](wall),"slowest1PercentFps":1000/fmean(worst),
                     "over40Ms":sum(ms>40 for ms in wall),"over50Ms":sum(ms>50 for ms in wall)},
        lapsTiming={str(number):mesa["frame_stats"](intervals) for number in range(1,len(drive["laps"])+2)
                    if (intervals:=[row[0] for row in rows if row[0] is not None and row[2]==number])},
        cpuElapsedMs=mesa["frame_stats"]([r[15] for r in rows if r[15] is not None]),
        gpuElapsedMs=mesa["frame_stats"](gpu) if gpu else None,
        gpuQueriesValid=len(gpu),
        processCpuSeconds=[{"type":p["type"],"pid":p["id"],
                            "delta":p["cpuTime"]-started.get(p["id"],0)}
                           for p in report["processesAfter"]],
        memory=mesa["memory_report"](rss_rows,gpu_pids,drive["timeOrigin"]+first_now,
                                     drive["timeOrigin"]+end_now),
        memoryErrors=rss_errors,
        drawingBuffers=[{"width":w,"height":h,"scale":s,"frames":n}
                        for (w,h,s),n in buffer_counts.most_common()],
        sceneCounters={name:counters(values) for index,name in
                       [(8,"drawCalls"),(9,"triangles"),(10,"textures"),(11,"geometries")]
                       if (values:=[r[index] for r in rows if r[index] is not None])},
        heap={"samples":len(heap),"peakUsedBytes":max((r[1] for r in heap),default=None),
              "dropsOver1MiB":sum(a[1]-b[1]>=1048576 for a,b in zip(heap,heap[1:]))},
        scheduling={"counts":dict(long_task_counts),"rows":active_tasks},
        resourceSummary={"count":len(reports),"transferBytes":sum(r["transferSize"] for r in reports),
                         "lastFinishMs":max((r["responseEnd"] for r in reports),default=None),
                         "slowest":sorted(reports,key=lambda r:r["duration"],reverse=True)[:10]},
        distanceEvidence={"trackLengthM":report["initial"]["trackLength"],
                          "lastStationM":report["end"]["s"],"offCourseFrames":sum(not r[6] for r in rows),
                          "impactFrames":sum(r[7]>=.05 for r in rows)},
    )
    return report


def run(args, url, case):
    mesa = runpy.run_path(str(HERE / "mesa-drive.py"))
    with tempfile.TemporaryDirectory(prefix="coast-endurance-") as temp:
        profile=Path(temp)
        with (profile/"chrome.log").open("w+") as log:
            process = subprocess.Popen([
                args.chrome,"--headless=new","--enable-gpu","--no-first-run","--no-default-browser-check",
                "--disable-background-networking","--enable-precise-memory-info","--remote-debugging-port=0",
                f"--user-data-dir={profile}","about:blank",
            ],stdout=log,stderr=log)
            rss_rows,rss_errors=[],[]
            stop=threading.Event()
            sampler=threading.Thread(target=mesa["sample_rss"],args=(process.pid,stop,rss_rows,rss_errors))
            sampler.start()
            try:
                with sync_playwright() as playwright:
                    browser=playwright.chromium.connect_over_cdp(mesa["chrome_endpoint"](process,profile))
                    report=capture(browser,args,url,case)
                    stop.set()
                    sampler.join()
                    browser.close()
            finally:
                stop.set()
                sampler.join()
                if process.poll() is None:
                    process.terminate()
                    try:
                        process.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        process.kill()
                        process.wait()
    report["platform"] = {"os":platform.platform(),"machine":platform.machine(),
                          "chip":subprocess.check_output(
                              ["/usr/sbin/sysctl","-n","machdep.cpu.brand_string"],text=True).strip()}
    if "drive" in report:
        statistics(report,args,mesa,rss_rows,rss_errors)
    return report


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url",default="http://127.0.0.1:18311")
    parser.add_argument("--output",required=True,type=Path)
    parser.add_argument("--chrome",default=os.environ.get(
        "CHROME_BIN","/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"))
    cars={**REGIONAL_CARS,"desert":"f40","yunling":"r8"}  # exclude the optional presentation scene
    parser.add_argument("--circuit",default="city",choices=cars)
    parser.add_argument("--car")
    parser.add_argument("--weather",default="clear",choices=("clear","rain","fog","dynamic"))
    parser.add_argument("--width",type=int,choices=(1280,1440,1920,2560,3840))
    parser.add_argument("--forecast",type=int,choices=range(1,10),help="repeatable dynamic weather number")
    parser.add_argument("--mobile", action="store_true",help="844 x 390 CSS, DPR 2, emulated touch on the host GPU")
    parser.add_argument("--native", action="store_true",help="request the selected internal size on high quality")
    parser.add_argument("--sound",action="store_true",help="exercise the production WebAudio graph")
    parser.add_argument("--feedback",choices=("yaw","off"), default="off")
    parser.add_argument("--views",default="",help="ordered sequence of in-game view shortcuts, e.g. bcccb")
    parser.add_argument("--interval",type=float,default=2.3,help="driving seconds between view shortcuts")
    parser.add_argument("--quality",default="eco",choices=("eco","low","standard","high"))
    parser.add_argument("--layout",default="classic",choices=("classic","grand"))
    window=parser.add_mutually_exclusive_group()
    window.add_argument("--laps",type=int)
    window.add_argument("--seconds",type=float)
    parser.add_argument("--speed",type=float,default=117)
    parser.add_argument("--grid-m",type=int,help="For a timed window only: start from rest at a specified main-road station")
    parser.add_argument("--deadline",type=int,default=360,help="real seconds after clicking Start")
    parser.add_argument("--preflight",action="store_true",help="check shader compile at launch and exit")
    parser.add_argument(
        "--isolate-clock", nargs="?", type=Path, const=WORKTREE_TARGETS, metavar="MODULE",
        help="replace only the served targets.mjs with this file (default: working tree source)",
    )
    args=parser.parse_args()
    if args.grid_m is not None and (args.grid_m < 0 or args.seconds is None or args.preflight):
        parser.error("--grid-m needs a nonnegative station and --seconds, without --preflight")
    if args.laps is None and args.seconds is None:
        args.laps=2
    duration = args.laps if args.laps is not None else args.seconds
    if not all(math.isfinite(n) and n>0 for n in (duration,args.speed,args.deadline)):
        parser.error("Duration, speed and deadline must be positive")
    case={"scene":"regional","circuit":args.circuit,"layout":args.layout,
          "car":args.car or cars[args.circuit],"weather":args.weather,"quality":args.quality}
    url=case_url(args.url,case)
    if args.forecast:
        if args.weather != "dynamic":
            parser.error("A forecast requires dynamic weather")
        url+=f"&forecast={args.forecast}"
    if args.mobile and args.width:
        parser.error("--mobile has its own viewport")
    if args.native:
        if args.mobile or args.quality != "high":
            parser.error("Use native internal resolution on desktop high")
        url+="&resolution=native"
    if not math.isfinite(args.interval) or args.interval<=0 or not args.views.isalpha() and args.views:
        parser.error("Invalid view sequence")
    if args.seconds and args.interval*len(args.views)+.6>=args.seconds and args.views:
        parser.error("Leave enough time to observe the last view switch")
    args.output.parent.mkdir(parents=True,exist_ok=True)
    report=run(args,url,case)
    write_json(args.output,report)
    if report["errors"] or report.get("memoryErrors"):
        raise SystemExit(f"Measurement errors; see {args.output}")
    if args.preflight:
        print(f"{report['hardware']['renderer']}, GL {report['shaderHealth']['launch']['error']}; {args.output}")
        return
    frame=report["frameTiming"]
    print(f"{case['circuit']} {case['weather']}: {len(report['drive']['laps'])} laps, "
          f"{frame['meanFps']:.2f} fps, P95 {frame['p95Ms']:.2f} ms, "
          f"P99 {frame['p99Ms']:.2f} ms; {args.output}")
    if report["distanceEvidence"]["offCourseFrames"] or report["distanceEvidence"]["impactFrames"]:
        raise SystemExit(f"Driver left a clean line; timing preserved in {args.output}")


if __name__=="__main__":
    main()
