#!/usr/bin/env python3
"""Capture the production stereo mix and aligned live driving telemetry for the fleet."""

import argparse
from array import array
import json
import math
import os
from pathlib import Path
import tempfile
from urllib.parse import urlencode, urlsplit
import wave

from playwright.sync_api import sync_playwright


CARS = ("930", "svj", "f40", "gt3", "chiron", "r8", "amggt", "gtr")
HIGH_SPEED_KMH = 100
COLUMNS = ("audioFrame", "pageMs", "driveSec", "stationM", "kmh", "gear", "rpm", "redline",
           "throttle", "brake", "pedalCommand", "brakeCommand", "phase", "onCourse", "impact",
           "shiftDirection", "engineAudioStatus")

TAP = """(() => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function(destination, ...args) {
        const result = connect.call(this, destination, ...args);
        if (!window.fleetTap && this instanceof DynamicsCompressorNode && destination === this.context.destination)
            window.fleetTap = {context: this.context, source: this};
        return result;
    };
})()"""

PROCESSOR = """
class FleetPcm extends AudioWorkletProcessor {
    constructor({processorOptions}) {
        super();
        this.passthrough = processorOptions.serial;
        const capacity = Math.ceil(processorOptions.seconds * sampleRate);
        this.left = new Float32Array(capacity);
        this.right = new Float32Array(capacity);
        this.segmentFrames = new Float64Array(Math.ceil(capacity / 128) + 1);
        this.segmentOffsets = new Int32Array(this.segmentFrames.length);
        this.used = 0;
        this.segments = 0;
        this.overflow = false;
        this.inactiveQuanta = 0;
        this.armed = false;
        this.done = false;
        this.port.onmessage = ({data}) => {
            if (data === 'arm') {
                this.armed = true;
                return;
            }
            this.done = true;
            const {left, right, segmentFrames, segmentOffsets} = this;
            this.port.postMessage({done: true, inactiveQuanta: this.inactiveQuanta,
                overflow: this.overflow, segments: this.segments, used: this.used,
                left, right, segmentFrames, segmentOffsets},
                [left.buffer, right.buffer, segmentFrames.buffer, segmentOffsets.buffer]);
        };
    }
    process([input], [output]) {
        if (this.passthrough && input.length) {
            for (let channel = 0; channel < output.length; channel++) output[channel].set(input[channel] ?? input[0]);
        }
        if (this.done) return this.passthrough;
        if (!this.armed) return true;
        if (!input.length) {
            this.inactiveQuanta++;
            return true;
        }
        const left = input[0], right = input[1] || left;
        const frame = currentFrame;
        if (this.used + left.length > this.left.length || this.segments === this.segmentFrames.length) {
            this.overflow = true;
            return true;
        }
        if (this.nextFrame !== frame) {
            this.segmentFrames[this.segments] = frame;
            this.segmentOffsets[this.segments++] = this.used;
        }
        if (!this.used) this.port.postMessage({started: true});
        this.nextFrame = frame + left.length;
        this.left.set(left, this.used);
        this.right.set(right, this.used);
        this.used += left.length;
        return true;
    }
}
registerProcessor('fleet-pcm', FleetPcm);
"""

ATTACH = """async ({processor, telemetry, serial, seconds, quantumAudit}) => {
    const tap = window.fleetTap;
    const module = URL.createObjectURL(new Blob([processor], {type: 'text/javascript'}));
    try { await tap.context.audioWorklet.addModule(module); } finally { URL.revokeObjectURL(module); }
    const clockPeriod = 1 << 18;
    const node = new AudioWorkletNode(tap.context, 'fleet-pcm', {
        numberOfInputs: quantumAudit ? 2 : 1,
        channelCount: 2, channelCountMode: 'explicit', outputChannelCount: [2],
        processorOptions: {serial, seconds, clockPeriod}
    });
    tap.rows = [];
    tap.node = node;
    tap.input = {throttle: 0, brake: 0};
    tap.command = {throttle: 0, brake: 0};
    const buttons = navigator.getGamepads()[0].buttons;
    if (telemetry === 'pad') {
        for (const [name, index] of [['throttle', 7], ['brake', 6]]) {
            Object.defineProperty(buttons[index], 'value', {
                get() { return tap.input[name] = tap.command[name]; },
                set(value) { tap.command[name] = value; }
            });
        }
    }
    tap.stopped = new Promise(resolve => {
        node.port.onmessage = ({data}) => {
            if (data.done) resolve(data);
            else if (data.started) tap.started = true;
        };
    });
    if (serial) tap.source.disconnect(tap.context.destination);
    tap.source.connect(node);
    if (quantumAudit) {
        const {context} = tap, clock = context.createBufferSource();
        clock.buffer = context.createBuffer(1, clockPeriod, context.sampleRate);
        const samples = clock.buffer.getChannelData(0);
        for (let i = 0; i < clockPeriod; i++) samples[i] = i / clockPeriod;
        clock.loop = true;
        clock.connect(node, 0, 1);
        tap.clockStart = Math.ceil((context.currentTime + .125) * context.sampleRate / 128) * 128;
        tap.clockPeriod = clockPeriod;
        clock.start(tap.clockStart / context.sampleRate);
    }
    // Parallel mode sums the worklet's silence onto the original output. Serial mode
    // copies each input plane unchanged into the only path to the destination.
    node.connect(tap.context.destination);
    function sample() {
        const s = __coastState(), {context} = tap;
        const input = telemetry === 'state' ? s : tap.input;
        const command = telemetry === 'state' ? {throttle: buttons[7].value, brake: buttons[6].value} : tap.command;
        tap.rows.push([Math.round(context.currentTime * context.sampleRate), performance.now(), s.time, s.s,
            s.speed, s.gear, s.rpm, s.redline, input.throttle, input.brake, command.throttle, command.brake,
            tap.phase, s.onCourse, s.impact, s.shiftDirection ?? null, s.engineAudioStatus ?? null]);
    }
    tap.phase = 'warmup';
    function idle() {
        if (tap.phase === 'warmup') return requestAnimationFrame(idle);
        if (tap.phase !== 'idle') return;
        sample();
        requestAnimationFrame(idle);
    }
    tap.sample = sample;
    requestAnimationFrame(idle);
}"""

DRIVE = """(hold) => new Promise(resolve => {
    const tap = window.fleetTap, started = performance.now();
    let previousGear = null, shifted = null, lifted = null, downshifted = null;
    let problem = null;
    tap.phase = 'countdown';
    function frame(now) {
        const s = __coastState();
        const [, , previewBrake] = driveInput();
        const pedal = navigator.getGamepads()[0].buttons;
        if (s.time > 0) {
            tap.phase = 'acceleration';
            if (previousGear !== null && s.gear > previousGear && shifted === null) shifted = s.time;
            if (shifted !== null && s.time >= shifted + hold) {
                if (lifted === null) lifted = s.time;
                const braking = s.time - lifted >= 2.0 && downshifted === null;
                tap.phase = downshifted !== null ? 'afterDownshift' : braking ? 'brakeAssist' : 'lift';
                pedal[7].value = 0;
                pedal[7].pressed = false;
                pedal[6].value = braking ? Math.max(.34, previewBrake) : 0;
                if (previousGear !== null && s.gear < previousGear && downshifted === null) downshifted = s.time;
            }
            previousGear = s.gear;
        }
        tap.sample();
        if (s.mode !== 'drive') problem = `unexpected mode ${s.mode}`;
        else if (now - started > 36000 + hold * 1000) problem = 'timed out before automatic shift and coast sequence';
        else if (s.time > 14 && shifted === null) problem = 'no upshift';
        else if (lifted !== null && s.time - lifted > 12 && downshifted === null) problem = 'no downshift';
        if (problem || downshifted !== null && s.time >= downshifted + .85) resolve({problem, final: s});
        else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
})"""

WARM_DRIVE = """() => new Promise((resolve, reject) => {
    const deadline = performance.now() + 22000;
    function frame(now) {
        if (now > deadline || __coastState().mode !== 'drive') reject(Error('Warm driving attempt ended early'));
        else if (__coastState().time >= 8) resolve();
        else {
            driveInput();
            requestAnimationFrame(frame);
        }
    }
    requestAnimationFrame(frame);
})"""

SAVE = """async () => {
    const tap = window.fleetTap;
    tap.node.port.postMessage('stop');
    const delivery = await tap.stopped;
    const format = tap.context.sampleRate, start = delivery.segmentFrames[0];
    const pcm = [], gaps = [], overlaps = [];
    const pcm16 = x => Math.round(Math.max(-1, Math.min(32767 / 32768, x)) * 32768);
    let end = start;
    for (let index = 0; index < delivery.segments; index++) {
        const frame = delivery.segmentFrames[index], offset = delivery.segmentOffsets[index];
        const nextOffset = index + 1 < delivery.segments ? delivery.segmentOffsets[index + 1] : delivery.used;
        const frames = nextOffset - offset;
        if (frame > end) {
            gaps.push({start: end, frames: frame - end});
            pcm.push(new Int16Array((frame - end) * 2));
        }
        const duplicate = Math.min(frames, Math.max(0, end - frame));
        if (duplicate) overlaps.push({start: frame, frames: duplicate});
        const samples = new Int16Array((frames - duplicate) * 2);
        for (let i = duplicate; i < frames; i++) {
            samples[(i - duplicate) * 2] = pcm16(delivery.left[offset + i]);
            samples[(i - duplicate) * 2 + 1] = pcm16(delivery.right[offset + i]);
        }
        pcm.push(samples);
        end = Math.max(end, frame + frames);
    }
    const header = new DataView(new ArrayBuffer(44));
    const fourcc = (offset, text) => [...text].forEach((c, i) => header.setUint8(offset + i, c.charCodeAt(0)));
    const u16 = (offset, n) => header.setUint16(offset, n, true);
    const u32 = (offset, n) => header.setUint32(offset, n, true);
    const bytes = (end - start) * 4;
    fourcc(0, 'RIFF'); u32(4, 36 + bytes); fourcc(8, 'WAVE'); fourcc(12, 'fmt ');
    u32(16, 16); u16(20, 1); u16(22, 2); u32(24, format); u32(28, format * 4); u16(32, 4); u16(34, 16);
    fourcc(36, 'data'); u32(40, bytes);
    const download = document.createElement('a');
    download.href = URL.createObjectURL(new Blob([header, ...pcm], {type:'audio/wav'}));
    download.download = 'fleet-take.wav';
    download.click();
    return {start, end, gaps, overlaps, sampleRate: format, bankTrace: window.fleetBankTrace ?? [],
        delivery: {framesReceived: delivery.used, inactiveQuanta: delivery.inactiveQuanta,
            overflow: delivery.overflow, segments: delivery.segments},
        rows: tap.rows.filter(row => row[0] >= start && row[0] < end)};
}"""


SAVE_AUDIT = """async () => {
    const tap = window.fleetTap;
    tap.node.port.postMessage('stop');
    const {ledger, callbacks, left, right, used, inactiveQuanta, overflow} = await tap.stopped;
    if (!used) throw Error('The limiter did not deliver stereo frames');

    const rows = [];
    for (let i = 0; i < Math.min(callbacks, ledger.length / 8); i++)
        rows.push(Array.from(ledger.subarray(i * 8, (i + 1) * 8)));
    const [, first, , , tick] = rows[0];
    const {clockStart, clockPeriod} = tap, format = tap.context.sampleRate;
    const witnessOrigin = clockStart + tick + Math.round((first - clockStart - tick) / clockPeriod) * clockPeriod;
    const start = tick < 0 ? first : witnessOrigin;
    const end = start + used;
    const gaps = [], overlaps = [];
    for (let i = 1; i < rows.length; i++) {
        const previous = rows[i - 1], frame = rows[i][1], expected = previous[1] + previous[3];
        if (frame > expected) gaps.push({start: expected, frames: frame - expected});
        if (frame < expected) overlaps.push({start: frame, frames: expected - frame});
    }
    const payload = new DataView(new ArrayBuffer(44 + used * 4));
    const fourcc = (offset, text) => [...text].forEach((c, i) => payload.setUint8(offset + i, c.charCodeAt(0)));
    const u16 = (offset, value) => payload.setUint16(offset, value, true);
    const u32 = (offset, value) => payload.setUint32(offset, value, true);
    const pcm16 = x => Math.round(Math.max(-1, Math.min(32767 / 32768, x)) * 32768);
    fourcc(0, 'RIFF'); u32(4, 36 + used * 4); fourcc(8, 'WAVE'); fourcc(12, 'fmt ');
    u32(16, 16); u16(20, 1); u16(22, 2); u32(24, format); u32(28, format * 4); u16(32, 4); u16(34, 16);
    fourcc(36, 'data'); u32(40, used * 4);
    for (let i = 0; i < used; i++) {
        payload.setInt16(44 + i * 4, pcm16(left[i]), true);
        payload.setInt16(46 + i * 4, pcm16(right[i]), true);
    }
    const download = document.createElement('a');
    download.href = URL.createObjectURL(new Blob([payload], {type:'audio/wav'}));
    download.download = 'fleet-untouched-quanta.wav';
    download.click();
    return {start, end, gaps, overlaps, sampleRate: format, bankTrace: window.fleetBankTrace ?? [],
        delivery: {framesReceived: used, inactiveQuanta, overflow, segments: 1 + gaps.length + overlaps.length},
        audioClock: {clockStart, clockPeriod, callbacks, rows,
            columns: ['sequence','currentFrame','offset','length','witnessFirst','witnessLast','badWitnessSamples','stereo']},
        rows: tap.rows.filter(row => row[0] >= start && row[0] < end)};
}"""


def verify_quantum_audit(timeline):
    clock = timeline["audioClock"]
    rows, period = clock["rows"], clock["clockPeriod"]
    origin = timeline["start"]
    expected_offset = 0
    sequence_faults, witness_faults, timestamp_faults = [], [], []
    for index, (sequence, frame, offset, length, first, last, bad, stereo) in enumerate(rows):
        if sequence != index or offset != expected_offset or length != 128 or stereo != 1:
            sequence_faults.append(index)
        expected_tick = (origin + expected_offset - clock["clockStart"]) % period
        if bad or first != expected_tick or last != (expected_tick + length - 1) % period:
            witness_faults.append(index)
        if frame != origin + expected_offset:
            timestamp_faults.append({"sequence": index, "observed": frame, "expected": origin + expected_offset})
        expected_offset += length
    delivery = timeline["delivery"]
    sequence_ok = (bool(rows) and len(rows) == clock["callbacks"] and not sequence_faults
                   and expected_offset == delivery["framesReceived"] and not delivery["inactiveQuanta"]
                   and not delivery["overflow"])
    return {"sequenceContinuous": sequence_ok, "witnessContinuous": sequence_ok and not witness_faults,
            "currentFrameContinuous": sequence_ok and not timestamp_faults, "sequenceFaults": sequence_faults,
            "witnessFaults": witness_faults, "currentFrameFaults": timestamp_faults}


def audio_stats(path, timeline, frames):
    with wave.open(str(path)) as wav:
        if (wav.getnchannels(), wav.getsampwidth(), wav.getframerate(), wav.getnframes()) != (
                2, 2, timeline["sampleRate"], frames):
            raise RuntimeError(f"WAV header differs from the worklet timeline: {path}")
        pcm = array("h", wav.readframes(frames))
    def rms(segment):
        return math.sqrt(sum(n * n for n in segment) / len(segment)) / 32768 if segment else None

    phases = {}
    for phase in ("idle", "acceleration", "lift", "brakeAssist", "afterDownshift"):
        rows = [row for row in timeline["rows"] if row[12] == phase]
        if len(rows) >= 2:
            start, end = (rows[i][0] - timeline["start"] for i in (0, -1))
            samples = pcm[start * 2:end * 2]
            phases[phase] = {"durationSec": (end - start) / timeline["sampleRate"],
                             "rms": rms(samples), "peak": max(map(abs, samples), default=0) / 32768}
    shift_windows = []
    events = event_summary(timeline)
    for change in events["shifts"]:
        frame = change["at"]["audioFrame"] - timeline["start"]
        hop = round(.010 * timeline["sampleRate"])
        envelope = [rms(pcm[max(0, frame + i * hop) * 2:max(0, frame + (i + 1) * hop) * 2])
                    for i in range(-10, 24)]
        shift_windows.append({"timeSec": change["at"]["audioSec"], "fromGear": change["fromGear"],
                              "toGear": change["toGear"], "hopSec": .010, "startOffsetSec": -.100,
                              "envelopeRms": envelope})
    high_speed = high_speed_summary(timeline, pcm, rms)
    return {"frames": frames, "durationSec": frames / timeline["sampleRate"], "rms": rms(pcm),
            "peak": max(map(abs, pcm)) / 32768, "clippedSamples": sum(abs(sample) >= 32767 for sample in pcm),
            "phases": phases, "shiftWindows": shift_windows, "highSpeed": high_speed}


def high_speed_summary(timeline, pcm, rms):
    rate = timeline["sampleRate"]
    rows = timeline["rows"]
    spans = []
    start = None
    for row in rows:
        if row[12] == "acceleration" and row[13] and row[4] >= HIGH_SPEED_KMH:
            if start is None:
                start = row
            last = row
        elif start is not None:
            spans.append((start, last))
            start = None
    if start is not None:
        spans.append((start, last))
    result = {"thresholdKmh": HIGH_SPEED_KMH, "onCourseSec": sum((b[0] - a[0])/rate for a, b in spans),
              "peakKmh": max((row[4] for row in rows if row[12] == "acceleration" and row[13]), default=0),
              "longest": None}
    if spans:
        first, last = max(spans, key=lambda span: span[1][0] - span[0][0])
        start, end = first[0] - timeline["start"], last[0] - timeline["start"]
        hop = round(rate / 100)
        level = [rms(pcm[offset * 2:(offset + hop) * 2]) for offset in range(start, end - hop + 1, hop)]
        longest_quiet = quiet = 0
        for value in level:
            quiet = quiet + 1 if value < .002 else 0
            longest_quiet = max(longest_quiet, quiet)
        result["longest"] = {"startAudioSec": start / rate, "endAudioSec": end / rate,
                             "wallSec": (end - start) / rate, "driveSec": last[2] - first[2],
                             "courseDistanceM": last[3] - first[3], "maxQuietMs": longest_quiet * 10,
                             "rms": rms(pcm[start * 2:end * 2])}
    return result


def event_summary(timeline):
    rows = timeline["rows"]

    def event(row):
        fields = dict(zip(COLUMNS, row))
        fields["audioSec"] = (row[0] - timeline["start"]) / timeline["sampleRate"]
        return fields

    shifted = [(a, b) for a, b in zip(rows, rows[1:]) if b[2] > 0 and b[5] != a[5]]
    result = {"shifts": [{"fromGear": a[5], "toGear": b[5], "at": event(b)} for a, b in shifted]}
    up_row = next((b for a, b in shifted if b[5] > a[5]), None)
    if up_row:
        rise = [row for row in rows if 0 < row[2] < up_row[2] and row[5] == up_row[5] - 1]
        result["preUpshiftPeak"] = event(max(rise, key=lambda row: row[6])) if rise else None
    result["acceleratingObservedThrottlePeak"] = max((row[8] for row in rows if row[12] == "acceleration"), default=0)
    lift = [row for row in rows if row[12] == "lift" and row[8] <= .02 and row[9] <= .02]
    result["unbrakedCoast"] = {"start": event(lift[0]), "end": event(lift[-1])} if lift else None
    result["firstBrakeAssist"] = next((event(row) for row in rows if row[12] == "brakeAssist" and row[9] > .02), None)
    return result


def shift_cues(page, car):
    return page.evaluate("""async model => {
        const {BANKS} = await import('/assets/audio/sound/banks.mjs');
        const bank = BANKS[model], first = 5 + (bank.unloaded?.length ?? 0);
        return Object.fromEntries(['up', 'down'].map((name, i) => [name, {
            slice: first + i, duration: bank[name].end - bank[name].start
        }]));
    }""", car)


def native_shifts(timeline, shifts, car):
    """Associate source scheduling with the closest actual drivetrain shift."""
    rate = timeline["sampleRate"]
    prefix = f"/assets/audio/sound/{car}."
    shots = [sample for sample in timeline["bankTrace"] if not sample["loop"] and sample["path"].startswith(prefix)]
    results = []
    for shift in shifts:
        frame = shift["at"]["audioFrame"]
        direction = "up" if shift["toGear"] > shift["fromGear"] else "down"
        cue = timeline["shiftCues"][direction]
        eligible = (sample for sample in shots if sample["slice"] == cue["slice"]
                    and abs(sample["duration"] - cue["duration"]) <= 2 / rate)
        sample = min(eligible, key=lambda s: (abs(s["capturedFrame"] - frame), s["startFrame"]), default=None)
        if sample is None or abs(sample["capturedFrame"] - frame) > rate * .08:
            continue
        shots.remove(sample)
        results.append({"fromGear": shift["fromGear"], "toGear": shift["toGear"], **sample,
                        "scheduleMs": (sample["startFrame"] - sample["capturedFrame"]) * 1000 / rate,
                        "telemetryToSampleMs": (sample["startFrame"] - frame) * 1000 / rate})
    return results


def capture(browser, args, car, output):
    viewport = dict(zip(("width", "height"), args.viewport))
    with browser.new_context(viewport=viewport, device_scale_factor=1,
                             accept_downloads=True) as context:
        context.add_init_script(TAP)
        context_options = {}
        if args.capture_latency:
            context_options["latencyHint"] = args.capture_latency
        if args.silent_sink:
            context_options["sinkId"] = {"type": "none"}
        if context_options:
            # Configure this browser context only. Preserve the production mixer and sample rate.
            context.add_init_script(f"""(() => {{
                const AudioContext = window.AudioContext;
                window.AudioContext = class extends AudioContext {{
                    constructor(options) {{ super({{...options, ...{json.dumps(context_options)}}}); }}
                }};
            }})()""")
        if args.expect_native:
            context.add_init_script(path=Path(__file__).resolve().parents[1] / "audio" / "trace-sound-bank.js")
        page = context.new_page()
        page.set_default_timeout(60_000)
        issues, audio_responses = [], []

        def response_seen(response):
            path = urlsplit(response.url).path
            if "/assets/audio/" in path or path.endswith("/presentation/audio.mjs"):
                audio_responses.append({"path": path, "status": response.status})
            if response.status >= 400:
                issues.append(f"{response.status} {response.url}")

        page.on("pageerror", lambda error: issues.append(str(error)))
        page.on("console", lambda msg: issues.append(msg.text) if msg.type == "error" else None)
        page.on("response", response_seen)
        page.on("requestfailed", lambda req: issues.append(f"{req.failure} {req.url}"))
        query = urlencode(dict(circuit=args.circuit, car=car, weather="clear", quality=args.quality))
        url = f"{args.url.rstrip('/')}/?{query}"
        page.goto(url, wait_until="domcontentloaded")
        page.wait_for_function("window.__coastReady && __coastState().launchReady")
        initial = page.evaluate("__coastState()")
        if (initial["circuitId"], initial["carModel"], initial["weather"]) != (args.circuit, car, "clear") or initial["carFallback"]:
            raise RuntimeError(f"wrong circuit, weather or car: {initial['circuitId']}/{initial['weather']}/{initial['carModel']}")
        gl = page.evaluate("""() => {
            const gl = document.querySelector('#world').getContext('webgl2');
            const ext = gl.getExtension('WEBGL_debug_renderer_info');
            return gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
        }""")
        if args.angle == "metal" and "ANGLE Metal Renderer" not in gl:
            raise RuntimeError(f"Chrome did not activate the ANGLE Metal renderer: {gl}")
        page.evaluate(Path(__file__).with_name("line-driver.js").read_text(), args.target)
        if args.warm_drive:
            if not initial["muted"]:
                page.keyboard.press("m")
            page.locator("#startBtn").click()
            page.evaluate(WARM_DRIVE)
            page.keyboard.press("Escape")
            page.locator("#pauseMenuBtn").click()
            page.wait_for_function("__coastState().mode === 'menu'")
            initial = page.evaluate("__coastState()")
        if not initial["muted"]:
            page.keyboard.press("m")
        page.keyboard.press("m")
        page.wait_for_function("window.fleetTap?.context.state === 'running' && !__coastState().muted")
        output_timing = page.evaluate("""() => ({baseLatency: fleetTap.context.baseLatency,
                                                  outputLatency: fleetTap.context.outputLatency,
                                                  sink: fleetTap.context.sinkId?.type ?? 'device'})""")
        if args.silent_sink and output_timing["sink"] != "none":
            raise RuntimeError("Chrome did not activate the no-device audio sink")
        if args.expect_native:
            page.wait_for_function("__coastState().engineAudioStatus === 'native-ready'", timeout=20000)
        processor = Path(__file__).with_name("pcm-clock-audit.mjs").read_text() if args.quantum_audit else PROCESSOR
        page.evaluate(ATTACH, {"processor": processor, "telemetry": args.telemetry,
                               "serial": args.serial_tap, "seconds": 44 + args.hold,
                               "quantumAudit": args.quantum_audit})
        page.wait_for_timeout(500)
        page.evaluate("fleetTap.phase = 'idle'; fleetTap.node.port.postMessage('arm')")
        page.wait_for_function("fleetTap.started")
        page.wait_for_timeout(1250)
        page.locator("#startBtn").click()
        drive = page.evaluate(DRIVE, args.hold)
        path = output / f"{car}.wav"
        with page.expect_download() as download:
            timeline = page.evaluate(SAVE_AUDIT if args.quantum_audit else SAVE)
        download.value.save_as(path)
        quantum = verify_quantum_audit(timeline) if args.quantum_audit else None
        events = event_summary(timeline)
        if args.expect_native:
            # The bank packs four powered and one or more coast loops before
            # the up/down cues. Inspect the selected car's actual bank table.
            timeline["shiftCues"] = shift_cues(page, car)
        events["nativeShifts"] = native_shifts(timeline, events["shifts"], car) if args.expect_native else []
        report = {"case": {"car": car, "circuit": args.circuit, "weather": "clear", "url": url,
                           "quality": args.quality},
                  "browser": browser.version, "browserProduct": Path(args.chrome).name,
                  "renderer": gl, "targetKmh": args.target, "viewport": viewport,
                  "warmDrive": args.warm_drive,
                  "drawingBuffer": drive["final"].get("drawingBuffer"),
                  "outputBuffering": {"hint": args.capture_latency or "default", "device": args.device_output,
                                      "tap": "serial" if args.serial_tap else "parallel", **output_timing},
                  "holdAfterUpshiftSec": args.hold, "pedalTelemetry": args.telemetry, "audioResponses": audio_responses,
                  "method": "Real native rAF and virtual pad with no pose forcing. PCM16 stereo tap at the "
                            "game's final limiter. audioFrame is the AudioContext frame clock (quantum resolution). "
                            "Throttle and brake use the game's frameInput via __coastState in state mode, or the "
                            "last analog pad values read by the production input handler in legacy pad mode. "
                            "Pedal and brake commands are the values queued for its next read. "
                            "audioSec = (audioFrame - start) / sampleRate. The recording branch warms up before "
                            "arming and copies float frames into preallocated arrays. Transfer and PCM16 conversion "
                            "run after the drive. A strict take requires continuous frame timestamps and input. "
                            + ("Every delivered stereo quantum is written in callback order without insertions "
                               "or deletions. Transport, source witness and currentFrame are checked separately."
                               if args.quantum_audit else
                               "In an invalid take only, missing timestamps are represented by zero placeholders and "
                               "duplicated timestamps keep the first delivered span. No gain normalization or video."),
                  "columns": COLUMNS, "timeline": timeline, "drive": drive, "errors": list(issues),
                  "events": events,
                  "audio": audio_stats(path, timeline, timeline["end"] - timeline["start"])}
        if quantum is not None:
            report["quantumAudit"] = quantum
        (output / f"{car}.json").write_text(json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False) + "\n")
        shifts = report["events"]["shifts"]
        peak = report["events"].get("preUpshiftPeak") or {}
        print(car, f"{report['audio']['durationSec']:.2f} s", "shifts", [(s["fromGear"], s["toGear"]) for s in shifts],
              "pre-upshift RPM", round(peak.get("rpm", 0)), "gap frames",
              sum(gap["frames"] for gap in timeline["gaps"]), "overlap frames",
              sum(overlap["frames"] for overlap in timeline["overlaps"]), drive["problem"] or "", flush=True)
        playback_sources = {entry["path"] for entry in audio_responses
                            if Path(entry["path"]).suffix in (".ogg", ".mp3", ".wav")}
        # The shared surface/pressure atlas is loaded only by driving. The
        # single donor bank and shift-slice checks still apply independently.
        playback_sources.discard('/assets/audio/traction/tread.mp3')
        native_up = {s["slice"] for s in events["nativeShifts"] if s["toGear"] > s["fromGear"]}
        native_down = {s["slice"] for s in events["nativeShifts"] if s["toGear"] < s["fromGear"]}
        native_failed = args.expect_native and (
            drive["final"].get("engineAudioStatus") != "native-ready"
            or len(playback_sources) != 1
            or not next(iter(playback_sources), "").startswith(f"/assets/audio/sound/{car}.")
            or len(events["nativeShifts"]) != len(shifts) or len(native_up) != 1 or len(native_down) != 1
            or bool(native_up & native_down))
        delivery = timeline["delivery"]
        continuous = not (timeline["gaps"] or timeline["overlaps"] or delivery["overflow"] or delivery["inactiveQuanta"]
                          or delivery["framesReceived"] != timeline["end"] - timeline["start"])
        if quantum is not None:
            continuous = continuous and all(quantum[key] for key in (
                "sequenceContinuous", "witnessContinuous", "currentFrameContinuous"))
            print(car, "sequence", quantum["sequenceContinuous"], "source witness", quantum["witnessContinuous"],
                  "currentFrame", quantum["currentFrameContinuous"], flush=True)
        high_speed = report["audio"]["highSpeed"]["longest"] or {}
        sustain_failed = args.min_high_speed_seconds > 0 and (
            high_speed.get("driveSec", 0) < args.min_high_speed_seconds
            or continuous and high_speed.get("maxQuietMs", 0) > 20)
        if native_failed or sustain_failed:
            print(car, f"native verification passed={not native_failed}; "
                  f"longest {HIGH_SPEED_KMH}+ km/h segment {high_speed.get('driveSec', 0):.2f} sim s", flush=True)
        valid = not (native_failed or sustain_failed or issues or drive["problem"] or not report["audio"]["rms"]
                     or report["audio"]["clippedSamples"] or not report["events"]["unbrakedCoast"]
                     or report["events"]["acceleratingObservedThrottlePeak"] <= .5)
        return valid, continuous


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8090")
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--circuit", default="desert")
    parser.add_argument("--target", type=float, default=174)
    parser.add_argument("--quality", choices=("low", "high"), default="low")
    parser.add_argument("--viewport", type=int, nargs=2, default=(720, 405), metavar=("WIDTH", "HEIGHT"))
    parser.add_argument("--hold", type=float, default=.35,
                        help="Seconds to keep driving on throttle after the first automatic upshift")
    parser.add_argument("--expect-native", action="store_true", help="Require the selected vehicle's native Sound bank")
    parser.add_argument("--min-high-speed-seconds", type=float, default=0,
                        help=f"Require one on-course segment at {HIGH_SPEED_KMH}+ km/h with continuous PCM")
    parser.add_argument("--strict-pcm", action="store_true", help="Reject takes with any missing or repeated PCM quantum")
    parser.add_argument("--quantum-audit", action="store_true",
                        help="Write untouched limiter quanta and verify sequence, native sample witness and currentFrame")
    parser.add_argument("--retry-pcm", type=int, default=0,
                        help="Retry only invalid captures caused by PCM transport or clock discontinuities")
    parser.add_argument("--capture-latency", choices=("interactive", "balanced", "playback"),
                        help="Override Chrome output buffering for capture only; report actual device latency separately")
    parser.add_argument("--device-output", action="store_true", help="Use normal Chrome speaker output during capture")
    parser.add_argument("--silent-sink", action="store_true", help="Render Web Audio without an output device")
    parser.add_argument("--serial-tap", action="store_true", help="Capture via an unmodified stereo pass-through")
    parser.add_argument("--warm-drive", action="store_true",
                        help="Warm the game and GPU with an unrecorded drive, then return to the menu")
    parser.add_argument("--telemetry", choices=("pad", "state"), default="pad",
                        help="Read native game telemetry (state) or applied pad inputs for an older build (pad)")
    parser.add_argument("--only", nargs="+", choices=CARS)
    parser.add_argument("--angle", choices=("metal",), help="Require hardware ANGLE Metal in the capture browser")
    parser.add_argument("--chrome", default=os.environ.get(
        "CHROME_BIN", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"))
    args = parser.parse_args()
    if urlsplit(args.url).hostname not in ("localhost", "127.0.0.1", "::1"):
        parser.error("Use a local static server")
    if args.retry_pcm < 0 or args.retry_pcm and not args.strict_pcm:
        parser.error("--retry-pcm must be nonnegative and requires --strict-pcm")
    if args.quantum_audit and not args.strict_pcm:
        parser.error("--quantum-audit requires --strict-pcm")
    if args.silent_sink and args.device_output:
        parser.error("--silent-sink cannot be combined with --device-output")
    if min(args.viewport) <= 0:
        parser.error("--viewport must have positive dimensions")
    if not math.isfinite(args.min_high_speed_seconds) or args.min_high_speed_seconds < 0:
        parser.error("--min-high-speed-seconds must be a nonnegative number")
    cars = args.only or CARS
    args.output.mkdir(parents=True, exist_ok=True)
    if args.strict_pcm and any((args.output / f"{car}.wav").exists() for car in cars):
        parser.error("A verified take exists for one of these cars. Choose a new output folder or narrower --only.")
    failed = []
    chromium_args = ["--enable-gpu", "--autoplay-policy=no-user-gesture-required"]
    if args.angle:
        chromium_args.append(f"--use-angle={args.angle}")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=args.chrome, headless=True,
            ignore_default_args=["--mute-audio"] if args.device_output else None,
            args=chromium_args)
        try:
            for car in cars:
                try:
                    for attempt in range(args.retry_pcm + 1):
                        if args.strict_pcm:
                            attempts = args.output / "attempts" / car
                            attempts.mkdir(parents=True, exist_ok=True)
                            output = Path(tempfile.mkdtemp(prefix="take-", dir=attempts))
                        else:
                            output = args.output
                        valid, continuous = capture(browser, args, car, output)
                        if not valid or continuous or not args.strict_pcm:
                            break
                        print(car, f"discontinuous PCM on attempt {attempt + 1}; retained at {output}", flush=True)
                    if valid and args.strict_pcm and continuous:
                        for extension in ("wav", "json"):
                            source = output / f"{car}.{extension}"
                            source.replace(args.output / source.name)
                    elif not valid or args.strict_pcm and not continuous:
                        failed.append(car)
                except Exception as error:
                    print(f"{car}: {error}", flush=True)
                    failed.append(car)
        finally:
            browser.close()
    if failed:
        raise SystemExit(f"Incomplete cases: {', '.join(failed)}")


if __name__ == "__main__":
    main()
