#!/usr/bin/env python3
"""Record an unbroken, repeatable driving lap in hardware WebGL 2.

The fixed-step driver uses ordinary gamepad input. Video skips source frames
uniformly and plays faster than the drive. Use mesa-drive.py for timing.
"""
import argparse
import base64
import json
import os
import runpy
import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright

from local_case import REGIONAL_CARS, case_url, read_hardware_webgl, verify_case


HERE = Path(__file__).resolve().parent
CLOCK = runpy.run_path(str(HERE / "drive-replay.py"))["CLOCK"]
CARS = {**REGIONAL_CARS, "desert": "f40"}
TICK_HZ = 20
CAPTURE_EVERY = 3
VIDEO_HZ = 24
CAPTURE = """([count,marker,stepMs]) => {
    for (let i = 0; i < count; i++) {
        const q = __coastState();
        if (q.mode === 'finished') break;
        if (q.mode !== 'drive' || !q.onCourse || q.impact >= .05 ||
            q.postHits || q.telemetry.rail || q.telemetry.offroad) {
            throw Error('Drive interrupted at ' + q.s.toFixed(1) + ' m');
        }
        advance(1, stepMs);
    }
    const q = __coastState();
    if (!q.onCourse || q.impact >= .05 || q.postHits || q.telemetry.rail || q.telemetry.offroad) {
        throw Error('Contact at ' + q.s.toFixed(1) + ' m');
    }
    const canvas = document.querySelector('#world');
    const state = {mode:q.mode, time:q.time, s:q.s, speed:q.speed, camera:q.camera,
        checkpoint:q.checkpoint, position:q.position, cameraPosition:q.cameraPosition, buffer:q.drawingBuffer};
    const still = marker !== null && q.mode !== 'finished' && q.s >= marker
        ? canvas.toDataURL('image/png').split(',')[1] : null;
    return [state, canvas.toDataURL('image/jpeg', .92).split(',')[1], still];
}"""


def record(browser, args, route):
    case = dict(circuit=route, car=CARS[route], quality="high",
                weather=args.weather, scene="regional")
    if not args.classic and route != "akina":
        case["layout"] = "grand"
    url = case_url(args.url, case) + "&resolution=native"
    if route == "akina":
        url += "&time=" + args.akina_time
    dest = args.output / route
    dest.mkdir(parents=True, exist_ok=True)
    width, height = args.width, args.width * 9 // 16
    film = dest / "drive.mp4"
    working = dest / "drive-recording.mp4"
    report = dict(case=case, browser=browser.version, viewport=[width, height],
                  fixedInputHz=TICK_HZ, videoFps=VIDEO_HZ,
                  simulatedPlaybackRate=VIDEO_HZ * CAPTURE_EVERY / TICK_HZ,
                  controlledClock=True, frames=[], errors=[], warnings=[])
    errors = report["errors"]

    with browser.new_context(viewport={"width": width, "height": height},
                             device_scale_factor=1, locale="zh-CN") as context:
        context.add_init_script(CLOCK)
        context.add_init_script("""localStorage.setItem('coast-gt-mute','1');
                                  performance.setResourceTimingBufferSize(4000);""")
        page = context.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        def log(message):
            if message.type == "error":
                errors.append(message.text)
            elif message.type == "warning":
                report["warnings"].append(message.text)
        page.on("console", log)
        page.on("response", lambda response: errors.append(f"{response.status} {response.url}")
                if response.status >= 400 else None)
        page.on("requestfailed", lambda request: errors.append(f"{request.failure} {request.url}"))

        try:
            page.goto(url, wait_until="domcontentloaded")
            page.wait_for_function("()=>{advance(1);return !!window.__coastState?.().launchReady}",
                                   timeout=120000, polling=25)
            initial = page.evaluate("__coastState()")
            verify_case(initial, case)
            assert initial["layout"] == case.get("layout", "classic")
            assert initial["drawingBuffer"] == [width, height]
            report.update(renderer=read_hardware_webgl(page), distanceM=initial["trackLength"],
                          launchPhasesMs=initial["loading"])
            page.evaluate((HERE / "line-driver.js").read_text(),
                          dict(goalKmh=args.speed, feedback=args.feedback))
            page.locator("#startBtn").dispatch_event("click")
            step_ms = 1000 / TICK_HZ
            page.wait_for_function("ms=>{advance(1,ms);return __coastState().countdown===0}",
                                   arg=step_ms, timeout=15000, polling=5)
            encoder = ["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "mjpeg",
                       "-framerate", str(VIDEO_HZ), "-i", "pipe:0", "-an", "-c:v", "libx264",
                       "-preset", "veryfast", "-threads", "2", "-crf", "21",
                       "-maxrate", "14M", "-bufsize", "21M",
                       "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(working)]
            stations = iter(args.stations or [
                round(initial["trackLength"] * fraction) for fraction in (.12, .37, .62, .88)
            ])
            marker = next(stations, None)
            with subprocess.Popen(encoder, stdin=subprocess.PIPE) as process:
                for index in range(4200):
                    state, image, still = page.evaluate(CAPTURE, [CAPTURE_EVERY if index else 1, marker, step_ms])
                    if errors:
                        raise RuntimeError(errors[0])
                    if state["buffer"] != [width, height]:
                        raise RuntimeError("Drawing buffer changed during the fixed resolution run")
                    process.stdin.write(base64.b64decode(image))
                    state["videoTime"] = index / VIDEO_HZ
                    report["frames"].append(state)
                    if state["mode"] == "finished":
                        break
                    if still:
                        (dest / f"{marker:04d}.png").write_bytes(base64.b64decode(still))
                        state["still"] = f"{marker:04d}.png"
                        marker = next(stations, None)
                    if index and index % 300 == 0:
                        print(route, round(state["s"]), "m", flush=True)
                else:
                    raise RuntimeError("Lap did not finish within the recording budget")
                process.stdin.close()
                if process.wait():
                    raise RuntimeError("Could not encode the browser capture")
            end = page.evaluate("__coastState()")
            report.update(finishTimeS=end["time"], checkpoints=end["checkpoint"],
                          glError=page.evaluate("document.querySelector('#world').getContext('webgl2').getError()"),
                          assets=page.evaluate("""()=>performance.getEntriesByType('resource')
                            .map(entry=>new URL(entry.name).pathname)
                            .filter(path=>path.startsWith('/assets/')).sort()"""))
            assert end["mode"] == "finished" and end["lapProgress"] == 1
            assert end["checkpoint"] == end["checkpointTotal"] == 5
            assert marker is None and not report["glError"] and not errors
            working.replace(film)
            print(route, round(end["time"], 2), "s,",
                  len(report["frames"]), "frames,", f"{film.stat().st_size / 1e6:.1f} MB", flush=True)
        except Exception as error:
            errors.append(str(error))
            raise
        finally:
            working.unlink(missing_ok=True)
            (dest / "drive.json").write_text(json.dumps(report, ensure_ascii=False) + "\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--circuits", choices=CARS, nargs="+", default=list(CARS))
    parser.add_argument("--width", type=int, choices=(1280, 1920), default=1920)
    parser.add_argument("--weather", choices=("clear", "rain", "fog"), default="clear")
    parser.add_argument("--classic", action="store_true")
    parser.add_argument("--akina-time", choices=("day", "night"), default="day")
    parser.add_argument("--speed", type=int, default=134)
    parser.add_argument("--feedback", choices=("none", "yaw", "slip"), default="none")
    parser.add_argument("--stations", type=int, nargs="*", default=[])
    parser.add_argument("--chrome", default=os.environ.get(
        "CHROME_BIN", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"))
    args = parser.parse_args()
    if args.stations != sorted(set(args.stations)):
        parser.error("Stations must be sorted and unique")
    if args.stations and len(args.circuits) != 1:
        parser.error("Set stations for a single circuit")
    failures = []
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=args.chrome, headless=True,
                                      args=["--enable-gpu", "--mute-audio", "--disable-background-networking"])
        try:
            for route in args.circuits:
                try:
                    record(browser, args, route)
                except Exception as error:
                    print(route, "FAIL", str(error)[:400], flush=True)
                    failures.append(route)
        finally:
            browser.close()
    if failures:
        raise SystemExit("Failed circuits: " + ", ".join(failures))


if __name__ == "__main__":
    main()
