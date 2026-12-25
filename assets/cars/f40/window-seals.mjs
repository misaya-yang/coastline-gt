// Fit the rubber trim to the licensed donor's actual windshield and quarter
// glass edges. Each lip follows the glass bend and sits within the frame.
export function mountWindowSeals(T,skin){
 const name='F40 / formed windshield and quarter glass seals';
 if(skin.getObjectByName(name))return;
 const pane=skin.getObjectByName('F40 / F40_Window');
 if(!pane)return;
 const {position}=pane.geometry.attributes,source=pane.geometry.index.array;
 const points=[],tags=new Map(),remap=[];
 for(let i=0;i<position.count;i++){
  const p=new T.Vector3().fromBufferAttribute(position,i);
  const key=p.toArray().map(m=>Math.round(m*10000)).join('/');
  if(!tags.has(key)){tags.set(key,points.length);points.push(p);}
  remap.push(tags.get(key));
 }
 const parents=points.map((_,i)=>i);
 function leader(i){while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i];}return i;}
 const triangles=[];
 for(let i=0;i<source.length;i+=3){
  const a=remap[source[i]],b=remap[source[i+1]],c=remap[source[i+2]];
  if(a===b||b===c||a===c)continue;
  parents[leader(a)]=parents[leader(b)];parents[leader(b)]=leader(c);
  triangles.push([a,b,c]);
 }
 const islands=new Map();
 for(const tri of triangles){
  const strand=leader(tri[0]);
  if(!islands.has(strand))islands.set(strand,[]);
  islands.get(strand).push(tri);
 }
 const sizes=[...islands.values()].sort((a,b)=>b.length-a.length);
 const vertices=[],indices=[];
 const along=new T.Vector3(),n=new T.Vector3(),inner=new T.Vector3(),out=new T.Vector3();
 for(const [i,group] of sizes.entries()){
  const windshield=i===0;
  const sample=points[group[0][0]];
  if(!windshield&&sample.z>0)continue; // the upper sun strip is part of the same laminate
  out.set(windshield?0:Math.sign(sample.x),windshield?.51:.1,windshield?.86:0);
  const boundary=new Map();
  for(const [a,b,c] of group)for(const triple of [[a,b,c],[b,c,a],[c,a,b]]){
   const [u,v]=triple,key=Math.min(u,v)+'/'+Math.max(u,v);
   if(boundary.has(key))boundary.get(key).shared=true;
   else boundary.set(key,{triple,shared:false});
  }
  for(const {triple:[ai,bi,ci],shared} of boundary.values()){
   if(shared)continue;
   const a=points[ai],b=points[bi],c=points[ci];
   along.subVectors(b,a).normalize();
   inner.subVectors(c,a).addScaledVector(along,-inner.dot(along)).normalize();
   n.crossVectors(along,inner);
   if(n.dot(out)<0)n.negate();
   const profile=windshield?[[-.0025,-.0015],[.0008,.0026],[.0047,.0022],[.007,-.0003]]:
    [[-.0019,-.0011],[.0007,.0024],[.0037,.0011],[.0051,-.0003]];
   let start=vertices.length/3;
   for(const [across,height] of profile){
    for(const p of [a,b])vertices.push(...p.clone().addScaledVector(inner,across).addScaledVector(n,height).toArray());
    if(vertices.length/3>start+2){indices.push(start,start+1,start+2,start+1,start+3,start+2);start+=2;}
   }
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(indices);
 g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
 const seal=new T.Mesh(g,new T.MeshStandardMaterial({name:'F40 / glass perimeter EPDM',color:0x222323,
  side:T.DoubleSide,metalness:0,roughness:.66,envMapIntensity:.42}));
 seal.name=name;seal.receiveShadow=true;skin.add(seal);
}
