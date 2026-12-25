// Co-registered with the 3DEP surface. A signed height correction (1/24 m)
// precedes the XZ normal, curvature and coverage at one sample per metre.
export function decodeApron(buffer){
 const data=new DataView(buffer);
 if(data.byteLength<12||data.getUint32(0)!==0x46415031)throw Error('Invalid Fruita apron header');
 const x=data.getInt16(4,true),z=data.getInt16(6,true);
 const width=data.getUint16(8,true),height=data.getUint16(10,true),size=width*height;
 if(width<2||height<2||width>2048||height>2048||data.byteLength!==12+5*size)
  throw Error('Invalid Fruita apron dimensions');
 const rise=new Int8Array(buffer,12,size);
 const rgba=new Uint8Array(buffer,12+size,4*size);
 function sample(px,pz){
  const a=px-x,b=pz-z;
  if(a<0||b<0||a>=width-1||b>=height-1)return 0;
  const i=Math.floor(a),j=Math.floor(b),k=i+j*width,u=a-i,v=b-j;
  return ((rise[k]*(1-u)+rise[k+1]*u)*(1-v)+(rise[k+width]*(1-u)+rise[k+width+1]*u)*v)/24;
 }
 return {x,z,width,height,rgba,sample};
}
