// Return valley section tied to the Alpine survey grid. Each entry records
// the head and foot of the existing slope in world space, in metres.
const sections=[
  [-136,-706,-639],[-106,-713,-637],[-78,-719,-638],[-42,-728,-641],
  [-8,-736,-648],[28,-740,-652],[65,-748,-650],[100,-753,-647],
  [133,-755,-648],[166,-762,-655],[203,-770,-671],[235,-778,-699],[254,-781,-715],
];

function smooth(a,b,x){
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

const chutes=[
  [11.5,7.1,[[-91,-702],[-75,-680],[-67,-655],[-92,-639]]],
  [15.3,10.8,[[-30,-725],[-39,-704],[-30,-681],[-52,-658],[-67,-634]]],
  [14.8,12.5,[[47,-746],[33,-720],[39,-704],[21,-680],[6,-664],[-8,-645]]],
  [13.1,11.7,[[109,-753],[114,-726],[94,-714],[97,-690],[76,-667],[74,-643]]],
  [17.8,12.7,[[173,-758],[152,-736],[161,-713],[151,-696],[136,-672],[118,-651]]],
  [12.7,9.2,[[236,-768],[214,-750],[209,-726],[185,-703],[183,-688]]],
].map(([width,depth,points])=>{
  let length=0;
  const spans=points.slice(0,-1).map(([x,z],i)=>{
    const dx=points[i+1][0]-x,dz=points[i+1][1]-z,span=Math.hypot(dx,dz);
    const axis={x,z,tx:dx/span,tz:dz/span,span,start:length};
    length+=span;
    return axis;
  });
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
  const limits=[Math.min(...xs)-width,Math.max(...xs)+width,Math.min(...zs)-width,Math.max(...zs)+width];
  return {width,depth,spans,length,limits};
});

function channelDepth(x,z){
  let depth=0;
  for(const path of chutes){
    const [west,east,south,north]=path.limits;
    if(x<west||x>east||z<south||z>north)continue;
    let nearest=Infinity,phase=0;
    for(const {x:ax,z:az,tx,tz,span,start} of path.spans){
      const a=x-ax,b=z-az,t=Math.max(0,Math.min(span,a*tx+b*tz));
      const distance=Math.hypot(a-t*tx,b-t*tz);
      if(distance<nearest){nearest=distance;phase=(start+t)/path.length;}
    }
    const width=path.width*(.78+.58*phase);
    const gully=(1-smooth(width*.19,width,nearest))*smooth(.018,.28,phase)*(1-smooth(.71,.994,phase));
    depth=Math.max(depth,gully*path.depth);
  }
  return depth;
}

export function alpineReturnCut(x,z,elevation,clearance){
  if(x<=-136||x>=254||z<=-781||z>=-635||clearance<=32||clearance>=218)return 0;
  const end=sections.findIndex(row=>row[0]>x);
  const [x0,crest0,toe0]=sections[end-1],[x1,crest1,toe1]=sections[end];
  const t=smooth(x0,x1,x),crest=crest0+(crest1-crest0)*t,toe=toe0+(toe1-toe0)*t;
  if(z<=crest||z>=toe)return 0;
  const down=(z-crest)/(toe-crest);
  const flanks=smooth(-136,-92,x)*(1-smooth(212,254,x));
  const edge=smooth(.015,.17,down)*(1-smooth(.84,1,down));
  const away=smooth(32,60,clearance)*(1-smooth(174,218,clearance));

  // The offset beds alternate between a rounded high shoulder, a steep
  // fractured face and a short lower bench. The gully network cuts down
  // through the beds and opens into the widening lower aprons.
  const warp=.076*Math.sin(.038*x)+.031*Math.sin(.082*x+1.8);
  const endBed=smooth(.17,.37,down+warp)*(1-smooth(.47,.67,down+warp));
  const slump=smooth(.40,.63,down-warp)*(1-smooth(.68,.84,down-warp));
  const apron=smooth(.62,.82,down)*(1-smooth(.84,1,down));
  const band=(1-smooth(.18,.80,Math.abs(Math.sin(.055*x+.099*z+.62*Math.sin(.051*z)))))*endBed;
  const cut=channelDepth(x,z);
  const bed=(6.6*endBed+4.1*band-4.1*slump)*(1-smooth(1.9,8.8,cut));
  const erosion=Math.min(cut,Math.max(0,elevation+4)*.51);
  return flanks*edge*away*(bed+3.6*apron-erosion);
}
