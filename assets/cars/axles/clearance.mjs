// Rake the existing stamped arch returns away from the tread. The inner tub
// needs more compression travel than its thin rolled perimeter. Coordinates
// are in metres, before the workshop lowers the sprung body.
const envelopes={
 // Per axle: inboard lift, edge lift, lateral relief and outer flange datum.
 gtr:[[.084,.048,.016,.998],[.077,.054,.009,1.031]],
 svj:[[.046,.021,.018,.975],[0,0,0,.996]],
 chiron:[[.039,.004,.005,1.004],[.038,.012,.006,1.011]],
 amggt:[[.032,.019,.010,.973],[.006,.003,.004,.967]],
 r8:[[.017,.007,.005,.930],[.007,.003,.002,.940]],
 gt3:[[.013,.006,.004,.892],[0,0,0,.918]]
};
// Deep returns and undertrays need clearance independently of the outer skin.
// Last two entries, where present, give extra fore/aft relief behind the lip.
const returns=new Map([
 ['Chiron / Intake fillet and grille',[[.063,.005,.024,1.000],[.059,.012,.015,1.011]]],
 ['SVJ / liner and underbody',[[.061,.021,.028,.975],[0,0,0,.996]]],
 ['R35 | exterior satin-black trim',[envelopes.gtr[0],[.077,.054,.009,1.031,.080,.982]]],
 ['r8 / body / black',[[.017,.007,.005,.930,.069,.887],envelopes.r8[1]]]
]);
const cache=new WeakMap();
function blend(a,b,x){
 const k=Math.max(0,Math.min(1,(x-a)/(b-a)));
 return k*k*(3-2*k);
}
function displacement(out,q,r,x,y,z){
 const X=Math.abs(x),rho=Math.sqrt(y*y+z*z);
 const inset=1-blend(q[3]-.046,q[3]-.006,X);
 const edge=blend(.46,.69,X)*(1-blend(r+.015,r+.197,rho))*blend(r-.155,r-.069,rho);
 const height=blend(-.155,.288,y);
 out.y=edge*(inset*q[0]+(1-inset)*q[1])*height;
 const inner=q.length>4&&z>0?q[4]*(1-blend(q[5]-.043,q[5],X))*blend(.11,.26,z):0;
 out.z=edge*(q[2]+inner)*z/r*blend(-.18,.02,y);
 return out;
}

// Several donors have a single flat return from the rolled edge to the
// inboard bulkhead (up to 480 mm). A displacement at the two ends would
// leave the whole tread under a sloping chord. Split long edges near the
// axle only. Shared midpoint indices keep the adjacent faces watertight.
function sectionReturns(T,g,axles){
 const {position:p,normal:n}=g.attributes;
 const points=[],normals=[],tris=[],edges=new Map();
 for(let k=0;k<p.count;k++){
  points.push(p.getX(k),p.getY(k),p.getZ(k));
  normals.push(n.getX(k),n.getY(k),n.getZ(k));
 }
 function midpoint(i,j){
  const key=Math.max(i,j)*65536+Math.min(i,j);
  if(edges.has(key))return edges.get(key);
  const a=i*3,b=j*3,x=(points[a]+points[b])*.5,z=(points[a+2]+points[b+2])*.5;
  const r=axles[z>0?0:1],y=(points[a+1]+points[b+1])*.5;
  if(Math.abs(x)<.46||Math.abs(z-r.z)>r.r+.07||y<.13||y>r.r*2+.06||
    Math.hypot(points[a]-points[b],points[a+1]-points[b+1],points[a+2]-points[b+2])<.089)
   return -1;
  const v=points.length/3;
  points.push(x,y,z);
  const nx=normals[a]+normals[b],ny=normals[a+1]+normals[b+1],nz=normals[a+2]+normals[b+2];
  const len=Math.hypot(nx,ny,nz);
  if(len<.001)normals.push(normals[a],normals[a+1],normals[a+2]);
  else normals.push(nx/len,ny/len,nz/len);
  edges.set(key,v);
  return v;
 }
 function split(a,b,c){
  // Longest edge first keeps the aspect ratio bounded on flat panels.
  const ab=length(a,b),bc=length(b,c),ca=length(c,a);
  if(bc>ab&&bc>=ca)[a,b,c]=[b,c,a];
  else if(ca>ab&&ca>bc)[a,b,c]=[c,a,b];
  for(let k=0;k<3;k++){
   const m=midpoint(a,b);
   if(m>=0){split(a,m,c);split(m,b,c);return;}
   [a,b,c]=[b,c,a];
  }
  tris.push(a,b,c);
 }
 function length(i,j){
  const a=i*3,b=j*3;
  return (points[a]-points[b])**2+(points[a+1]-points[b+1])**2+(points[a+2]-points[b+2])**2;
 }
 const index=g.index.array;
 for(let k=0;k<index.length;k+=3)split(index[k],index[k+1],index[k+2]);
 const result=new T.BufferGeometry();
 result.setAttribute('position',new T.Float32BufferAttribute(points,3));
 result.setAttribute('normal',new T.Int16BufferAttribute(normals.map(x=>Math.round(x*32767)),3,true));
 result.setIndex(tris);
 return result;
}

function openReturn(T,original,shape,axles,inner){
 if(cache.has(original))return cache.get(original);
 const source=inner?sectionReturns(T,original,axles):original;
 const {position:p,normal:n}=source.attributes;
 const u=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
 let g,point,normal;
 const h=.00025;
 for(let j=0;j<p.count;j++){
  const x=p.getX(j),y=p.getY(j),z=p.getZ(j),axle=z>0?0:1;
  if(Math.abs(x)<.46||!shape[axle][0])continue;
  const hub=axles[axle],r=hub.r,dy=y-r,dz=z-hub.z,q=shape[axle];
  if(Math.abs(dz)>r+.20||dy<-.18||dy>r+.20)continue;
  displacement(u,q,r,x,dy,dz);
  if(!u.y&&!u.z)continue;
  if(!g){
   g=source.clone();point=g.attributes.position;normal=g.attributes.normal;
  }
  point.setXYZ(j,x,y+u.y,z+u.z);
  // Apply the inverse transpose of the local deformer Jacobian. Recomputing
  // averaged normals would erase the original hard seams and coach lines.
  displacement(a,q,r,x+h,dy,dz);
  displacement(b,q,r,x,dy+h,dz);
  displacement(c,q,r,x,dy,dz+h);
  const ay=(a.y-u.y)/h,az=(a.z-u.z)/h;
  const by=1+(b.y-u.y)/h,bz=(b.z-u.z)/h;
  const cy=(c.y-u.y)/h,cz=1+(c.z-u.z)/h;
  const det=by*cz-bz*cy;
  const ny=(cz*n.getY(j)-bz*n.getZ(j))/det,nz=(by*n.getZ(j)-cy*n.getY(j))/det;
  const nx=n.getX(j)-ay*ny-az*nz;
  const inv=1/Math.hypot(nx,ny,nz);
  if(Number.isFinite(inv))normal.setXYZ(j,nx*inv,ny*inv,nz*inv);
 }
 if(g){g.computeBoundingBox();g.computeBoundingSphere();}
 cache.set(original,g??source);
 return g??source;
}

export function fitAxleOpenings(T,model,skin,footprint){
 const shape=envelopes[model];
 if(!shape)return;
 for(const mesh of skin.children){
  if(!mesh.isMesh||!mesh.geometry.attributes.normal||mesh.material.transparent)continue;
  // Only body-space panels. Lamps, glazing and the rotating hubs have their
  // own local mounts, some with additional scales or motion pivots.
  if(mesh.position.lengthSq()>0||mesh.quaternion.w!==1||mesh.scale.x!==1)continue;
  const g=mesh.geometry;
  if(!g.boundingBox)g.computeBoundingBox();
  const {min,max}=g.boundingBox;
  if(max.y<.15||min.y>.94||max.z<.6&&min.z>-.6)continue;
  const inner=returns.get(mesh.name);
  mesh.geometry=openReturn(T,g,inner??shape,footprint.axles,inner);
 }
}

// Axial travel budget to the lowest point of the tread-facing return.
// Measured from the stationary glTF in metres, allowing for both shoulders.
// The visual stop never moves the contact patch or writes to the simulation.
const stroke={
 f40:[.039,.039],930:[.038,.037],amggt:[.030,.037],r8:[.034,.038],
 chiron:[.024,.029],svj:[.028,.042],gtr:[.027,.034],gt3:[.032,.034]
};
export function limitCompression(model,body,skin,hubs){
 const room=stroke[model];
 if(!room)return;
 const tune=skin.position.y+.38;
 const dy=body.position.y-.38,rx=body.rotation.x,rz=body.rotation.z;
 let factor=1,lift=0;
 for(const {c,lastContact} of hubs){
  const available=room[c.axle==='front'?0:1]+tune-lastContact;
  lift=Math.max(lift,-available);
 }
 for(const {c,lastContact} of hubs){
  const available=room[c.axle==='front'?0:1]+tune-lastContact+lift;
  const drop=rx*c.xyz[2]-rz*c.xyz[0]-dy;
  // A progressive elastomer starts resisting in the last 30% of travel.
  if(drop<=0||drop<=.70*available)continue;
  const remaining=.30*available;
  const resisted=available-remaining*remaining/(drop-.40*available);
  factor=Math.min(factor,resisted/drop);
 }
 body.rotation.set(rx*factor,0,rz*factor);
 body.position.y=.38+dy*factor+lift;
}
