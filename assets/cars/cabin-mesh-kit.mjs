// World-space cabin sections. The two cars keep their donor mounting points.
export function cabinMeshKit(T) {
 const buffers=new Map();
 function append(tag,points,triangles) {
  if(!buffers.has(tag))buffers.set(tag,{points:[],triangles:[]});
  const batch=buffers.get(tag),offset=batch.points.length/3;
  for(const coordinate of points)batch.points.push(coordinate);
  for(const vertex of triangles)batch.triangles.push(offset+vertex);
 }
 function solid(tag,g,x,y,z,rx=0,ry=0,rz=0) {
  if(rx)g.rotateX(rx);
  if(ry)g.rotateY(ry);
  if(rz)g.rotateZ(rz);
  g.translate(x,y,z);
  append(tag,g.attributes.position.array,g.index.array);
  g.dispose();
 }
 function cord(tag,points,radius=.0025,closed=false) {
  const vertices=points.map(p=>new T.Vector3(...p));
  const line=points.length===2?new T.LineCurve3(...vertices):new T.CatmullRomCurve3(vertices,closed,'centripetal');
  solid(tag,new T.TubeGeometry(line,Math.max(1,points.length*2),radius,6,closed),0,0,0);
 }
 function build(materials,model) {
  return [...buffers.entries()].map(([tag,{points,triangles}])=>{
   const positions=[],vertices=new Map(),indices=[];
   for(const i of triangles){
    const p=points.slice(i*3,i*3+3),key=p.map(x=>Math.round(x*1000000)).join('/');
    if(!vertices.has(key)){vertices.set(key,positions.length/3);positions.push(...p);}
    indices.push(vertices.get(key));
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices);
   g.computeVertexNormals();g.computeBoundingSphere();
   const m=new T.Mesh(g,materials[tag]);m.name=`${model} / ${m.material.name}`;
   m.receiveShadow=true;
   return m;
  });
 }
 return {append,solid,cord,build};
}

// Weld only coincident positions for connectivity tests. The original
// buffers keep the donor's independent normals and material seam vertices.
export function cabinIslands(geometry){
 const position=geometry.attributes.position,triangles=geometry.index.array;
 const weld=new Map(),point=[],remap=[],parents=[];
 for(let i=0;i<position.count;i++){
  const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
  const key=`${Math.round(x*10000)}/${Math.round(y*10000)}/${Math.round(z*10000)}`;
  if(!weld.has(key)){weld.set(key,point.length);parents.push(point.length);point.push([x,y,z]);}
  remap.push(weld.get(key));
 }
 function find(i){while(parents[i]!==i)i=parents[i]=parents[parents[i]];return i;}
 for(let i=0;i<triangles.length;i+=3){
  const a=remap[triangles[i]],b=remap[triangles[i+1]],c=remap[triangles[i+2]];
  parents[find(a)]=find(b);parents[find(b)]=find(c);
 }
 const islands=new Map();
 for(let i=0;i<triangles.length;i+=3){
  const id=find(remap[triangles[i]]);
  if(!islands.has(id))islands.set(id,{min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity],triangles:[]});
  const island=islands.get(id);
  for(let j=0;j<3;j++){
   const index=triangles[i+j],p=point[remap[index]];
   island.triangles.push(index);
   for(let k=0;k<3;k++){
    island.min[k]=Math.min(island.min[k],p[k]);island.max[k]=Math.max(island.max[k],p[k]);
   }
  }
 }
 return {point,remap,islands:[...islands.values()]};
}

export function cabinSubset(T,geometry,indices){
 const unique=new Map(),source=[];
 const local=indices.map(i=>{
  if(!unique.has(i)){unique.set(i,source.length);source.push(i);}
  return unique.get(i);
 });
 const out=new T.BufferGeometry();
 for(const [name,attribute] of Object.entries(geometry.attributes)){
  const n=attribute.itemSize,buffer=new attribute.array.constructor(n*source.length);
  for(const [j,i] of source.entries())for(let k=0;k<n;k++)buffer[j*n+k]=attribute.array[i*n+k];
  out.setAttribute(name,new T.BufferAttribute(buffer,n,attribute.normalized));
 }
 out.setIndex(local);out.computeBoundingBox();out.computeBoundingSphere();
 return out;
}
