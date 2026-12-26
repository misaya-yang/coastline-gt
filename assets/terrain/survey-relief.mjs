// Selected-course terrain, not an image of mountains: local USGS/NASA SRTM samples.
export function decodeSurvey95(data){
 const b=new DataView(data);if(b.byteLength<32||b.getUint32(0,false)!==0x48543935)throw Error('Invalid elevation survey');
 const n=b.getUint16(4,true),r=b.getInt16(6,true),N=n*n;if(n<2||n>512||r<10||data.byteLength!==8+N*3)throw Error('Unrecognised survey dimensions');
 const H=new Float32Array(N),C=new Uint8Array(data,8+N*2,N);for(let i=0;i<N;i++)H[i]=b.getInt16(8+i*2,true)*.125;
 const scale=(n-1)/(2*r);return function sample(x,z,out){const a=Math.min(n-1.00001,Math.max(0,(x+r)*scale)),d=Math.min(n-1.00001,Math.max(0,(z+r)*scale)),i=Math.floor(a),j=Math.floor(d),f=a-i,g=d-j,k=i+n*j;
  out.y=(H[k]*(1-f)+H[k+1]*f)*(1-g)+(H[k+n]*(1-f)+H[k+n+1]*f)*g;
  out.hollow=((C[k]*(1-f)+C[k+1]*f)*(1-g)+(C[k+n]*(1-f)+C[k+n+1]*f)*g)/255;return out;
 };
}
export async function readSurvey95(id,signal=AbortSignal.timeout(18000)){
 if(id!=='akina'&&id!=='bayin')throw Error('No regional elevation survey');const response=await fetch(new URL('./regions/'+id+'-survey95.bin.gz',import.meta.url),{signal});
 if(!response.ok)throw Error('Survey HTTP '+response.status);let buf=await response.arrayBuffer();const b=new Uint8Array(buf);if(b[0]===31&&b[1]===139)buf=await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();return decodeSurvey95(buf);
}
