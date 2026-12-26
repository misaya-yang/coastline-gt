// Long and short routes share the same creek. Keep the water within the
// surveyed bed, meeting a pair of low, terrain-seated alluvial banks.
export function alderCreekBed(T,group,{low,datum,ground,waterZ,waterY,waterMat,groundMat}){
 const steps=low?315:576,rows=[];
 const p=[],uv=[],idx=[],shore=[],tint=[],st=[],bank=[];
 const wave=x=>.48*Math.sin(x*.069)+.36*Math.cos(.103*x)+.2*Math.sin(.23*x);
 for(let i=0;i<=steps;i++){
  const x=-1100+i*2200/steps,z=waterZ(x),bed=ground(x,z);
  const width=5.34+1.32*wave(x);
  const hit=datum.near(x,z);
  const level=Math.min(waterY(x,z,'forest'),bed+1.82,hit.d<24?hit.y-1.48:Infinity);
  rows.push({x,z,width,level});
 }
 for(const [i,q] of rows.entries()){
  const {x,z,width}=q;
  const y=Math.min(q.level,.22*rows[Math.max(0,i-1)].level+.56*q.level+.22*rows[Math.min(steps,i+1)].level);
  for(const side of [-1,1]){
   const w=width+wave(x+57*side)*.57;
   const zz=z+side*w,hit=datum.near(x,zz);
   const surface=Math.min(y,hit.d<21?hit.y-1.42:y);
   p.push(x,surface,zz);uv.push(x*.10,side);
   const start=shore.length/3;
   for(const [gap,rise] of [[-.63,-.46],[.06,.24],[1.91,.49],[4.32,.29],[8.21,-.28]]){
    const v=zz+side*gap,h=datum.near(x,v);
    const floor=ground(x,v);
    const top=gap>7?floor-.28:Math.max(floor-.17,surface+rise+.15*wave(x+gap+side*7));
    shore.push(x,Math.min(top,h.d<20?h.y-.95:top),v);
    st.push(x*.112,v*.112);tint.push(.124,.115,.083);
   }
   if(i<steps)for(let j=start;j<start+4;j++){
    if(side>0)bank.push(j,j+1,j+10,j+1,j+11,j+10);
    else bank.push(j,j+10,j+1,j+1,j+10,j+11);
   }
  }
  if(i<steps){const k=i*2;idx.push(k,k+1,k+2,k+1,k+3,k+2);}
 }
 function strip(name,positions,coords,indices,material,colors){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
  if(colors)g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);g.computeVertexNormals();
  const m=new T.Mesh(g,material);
  m.name=name;m.receiveShadow=true;group.add(m);
 }
 waterMat.roughness=.44;waterMat.metalness=.01;waterMat.envMapIntensity=.24;
 waterMat.color.setHex(0x304641);
 strip('Alder Creek / broken reflective channel',p,uv,idx,waterMat);
 strip('Alder Creek / forested banks and deposited gravel',shore,st,bank,groundMat,tint);
}
