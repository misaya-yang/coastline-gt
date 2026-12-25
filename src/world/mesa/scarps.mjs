// Use the same strata, sky and lighting path on the EPT returns and 3DEP
// grade. Normals are taken from the faces themselves, including undercuts.
export function mountScarps(T,parent,material,field,sections){
 for(const {depth,convex,width,height,u0,v0,stride,left} of sections){
  let n=0;
  const lookup=new Int32Array(depth.length).fill(-1);
  for(let i=0;i<depth.length;i++){
   if(depth[i]===-32768)continue;
   const u=u0+(i%width)*stride,d=depth[i]/16;
   if(left||u>-370&&d<620){
    // No cliff may extend through the engineered corridor, even if the
    // natural slope before excavation continued through the road.
    const near=field.near(d,u);
    if(near&&near.d<19)continue;
   }
   lookup[i]=n++;
  }
  const pos=new Float32Array(n*3),exposure=new Uint8Array(n*3),attribute=new Uint8Array(n);
  const faces=n<65536?new Uint16Array(6*n):new Uint32Array(6*n);
  let end=0;
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
   const index=j*width+i,k=lookup[index];
   if(k<0)continue;
   const u=u0+i*stride,d=depth[index]/16,y=v0+j*stride-d*.6;
   const x=left?d:u,z=left?u:d;
   pos[k*3]=x;pos[k*3+1]=y;pos[k*3+2]=z;
   // The regular field only uses values <=122. Reserve the upper half of
   // this byte for the signed convexity of vertical geological sections.
   attribute[k]=128+(convex[index]>>1);
   const c=convex[index]/255;
   const open=(y-field.lightBoundary(x,z)+.75)*.6;
   // Match the colour and occlusion gradient where a return meets
   // the lower-resolution terrain, including the lower ends of flutes.
   const rise=Math.max(0,y-field.ground(x,z));
   const joint=Math.min(1,rise*.14);
   exposure[k*3]=Math.round(118+c*94);
   exposure[k*3+2]=Math.round(255*joint*joint*(3-2*joint));
   exposure[k*3+1]=Math.round(255*Math.min(1,Math.max(.03,open)));
   if(!i||!j)continue;
   const a=lookup[index-width-1],b=lookup[index-width],c0=lookup[index-1];
   if(a<0||b<0||c0<0)continue;
   // The tilted section may meet a second fold on the opposite side
   // of the basin. Do not bridge kilometres of empty air with a sliver.
   const d0=depth[index],d1=depth[index-1],d2=depth[index-width],d3=depth[index-width-1];
   if(Math.max(d0,d1,d2,d3)-Math.min(d0,d1,d2,d3)>16*7*stride)continue;
   const q=left?b:c0,r=left?c0:b;
   // Pick the diagonal that follows the face rather than bridging a gully.
   if(Math.abs(depth[index]-depth[index-width-1])<Math.abs(depth[index-width]-depth[index-1])){
    faces[end++]=a;faces[end++]=q;faces[end++]=k;
    faces[end++]=a;faces[end++]=k;faces[end++]=r;
   }else{
    faces[end++]=a;faces[end++]=q;faces[end++]=r;
    faces[end++]=r;faces[end++]=q;faces[end++]=k;
   }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(pos,3));
  g.setAttribute('mesaLight',new T.BufferAttribute(exposure,3,true));
  g.setAttribute('mesaRange',new T.BufferAttribute(attribute,1));
  g.setIndex(new T.BufferAttribute(faces.subarray(0,end),1));
  g.computeVertexNormals();
  const mesh=new T.Mesh(g,material);
  mesh.name='Fruita / EPT '+(left?'east return':'western escarpment');
  // The 192px reflection faces already see the 3DEP substrate under
  // these fissures. Never draw both layers in a paint-probe pass.
  mesh.userData.mesaDetail=true;
  mesh.renderOrder=2;
  mesh.receiveShadow=true;
  parent.add(mesh);
 }
}
