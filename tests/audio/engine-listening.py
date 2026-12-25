"""Package the eight-car comparison as a portable file:// listening page."""

import argparse
import base64
import json
import math
from pathlib import Path
import shutil
import wave

import numpy as np


CARS = [
    ('930','911 Turbo 930','单涡轮 H6'), ('svj','Coastline GT SVJ','自然吸气 V12'),
    ('f40','Ferrari F40','双涡轮平面曲轴 V8'), ('gt3','911 GT3 991','自然吸气 H6'),
    ('chiron','Bugatti Chiron','四涡轮 W16'), ('r8','Audi R8','自然吸气 V10'),
    ('amggt','Mercedes-AMG GT','双涡轮十字曲轴 V8'), ('gtr','Nissan GT-R','双涡轮 V6'),
]
PHASE_LABELS = {
    'idle':'怠速', 'light':'轻载', 'heavy':'重载', 'overrun':'反拖', 'sweep':'扫转',
    'limiter':'限转', 'upshift':'升挡', 'downshift':'降挡', 'acceleration':'扫转',
    'lift':'收油', 'brakeAssist':'制动', 'afterDownshift':'降挡后', 'highSpeed':'持续高速',
}
FREQUENCY = np.geomspace(40, 12000, 72)
MIN_DB = -86
MAX_DB = -16
STEP = .064


def encode(values):
    return base64.b64encode(values.tobytes()).decode('ascii')


def spectral_data(samples, rate):
    fft_size = 4096
    hop = round(rate*STEP)
    padded = np.pad(samples,((fft_size//2,fft_size//2),(0,0)))
    frames = np.lib.stride_tricks.sliding_window_view(padded,fft_size,axis=0)[::hop]
    window = np.hanning(fft_size)
    fft = np.fft.rfft(frames*window,axis=-1) * (2/window.sum())
    power = np.mean(abs(fft)**2,axis=1)
    hz = np.fft.rfftfreq(fft_size,1/rate)
    spacing = FREQUENCY[1]/FREQUENCY[0]
    widths = FREQUENCY*np.sqrt(spacing)
    values = np.empty((len(power),len(FREQUENCY)),dtype=np.float32)
    for j,(centre,high) in enumerate(zip(FREQUENCY,widths)):
        if centre>hz[-1]:
            values[:,j] = 0
            continue
        inside = (hz>=centre*centre/high)&(hz<high)
        if inside.any():
            values[:,j] = power[:,inside].max(axis=1)
        else:
            index = min(len(hz)-2,int(np.searchsorted(hz,centre))-1)
            fraction = np.clip((centre-hz[index])/(hz[index+1]-hz[index]),0,1)
            values[:,j] = power[:,index]*(1-fraction)+power[:,index+1]*fraction
    levels = 10*np.log10(np.maximum(values,1e-14))
    quantized = np.rint(255*np.clip((levels-MIN_DB)/(MAX_DB-MIN_DB),0,1)).astype('uint8')
    return {'bands':encode(quantized),'frames':len(quantized),'hop':hop/rate}


def point(time, raw, label, kind):
    return {'t':round(time,4),'label':label,'kind':kind,**raw}


def dyno_meta(metrics, car):
    trace = metrics['cars'][car]
    events = [point(section[0],{'end':section[1]},PHASE_LABELS[name],name)
              for name,section in metrics['phases'].items() if name not in ('upshift','downshift')]
    curve = trace['curve']
    gear_events = trace.get('gearEvents')
    if gear_events is None:
        step = (curve[1][0]-curve[0][0])/3
        gear_events = []
        for previous,current in zip(curve,curve[1:]):
            if current[0]<=8 or previous[2]==current[2]:
                continue
            kind = 'upshift' if current[2]>previous[2] else 'downshift'
            expected = metrics['phases'][kind][0]
            when = next((clip['time'] for clip in trace.get('played',[]) if clip['offset']<.3 and abs(clip['time']-expected)<.10),
                        math.ceil(expected/step)*step)
            gear_events.append({'time':when,'from':previous[2],'to':current[2],'rpm':current[1]})
    for change in gear_events:
        if change['time']<=8:
            continue
        kind = 'upshift' if change['to']>change['from'] else 'downshift'
        events.append(point(change['time'],{'rpm':round(change['rpm'])},
                            f"{PHASE_LABELS[kind]} {change['from']}→{change['to']}",kind))
    values = [[round(t,4),round(rpm),gear,round(kmh*3.6,1),round(throttle,2)]
              for t,rpm,gear,throttle,kmh,_ in curve]
    stats = {'redline':trace['physical']['red'],'peakRpm':max(row[1] for row in values),
             'detail':f"{metrics['fixedRpm']} RPM 同转速负载比较 · Chrome 离线 Web Audio"}
    if trace.get('nativeEvidence'):
        stats['detail'] += ' · 车型独立音库'
    return events,values,stats


def drive_meta(record):
    timeline = record['timeline']
    names = {name:i for i,name in enumerate(record['columns'])}
    rate = timeline['sampleRate']
    start_frame = timeline['start']
    values = []
    events = []
    phase_before = None
    is_excerpt = 'captureSource' in record
    for row in timeline['rows']:
        t = max(0,(row[names['audioFrame']]-start_frame)/rate)
        phase = row[names['phase']]
        if phase!=phase_before and phase in ('idle','acceleration','lift','brakeAssist') and not is_excerpt:
            events.append(point(t,{},PHASE_LABELS[phase],phase))
        phase_before = phase
        if not values or t-values[-1][0]>=.043:
            values.append([round(t,4),round(row[names['rpm']]),row[names['gear']],
                           round(row[names['kmh']],1),round(row[names['throttle']],2)])
    for change in record['events']['shifts']:
        at = change['at']
        following,prior = change['toGear'],change['fromGear']
        kind = 'upshift' if following>prior else 'downshift'
        events.append(point(at['audioSec'],{'rpm':round(at['rpm'])},f'{PHASE_LABELS[kind]} {prior}→{following}',kind))
    peak = record['events'].get('preUpshiftPeak')
    if peak:
        events.append(point(peak['audioSec'],{'rpm':round(peak['rpm'])},'升挡前转速峰值','peak'))
    high_speed = record.get('audio',{}).get('highSpeed',{}).get('longest')
    if high_speed and high_speed['driveSec'] >= 2:
        events.append(point(high_speed['startAudioSec'],{'end':high_speed['endAudioSec']},
                            f"持续高速 {high_speed['driveSec']:.1f}s",'highSpeed'))
    redline = round(max(row[names['redline']] for row in timeline['rows']))
    location = '赤岩台地' if record['case']['circuit']=='desert' else record['case']['circuit']
    sky = {'clear':'晴天','rain':'雨天','fog':'雾天'}.get(record['case']['weather'],record['case']['weather'])
    stats = {'redline':redline,'peakRpm':max(value[1] for value in values),
             'detail':f'{location} · {sky} · 原生驾驶实录',
             'gaps':sum(gap['frames'] for gap in timeline['gaps'])/rate,
             'overlaps':sum(gap['frames'] for gap in timeline.get('overlaps',[]))/rate}
    if is_excerpt:
        stats['detail'] += ' · 连续高速片段'
    return events,values,stats


def prepare_clip(source,target,meta):
    with wave.open(str(source),'rb') as wav:
        rate = wav.getframerate()
        if wav.getsampwidth()!=2 or wav.getnchannels()!=2:
            raise ValueError(f'{source} must be 16-bit stereo PCM')
        if not wav.getnframes():
            raise ValueError(f'Empty PCM capture: {source}')
        samples = np.frombuffer(wav.readframes(wav.getnframes()),dtype='<i2').reshape(-1,2).astype(np.float32)/32768
    copy_asset(source,target)
    events,curve,stats = meta
    stats['rmsDb'] = round(20*np.log10(max(1e-10,float(np.sqrt(np.mean(samples**2))))),2)
    return {'duration':len(samples)/rate,'rate':rate,'events':sorted(events,key=lambda e:e['t']),
            'curve':curve,'stats':stats,**spectral_data(samples,rate)}


def copy_asset(source,target):
    target.parent.mkdir(parents=True,exist_ok=True)
    if source.resolve()!=target.resolve():
        shutil.copyfile(source,target)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root',type=Path,required=True,help='Directory containing audio/dyno before and final or after captures')
    parser.add_argument('--out',type=Path,required=True,help='Output folder for index.html and relative PCM assets')
    parser.add_argument('--preview',action='store_true',help='Allow incomplete captures and use dyno/engine1 before final dyno/after exists')
    args = parser.parse_args()
    payload = {'preview':args.preview,'minDb':MIN_DB,'maxDb':MAX_DB,'frequencies':FREQUENCY.tolist(),'cars':[]}
    dyno = {}
    modes = ('audio','dyno','sustain')
    sources = {(mode,version):args.root/mode/version for mode in modes for version in ('before','after')}
    if not args.preview:
        for mode in modes:
            if (args.root/mode/'final').is_dir():
                sources[mode,'after'] = args.root/mode/'final'
    for version in ('before','after'):
        d = sources['dyno',version]
        if version=='after' and args.preview and not d.exists():
            d = args.root/'dyno/engine1'
        if (d/'metrics.json').exists():
            dyno[version] = (d,json.loads((d/'metrics.json').read_text()))
            copy_asset(d/'metrics.json',args.out/'media'/'dyno'/version/'metrics.json')
    manifests = {}
    for (mode,version), directory in sources.items():
        manifest = directory/'source-manifest.json'
        if manifest.is_file():
            relative = Path('media')/mode/version/manifest.name
            copy_asset(manifest,args.out/relative)
            manifests[mode,version] = relative.as_posix()
    for car,name,engine in CARS:
        row = {'id':car,'name':name,'engine':engine,**{mode:{} for mode in modes}}
        for mode in modes:
            for version in ('before','after'):
                directory = dyno[version][0] if mode=='dyno' and version in dyno else sources[mode,version]
                src = directory/f'{car}.wav'
                if not src.exists() or (mode=='dyno' and version not in dyno) or (mode!='dyno' and not src.with_suffix('.json').exists()):
                    if args.preview or mode=='sustain':
                        continue
                    parser.error(f'Capture or telemetry missing for {src}')
                relative = Path('media')/mode/version/src.name
                if mode!='dyno':
                    telemetry = src.with_suffix('.json')
                    meta = drive_meta(json.loads(telemetry.read_text()))
                    evidence = relative.with_suffix('.json')
                    copy_asset(telemetry,args.out/evidence)
                else:
                    evidence = relative.parent/'metrics.json'
                    telemetry = src.with_suffix('.metrics.json')
                    metrics = dyno[version][1]
                    if telemetry.is_file():
                        metrics = json.loads(telemetry.read_text())
                        evidence = relative.parent/telemetry.name
                        copy_asset(telemetry,args.out/evidence)
                    meta = dyno_meta(metrics,car)
                data = prepare_clip(src,args.out/relative,meta)
                row[mode][version] = {'url':relative.as_posix(),'evidence':evidence.as_posix(),
                                      'manifest':manifests.get((mode,version)),**data}
        payload['cars'].append(row)
        print(car,'prepared',sum(len(row[mode]) for mode in modes),'PCM captures',flush=True)
    template = Path(__file__).with_name('engine-listening.html').read_text()
    serialized = json.dumps(payload,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
    args.out.mkdir(parents=True,exist_ok=True)
    index = args.out/'index.html'
    index.write_text(template.replace('@@CAPTURES@@',serialized))
    print(index.resolve(),flush=True)


if __name__ == '__main__':
    main()
