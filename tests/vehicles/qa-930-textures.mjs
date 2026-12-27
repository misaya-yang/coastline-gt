import { archiveURL } from '../support/archive-paths.mjs';
// Integration test of the shipped artwork, not of rasterization or browser input.
// HTMLImageElement is represented minimally. Pixel bytes/dimensions are decoded
// by Pillow/libwebp (not invented, not just a RIFF header), then the genuine
// three.js TextureLoader / ImageLoader callbacks build genuine PBR materials.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {resolve,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const base=process.argv[2]?pathToFileURL(resolve(process.argv[2])+'/'):new URL('../../',import.meta.url);
const textureDir=fileURLToPath(archiveURL('assets/cars/930/',base));
const plateKey='../registration/930.webp',keyOf=url=>relative(textureDir,fileURLToPath(url)).split('\\').join('/');
const decoder=String.raw`import sys,json,pathlib,hashlib,os
from PIL import Image
root=pathlib.Path(sys.argv[1]); out={}
for view in ('front','rear'):
 with Image.open(root/f'garage-{view}.webp') as im:
  assert im.format=='WEBP' and im.size==(720,428)
  im.load()
plate=root.parent/'registration'/'930.webp'
for p in [*root.glob('*.webp'), *([plate] if plate.is_file() else [])]:
 if p.name in ('garage-front.webp','garage-rear.webp'): continue
 with Image.open(p) as im:
  allowed=[(512,160)] if p==plate else [(512,512),(1024,1024)]
  assert im.format=='WEBP' and im.size in allowed,p.name
  im.load()
  colors=im.convert('RGB')
  out[pathlib.PurePath(os.path.relpath(p,root)).as_posix()]={'width':im.width,'height':im.height,'extrema':colors.getextrema(),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}
print(json.dumps(out))`;
const result=spawnSync(process.env.PYTHON||'python3',['-c',decoder,textureDir],{encoding:'utf8'});
assert.equal(result.status,0,result.stderr||'Python with Pillow required');
const textures=JSON.parse(result.stdout),loaded=new Set(),referenced=new Map();
assert.equal(Object.keys(textures).filter(k=>k!==plateKey).length,19,'19 original car atlases decode');
class FileImage {
 constructor(){this.listeners={};this.complete=false}
 addEventListener(k,f){(this.listeners[k]??=new Set()).add(f)}
 removeEventListener(k,f){this.listeners[k]?.delete(f)}
 set src(url){
  const u=new URL(url);assert.equal(u.protocol,'file:');const key=keyOf(u);
  const image=textures[key];assert.ok(image,'Only decoded authored atlases may be loaded: '+key);
  this.width=this.naturalWidth=image.width;this.height=this.naturalHeight=image.height;
  this.currentSrc=u.href;this.complete=true;loaded.add(key);
  queueMicrotask(()=>{for(const f of [...(this.listeners.load||[])])f.call(this,{type:'load'})});
 }
}
globalThis.Image=FileImage;
globalThis.document={createElementNS(_,tag){assert.equal(tag,'img');return new FileImage()}};
const T=await import(archiveURL('vendor/three/build/three.module.js',base));
const {createCar}=await import(archiveURL('src/vehicles/car.mjs',base));const sc=new T.Scene();
const car=await createCar(T,sc);
assert.equal(car.model,'930');assert.equal(car.fallback,false);
assert.deepEqual(loaded,new Set(Object.keys(textures)));
const materials=new Map();
sc.traverse(o=>{if(!o.isMesh||!o.name.startsWith('930 / '))return;
 for(const m of [].concat(o.material)){
  materials.set(m.name,m);for(const [slot,tx] of Object.entries(m)){
   if(!tx?.isTexture)continue;
   const key=keyOf(tx.image.currentSrc);
   const color=slot==='map'||slot==='emissiveMap';
   assert.equal(tx.colorSpace,color?T.SRGBColorSpace:T.NoColorSpace,slot+': '+key);
   assert.equal(tx.flipY,key===plateKey,(key===plateKey?'plate mesh UV orientation: ':'glTF UV orientation: ')+key);
   referenced.set(key,tx);
  }
 }
});
const unused=[...loaded].filter(k=>!referenced.has(k));
if(plateKey in textures)assert.ok(referenced.has(plateKey),'decoded registration map mounted on the actual plate');
assert.ok([...referenced.keys()].filter(k=>k!==plateKey).length>=18,'at least 18 authored maps on final visible materials');
assert.ok(unused.every(k=>k==='glass-rm.webp'),'unmounted image: '+unused.join(', '));
assert.ok([...materials.values()].some(m=>m.isMeshPhysicalMaterial&&m.clearcoat>.85&&m.roughnessMap&&m.clearcoatNormalMap),'visible body uses real clearcoat/ORM data');
console.log(JSON.stringify({shippedModel:car.model,decodedAtlases:loaded.size,mappedAtlases:referenced.size,decodedButUnused:unused,materials:materials.size,
 fullDecodedPixels:Object.values(textures).reduce((a,t)=>a+t.width*t.height,0)},null,2));
