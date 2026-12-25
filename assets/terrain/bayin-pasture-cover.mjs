// Original grass colonies distribute along the foot of the surveyed hills.
// Short sward stays near grazing cuts, long graminoids collect in sheltered
// mouths, and the most exposed scree and track shoulders stay open.
const colonyBands=[
 // Center station, side, offset beyond asphalt, half-length/width, drift,
 // and how much the local slope protects a stand from the wind.
 [4001,1,13,25,7,-.21,.29],[4020,1,34,30,9,.35,.55],[4054,-1,13,20,5,-.38,.26],
 [4078,1,10,28,6,.28,.50],[4114,1,22,33,10,-.49,.62],[4139,-1,20,28,6,.31,.18],
 [4179,-1,9,28,6,-.31,.34],[4199,-1,27,27,9,.45,.61],[4238,1,15,39,9,.52,.40],
 [4269,-1,13,32,9,-.53,.78],[4295,-1,31,27,12,.25,.83],[4327,1,16,25,6,.40,.36],
 [4355,1,10,29,7,-.43,.41],[4379,1,31,35,12,.57,.61],[4387,-1,13,27,8,-.28,.63],
 [4424,-1,21,37,12,.55,.71],[4454,1,12,30,7,-.41,.34],[4482,1,34,31,10,.28,.70],
 [4496,-1,13,26,7,-.31,.40],[4524,-1,38,31,13,.43,.75],[4565,1,14,27,6,-.38,.41],
 [4598,1,29,29,11,.51,.55],[4621,1,13,25,9,-.47,.66],[4658,1,11,37,9,.24,.71],
 [4685,1,32,33,12,.38,.82],[4707,-1,14,32,8,-.21,.52],[4738,1,17,25,8,-.44,.45],
 [4769,-1,15,33,9,.36,.70],[4792,-1,31,34,12,-.36,.84],[4825,1,13,26,7,.39,.42],
 [4844,-1,12,35,7,.44,.65],[4868,-1,30,37,13,-.38,.77],[4891,-1,61,35,18,.33,.54],
 [4918,1,12,26,7,-.24,.51],[4944,-1,14,32,8,.42,.65],[4962,-1,37,31,13,-.36,.74],
 [4988,1,16,24,7,.36,.59],[5017,1,33,39,11,-.35,.82],[5036,-1,12,28,6,.45,.32],
 [5061,1,14,34,7,.25,.66],[5089,1,38,41,15,-.42,.78],[5113,-1,14,26,7,.36,.41],
 [5140,1,13,29,8,-.32,.64],[5159,1,31,41,14,.45,.80],[5179,-1,16,27,7,-.31,.40],
 [5198,1,13,28,7,.53,.52],
 // Some close growth catches the light in sheltered apron pockets.
 [4078,1,8.7,26,4,.07,.73],[4269,-1,9.1,31,4,.08,.81],
 [4368,1,8.8,28,4,-.09,.69],[4392,-1,9.3,24,4,-.06,.76],
 [4625,1,8.6,23,4,.07,.78],[4666,1,9.1,32,5,-.08,.81],
 [4774,-1,8.9,28,4,.08,.77],[4858,-1,8.9,29,4,-.09,.84],
 [4950,-1,8.9,24,4,.07,.80],[5043,1,9.1,28,4,-.08,.65],
 [5164,1,9.1,33,5,-.06,.78],
 // Perpendicular tongues occupy the broad lee of the 4.85 km spur.
 // Along the rocky return foot, plant growth follows the two gaps.
 [4879,-1,46,34,15,.65,.79],[4903,-1,84,28,19,-.79,.72],
 [4930,-1,66,31,17,.56,.68],[5169,-1,10,26,6,.07,.59],
 [5188,-1,38,29,11,-.38,.63],[5210,-1,53,27,8,.49,.69],
 // Connected near colonies rise through the protected toe, then divide
 // around the exposed mouth of each wash. These cores have tighter tillers.
 [4404,-1,14.6,17,5.6,.70,.80,1.76],[4429,-1,27,20,8,-.50,.67,1.57],
 [4649,1,17.6,19,7.1,.72,.83,2.01],[4672,1,28.7,23,8,-.62,.80,1.62],
 [4684,1,41.7,24,9.3,.43,.75,1.35],
 [4868,-1,21,17,7.8,.80,.83,2.17],[4881,-1,39,25,10.5,-.73,.87,1.74],
 [4896,-1,54,19,8,.55,.71,1.48],
 [5157,1,14.4,18,7.3,-.62,.86,1.94],[5175,1,29.3,23,9,.63,.86,1.70],
 [5191,-1,20.3,19,7.2,.54,.78,1.46],
 // The southern ravine opens into a wind-scoured pass. Closely rooted
 // colonies occupy the low tongues while scree runs separate them.
 [5268,1,14,23,6,-.36,.64,1.36],[5293,1,35,31,12,.58,.66],
 [5318,-1,13,22,7,.48,.49,1.27],[5347,1,18,37,12,-.61,.75,1.54],
 [5374,1,52,32,17,.69,.82],[5407,-1,22,28,8,-.43,.55,1.26],
 [5436,1,13,26,5,.22,.52,1.42],[5464,-1,33,26,12,.59,.70],
 [5490,1,16,23,7,-.53,.80,1.65],[5519,1,42,35,12,.62,.76],
 [5546,-1,12,25,6,.39,.59,1.32],[5573,1,20,30,10,-.63,.85,1.58],
 [5599,1,39,37,13,.68,.71],[5623,1,12,23,7,-.45,.74,1.58],
 [5647,-1,22,27,10,.56,.57,1.28],[5684,1,15,23,6,.41,.67,1.35],
 [5714,-1,38,28,11,-.54,.80],[5744,-1,17,31,8,.56,.84,1.56],
 [5770,1,13,25,7,-.37,.60,1.30],[5801,1,34,32,13,.58,.64],
 [5836,-1,20,30,7,-.44,.59,1.19],[5870,1,15,31,7,.48,.73,1.41],
 [5898,1,51,35,16,-.66,.67],[5933,-1,12,27,6,.40,.61,1.39],
 [5960,-1,28,36,11,-.67,.78,1.35],[6013,-1,32,39,15,.57,.81],
 [5992,1,13,24,7,.48,.62,1.33],[6020,1,20,29,11,-.56,.77,1.46],
 [6051,1,42,30,13,.57,.65],[6078,-1,14,27,7,-.36,.55,1.28],
 [6103,-1,28,26,9,.44,.73,1.29],[6140,1,16,29,9,.45,.66,1.35],
 [6176,1,39,35,13,-.62,.73],[6209,-1,18,29,8,.44,.66,1.40],
 [6234,1,11,27,6,-.40,.66,1.52],[6260,1,31,32,12,.66,.79,1.46],
 [6291,-1,17,28,8,-.45,.70,1.44],[6353,-1,35,36,13,.71,.82],
 [6340,1,14,27,7,-.52,.70,1.44],[6370,1,29,27,11,.62,.79,1.39],
 [6398,1,61,35,17,-.57,.75],[6425,-1,15,28,7,.44,.57,1.36],
 [6453,1,13,29,9,-.43,.69,1.40],[6480,1,46,30,13,.62,.77,1.12],
 [6510,-1,15,23,8,.28,.70,1.43],[6540,1,12,26,6,-.39,.65,1.30],
 [6567,1,31,34,12,.61,.78,1.29],[6595,1,61,31,17,-.69,.73],
 [6626,-1,18,25,7,.49,.66,1.38],[6641,1,13,25,8,-.38,.75,1.41],
 [5352,-1,15,26,8,-.53,.70,1.53],[5374,-1,37,31,11,.67,.67,1.28],
 [5618,-1,20,27,7,-.55,.77,1.43],[5959,1,34,30,12,.58,.63,1.30],
 [6280,1,13,23,7,-.40,.70,1.56],[6325,1,55,27,12,.52,.72],
 [6611,-1,30,32,12,-.67,.80,1.30],[6655,-1,39,28,13,.55,.77,1.17],
 // The bend entrances reveal these low lobes directly from the chase
 // camera. The furthest ends split into the rough, patchy drier ground.
 [5344,-1,9.7,20,6,.39,.83,1.76],[5361,-1,24,25,9,-.51,.73,1.38],
 [5509,-1,30,37,13,.64,.82,1.48],[5540,-1,38,36,14,-.43,.72,1.19],
 [6289,-1,9.5,21,6,-.46,.83,1.62],[6301,1,10.1,28,7,.47,.85,1.66],
 [6320,1,24,28,10,-.57,.78,1.46],[6342,-1,32,31,10,.61,.66,1.28],
 [6609,-1,16,19,7.5,.53,.84,1.71],[6624,-1,30,23,9,-.64,.83,1.55],
 [6631,-1,45,26,11,.55,.79,1.30],
 // Dry grass occupies the rubble shelves. The wider lobes sit below
 // the incisions and run into the low damp pasture beside the bend.
 [2648,-1,15,21,6,.38,.75,1.36],[2682,-1,27,31,9,-.57,.84,1.45],
 [2720,-1,43,34,15,.61,.67],[2761,-1,15,26,7,-.35,.72,1.32],
 [2807,-1,25,32,10,.60,.87,1.42],[2831,-1,49,40,14,-.52,.79],
 [2865,-1,16,22,6,.36,.79,1.54],[2896,-1,19,30,10,-.47,.90,2.02],
 [2926,-1,37,38,17,.63,.88,1.48],[2964,-1,16,26,8,.42,.85,1.61],
 [3002,-1,26,36,11,-.66,.91,1.71],[3030,-1,48,38,15,.68,.82,1.08],
 [3068,-1,13,25,7,-.40,.78,1.64],[3094,-1,23,35,12,.67,.88,1.62],
 [3126,-1,48,41,14,-.58,.77],[3148,-1,17,31,10,.42,.84,1.54],
 [3190,-1,13,24,6,-.51,.77,1.61],[3216,-1,30,35,11,.59,.86,1.54],
 [3248,-1,51,34,14,-.69,.75,1.10],[3282,-1,20,29,10,.53,.86,1.52],
 [3318,-1,13,26,7,-.49,.71,1.35],[3341,-1,43,31,12,.66,.79],
 [2881,-1,35,33,12,.57,.93,1.72],[2917,-1,27,35,11,-.46,.93,1.82],
 // A dry grazed shoulder wraps around the exposed spurs. Tall grass
 // reappears on the downstream faces and along the old bay's seep line.
 [1836,-1,25,34,10,-.49,.72,1.35],[1871,-1,31,33,13,.63,.72,1.22],
 [1912,-1,17,32,7,-.37,.57,1.36],[1957,-1,29,33,13,.61,.81,1.38],
 [1975,1,22,27,9,.49,.84,1.41],[1996,-1,18,25,8,.54,.86,1.61],
 [2023,-1,34,43,15,-.67,.89,1.45],[2038,1,18,35,11,.67,.91,1.43],
 [2058,1,35,34,13,-.51,.95,1.54],[2074,-1,16,27,8,.46,.68,1.38],
 [2108,-1,29,39,14,-.61,.75,1.29],[2120,1,28,36,15,.71,.95,1.42],
 [2140,1,53,38,18,-.56,.89,1.31],[2157,-1,16,32,10,-.47,.68,1.36],
 [2183,-1,44,39,17,.59,.87,1.43],[2204,1,29,39,17,-.57,.86,1.46],
 [2229,-1,23,31,12,.38,.70,1.21],
 // The till apron opens into broad sward tongues at the foot of the
 // saddle. Higher, freely draining shoulders carry shorter grass.
 [5956,1,24,31,10,-.54,.70,1.24],[5981,1,32,39,16,-.59,.70,1.34],
 [6009,1,17,26,9,.64,.72,1.28],[6040,1,37,33,14,-.62,.81,1.25],
 [5989,-1,31,39,13,.44,.75,1.28],[6027,-1,35,32,15,-.64,.83,1.40],
 [6060,-1,18,26,9,.41,.62,1.23],[6112,-1,25,37,14,-.62,.69,1.14],
 [6287,1,36,36,15,-.57,.66,1.20],[6328,1,18,29,11,.60,.74,1.24],
 [6364,1,35,40,17,-.61,.75,1.28],[6398,1,18,31,9,.38,.63,1.23],
 [6438,-1,24,37,11,-.45,.79,1.26],[6493,-1,31,35,14,.60,.79,1.25],
 [6535,-1,48,38,15,-.57,.80,1.16],[6581,-1,32,39,16,.61,.87,1.37],
 [6602,-1,57,38,17,-.48,.78,1.21],
 [5982,-1,18,25,8,.53,.82,1.31],[6265,-1,30,34,14,-.52,.82,1.26],
 [6292,-1,42,32,13,.49,.90,1.29],[6326,-1,22,27,9,-.38,.82,1.25],
 [6563,-1,19,26,10,.47,.83,1.27],[6592,-1,26,27,10,-.52,.91,1.33],
 [6507,1,27,29,12,-.59,.84,1.25],[6548,1,35,34,15,.62,.89,1.27],
 [6580,1,29,30,12,-.48,.79,1.21],
 // Erosion tongues run across the slope, with foxtail at the wetter
 // mouth of each gully and shortened fescue across the exposed shoulder.
 [6581,-1,23,17,6,-.41,.73,1.30],[6605,-1,42,26,10,.62,.93,1.52],
 [6621,-1,65,36,13,.54,.89,1.36],[6636,-1,46,22,10,-.55,.82,1.42],
 [6647,-1,80,37,15,.69,.84,1.26],[6666,-1,36,29,12,-.38,.86,1.41],
 [6680,-1,69,35,13,.54,.89,1.36],[6701,-1,28,23,9,-.43,.76,1.31],
];

export const pastureFamilies=['pasture-needle','pasture-turf','pasture-foxtail'];
export const pastureHeights={
 'pasture-needle':.68,
 'pasture-turf':.52,
 'pasture-foxtail':.78,
};
const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const clamp=x=>Math.max(0,Math.min(1,x));

// Shade the short growth below the visible colonies with their same wind
// shadows. The terrain sampler uses a local cell lookup at mesh vertices.
export function bayinPastureCoverField(track){
 const cellSize=52,cells=new Map();
 for(const [s,side,offset,length,width,drift,shelter,density=1] of colonyBands){
  const p=track.sample(s),fx=Math.sin(p.yaw),fz=Math.cos(p.yaw);
  const x=p.x+fz*side*(track.width+offset),z=p.z-fx*side*(track.width+offset);
  const extent=Math.hypot(length,width+Math.abs(drift)*length);
  const column={x,z,fx,fz,length,width,drift,shelter,density,phase:s*.047};
  for(let j=Math.floor((z-extent)/cellSize);j<=Math.floor((z+extent)/cellSize);j++){
   for(let i=Math.floor((x-extent)/cellSize);i<=Math.floor((x+extent)/cellSize);i++){
    const key=i+','+j;
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push(column);
   }
  }
 }
 return (x,z,out)=>{
  out.cover=out.shelter=0;
  const bins=cells.get(Math.floor(x/cellSize)+','+Math.floor(z/cellSize));
  if(!bins)return out;
  for(const p of bins){
   const dx=x-p.x,dz=z-p.z,u=dx*p.fx+dz*p.fz;
   const v=dx*p.fz-dz*p.fx-.62*u*p.drift-2.6*Math.sin(.129*u+p.phase);
   const radius=Math.hypot(u/p.length,v/p.width);
   if(radius>=1)continue;
   const crest=.58+.26*Math.cos(.29*u+.57*v+p.phase)+.16*Math.sin(.99*v-.24*u);
   const t=clamp((1-radius)/.72),amount=clamp(t*t*(3-2*t)*crest*(.74+.26*p.density));
   out.cover=Math.max(out.cover,amount);
   out.shelter=Math.max(out.shelter,amount*p.shelter);
  }
  return out;
 };
}

export function bayinPastureCoverSites(track,datum,surface,habitat,low){
 if(track.layout!=='grand'||!habitat?.reaches)return [];
 const random=rng(452194),sites=[],soil={},occupied=new Set();
 for(const [s,side,offset,length,width,drift,shelter,density=1] of colonyBands){
  const core=density>1;
  const sampling=(low?.24:.52)*density;
  const heading=track.sample(s).yaw;
  for(let i=0;i<length*width*sampling;i++){
   const r=Math.sqrt(random()),a=random()*Math.PI*2;
   const u=length*r*Math.cos(a),v=width*r*Math.sin(a);
   const outline=.54+.24*Math.cos(u*.29+v*.57+s*.047)+.17*Math.sin(v*.99-u*.24);
   const across=offset+v+drift*u*.62+2.6*Math.sin(u*.129+s*.071);
   const farFringe=across>(s>=5250?43:51)&&!core;
   const forage=farFringe?.48+.41*(1-r):1.;
   if(random()>(outline-r*.19)*forage*(core?1.33:1.))continue;
   const q=track.sample(s+u);
   const d=side*(track.width+across);
   const x=q.x+Math.cos(q.yaw)*d,z=q.z-Math.sin(q.yaw)*d;
   const clearance=datum.near(x,z).d;
   if(clearance<track.width+5.0)continue;
   const y=surface(x,z);
   if(!Number.isFinite(y))continue;
   const dx=(surface(x+.60,z)-surface(x-.60,z))/1.20;
   const dz=(surface(x,z+.60)-surface(x,z-.60))/1.20;
   const grade=Math.hypot(dx,dz);
   if(grade>.60)continue;
   const field=habitat(x,z,y,clearance,soil);
   if(field.incision>.55||field.sediment>.55&&random()<.76)continue;
   const separation=core?(low?1.0:1.51):(low?.85:1.24);
   const cell=Math.floor(x*separation)+','+Math.floor(z*separation)+Number(core);
   if(occupied.has(cell))continue;
   occupied.add(cell);
   const moist=clamp(shelter*.53+.78*field.damp+.42*field.meadowCover-.65*grade);
   const kind=moist>.47&&random()<.71?'pasture-foxtail':
    moist>.24&&random()<.74?'pasture-turf':'pasture-needle';
   const centre=1-.42*r;
   const shelteredEdge=clearance<track.width+14&&shelter>.62;
   const height=(.64+.44*random()+.29*centre+.17*Number(shelteredEdge)+
    (core?.19*Math.sin(Math.PI*centre):0))*pastureHeights[kind];
   const spread=.78+.50*random()+.25*centre+(core?.11:0);
   sites.push({x,z,y:y-.042-.26*grade*spread,s:s+u,h:height,spread,kind,dx,dz,
    heading:heading+drift*.72+(random()-.5)*4.4,tone:.82+.22*random(),clearance:clearance-track.width});
  }
 }
 return sites;
}
