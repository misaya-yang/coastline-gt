// WebGL2 RGB9_E5 is linearly filterable; no CPU channel expansion, no GPU PMREM.
// Packed from Three's own 336 × 256 CubeUV render target, including every roughness band.
export function decodeRegionalAtlas(T, bytes, id){
 const w=336,h=256,n=w*h,header=16;
 if(bytes.byteLength!==header+4*n)throw Error('Invalid regional CubeUV length');
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(d.getUint32(0)!==0x43555631||d.getUint16(4,true)!==w||d.getUint16(6,true)!==h||
    d.getUint16(8,true)!==Number(T.REVISION)||d.getUint16(10,true)!==1||d.getUint32(12,true)!==n)throw Error('Unsupported regional CubeUV or engine revision');
 const start=bytes.byteOffset+header,values=start%4===0?new Uint32Array(bytes.buffer,start,n):new Uint32Array(bytes.slice(header).buffer);
 const t=new T.DataTexture(values,w,h,T.RGBFormat,T.UnsignedInt5999Type);
 t.name=id+' / captured prefiltered regional HDR';t.mapping=T.CubeUVReflectionMapping;t.colorSpace=T.LinearSRGBColorSpace;t.minFilter=t.magFilter=T.LinearFilter;t.generateMipmaps=false;t.flipY=false;t.needsUpdate=true;return t;
}
