#!/usr/bin/env python3
"""Capture repeatable regional driving stills from the actual WebGL 2 canvas."""

import argparse
import base64
import json
import os
from pathlib import Path
import runpy

from playwright.sync_api import sync_playwright

from local_case import REGIONAL_CARS, case_url, read_hardware_webgl, verify_case


HERE = Path(__file__).resolve().parent
VIEWPORT = {"width": 1440, "height": 810}
CAMERAS = {"chase": "追车", "quarter": "侧后跟拍", "low": "低机位", "hood": "引擎盖"}
TARGET_KMH = 112
STATE = "__coastState()"
ADVANCE_TO = """target => {
    for (let i = 0; i < 24; i++) {
        const q = __coastState();
        if (q.mode !== 'drive' || !q.onCourse || q.impact >= .05)
            throw Error(`Fixture left clean driving at ${q.s} m (${q.mode})`);
        if (q.s >= target) return true;
        advance(1);
    }
    return __coastState().s >= target;
}"""


def assert_clean(state):
    if (state["mode"] != "drive" or not state["onCourse"] or state["impact"] >= .05
            or state["telemetry"]["rail"] or state["telemetry"]["offroad"]):
        raise RuntimeError(f"Fixture left clean driving at {state['s']:.1f} m ({state['mode']})")


def capture(browser, args, clock, case, url, dest):
    viewport = {"width": 1920, "height": 1080} if args.native else VIEWPORT
    with browser.new_context(viewport=viewport, device_scale_factor=1, locale="zh-CN") as context:
        context.add_init_script(clock)
        context.add_init_script("localStorage.setItem('coast-gt-mute','1')")
        page = context.new_page()
        page.set_default_timeout(60_000)
        issues, shots, warnings = [], [], []
        page.on("pageerror", lambda error: issues.append(str(error)))
        page.on("console", lambda msg: issues.append(msg.text) if msg.type == "error" else None)
        page.on("console", lambda msg: warnings.append(msg.text) if msg.type == "warning" else None)
        page.on("response", lambda response: issues.append(f"{response.status} {response.url}")
                if response.status >= 400 else None)
        page.on("requestfailed", lambda req: issues.append(f"{req.failure} {req.url}"))
        page.goto(url, wait_until="domcontentloaded")
        page.wait_for_function("""() => {
            advance(1);
            return window.__coastReady && __coastState().launchReady && !document.querySelector('#startBtn').disabled;
        }""", polling=25, timeout=75_000)
        selected = page.evaluate(STATE)
        observed = verify_case(selected, case, args.legacy_high)
        if args.time and selected.get("timeOfDay") != args.time:
            raise RuntimeError("Akina did not select the requested time of day")
        if args.native and selected.get("resolution") != "fixed":
            raise RuntimeError("The native-resolution path did not launch")
        gl = read_hardware_webgl(page)
        page.evaluate((HERE / "line-driver.js").read_text(), TARGET_KMH)

        def shoot(view, label, advance):
            page.evaluate("count => advance(count)", advance)
            if view not in args.views:
                page.evaluate("advance(2)")
                return
            if issues:
                raise RuntimeError(issues[0])
            state, frame = page.evaluate("replayFrame()")
            current = page.evaluate(STATE)
            verify_case(current, case, args.legacy_high)
            assert_clean(current)
            if state["camera"] != CAMERAS[view] or state["speed"] <= 5 or state["renderScale"] != 1:
                raise RuntimeError(f"Unexpected view, speed or render multiplier at {label}: {state}")
            drawing_buffer = current.get("drawingBuffer") or page.evaluate(
                "() => {const c=document.querySelector('#world'); return [c.width,c.height]}")
            ext = "png" if args.lossless else "jpg"
            name = f"{label}-{view}.{ext}"
            payload = base64.b64decode(frame)
            if args.lossless and not payload.startswith(b"\x89PNG\r\n\x1a\n"):
                raise RuntimeError("PNG capture was requested but no PNG was returned")
            (dest / name).write_bytes(payload)
            shots.append(dict(state, file=name, view=view, mode=current["raceMode"], practice=current["practice"],
                              roadSurface=current["roadSurface"], cameraPosition=current["cameraPosition"],
                              cameraFov=current["cameraFov"], drawingBuffer=drawing_buffer,
                              depthOptics=current.get("depthOptics")))

        if any(view in args.views for view in ("chase", "quarter")):
            page.locator("#startBtn").dispatch_event("click")
            shoot("chase", "launch-approach", 258)
            page.keyboard.down("v")
            shoot("quarter", "launch-close", 78)
            page.keyboard.up("v")
            page.evaluate("advance(2)")
            assert_clean(page.evaluate(STATE))
            if any(view in args.views for view in ("low", "hood")):
                page.keyboard.press("Escape")
                page.locator("#pauseMenuBtn").dispatch_event("click")

        if any(view in args.views for view in ("low", "hood")):
            page.locator("#bendPreset").select_option(args.section, force=True)
            page.locator("#practiceBtn").dispatch_event("click")
            page.evaluate("advance(148)")
            state = page.evaluate(STATE)
            assert_clean(state)
            section = state["practice"]
            if state["raceMode"] != "practice" or section["id"] != args.section:
                raise RuntimeError(f"Practice {args.section} did not start")
            page.keyboard.press("c")
            shoot("low", "bend-approach", 28)
            if "hood" in args.views:
                midpoint = (section["start"] + section["end"]) / 2
                page.keyboard.press("c")
                for _ in range(60):
                    if page.evaluate(ADVANCE_TO, midpoint):
                        break
                else:
                    raise RuntimeError(f"Practice midpoint {midpoint:.1f} m was not reached")
                shoot("hood", "bend-close", 0)

        if issues:
            raise RuntimeError(issues[0])
        if {shot["view"] for shot in shots} != set(args.views):
            raise RuntimeError("The recorded view set did not match the requested views")
        report = {"case": case, "observedCase": observed, "url": url, "browser": browser.version, "gl": gl,
                  "viewport": viewport, "dpr": 1, "targetKmh": TARGET_KMH, "controlledClock": True,
                  "timeOfDay": selected.get("timeOfDay"), "nativeResolution": args.native,
                  "legacyHigh": args.legacy_high, "frames": shots, "errors": issues, "warnings": warnings,
                  "assets": page.evaluate("""() => performance.getEntriesByType('resource')
                       .map(item => new URL(item.name).pathname).filter(path=>path.startsWith('/assets/'))""")}
        (dest / "capture.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
        print(dest.name, ", ".join(f"{shot['view']}@{shot['s']:.1f}m" for shot in shots), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8090")
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--quality", choices=("high", "low"), default="high")
    parser.add_argument("--weather", choices=("clear", "rain", "fog", "both"), default="both")
    parser.add_argument("--circuit", help="One ordinary route ID. Omit for the six regional fixtures.")
    parser.add_argument("--car", help="Car ID. Omit for the route's standard fixture car.")
    parser.add_argument("--grand", action="store_true", help="Use the extended alignment for a region.")
    parser.add_argument("--section", choices=("coastal", "ridge", "hairpin"), default="hairpin")
    parser.add_argument("--views", nargs="+", choices=CAMERAS, default=list(CAMERAS))
    parser.add_argument("--lossless", action="store_true", help="Store the actual WebGL drawing buffer as lossless PNG.")
    parser.add_argument("--time", choices=("day", "night"), help="Akina time of day.")
    parser.add_argument("--native", action="store_true", help="Use a fixed 1920 × 1080 drawing buffer.")
    parser.add_argument("--legacy-high", action="store_true")
    parser.add_argument("--chrome", default=os.environ.get(
        "CHROME_BIN", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"))
    args = parser.parse_args()
    if args.legacy_high and args.quality != "high":
        parser.error("--legacy-high requires --quality high")
    if args.time and args.circuit != "akina":
        parser.error("--time requires --circuit akina")
    routes = (args.circuit,) if args.circuit else (
        [r for r in (*REGIONAL_CARS, "desert") if r != "akina"] if args.grand else REGIONAL_CARS)
    weathers = ("clear", "rain") if args.weather == "both" else (args.weather,)
    cases = [dict(scene="regional", circuit=route, car=args.car or REGIONAL_CARS.get(route, "f40"),
                  quality=args.quality, weather=weather) for route in routes for weather in weathers]
    if args.grand:
        for case in cases:
            case['layout'] = 'grand'
    try:
        urls = [case_url(args.url, case)
                + ("&time=" + args.time if args.time else "")
                + ("&resolution=native" if args.native else "")
                for case in cases]
    except ValueError as error:
        parser.error(str(error))
    clock = runpy.run_path(str(HERE / "drive-replay.py"))["CLOCK"]
    if args.lossless:
        clock = clock.replace("toDataURL('image/jpeg',0.95)", "toDataURL('image/png')")
    failures = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=args.chrome, headless=True, args=["--enable-gpu"])
        try:
            for case, url in zip(cases, urls):
                tag = "-".join(case[key] for key in ("circuit", "car", "quality", "weather"))
                if args.grand:
                    tag += "-grand"
                dest = args.output / tag
                try:
                    dest.mkdir(parents=True, exist_ok=True)
                    capture(browser, args, clock, case, url, dest)
                except Exception as error:
                    if len(cases) == 1:
                        raise
                    failures.append(tag)
                    print(f"{tag}: {error}", flush=True)
        finally:
            browser.close()
    if failures:
        raise SystemExit(f"Incomplete captures: {', '.join(failures)}")


if __name__ == "__main__":
    main()
