# Eight-player-car sound design

Engine architecture and per-car references are documented in [ENGINE.md](ENGINE.md).

The game calls `createAudio({model: car.model, arcade: true, recorded: true})` with the catalog physics ID. Each configured Sound bank is selected by that ID and decoded after the player enables audio. The manifest in `sound/banks.mjs` lists the asset URL and start/end times in seconds, plus each loop's reference RPM. The default output follows actual telemetry RPM and blends clip layers using load, engine braking, and boost pressure. The current camera changes exhaust filtering and stereo position. The gearbox schedules separate shift clips on the Web Audio clock.

The old engine graph provides the fallback when the selected bank is unavailable. The shared selector and compressor-release bank supplies its short accents. The R8 and SVJ fallback voices have supplemental exhaust textures over calibrated RPM ranges. Explicit `engineBank` playback and the original update/hit/cue/pause/mute/dispose interface remain supported.

## Fallback voices

| Car | Sound material | Deliberate character |
|---|---|---|
| 930 | Synthesized air-cooled turbo flat-six | Rough-header rasp, long single-turbo rise and dump on lift, long upshift |
| SVJ | Synthesized naturally aspirated V12 with CC0 Murciélago texture | High exhaust register, mild cyclic pressure variation, brief torque cut and collector crack |
| F40 | Synthesized flat-plane twin-turbo V8 | Even-bank firing, upper midrange rasp, delayed boost, pronounced release |
| GT3 | Synthesized naturally aspirated flat-six | Unmuffled upper induction band, crisp short shift |
| Chiron | Synthesized W16 | Sixteen centered pressure events per four-stroke cycle, low-order rumble and subdued turbo layer |
| R8 | Synthesized V10 with CC BY 4.0 R8 exhaust texture | Alternating 54° / 90° V10 pressure pulses with a recorded R8 texture across the middle RPM bands |
| AMG GT | Synthesized cross-plane twin-turbo V8 | Unequal bank intervals for a burble, low collector resonance and shorter shifts |
| GT-R | Synthesized twin-turbo V6 | Stronger spool/vent and medium-range exhaust; distinct from both flat-sixes |

The engine graph approximates envelope, timbre and rev match from game telemetry. Front scrub, rear howl, shoulder/road noise and material-dependent contact remain outside engine playback. See [source licenses](CREDITS.md) and the [capture build notes](../../tools/audio-captures/README.md) for the fallback inputs and reproducible transforms. Run `python3 tests/audio/test-fleet-audio.py` for the fallback Chromium regression.

---

# Murciélago V12 engine bank

Source: cheesepuff, Freesound IDs [112075](https://freesound.org/people/cheesepuff/sounds/112075/) and [112076](https://freesound.org/people/cheesepuff/sounds/112076/). Both sound pages declare [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) and describe the author's recording at a Lamborghini dealership. The source bytes came from Freesound's public HQ player MP3s. These are microphone recordings of unloaded idle and revving, not calibrated dyno stems; the engine game's RPM/pedal mapping gives an approximation of sustained operation. No other audio, vehicle physics or branding is taken from a third-party game.

Five loop regions in a 24 kHz mono 16-bit PCM file; band-limited, pitch drift corrected, loop seams phase matched with overlapping ends, and leveled with headroom. The anchors are estimated exhaust firing frequency rather than quoted dashboard RPM.

| Freesound ID | Source interval (seconds) | Approx. firing Hz | First PCM frame | Frame count |
| --- | ---: | ---: | ---: | ---: |
| 112075 | 4.760–5.050 | 119.28 | 60 | 4829 |
| 112076 | 0.290–0.730 | 144.88 | 5009 | 7951 |
| 112076 | 1.391–1.475 | 256.69 | 13080 | 1122 |
| 112076 | 4.590–4.775 | 478.67 | 14322 | 3610 |
| 112076 | 2.038–2.215 | 700.56 | 18052 | 3700 |

## Using the mixer

- Legacy integration (preserved for A/B) was `createAudio({cylinders:12,arcade:true,recorded:true})`. Start in a player gesture. `update({rpm,redline,throttle,gear,brake,shifting,boostActive,boostAmount,speed,slip,...},dt)` is unchanged. Both impact cue paths remain available.
- The voice is separated from road/tyre/UI sounds. The PCM fetch never blocks the game, and it stays quiet if it fails rather than switching to a fabricated engine. Inspect `recordingStatus` (unloaded/loading/ready/unavailable).
- A future engine can be mounted without changing the frame loop: provide `engineBank:{url,sampleRate,pulsesPerRev,arcadeRedline,anchors}` with a co-located mono 16-bit RIFF WAV and sorted, non-overlapping `[firingHz,firstFrame,frameCount]` regions. Playback can phase-align a coherent region ending on whole measured firing cycles. Prefer actual independently recorded RPM and load layers for future additions; this one bank has no measured load axis.
- Baseline is selected by `recordedMix:'baseline'`. The comparison script runs the same 60 Hz speed / RPM / gear / pedal trace for each voice, then matches a single constant gain on a wide-open hold. Lift and restart of throttle at the same RPM make the dynamics audible without mistaking falling RPM for load response.

The test and demonstration need no browser, account or game runtime dependencies. If `web-audio-engine@0.13.4` is installed in a separate QA directory:

```sh
node test-vehicle-audio.mjs /tmp/audio-qa/node_modules/web-audio-engine /tmp/audio-ab
```

This writes two WAVs, a combined A→B version, the exact shared input trace, and measured segment levels. The original CC0 asset is unmodified. Dynamic playback colors the recorded sound based on simulated throttle and gear; it is **not** a claim to have measured the Murciélago under road load or inside the cabin.
