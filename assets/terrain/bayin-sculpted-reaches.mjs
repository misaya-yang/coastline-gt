// Metre geometry and soil masks baked from the editable Blender survey sheets.
// The approved road apron and active river are guarded by bayinAlluvium.
const HEADER=10, GRID=8, POINT=6, RIVER_POINT=28;
const mix=(a,b,t)=>a+(b-a)*t;
const channels=['delta','seep','gravel','cut','sod'];

export function decodeBayinReaches(buffer){
 const raw=new DataView(buffer);
 if(raw.byteLength<HEADER||raw.getUint32(0,false)!==0x42535231)throw new Error('Invalid Bayanbulak reach geometry');
 const pitch=raw.getUint16(4,true), sheets=raw.getUint16(6,true), rivers=raw.getUint16(8,true);
 if(pitch!==4||sheets>16||rivers>8)throw new Error('Invalid Bayanbulak reach dimensions');
 const geologies=[],water=[];
 let cursor=HEADER;
 for(let i=0;i<sheets;i++){
  const x0=raw.getInt16(cursor,true), z0=raw.getInt16(cursor+2,true);
  const cols=raw.getUint16(cursor+4,true), rows=raw.getUint16(cursor+6,true);
  cursor+=GRID;
  if(cols<2||rows<2||cols>512||rows>512||cursor+POINT*cols*rows>raw.byteLength){
   throw new Error('Incomplete Bayanbulak reach tile');
  }
  geologies.push({x0,z0,x1:x0+(cols-1)*pitch,z1:z0+(rows-1)*pitch,cols,offset:cursor});
  cursor+=POINT*cols*rows;
 }
 for(let i=0;i<rivers;i++){
  const count=raw.getUint16(cursor,true), rows=[];
  cursor+=2;
  if(count<2||count>800||cursor+RIVER_POINT*count>raw.byteLength)throw new Error('Incomplete Bayanbulak water ribbon');
  for(let j=0;j<count;j++){
   const values=Array.from({length:7},(_,k)=>raw.getFloat32(cursor+4*k,true));
   const [ax,az,ay,bx,bz,by,flow]=values;
   const width=Math.hypot(bx-ax,bz-az)*.5;
   if(!values.every(Number.isFinite)||width<.2||width>60)throw new Error('Invalid Bayanbulak water row');
   rows.push({x:(ax+bx)*.5,z:(az+bz)*.5,y:(ay+by)*.5,dx:(bx-ax)/(2*width),dz:(bz-az)/(2*width),width,flow});
   cursor+=RIVER_POINT;
  }
  water.push(rows);
 }
 if(cursor!==raw.byteLength)throw new Error('Unexpected Bayanbulak reach bytes');

 function sample(x,z,out){
  for(const channel of channels)out[channel]=0;
  for(const {x0,z0,x1,z1,cols,offset} of geologies){
   if(x<=x0||x>=x1||z<=z0||z>=z1)continue;
   const u=(x-x0)/pitch,v=(z-z0)/pitch,i=Math.floor(u),j=Math.floor(v);
   const s=u-i,t=v-j,a=offset+POINT*(i+j*cols),b=a+POINT*cols;
   out.delta+=mix(mix(raw.getInt16(a,true),raw.getInt16(a+POINT,true),s),
    mix(raw.getInt16(b,true),raw.getInt16(b+POINT,true),s),t)/128;
   for(let k=1;k<channels.length;k++){
    const c=k+1,key=channels[k];
    const blend=mix(mix(raw.getUint8(a+c),raw.getUint8(a+POINT+c),s),
     mix(raw.getUint8(b+c),raw.getUint8(b+POINT+c),s),t)/255;
    out[key]=Math.max(out[key],blend);
   }
  }
  return out;
 }

 return {sample,water(low){
  return water.map(rows=>{
   const reach=[];
   for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i],parts=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/(low?7:3.8));
    for(let j=0;j<parts;j++){
     const u=j/parts,dx=mix(a.dx,b.dx,u),dz=mix(a.dz,b.dz,u),norm=Math.hypot(dx,dz);
     reach.push({x:mix(a.x,b.x,u),z:mix(a.z,b.z,u),y:mix(a.y,b.y,u),width:mix(a.width,b.width,u),
      dx:dx/norm,dz:dz/norm,flow:mix(a.flow,b.flow,u)});
    }
   }
   reach.push(rows.at(-1));
   return reach;
  });
 }};
}
