// The return grade cuts through a former plateau. The carved floor there
// erased the local relief in a 170 m sector. Reapply the short-wavelength
// part of the survey and open the cut from toe to rim along tributaries.
// Coordinates are metres in the same frame as the surface and drainage.
const clamp=x=>Math.max(0,Math.min(1,x));
const step=(a,b,x)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u);};
// Head and mouth, lateral deflection, bank half-width, depth and branching.
// The lower ends fan out behind the ditch, not through the running surface.
const washes=[
 [-187,-401,-166,-346, 3.4,8.2, 6.3,-16],
 [-149,-414,-129,-364,-5.9,10.6,10.2,16],
 [-116,-421,-108,-372, 3.8,6.8, 8.9,-13],
 [-91,-411,-83,-378,-2.2,6.9,6.7,11.5],
 [-63,-433,-58,-377,-6.7,10.6,8.1,13.3],
 [-34,-412,-34,-375, 4.6,6.1,6.6, -9.7]
];
function runnels(x,z){
 let depth=0,deposit=0;
 for(const [x0,z0,x1,z1,bow,w,h,split] of washes){
  let t=(z-z0)/(z1-z0);
  if(t<0||t>1.15||Math.abs(x-x0)>43)continue;
  const axis=x0+(x1-x0)*t+bow*Math.sin(t*Math.PI)+1.3*Math.sin(t*7.8);
  const width=w*(.64+.29*t+.69*step(.56,.99,t));
  const channel=(x-axis)/width;
  const core=1-step(.095,1.24,Math.abs(channel));
  const tributary=1-step(.05,.72,Math.abs(x-axis-split*step(.58,.19,t))/width);
  const hollow=Math.max(core,.76*tributary*(1-step(.56,.87,t)));
  depth=Math.max(depth,h*hollow*step(0,.33,t)*(1-step(.66,1,t)));
  deposit=Math.max(deposit,h*.16*(1-step(0,1.19,Math.abs(channel)))*step(.64,.92,t)*(1-step(.94,1.15,t)));
 }
 return deposit-depth;
}
export function exposeSouthCut(xs,zs,heights,distances,survey){
 const width=xs.length;
 for(let j=0;j<zs.length;j++){
  const z=zs[j];
  if(z>=-326||z<=-465)continue;
  for(let i=0;i<width;i++){
   const x=xs[i],k=i+j*width;
   if(x<=-215||x>=-12||distances[k]<=13.5)continue;
   const y=heights[k];
   const span=step(-215,-177,x)*(1-step(-45,-12,x))*step(-465,-411,z)*(1-step(-361,-326,z));
   const weight=span*step(13.5,24,distances[k])*step(11.5,18,y);
   if(weight<.001)continue;
   const raw=survey(x,z),mean=.25*(survey(x-12,z)+survey(x+12,z)+survey(x,z-12)+survey(x,z+12));
   const rib=raw-mean;
   const small=raw-.5*(survey(x-4,z-1)+survey(x+4,z+1));
   const breaks=2.75*Math.tanh(rib*.46)+.91*Math.tanh(small*.81);
   const cut=runnels(x,z);
   // Differential retreat. Hard ledges cap the cut, softer strata
   // retreat laterally below them. Use two independent dipping contacts.
   const bedding=y+.168*x+.114*z+.19*breaks+.4*cut;
   const crust=step(-42,-38,bedding)*(1-step(-38,-31,bedding));
   const cap=step(-35,-31,bedding)*(1-step(-29,-19,bedding));
   const lens=1.8*(step(-46,-44,bedding)-step(-44,-37,bedding));
   const mantle=1-step(-123,-65,x);
   const relief=breaks*(.82+.44*mantle)+cut+mantle*(3.8*cap-1.3*crust+lens);
   heights[k]=y+weight*Math.max(12.1-y,relief);
  }
 }
}
