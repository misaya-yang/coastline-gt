// Original road-car section widths in metres, matched to the visual donors.
// R8 is Type 42; AMG is the C190 GT with the horizontal-bar grille.
const sections=new Map([
 ['gtr',{front:.255,rear:.285}],
 ['r8',{front:.235,rear:.295}],
 ['amggt',{front:.255,rear:.295}],
]);
const rims=/\bdark forged rims$|\/ alloy$/;
const shapes=new WeakMap();

function fitted(source,ratio,anchor,bead){
 let variants=shapes.get(source);
 if(!variants){variants=new Map();shapes.set(source,variants);}
 const key=[ratio,anchor,bead].join('/');
 if(variants.has(key))return variants.get(key);
 const geometry=source.clone(),{position:p,normal:n}=geometry.attributes;
 geometry.setIndex(source.index);
 const ramp=.036;
 const start=bead-ramp-.004;
 const change=ratio-1;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),r=Math.hypot(y,z);
  const t=Math.max(0,Math.min(1,(r-start)/ramp));
  if(!t)continue;
  const w=t*t*(3-2*t),axial=1+change*w;
  const delta=(x-anchor)*change;
  p.setX(i,x+w*delta);
  if(n){
   // Inverse transpose of the axial taper keeps the original split normals.
   const nx=n.getX(i)/axial;
   const slope=nx*delta*6*t*(1-t)/(ramp*r);
   const ny=n.getY(i)-slope*y,nz=n.getZ(i)-slope*z;
   const normal=1/Math.hypot(nx,ny,nz);
   n.setXYZ(i,nx*normal,ny*normal,nz*normal);
  }
 }
 geometry.computeBoundingBox();
 geometry.computeBoundingSphere();
 variants.set(key,geometry);
 return geometry;
}

/** Fit the mounted stock hubs once, before tyre flex and workshop wheel capture. */
export function fitTyreStagger(id,wheels){
 const original=sections.get(id);
 if(!original)return;
 for(const wheel of wheels){
  const {c,spin,tyre}=wheel;
  const source=tyre?.geometry,p=source?.attributes.position;
  if(!p)continue;
  const width=original[c.axle],{min,max}=source.boundingBox;
  const before=max.x-min.x;
  if(!width||Math.abs(before-width)<.000001)continue;
  const ratio=width/before;
  // Retain the outer fender datum on the wider rears. The extra casing
  // and barrel sit inboard while the steering hub and brakes stay fixed.
  const outward=c.sign*Math.sign(tyre.scale.x);
  const anchor=ratio>1?(outward>0?max.x:min.x):(min.x+max.x)*.5;
  let bead=Infinity;
  for(let i=0;i<p.count;i++)bead=Math.min(bead,Math.hypot(p.getY(i),p.getZ(i)));
  tyre.geometry=fitted(source,ratio,anchor,bead);
  wheel.tyreWidth=tyre.geometry.boundingBox.max.x-tyre.geometry.boundingBox.min.x;
  for(const rim of spin.children)
   if(rim.isMesh&&rims.test(rim.name))rim.geometry=fitted(rim.geometry,ratio,anchor,bead);
 }
}
