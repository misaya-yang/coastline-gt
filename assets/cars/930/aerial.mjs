// The 930 donor includes a fully extended telescopic radio aerial. Its
// socket sits on uninterrupted right-wing enamel. There are two independent
// batches on the road car and two disconnected remnants on the scaled LOD.
// Bounds are in the respective decoded body frames, before any world pose.
const fittings={
 chrome:{box:[-.744,-.701,.820,1.663,.796,.819],vertices:727,faces:912},
 cap:{box:[-.706,-.700,1.661,1.666,.795,.801],vertices:92,faces:108},
 rival:{box:[-.655,-.618,.744,1.507,.744,.762],vertices:94,faces:81}
};

// Run once on the private decoded buffers, before bounds or shared caches
// are built. Compact every stream in the same order, including the LOD's
// per-vertex finish. Removing indices alone leaves a false roof height.
export function remove930Aerial(T,g,part){
 const {box:[x0,x1,y0,y1,z0,z1],vertices,faces}=fittings[part];
 const position=g.attributes.position,src=position.array,indices=g.index.array;
 const remap=new Int32Array(position.count);
 let kept=0;
 for(let i=0,j=0;i<position.count;i++,j+=3){
  const aerial=src[j]>=x0&&src[j]<=x1&&src[j+1]>=y0&&src[j+1]<=y1&&src[j+2]>=z0&&src[j+2]<=z1;
  remap[i]=aerial?-1:kept++;
 }
 if(kept===position.count)return;
 if(position.count-kept!==vertices)throw Error('Unexpected 930 aerial geometry in '+part);
 let count=0;
 for(let i=0;i<indices.length;i+=3){
  const a=remap[indices[i]],b=remap[indices[i+1]],c=remap[indices[i+2]];
  if(a<0&&b<0&&c<0)continue;
  if(a<0||b<0||c<0)throw Error('930 aerial touches the body shell');
  indices[count++]=a;indices[count++]=b;indices[count++]=c;
 }
 if(indices.length-count!==faces*3)throw Error('Unexpected 930 aerial face count');
 g.setIndex(new T.BufferAttribute(indices.subarray(0,count),1));
 for(const [name,attribute] of Object.entries(g.attributes)){
  const {array,itemSize:n,normalized}=attribute;
  for(let i=0;i<remap.length;i++){
   const dest=remap[i];
   if(dest<0||dest===i)continue;
   for(let k=0;k<n;k++)array[dest*n+k]=array[i*n+k];
  }
  g.setAttribute(name,new T.BufferAttribute(array.subarray(0,kept*n),n,normalized));
 }
}
