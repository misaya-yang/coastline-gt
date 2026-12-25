#!/usr/bin/env python3
"""Build the local vehicle transient bank from two pinned Freesound previews."""
import argparse
import array
import hashlib
from pathlib import Path
import subprocess
import sys
import wave

ROOT = Path(__file__).resolve().parents[2]
RATE = 24_000
SOURCES = {
    "629324.mp3": "0105e080c9f1195ce6b0bdff2d2b9f0ff3447e2f1751f21d8eb127cc08aea804",
    "659544.mp3": "a87bb8d8f60a069e3abeffd2c455594028b386597507597e681cf02c95c71690",
}
CLIPS = [
    # Input, source start and length (s), filter, fade in and out (s), target peak.
    ("629324.mp3", .426, .224, "highpass=f=120,lowpass=f=6400", .003, .056, .68),
    ("629324.mp3", .973, .220, "highpass=f=120,lowpass=f=6400", .003, .052, .68),
    ("659544.mp3", 1.045, .420, "pan=mono|c0=0.5*c0+0.5*c1,highpass=f=1800,lowpass=f=9200", .012, .096, .68),
]


def build_clip(input_dir, clip):
    name, start, duration, filters, fade_in, fade_out, peak = clip
    framing = f"afade=t=in:d={fade_in},afade=t=out:st={duration-fade_out}:d={fade_out}"
    raw = subprocess.check_output([
        "ffmpeg", "-nostdin", "-v", "error", "-ss", str(start), "-i", str(input_dir / name),
        "-af", f"aresample={RATE},atrim=duration={duration},{filters},{framing}",
        "-ar", str(RATE), "-ac", "1", "-f", "f32le", "-",
    ])
    frames = array.array("f")
    frames.frombytes(raw)
    if sys.byteorder != "little":
        frames.byteswap()
    if len(frames) != round(duration * RATE):
        raise ValueError(f"Invalid frame count for {name} at {start:g} seconds")
    amplitude = max(map(abs, frames))
    if amplitude < 0.0001:
        raise ValueError(f"Missing recording signal for {name} at {start:g} seconds")
    pcm = array.array("h", (round(sample * peak * 32767 / amplitude) for sample in frames))
    pcm[0] = pcm[-1] = 0
    if sys.byteorder != "little":
        pcm.byteswap()
    return pcm.tobytes()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input_dir", type=Path)
    parser.add_argument("--output", type=Path, default=ROOT / "assets/audio/captures/vehicle-events.wav")
    args = parser.parse_args()
    for name, expected in SOURCES.items():
        digest = hashlib.sha256((args.input_dir / name).read_bytes()).hexdigest()
        if digest != expected:
            raise SystemExit(f"{name}: input SHA-256 does not match source lock")
    clips = [build_clip(args.input_dir, clip) for clip in CLIPS]
    with wave.open(str(args.output), "wb") as target:
        target.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        target.writeframes(b"".join(clips))
    print(f"{args.output}: {args.output.stat().st_size} bytes, SHA-256 "
          f"{hashlib.sha256(args.output.read_bytes()).hexdigest()}")


if __name__ == "__main__":
    main()
