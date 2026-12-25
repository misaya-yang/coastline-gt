// Use vertices from the captured shape, including its uneven underside.
// A bounding box or four probes at equal radii cannot describe a broken
// sandstone block resting on a sloping, triangulated ground surface.
export function rockEnvelope(geometry, cells=5){
 if(!geometry.boundingBox)geometry.computeBoundingBox();
 const {min,max}=geometry.boundingBox,p=geometry.attributes.position;
 const floors=new Map(),crowns=new Map();
 const radius=Math.hypot(Math.max(Math.abs(min.x),Math.abs(max.x)),
  Math.max(Math.abs(min.y),Math.abs(max.y)),Math.max(Math.abs(min.z),Math.abs(max.z)));
 const u=cells/Math.max(.00001,max.x-min.x),v=cells/Math.max(.00001,max.z-min.z);
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  const col=Math.min(cells-1,Math.floor((x-min.x)*u)),row=Math.min(cells-1,Math.floor((z-min.z)*v));
  const key=row*cells+col;
  if(!floors.has(key)||y<floors.get(key)[1])floors.set(key,[x,y,z]);
  if(!crowns.has(key)||y>crowns.get(key)[1])crowns.set(key,[x,y,z]);
 }
 return {radius,frontFloorZ:min.z+.58*(max.z-min.z),
  floors:[...floors.values()],crowns:[...crowns.values()]};
}

export function rockSeater(T,field){
 const point=new T.Vector3(),residual=[],front=[];
 function seat(pose,shape,{clearance=10.1,buried=.65,limitUp=.08,limitDown=.52,
  minVisible=.058,minimumSupport=.42,maxFrontGap=Infinity}={}){
  const {matrix,scale}=pose;
  const floor=field.ground,near=field.near,span=scale.x;
  const centre=near(pose.position.x,pose.position.z)?.d??Infinity;
  const checkClearance=centre-shape.radius*Math.max(scale.x,scale.y,scale.z)<clearance+.02;
  residual.length=0;
  front.length=0;
  for(const p of shape.floors){
   point.fromArray(p).applyMatrix4(matrix);
   if(checkClearance&&(near(point.x,point.z)?.d??Infinity)<clearance)return null;
   const gap=floor(point.x,point.z)-point.y;
   residual.push(gap);
   if(maxFrontGap<Infinity&&p[2]>=shape.frontFloorZ)front.push(gap);
  }
  if(!residual.length)return null;
  residual.sort((a,b)=>a-b);
  const contact=residual[Math.floor((1-buried)*(residual.length-1))];
  // A limestone or sandstone ledge can stand proud, but the scan must
  // not bridge the cut on its uphill vertices alone.
  front.sort((a,b)=>a-b);
  const lipLimit=front.length>=3?front[Math.floor(.32*(front.length-1))]+maxFrontGap*span:Infinity;
  const depression=Math.max(.014,.026*span);
  // Never lift a cliff face out of the seam already shared with its bed.
  const shift=Math.min(limitUp*span,Math.max(-limitDown*span,Math.min(contact,lipLimit)-depression));
  if(shift>lipLimit)return null;
  const footing=residual.filter(gap=>gap>shift+.006).length/residual.length;
  if(footing<minimumSupport)return null;
  let highest=-Infinity,readable=0;
  for(const p of shape.crowns){
   point.fromArray(p).applyMatrix4(matrix);
   if(checkClearance&&(near(point.x,point.z)?.d??Infinity)<clearance)return null;
   const rise=point.y+shift-floor(point.x,point.z);
   highest=Math.max(highest,rise);
   if(rise>.045)readable++;
  }
  if(highest<Math.max(.028,span*minVisible)||readable<2)return null;
  pose.position.y+=shift;
  pose.updateMatrix();
  return {footing,highest,shift};
 }
 return seat;
}

// Step down the fall line one real-world metre interval at a time. A strict
// downhill check keeps the toe uphill of the verge and prevents circular runs
// on the triangulated bed when adjacent facets turn in opposite directions.
export function talusTrace(field,x,z,{steps=8,stride=3.2,minClearance=13.5}={}){
 const {ground,near}=field,points=[];
 let vx=0,vz=0;
 for(let i=0;i<steps;i++){
  const y=ground(x,z),d=near(x,z)?.d??122;
  if(d<minClearance)break;
  const dx=(ground(x+2,z)-ground(x-2,z))*.25,dz=(ground(x,z+2)-ground(x,z-2))*.25;
  const slope=Math.hypot(dx,dz);
  if(slope<.075||slope>3)break;
  const ux=dx/slope,uz=dz/slope;
  points.push({x,z,y,ux,uz,slope,t:i/(steps-1)});
  vx=.68*ux+.32*vx;vz=.68*uz+.32*vz;
  const length=Math.hypot(vx,vz),advance=stride*(.66+.34*Math.min(1,slope));
  const nx=x-vx*advance/length,nz=z-vz*advance/length;
  if(ground(nx,nz)>y-.035)break;
  x=nx;z=nz;
 }
 return points;
}
