// The 3DEP escarpments share the Red Canyon sediment projection, shadow
// pass and metres, but have their own rotated grids outside the road cut.
import {vehicleStream} from '../../cars/geometry-stream.mjs';

const files=[new URL('./divides.bin.gz',import.meta.url),new URL('./divides-low.bin.gz',import.meta.url)];
const unit=t=>Math.max(0,Math.min(1,t));

export function decodeDivides(data){
 const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
 if(data.byteLength<8||view.getUint32(0)!==0x43474432)throw Error('Invalid canyon divide header');
 const count=view.getUint32(4,true),sections=[];
 if(count<1||count>64)throw Error('Invalid canyon divide count');
 let p=8;
 for(let i=0;i<count;i++){
  if(p+32>data.byteLength)throw Error('Truncated divide');
  const w=view.getUint16(p,true),h=view.getUint16(p+2,true),n=w*h;
  const relative=view.getUint32(p+4,true);
  const frame=Array.from({length:6},(_,j)=>view.getFloat32(p+8+4*j,true));p+=32;
  if(w<3||h<3||n>=65536||p+4*n>data.byteLength||frame.some(f=>!Number.isFinite(f))||
    relative>1||frame[2]*frame[5]-frame[3]*frame[4]<=0)throw Error('Invalid divide frame');
  const heights=new Int16Array(n);
  for(let k=0;k<n;k++,p+=2)heights[k]=view.getInt16(p,true)+(k%w?heights[k-1]:0);
  sections.push({w,h,frame,heights,relative,contact:data.subarray(p,p+n),occlusion:data.subarray(p+n,p+2*n)});
  p+=2*n;
 }
 if(p!==data.byteLength)throw Error('Unexpected trailing divide data');
 return sections;
}

function attach(T,{frame,w,h,heights,relative,contact,occlusion},id,{rockMaterial,ground,datum}){
 const [x0,z0,dx,dz,ex,ez]=frame,n=w*h;
 const positions=new Float32Array(3*n),colour=new Uint8Array(3*n);
 const relief=new Float32Array(n),drain=new Uint8Array(n*2),sun=new Uint8Array(n*2),curve=new Float32Array(n);
 const index=new Uint16Array(6*(w-1)*(h-1));
 let used=0;
 for(let row=0,k=0;row<h;row++)for(let col=0;col<w;col++,k++){
  const x=x0+dx*col+ex*row,z=z0+dz*col+ez*row;
  const base=ground(x,z),d=datum.near(x,z).d;
  // Every outer seam closes below the grade. The protected inner cut
  // also lets both roads pass through different parts of the same draw.
  const a=unit(relative?(d-14)/8:(d-48)/50),b=contact[k]/255*a*a*(3-2*a);
  const lift=relief[k]=(heights[k]*.125-(relative?0:base))*b-(relative?1.5:7.2)*(1-b);
  const cavity=occlusion[k]/255;
  positions[k*3]=x;positions[k*3+1]=base+lift;positions[k*3+2]=z;
  const iron=.83+.32*b-.34*cavity;
  colour[k*3]=90*iron;colour[k*3+1]=40*iron;colour[k*3+2]=19*iron;
  drain[k*2]=86*cavity;drain[k*2+1]=73*(1-b);
  sun[k*2]=254-87*cavity;sun[k*2+1]=255;
  curve[k]=.63*(cavity-.41);
  if(!row||!col)continue;
  const i=k-w-1;
  if(Math.max(lift,relief[i],relief[k-1],relief[k-w])<(relative?-1:-4))continue;
  index[used++]=i;index[used++]=k-1;index[used++]=k-w;
  index[used++]=k-w;index[used++]=k-1;index[used++]=k;
 }
 if(!used)return;
 const geo=new T.BufferGeometry();
 for(const [name,values,size]of [['position',positions,3],['color',colour,3],['landformCurvature',curve,1],
    ['ridgeLight',sun,2],['arroyos',drain,2]])
  geo.setAttribute(name,new T.BufferAttribute(values,size,values instanceof Uint8Array));
 geo.setIndex(new T.BufferAttribute(index.subarray(0,used),1));
 geo.computeVertexNormals();geo.computeBoundingBox();geo.computeBoundingSphere();
 const mesh=new T.Mesh(geo,rockMaterial);
 mesh.name=(relative?'Red Canyon / plucked footwall ':'Red Canyon / outer watershed ')+id;
 mesh.receiveShadow=true;mesh.userData.overhang=true;
 return mesh;
}

export async function installDivides(T,group,settings){
 const all=decodeDivides(await vehicleStream(files[+settings.low],750000));
 const mountain=new T.Group();mountain.name='Red Canyon / plateau country';
 for(const [id,source] of all.entries()){
  if(source.relative&&settings.track.layout!=='grand')continue;
  const mesh=attach(T,source,id,settings);
  if(mesh)mountain.add(mesh);
 }
 group.add(mountain);
 return mountain;
}
