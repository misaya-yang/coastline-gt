// Floodplain sections in the surveyed Tian Shan frame, in metres. Drawn
// valleys follow separate drainage areas on either side of the grazing road.
function roundBends(points){
 const rows=[points[0]];
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],before=points[i-2]??a,after=points[i+1]??b;
  // Interpolate the planform alone. Stage follows its downstream gradient.
  for(const t of [.25,.5,.75,1]){
   const coordinates=[0,1].map(axis=>a[axis]+.5*t*(
    b[axis]-before[axis]+t*(2*before[axis]-5*a[axis]+4*b[axis]-after[axis]+
    t*(3*(a[axis]-b[axis])+after[axis]-before[axis]))));
   rows.push([...coordinates,...[2,3,4].map(j=>a[j]+t*(b[j]-a[j]))]);
  }
 }
 return rows;
}

const streams=[
 // x, z, half width at bankfull, water stage, flow continuity.
 [[-434,-263,11,17.9,.26],[-439,-235,15,18.05,.88],[-419,-198,13,18.24,.94],
  [-428,-163,19,18.44,.91],[-454,-127,23,18.60,1],[-455,-92,17,18.68,.95],
  [-434,-60,19,18.85,.95],[-405,-27,15,19.34,.99],[-400,15,20,19.72,1],
  [-415,61,21,20.05,.90],[-449,108,21,20.72,.69],[-463,149,14,21.4,.26]],
 [[-430,-66,8,18.89,.8],[-446,-54,11,18.85,.93],[-477,-44,18,18.70,.87],
  [-497,-47,17,18.62,.69],[-522,-61,12,18.56,.20]],
 [[-316,-275,14,18.0,.21],[-302,-237,18,18.13,.88],[-318,-201,16,18.38,.99],
  [-303,-166,22,18.57,.96],[-286,-123,25,18.93,.82],[-298,-86,23,19.31,.88],
  [-291,-42,17,19.65,.83],[-267,-16,23,19.93,.60],[-249,25,17,20.06,.22]],
 [[-468,184,16,22.36,.35],[-475,230,25,23.14,.94],[-509,279,29,24.02,1],
  [-516,327,27,24.92,.90],[-501,365,19,25.66,.88],[-516,414,22,26.04,.89],
  [-505,461,21,26.76,.61],[-475,503,21,27.38,.24]],
 [[-508,280,14,24.03,.78],[-535,301,15,24.15,.89],[-556,344,21,24.36,.78],[-584,376,18,24.50,.22]],
 [[-369,303,19,23.2,.22],[-385,341,19,23.45,.86],[-371,376,21,24.0,.91],
  [-340,397,20,24.7,1],[-321,434,25,25.34,.96],[-288,454,26,25.83,.99],
  [-248,459,19,26.20,.90],[-213,474,21,26.6,.93],[-160,480,24,27.0,.97],
  [-124,459,21,27.20,.75],[-79,450,19,27.50,.74],[-32,462,14,27.43,.22]],
 roundBends([[-325,573,21,28.05,.31],[-288,591,19,28.14,.94],[-251,610,27,28.13,.93],
  [-210,606,21,28.0,.80],[-168,600,18,27.66,.83],[-127,586,16,27.36,.91],
  [-99,578,17,27.14,1],[-72,589,12,27.05,.93],[-49,613,25,26.96,.99],
  [-12,622,25,26.82,1],[17,616,23,26.71,.96],[35,600,14,26.63,.88],
  [52,589,19,26.56,.60],[71,580,11,26.50,.21]]),
 // Abandoned scroll and high-flow chute behind the active Kaidu bank.
 // Progressively falling stage, a sill at either end, and a dry angle bar.
 roundBends([[37,761,13,31.30,.24],[62,732,18,29.24,.88],[82,711,16,28.22,.93],
  [79,687,22,27.66,.98],[89,663,26,27.31,1],[108,649,14,27.03,.96],
  [111,630,12,26.81,.74],[108,605,11,26.66,.22]]),
 // Shallower pasture-side chute. The head is a seasonally wet draw.
 roundBends([[306,767,13,34.1,.23],[281,742,17,32.15,.76],[265,717,24,31.07,.92],
  [261,682,16,29.87,1],[234,662,17,28.98,.96],[218,633,14,28.08,.94],
  [216,607,16,27.41,.97],[206,582,13,26.85,.73],[179,551,10,26.64,.21]]),
 [[356,902,12,27.08,.25],[402,905,15,26.76,.88],[451,875,22,26.41,.94],
  [510,842,24,25.82,.90],[571,823,24,25.18,.94],[620,777,26,24.69,.91],
  [696,734,23,23.73,.98],[739,702,21,23.23,.92],[771,678,17,22.90,.65]],
 roundBends([[771,678,17,22.90,.28],[802,682,12,22.63,.96],[832,678,19,22.37,1],
  [863,647,24,22.08,.99],[890,637,13,21.97,.99],[916,654,13,21.91,.98],
  [954,657,25,21.84,1],[980,629,24,21.73,1],[972,600,14,21.61,.98],
  [951,580,15,21.55,1],[952,554,18,21.49,.97],[982,538,16,21.43,1],
  [1000,515,23,21.42,.98],[987,491,16,21.37,.99],[986,471,19,21.30,.99],
  [1001,444,14,21.24,.96],[1015,434,17,21.18,.92],[998,412,18,21.12,.98],
  [976,404,16,21.09,.99],[972,384,14,21.06,.96],
  [946,355,20,20.80,.80],[899,327,22,20.63,.56],[866,308,13,20.55,.20]]),
 roundBends([[977,632,11,21.74,.63],[1006,616,12,21.69,.94],[1032,590,16,21.55,1],
  [1045,558,17,21.51,.96],[1034,533,12,21.46,.94],[1000,515,11,21.42,.83]]),
].map(points=>{
 const segments=points.slice(1).map((b,i)=>{
  const a=points[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
  const margin=3*Math.max(a[2],b[2])+4;
  return {a,b,dx,dz,len,x0:Math.min(a[0],b[0])-margin,x1:Math.max(a[0],b[0])+margin,
   z0:Math.min(a[1],b[1])-margin,z1:Math.max(a[1],b[1])+margin};
 });
 return {points,segments,x0:Math.min(...segments.map(q=>q.x0)),x1:Math.max(...segments.map(q=>q.x1)),
  z0:Math.min(...segments.map(q=>q.z0)),z1:Math.max(...segments.map(q=>q.z1))};
});
const shelves=[
 // x, z, azimuth, along/across half spans, thickness, turf, scarp grade.
 [-387,-252,1.62,68,39,5.4,.30],[-470,-192,1.06,53,36,6.2,.33],
 [-282,-223,1.34,59,37,6.5,.51],[-261,-150,1.18,56,36,5.0,.35],
 [-423,-82,1.36,53,25,4.8,.53],[-454,42,1.55,61,51,7.2,.52],
 [-280,52,.99,48,32,5.9,.25],[-315,136,1.41,62,42,6.5,.35],
 [-480,165,1.88,78,51,7.8,.50],[-448,216,1.57,62,37,5.0,.34],
 [-511,294,1.47,57,35,5.3,.34],[-469,336,1.42,63,35,6.5,.48],
 [-379,291,1.01,83,43,6.9,.30],[-411,406,1.53,62,39,7.4,.57],
 [-536,460,.95,90,40,6.6,.43],[-348,464,.7,75,38,7.7,.39],
 [-281,538,.57,76,31,6.0,.38],[-208,487,.35,74,62,7.8,.57],
 [-182,599,.02,77,27,5.1,.30],[-71,475,.44,76,33,5.9,.56],
 // Ground east of the road holds two levels of eroded grazing terraces.
 [-110,453,-.19,127,56,9.1,.48,.76],[-27,434,-.32,120,45,13.7,.36,.89],
 [22,471,.14,96,37,6.7,.59,.87],[124,503,.39,91,43,9.7,.45,.92],
 [177,473,.13,111,52,14.5,.31,.86],
 // Flood-sorted lobes step down to the bridge from the western foothill.
 [-101,677,-.22,131,61,13.2,.53,.90],[-42,657,-.26,132,39,8.1,.37,.95],
 [40,697,-.38,99,40,10.7,.46,.86],[22,762,-.77,109,59,16.5,.40,.96],
 [100,768,1.29,87,36,11.9,.48,.91],[92,826,1.02,91,37,14.3,.44,.89],
 [253,614,.42,106,43,8.9,.35,.88],[317,668,.82,94,52,15.3,.40,.82],
 [293,754,1.04,99,50,11.4,.49,.91],[232,754,1.38,77,32,7.8,.56,.83],
 [397,854,-.11,69,32,5.7,.41],[486,824,-.53,91,42,6.6,.41],
 [566,733,-.42,92,45,5.4,.55],[650,685,-.43,91,45,6.5,.49],
 [740,642,.10,81,47,5.8,.28],[800,590,-.45,102,48,6.5,.44],
 [902,561,-.6,76,42,7.4,.52],[946,473,-.92,76,35,7.1,.37],
 [891,449,-.29,71,39,6.0,.55],[872,309,.35,69,37,5.9,.37],
 [767,312,.04,93,51,7.2,.46],[824,399,-.31,64,41,5.8,.51],
 [800,730,.08,111,38,9.7,.43,.94],[869,703,-.34,89,35,7.2,.36,.91],
 [958,725,-.24,109,47,12.3,.52,.84],[1017,682,-.66,87,38,9.6,.45,.94],
 [1071,616,-1.23,81,33,10.9,.39,.87],[1083,470,-1.59,101,35,10.4,.50,.87],
 [1041,459,-1.38,86,31,6.8,.48,.91],[1007,585,-.85,71,22,5.9,.49,.85],
].map(([x,z,a,length,width,height,turf,scarp=0])=>({x,z,c:Math.cos(a),s:Math.sin(a),length,width,height,turf,scarp}));
const islands=[
 [-423,-195,1.05,15,8],[-451,-119,.81,15,8],[-405,9,1.42,12,7],
 [-420,57,1.76,17,8],[-498,258,1.48,19,7],[-505,371,1.11,22,10],
 [-337,407,1.07,18,8],[-255,459,.34,23,10],[-246,602,.44,23,12],
 // Short, low attached bars at two northern bend outlets. Mostly submerged
 // on their channel sides, so the bank grades from gravel to moving water.
 [-154,594,-.24,20,9,2.55],[-103,583,.23,16,8,2.64],
 [-54,613,.71,23,11,3],[-12,619,-.32,29,10,2.8],[79,695,-1.11,27,10,3.2],
 [100,656,-.65,23,9,3.0],[270,721,1.06,24,12,3.6],
 [487,851,-.60,23,9],[673,748,-.30,25,8],[831,680,-.52,24,10,2.8],
 [953,660,.23,25,11,3.3],[973,623,-1.37,29,11,3.5],[958,574,-1.4,23,8,2.9],
 [1006,517,-.6,27,10,3.1],[978,480,-1.16,22,8,3.4],[1006,432,-.93,21,9],
 [976,408,-.4,19,9,2.9],[973,381,-.99,15,10,2.9],[951,357,-.61,19,12,3.0],
].map(([x,z,a,length,width,height=2.47])=>({x,z,c:Math.cos(a),s:Math.sin(a),length,width,height}));
const clamp=x=>Math.max(0,Math.min(1,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,t)=>{const v=clamp((t-a)/(b-a));return v*v*(3-2*v);};

// Bed, levee and dry shelf use the same measured grades for placement,
// surface pigmentation and rooted plant meshes.
export function bayinFloodReach(x,z,base,margin,out){
 out.delta=out.mire=out.turf=out.bed=out.silt=out.cut=out.gravel=0;
 if(!margin||!(x>-642&&x<41&&z>-351&&z<663||x>-270&&x<378&&z>350&&z<902||
  x>316&&x<1165&&z>244&&z<946))return out;
 let grade=0,bank=0,raise=0;
 for(const {segments,x0,x1,z0,z1} of streams){
  if(x<x0||x>x1||z<z0||z>z1)continue;
  let best=Infinity,stage=0,width=0,flow=0,offset=0;
  for(const edge of segments){
   if(x<edge.x0||x>edge.x1||z<edge.z0||z>edge.z1)continue;
   const {a,b,dx,dz,len}=edge,t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(len*len));
   const ex=x-a[0]-t*dx,ez=z-a[1]-t*dz,j=ex*ex+ez*ez;
   if(j>=best)continue;
   best=j;offset=Math.sign(ex*dz-ez*dx);
   width=mix(a[2],b[2],t);stage=mix(a[3],b[3],t);flow=mix(a[4],b[4],t);
  }
  if(!Number.isFinite(best))continue;
  const side=Math.sqrt(best)/width,swell=smooth(.18,.85,flow);
  const shape=smooth(.48,2.42,side),film=(1-smooth(.68,1.30,side))*swell;
  const edge=smooth(.65,1.18,side)*(1-smooth(1.34,2.36,side))*swell;
  const bed=(stage-1.66+3.79*shape)-base;
  // A broad flood crest planes the inside of the valley. Keep ribbons
  // down in the bed on both sides of the road, grading back into the
  // measured spurs beyond the second cut bank. Islands are restored below.
  const subsoil=(1-smooth(4.,17.,base-stage))*(1-smooth(.74,1.55,side));
  const toGrade=(1-smooth(.95,2.50,side))*swell*Math.max(-8.5-6.2*subsoil,Math.min(1.32,bed));
  grade=Math.min(grade,toGrade);
  const levee=.34+.66*smooth(.05,.84,Math.sin(x*.033-z*.072)+.54*Math.cos(z*.092+x*.107));
  bank=Math.max(bank,edge*(offset<0?1.58:.72)*levee);
  out.bed=Math.max(out.bed,film);
  out.mire=Math.max(out.mire,.86*film+.39*edge);
  out.silt=Math.max(out.silt,.73*edge+.45*film);
  out.turf=Math.max(out.turf,edge*(.81+.19*Math.cos(x*.094-z*.044)));
 }
 for(const {x:cx,z:cz,c,s,length,width,height,turf,scarp} of shelves){
  const dx=x-cx,dz=z-cz;
  if(Math.abs(dx)>length+width||Math.abs(dz)>length+width)continue;
  const u=(dx*c+dz*s)/length;
  if(Math.abs(u)>=1.1)continue;
  const across=(dz*c-dx*s)/width-.25*Math.sin(u*2.4)-.19*u*u-
   scarp*(.14*Math.sin(u*7.3)+.055*Math.sin(u*17.5));
  const side=Math.abs(across)/(across>0?.84:1.21);
  const toe=smooth(-1.1,-.39,u)*(1-smooth(.37,1.1,u));
  const flat=(1-smooth(.32,.92,side))*toe,edge=smooth(.26,.56,side)*(1-smooth(.76,1.14,side))*toe;
  const gouge=.78+.22*Math.cos(6.7*u-2.9*across)**2;
  // The outside of each eroded lobe falls through an upper scarp and
  // lower gravel bench. The inside face is a longer depositional ramp.
  const bluff=across<0?flat:.51*(1-smooth(.30,.56,side))*toe+
   .38*(1-smooth(.64,.91,side))*toe;
  const lobe=(mix(flat,bluff,scarp)+.26*edge)*gouge*(1-.96*out.bed);
  raise=Math.max(raise,height*lobe);
  out.cut=Math.max(out.cut,edge*(1-.85*out.bed)*(.38+.31*Math.sin(u*5.1)**2+.26*scarp));
  out.gravel=Math.max(out.gravel,edge*(1-turf)*gouge*(1-.86*out.bed)*(1+.51*scarp));
  out.turf=Math.max(out.turf,turf*flat*(.64+.36*Math.cos(u*6.7-across*5.1)**2)*(1-.64*out.bed));
 }
 let island=0;
 if(out.bed>.20)for(const {x:cx,z:cz,c,s,length,width,height} of islands){
  const dx=x-cx,dz=z-cz,u=(dx*c+dz*s)/length;
  if(Math.abs(u)>1.07)continue;
  const v=(dz*c-dx*s)/width+.37*u*u-.30*u;
  const lobe=1-smooth(.28,1.13,Math.hypot(u,v));
  island=Math.max(island,height*lobe*out.bed);
 }
 out.delta=margin*(grade+bank+raise+island);
 out.silt=Math.max(out.silt,(.93/2.47)*island);
 out.turf=Math.max(out.turf,(.39/2.47)*island);
 out.mire*=margin;out.bed*=margin;out.turf*=margin;out.silt*=margin;out.cut*=margin;out.gravel*=margin;
 return out;
}

export function bayinFloodWater(low){
 const ribbons=[];
 const spacing=low?7:4.2;
 for(const {segments} of streams){
  const rows=[];
  for(const [id,{a,b,dx,dz,len}] of segments.entries()){
   const pieces=Math.ceil(len/spacing);
   for(let k=0;k<pieces;k++){
    const t=k/pieces,flow=mix(a[4],b[4],t),angle=Math.atan2(dz,dx);
    const prev=segments[id-1],next=segments[id+1];
    const turn=(other,factor)=>other?Math.atan2(Math.sin(Math.atan2(other.dz,other.dx)-angle),Math.cos(Math.atan2(other.dz,other.dx)-angle))*factor:0;
    const tangent=angle+turn(prev,(1-t)*.5)+turn(next,t*.5);
    rows.push({x:mix(a[0],b[0],t),z:mix(a[1],b[1],t),y:mix(a[3],b[3],t),
     dx:-Math.sin(tangent),dz:Math.cos(tangent),width:mix(a[2],b[2],t),flow});
   }
  }
  ribbons.push(rows);
 }
 return ribbons;
}

// Point bars accrete on the inside of a bend. Track the bend over tens of
// metres so neighbouring rows describe one bank rather than separate heaps.
// One spatial lookup serves the soil colours, Blender reference and grasses.
export function bayinPointBars(reaches){
 const cells=new Map(),cell=40;
 const key=(i,j)=>i+256*j;
 for(const rows of [...bayinFloodWater(false),...reaches.water(false)]){
  let length=0;
  for(let i=0;i<rows.length-1;i++){
   const a=rows[i],b=rows[i+1],dx=b.x-a.x,dz=b.z-a.z,span=Math.hypot(dx,dz);
   if(span<.01)continue;
   const before=rows[Math.max(0,i-7)],after=rows[Math.min(rows.length-1,i+7)];
   const turn=((after.x+before.x-2*a.x)*dz-(after.z+before.z-2*a.z)*dx)/span;
   const extent=Math.max(a.width,b.width)*1.78+span;
   const segment={a,b,dx,dz,span,length,turn:Math.tanh(turn*.14)};
   for(let j=Math.floor((a.z-extent)/cell);j<=Math.floor((a.z+extent)/cell);j++){
    for(let k=Math.floor((a.x-extent)/cell);k<=Math.floor((a.x+extent)/cell);k++){
     const id=key(k,j);
     if(!cells.has(id))cells.set(id,[]);
     cells.get(id).push(segment);
    }
   }
   length+=span;
  }
 }
 return function shore(x,z,out){
  out.lift=out.silt=out.turf=out.seep=0;
  out.stage=-Infinity;
  const nearby=cells.get(key(Math.floor(x/cell),Math.floor(z/cell)));
  if(!nearby)return out;
  let best=Infinity,section,t=0;
  for(const line of nearby){
   const {a,dx,dz,span}=line,px=x-a.x,pz=z-a.z;
   const u=clamp((px*dx+pz*dz)/(span*span));
   const d2=(px-u*dx)**2+(pz-u*dz)**2;
   if(d2>=best)continue;
   best=d2;section=line;t=u;
  }
  if(!section)return out;
  const {a,b,dx,dz,turn,length,span}=section;
  const across=Math.sqrt(best)/mix(a.width,b.width,t);
  if(across<1.16&&mix(a.flow,b.flow,t)>.44)out.stage=mix(a.y,b.y,t);
  // Preserve a continuously open thalweg and the dry ground above the bank.
  if(across<=.23||across>=1.75)return out;
  const side=Math.sign((x-a.x)*dz-(z-a.z)*dx);
  const along=length+t*span;
  const bend=side*turn;
  const reach=smooth(.43,.82,mix(a.flow,b.flow,t));
  const eddy=Math.sin(.059*along+.023*a.x+1.14*side)+.56*Math.sin(.167*along-.036*a.z);
  const catchment=smooth(-.76,.80,bend+.66*eddy);
  const ridge=1.07-.28*catchment+.11*Math.cos(.177*along+.043*z);
  const shore=smooth(.23,.49,across)*(1-smooth(1.27,1.75,across))*reach;
  const tongue=(1-smooth(.03,.27+.25*catchment,Math.abs(across-ridge)))*shore;
  const tail=smooth(.83,1.13,across)*(1-smooth(1.28,1.72,across))*shore;
  out.lift=tongue*(.20+2.31*catchment)+tail*(.34+.44*eddy);
  out.silt=Math.min(1,.81*tongue+.36*shore);
  out.turf=Math.max(tail,tongue*catchment*.82);
  out.seep=Math.max(.67*tail,shore*(1-.74*tongue));
  return out;
 };
}

export function bayinReachPlantBands(low=false,water=bayinFloodWater(low)){
 const rows=[],stride=low?8:5.1;
 for(const stream of water)for(const [i,row] of stream.entries()){
  if(row.flow<.48||i%3===2)continue;
  const size=.42+.43*Math.sin(i*.47+row.x*.11)**2;
  for(const side of [-1,1])for(let j=0;j<(low?3:6);j++){
   const along=(j%3-1)*stride*(.9+.6*size);
   const scale=.88+.45*Math.sin(i*.81+j*2.4)**2;
   const cross=side*(row.width*scale+(j%2?1.8:-.65));
   const x=row.x+row.dx*cross-row.dz*along,z=row.z+row.dz*cross+row.dx*along;
   rows.push({x,z,stage:row.y,sedge:j%3!==1});
  }
 }
 return rows;
}
