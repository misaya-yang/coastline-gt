"""Bake Red Canyon's distant vegetation LOD from the local CC0 model inventory."""
import argparse
from base64 import b64decode
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright


BAKE = """async () => {
 const T=await import('/vendor/three/build/three.module.js');
 const {loadPlants}=await import('/assets/terrain/mesa-flora/index.mjs');
 const models=(await Promise.all(['geometry-river.json','geometry.json'].map(file=>loadPlants(T,file,false))))
   .flat().filter(form=>form.species==='river'||form.species==='scrub');
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
 renderer.setSize(640,416,false);
 renderer.setClearColor(0,0);
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1.05,1.05,1.11,-.09,.01,10);
 // Neutral overhead light only. The directional key and weather are applied
 // from the actual game sky at draw time.
 scene.add(new T.HemisphereLight(0xf0f0ee,0x958576,2.47));
 const page=document.createElement('canvas');
 page.width=1024;page.height=6*160;
 const ctx=page.getContext('2d');
 ctx.imageSmoothingQuality='high';
 for(const [j,row] of models.entries()){
  const plant=new T.Group();
  for(const {geo,material} of row.lod[0])plant.add(new T.Mesh(geo,material));
  plant.scale.setScalar(1/row.height);
  scene.add(plant);
  for(let i=0;i<4;i++){
   const yaw=i*Math.PI/4;
   camera.position.set(4*Math.sin(yaw),0,4*Math.cos(yaw));
   camera.lookAt(0,0,0);
   renderer.render(scene,camera);
   ctx.drawImage(renderer.domElement,256*i,160*j,256,160);
  }
  scene.remove(plant);
 }
 renderer.dispose();
 return page.toDataURL('image/webp',.9).split(',')[1];
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default='http://127.0.0.1:8090')
    parser.add_argument('--chrome', default='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    args = parser.parse_args()
    if urlparse(args.url).hostname not in ('localhost', '127.0.0.1'):
        parser.error('Requires the game on loopback')
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome, args=['--enable-gpu'])
        page = browser.new_page()
        page.route('**/scrub-bake.html', lambda route: route.fulfill(
            content_type='text/html', body='<!doctype html>'))
        page.goto(args.url.rstrip('/') + '/scrub-bake.html')
        payload = b64decode(page.evaluate(BAKE))
        browser.close()
    if payload[8:12] != b'WEBP':
        raise ValueError('Missing WebP encoder')
    target = Path(__file__).resolve().parents[2] / 'assets/terrain/desert-survey/wash-groves.webp'
    target.write_bytes(payload)
    print(target, len(payload))


if __name__ == '__main__':
    main()
