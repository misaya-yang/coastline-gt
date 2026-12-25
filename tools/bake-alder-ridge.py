#!/usr/bin/env python3
"""Bake the distant Alder Mill canopy atlas from the game tree meshes.

Run against a loopback server serving the checkout or a fresh static package.
Requires Pillow, Playwright and a local Chrome installation. Only runtime
geometry and the credited local bark and needle photographs are read.
"""

import argparse
from base64 import b64decode
from io import BytesIO
from pathlib import Path
from urllib.parse import urlparse

from PIL import Image
from playwright.sync_api import sync_playwright


PROGRAM = """async () => {
  const T = await import('/vendor/three/build/three.module.js');
  const {alderStandConifer} = await import('/assets/terrain/alder-conifers.mjs');
  const {coastalTexture} = await import('/assets/terrain/coastal-scans.mjs');
  const {lightFoliage} = await import('/src/render/foliage-light.mjs');
  const renderer = new T.WebGLRenderer({
    alpha: true, antialias: true, preserveDrawingBuffer: true
  });
  renderer.setClearColor(0x000000, 0);
  renderer.setSize(512, 576, false);
  const camera = new T.OrthographicCamera(-.48,.48,1.13,-.05,.03,9);
  const bark = new T.MeshStandardMaterial({
    map: await coastalTexture(T,'pine-bark.webp',true,true),
    vertexColors: true, side: T.DoubleSide, roughness: .95, color: 0xe4d7c4
  });
  const leaf = new T.MeshStandardMaterial({
    map: await coastalTexture(T,'woodland-v98/bough.webp'),
    vertexColors: true, side: T.DoubleSide, alphaTest: .178,
    alphaToCoverage: true, roughness: .96, color: 0xd8ddc6
  });
  lightFoliage(T,leaf,{center:.47,spread:2.15,transmission:.15});
  const tiles = [];
  for (const species of [2,3,0]) {
    const model = alderStandConifer(T,species);
    for (let i=0; i<4; i++) {
      const angle = i*Math.PI/4;
      const scene = new T.Scene();
      scene.add(new T.HemisphereLight(0xe1e5e4,0x969284,1.72));
      const rim = new T.DirectionalLight(0xebecd7,.35);
      rim.position.set(-.37,1.9,1.6);
      scene.add(rim,new T.Mesh(model[0],bark),new T.Mesh(model[1],leaf));
      camera.position.set(3.7*Math.sin(angle),0,3.7*Math.cos(angle));
      camera.lookAt(0,0,0);
      renderer.render(scene,camera);
      tiles.push(renderer.domElement.toDataURL('image/png').split(',')[1]);
    }
  }
  renderer.dispose();
  return tiles;
}"""


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url',default='http://127.0.0.1:8090')
    parser.add_argument('--chrome',default='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    args=parser.parse_args()
    if urlparse(args.url).hostname not in ('127.0.0.1','localhost'):
        parser.error('Use the game’s local server')
    with sync_playwright() as playwright:
        browser=playwright.chromium.launch(executable_path=args.chrome,args=['--enable-gpu'])
        page=browser.new_page()
        # Preserve the local origin for ES modules without running the race.
        page.route('**/canopy-bake.html',lambda route:route.fulfill(status=200,
            content_type='text/html',body='<!doctype html><meta charset=utf-8>'))
        page.goto(args.url.rstrip('/')+'/canopy-bake.html')
        tile_sources=page.evaluate(PROGRAM)
        browser.close()
    output=Image.new('RGBA',(1024,768))
    for i,source in enumerate(tile_sources):
        tile=Image.open(BytesIO(b64decode(source))).convert('RGBA').resize((256,256),Image.Resampling.LANCZOS)
        # Keep dark evergreen behind transparent texels. Empty surroundings
        # retain zero alpha, and generated mips do not introduce black edges.
        rgb=Image.new('RGB',tile.size,(54,66,45))
        rgb.paste(tile.convert('RGB'),mask=tile.getchannel('A'))
        rgb.putalpha(tile.getchannel('A'))
        output.paste(rgb,((i%4)*256,(i//4)*256))
    target=Path(__file__).resolve().parents[1]/'assets/terrain/woodland-v98/ridge-crowns.webp'
    output.save(target,quality=87,method=6,exact=True)
    print(f'{target.name} {target.stat().st_size} bytes')


if __name__=='__main__':
    main()
