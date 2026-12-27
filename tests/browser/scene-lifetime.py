#!/usr/bin/env python3
"""Measure the real drive/menu/garage cycle in one fresh hardware Chrome tab."""

import argparse
from hashlib import sha256
import json
from pathlib import Path
from statistics import mean
import subprocess
from time import perf_counter
from urllib.parse import urlencode, urlsplit

from playwright.sync_api import expect, sync_playwright

from local_case import read_hardware_webgl


CASES = (("forest", "gt3"), ("desert", "f40"))
LOG = "coastline-qa-lifetime"
READY = """([circuit, car]) => {
 const state=window.__coastState?.();
 return state?.launchReady && state.circuitId===circuit && state.carModel===car &&
        state.mode==='menu' && state.quality==='high' && state.weather==='clear' &&
        !document.querySelector('#startBtn').disabled;
}"""

# This session-only log survives navigation and does not retain any scene objects.
LIFECYCLE = """key => {
 const identity=performance.timeOrigin;
 function note(type, details={}) {
  const log=JSON.parse(sessionStorage.getItem(key)??'[]');
  log.push({type, identity, path:location.pathname+location.search, at:performance.now(), ...details});
  sessionStorage.setItem(key,JSON.stringify(log.slice(-600)));
 }
 window.__lifetimeNote=note;
 for(const type of ['pageshow','pagehide']) addEventListener(type,e=>note(type,{persisted:e.persisted}));
 for(const type of ['webglcontextlost','webglcontextrestored'])
  document.addEventListener(type,e=>note(type,{target:e.target.id}),true);
}"""

# The hook is inserted after normal page event registration on both versions.
# renderer.info counts geometry and textures. It does not report VRAM bytes.
PROBE = """
 const lifetimeCanvas=renderer.domElement;
 const lifetimeGL=renderer.getContext();
 function lifetimeRead(){
  const {memory,programs,render}=renderer.info;
  return {geometries:memory.geometries,textures:memory.textures,programs:programs?.length??0,
   calls:render.calls,triangles:render.triangles,buffer:[lifetimeCanvas.width,lifetimeCanvas.height],
   lost:lifetimeGL.isContextLost()};
 }
 window.__sceneLifetime={
  read:lifetimeRead,
  lose(){
   const extension=lifetimeGL.getExtension('WEBGL_lose_context');
   if(!extension)throw Error('WEBGL_lose_context is unavailable');
   lifetimeCanvas.addEventListener('webglcontextlost',()=>setTimeout(()=>extension.restoreContext(),450),{once:true});
   extension.loseContext();
  }
 };
 addEventListener('pagehide',e=>window.__lifetimeNote('renderer-pagehide',{persisted:e.persisted,renderer:lifetimeRead()}));
"""

ANCHORS = (
    ("main", None),
    ("garage", "  await showCar();"),
)

FRAME_TIMES = """count=>new Promise(resolve=>{
 const timestamps=[];
 function frame(time){
  timestamps.push(time);
  if(timestamps.length<count+1){requestAnimationFrame(frame);return;}
  resolve(timestamps.slice(1).map((value,i)=>value-timestamps[i]));
 }
 requestAnimationFrame(frame);
})"""


def inject(context, sources):
    context.add_init_script(f"({LIFECYCLE})({json.dumps(LOG)})")

    def handler(module, marker):
        def deliver(route):
            response = route.fetch()
            source = response.text()
            if response.status != 200 or (marker and source.count(marker) != 1):
                route.abort()
                raise RuntimeError(f"Scene probe failed to find its insertion point in {route.request.url}")
            digest = sha256(source.encode("utf-8")).hexdigest()
            sources[module] = sorted(set([*sources.get(module, []), digest]))
            body = source.replace(marker, PROBE + "\n" + marker, 1) if marker else source + PROBE
            route.fulfill(status=200, content_type="text/javascript; charset=utf-8", body=body)
        return deliver

    for module, anchor in ANCHORS:
        context.route(f"**/src/app/{module}.mjs", handler(module, anchor))


def rss(browser_cdp):
    processes = browser_cdp.send("SystemInfo.getProcessInfo")["processInfo"]
    pids = ",".join(str(process["id"]) for process in processes)
    sample = subprocess.run(["ps", "-o", "pid=,rss=", "-p", pids],
                            text=True, capture_output=True, check=True)
    resident = {int(pid): int(memory) * 1024
                for pid, memory in (line.split() for line in sample.stdout.splitlines())}
    return [{"pid": process["id"], "type": process["type"], "rssBytes": resident.get(process["id"])}
            for process in processes]


def snapshot(page, cdp, browser_cdp):
    cdp.send("HeapProfiler.collectGarbage")
    history = cdp.send("Page.getNavigationHistory")
    return {
        "heap": cdp.send("Runtime.getHeapUsage"),
        "dom": cdp.send("Memory.getDOMCounters"),
        "renderer": page.evaluate("__sceneLifetime.read()"),
        "processes": rss(browser_cdp),
        "document": page.evaluate("performance.timeOrigin"),
        "history": {"entries": len(history["entries"]), "currentIndex": history["currentIndex"]},
    }


def ready_track(page, subject):
    page.wait_for_function(READY, arg=subject, timeout=90000)
    page.wait_for_function("window.__sceneLifetime?.read().geometries>0", timeout=15000)


def ready_garage(page, model):
    expect(page.locator("#garage-stage")).to_have_attribute("data-model", model, timeout=60000)
    expect(page.locator("#garage-stage")).to_have_attribute("data-light", "ready", timeout=30000)
    expect(page.locator("#garage-workshop")).to_be_enabled()
    page.wait_for_function("window.__sceneLifetime?.read().geometries>0", timeout=15000)


def percentile(values, fraction):
    points = sorted(values)
    at = (len(points) - 1) * fraction
    index = int(at)
    return points[index] + (points[min(index + 1, len(points) - 1)] - points[index]) * (at - index)


def drive(page, frames):
    page.locator("#startBtn").click()
    page.keyboard.down("w")
    try:
        page.wait_for_function("__coastState().countdown===0 && __coastState().speed>9", timeout=22000)
        samples = page.evaluate(FRAME_TIMES, frames)
    finally:
        page.keyboard.up("w")
    assert page.evaluate("__coastState().mode==='drive' && __coastState().onCourse")
    page.keyboard.press("Escape")
    expect(page.locator("#pauseMenuBtn")).to_be_visible()
    page.locator("#pauseMenuBtn").click()
    page.wait_for_function("__coastState().mode==='menu'")
    return {"samplesMs": samples, "meanMs": mean(samples), "p50Ms": percentile(samples, .50),
            "p95Ms": percentile(samples, .95),
            "p99Ms": percentile(samples, .99), "maxMs": max(samples)}


def transfer(page, model, next_subject):
    garage_start = perf_counter()
    # Exercise a standalone studio deep link; car-change.py covers the embedded studio.
    page.goto(page.locator("#garageLink").evaluate("link=>link.href"),wait_until="domcontentloaded")
    ready_garage(page, model)
    garage_ms = (perf_counter() - garage_start) * 1000
    next_circuit, next_model = next_subject
    page.locator("#garage-car").select_option(next_model)
    ready_garage(page, next_model)
    workshop_start = perf_counter()
    page.locator("#garage-workshop").click()
    expect(page.locator("#workshop")).to_be_visible()
    page.locator("#wk-preset-stock").click()
    street = page.locator("#wk-preset-street")
    street.click()
    expect(street).to_have_attribute("aria-pressed", "true")
    page.locator("#wk-apply").press("Enter")
    expect(page.locator("#workshop")).to_be_hidden(timeout=30000)
    expect(page.locator("#garage-workshop")).to_contain_text("已调校")
    workshop_ms = (perf_counter() - workshop_start) * 1000
    page.locator("#garage-circuit").select_option(next_circuit)
    return garage_ms, workshop_ms


def context_recovery(page, subject, frames):
    mark = page.evaluate(f"JSON.parse(sessionStorage.getItem({json.dumps(LOG)})).length")
    start = perf_counter()
    page.evaluate("__sceneLifetime.lose()")
    page.wait_for_function("""([key, start])=>JSON.parse(sessionStorage.getItem(key)).slice(start)
       .some(item=>item.type==='webglcontextrestored')""", arg=[LOG, mark], timeout=20000)
    ready_track(page, subject)
    page.wait_for_function("!__sceneLifetime.read().lost", timeout=20000)
    recovered_ms = (perf_counter() - start) * 1000
    return {"readyAfterMs": recovered_ms, "driveAfterRestore": drive(page, frames)}


def back_forward(page, cdp, browser_cdp, subject):
    history = cdp.send("Page.getNavigationHistory")
    index = history["currentIndex"]
    entries = history["entries"]
    assert index > 0 and urlsplit(entries[index - 1]["url"]).path.endswith("garage.html")
    prior_track = page.evaluate("performance.timeOrigin")
    cdp.send("Page.navigateToHistoryEntry", {"entryId": entries[index - 1]["id"]})
    page.wait_for_url("**/garage.html?*", wait_until="commit")
    ready_garage(page, subject[1])
    garage_return = snapshot(page, cdp, browser_cdp)
    cdp.send("Page.navigateToHistoryEntry", {"entryId": entries[index]["id"]})
    ready_track(page, subject)
    track_return = snapshot(page, cdp, browser_cdp)
    return {"garage": garage_return, "track": track_return,
            "sameTrackDocument": track_return["document"] == prior_track}


def preserved_activity(page, cdp, subject):
    race_url = page.url
    race_document = page.evaluate("performance.timeOrigin")
    garage_url = page.locator("#garageLink").evaluate("link=>link.href")
    page.locator("#startBtn").click()
    page.keyboard.press("Escape")
    expect(page.locator("#pauseMenuBtn")).to_be_visible()
    history = cdp.send("Page.getNavigationHistory")
    race_entry = history["entries"][history["currentIndex"]]["id"]
    page.goto(garage_url, wait_until="domcontentloaded")
    ready_garage(page, subject[1])
    cdp.send("Page.navigateToHistoryEntry", {"entryId": race_entry})
    page.wait_for_url(race_url, wait_until="commit")
    page.wait_for_function("window.__coastState?.().launchReady && window.__sceneLifetime?.read().geometries>0")
    still_paused = page.evaluate("__coastState().mode==='paused'")
    same_race_document = page.evaluate("performance.timeOrigin") == race_document
    if still_paused:
        page.locator("#pauseMenuBtn").click()
        ready_track(page, subject)

    page.goto(garage_url,wait_until="domcontentloaded")
    ready_garage(page, subject[1])
    garage_url = page.url
    garage_document = page.evaluate("performance.timeOrigin")
    next_race = page.locator("#garage-drive").evaluate("link=>link.href")
    page.locator("#garage-workshop").click()
    page.locator("#wk-preset-track").click()
    expect(page.locator("#wk-preset-track")).to_have_attribute("aria-pressed", "true")
    history = cdp.send("Page.getNavigationHistory")
    garage_entry = history["entries"][history["currentIndex"]]["id"]
    page.goto(next_race, wait_until="domcontentloaded")
    ready_track(page, subject)
    cdp.send("Page.navigateToHistoryEntry", {"entryId": garage_entry})
    page.wait_for_url(garage_url, wait_until="commit")
    ready_garage(page, subject[1])
    same_garage_document = page.evaluate("performance.timeOrigin") == garage_document
    draft_retained = (page.locator("#workshop").is_visible() and
                      page.locator("#wk-preset-track").get_attribute("aria-pressed") == "true")
    if page.locator("#workshop").is_visible():
        page.locator("#wk-cancel").click()
        expect(page.locator("#workshop")).to_be_hidden()
    return {"sameRaceDocument": same_race_document, "pausedRaceRetained": still_paused,
            "sameGarageDocument": same_garage_document, "workshopDraftRetained": draft_retained}


def history_release(page, cdp, browser_cdp):
    # This is an optional diagnostic in a disposable browser profile, after
    # the back/forward assertions. Started and stored builds are untouched.
    store = page.evaluate("() => Object.entries(localStorage).sort()")
    observation = {"before": snapshot(page, cdp, browser_cdp), "settled": []}
    try:
        cdp.send("Page.resetNavigationHistory")
    except Exception as error:
        observation["unavailable"] = str(error)
        return observation
    began = perf_counter()
    for delay in (120, 880, 2000):
        page.wait_for_timeout(delay)
        row = snapshot(page, cdp, browser_cdp)
        row["elapsedMs"] = (perf_counter() - began) * 1000
        observation["settled"].append(row)
    assert all(row["document"] == observation["before"]["document"] for row in observation["settled"])
    observation["sameStoredData"] = page.evaluate("() => Object.entries(localStorage).sort()") == store
    assert observation["sameStoredData"]
    return observation


def run(args):
    out = args.output / args.label
    out.mkdir(parents=True, exist_ok=True)
    report = {
        "url": args.url, "cases": CASES, "rounds": [], "browserErrors": [],
        "notRestored": [], "sources": {}, "requestedRounds": args.rounds, "viewport": [1440, 900],
        "bfcacheEnabled": not args.disable_bfcache,
        "notes": [
            "Single fresh Chrome process family per run. Process RSS includes each browser child once.",
            "Heap sampling forces GC. Renderer.info is a resource count, not physical VRAM.",
            "Render timing is the visible requestAnimationFrame interval while actually driving.",
            "Both builds use identical module routing. Playwright routing disables HTTP cache.",
            "Both builds apply the workshop preset by keyboard because the baseline's apply button falls outside this viewport.",
            "Back/forward and deliberate context loss are exercised after the memory rounds.",
        ],
    }
    with sync_playwright() as playwright:
        browser_flags = [] if args.disable_bfcache else ["--disable-back-forward-cache"]
        browser = playwright.chromium.launch(executable_path=args.chrome,
            args=["--enable-gpu", "--mute-audio"], ignore_default_args=browser_flags)
        context = browser.new_context(viewport={"width": 1440, "height": 900}, locale="zh-CN",
                                      device_scale_factor=1, reduced_motion="reduce")
        inject(context, report["sources"])
        page = context.new_page()
        page.set_default_timeout(25000)
        cdp = context.new_cdp_session(page)
        cdp.send("Page.enable")
        browser_cdp = browser.new_browser_cdp_session()
        cdp.on("Page.backForwardCacheNotUsed", report["notRestored"].append)
        page.on("pageerror", lambda error: report["browserErrors"].append(str(error)))
        page.on("console", lambda message: report["browserErrors"].append(message.text)
                if message.type == "error" else None)
        base = args.url.rstrip("/")
        first = CASES[0]
        url = base + "/?" + urlencode({"circuit": first[0], "car": first[1], "quality": "high", "weather": "clear"})
        try:
            start = perf_counter()
            page.goto(url, wait_until="domcontentloaded")
            ready_track(page, first)
            report["firstReadyMs"] = (perf_counter()-start)*1000
            report["graphics"] = read_hardware_webgl(page)
            for i in range(args.rounds):
                subject = CASES[i % len(CASES)]
                next_subject = CASES[(i+1) % len(CASES)]
                row = {"number": i+1, "drive": subject, "next": next_subject}
                report["rounds"].append(row)
                row["grid"] = snapshot(page, cdp, browser_cdp)
                row["frames"] = drive(page, args.frames)
                row["samePageMenu"] = snapshot(page, cdp, browser_cdp)
                row["garageReadyMs"], row["workshopMs"] = transfer(page, subject[1], next_subject)
                row["garage"] = snapshot(page, cdp, browser_cdp)
                start = perf_counter()
                page.locator("#garage-drive").click()
                ready_track(page, next_subject)
                row["transferReadyMs"] = (perf_counter()-start)*1000
                assert page.evaluate("__coastState().workshop?.tuned"), next_subject
                (out/"progress.json").write_text(json.dumps(report, indent=2, ensure_ascii=False)+"\n")
                print(f"{args.label} round {i+1} · {subject[0]} → {next_subject[0]} · "
                      f"{row['transferReadyMs']:.0f} ms · P95 {row['frames']['p95Ms']:.2f} ms", flush=True)
            subject = CASES[args.rounds % len(CASES)]
            report["lastGrid"] = snapshot(page, cdp, browser_cdp)
            report["backForward"] = back_forward(page, cdp, browser_cdp, subject)
            if not args.skip_loss:
                report["contextRestore"] = context_recovery(page, subject, args.frames)
            report["activeBackForward"] = preserved_activity(page, cdp, subject)
            if args.probe_history_release:
                report["historyRelease"] = history_release(page, cdp, browser_cdp)
            assert all(len(digests) == 1 for digests in report["sources"].values()), "fixture sources changed during the run"
            assert not report["browserErrors"], report["browserErrors"]
        except Exception as error:
            report["failure"] = str(error)
            raise
        finally:
            try:
                report["lifecycle"] = page.evaluate("key=>JSON.parse(sessionStorage.getItem(key)??'[]')", LOG)
            except Exception:
                report["lifecycle"] = []
            (out/"measurements.json").write_text(json.dumps(report, indent=2, ensure_ascii=False)+"\n")
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", required=True)
    parser.add_argument("--label", required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--rounds", type=int, default=4)
    parser.add_argument("--frames", type=int, default=90)
    parser.add_argument("--skip-loss", action="store_true")
    parser.add_argument("--disable-bfcache", action="store_true",
                        help="Keep Chrome's disabling flag enabled for a comparison run")
    parser.add_argument("--probe-history-release", action="store_true",
                        help="Measure the disposable browser after releasing historical documents")
    parser.add_argument("--chrome", default="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
    arguments = parser.parse_args()
    target = urlsplit(arguments.url)
    if target.scheme != "http" or target.hostname not in {"127.0.0.1", "localhost"} or target.path not in {"", "/"} or target.query or target.fragment:
        parser.error("--url must be a local HTTP origin")
    if arguments.rounds < 1 or arguments.frames < 10 or Path(arguments.label).name != arguments.label:
        parser.error("set at least one round, ten frames, and a single output directory name")
    run(arguments)
