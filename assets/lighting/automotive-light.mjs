/* Outdoor automotive lighting. Assets are local; no CDN or model services.
   See CREDITS.md here for capture, license and packed probe details. */
const W=512,H=256,COUNT=W*H;
const plateURL=new URL('./kloppenheim06-sky.webp',import.meta.url);
const probeURL=new URL('./kloppenheim06-cubeuv.rgb9e5.gz',import.meta.url);
// The specular/roughness mip strip is baked with this application's own
// Three PMREMGenerator. WebGL2 can sample RGB9_E5 with linear filtering;
// uploading the already packed 32-bit words does not do any RGB decoding.
export function decodeCubeUV(T,bytes){
 const hdr=16,w=384,h=512;if(bytes.byteLength!==hdr+4*w*h)throw Error('Wrong prefiltered capture length');
 const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(dv.getUint32(0,false)!==0x43555631||dv.getUint16(4,true)!==w||dv.getUint16(6,true)!==h||
    dv.getUint16(8,true)!==Number(T.REVISION)||dv.getUint16(10,true)!==1||dv.getUint32(12,true)!==w*h)
  throw Error('Unsupported prefiltered capture layout or Three revision');
 const offset=bytes.byteOffset+hdr;
 const words=offset%4===0?new Uint32Array(bytes.buffer,offset,w*h):new Uint32Array(bytes.slice(hdr).buffer);
 const t=new T.DataTexture(words,w,h,T.RGBFormat,T.UnsignedInt5999Type);
 t.name='Kloppenheim 06 • baked CubeUV HDR reflection, CC0';t.mapping=T.CubeUVReflectionMapping;
 t.colorSpace=T.LinearSRGBColorSpace;t.minFilter=t.magFilter=T.LinearFilter;t.generateMipmaps=false;t.flipY=false;t.needsUpdate=true;return t;
}
/** RGBE stored planar, north-to-south. Flip rows once here; Three's DataTexture has flipY=false. */
export function decodeProbe(T,rgba){
 if(rgba.byteLength!==COUNT*4)throw new Error('Invalid reflection probe payload');
 const radiance=new Uint16Array(COUNT*4),lut=new Uint16Array(256*256),toHF=T.DataUtils.toHalfFloat;
 // The capture itself spans 12 stops. Ignore unrepresentable/malicious data instead of writing infinities.
 for(let e=0;e<256;e++){const k=e?2**(e-136):0;for(let m=0;m<256;m++)lut[(e<<8)|m]=toHF(Math.min(65504,m*k));}
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const i=y*W+x,j=4*((H-1-y)*W+x),row=rgba[i+3*COUNT]<<8;
   radiance[j]=lut[row|rgba[i]];radiance[j+1]=lut[row|rgba[i+COUNT]];radiance[j+2]=lut[row|rgba[i+COUNT*2]];radiance[j+3]=0x3c00;
 }
 const tx=new T.DataTexture(radiance,W,H,T.RGBAFormat,T.HalfFloatType);
 tx.name='Kloppenheim 06 • HDR terrain and sky reflections, CC0';tx.mapping=T.EquirectangularReflectionMapping;tx.colorSpace=T.LinearSRGBColorSpace;
 tx.minFilter=tx.magFilter=T.LinearFilter;tx.generateMipmaps=false;tx.needsUpdate=true;return tx;
}
// Optional art downloads in parallel with world construction; it never gates the
// starting lights. A desktop under load, throttled mobile tabs or many HTTP
// streams can legitimately finish well after the old 8.5s/9s startup deadlines.
export async function loadEquirectCapture(T,renderer,{clock=globalThis,deadlineMs=120000,fetchFn=globalThis.fetch}={}){
 if(!renderer?.isWebGLRenderer||typeof Image==='undefined')return null;
 const controller=new AbortController();
 return new Promise(resolve=>{
  let plate,probe,closed=false;
  const finish=value=>{
   if(closed)return;closed=true;clock.clearTimeout(timer);
   if(!value){controller.abort();plate?.dispose();probe?.dispose();}
   resolve(value);
  };
  const timer=clock.setTimeout(()=>finish(null),deadlineMs);
  const complete=()=>{if(plate&&probe)finish({plate,probe});};
  try{
   new T.TextureLoader().load(plateURL.href,tex=>{
    if(closed){tex.dispose();return;}
    tex.name='Kloppenheim 06 • photographic sky, CC0';tex.colorSpace=T.SRGBColorSpace;tex.wrapS=T.RepeatWrapping;
    plate=tex;complete();
   },undefined,()=>finish(null));
  }catch{finish(null);}
  if(closed)return;
  (async()=>{
   const res=await fetchFn(probeURL.href,{signal:controller.signal});
   if(!res.ok)throw new Error('Reflection probe HTTP '+res.status);
   const packed=new Uint8Array(await res.arrayBuffer());if(closed)return;
   let rgba=packed;
   // Some static hosts already decompress this file through Content-Encoding.
   if(packed[0]===31&&packed[1]===139){const stream=new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));rgba=new Uint8Array(await new Response(stream).arrayBuffer());}
   if(closed)return;
   probe=decodeCubeUV(T,rgba);complete();
  })().catch(()=>finish(null));
 });
}
/** Background only: sample the photographed panorama directly. Three otherwise
    builds six 1024² render targets for a 2048×1024 JPEG/WebP just to show the
    sky. Paint, chrome and rough parts still receive a separate HDR PMREM. */
export function photographicBackdrop(T,plate){
 const sky=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({
  name:'Kloppenheim • photographic background (one draw)',uniforms:{plate:{value:plate}},
  side:T.BackSide,blending:T.NoBlending,depthWrite:false,depthTest:false,fog:false,toneMapped:false,
  vertexShader:`varying vec3 skyDir;
    void main(){skyDir=position;vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=clip.xyww;}`,
  fragmentShader:`#include <common>
    uniform sampler2D plate;varying vec3 skyDir;
    void main(){vec3 v=normalize(skyDir),c=texture2D(plate,equirectUv(v)).rgb;
      // A light polariser over *clear blue* skylight, not a grade on the road, clouds or HUD.
      // Maximum 90 degrees from the low sun; a white cloud or horizon retains its exposure.
      float blue=smoothstep(.013,.155,c.b-c.r),s=dot(v,normalize(vec3(-.797,.081,-.592)));
      float pol=blue*(1.-s*s)*smoothstep(.035,.36,v.y);
      c*=mix(vec3(1.),vec3(.72,.87,.98),pol);gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
 }));sky.name='Photographic sky • original 2K exposure';sky.frustumCulled=false;sky.renderOrder=-10000;return sky;
}
export function applyCoastalLight(T,renderer,scene,terrain,capture){
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;
 renderer.toneMappingExposure=capture ? .94 : 1.00;
 if(capture){
   scene.background=new T.Color(0x81949f);scene.add(photographicBackdrop(T,capture.plate));
   scene.environment=capture.probe;scene.environmentIntensity=.72;
   // Coastal *clear* sky only. Perceptual source is the same real HDR/plate already in memory.
   const seaUniform=terrain?.sea?.material?.uniforms;
   if(seaUniform?.coastPlate){seaUniform.coastPlate.value=capture.plate;seaUniform.coastPlateOn.value=1;}
   const hemi=scene.getObjectByName('Open sky and ground bounce');
   if(hemi?.isHemisphereLight){hemi.color.setHex(0xd1dfeb);hemi.groundColor.setHex(0x84705b);hemi.intensity=.35;}
   if(terrain.sun){terrain.sun.color.setHex(0xffe2be);terrain.sun.intensity=2.36;}
   if(scene.fog?.isFogExp2){scene.fog.color.setHex(0x8faabb);scene.fog.density=.00055;}
 }
 if(terrain?.sun){const sh=terrain.sun.shadow;sh.mapSize.set(1024,1024);sh.autoUpdate=false;sh.needsUpdate=true;
   Object.assign(sh.camera,{left:-48,right:48,bottom:-48,top:48});sh.camera.updateProjectionMatrix();sh.normalBias=.018;sh.bias=-.00022;}
}
export { makeContactShadow } from '../../src/vehicles/contact-shadow.mjs';
