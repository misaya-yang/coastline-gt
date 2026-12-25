"""Render the production eight-car mixer in local Chrome OfflineAudioContext.

Usage: python tests/audio/engine-dyno.py --url http://127.0.0.1:8091 --out /tmp/dyno/before
Dependencies: Playwright, NumPy and an installed Google Chrome or Chromium.
"""

import argparse
import base64
import hashlib
import itertools
import json
import math
import os
from pathlib import Path
import shutil
from urllib.parse import urlsplit
from urllib.request import urlopen
import wave

import numpy as np
from playwright.sync_api import sync_playwright


PHASES = {
    'idle': (0.00, .72),
    'light': (.72, 2.06),
    'heavy': (2.06, 3.40),
    'overrun': (3.40, 4.94),
    'sweep': (4.94, 8.50),
    'limiter': (8.50, 9.35),
    'upshift': (9.35, 10.47),
    'downshift': (10.47, 11.75),
}
CYLINDERS = {'930':6, 'svj':12, 'f40':8, 'gt3':6, 'chiron':16, 'r8':10, 'amggt':8, 'gtr':6}
CATALOG = '''async () => {
  const {GAME_CATALOG} = await import('/src/catalog/game-catalog.mjs');
  const {VEHICLE_DYNAMICS} = await import('/src/driving/physics.mjs');
  return GAME_CATALOG.cars.map(({id,label,physicsModel}) => ({id,label,physicsModel,...VEHICLE_DYNAMICS[physicsModel]}));
}'''
RENDER = '''async ({car, sampleRate, phases, fixedRpm, low, timingOnly=false}) => {
  const {createAudio} = await import('/src/presentation/audio.mjs');
  const NativeContext = window.OfflineAudioContext;
  const native = {
    audio: window.AudioContext,
    fetch: window.fetch,
  };
  const frameBatch = 6 * 128;
  const step = frameBatch / sampleRate;
  const frameCount = Math.ceil(phases.downshift[1] * sampleRate);
  const cap = car.red + 50; // The published production physical RPM clamp.
  const capSpeed = car.tops[3] * cap / car.red;
  const postShiftSpeed = .64 * car.tops[3];
  const targetUp = capSpeed / car.tops[4] * car.red;
  const targetDownBefore = postShiftSpeed / car.tops[4] * car.red;
  const targetDown = postShiftSpeed / car.tops[3] * car.red;
  const files = [];
  const requested = new Set();
  const fileBuffers = new WeakMap();
  const decodedBuffers = new WeakMap();
  const decoded = [];
  const played = [];
  const bankTrace = window.fleetBankTrace;
  if (bankTrace) bankTrace.length = 0;
  let context;
  let mixer;

  function inputAt(t) {
    const d = {
      rpm: fixedRpm, gear: 3, speed: car.tops[3] * fixedRpm / car.red,
      redline: car.red, throttle: .20, brake: 0, accel: 0, shifting: false,
      surface: 'asphalt', roadRoughness: .055, slip: 0, rearScrub: 0, frontScrub: 0,
      impact: 0, shoulderRatio: 0, grassRatio: 0, boostAmount: 0,
    };
    if (t < phases.idle[1]) return {...d, rpm: car.idle, gear: 1, speed: 0, throttle: 0};
    if (t < phases.light[1]) return d;
    if (t < phases.heavy[1]) return {...d, throttle: .98};
    if (t < phases.overrun[1]) return {...d, throttle: 0, accel: -1.05};
    if (t < phases.sweep[1]) {
      const p = (t - phases.sweep[0]) / (phases.sweep[1] - phases.sweep[0]);
      const rpm = 1800 + p * (car.red - 1800);
      return {...d, rpm, throttle: .98, accel: 1.8, speed: car.tops[3] * rpm / car.red};
    }
    if (t < phases.limiter[1]) return {...d, rpm: cap, speed: capSpeed, throttle: 1};
    if (t < phases.upshift[1]) {
      const age = t - phases.upshift[0];
      const braking = Math.max(0, Math.min(1, (age - .50) / .62));
      const speed = capSpeed + braking * (postShiftSpeed - capSpeed);
      const rpm = targetUp + (cap-targetUp) * Math.exp(-14*age) + (speed-capSpeed)/car.tops[4]*car.red;
      return {...d, gear: 4, rpm, speed, throttle: age < .50 ? .98 : 0,
              brake: braking * .54, accel: braking * -7, shifting: age < car.cut};
    }
    const age = t - phases.downshift[0];
    const rpm = targetDown + (targetDownBefore-targetDown) * Math.exp(-14*age);
    return {...d, rpm, speed: postShiftSpeed, throttle: 0, brake: .36, accel: -4.1,
            shifting: age < .81 * car.cut};
  }

  try {
    // Override only the context factory. The mixer, native speakers/DSP,
    // engine-bank parsing and network requests all follow the app entry point.
    window.AudioContext = class extends NativeContext {
      constructor() { super(2, frameCount, sampleRate); context = this; }
      resume() { return Promise.resolve(); }
      async decodeAudioData(input, ...callbacks) {
        const path = fileBuffers.get(input);
        const result = await NativeContext.prototype.decodeAudioData.call(this,input,...callbacks);
        if (path) {
          decodedBuffers.set(result,path);
          decoded.push({path, duration:result.duration, channels:result.numberOfChannels, rate:result.sampleRate});
        }
        return result;
      }
      createBufferSource() {
        const source = NativeContext.prototype.createBufferSource.call(this);
        const start = source.start.bind(source);
        source.start = (...args) => {
          const result = start(...args);
          const path = source.buffer && decodedBuffers.get(source.buffer);
          if (path) played.push({path,time:this.currentTime,offset:args[1] ?? 0,duration:args[2] ?? null});
          return result;
        };
        return source;
      }
    };
    window.fetch = async (input, options) => {
      const url = new URL(input instanceof Request ? input.url : input, location.href);
      const audioFile = url.origin === location.origin && url.pathname.startsWith('/assets/audio/');
      if (audioFile) requested.add(url.pathname);
      const response = await native.fetch.call(window, input, options);
      if (audioFile) {
        files.push({path: url.pathname, status: response.status});
        const read = response.arrayBuffer.bind(response);
        response.arrayBuffer = async () => {
          const input = await read();
          fileBuffers.set(input,url.pathname);
          return input;
        };
      }
      return response;
    };
    const setupStart = performance.now();
    mixer = createAudio({model:car.physicsModel, arcade:true, recorded:true, weather:'clear', low});
    if (!await mixer.start() || !context) throw new Error('Production mixer failed to create a native graph');
    const deadline = performance.now() + 10000;
    const sharedFoley = '/assets/audio/captures/vehicle-events.wav';
    const pending = () => ['loading','unloaded'].includes(mixer.recordingStatus) ||
      (requested.has(sharedFoley) && !decoded.some(item=>item.path===sharedFoley));
    while (pending() && performance.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 6));
    }
    const setupMs = performance.now() - setupStart;
    const stepCount = Math.ceil(frameCount / frameBatch);
    const curve = [];
    const gearEvents = [];
    let previousGear;
    let updateMs = 0;
    function apply(i) {
      const time = i * step;
      const input = inputAt(time);
      if (previousGear!==undefined && previousGear!==input.gear) {
        gearEvents.push({time:context.currentTime, from:previousGear, to:input.gear, rpm:input.rpm});
      }
      previousGear = input.gear;
      if (i % 3 === 0) curve.push([time,input.rpm,input.gear,input.throttle,input.speed,input.shifting]);
      const start = performance.now();
      mixer.update(input, step);
      updateMs += performance.now() - start;
    }
    apply(0);
    const queued = [];
    for (let i = 1; i < stepCount; i++) {
      queued.push(context.suspend(i * step).then(() => {
        apply(i);
        return NativeContext.prototype.resume.call(context);
      }));
    }
    const renderStart = performance.now();
    const [buffer] = await Promise.all([context.startRendering(), Promise.all(queued)]);
    const offlineWallMs = performance.now() - renderStart;
    const mix = {files, decoded, played, gearEvents, setupMs, offlineWallMs, updateMs,
                 curve, state:mixer.recordingStatus, engineState:mixer.engineStatus, model:mixer.engineModel, cap};
    if (bankTrace) mix.bankTrace = bankTrace.slice();
    if(timingOnly)return {frames:buffer.length, ...mix};
    const samples = new Float32Array(buffer.length*2);
    for (let ch=0; ch<2; ch++) {
      const channel = buffer.getChannelData(ch);
      for (let frame=0; frame<buffer.length; frame++) samples[2*frame+ch] = channel[frame];
    }
    const bytes = new Uint8Array(samples.buffer);
    let payload = '';
    for (let i=0; i<bytes.length; i+=24576) payload += String.fromCharCode(...bytes.subarray(i,i+24576));
    return {pcm:btoa(payload), ...mix};
  } finally {
    mixer?.dispose();
    window.AudioContext = native.audio;
    window.fetch = native.fetch;
  }
}'''


def db(value):
    return 20 * math.log10(max(float(value), 1e-10))


def rms(samples):
    return float(np.sqrt(np.mean(samples**2)))


def region(samples, sr, start, end):
    return samples[round(start*sr):round(end*sr)]


def frequency_stats(samples, sr, order):
    x = samples.mean(axis=1)
    nfft = 2 ** math.ceil(math.log2(max(len(x), 32768)))
    band = np.fft.rfftfreq(nfft, 1/sr)
    mag = np.abs(np.fft.rfft(x * np.hanning(len(x)), nfft))
    power = mag**2
    audible = (band >= 35) & (band <= 12000)
    indices = np.nonzero(audible)[0]
    amp = mag[indices]
    freqs = band[indices]
    total = max(1e-20, float(power[audible].sum()))
    centroid = float(np.dot(freqs,power[audible])/total)
    cumulative = np.cumsum(power[audible])
    cutoff = min(len(freqs)-1,int(np.searchsorted(cumulative,.85*total)))
    edges = np.geomspace(40,12000,32)
    octave = np.sqrt(np.asarray([power[(band>=a)&(band<b)].sum()/total for a,b in zip(edges,edges[1:])]))
    harmonic = []
    for number in range(1,9):
        wanted = number*order
        candidates = np.flatnonzero(abs(band-wanted) < max(5.0,wanted*.025))
        if not len(candidates):
            continue
        index = int(candidates[np.argmax(power[candidates])])
        harmonic.append({'order':number, 'expectedHz':wanted, 'peakHz':float(band[index]),
                         'relativeDb':db(mag[index]/max(1e-10,float(amp.max())))})
    return {'rmsDbfs':db(rms(samples)), 'peakDbfs':db(abs(samples).max()),
            'centroidHz':centroid, 'rolloff85Hz':float(freqs[cutoff]),
            'highestPeaksHz':peak_frequencies(mag, band, indices),
            'orders':harmonic, 'bands':octave.tolist()}


def peak_frequencies(mag, frequency, indices):
    indices = indices[(indices>0) & (indices<len(mag)-1)]
    peaks = indices[(mag[indices] >= mag[indices-1]) & (mag[indices] > mag[indices+1])]
    order = peaks[np.argsort(mag[peaks])[-6:][::-1]]
    return list(map(float, frequency[order]))


def envelope(samples, sr):
    block = round(.010*sr)
    point_count = len(samples)//block
    return np.sqrt(np.mean(samples[:point_count*block].reshape(point_count,block,2)**2,axis=(1,2)))


def analyze(samples, sr, car, fixed_rpm, ramp_cap):
    factor = CYLINDERS[car['id']]/120
    result = {}
    for name, rpm in [('idle',car['idle']),('light',fixed_rpm),('heavy',fixed_rpm),('overrun',fixed_rpm),('limiter',ramp_cap)]:
        start,end = PHASES[name]
        result[name] = frequency_stats(region(samples,sr,max(start+.21,end-.65),end-.06),sr,rpm*factor)
    result['loadDeltasDb'] = {
        'heavyMinusLight':result['heavy']['rmsDbfs']-result['light']['rmsDbfs'],
        'heavyMinusOverrun':result['heavy']['rmsDbfs']-result['overrun']['rmsDbfs'],
    }
    start,end = PHASES['sweep']
    result['sweep'] = []
    for t in np.linspace(start+.25,end-.15,16):
        rpm = 1800 + (car['red']-1800)*(t-start)/(end-start)
        stats = frequency_stats(region(samples,sr,t-.08,t+.08),sr,rpm*factor)
        result['sweep'].append({'time':float(t),'inputRPM':float(rpm),'rmsDbfs':stats['rmsDbfs'],
                                'firingOrder':stats['orders'][0]})
    for shift in ('upshift','downshift'):
        t,_ = PHASES[shift]
        previous = rms(region(samples,sr,t-.15,t-.025))
        env = envelope(region(samples,sr,t,t+.25),sr)
        result[shift] = {'beforeDbfs':db(previous),'first250msMinDbfs':db(env.min()),
                         'first250msMaxDbfs':db(env.max()), 'envelopeRms10ms':env.tolist()}
    limit = envelope(region(samples,sr,8.63,9.29),sr)
    result['limiter']['p90OverP10EnvelopeDb'] = db(np.percentile(limit,90)/max(1e-10,np.percentile(limit,10)))
    return result


def cpu_snapshot(cdp):
    processes = cdp.send('SystemInfo.getProcessInfo')['processInfo']
    return {entry['id']:(entry['type'],entry['cpuTime']) for entry in processes}


def cpu_delta(before, after):
    totals = {}
    for pid,(kind,value) in after.items():
        duration = value - before.get(pid,(kind,0))[1]
        totals[kind] = totals.get(kind,0) + max(0,duration)*1000
    return totals


def describe_resource(origin, path):
    with urlopen(origin + path, timeout=10) as response:
        data = response.read()
    return {'path':path,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()}


def write_wav(path, samples, sr):
    pcm = np.rint(np.clip(samples,-1,1)*32767).astype('<i2')
    with wave.open(str(path),'wb') as handle:
        handle.setparams((2,2,sr,0,'NONE','PCM'))
        handle.writeframes(pcm.tobytes())


def require_native_bank(car, tone, sample_rate):
    paths = {item['path'] for item in tone['files'] if item['status'] == 200}
    prefix = f'/assets/audio/sound/{car}.'
    if tone.get('engineState') != 'native-ready' or len(paths) != 1 or not next(iter(paths), '').startswith(prefix):
        raise RuntimeError(f'{car} did not exclusively load its native Sound bank: {paths}, {tone.get("engineState")}')
    path = next(iter(paths))
    recorded = tone['bankTrace']
    loops = [source for source in recorded if source['loop'] and source['path'] == path]
    if len(loops) < 5:
        raise RuntimeError(f'{car} did not schedule the four loaded RPM anchors and coast loop')

    shifts = {}
    for change in tone['gearEvents']:
        if change['time'] < PHASES['upshift'][0]:
            continue
        kind = 'upshift' if change['to'] > change['from'] else 'downshift'
        frame = round(change['time'] * sample_rate)
        shots = [source for source in recorded if not source['loop'] and source['path'] == path
                 and source['capturedFrame'] == frame]
        if not shots:
            raise RuntimeError(f'{car} did not schedule a native sample on the {kind} audio block')
        first = min(shots, key=lambda source: source['startFrame'])
        shifts[kind] = {**first, 'scheduleMs': (first['startFrame'] - frame) * 1000 / sample_rate}
    if (set(shifts) != {'upshift', 'downshift'} or shifts['upshift']['slice'] == shifts['downshift']['slice']):
        raise RuntimeError(f'{car} did not play distinct native upshift and downshift buffers: {shifts}')
    return {'bank': path, 'loopsScheduled': len(loops), 'shiftSamples': shifts}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', required=True, help='Original or current loopback origin')
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--sample-rate', type=int, default=48000)
    parser.add_argument('--only', nargs='+', choices=tuple(CYLINDERS), help='Render only selected vehicles')
    parser.add_argument('--low', action='store_true', help='Set the app lower quality switch')
    parser.add_argument('--expect-native', action='store_true', help='Require the correct Sound bank and native shift samples')
    parser.add_argument('--chrome', type=Path, default=os.environ.get('CHROMIUM_BIN'))
    args = parser.parse_args()
    origin = args.url.rstrip('/')
    endpoint = urlsplit(origin)
    if endpoint.scheme != 'http' or endpoint.hostname not in ('127.0.0.1','localhost','::1') or endpoint.path:
        parser.error('--url must be a loopback HTTP origin without a path')
    if not 8000 <= args.sample_rate <= 192000:
        parser.error('--sample-rate must be between 8000 and 192000 Hz')
    args.out.mkdir(parents=True,exist_ok=True)
    executable = args.chrome or shutil.which('google-chrome') or shutil.which('chromium')
    mac_chrome = Path('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    if not executable and mac_chrome.exists():
        executable = mac_chrome
    if not executable:
        parser.error('Local Chrome not found. Supply --chrome or CHROMIUM_BIN.')
    report = {'origin':origin, 'sampleRate':args.sample_rate, 'quality':'low' if args.low else 'standard',
              'phases':PHASES, 'fixedRpm':4200, 'cars':{}, 'resources':{}}
    report['timing'] = ('Chrome offline render wall time includes native DSP and timeline scheduling; '
                        'CDP process CPU deltas include browser/renderer work such as PCM serialization. '
                        'Neither is the real-time audio callback budget.')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=str(executable), channel='chrome',
                                     args=['--disable-gpu','--disable-dev-shm-usage'])
        report['browser'] = browser.version
        cdp = browser.new_browser_cdp_session()
        page = browser.new_page()
        if args.expect_native:
            page.add_init_script(path=Path(__file__).with_name('trace-sound-bank.js'))
        harness = origin + '/__coastline_engine_dyno__'
        page.route(harness,lambda route: route.fulfill(content_type='text/html', body='<!doctype html><title>Coastline GT engine dyno</title>'))
        page.goto(harness)
        cars = page.evaluate(CATALOG)
        if {car['id'] for car in cars} != set(CYLINDERS):
            raise RuntimeError('The served game catalogue is not the expected eight-car fleet')
        if args.only:
            cars = [car for car in cars if car['id'] in args.only]

        for car in cars:
            car_id = car['id']
            before = cpu_snapshot(cdp)
            tone = page.evaluate(RENDER,{'car':car,'sampleRate':args.sample_rate,'phases':PHASES,
                                         'fixedRpm':report['fixedRpm'],'low':args.low})
            cpu = cpu_delta(before,cpu_snapshot(cdp))
            if args.expect_native:
                tone['nativeEvidence'] = require_native_bank(car_id, tone, args.sample_rate)
            samples = np.frombuffer(base64.b64decode(tone.pop('pcm')),dtype='<f4').reshape(-1,2).astype(np.float64)
            if not np.isfinite(samples).all() or abs(samples).max() <= 1e-6:
                raise RuntimeError(f'{car_id} produced nonfinite or silent PCM')
            clipped_frames = int(np.any(abs(samples)>=1,axis=1).sum())
            spectra = analyze(samples,args.sample_rate,car,report['fixedRpm'],tone['cap'])
            if args.expect_native and (clipped_frames or min(spectra['loadDeltasDb'].values()) <= 0):
                raise RuntimeError(f'{car_id} clipped or did not increase level under heavy load at fixed RPM')
            wav_name = f'{car_id}.wav'
            write_wav(args.out/wav_name,samples,args.sample_rate)
            duration = len(samples)/args.sample_rate
            physical = {key:car[key] for key in ('id','label','physicsModel','idle','red','tops','cut')}
            report['cars'][car_id] = {
                **tone, 'physical':physical, 'spectra':spectra, 'wav':wav_name,
                'pcmDurationSeconds':duration,'peak':float(abs(samples).max()),
                'maxStep':float(abs(np.diff(samples,axis=0)).max()),
                'clippedFrames':clipped_frames,
                'dcMax':float(abs(samples.mean(axis=0)).max()), 'processCpuMs':cpu,
                'offlineWallMsPerAudioSecond':tone['offlineWallMs']/duration,
            }
            print(f"{car_id} {tone['state']}: heavy {spectra['heavy']['rmsDbfs']:.1f} dBFS, "
                  f"redline {car['red']} RPM, {tone['offlineWallMs']:.1f} ms / {duration:.2f} s", flush=True)

        network = page.evaluate("performance.getEntriesByType('resource').map(x=>x.name)")
        audio_paths = {urlsplit(url).path for url in network if url.startswith(origin+'/assets/audio/') or
                       url.startswith(origin+'/src/presentation/audio.mjs')}
        for car in report['cars'].values():
            audio_paths.update(item['path'] for item in car['files'] if item['status']==200)
        report['resources'] = {path:describe_resource(origin,path) for path in sorted(audio_paths)}
        for car in report['cars'].values():
            car['engineBankBytes'] = sum(report['resources'][path]['bytes'] for path in
                                         {item['path'] for item in car['files']} if path in report['resources'])
        browser.close()
    report['spectralDistances'] = {}
    for phase in ('light','heavy','overrun'):
        report['spectralDistances'][phase] = [
            {'a':a,'b':b,'distance':float(np.linalg.norm(np.subtract(report['cars'][a]['spectra'][phase]['bands'],
                                                                     report['cars'][b]['spectra'][phase]['bands'])))}
            for a,b in itertools.combinations(report['cars'],2)
        ]
    (args.out/'metrics.json').write_text(json.dumps(report,indent=2)+'\n')
    print(args.out/'metrics.json',flush=True)


if __name__ == '__main__':
    main()
