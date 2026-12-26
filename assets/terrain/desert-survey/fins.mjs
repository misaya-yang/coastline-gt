// Resistant bed remnants at mapped breaks of slope. Each formation follows
// one sediment horizon. Do not elevate, offset or resample the road mesh.
// X, Z, across-strike radius, along-strike radius, cap height, strike (rad).
const faces=[
 [
  [-390,0,10,16,43,.38],[-379,2,6,12,39,.08],[-374,15,7,19,47,.04],
  [-387,28,18,24,61,-.24],[-384,48,12,14,62,.36],[-371,54,8,13,56,-.1],
  [-374,78,13,19,76,.42],[-362,72,6,16,59,.22],[-368,104,13,23,78,-.19],
  [-401,91,17,29,95,.33],[-406,124,18,28,97,-.24],
  [-372,150,18,31,89,-.11],[-365,193,16,20,72,.21]
 ],[
  [-241,401,12,18,49,.97],[-221,428,18,29,61,1.16],[-190,446,21,28,73,1.28],
  [-154,454,14,24,81,1.03],[-137,441,13,23,68,-1.05],[-116,466,12,30,89,1.52]
 ],[
  [23,-266,19,31,68,1.47],[38,-246,15,22,64,-.34],[53,-222,10,19,58,.35],
  [58,-245,11,18,62,.1],[65,-195,10,17,49,-.33],[48,-193,15,19,54,.41],
  [82,-176,11,25,44,.94],[34,-209,9,18,54,.17]
 ],[
  [-219,88,11,23,28,.44],[-202,135,14,24,38,.2],[-175,141,12,19,38,-.27],
  [-174,164,14,24,42,.52],[-153,169,10,15,34,.34]
 ]
];
const TAU=2*Math.PI;
const sat=x=>Math.min(1,Math.max(0,x));
function ease(x){const a=sat(x);return a*a*(3-2*a);}

function cutRock(out,ground,datum,clear,seed,site,low){
 const [x,z,r,w,top,turn]=site,s=Math.sin(turn),c=Math.cos(turn);
 const y=ground(x,z);
 if(top<y+2||datum.near(x,z).d<clear+Math.max(r,w)*1.46)return;
 let state=seed;
 const rnd=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
 const a0=(rnd()-.5)*.43,lean=(rnd()-.5)*.21;
 const chips=Array.from({length:9},(_,i)=>[(i+.3*rnd())*TAU/9,.68+.36*rnd(),rnd()]);
 const planes=Array.from({length:7},(_,i)=>[(i+.42*rnd())*TAU/7+a0,.71+.25*rnd()]);
 const col=low?23:54;
 // Adjacent buttes lose the same weak strata to undercutting. Level spacing
 // is in metres. Clamp only the upper ranks that form the weathered crown.
 const rise=top-y,base=y-Math.max(14,r*.95),span=top-base;
 const rings=low?13:Math.max(21,Math.min(43,Math.ceil(span/1.17)));
 const offset=out.p.length/3;
 for(let j=0;j<=rings;j++){
  const t=j/rings,cap=ease((t-.926)/.074),floor=1-ease(t/.23);
  const h=base+span*t;
  for(let i=0;i<col;i++){
   const theta=TAU*i/col,dx=Math.cos(theta),dz=Math.sin(theta);
   // Intersection of half spaces leaves flat cleaved faces and irregular
   // corners, with grooves that persist through neighbouring layers.
   let radial=1.09,groove=0;
   for(const [a,d]of planes)radial=Math.min(radial,d/Math.max(.08,Math.cos(theta-a)));
   for(const [a,depth,u]of chips){
    const width=.076+.22*u;
    const fault=theta-a+lean*t+.026*Math.sin(h*.27+a);
    const cut=sat(1-Math.sqrt(Math.max(0,2-2*Math.cos(fault)))/width);
    groove+=ease(cut*1.64)*depth*(.13+.14*u);
   }
   const strike=x+.81*z+dx*r+dz*w;
   const dip=h+.024*x-.017*z+.68*Math.sin(.041*strike);
   const band=.51*Math.sin(.27*dip)+.25*Math.sin(.71*dip+.032*strike)+.24*Math.sin(1.59*dip+.1*theta);
   const clay=ease((-.27-band)/.58),joint=ease((groove-.05)/.20);
   const debris=1-ease((h-y+1)/(rise*.62+3));
   const ridge=dx*r+.32*dz*w+.055*h;
   const spall=ease((Math.sin(.67*ridge+.23*z)+.27*Math.cos(1.38*ridge+.23*h)-.65)*5.2);
   const rough=.026*Math.sin(.53*ridge-.12*h)+.013*Math.cos(.71*strike-.63*h)-.054*spall;
   const flared=.43*ease((.56-t)/.38);
   const extent=radial*(1.05-.20*t+.15*debris+flared-.048*clay+.012*band+rough-1.04*groove)*(1-.18*cap);
   const u=r*(extent*dx+lean*t),v=w*extent*dz;
   const px=x+u*c+v*s,pz=z+v*c-u*s;
   const soil=ground(px,pz);
   const breaks=Math.sin(.27*px-.16*pz)+.59*Math.sin(.53*pz+.44*px);
   const rim=top-3.7*joint+.72*breaks-.05*u-1.18*spall;
   const py=h+cap*(rim-top)+.18*breaks*(1-cap);
   const shade=.84-.27*joint-.21*clay+.09*band;
   out.p.push(px,py+floor*(Math.min(py,soil-2.2)-py),pz);
   out.rgb.push(.348*shade,.139*shade,.058*shade);
   out.wash.push(.62*joint+.11*clay,0);
   out.bend.push(.28*joint+.18*clay-.25*cap-.21*(1-clay));
   if(j){
    const a=offset+j*col+i,b=offset+j*col+(i+1)%col;
    out.index.push(a-col,a,b-col,b-col,a,b);
   }
  }
 }
 const summit=out.p.length/3;
 out.p.push(x+lean*r*c,top+.6,z-lean*r*s);
 out.rgb.push(.36,.18,.081);out.wash.push(0,0);out.bend.push(-.34);
 for(let i=0;i<col;i++)out.index.push(summit,summit-col+(i+1)%col,summit-col+i);
}

export function installSandstoneFins(T,group,material,{ground,track,datum,low}){
 faces.forEach((locations,k)=>{
  const out={p:[],rgb:[],bend:[],wash:[],index:[]};
  locations.forEach((site,j)=>{
   cutRock(out,ground,datum,track.width+8,118795+k*56+j*799,site,low);
  });
  if(!out.index.length)return;
  const g=new T.BufferGeometry();
  for(const [name,data,d]of [['position',out.p,3],['color',out.rgb,3],
    ['landformCurvature',out.bend,1],['arroyos',out.wash,2]])g.setAttribute(name,new T.Float32BufferAttribute(data,d));
  // These projections have overhangs, so the regular ground lattice cannot
  // sample their horizon. The scene depth atlas shades the actual faces.
  g.setAttribute('ridgeLight',new T.Uint8BufferAttribute(new Uint8Array(out.bend.length*2).fill(255),2,true));
  g.setIndex(out.index);
  g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
  const m=new T.Mesh(g,material);
  m.name='Red Canyon / jointed sandstone '+k;
  m.userData.overhang=true;
  m.castShadow=!low;m.receiveShadow=true;
  group.add(m);
 });
}
