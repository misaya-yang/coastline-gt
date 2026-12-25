"""Capture Chrome's composited frame (WebGL, HTML and SVG) with its own timestamps."""
import base64
import subprocess
import tempfile
from pathlib import Path


class PageFilm:
    def __init__(self, page):
        self.page = page
        self.session = page.context.new_cdp_session(page)
        self.storage = tempfile.TemporaryDirectory(prefix='coast-screen-')
        self.root = Path(self.storage.name)
        self.ticks = []

    def frame(self, event):
        stamp = event['metadata']['timestamp']
        if not self.ticks or stamp > self.ticks[-1]:
            (self.root / f'{len(self.ticks)}.jpg').write_bytes(base64.b64decode(event['data']))
            self.ticks.append(stamp)
        self.session.send('Page.screencastFrameAck', {'sessionId':event['sessionId']})

    def start(self):
        self.session.on('Page.screencastFrame', self.frame)
        self.session.send('Page.startScreencast', {'format':'jpeg', 'quality':95, 'everyNthFrame':2})
        self.epoch = self.page.evaluate("""()=>{
          if(!window.stereo) throw Error('The stereo bus is not connected');
          const parts = [], recorder = window.take = new MediaRecorder(stereo.stream, {
            mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:192000
          });
          recorder.ondataavailable = e=>{if(e.data.size) parts.push(e.data)};
          recorder.onstop = ()=>{
            const a=document.createElement('a');
            a.href=URL.createObjectURL(new Blob(parts,{type:'audio/webm'}));
            a.download='drive.webm';a.click();
          };
          const wallClock = performance.timeOrigin + performance.now();
          recorder.start(1000);
          return wallClock/1000;
        }""")

    def stop(self):
        self.session.send('Page.stopScreencast')
        self.session.remove_listener('Page.screencastFrame', self.frame)
        if len(self.ticks)<2 or abs(self.ticks[0]-self.epoch)>1:
            raise RuntimeError('Incomplete screen recording or mismatched clocks')
        return {'compositedFrames': len(self.ticks), 'startDeltaMs':round(1000*(self.ticks[0]-self.epoch),2),
                'duration':self.ticks[-1]-self.ticks[0], 'maxFrameGapMs':round(1000*max(
                    b-a for a,b in zip(self.ticks,self.ticks[1:])),2)}

    def encode(self, audio, destination):
        # Preserve actual presentation times, including GPU stalls and dropped
        # compositor frames. The web audio is from this exact same run.
        with (self.root/'frames.txt').open('w') as playlist:
            for i, stamp in enumerate(self.ticks):
                print(f"file '{i}.jpg'\noption framerate 1000",file=playlist)
                if i+1<len(self.ticks):
                    print('duration %.6f'%(self.ticks[i+1]-stamp),file=playlist)
        subprocess.run([
            'ffmpeg','-nostdin','-y','-v','error','-f','concat','-safe','0',
            '-i',str(self.root/'frames.txt'),'-itsoffset',str(self.epoch-self.ticks[0]),'-i',str(audio),
            '-map','0:v','-map','1:a','-vf','fps=30,scale=in_range=full:out_range=tv',
            '-c:v','libx264','-crf','16','-preset','veryfast','-pix_fmt','yuv420p',
            '-c:a','aac','-b:a','192k','-movflags','+faststart','-shortest',str(destination)
        ],check=True)
        self.storage.cleanup()
