// Continuous ring and bedding sections exported from the editable Blender scene.
const files=[
 new URL('../../../assets/terrain/mesa-upper/upper-ledges.bin.gz',import.meta.url),
 new URL('../../../assets/terrain/mesa-upper/upper-ledges-low.bin.gz',import.meta.url)
];
const names=['East lobe','Opposite spur','Return nose','Receding headland'];
const unit=x=>Math.min(1,Math.max(0,x));
function ease(a,b,x){const t=unit((x-a)/(b-a));return t*t*(3-2*t);}

export function decodeUpperLedges(bytes){
 const data=new DataView(bytes);
 if(data.byteLength<6)throw new Error('Invalid Fruita upper ledges');
 const tag=data.getUint32(0);
 if(tag!==0x55504c31&&tag!==0x55504c32)throw new Error('Invalid Fruita upper ledges');
 const sculpted=tag===0x55504c32;
 const count=data.getUint16(4,true),beds=[];
 if(count!==names.length)throw new Error('Missing Fruita bed');
 let offset=6;
 for(let i=0;i<count;i++){
  if(offset+8>data.byteLength)throw new Error('Truncated Fruita bed');
  const vertices=data.getUint32(offset,true),triangles=data.getUint32(offset+4,true);
  offset+=8;
  if(vertices<4||vertices>16000||triangles>32000||offset+vertices*(sculpted?9:8)+triangles*6>data.byteLength)
   throw new Error('Invalid Fruita bed dimensions');
  const positions=new Float32Array(vertices*3),support=new Float32Array(vertices);
  for(let p=0;p<vertices;p++){
   const k=p*3;
   positions[k]=200+data.getInt16(offset,true)*.01;
   positions[k+1]=data.getInt16(offset+2,true)*.01;
   positions[k+2]=200+data.getInt16(offset+4,true)*.01;
   support[p]=data.getInt16(offset+6,true)*.01;
   offset+=8;
  }
  const convexity=sculpted?new Uint8Array(bytes,offset,vertices):null;
  if(sculpted)offset+=vertices;
  const index=new Uint16Array(triangles*3);
  for(let j=0;j<index.length;j++,offset+=2){
   index[j]=data.getUint16(offset,true);
   if(index[j]>=vertices)throw new Error('Invalid Fruita bed indices');
  }
  beds.push({name:names[i],positions,support,convexity,index});
 }
 if(offset!==data.byteLength)throw new Error('Unexpected Fruita bed trailer');
 return beds;
}

export function placeUpperLedges(T,group,material,field,beds,{low=false}={}){
 const ledges=new T.Group();
 ledges.name='Fruita / Blender inner-valley sandstone beds';
 for(const {name,positions,support,convexity,index} of beds){
  const pos=positions.slice(),n=support.length;
  const joined=convexity&&(name==='East lobe'||name==='Opposite spur');
  const range=new Uint8Array(n),light=new Uint8Array(n*3);
  for(let i=0;i<n;i++){
   const k=i*3,x=pos[k],z=pos[k+2],ground=field.ground(x,z);
   const clearance=field.near(x,z)?.d??122;
   const match=Math.max(-5,Math.min(5,ground-support[i]));
   const seat=joined?1-.26*ease(.12,1.54,pos[k+1]-support[i]):.74;
   const y=clearance<17.8?Math.min(ground-.26,pos[k+1]):pos[k+1]+match*seat;
   pos[k+1]=y;
   const rise=unit((y-ground)*.22);
   const open=Math.min(1,Math.max(.04,(y-field.lightBoundary(x,z)+.80)*.62));
   const skin=ease(.13,1.31,y-ground);
   const apron=Math.min(122,clearance);
   range[i]=joined?Math.round(apron+(convexity[i]-apron)*skin):176;
   light[k]=Math.round(137+58*rise);
   light[k+1]=Math.round(255*open);
   light[k+2]=Math.round(255*rise*rise*(3-2*rise));
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(pos,3));
  g.setAttribute('mesaLight',new T.BufferAttribute(light,3,true));
  g.setAttribute('mesaRange',new T.BufferAttribute(range,1,false));
  g.setIndex(new T.BufferAttribute(index,1));
  g.computeVertexNormals();g.computeBoundingSphere();
  const m=new T.Mesh(g,material);
  m.name='Fruita / Blender bed · '+name;
  m.castShadow=!low;
  m.receiveShadow=true;
  m.renderOrder=2;
  m.userData.mesaDetail=true;
  ledges.add(m);
 }
 group.add(ledges);
 return ledges;
}

export async function mountUpperLedges(T,group,material,field,low){
 const response=await fetch(files[+!!low],{signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw new Error('Fruita upper bed HTTP '+response.status);
 let bytes=await response.arrayBuffer();
 if(new DataView(bytes).getUint16(0)===0x1f8b){
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  bytes=await new Response(stream).arrayBuffer();
 }
 return placeUpperLedges(T,group,material,field,decodeUpperLedges(bytes),{low});
}
