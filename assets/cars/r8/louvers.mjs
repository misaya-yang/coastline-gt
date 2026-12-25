// The donor's rear grille slats cross its curved body at the inboard end.
// Trim each face against the actual shroud edge. Cut normals are interpolated
// from the source so the thin remaining blade still shades like moulded ABS.
export function trimRearLouvers(T,geometry){
  const p=geometry.attributes.position,n=geometry.attributes.normal;
  const positions=[],normals=[],indices=[];
  for(let i=0;i<p.count;i++){
    positions.push(p.getX(i),p.getY(i),p.getZ(i));
    normals.push(n.getX(i),n.getY(i),n.getZ(i));
  }
  function crossing(a,b,t){
    const id=positions.length/3;
    for(let k=0;k<3;k++){
      const i=a*3+k,j=b*3+k;
      positions.push(positions[i]+t*(positions[j]-positions[i]));
      normals.push(normals[i]+t*(normals[j]-normals[i]));
    }
    return id;
  }
  const original=geometry.index.array;
  for(let i=0;i<original.length;i+=3){
    const triangle=[original[i],original[i+1],original[i+2]];
    const cx=triangle.reduce((acc,j)=>acc+p.getX(j),0)/3;
    const cy=triangle.reduce((acc,j)=>acc+p.getY(j),0)/3;
    const rear=Math.abs(cx)>.37&&cy>.481&&cy<.674&&triangle.every(j=>p.getZ(j)<-1.72);
    if(!rear){indices.push(...triangle);continue;}
    const distance=j=>Math.sign(cx)*p.getX(j)-(.511+.205*(.663-p.getY(j)));
    const polygon=[];
    for(let j=0;j<3;j++){
      const a=triangle[j],b=triangle[(j+1)%3],da=distance(a),db=distance(b);
      if(da>=0)polygon.push(a);
      if((da<0)!==(db<0))polygon.push(crossing(a,b,da/(da-db)));
    }
    for(let j=1;j+1<polygon.length;j++)indices.push(polygon[0],polygon[j],polygon[j+1]);
  }
  const trimmed=new T.BufferGeometry();
  trimmed.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  trimmed.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  trimmed.setIndex(indices);
  trimmed.boundingBox=geometry.boundingBox;
  trimmed.boundingSphere=geometry.boundingSphere;
  return trimmed;
}
