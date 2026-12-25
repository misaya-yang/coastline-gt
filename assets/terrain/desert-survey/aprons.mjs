// Reach centre lines (crown, elbow, outlet) on the surveyed Red Mesa cut.
// Broad sectors give the lower half of a wash room to braid while keeping
// the upper clefts narrow. The outlet of each reach stops above the road.
const reaches=[
 // Water-tower foot, overlapping talus lobes on the western escarpment.
 {crown:[-372,25],elbow:[-352,29],outlet:[-324,20],width:8.5,depth:3.2},
 {crown:[-388,80],elbow:[-357,65],outlet:[-320,59],width:10,depth:4.9},
 {crown:[-384,115],elbow:[-351,105],outlet:[-321,112],width:8.8,depth:3.8},
 {crown:[-380,163],elbow:[-345,152],outlet:[-313,140],width:11.9,depth:5.3},
 {crown:[-379,190],elbow:[-349,192],outlet:[-313,181],width:8.3,depth:3.2},
 // Eastern descent cuts through separate, shorter dip slopes. The
 // resistant benches at their heads come forward of the softer channels.
 {crown:[377,-53],elbow:[351,-67],outlet:[320,-67],width:8.1,depth:4.4},
 {crown:[368,-117],elbow:[350,-114],outlet:[303,-106],width:10,depth:5.4},
 {crown:[337,-173],elbow:[313,-169],outlet:[282,-153],width:9.6,depth:4.8},
 {crown:[303,-212],elbow:[285,-194],outlet:[253,-174],width:10,depth:5.8},
 {crown:[259,-243],elbow:[237,-227],outlet:[206,-218],width:9.5,depth:4.2},
 // Lower return gully and its bifurcation into pale, fine-grained fans.
 {crown:[189,-283],elbow:[165,-275],outlet:[149,-273],width:6.8,depth:3.8},
 {crown:[211,-326],elbow:[179,-322],outlet:[145,-310],width:10.3,depth:4.3},
 {crown:[64,-222],elbow:[84,-223],outlet:[103,-241],width:6.4,depth:3.3},
 // Low windward plain across from the tower. Its short, shallow bars
 // weather into open sand instead of copying the larger cliff chutes.
 {crown:[-247,111],elbow:[-258,95],outlet:[-270,88],width:7.6,depth:1.6},
 {crown:[-240,142],elbow:[-254,143],outlet:[-269,129],width:8.4,depth:1.8},
 {crown:[-246,173],elbow:[-260,178],outlet:[-270,165],width:6.7,depth:1.5}
];

const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const smooth=(a,b,x)=>{
 const t=clamp((x-a)/(b-a),0,1);
 return t*t*(3-2*t);
};

function reachSegment([x,z],[endX,endZ]){
 const dx=endX-x,dz=endZ-z,length=Math.hypot(dx,dz);
 return {x,z,span:length,u:dx/length,v:dz/length};
}

export function sculptAprons(axis,distance,cut,channels){
 const n=axis.length;
 reaches.forEach(({crown,elbow,outlet,width,depth},i)=>{
  const first=reachSegment(crown,elbow),second=reachSegment(elbow,outlet);
  const span=first.span+second.span,segments=[first,second];
  const extent=2.6*width;
  const bounds=[0,1].map(k=>[
   Math.min(crown[k],elbow[k],outlet[k])-extent,
   Math.max(crown[k],elbow[k],outlet[k])+extent
  ]);
  const startX=axis.findIndex(x=>x>=bounds[0][0]),startZ=axis.findIndex(z=>z>=bounds[1][0]);
  if(startX<0||startZ<0)return;
  for(let rz=startZ;rz<n&&axis[rz]<=bounds[1][1];rz++){
   for(let rx=startX;rx<n&&axis[rx]<=bounds[0][1];rx++){
    const k=rx+rz*n,shoulder=smooth(26,51,distance[k]);
    if(shoulder===0)continue;
    const x=axis[rx],z=axis[rz];
    let along=0,across=Infinity,walked=0;
    for(const line of segments){
     const dx=x-line.x,dz=z-line.z,a=dx*line.u+dz*line.v;
     const nearest=clamp(a,0,line.span);
     const cross=dx*line.v-dz*line.u;
     const d=Math.hypot(cross,a-nearest);
     if(d<across){
      along=(walked+nearest)/span;
      across=d;
     }
     walked+=line.span;
    }
    const friction=.89+.13*Math.sin(.041*x+.059*z+2.1*i);
    const throat=width*(.28+.49*along)*friction;
    const thread=1-smooth(.18,1.24,across/throat);
    const ledge=smooth(.25,.88,across/width)*(1-smooth(.91,1.68,across/width));
    const source=smooth(0,.16,along)*(1-smooth(.62,1,along));
    const toe=smooth(.36,.74,along)*(1-smooth(.86,1,along));
    const splay=smooth(.19,1.17,across/width)*(1-smooth(1.27,2.36,across/width));
    const scour=thread*source*shoulder;
    const fan=splay*toe*shoulder*friction;
    // Prefer the dominant wash where two reaches cross. The low berm and
    // fan deposits flank the incised bed and preserve the far outline.
    const recess=depth*(scour-.38*ledge*source*shoulder)-Math.min(.92,depth*.37)*fan;
    if(recess>0)cut[k]=Math.max(cut[k],recess+.26*cut[k]);
    else cut[k]+=recess;
    channels[k*2]=Math.max(channels[k*2],Math.round(255*scour));
    channels[k*2+1]=Math.max(channels[k*2+1],Math.round(217*fan));
   }
  }
 });
}

export function redMesaApronMouths(){
 return reaches.filter(({depth})=>depth>4).map(({crown,elbow})=>[
  .78*elbow[0]+.22*crown[0],.78*elbow[1]+.22*crown[1]
 ]);
}
