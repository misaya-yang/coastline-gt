// Diffuse sky through a spray's own neighbours. Build this once per model,
// before instancing. The site-depth atlas is metres per texel, too coarse
// to see the small gaps *inside* a limb. One additional normalized byte4
// is enough for the open direction and hemispherical access at each tip.
export function bakeBranchSky(T,geometry){
 if(geometry.hasAttribute('branchSky'))return;
 const p=geometry.attributes.position,faces=geometry.index.array;
 const side=23,plane=side*side;
 const density=new Float32Array(plane*side);
 const field=new Uint8Array(4*p.count);
 if(!geometry.boundingBox)geometry.computeBoundingBox();
 const {min,max}=geometry.boundingBox;
 const scale=(side-3)/Math.max(.01,max.x-min.x,max.y-min.y,max.z-min.z);
 // Accumulate physical area, not vertex counts. An unfolded triangle is
 // mostly air (about 30% coverage for the two photographed sprig atlases).
 // Distribute its area around its centroid so folds share a light field.
 const scaleArea=scale*scale*.5*.30;
 for(let i=0;i<faces.length;i+=3){
  const a=faces[i],b=faces[i+1],c=faces[i+2];
  const x=p.getX(a),y=p.getY(a),z=p.getZ(a);
  const u=p.getX(b)-x,v=p.getY(b)-y,w=p.getZ(b)-z;
  const l=p.getX(c)-x,m=p.getY(c)-y,n=p.getZ(c)-z;
  const area=Math.hypot(v*n-w*m,w*l-u*n,u*m-v*l)*scaleArea;
  const gx=1+(x+(u+l)/3-min.x)*scale,gy=1+(y+(v+m)/3-min.y)*scale,gz=1+(z+(w+n)/3-min.z)*scale;
  const ix=Math.floor(gx),iy=Math.floor(gy),iz=Math.floor(gz),first=ix+iz*side+iy*plane;
  const dx=gx-ix,dy=gy-iy,dz=gz-iz;
  for(let h=0;h<2;h++){
   const k=first+h*plane,weight=area*(h?dy:1-dy);
   density[k]+=weight*(1-dx)*(1-dz);
   density[k+1]+=weight*dx*(1-dz);
   density[k+side]+=weight*(1-dx)*dz;
   density[k+side+1]+=weight*dx*dz;
  }
 }
 // Integrate in five directions. The nearly vertical lobe sees all the
 // upper whorls, lateral apertures are limited to the local crown radius.
 const sky=new Float32Array(density.length*4);
 for(let y=side-1;y>=0;y--)for(let z=0;z<side;z++)for(let x=0;x<side;x++){
  const i=x+side*z+plane*y;
  const above=i+plane,j=i*4;
  if(y===side-1){sky[j+3]=1;continue;}
  const local=density[above];
  const a=x>0?density[above-1]:0,b=x<side-1?density[above+1]:0;
  const c=z>0?density[above-side]:0,d=z<side-1?density[above+side]:0;
  const left=x>0?sky[(above-1)*4+3]:1,right=x<side-1?sky[(above+1)*4+3]:1;
  const back=z>0?sky[(above-side)*4+3]:1,front=z<side-1?sky[(above+side)*4+3]:1;
  const L=left/(1+.42*a),R=right/(1+.42*b);
  const B=back/(1+.42*c),F=front/(1+.42*d);
  const up=sky[above*4+3]/(1+.57*local);
  sky[j]=R-L;sky[j+1]=up;sky[j+2]=F-B;
  sky[j+3]=.17*(L+R+B+F)+.32*up;
 }
 for(let i=0;i<p.count;i++){
  const x=1+Math.round((p.getX(i)-min.x)*scale);
  const y=1+Math.round((p.getY(i)-min.y)*scale);
  const z=1+Math.round((p.getZ(i)-min.z)*scale);
  const k=4*(x+side*z+plane*y);
  field[4*i]=Math.round(127.5+127.5*sky[k]);
  field[4*i+1]=Math.round(255*sky[k+1]);
  field[4*i+2]=Math.round(127.5+127.5*sky[k+2]);
  field[4*i+3]=Math.round(255*sky[k+3]);
 }
 geometry.setAttribute('branchSky',new T.BufferAttribute(field,4,true));
}
