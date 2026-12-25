#!/usr/bin/env python3
"""Build supplemental R8 loops from the author-licensed field recording."""
import argparse
import hashlib
from pathlib import Path
import subprocess
import wave

import numpy as np
from scipy.signal import butter, sosfiltfilt

ROOT = Path(__file__).resolve().parents[2]
RATE = 24_000
ANALYSIS_SIZE = 131_072
INPUT_SHA = "725985a6aece34d177a23d8bb18cefac797a3510b4451502a4bf27fcbd37afe2"
# Source seconds, nominal period in Hz, ratio to the keyed game firing frequency.
CLIPS = [(19.40, 15.7, 10), (35.20, 23.0, 10), (44.60, 27.3, 10), (50.40, 33.9, 10)]


def make_loop(track, seconds, period_hz, key_order, filters):
    start = round(seconds * RATE)
    frames = track[start:start + round(.54 * RATE)]
    if len(frames) != round(.54 * RATE) or np.max(np.abs(frames)) > .12:
        raise ValueError(f"Expected steady unclipped engine note at {seconds:.2f} seconds")
    sample = sosfiltfilt(filters, frames)
    spectrum = np.abs(np.fft.rfft(sample * np.hanning(len(sample)), ANALYSIS_SIZE))
    bins_per_hz = ANALYSIS_SIZE / RATE
    expected = period_hz * key_order
    low, high = round((expected - 4) * bins_per_hz), round((expected + 4) * bins_per_hz)
    frequency = int(low + np.argmax(spectrum[low:high+1])) / bins_per_hz
    # Use integer multiples of the full observed harmonic period, then smooth
    # the overlap across one full period. Offsets never split the firing figure.
    period = RATE * key_order / frequency
    cycles = max(4, round(.26 * RATE / period))
    length = round(cycles * period)
    overlap = round(period)
    chunk = np.interp(np.arange(length + overlap) * cycles * period / length + RATE * .04,
                      np.arange(len(sample)), sample)
    fade = .5 - .5 * np.cos(np.linspace(0, np.pi, overlap))
    result = np.concatenate([chunk[overlap:length],
                             chunk[length:] * (1 - fade) + chunk[:overlap] * fade])
    result -= result.mean()
    # Rotate each loop to one firing phase for overlap at equal RPM.
    cycle_count = cycles * key_order
    angle = np.arange(length) * (2 * np.pi * cycle_count / length)
    phase = np.angle(np.dot(result, np.exp(-1j * angle)))
    result = np.roll(result, -round((-np.pi / 2 - phase) * length / (2 * np.pi * cycle_count)))
    result *= min(.76 / np.max(np.abs(result)), .14 / np.sqrt(np.mean(result * result)))
    pcm = np.rint(result * 32767).astype("<i2")
    return round(cycle_count * RATE / length, 6), pcm


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("preview", type=Path)
    parser.add_argument("--output", type=Path, default=ROOT / "assets/audio/captures/r8-engine.wav")
    args = parser.parse_args()
    if hashlib.sha256(args.preview.read_bytes()).hexdigest() != INPUT_SHA:
        raise SystemExit("Preview SHA-256 does not match source lock")
    audio = subprocess.check_output([
        "ffmpeg", "-nostdin", "-v", "error", "-i", str(args.preview),
        "-af", "pan=mono|c0=c0", "-ar", str(RATE), "-f", "f32le", "-",
    ])
    track = np.frombuffer(audio, "<f4")
    filters = butter(2, [56, 6800], fs=RATE, btype="bandpass", output="sos")
    loops = [make_loop(track, *clip, filters) for clip in CLIPS]
    start = 0
    with wave.open(str(args.output), "wb") as bank:
        bank.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        for (seconds, _, _), (frequency, pcm) in zip(CLIPS, loops):
            print(f"{seconds:.2f}s : [{frequency}, {start}, {len(pcm)}]")
            bank.writeframesraw(pcm.tobytes())
            start += len(pcm)
    print(f"{args.output.stat().st_size} bytes, SHA-256 {hashlib.sha256(args.output.read_bytes()).hexdigest()}")


if __name__ == "__main__":
    main()
