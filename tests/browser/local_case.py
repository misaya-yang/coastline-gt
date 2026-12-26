"""Shared case selection for the local performance and image fixtures."""

import re
from urllib.parse import urlencode, urlsplit


REGIONAL_CARS = {"ginestre": "930", "alpine": "chiron", "bayin": "r8", "akina": "gtr",
                 "forest": "gt3", "city": "amggt"}


def case_url(base, case):
    url = urlsplit(base)
    if (url.scheme not in ("http", "https") or url.hostname not in ("localhost", "127.0.0.1", "::1")
            or url.query or url.fragment):
        raise ValueError("Use the local static server URL without a query or fragment")
    for key in ("circuit", "car"):
        if not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?", case[key]):
            raise ValueError(f"Expected a catalog ID for {key}: {case[key]}")
    query = {key: case[key] for key in ("circuit", "car", "weather", "quality")}
    if case.get("layout") == "grand":
        if case["scene"] != "regional" or case["circuit"] == "yunling":
            raise ValueError("No grand layout for this course")
        query["layout"] = "grand"
    if case["scene"] == "mesa":
        query["scene"] = "mesa"
    return f"{base.rstrip('/')}/?{urlencode(query)}"


def verify_case(state, case, legacy_high=False):
    observed = {"scene": state.get("scene"), "quality": state.get("mesaQuality", state.get("quality")),
                "circuit": state["circuitId"], "car": state["carModel"], "weather": state["weather"]}
    if "layout" in case:
        observed["layout"] = state.get("layout")
    matches = all(observed[key] == case[key] or (legacy_high and key in ("scene", "quality")
                                               and observed[key] is None) for key in case)
    if not matches or state["carFallback"]:
        raise RuntimeError(f"Expected {case}; runtime reported {observed}, carFallback={state['carFallback']}")
    return observed


def read_hardware_webgl(page):
    gl = page.evaluate("""() => {
        const gl = document.querySelector('#world').getContext('webgl2');
        if (!gl) throw new Error('WebGL 2 context unavailable');
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        return {renderer: gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
            vendor: gl.getParameter(ext ? ext.UNMASKED_VENDOR_WEBGL : gl.VENDOR),
            version: gl.getParameter(gl.VERSION), unmasked: !!ext};
    }""")
    if not gl["unmasked"] or any(marker in gl["renderer"].lower()
                                for marker in ("swiftshader", "llvmpipe", "softpipe", "software")):
        raise RuntimeError(f"Cannot verify a hardware WebGL 2 renderer: {gl}")
    return gl
