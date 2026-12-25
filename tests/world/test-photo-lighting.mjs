import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
// Unit/integration test for the shipped photo probe (no GPU FPS claim).
const base=new URL('../../',import.meta.url),url=p=>new URL(p,base);
const T=await import(url('vendor/three/build/three.module.js')),{decodeProbe,decodeCubeUV,loadEquirectCapture,applyCoastalLight}=await import(url('assets/lighting/automotive-light.mjs'));
const b=gunzipSync(await fs.readFile(url('assets/lighting/kloppenheim06-probe.rgbe.gz')));const tex=decodeProbe(T,b);const hexf=T.DataUtils.fromHalfFloat, sky=tex.image;const value=(x,y)=>{const i=(x+y*512)*4;return [.2126,.7152,.0722].reduce((a,w,k)=>a+w*hexf(sky.data[i+k]),0)};const avg=(y0,y1)=>{let q=0;for(let y=y0;y<y1;y++)for(let x=0;x<512;x++)q+=value(x,y);return q/((y1-y0)*512);};let sun={x:0,y:0,l:0};for(let y=128;y<256;y++)for(let x=0;x<512;x++){let l=value(x,y);if(l>sun.l)sun={x,y,l}};
assert.ok(value(52,134)>8,'source sun lobe preserved at race sun direction');assert.ok(Math.abs(sun.x-52)<=5&&Math.abs(sun.y-134)<=8,'bright cloud break near solar azimuth and elevation');assert.ok(avg(140,253)>2*avg(0,115),'darker ground bounce than sky');assert.ok(sun.l>8&&sun.l<100,'radiance > 1 survives encoding');assert.throws(()=>decodeProbe(T,new Uint8Array(99)));
const packed=gunzipSync(await fs.readFile(url('assets/lighting/kloppenheim06-cubeuv.rgb9e5.gz'))),atlas=decodeCubeUV(T,packed);
assert(atlas.isDataTexture);assert.equal(atlas.mapping,T.CubeUVReflectionMapping);assert.equal(atlas.type,T.UnsignedInt5999Type);assert.equal(atlas.format,T.RGBFormat);assert.equal(atlas.colorSpace,T.LinearSRGBColorSpace);
assert.equal(atlas.image.width,384);assert.equal(atlas.image.height,512);assert.equal(atlas.image.data.length,384*512);assert.equal(atlas.generateMipmaps,false);
let maxLinear=0,lit=0;for(const u of atlas.image.data){const e=u>>>27,r=(u&511)*2**(e-24);maxLinear=Math.max(r,maxLinear);if(u&0x7ffffff)lit++;}
assert.equal(lit,139776);assert.equal(maxLinear,19.9375);assert.throws(()=>decodeCubeUV(T,new Uint8Array(123)));const bad=Uint8Array.from(packed);bad[0]=0;assert.throws(()=>decodeCubeUV(T,bad));bad[0]=packed[0];bad[8]^=3;assert.throws(()=>decodeCubeUV(T,bad));
assert.equal(await loadEquirectCapture(T,{}),null);
const scene=new T.Scene(),r={shadowMap:{}},terrain={sun:new T.DirectionalLight()},hemi=new T.HemisphereLight();hemi.name='Open sky and ground bounce';scene.add(hemi,terrain.sun);scene.fog=new T.FogExp2(0x808080,.0003);applyCoastalLight(T,r,scene,terrain,{plate:{},probe:atlas});assert.equal(scene.environment,atlas);assert.equal(r.toneMapping,T.ACESFilmicToneMapping);assert.equal(terrain.sun.shadow.mapSize.x,1024);
assert.ok(scene.getObjectByName('Photographic sky • original 2K exposure')?.isMesh);
console.log({rgbes: b.length, upperMean:avg(140,253),lowerMean:avg(0,115),sun});
