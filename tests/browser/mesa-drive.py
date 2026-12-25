#!/usr/bin/env python3
"""Measure Mesa or regional driving in a fresh local Chrome process, without video."""

import argparse
from collections import Counter
import json
import math
import os
from pathlib import Path
import platform
import statistics
import subprocess
import tempfile
import threading
import time
from playwright.sync_api import sync_playwright

from local_case import REGIONAL_CARS, case_url, read_hardware_webgl, verify_case


VIEWPORT = {"width": 1440, "height": 810}
CAMERAS = ("追车", "侧后跟拍", "低机位", "引擎盖")
TARGET_KMH = 146
RSS_PERIOD = 0.25
FRAME_COLUMNS = ("ms", "driveSec", "stationM", "kmh", "camera", "width", "height",
                 "renderScale", "pixelRatio", "shadows", "depthOptics", "onCourse", "impact")


DRIVE = """settings => new Promise((resolve, reject) => {
    const [seconds,cockpit]=Array.isArray(settings)?settings:[settings,false];
    const requestedAt = performance.now();
    const canvas = document.querySelector('#world');
    const frames = [];
    const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, {code}));
    let previous = null, began, segment = 0, previousTime = -1;
    function frame(now) {
        const q = __coastState();
        driveInput();
        if (q.mode !== 'drive' || now - requestedAt > Math.max(45000, seconds * 4000 + 15000)) {
            key('keyup', 'KeyV');
            reject(new Error(`Drive interrupted at ${q.time}s / ${q.s}m (${q.mode})`));
            return;
        }
        // A 30 Hz renderer still receives the panel's native rAF cadence.
        // Count only successive simulation frames submitted by the game.
        if (q.time > 0 && previousTime !== q.time) {
            previousTime = q.time;
            if (previous === null) began = now;
            else frames.push([now - previous, q.time, q.s, q.speed, q.camera,
                ...(q.drawingBuffer ?? [canvas.width, canvas.height]),
                q.renderScale, q.pixelRatio, q.shadows, q.depthOptics ?? null, q.onCourse, q.impact]);
            previous = now;
            const nextSegment = cockpit?0:Math.min(3, Math.floor(q.time / seconds * 4));
            while (segment < nextSegment) {
                segment++;
                if (segment === 1) key('keydown', 'KeyV');
                else {
                    if (segment === 2) key('keyup', 'KeyV');
                    key('keydown', 'KeyC');
                    key('keyup', 'KeyC');
                }
            }
            if (q.time >= seconds) {
                resolve({frames, startMs: began, endMs: now, timeOrigin: performance.timeOrigin, end: q});
                return;
            }
        }
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
})"""


def frame_stats(intervals):
    ordered = sorted(intervals)
    return {
        "count": len(ordered), "meanMs": statistics.fmean(ordered), "p50Ms": statistics.median(ordered),
        "p95Ms": ordered[round((len(ordered) - 1) * .95)],
        "p99Ms": ordered[round((len(ordered) - 1) * .99)],
        "maxMs": ordered[-1], "meanFps": 1000 * len(ordered) / sum(ordered),
    }


def chrome_tree_rss(root):
    # Read only numeric process data. Match descendants of our new Chrome PID.
    output = subprocess.check_output(["/bin/ps", "-axo", "pid=,ppid=,rss="], text=True)
    processes = {pid: (parent, rss) for pid, parent, rss in
                 (map(int, row.split()) for row in output.splitlines() if row.strip())}
    tree = {root} if root in processes else set()
    while True:
        children = {pid for pid, (parent, _) in processes.items() if parent in tree}
        if children <= tree:
            return {pid: processes[pid][1] for pid in tree}
        tree.update(children)


def sample_rss(root, stop, samples, errors):
    try:
        while not stop.is_set():
            rss = chrome_tree_rss(root)
            if not rss:
                return
            samples.append({"epochMs": time.time_ns() / 1_000_000, "rssKiB": rss})
            stop.wait(RSS_PERIOD)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        errors.append(str(error))


def chrome_endpoint(process, profile):
    active_port = profile / "DevToolsActivePort"
    deadline = time.monotonic() + 15
    while process.poll() is None and time.monotonic() < deadline:
        if active_port.exists():
            lines = active_port.read_text().splitlines()
            if len(lines) == 2:
                return f"ws://127.0.0.1:{lines[0]}{lines[1]}"
        time.sleep(.05)
    raise RuntimeError(f"Chrome DevTools startup failed (exit status {process.poll()})")


def memory_report(samples, gpu_pids, begin, end):
    def scope(rows):
        peak = max(rows, key=lambda row: sum(row["rssKiB"].values())) if rows else None
        return {
            "samples": len(rows),
            "peakTreeRssMiB": sum(peak["rssKiB"].values()) / 1024 if peak else None,
            "peakTreeProcesses": len(peak["rssKiB"]) if peak else None,
            "peakGpuRssMiB": max((sum(rss for pid, rss in row["rssKiB"].items() if pid in gpu_pids)
                                 for row in rows), default=0) / 1024 if rows and gpu_pids else None,
        }

    return {"method": "macOS ps RSS snapshots of the isolated Chrome root and descendants. "
                      "Shared resident pages may be counted in several processes. RSS is not VRAM "
                      "or total system memory pressure. Peaks are sampled lower bounds on RSS sums.",
            "periodMs": RSS_PERIOD * 1000, "gpuPidsFromCdp": sorted(gpu_pids),
            "launchThroughDrive": scope(samples), "drive": scope([row for row in samples
                                                                  if begin <= row["epochMs"] <= end]),
            "rawSamples": samples}


def measure(browser, url, seconds, case, legacy_high, viewport, dpr, audio=False, reload=False, cockpit=False):
    browser_cdp = browser.new_browser_cdp_session()
    context = browser.new_context(viewport=viewport, screen=viewport, device_scale_factor=dpr, locale="zh-CN")
    try:
        muted = '0' if audio else '1'
        context.add_init_script(f"localStorage.setItem('coast-gt-mute', '{muted}');"
                                "performance.setResourceTimingBufferSize(10000);")
        issues, warnings = [], []
        page = context.new_page()
        page.set_default_timeout(60_000)
        page.on("pageerror", lambda error: issues.append(str(error)))
        page.on("console", lambda msg: issues.append(msg.text) if msg.type == "error" else None)
        page.on("console", lambda msg: warnings.append(msg.text) if msg.type == "warning" else None)
        page.on("response", lambda response: issues.append(f"{response.status} {response.url}")
                if response.status >= 400 else None)
        page.on("requestfailed", lambda request: issues.append(f"{request.failure} {request.url}"))
        page.goto(url, wait_until="domcontentloaded")
        page.wait_for_function("window.__coastReady === true", polling=20)
        menu_ms = page.evaluate("performance.now()")
        page.wait_for_function("__coastState().launchReady && !document.querySelector('#startBtn').disabled",
                               polling=20)
        launch_ms = page.evaluate("performance.now()")
        warm_ms = None
        if reload:
            page.reload(wait_until="domcontentloaded")
            page.wait_for_function("window.__coastReady && __coastState().launchReady && !document.querySelector('#startBtn').disabled",polling=20)
            warm_ms = page.evaluate("performance.now()")
        initial = page.evaluate("__coastState()")
        observed = verify_case(initial, case, legacy_high)

        gl = read_hardware_webgl(page)
        # These synchronous queries are outside the timed driving loop.
        check = """() => {
            const g=document.querySelector('#world').getContext('webgl2');
            return {error:g.getError(), lost:g.isContextLost(),
                    fragmentUnits:g.getParameter(g.MAX_TEXTURE_IMAGE_UNITS),
                    gpuTimer:!!g.getExtension("EXT_disjoint_timer_query_webgl2"),
                    drawing:[g.drawingBufferWidth,g.drawingBufferHeight]};
        }"""
        gl["atLaunch"] = page.evaluate(check)
        before = browser_cdp.send("SystemInfo.getProcessInfo")["processInfo"]
        page.evaluate(Path(__file__).with_name("line-driver.js").read_text(), TARGET_KMH)
        page.locator("#startBtn").click()
        if cockpit:
            page.keyboard.press("b")
            page.wait_for_function("__coastState().cockpit?.driver")
        drive = page.evaluate(DRIVE, [seconds,cockpit])
        if cockpit:
            assert drive["end"]["cockpit"]["driver"]
            assert len(drive["end"]["wheels"])==4
        gl["atFinish"] = page.evaluate(check)
        for point in ("atLaunch", "atFinish"):
            if gl[point]["error"] or gl[point]["lost"]:
                issues.append(f"Invalid WebGL state {point} {gl[point]}")
        issues.extend(w for w in warnings if any(x in w.lower() for x in
                      ("shader error", "invalid_operation", "webgl error", "max_texture_image_units",
                       "trying to use", "context lost")))
        verify_case(drive["end"], case, legacy_high)
        after = browser_cdp.send("SystemInfo.getProcessInfo")["processInfo"]
        resources = page.evaluate("performance.getEntriesByType('resource').map(entry => entry.toJSON())")
        navigation = page.evaluate("performance.getEntriesByType('navigation')[0].toJSON()")
        heaps = page.evaluate("performance.memory ? {usedJSHeapSize: performance.memory.usedJSHeapSize, "
                              "totalJSHeapSize: performance.memory.totalJSHeapSize} : null")
        pids = {item["id"] for item in before + after if item["type"].lower() == "gpu"}
        return {"browser": browser.version, "gl": gl, "menuMs": menu_ms, "launchMs": launch_ms,
                "reloadMs":warm_ms, "withAudio":audio,
                "initial": initial, "observedCase": observed, "drive": drive,
                "resources": resources, "navigation": navigation,
                "endJsHeapBytes": heaps, "errors": list(issues), "warnings": warnings}, pids
    finally:
        context.close()


def run(args, url, case):
    viewport = {"width": 1512, "height": 982} if args.retina else VIEWPORT
    dpr = 2 if args.retina else 1
    with tempfile.TemporaryDirectory(prefix="coast-mesa-chrome-") as temp:
        profile = Path(temp)
        with (profile / "chrome.log").open("w+") as log:
            process = subprocess.Popen([
                args.chrome, "--headless=new", "--enable-gpu", "--mute-audio", "--no-first-run", "--no-default-browser-check",
                "--disable-background-networking", "--remote-debugging-port=0",
                f"--user-data-dir={profile}", "about:blank",
            ], stdout=log, stderr=log)
            samples, errors = [], []
            stop = threading.Event()
            sampler = threading.Thread(target=sample_rss, args=(process.pid, stop, samples, errors))
            sampler.start()
            try:
                with sync_playwright() as playwright:
                    browser = playwright.chromium.connect_over_cdp(chrome_endpoint(process, profile))
                    result, gpu_pids = measure(browser, url, args.seconds, case, args.legacy_high, viewport, dpr, args.audio, args.reload, args.cockpit)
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

    drive = result["drive"]
    frames = drive.pop("frames")
    if not frames:
        raise RuntimeError("Drive returned no frame intervals")
    by_camera = {camera: frame_stats([row[0] for row in frames if row[4] == camera])
                 for camera in (*CAMERAS,"驾驶舱") if any(row[4] == camera for row in frames)}
    quality_counts = Counter(tuple(row[5:11]) for row in frames)
    resources = result["resources"]
    result.update({
        "case": case,
        "platform": {"os": platform.platform(), "machine": platform.machine(),
                     "chip": subprocess.check_output(["/usr/sbin/sysctl", "-n", "machdep.cpu.brand_string"], text=True).strip(),
                     "physicalMemoryBytes": int(subprocess.check_output(["/usr/sbin/sysctl", "-n", "hw.memsize"], text=True))},
        "method": {"url": url, "viewport": viewport, "deviceScaleFactor": dpr, "freshChromeProfile": True,
                   "headless": True, "targetKmh": TARGET_KMH, "requestedDriveSeconds": args.seconds,
                   "legacyHigh": args.legacy_high,
                   "recordedVideo": False, "cameraScheduleFraction": {"驾驶舱":0} if args.cockpit else dict(zip(CAMERAS, (0, .25, .5, .75))),
                   "timing": "Native rAF intervals with a changed driving timestamp, timed-driving only. Same closed-loop pad controller. "
                             "Weather and simulated state can change pad values. Browser profile starts empty. "
                             "OS and driver caches may persist. Navigation-to-ready clocks are in milliseconds. "
                             "rAF includes browser scheduling, game code and rendering, without GPU pass timings."},
        "resourceSummary": {"count": len(resources), **{key: sum(entry[key] for entry in resources)
                            for key in ("transferSize", "encodedBodySize", "decodedBodySize")}},
        "frameColumns": FRAME_COLUMNS,
        "frames": frames,
        "frameTiming": frame_stats([row[0] for row in frames]),
        "frameTimingByCamera": by_camera,
        "drawingDistribution": [{"buffer": [width, height], "renderScale": scale, "pixelRatio": ratio,
                                 "shadows": shadows, "depthOptics": optics, "frames": count}
                                for (width, height, scale, ratio, shadows, optics), count in quality_counts.items()],
        "memory": memory_report(samples, gpu_pids, drive["timeOrigin"] + drive["startMs"],
                                drive["timeOrigin"] + drive["endMs"]),
        "memoryErrors": errors,
    })
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8090")
    parser.add_argument("--output", type=Path, required=True, help="Report directory or .json file")
    parser.add_argument("--quality", choices=("high", "low", "eco", "both"), required=True)
    parser.add_argument("--weather", choices=("clear", "rain", "fog", "both", "all"), required=True)
    parser.add_argument("--retina", choices=["dynamic","native"],
                        help="Single high-grade run at a 1512 by 982 CSS screen, DPR 2")
    parser.add_argument("--time", choices=("day","night"), help="Lighting on the Akina pass")
    parser.add_argument("--audio", action="store_true", help="Include the normal game audio graph in the drive")
    parser.add_argument("--reload", action="store_true", help="Also measure reload and use that navigation to drive")
    parser.add_argument("--fixed", choices=("1080p","1440p","2160p"), help="Fixed desktop render buffer")
    parser.add_argument("--ultra",action="store_true",help="Verify enhanced lighting, shadows and local probes")
    parser.add_argument("--grand", action="store_true", help="Measure the extended regional course")
    parser.add_argument("--seconds", type=float, default=22)
    routes = parser.add_mutually_exclusive_group()
    routes.add_argument("--circuit", help="Drive an ordinary course by catalog ID. Omit for Mesa.")
    routes.add_argument("--batch", choices=("regional","tour"),
                        help="Run the six regional courses, or all seven ordinary circuits, sequentially.")
    parser.add_argument("--car", help="Vehicle catalog ID. Omit for the course's standard fixture car.")
    parser.add_argument("--legacy-high", action="store_true",
                        help="Explicitly identify an old regional high build without scene/quality telemetry.")
    parser.add_argument("--cockpit",action="store_true",help="Stay in the driver seat with four independent contact patches")
    parser.add_argument("--chrome", default=os.environ.get(
        "CHROME_BIN", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"))
    args = parser.parse_args()
    if args.cockpit and (args.car not in ('f40','chiron') or args.batch):
        parser.error('Choose --car f40 or chiron and one route for cockpit runs')
    if not math.isfinite(args.seconds) or args.seconds <= 0:
        parser.error("--seconds must be positive and finite")
    if args.ultra and (args.quality!="high" or not (args.circuit or args.batch)):parser.error("--ultra requires regional high")
    if args.fixed and (args.retina or args.quality != "high"):
        parser.error("--fixed requires desktop high without --retina")
    if args.time and args.circuit!='akina':
        parser.error("--time requires --circuit akina")
    if platform.system() != "Darwin":
        parser.error("RSS collection uses macOS ps and sysctl")
    if args.retina and (args.quality != "high" or args.legacy_high or args.batch):
        parser.error("Retina comparison uses a high-quality case with a selectable resolution")
    scene = "regional" if args.circuit or args.batch else "mesa"
    if args.legacy_high and (scene != "regional" or args.quality != "high"):
        parser.error("--legacy-high requires a regional course and --quality high")
    circuits = list(REGIONAL_CARS) if args.batch else [args.circuit or "desert"]
    if args.batch == "tour":
        circuits.append("desert")
    if args.grand and args.batch:
        circuits.remove("akina")
    weathers = {"both": ("clear", "rain"), "all": ("clear", "rain", "fog")}.get(args.weather, (args.weather,))
    qualities = ("high", "low") if args.quality == "both" else (args.quality,)
    cases = [dict(scene=scene, circuit=circuit, car=args.car or REGIONAL_CARS.get(circuit, "f40"),
                  quality=quality, weather=weather)
             for circuit in circuits for weather in weathers for quality in qualities]
    if len(cases) > 1 and args.output.suffix == ".json":
        parser.error("Choose an output directory for multiple cases")
    if args.grand:
        for case in cases:
            case["layout"] = "grand"
    try:
        urls = [case_url(args.url, case) + ("&grip=wheel" if args.cockpit else "") + ("&lighting=ultra" if args.ultra else "") + ("&time="+args.time if args.time else "") + ("&resolution=native" if args.retina == "native" else "") + ("&resolution="+args.fixed if args.fixed else "") for case in cases]
    except ValueError as error:
        parser.error(str(error))

    failures = []
    for case, url in zip(cases, urls):
        tag = f"{case['quality']}-{case['weather']}" + ("-grand" if args.grand else "")
        if scene == "regional" or args.car:
            tag = f"{case['circuit']}-{case['car']}-{tag}"
        if args.time:
            tag += "-" + args.time
        if args.ultra:tag += "-ultra"
        if args.fixed:
            tag += "-" + args.fixed
        if args.retina:
            tag += "-" + args.retina
        try:
            report = run(args, url, case)
            state = report["drive"]["end"]
            if args.ultra:assert state["lighting"]=="ultra" and state["probeSize"]==256 and state["sunSize"]>=3072
            if args.fixed:
                height = int(args.fixed[:-1])
                expected = [height*16//9, height]
                assert all(report["gl"][p]["drawing"]==expected for p in ("atLaunch","atFinish"))
                assert all(d["buffer"]==expected for d in report["drawingDistribution"])
            if args.time and state.get('timeOfDay') != args.time:
                raise RuntimeError("Time of day mismatch")
            if args.audio and (state["muted"] or state.get("engineAudioStatus", "native-ready") != "native-ready"):
                raise RuntimeError("Drive did not enable the selected engine")
            if args.retina:
                state = report["initial"]
                assert state["resolution"] == ("fixed" if args.retina=="native" else "adaptive")
                if args.retina=="native":
                    assert state["drawingBuffer"] == [3024,1964] and state["depthOptics"]
                    assert all(d["buffer"] == [3024,1964] for d in report["drawingDistribution"])
        except Exception as error:
            if len(cases) == 1:
                raise
            failures.append(tag)
            print(f"{tag}: {error}", flush=True)
            continue
        output = args.output if args.output.suffix == ".json" else args.output / f"{tag}.json"
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False) + "\n")
        end = report["drive"]["end"]
        timing = report["frameTiming"]
        print(f"{tag}: {end['s']:.1f} m, {timing['meanMs']:.2f} ms mean, "
              f"p95 {timing['p95Ms']:.2f} ms, p99 {timing['p99Ms']:.2f} ms, "
              f"ready {report['launchMs']:.0f} ms. {output}", flush=True)
        if (report["errors"] or report["memoryErrors"] or set(report["frameTimingByCamera"]) != ({"驾驶舱"} if args.cockpit else set(CAMERAS))
                or not all(f[11] and f[12]<.05 for f in report["frames"])
                or end["telemetry"]["offroad"] or end["telemetry"]["rail"]
                or not report["memory"]["drive"]["samples"] or not report["memory"]["drive"]["peakGpuRssMiB"]):
            failures.append(tag)
    if failures:
        raise SystemExit(f"Incomplete measurement. Inspect the raw reports for {', '.join(failures)}.")


if __name__ == "__main__":
    main()
