// Glass rings are axial, not billboard sprites. The 2017 Skyline lamps sit at
// two different offsets in the swept fender; placement is in rig metres.
const TAU=2*Math.PI;
export function optics(T,m){
 const pos=[],normal=[],index=[],seams=[],seamN=[],seamI=[];
 function torus(P,N,I,s,cx,cy,cz,a,b,radius,tilt){
  const start=P.length/3,phase=56,segs=8,C=Math.cos(tilt),S=Math.sin(tilt);
  for(let i=0;i<=phase;i++)for(let j=0;j<=segs;j++){const t=TAU*i/phase,p=TAU*j/segs,ct=Math.cos(t),st=Math.sin(t),cp=Math.cos(p),sp=Math.sin(p);
    const tx=ct*(a+radius*cp),ty=st*(b+radius*cp),z=-radius*sp-.08*ty;
    P.push(s*(cx+C*tx-S*z),cy+ty,cz+S*tx+C*z);N.push(s*(C*ct*cp+S*sp),st*cp,S*ct*cp-C*sp);
   }for(let i=0;i<phase;i++)for(let j=0;j<segs;j++){const k=start+i*(segs+1)+j,h=k+segs+1;if(s>0)I.push(k,h,k+1,k+1,h,h+1);else I.push(k,k+1,h,k+1,h+1,h);}
 }
 for(const s of [-1,1])for(const [cx,cy,cz,a,b,t] of [[.479,.815,-2.225,.063,.064,.378],[.688,.836,-2.151,.086,.088,.411]]){
  torus(seams,seamN,seamI,s,cx,cy,cz+.002,a,b,.01,t);torus(pos,normal,index,s,cx,cy,cz-.014,a,b,.0070,t);
 }
 function mesh(name,p,n,i,mat){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setIndex(i);g.computeBoundingSphere();g.computeBoundingBox();const o=new T.Mesh(g,mat);o.name=name;return o}
 return [mesh('R35 | four rear light guide carriers',seams,seamN,seamI,m[23]),mesh('R35 | paired optic toroids, brake circuit',pos,normal,index,m[56])];
}
