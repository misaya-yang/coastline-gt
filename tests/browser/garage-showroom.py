#!/usr/bin/env python3
"""Capture the local 3D garage with hardware WebGL and exercise its selection."""
import argparse
import json
from pathlib import Path
from time import perf_counter
from urllib.parse import parse_qs, urlencode, urlsplit

from playwright.sync_api import sync_playwright


def view_ready(page, car):
    page.wait_for_function(
        """id => document.querySelector('#garage-stage').dataset.model === id
          && document.querySelector('#garage-status').textContent === ''
          && !document.querySelector('#garage-view').hidden
          && !window.__coastStudioState().traveling""",
        arg=car,
        timeout=90000,
    )
    page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")


def renderer(page):
    return page.eval_on_selector(
        "#garage-view",
        """canvas => {
          const gl = canvas.getContext('webgl2');
          const debug = gl?.getExtension('WEBGL_debug_renderer_info');
          return {
            renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER),
            initialized: !!gl,
            error: gl?.getError(),
            antialias: gl?.getContextAttributes().antialias,
            pixels: [canvas.width, canvas.height]
          };
        }""",
    )


def fits_on_screen(locator):
    return locator.evaluate(
        """element => {
          const {left, top, right, bottom} = element.getBoundingClientRect();
          return left >= -1 && top >= -1 && right <= innerWidth + 1 && bottom <= innerHeight + 1;
        }"""
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="http://127.0.0.1:8190/")
    parser.add_argument("--chrome", default="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--portraits", action="store_true", help="Capture the front and rear 720×428 PNG stills")
    parser.add_argument("--drive", action="store_true", help="Follow the race link and reach a playable state")
    args = parser.parse_args()
    base = urlsplit(args.base_url)
    if base.scheme != "http" or base.hostname not in ("127.0.0.1", "localhost") or base.query or base.fragment:
        parser.error("the browser regression must run against a local HTTP server")
    args.output.mkdir(parents=True, exist_ok=True)
    results = {}

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=args.chrome, args=["--enable-gpu", "--mute-audio"]
        )
        for name, width, height, dpr, mobile in (
            ("desktop", 1440, 900, 1, False),
            ("landscape", 844, 390, 2, True),
        ):
            page = browser.new_page(
                viewport={"width": width, "height": height}, device_scale_factor=dpr,
                is_mobile=mobile, has_touch=mobile,
            )
            issues = []
            page.on("pageerror", lambda err: issues.append(str(err)))
            page.on("response", lambda response: issues.append(f"{response.status} {response.url}") if response.status >= 400 else None)
            params = {"car": "f40", "circuit": "akina", "weather": "rain", "time": "day"}
            start = perf_counter()
            page.goto(args.base_url.rstrip("/") + "/garage.html?" + urlencode(params), wait_until="domcontentloaded")
            view_ready(page, "f40")
            initial_ms = round((perf_counter() - start) * 1000)
            page.wait_for_function("document.querySelector('#garage-stage').dataset.light === 'ready'")
            cars = page.locator("#garage-car option").evaluate_all("options => options.map(option => option.value)")
            assert len(cars) == 8
            cards = page.locator("#garage-lineup .car-card")
            assert cards.count() == len(cars)
            assert page.locator("#garage-circuit option").count() == 8
            assert fits_on_screen(page.locator("#garage-drive"))
            assert fits_on_screen(cards.last)
            route = page.locator("#garage-route-path")
            route_before = route.get_attribute("d")
            assert route_before
            page.screenshot(path=args.output / f"{name}-f40.png", animations="disabled")
            checks = {"f40ReadyMs": initial_ms, "graphics": renderer(page), "issues": issues}
            results[name] = checks
            assert checks["graphics"]["initialized"] and checks["graphics"]["error"] == 0

            if not mobile:
                frames = None
                if args.portraits:
                    frames = page.add_style_tag(content=(
                        ".garage-layout{padding-inline:40px}"
                        ".stage{width:720px;height:428px;border:0}"
                        ".view-state{display:none}"
                    ))
                    page.wait_for_function("document.querySelector('#garage-view').width === 720 && document.querySelector('#garage-view').height === 428")
                switches = {}
                for i, car in enumerate(cars):
                    started = perf_counter()
                    cards.nth(i).click()
                    view_ready(page, car)
                    switches[car] = round((perf_counter() - started) * 1000)
                    if args.portraits:
                        page.locator('[data-view="front"]').click()
                        view_ready(page, car)
                        page.locator("#garage-view").screenshot(path=args.output / f"portrait-{car}.png")
                        page.locator('[data-view="rear"]').click()
                        view_ready(page, car)
                        page.locator("#garage-view").screenshot(path=args.output / f"portrait-{car}-rear.png")
                checks["switchMs"] = switches
                if frames:
                    frames.evaluate("element => element.remove()")
                # Actual browser keyboard selection and model loading.
                cards.last.focus()
                page.keyboard.press("Home")
                view_ready(page, cars[0])
                page.keyboard.press("ArrowRight")
                view_ready(page, cars[1])
                # Re-selections can race while decoding. No obsolete car should show.
                cards.evaluate_all("buttons => {buttons[5].click();buttons[6].click();buttons[3].click();}")
                view_ready(page, cars[3])
                page.locator('[data-view="rear"]').click()
                view_ready(page, cars[3])
                assert page.locator('[data-view="rear"]').get_attribute("aria-pressed") == "true"
                page.screenshot(path=args.output / "desktop-gt3-rear.png", animations="disabled")
                cards.nth(2).click()
                view_ready(page, cars[2])
                assert page.locator('[data-view="rear"]').get_attribute("aria-pressed") == "true"
            else:
                cards.last.tap()
                view_ready(page, cars[-1])
                side = page.locator('[data-view="side"]')
                side.tap()
                view_ready(page, cars[-1])
                assert side.get_attribute("aria-pressed") == "true"
                page.screenshot(path=args.output / "landscape-gtr-side.png", animations="disabled")
                page.locator("#garage-spin").tap()
                assert page.locator("#garage-spin").get_attribute("aria-pressed") == "true"
                side.tap()
                assert page.locator("#garage-spin").get_attribute("aria-pressed") == "false"
                # Touch drag is delivered through Chrome rather than calling OrbitControls.
                bounds = page.locator("#garage-view").bounding_box()
                x, y = bounds["x"] + bounds["width"] / 2, bounds["y"] + bounds["height"] / 2
                session = page.context.new_cdp_session(page)
                for event, points in (
                    ("touchStart", [{"x": x, "y": y}]),
                    ("touchMove", [{"x": x + 38, "y": y + 4}]),
                    ("touchEnd", []),
                ):
                    session.send("Input.dispatchTouchEvent", {"type": event, "touchPoints": points})
                page.wait_for_function("document.querySelector('#cam-readout').dataset.orbit === 'true'")

            page.locator("#garage-circuit").select_option("bayin")
            assert route.get_attribute("d") != route_before
            drive = page.locator("#garage-drive")
            assert parse_qs(urlsplit(drive.get_attribute("href")).query)["circuit"] == ["bayin"]
            page.locator("#garage-circuit").select_option("akina")
            settings = parse_qs(urlsplit(drive.get_attribute("href")).query)
            assert settings["weather"] == ["rain"]
            # Day/night support was added in this update. Carry it to the track.
            assert settings["time"] == ["day"]
            if args.drive and not mobile:
                drive.click()
                page.wait_for_function(
                    """window.__coastReady && __coastState().launchReady
                      && __coastState().circuitId === 'akina'
                      && __coastState().weather === 'rain' && __coastState().timeOfDay === 'day'""",
                    timeout=130000,
                )
                page.locator("#startBtn").click()
                page.keyboard.down("w")
                try:
                    page.wait_for_function("__coastState().speed > 4", timeout=22000)
                finally:
                    page.keyboard.up("w")
                checks["enteredRace"] = True
            assert not issues, issues
            page.close()
        browser.close()
    (args.output / "measurements.json").write_text(
        json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    main()
