# Rebuild the vehicle recordings

The [distributed credits](../../assets/audio/captures/CREDITS.md) identify the authors, source listings, modifications and public-domain dedication. The exact transcode inputs here are the source listings' publicly served high-quality MP3 previews. Freesound keeps its original uploaded WAVs behind account sign-in. The hashes below identify the downloaded preview bytes.

| Save as | Source input | SHA-256 |
|---|---|---|
| `629324.mp3` | [Original source's HQ preview for gear select.wav](https://cdn.freesound.org/previews/629/629324_13885154-hq.mp3) | `0105e080c9f1195ce6b0bdff2d2b9f0ff3447e2f1751f21d8eb127cc08aea804` |
| `659544.mp3` | [Original source's HQ preview for Turbo Spooling and Blow Off.WAV](https://cdn.freesound.org/previews/659/659544_13241413-hq.mp3) | `a87bb8d8f60a069e3abeffd2c455594028b386597507597e681cf02c95c71690` |

Save both files outside the repository and pass their directory to the rebuild script. The script checks both hashes before processing any excerpts. Python 3.9+ and FFmpeg are required only for rebuilding.

```sh
python3 tools/audio-captures/build-bank.py /path/to/input-directory
```

FFmpeg 9.0.2 produced `assets/audio/captures/vehicle-events.wav` with SHA-256 `accfe4c147fa56cbfea9a371203d3ae6fd919c93c4936873acd4a07db96f610d`. The bank contains 20,736 frames. The clips have zero-valued boundary samples and 0.68 full-scale peaks. The selector transients retain energy primarily below 400 Hz. The pressure-release excerpt has a descending chirp around 3.8 to 3.3 kHz and broadband high-frequency energy. These are offline waveform measurements.

## Audi R8 exhaust texture

Save Jonas Jocys's [public HQ preview](https://cdn.freesound.org/previews/457/457733_1900571-hq.mp3) as `457733.mp3`. Its SHA-256 is `725985a6aece34d177a23d8bb18cefac797a3510b4451502a4bf27fcbd37afe2`. [Original recording and CC BY 4.0 grant](https://freesound.org/people/Jonas_Jocys/sounds/457733/)

```sh
python3 tools/audio-captures/build-r8-engine.py /path/to/457733.mp3
```

The rebuild uses NumPy 2.4.1, SciPy 1.18.1 and FFmpeg 9.0.2. It analyzes 0.54 s excerpts starting at 19.40, 35.20, 44.60 and 50.40 seconds, using the first channel. Each loop wraps over a whole waveform period with an overlapping crossfade. The 157.3, 230.2, 273.0 and 338.8 Hz playback keys are keyed harmonics used to follow the simulation's V10. They are acoustic fits. The recording contains no accompanying readings for RPM or vehicle load. The sample excludes the louder bursts with possible clipping and has no verified high-RPM track or load sweep.

The packaged 24 kHz, mono PCM16 bank has 24,889 frames and is 49,822 bytes. Its SHA-256 is `c0580d63d6ced42e1a80d1fdc43485b6697c4f22dbb7004f209e9f2273c62fcb`.
