// Lossless channel-wise signed deltas + byte lanes. Equivalent GPU vertex/index
// buffers, fewer transferred bytes and no base64 parser or runtime decoder asset.
// Network budget uses progress (not a short fixed deadline), so a slow but
// active mobile connection works, while a stalled request cannot strand a menu.
export async function fetchVehicleBytes(url,{fetchFn=fetch,idleMs=12000,totalMs=90000,maxBytes=24*1024*1024,clock=globalThis}={}){
 const controller=new AbortController();let idle,total,fail;
 const timeout=new Promise((_,reject)=>{fail=reason=>{reject(Error('vehicle asset: '+reason));controller.abort();};});
 function arm(){clock.clearTimeout(idle);idle=clock.setTimeout(()=>fail('download stalled'),idleMs);}
 const data=(async()=>{
  const response=await fetchFn(url,{signal:controller.signal});
  if(!response.ok)throw Error('vehicle HTTP '+response.status);
  const reader=response.body?.getReader?.();
  if(!reader){clock.clearTimeout(idle);const b=new Uint8Array(await response.arrayBuffer());if(b.byteLength>maxBytes)throw Error('vehicle asset: oversized payload');return b;}
  const chunks=[];let n=0;arm();
  try{for(;;){const {done,value}=await reader.read();if(done)break;if(!value?.length)continue;n+=value.length;if(n>maxBytes){controller.abort();throw Error('vehicle asset: oversized payload');}chunks.push(value);arm();}}
  finally{reader.releaseLock();}
  if(chunks.length===1)return chunks[0];const bytes=new Uint8Array(n);let off=0;for(const b of chunks){bytes.set(b,off);off+=b.length;}return bytes;
 })();
 try{arm();total=clock.setTimeout(()=>fail('total download deadline exceeded'),totalMs);return await Promise.race([data,timeout]);}
 finally{clock.clearTimeout(idle);clock.clearTimeout(total);}
}
export async function vehicleStream(url,expected){
 const raw=url.protocol==='file:'&&typeof process!=='undefined'?await (await import('node:fs/promises')).readFile(url):await fetchVehicleBytes(url,{maxBytes:Math.max(4*1024*1024,expected+1024*1024)});
 const b=new Uint8Array(raw);
 return b[0]===31&&b[1]===139?new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()):b;
}
export async function unpackStream(url,rows,expected){
 const source=await vehicleStream(url,expected);
 if(source.length!==expected)throw Error('vehicle asset length differs');
 return decodeVehicleRows(source,rows);
}
export function decodeVehicleRows(source,rows){
 const out=source.slice(),dv=new DataView(out.buffer);
 for(const [off,n,s,w] of rows){for(let c=0;c<s;c++){let last=0;const a=off+c*n*w;
 for(let i=0;i<n;i++){let z=source[a+i]|(source[a+n+i]<<8);if(w===4)z|=source[a+2*n+i]<<16|source[a+3*n+i]<<24;
 last=(last+((z>>>1)^-(z&1)))>>>0;const p=off+(i*s+c)*w;if(w===2)dv.setUint16(p,last,true);else dv.setUint32(p,last,true)}}}
 return out.buffer;
}
