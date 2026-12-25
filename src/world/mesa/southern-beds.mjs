// Upper and lower edges of every Blender strip sit inside the parent
// terrain. The cantilever between them is independent of the XZ grid.
const url=new URL('../../../assets/terrain/mesa-survey/southern-beds.bin.gz',import.meta.url);
export function decodeBeds(buffer){
 const data=new DataView(buffer);
 if(data.byteLength<8||data.getUint32(0)!==0x42454431)throw Error('Invalid southern bed header');
 const count=data.getUint32(4,true),beds=[];
 if(count<1||count>1024)throw Error('Invalid bed count');
 let at=8;
 for(let k=0;k<count;k++){
  const n=data.getUint16(at,true);
  if(n<2||n>1024||at+8+n*48>data.byteLength)throw Error('Invalid bed extent');
  const origin=[2,4,6].map(d=>data.getInt16(at+d,true));
  at+=8;
  const vertices=new Float32Array(n*24);
  for(let i=0;i<vertices.length;i++,at+=2)vertices[i]=origin[i%3]+.01*data.getInt16(at,true);
  beds.push(vertices);
 }
 if(at!==data.byteLength)throw Error('Trailing bed data');
 return beds;
}
export async function loadSouthernBeds(){
 const r=await fetch(url,{signal:AbortSignal.timeout(18000)});
 if(!r.ok)throw Error('Southern bed geometry HTTP '+r.status);
 let data=await r.arrayBuffer();
 if(new DataView(data).getUint16(0)===0x1f8b){
  const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
  data=await new Response(stream).arrayBuffer();
 }
 return decodeBeds(data);
}

export function mountSouthernBeds(T,group,material,field,beds){
 const tiles=new Map();
 // The wall, crown and toe have different open solid angles. This is a
 // local cavity term only. Long shadows follow the same DEM as the road.
 const openness=[.78,.84,.91,.85,.94,.98,.99,.92];
 const lip=[-.11,-.08,.11,-.21,.18,.14,.09,-.09];
 for(const pos of beds){
  const key=Math.floor(pos[0]/164)+16*Math.floor(pos[2]/155);
  if(!tiles.has(key))tiles.set(key,{p:[],light:[],range:[],faces:[]});
  const {p,light,range,faces}=tiles.get(key);
  for(let j=0;j<pos.length;j+=3){
   const x=pos[j],y=pos[j+1],z=pos[j+2];
   const q=p.length/3,k=(j/3)%8;
   p.push(x,y,z);
   range.push(Math.round(191.5+lip[k]*63.5));
   const sun=Math.min(1,Math.max(.015,(y-field.lightBoundary(x,z)+.55)*1.6));
   light.push(Math.round(255*openness[k]),Math.round(255*sun),255);
   if(j>=24&&k)faces.push(q-9,q-1,q,q-9,q,q-8);
  }
 }
 for(const {p,light,range,faces} of tiles.values()){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('mesaRange',new T.Uint8BufferAttribute(range,1));
  g.setAttribute('mesaLight',new T.Uint8BufferAttribute(light,3,true));
  g.setIndex(faces);g.computeVertexNormals();g.computeBoundingSphere();
  const m=new T.Mesh(g,material);
  m.name='Fruita / exposed southern sandstone ledges';
  m.userData.mesaDetail=true;
  m.receiveShadow=true;m.castShadow=true;
  m.renderOrder=1;
  group.add(m);
 }
}
