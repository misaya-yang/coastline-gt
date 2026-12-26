// Swept cast-in-place upstand supporting the original steel rail on fills,
// the high road over the canal and the old quay. The collision lip and
// stations come from the beam run itself. Leave all access openings clear.
const wharf=[[10,310],[426,630],[746,965],[1540,1750]];
const outer=[[10,310],[426,630],[950,1290],[1480,1785],[2045,2350],
 [2440,3212],[3680,4060],[4380,4610],[5250,5480],[5730,5920]];
export function quayParapet(layout,a,b,n,side,{sample,offset,at,base,buffer,vertex}){
 const mesh=buffer,high=layout==='grand';
 const step=(b-a)/n;
 for(const [lo,hi] of high?outer:wharf){
  const first=Math.max(0,Math.ceil((Math.max(lo,a+5)-a)/step));
  const last=Math.min(n,Math.floor((Math.min(hi,b-5)-a)/step));
  if(last-first<4)continue;
  const sill=high&&lo===2440?.915:.327;
  let prev;
  for(let j=first;j<=last;j++){
   const s=at(a,b,j,n),p=sample(s),d=base(a,b,s);
   const q=Math.min(1,.33*Math.min(j-first,last-j));
   const h=.061+q*(sill-.061),salt=.92+.079*Math.sin(s*.063+side);
   // Face never reaches the W-beam's outermost fold. Recesses between
   // the footing, batter, ledge and coping carry their own sky visibility.
   const profile=[[-.097,-.61,.37],[-.097,.005,.60],[.05,h*.55,.73],
    [.165,h*.69,.59],[.165,h-.038,.88],[.187,h,1.17],[.46,h,1.12],
    [.50,h-.04,.86],[.50,-.61,.48]];
   const row=[];
   for(const [x,y,shade] of profile){
    const k=salt*shade;
    row.push(vertex(mesh,...offset(p,side*(d+x),y),s*.42,(y+.77*x)*.42,[k,k*.98,k*.928]));
   }
   if(prev)for(let i=0;i<row.length-1;i++){
    const f=[prev[i],row[i],row[i+1],row[i+1],prev[i+1],prev[i]];
    mesh.idx.push(...(side<0?f.reverse():f));
   }
   if(j===first||j===last)for(let k=1;k<row.length-1;k++)
    mesh.idx.push(row[0],row[k],row[k+1]);
   prev=row;
  }
 }
}

// Downswept single-arm masts follow the kerb on the exposed approaches.
// Vertex colour is linear reflectance. Match the zinc finish of the rails.
export function approachLights(sample,buffer,vertex){
 const ring=(p,side,section,longitudinal)=>{
  const [x,y,rx,rz,r,g,b]=section,row=[];
  for(let k=0;k<8;k++){
   const a=k*Math.PI*.25,d=side*(8.34-x+rx*Math.cos(a)),z=rz*Math.sin(a);
   row.push(vertex(buffer,p.x+Math.cos(p.yaw)*d+Math.sin(p.yaw)*z,
    p.y+y,p.z-Math.sin(p.yaw)*d+Math.cos(p.yaw)*z,longitudinal,k/8,[r,g,b]));
  }
  return row;
 };
 const zinc=[.54,.51,.47],shoe=[.34,.29,.23],top=[.30,.32,.34];
 for(let s=2464,run=0;s<3200;s+=31,run++){
  if(s>2810&&s<2957)continue; // portal frames take the crossing itself
  const p=sample(s),side=run%2?1:-1;
  let prior;
  for(const section of [[0,.78,.148,.148,...shoe],[0,.97,.148,.148,...shoe],[0,1,.105,.105,...zinc],
   [0,8.35,.069,.069,...zinc],[.026,8.61,.08,.065,...zinc],[.18,8.85,.117,.060,...zinc],
   [.49,9.04,.170,.059,...zinc],[2.39,9.41,.186,.056,...zinc],[2.73,9.46,.28,.228,...top],
   [2.79,9.48,.24,.207,...top],[2.93,9.50,.018,.02,...top]]){
   const row=ring(p,side,section,section[0]+section[1]);
   if(prior)for(let i=0;i<8;i++){
    const j=(i+1)%8;
    const f=[prior[i],row[i],row[j],prior[i],row[j],prior[j]];
    buffer.idx.push(...(side>0?f:f.reverse()));
   }
   prior=row;
  }
 }
}
