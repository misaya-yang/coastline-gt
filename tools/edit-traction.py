"""Build the local mono traction and nitrous atlas from four original Sound WAVs."""
import argparse
import json
import hashlib
from pathlib import Path
import subprocess
import tempfile

import numpy as np
import soundfile as sf
from scipy import signal, ndimage

RATE = 32000
OUTPUT = Path(__file__).resolve().parents[1] / 'assets/audio/traction'


def trim(source, start, end):
    return source[round(RATE * start):round(RATE * end)].copy()


def coast(x, lo, hi, target=.128, steady=.72):
    x=signal.sosfiltfilt(signal.butter(3, [lo,hi], 'bandpass', output='sos', fs=RATE),x)
    # Keep individual tread blocks and flying stones, remove slow microphone moves.
    rms=np.sqrt(np.maximum(0,ndimage.uniform_filter1d(x*x,round(.114*RATE)))+1.e-9)
    x=x*np.clip(np.median(rms)/rms,.14,4.)**steady
    x=x*(target/max(1.e-6,np.mean(x*x)**.5))
    return .88*np.tanh(x/.88)


def rate(x, speed):
    return signal.resample_poly(x,100,round(100*speed))


def blend(x,y,seconds):
    overlap=round(seconds*RATE)
    phase=np.linspace(0,.5*np.pi,overlap)
    return np.r_[x[:-overlap],x[-overlap:]*np.cos(phase)+y[:overlap]*np.sin(phase),y[overlap:]]


def bank(files):
    dry,wet,grit,nitro=[files[k] for k in ['dry','wet','grit','nitro']]
    pieces={}
    tracks=[]
    cursor=0
    def push(name,x,seam=0):
        nonlocal cursor
        if seam:
            # Circular overlap, rotated to put its splice halfway through the loop.
            k=round(seam*RATE)
            x=blend(x[len(x)//2:],x[:len(x)//2],seam)
            assert k<len(x)//2
            x-=x.mean()
        else:
            x[:96]*=np.linspace(0.,1.,96)
            x[-480:]*=np.linspace(1.,0.,480)
        edge=round(.077*RATE)
        pieces[name]=[cursor+edge,len(x),int(seam>0)]
        padded=np.pad(x,edge,mode='wrap' if seam else 'constant')
        padded[:480]*=np.linspace(0.,1.,480)
        padded[-480:]*=np.linspace(1.,0.,480)
        tracks.append(padded)
        cursor+=len(padded)
    push('rub',coast(trim(dry,.49,2.72),230,6600),.223)
    push('slide',coast(rate(trim(dry,3.02,4.62),.84),385,5300),.211)
    push('skate',coast(rate(trim(dry,5.59,7.46),.79),430,4980),.246)
    push('bite',coast(rate(trim(dry,7.37,7.94),1.58),400,5600,.081,.05))
    # Separate the sharp puddle splashes from the underlying water spray.
    wet_a=coast(trim(wet,.625,1.845),370,9050,.124,.95)
    wet_b=coast(trim(wet,1.86,3.746),310,9940,.12,.89)
    push('spray',blend(wet_a,wet_b,.16),.198)
    push('gravel',coast(trim(grit,1.27,4.23),92,9950,.127,.55),.22)
    # The isolated valve onset is much louder than the air. Place it under
    # the rising jet and keep it independent of the held pressure section.
    latch=coast(trim(nitro,.16,.41),112,4400,.102,.07)
    onset=coast(trim(nitro,.74,1.34),191,10700,.128,.09)
    onset*=np.linspace(1.,0.,len(onset))**1.34
    onset[:len(latch)]+=.74*latch
    push('open',onset)
    # Parallel pitch edits of the same pneumatic recording provide body
    # under the top air. The darker layer is not another engine tone.
    low=coast(rate(trim(nitro,1.51,3.55),.53),85,1180,.092,.48)
    hiss=coast(trim(nitro,1.11,4.58),310,8650,.092,.5)
    push('jet',low[:len(hiss)]+hiss,.301)
    tail=coast(rate(trim(nitro,4.43,5.045),.83),340,9960,.114,.04)
    tail*=np.linspace(1.,0.,len(tail))**1.78
    shut=coast(rate(trim(nitro,.182,.372),.75),280,3900,.059,.12)
    tail[:len(shut)]+=shut
    push('vent',tail)
    return np.concatenate(tracks),pieces


def main():
    args=argparse.ArgumentParser()
    args.add_argument('folder',type=Path)
    args.add_argument('--output',type=Path,default=OUTPUT)
    a=args.parse_args()
    a.output.mkdir(parents=True,exist_ok=True)
    sources,files={},{}
    for key in ['dry','wet','grit','nitro']:
        path=a.folder/(key+'.wav')
        x,sr=sf.read(path)
        assert sr==48000 and x.shape[1]==2
        sources[key]=hashlib.sha256(path.read_bytes()).hexdigest()
        files[key]=signal.resample_poly(x.mean(axis=1),2,3)
    hashes=a.output/'sources.json'
    if hashes.exists() and json.loads(hashes.read_text())!=sources:
        raise ValueError('unexpected raw WAV, check source hashes')
    samples,regions=bank(files)
    hashes.write_text(json.dumps(sources,indent=2)+'\n')
    with tempfile.TemporaryDirectory() as temp:
        wave=Path(temp)/'atlas.wav'
        sf.write(wave,samples,RATE,subtype='PCM_24')
        output=a.output/'tread.mp3'
        subprocess.run(['ffmpeg','-v','error','-y','-i',str(wave),'-map_metadata','-1','-c:a','libmp3lame','-b:a','96k',str(output)],check=True)
        reloaded,rate=sf.read(output)
        assert rate==RATE and len(reloaded)==len(samples) and np.max(np.abs(reloaded))<1
        for name,(start,size,loop) in regions.items():
            x=reloaded[start:start+size]
            seam=abs(x[-1]-x[0])/np.percentile(np.abs(np.diff(x)),99)
            if loop: assert seam<1.65
            print(name,round(size/RATE,3),round(20*np.log10(np.mean(x*x)**.5),2),'dBFS',round(seam,3))
    marks='// Generated by tools/edit-traction.py. Mono frame offsets, durations and loop flags.\n'
    marks+='export const RATE='+str(RATE)+';\nexport const TREAD={\n'
    marks+=''.join(' '+key+':'+json.dumps(parameters,separators=(',',':'))+',\n' for key,parameters in regions.items())
    (a.output/'slices.mjs').write_text(marks+'};\n')
    print('bank',len(samples)/RATE,'s',output.stat().st_size,'bytes')


if __name__=='__main__':
    main()
