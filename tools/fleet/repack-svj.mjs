import {writeFile} from 'node:fs/promises';
import {gunzipSync,gzipSync} from 'node:zlib';
import original from '../../assets/cars/svj-v3-packed.mjs';
import meta from '../../assets/cars/svj-v3.mjs';
// Reproducible with the original (legacy JS) payload; the distributed file
// uses Python's gzip header, so compressed-byte digest need not be identical.
const raw=gunzipSync(Buffer.from(original,'base64')),output=Buffer.from(raw);
for(const e of Object.values(meta.groups).flat())for(const [off,n,s,w] of [[e.v,e.n,e.c?9:6,2],[e.i,e.l,1,e.w?4:2],...(e.ll?[[e.li,e.ll,1,e.w?4:2]]:[])]){
 for(let c=0;c<s;c++){let last=0;for(let i=0;i<n;i++){const k=raw.readUIntLE(off+(i*s+c)*w,w),d=w===2?(k-last)<<16>>16:k-last|0;last=k;const v=((d<<1)^(d>>31))>>>0;for(let j=0;j<w;j++)output[off+(c*w+j)*n+i]=v>>>(j*8)&255;}}
}
await writeFile(new URL('../../assets/cars/svj-model.bin.gz',import.meta.url),gzipSync(output,{level:6}));
