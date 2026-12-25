// Original route-specific erosion forms, normalized in metres, PBR using local CC0 sandstone.
// Unlike a column of cylinders, ridges retain an open saddle, a thin bedding plane,
// differential incision and separate opposing faces. No near-road changes or physics.
const TAU=Math.PI*2;
export const canyonSections=[
 // arc fraction, side, geology, number of outcrops, occupied length and height scale
 [.012,-1,0,3,93,.87],[.084,1,2,7,103,1.10],[.211,-1,4,2,55,.29],
 [.330,1,1,5,106,1.23],[.472,1,3,3,88,.78],[.619,-1,0,4,117,.59],
 [.786,1,2,2,110,.83],[.939,-1,3,6,100,.70]
];
export function canyonBody(T,seed,kind){
 let i=seed>>>0;const rnd=()=>(i=(Math.imul(i,1664525)+1013904223)>>>0)/4294967296;
 const p=[],uv=[],col=[],I=[],n=kind===2?22:17,l=kind===4?6:9,q0=rnd()*TAU,offset=rnd()*.18-.09;
 // 0: bedding fin; 1: amphitheatre with undercut wall; 2: hoodoo and caprock;
 // 3: smoothly sloping cuestas; 4: low plucked slickrock bed with fluted crown.
 const R=Array.from({length:n},(_,k)=>{const t=k*TAU/n+q0;return .84+.093*Math.cos(3*t+q0)+.096*Math.sin(5*t-.4)+.08*rnd()});
 const H=R.map((_,k)=>{let t=k/n*TAU+q0;return kind===0?.55+.34*Math.cos(2*t+q0)+.11*Math.sin(3*t):kind===1?.53+.44*Math.abs(Math.sin(t+.6))**.61:kind===2?.82+.13*Math.cos(2*t+.6):kind===3?.52+.43*Math.cos(t-.46):.64+.31*Math.cos(t+2.2)+.045*Math.sin(5*t)});
 const make=(x,y,z,u,v,bright)=>{p.push(x,y,z);uv.push(u,v);col.push(bright,bright*.969,bright*.944);};
 const rings=[];for(let a=0;a<=l;a++){const h=a/l;const ring=[];for(let k=0;k<=n;k++){const j=k%n,t=j*TAU/n+q0,A=Math.cos(t),B=Math.sin(t),fac=kind===2?(1.08-.86*h+.06*Math.sin(h*13)+.35*Math.exp(-Math.pow((h-.82)/.12,2))):(1-.19*h)*(1+.046*Math.cos(h*7+q0))+(kind===1?.13*Math.sin(h*7-1):0);
   const cut=(.84+.16*Math.abs(Math.sin((2+(kind%2))*t+q0))**.5)*(1-.13*(.5+.5*Math.sin(6*t+q0))*(1-.62*h));
   const sx=.52*Math.sign(A)*Math.abs(A)**(.68+.21*(kind===2))*fac*cut*R[j],sz=.51*Math.sign(B)*Math.abs(B)**.77*fac*R[j];
   const x=sx+h*(kind===0?-.17:offset),z=sz+.055*h*Math.sin(2*t+q0)+.033*h*h,y=-.08+h*(H[j]+.08)+.017*Math.sin(t*3+h*4);
   ring.push([x,y,z]);make(x,y,z,k/n*2.83+q0,y*1.48+.075*sx,.87+.085*h+.03*Math.cos(2*t+q0));
   if(a<l&&k<n){const off=a*(n+1)+k,up=off+n+1;I.push(off,up,up+1,off,up+1,off+1);}
 }rings.push(ring);}
 const ci=p.length/3,P=rings[l],Y=P.slice(0,n).reduce((s,x)=>s+x[1],0)/n;make(offset*.6,Y+(kind===3?.02:.12),.012,.5,.5,1);
 for(let k=0;k<n;k++){const idx=p.length/3;for(const j of [k+1,k]){const a=P[j];make(...a,a[0]+.55,a[2]+.58,.96);}I.push(ci,idx,idx+1);}
 const geo=new T.BufferGeometry();for(const [k,v,size] of [['position',p,3],['color',col,3],['uv',uv,2]])geo.setAttribute(k,new T.Float32BufferAttribute(v,size));geo.setIndex(I);geo.computeVertexNormals();geo.computeBoundingSphere();return geo;
}
