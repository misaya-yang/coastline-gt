// Authored erosion between survey samples (not a second DEM or a collision mesh).
// Whole, finite shale beds disappear under the existing triangles at their toes and ends.
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,n)=>{const t=clamp((n-a)/(b-a));return t*t*(3-2*t);};
function noise(v,s){const i=Math.floor(v),h=j=>{let x=Math.imul(j+s,1597334677);x=Math.imul(x^(x>>>15),2246822519);return((x^(x>>>13))>>>0)/4294967295;},f=smooth(0,1,v-i);return h(i)*(1-f)+h(i+1)*f;}
// Plucked lee faces and long, ground-hugging stoss sides; the three landforms have
// distinct heading/shape. There is a genuine opening where the cirque drains.
export const galibierBeds=[
 {x:-249,z:312,az:.66,len:49,deep:16,h:7.4,style:'glacial',seed:131},
 {x:-203,z:329,az:.35,len:35,deep:17,h:5.1,style:'glacial',seed:197},
 {x:-173,z:350,az:.96,len:50,deep:20,h:8.2,style:'glacial',seed:241},
 {x:-215,z:355,az:.49,len:58,deep:22,h:6.8,style:'glacial',seed:387}
];
// A lip above an undercut, a recessed weak layer, and the descending back of
// each bench. Small differences in u can overhang the weaker bed below it.
const profiles={
 sandstone:[[0,0],[.10,.055],[.24,.13],[.30,.30],[.34,.47],[.372,.54],[.326,.61],[.37,.68],[.41,.77],[.40,.86],[.47,.91],[.51,1],[.66,.86],[.83,.49],[1,0]],
 glacial:[[0,0],[.115,.09],[.235,.16],[.28,.35],[.32,.40],[.31,.53],[.395,.77],[.48,1],[.57,.93],[.71,.73],[.85,.46],[1,0]]
};
export function buildExposure(T,spec,{ground,clearance}){
 const a=Math.sin(spec.az),b=Math.cos(spec.az),des=spec.style==='sandstone',cross=profiles[spec.style],N=Math.ceil(spec.len/(des?2.15:2.0)),M=cross.length;
 const P=[],C=[],U=[],I=[],safe=[],foot=[],seed=spec.seed;
 for(let i=0;i<=N;i++){
  const u=i/N,t=(u-.5)*spec.len;
  const broad=noise(4.0*u,seed),fine=noise(17.4*u+.33*broad,seed+19),wave=noise(7.5*u,seed+4);
  const ends=smooth(0,des?.20:.24,u)*(1-smooth(des?.83:.76,1,u)),poise=(.58+.64*broad+.24*wave),
   depth=spec.deep*(.56+.53*broad+.40*wave),ridge0=(broad-.5)*spec.deep*.29;
  let arc=0,startV=0,prevX=0,prevY=0,prevZ=0;
  for(let j=0;j<M;j++){
   const [f,h]=cross[j],belt=Math.sin(Math.PI*f),joint=1-Math.abs(2*noise(11*u+.65*f+wave*.28,seed+54)-1),
    facet=noise(18*u+.72*f,seed+46),fract=joint**5,dx=(f-.50)*depth+ridge0+belt*(fine-.48)*depth*.08,
    along=t+belt*depth*.06*(wave-.55)+.62*Math.sin(u*5+f*2);
   const x=spec.x+a*along+b*dx,z=spec.z+b*along-a*dx,d=clearance(x,z),y0=ground(x,z);
   let profile=h*(1-(des?.39:.28)*fract*(.37+.63*h))+.033*belt*(facet-.42);
   const y=y0-.52+spec.h*ends*poise*profile*smooth(3.0,7.0,d);
   P.push(x,y,z);safe.push(d>3.12);if(j===0||j===M-1||i===0||i===N)foot.push(P.length/3-1);
   const rift=fract*(.5+.5*h),undercut=des?(j===4||j===5?.12:j===9?.067:0):(j===3||j===5?.13:0);
   const value=(.82+.22*fine+.1*wave+.065*facet)*(1-undercut-.17*rift),stain=noise(5.8*u+.30*f,seed+116),grass=des?0:smooth(.60,.90,f)*smooth(.39,.71,stain);
   const base=des?[.68,.54,.42]:[.55,.595,.60],hue=des?[.79,.68,.55]:[.77,.76,.66];
   for(let k=0;k<3;k++){const mineral=base[k]*(1-stain)+hue[k]*stain;C.push(value*(mineral*(1-grass)+[.41,.48,.28][k]*grass));}
   // Unroll the actual cross-section so normal/albedo texels do not collapse or
   // reverse on dipping lee faces. The profile may overhang, so neither height
   // nor horizontal offsets, even blended, are valid monotonic texture axes.
   if(!j)startV=(.86*y+dx*.50)*.165;else arc+=Math.hypot(x-prevX,y-prevY,z-prevZ);
   prevX=x;prevY=y;prevZ=z;U.push((along+.13*dx)*.138+seed*.33,startV+arc*.165);
   if(i&&j){const v=i*M+j,p=v-M-1,q=v-1,r=v-M;if(safe[v]&&safe[p]&&safe[q]&&safe[r])I.push(p,q,r,q,v,r);}
  }
 }
 const g=new T.BufferGeometry();
 for(const [k,values,n]of [['position',P,3],['color',C,3],['uv',U,2]])g.setAttribute(k,new T.Float32BufferAttribute(values,n));
 g.setIndex(I);g.computeVertexNormals();g.computeBoundingSphere();
 g.userData.exposure98={style:spec.style,seed,N,M,rim:foot};
 return g;
}
export function regionalExposures(T,G,mat,track,groundY,datum,id){
 const ground=groundY.rendered||groundY,clearance=(x,z)=>datum.near(x,z).d-track.width;
 let defs=galibierBeds;
 if(id==='desert'){
  // Two asymmetric main ledges and a recumbent finger. A real sight window
  // between their caps replaces the old evenly spaced single-file of seven needles.
  const station=(s,lat,heading,len,deep,h,seed)=>{const p=track.sample(s);return {x:p.x+Math.cos(p.yaw)*lat,z:p.z-Math.sin(p.yaw)*lat,az:p.yaw+heading,len,deep,h,style:'sandstone',seed};};
  defs=[station(188,25,.29,67,24,7.45,438),station(216,43,-.20,59,22,12.8,519),station(252,33,-.38,33,15,4.8,677),station(276,51,.52,31,21,7.6,723)];
 }
 for(const spec of defs){const geo=buildExposure(T,spec,{ground,clearance}),o=new T.Mesh(geo,mat);o.receiveShadow=true;o.name=id+' / '+spec.style+' bed '+spec.seed;G.add(o);}
}
