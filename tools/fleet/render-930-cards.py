#!/usr/bin/env python3
"""Re-render just the licensed 930 offline cards from the live local WebGL 2 showroom."""
import argparse,base64
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

p=argparse.ArgumentParser()
p.add_argument('--url',default='http://127.0.0.1:8090')
p.add_argument('--output',type=Path,required=True)
args=p.parse_args()
assert urlsplit(args.url).hostname in ('127.0.0.1','localhost','::1')
args.output.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw, pw.chromium.launch(channel='chrome',headless=True,args=['--enable-gpu','--mute-audio']) as browser:
    page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce')
    page.set_default_timeout(50000)
    page.goto(args.url.rstrip('/')+'/garage.html?car=930&quality=high')
    page.wait_for_function("document.getElementById('garage-stage').dataset.model==='930'")
    page.evaluate("""async()=>{
      const T=await import('three'),after=T.Scene.prototype.onAfterRender;
      T.Scene.prototype.onAfterRender=function(renderer,scene,camera,...args){
        if(renderer.domElement.id==='garage-view'&&!renderer.getRenderTarget()&&scene.getObjectByName('930 | coachwork'))
          window.studio={renderer,scene,camera};
        return after.call(this,renderer,scene,camera,...args);
      };
    }""")
    page.locator('[data-view="rear"]').first.click()
    page.wait_for_function('window.studio && !window.__coastStudioState().traveling')
    shots=page.evaluate("""async()=>{
      const {renderer,scene}=studio,T=await import('three'),canvas=renderer.domElement;
      const body=scene.getObjectByName('930 | coachwork');
      const top=new T.Box3().setFromObject(body,true).max.y;
      if(Math.abs(top-1.2777)>.001)throw Error('Verify that the road-fit model is loaded: '+top);
      const camera=new T.PerspectiveCamera(26,720/428,.1,140);
      renderer.setPixelRatio(2);renderer.setSize(720,428,false);
      const card=document.createElement('canvas');card.width=720;card.height=428;
      const ctx=card.getContext('2d',{alpha:false}),shots={};
      for(const [face,eye] of [['front',[4.45,2.24,5.86]],['rear',[-4.72,2.3,-5.64]]]){
        camera.position.fromArray(eye);camera.lookAt(0,.65,-.11);
        renderer.render(scene,camera);
        if(renderer.getContext().getError()!==0)throw Error('showroom GL error');
        ctx.drawImage(canvas,0,0,720,428);
        shots[face]=card.toDataURL('image/webp',.92).split(',')[1];
      }
      return shots;
    }""")
    for view,data in shots.items():
        path=args.output/f'garage-{view}.webp'
        raw=base64.b64decode(data)
        assert raw[8:12]==b'WEBP' and len(raw)>5000
        path.write_bytes(raw)
        print(path,len(raw))
