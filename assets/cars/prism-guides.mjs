// Low-relief facets directly over the existing stop-lamp lens. These are
// single-car, body-local surfaces with physical thickness and polished
// bevels. Each seat was ray measured on its own lens in the parked rig.
import {vehicleStream} from './geometry-stream.mjs';
const models=['930','chiron','gtr','gt3','r8','amggt','svj','f40'];
let cache;
export function makePrisms(T,model,bytes){
 const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),index=models.indexOf(model);
 if(dv.getUint32(0)!==0x4c4e5331||(dv.byteLength-4)%16)throw Error('Bad optical seats');
 const pos=[],indices=[],colors=[],point=[];
 for(let k=4;k<bytes.length;k+=16){
  if(bytes[k]!==index)continue;
  const [x,y,z,w,h,dx,dy]=Array.from({length:7},(_,i)=>dv.getInt16(k+2+2*i,true)/10000);
  const reflector=bytes[k+1]===1;
  const count=reflector||model==='gtr'?8:6;
  const cell=model==='930'||model==='gt3'||model==='chiron';
  const height=reflector?.34:.48;
  let start=-1;
  for(const [scale,depth,glint] of [[1,-.002,.18],[.96,.0007,.42],[.73,.0026,1],[.35,.0031,.59],[.025,.0035,.88]]){
   const base=pos.length/3;
   for(let j=0;j<count;j++){
    const theta=((j+.5)/count)*Math.PI*2;
    const c=Math.cos(theta),s=Math.sin(theta);
    const u=w*(cell?Math.sign(c)*Math.sqrt(Math.abs(c)):c)*scale;
    const v=h*(cell?Math.sign(s)*Math.sqrt(Math.abs(s)):s)*scale;
    point[0]=x+u;point[1]=y+v;point[2]=z+dx*u+dy*v-depth*height;
    pos.push(...point);colors.push(glint,glint*.61,glint*.57);
    if(start>=0){
     const n=(j+1)%count;
     indices.push(start+j,base+j,start+n,start+n,base+j,base+n);
    }
   }
   start=base;
  }
  for(let i=2;i<count;i++)indices.push(start,start+i,start+i-1);
 }
 if(!indices.length)return;
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 g.setIndex(indices);g.computeVertexNormals();
 const m=new T.MeshPhysicalMaterial({color:0x81161d,vertexColors:true,emissive:0xff2110,emissiveIntensity:.07,
  roughness:.3,clearcoat:.64,clearcoatRoughness:.26,metalness:.08});
 m.name='Ruby acrylic / fluted guides';
 const mesh=new T.Mesh(g,m);mesh.name='Rear optics / seated prismatic guides';mesh.receiveShadow=true;
 return mesh;
}

export async function mountPrisms(T,model,shell){
 const bytes=await (cache??=vehicleStream(new URL('./light-prisms.bin.gz',import.meta.url),16384)
  .catch(error=>{cache=null;throw error;}));
 const mesh=makePrisms(T,model,bytes);
 if(mesh)shell.add(mesh);
 return mesh?.material;
}
