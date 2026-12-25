"""Cut and retime OpenAI Sound takes into offline Web Audio banks.

Requires numpy, soundfile, scipy and ffmpeg. Source directory holds
<take>/*.wav, one original in each, never the continuation or an MP3.
The timing map is a hand-traced audible partial in Hz at equal time steps.
It follows the generated recording, which often accelerates through a
nominal hold. No oscillator, fill tone or generated spectrum is added.
"""
import argparse
import hashlib
import json
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

import numpy as np
import soundfile as sf
from scipy.ndimage import uniform_filter1d
from scipy.signal import butter, resample_poly, sosfiltfilt

RATE = 48000
DEST = Path(__file__).resolve().parents[1] / 'assets/audio/sound'
# (in, out, playback RPM, target partial Hz, measured partial track, [source])
# Last two are the two closed-throttle anchors. These are game calibration
# points, not tachometer measurements from a manufacturer's dyno.
LOOPS = {
    '930': [
        (.28, 2.85, 850, 85, [102, 106, 107, 109, 106]),
        (4.30, 5.38, 2450, 122.5, [88, 100, 116, 132, 150]),
        (5.42, 7.13, 4100, 205, [151, 172, 189, 204, 214]),
        (9.37, 12.53, 6210, 155.25, [158, 157, 158]),
        (3.87, 4.93, 1970, 98.5, [69, 80, 91, 103, 120]),
        (13.0, 14.4, 5200, 130, [157, 156, 156])],
    'svj': [
        (21.94, 24.34, 950, 95, [95, 96, 97]),
        (2.12, 2.97, 2250, 112.5, [82, 91, 105, 124, 145]),
        (3.12, 4.72, 4700, 235, [160, 197, 232, 283, 319]),
        (9.6, 11.9, 7880, 1182, [1180, 1175, 1178, 1182, 1186]),
        (16.36, 17.78, 2110, 105.5, [121, 111, 98, 92]),
        (12.49, 14.28, 5470, 182.33, [190, 180, 173, 164])],
    'f40': [
        (.06, 1.19, 990, 66, [79, 77, 80, 81], 'f400'),
        (1.88, 2.89, 2260, 150.67, [110, 118, 125, 137, 160], 'f400'),
        (5.35, 6.97, 4320, 288, [214, 231, 247, 268, 284, 304], 'f400'),
        (9.63, 10.99, 7220, 240.67, [266, 277, 293, 306, 317], 'f400'),
        (5.73, 7.24, 2430, 81, [74, 80, 87, 96, 104], 'f401'),
        (11.12, 13.46, 6140, 204.67, [216, 233, 246, 260, 269], 'f401')],
    'gt3': [
        (3.13, 3.67, 900, 45, [48, 46, 45]),
        (4.74, 5.83, 2130, 106.5, [85, 92, 99, 107, 119]),
        (5.96, 7.19, 4740, 118.5, [124, 136, 158, 180, 193]),
        (8.09, 10.96, 8030, 200.75, [199, 199, 200, 200]),
        (23.12, 24.35, 2100, 52.5, [65, 63, 67, 64]),
        (12.14, 14.89, 6660, 166.5, [200, 200])],
    'chiron': [
        (.12, 1.23, 780, 104, [98, 99, 105, 110]),
        (2.39, 3.91, 2380, 79.33, [74, 81, 90, 95, 102]),
        (5.92, 6.94, 4460, 148.67, [149, 158, 164, 172]),
        (11.59, 13.16, 6080, 202.67, [198, 199, 200]),
        (17.21, 18.11, 1940, 64.67, [66, 62, 60, 54]),
        (14.23, 15.41, 5170, 172.33, [194, 193, 192, 182])],
    'r8': [
        (21.85, 22.7, 890, 74.17, [67, 72, 79, 84]),
        (23.24, 24.78, 2330, 97.08, [102, 112, 132, 150, 168]),
        (6.74, 8.67, 4970, 207.08, [196, 214, 234, 245, 257]),
        (11.49, 13.22, 7960, 663.33, [653, 656, 658]),
        (.39, 1.94, 2240, 186.67, [193, 190, 188, 185]),
        (9.59, 10.41, 6870, 286.25, [369, 376, 385, 392])],
    'amggt': [
        (.53, 1.62, 760, 76, [75, 75]),
        (3.19, 4.41, 2310, 77, [53, 65, 77, 86, 96]),
        (5.89, 7.38, 4140, 207, [180, 197, 208, 222, 225]),
        (9.8, 12.23, 6450, 322.5, [281, 281, 280]),
        (13.94, 14.75, 2090, 69.67, [85, 78, 71]),
        (12.78, 14.06, 5350, 89.17, [100, 96, 89, 85])],
    'gtr': [
        (.59, 2.96, 810, 40.5, [37, 37, 37]),
        (3.68, 4.7, 2280, 114, [87, 103, 118, 134, 150]),
        (5.28, 7.28, 4340, 217, [170, 187, 206, 220, 237]),
        (9.59, 11.86, 6430, 321.5, [295, 297, 298, 296]),
        (12.84, 13.52, 2490, 124.5, [156, 148, 135, 132]),
        (7.65, 8.84, 5290, 264.5, [252, 261, 277, 285])]
}
# Short actual changes of throttle, transmission knocks and trailing exhaust
# from the takes. The cuts are hand-specified because caption times are not
# reliable markers of acoustic onsets.
EVENTS = {
    '930': [(19.43, 19.68), (3.17, 3.47), (14.4, 14.74)],
    'svj': [(11.99, 12.19), (21.27, 21.67), (9.04, 9.36)],
    'f40': [(4.63, 4.87), (7.71, 7.99), (11.06, 11.56)],
    'gt3': [(14.93, 15.14), (20.1, 20.5), (21.99, 22.37)],
    'chiron': [(19.824, 19.977), (4.88, 5.16), (16.83, 17.12)],
    'r8': [(20.12, 20.43), (4.93, 5.18), (13.24, 13.54)],
    'amggt': [(5.05, 5.28), (19.28, 19.69), (12.38, 12.82)],
    'gtr': [(20.38, 20.61), (3.15, 3.48), (12.07, 12.38)]
}
# The pressure take supplies isolated air only. The compressor bed comes
# from high-passing the respective car's own loaded recording.
VENT = {'930':(2.50, 2.99), 'f40':(11.22, 11.64), 'chiron':(8.15, 9.24),
        'amggt':(13.88, 14.36), 'gtr':(5.07, 5.68)}


def cut(data, start, end, high_pass=32):
    part = data[round(start*RATE):round(end*RATE)]
    assert len(part) >= round((end-start)*RATE)-1
    return sosfiltfilt(butter(2, high_pass, fs=RATE, btype='highpass', output='sos'), part, axis=0)


def retime(part, target, partial):
    # Integrate the rate map to preserve sample continuity. Leave texture
    # and fine cycle variation in both channels, without freezing the phase.
    rate = np.interp(np.linspace(0, 1, len(part)), np.linspace(0, 1, len(partial)), partial) / target
    clock = np.cumsum(rate)
    clock -= clock[0]
    stereo = resample_poly(part, 2, 1, axis=0)
    idx = 2*np.interp(np.arange(clock[-1]), clock, np.arange(len(part)))
    return np.stack([np.interp(idx, np.arange(len(stereo)), ch) for ch in stereo.T], axis=1)


def edit(car, takes, directory):
    gap = np.zeros((round(.08*RATE), 2))
    pieces = [gap]
    count = len(gap)
    regions = {}
    def append(name, part, rpm=None, level=.16):
        nonlocal count
        rms = np.sqrt(np.mean(part**2))
        if rms < .0001:
            raise ValueError((car, name, 'inaudible region'))
        part = part * min(level/rms, .84/np.abs(part).max())
        fade = np.linspace(0,1,round(.004*RATE))[:,None]
        part[:len(fade)] *= fade
        part[-len(fade):] *= fade[::-1]
        region = {'start':round(count/RATE,6), 'end':round((count+len(part))/RATE,6)}
        if rpm: region['rpm'] = rpm
        regions[name] = region
        count += len(part)+len(gap)
        pieces.extend([part, gap])

    main = 'f400' if car == 'f40' else car
    for name, (a,b,rpm,hz,points,*source) in zip(('idle','low','mid','high','coast','light'), LOOPS[car], strict=True):
        raw = cut(takes[source[0] if source else main],a,b)
        body = retime(raw,hz,points)
        # The W16 recording has a strong quarter-order rumble masking the
        # actual higher exhaust partials. Recover those bands from the take.
        if car == 'chiron' and name != 'idle':
            side = butter(2, [245, 1430], fs=RATE, btype='bandpass', output='sos')
            body += 3.4*sosfiltfilt(side, body, axis=0)
        if name in ('coast', 'light'):
            body = sosfiltfilt(butter(2, 1450, fs=RATE, output='sos'),body,axis=0)
        # Do not replay the crescendo of the source pull on every revolution.
        # A linked ~180 ms RMS envelope leaves individual pulses intact.
        energy = uniform_filter1d(np.mean(body**2,axis=1),size=round(.18*RATE))
        body *= np.clip(np.median(energy)/np.maximum(energy,1e-10),.24,3.6)[:,None]**.41
        append(name,body,rpm,level=.149 if name=='high' else .178)
    regions['unloaded'] = [regions.pop('light')]
    for name, (a,b) in zip(('up','down','lift'),EVENTS[car],strict=True):
        accent = cut(takes[main],a,b,92)
        if name == 'up':
            # A heavy linkage should never swamp the torque cut.
            accent = accent[:int((.16 if car in ('930','f40') else .115)*RATE)]
        append(name,accent,level=.118 if name!='lift' else .103)
        if name=='up':
            regions[name]['gain']={'chiron':.36,'r8':.45,'930':.6,'svj':.80}.get(car,.65)
        elif name=='down':
            regions[name]['gain']=.62
    if car in VENT:
        # Low in the mix, retain the air body but soften narrow whistles.
        valve = cut(takes['air'],*VENT[car],456)
        valve = sosfiltfilt(butter(2,3400,fs=RATE,output='sos'),valve,axis=0)
        append('vent',valve,level=.034 if car!='gtr' else .017)
        a,b,rpm,*_ = LOOPS[car][3]
        append('spool',cut(takes[main],a,b,2220),rpm,level=.038)
    source = directory / (car+'.wav')
    # Finish on a complete MP3 frame so decoders agree on end padding.
    pad = -count % 1152
    pieces.append(gap[:pad])
    count += pad
    sf.write(source,np.concatenate(pieces),RATE)
    target = directory / (car+'.mp3')
    run(['ffmpeg','-loglevel','error','-y','-i',str(source),'-map_metadata','-1',
         '-codec:a','libmp3lame','-q:a','2',str(target)],check=True)
    check, sr = sf.read(target)
    assert sr == RATE and len(check) == count and np.max(np.abs(check)) < 1, (car,sr,len(check),count,np.max(np.abs(check)))
    return regions


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sources',type=Path)
    args = parser.parse_args()
    original = {}
    takes = {}
    for stem in ['f400','f401','air',*(key for key in LOOPS if key!='f40')]:
        source, = (args.sources / stem).glob('*.wav')
        takes[stem], rate = sf.read(source)
        assert rate == RATE and takes[stem].shape[1] == 2
        original[stem] = hashlib.sha256(source.read_bytes()).hexdigest()
    with TemporaryDirectory() as tmp:
        js = ['// Generated by tools/edit-engine-banks.py. All cue offsets in seconds.',
              'export const BANKS = Object.freeze({']
        for car in LOOPS:
            regions = edit(car,takes,Path(tmp))
            js.append(f"  '{car}': {{url:new URL('./{car}.mp3', import.meta.url).href,")
            for key, value in regions.items():
                js.append(f'    {key}: {json.dumps(value,separators=(",",":"))},')
            js.append('  },')
        js.append('});')
        for file in Path(tmp).glob('*.mp3'):
            (DEST/file.name).write_bytes(file.read_bytes())
        (DEST/'banks.mjs').write_text('\n'.join(js)+'\n')
        (DEST/'sources.json').write_text(json.dumps(original,indent=2)+'\n')


if __name__ == '__main__':
    main()
