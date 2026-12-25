// Separate vertical sections in the terrain's own survey frame. These may
// double back over the same XZ. The driveable surface remains a height field.
const fine=new URL('./fruita-scarps.bin.gz',import.meta.url);
const coarse=new URL('./fruita-scarps-low.bin.gz',import.meta.url);

export function decodeScarps(buffer){
 const view=new DataView(buffer);
 if(view.byteLength<8||view.getUint32(0)!==0x46534331)throw new Error('Invalid Fruita face data');
 const stride=view.getUint16(4,true),count=view.getUint16(6,true);
 if(![1,2].includes(stride)||count!==2)throw new Error('Invalid Fruita cliff sampling');
 let offset=8;
 const cliffs=[];
 for(let i=0;i<count;i++){
  if(offset+8>buffer.byteLength)throw new Error('Missing Fruita cliff');
  const u0=view.getInt16(offset,true),v0=view.getInt16(offset+2,true);
  const width=view.getUint16(offset+4,true),height=view.getUint16(offset+6,true);
  const size=width*height;
  offset+=8;
  if(width<2||height<2||width>1200||height>650||offset+size*3>view.byteLength)throw new Error('Invalid Fruita face grid');
  const depth=new Int16Array(size);
  for(let k=0;k<size;k++)depth[k]=view.getInt16(offset+k*2,true);
  const convex=new Uint8Array(buffer,offset+size*2,size);
  offset+=size*3;
  cliffs.push({depth,convex,stride,width,height,u0,v0,left:i===1});
 }
 if(offset!==buffer.byteLength)throw new Error('Unexpected Fruita cliff tail');
 return cliffs;
}

export async function loadScarps(low){
 const response=await fetch(low?coarse:fine,{signal:AbortSignal.timeout(18000)});
 if(!response.ok)throw new Error('Fruita EPT HTTP '+response.status);
 const data=await response.arrayBuffer();
 if(new DataView(data).getUint16(0)!==0x1f8b)return decodeScarps(data);
 const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
 return decodeScarps(await new Response(stream).arrayBuffer());
}
