// Development-only, zero-dependency lossless re-packer. The source is retained
// for reproducibility and compatibility with cached previous versions' JS.
import {readFile,writeFile} from 'node:fs/promises';
import {gzipSync,gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import meta from '../assets/cars/930/meta.mjs';
export function encode930(raw,description=meta){
 if(raw.length!==description.raw)throw new Error('Unexpected source size');
 const b=Buffer.alloc(raw.length+8);b.write('CGT2');b.writeUInt32LE(raw.length,4);
 function transform(off,rows,cols,w){
  const bits=w*8;
  for(let col=0;col<cols;col++){
   let last=0;
   for(let r=0;r<rows;r++){
    const val=raw.readUIntLE(off+(r*cols+col)*w,w),d=val-last;last=val;
    const signed=bits===16?d<<16>>16:d|0,zz=((signed<<1)^(signed>>31))>>>0;
    for(let j=0;j<w;j++) b[8+off+(col*w+j)*rows+r]=(zz>>>(8*j))&255;
   }
  }
 }
 for(const {v,n,i,l,w} of description.groups){transform(v,n,8,2);transform(i,l,1,w?4:2);}
 return b;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const source=await readFile(new URL('../assets/cars/930/body.bin.gz',import.meta.url));
 const packed=gzipSync(encode930(gunzipSync(source)),{level:9});
 await writeFile(new URL('../assets/cars/930/body-cgt2.bin.gz',import.meta.url),packed);
 console.log(`930 geometry: ${source.length} B → ${packed.length} B (${(100-100*packed.length/source.length).toFixed(2)}% fewer bytes)`);
}
