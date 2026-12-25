// Local derivatives from the USGS Skagit tile. See CREDITS.md and the bake
// script for the transformation from geographic coordinates to the road.
export function decodeDivide(buffer){
 const view=new DataView(buffer);
 if(view.byteLength<8||view.getUint32(0)!==0x41445231)throw Error('Invalid Skagit terrain header');
 const size=view.getUint16(4,true),pitch=view.getUint16(6,true),mid=(size-1)/2;
 if(size!==461||pitch!==8||view.byteLength!==8+2*size*size)throw Error('Invalid Skagit terrain dimensions');
 const heights=new Float32Array(size*size);
 for(let i=0;i<size;i++){
  let h=0;
  for(let j=0;j<size;j++){
   const k=i*size+j;
   h+=view.getInt16(8+2*k,true);heights[k]=h/32;
  }
 }
 return (x,z)=>{
  const ix=Math.max(0,Math.min(size-1.0001,mid+x/pitch)),iz=Math.max(0,Math.min(size-1.0001,mid+z/pitch));
  const i=Math.floor(ix),j=Math.floor(iz),u=ix-i,v=iz-j,k=j*size+i;
  return (1-v)*((1-u)*heights[k]+u*heights[k+1])+v*((1-u)*heights[k+size]+u*heights[k+size+1]);
 };
}
export async function loadDivide(){
 const r=await fetch(new URL('./alder-divide.bin.gz',import.meta.url),{signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('Unavailable Skagit elevation');
 let buf=await r.arrayBuffer();
 if(new DataView(buf).getUint16(0)===0x1f8b){
  buf=await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 }
 return decodeDivide(buf);
}
