import {seeded95} from './natural-cuts.mjs';
import {alpineBuildingMaterials,buildAlpineLodge} from './alpine-buildings.mjs';
import {meridianGableGeometry} from './port-buildings.mjs';

const TAU=2*Math.PI;
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
function ramp(a,b,x){const t=clamp((x-a)/(b-a));return t*t*(3-2*t);}
const cirques=[
  // Station, side, distance, longitudinal half length, cross half width,
  // relief, mineral unit. The three arms leave each travelled saddle open.
  [1541,1,63,104,59,12.9,'gneiss'],[1648,-1,63,116,57,9.6,'moraine'],[1807,-1,73,112,67,16.1,'ice'],
  [2491,1,62,144,61,12.6,'moraine'],[2718,-1,66,109,57,13.2,'gneiss'],[2840,-1,78,111,63,10.3,'moraine'],
  [5487,1,67,145,65,15.9,'limestone'],[5638,1,76,105,74,17.1,'ice'],[5808,-1,73,133,67,19.4,'gneiss'],
  [5904,-1,52,98,47,12.5,'moraine'],[5938,-1,91,119,67,12.1,'ice'],
];
const minerals={
  gneiss:{rock:[.47,.51,.52],wash:[.34,.355,.331],fine:[.53,.485,.411],firn:.23},
  limestone:{rock:[.64,.611,.526],wash:[.39,.382,.33],fine:[.59,.531,.433],firn:.07},
  moraine:{rock:[.56,.516,.432],wash:[.38,.351,.302],fine:[.50,.455,.355],firn:.045},
  ice:{rock:[.42,.482,.510],wash:[.32,.347,.344],fine:[.49,.466,.428],firn:.86},
};

function at(track,s,d){
  const p=track.sample(s);
  return [p.x+Math.cos(p.yaw)*d,p.z-Math.sin(p.yaw)*d];
}

function scouredTerrain(T,track,ground,datum,spec,low){
  const [station,side,setback,span,width,relief,unit]=spec,p=track.sample(station),tone=minerals[unit];
  const rows=low?40:70,cross=low?17:34,stride=cross+1;
  const positions=[],colors=[],uvs=[],indices=[],clear=[];
  const sin=Math.sin(p.yaw),cos=Math.cos(p.yaw),phase=station*.0311;
  for(let i=0;i<=rows;i++){
    const u=i/rows,axial=2*u-1,along=span*axial;
    const overlap=Math.sin(Math.PI*u)**1.06;
    const sweep=(1-u)*6.9+7.8*Math.sin(u*4.1+phase)+3.6*Math.sin(u*9.8+phase);
    const bend=.17*Math.sin(phase+u*4.7)+.12*Math.cos(phase+u*12.6);
    for(let j=0;j<=cross;j++){
      const v=j/cross,normal=2*v-1,foot=side*(setback+width*normal+sweep);
      const slip=14.1*Math.sin(v*2.85+phase)+6*Math.sin(v*8.3+phase);
      const x=p.x+sin*(along+slip)+cos*foot,z=p.z+cos*(along+slip)-sin*foot;
      const d=datum.near(x,z).d-track.width;
      const clearRoad=ramp(7.5,23.5,d);
      const transverse=Math.sin(Math.PI*v)**.89;
      const flute=u+.24*v+.063*Math.sin(v*8.7+phase)-.13*v*v;
      const runnelA=Math.exp(-(((flute-.31-bend*.33)/.081)**2));
      const runnelB=.81*Math.exp(-(((flute-.73+bend*.38)/.047)**2));
      const runnel=Math.max(runnelA,runnelB);
      const band=v-.065*Math.sin(u*5.9+phase)-.077*u*u;
      const toe=ramp(.074,.24,band)*(.66-.42*ramp(.32,.54,band));
      const middle=ramp(.42,.57,band)*(.79-.51*ramp(.61,.73,band));
      const crown=ramp(.68,.84,band)*(1-.78*ramp(.875,.995,band));
      const face=.52*toe+.86*middle+.94*crown;
      const gravel=Math.sin(.41*x+.33*z+phase)*Math.cos(.22*x-.54*z)+.37*Math.sin(z*1.82+x*1.67);
      const slab=Math.sin(band*41+3.1*Math.sin(8*u+phase))*Math.cos(12*u+phase);
      const top=overlap*transverse*(1-.91*runnel)*clearRoad;
      const precedingFace=station<1750?ramp(1250,1390,track.project(x,z).s):1;
      const lift=-1.02+top*precedingFace*relief*(.25+face*(1.17+.13*slab)+.056*gravel);
      const y=ground(x,z)+lift;
      positions.push(x,y,z);
      clear.push(d>5.65);
      const damp=ramp(.24,.85,runnel),plane=ramp(.17,.82,face+.18*slab);
      const dirt=clamp(.52+.34*plane-.29*damp+.096*gravel);
      const linger=tone.firn*ramp(.23,.72,v)*ramp(.08,.69,runnel)*ramp(.23,.78,overlap)*
        ramp(.03,.62,.31+.19*gravel+.28*Math.sin(u*13.3+phase));
      const gleam=(.87+.17*dirt)*(1-.20*damp);
      for(let k=0;k<3;k++){
        const mineral=tone.fine[k]*(1-plane)+tone.rock[k]*plane;
        const bed=mineral*(1-damp)+tone.wash[k]*damp;
        colors.push((bed*gleam)*(1-linger)+(.74+.054*k)*linger);
      }
      uvs.push((x*.122+z*.037)+.19*y,(z*.083-x*.021)+.21*y);
    }
  }
  for(let i=0;i<rows;i++)for(let j=0;j<cross;j++){
    const a=i*stride+j,b=a+stride;
    if(!(clear[a]&&clear[a+1]&&clear[b]&&clear[b+1]))continue;
    if(side>0)indices.push(a,b,a+1,a+1,b,b+1);
    else indices.push(a,a+1,b,a+1,b+1,b);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingSphere();
  geometry.userData.alpineReach={station,unit,span,setback};
  return geometry;
}

// Groves are arranged in three depth belts on the lower transects. Loose
// saplings use the forefoot, older spruce grow in the lee, and larch survive
// further up the rock bench. Ravines and the valley opening remain clear.
const forestBelts=[
  [375,-1,105,76,32,44],[560,-1,118,77,34,59],[652,1,83,88,43,41],[815,-1,122,97,48,49],
  [2819,-1,93,99,38,35],[2973,1,99,72,34,42],[3088,1,70,116,44,49],[3226,-1,97,84,44,49],
  [3311,-1,63,56,23,31],[3376,1,91,110,37,45],
  [3508,-1,86,29,14,29],[3568,1,78,49,23,38],[3656,1,91,62,32,44],
  [3740,1,108,32,19,61],[3780,1,90,59,25,56],[3793,-1,94,42,25,38],[3869,-1,86,105,47,55],
  [3953,1,101,53,18,42],[4090,-1,124,34,16,59],[4156,-1,120,58,37,61],[4224,-1,102,92,34,38],
  [4350,-1,94,84,20,36],[4478,1,77,109,35,52],[4669,-1,91,82,30,39],
  [6608,-1,94,105,31,39],[6746,1,107,105,37,41],[6843,1,80,84,38,41],
  [6924,-1,94,49,26,28],[7020,1,110,43,27,49],[7067,1,112,82,38,49],
  [6882,1,73,112,28,37],[6951,1,67,108,36,57],[7052,-1,72,83,26,49],
  [7119,-1,63,81,31,57],[7186,-1,78,79,30,51],[7290,1,74,66,26,51],
  [7133,-1,111,29,15,68],[7160,-1,106,54,22,41],[7283,-1,124,90,52,72],[7360,1,91,61,31,44],
  [7240,1,116,88,44,56],[7461,1,78,99,38,52],[7509,1,92,73,38,48],
  [7456,-1,112,31,17,45],[7553,-1,98,72,42,60],[7627,1,85,84,36,46],
];

// Wooded stream terraces sit below the open snow saddle.
// Each ellipse is an actual protected draw, oriented by its contour.
const lowerMoraineGroves=[
  [-267,519,.66,26,11,58,106],[-244,536,.39,38,12,39,111],[-199,545,.19,21,12,34,114],
  [-64,127,-.62,54,14,64,74],[-46,157,.69,41,19,61,79],[-40,192,.57,53,15,65,96],
  [-48,221,1.86,36,13,58,97],[-41,241,-.22,35,17,73,102],[-18,247,.31,38,14,68,102],
  [-63,263,-.62,54,13,77,103],[-33,266,.22,45,14,66,111],[-17,274,.62,37,14,66,113],
  [-75,284,1.07,49,16,72,106],[-52,299,.46,47,15,60,112],[-74,321,1.42,40,13,58,117],
  [-58,352,1.20,46,17,59,119],[-77,373,.43,45,18,62,125],[-83,388,.62,39,15,52,125],
  [-189,289,-.79,46,17,62,101],[-164,316,.16,49,16,76,103],[-161,343,1.28,43,14,59,104],
  [-199,339,.31,43,20,61,101],[-214,347,1.03,54,16,62,111],[-188,372,-.55,50,17,57,105],
  [-287,514,.57,42,13,47,123],[-264,539,.23,44,14,55,126],[-236,552,.31,51,15,53,130],
  [-70,410,-.19,42,16,49,128],[-40,409,.17,45,15,57,137],[-7,399,-.2,47,13,42,143],
  [34,408,.61,53,17,61,141],[66,417,.61,43,15,48,142],
  [-271,483,.91,30,13,59,115],[-248,533,.57,28,12,63,112],[-221,543,.56,48,13,69,115],
  [-201,498,.36,43,17,49,108],[-306,507,1.63,27,18,30,139],[-199,573,.39,31,16,44,134],
];

const colGroves=[
  [-169,442,.55,59,29,34],[-123,447,-.69,47,26,32],[-281,523,.64,38,18,26],
  [101,615,-.49,50,22,31],[115,669,1.21,57,26,55],[106,708,1.12,63,27,49],
  [131,754,.77,64,24,69],[139,797,1.33,45,20,56],[187,793,-.29,52,24,55],
  [209,823,.39,55,27,51],[243,843,.57,58,32,43],
  [-107,511,-.68,42,20,26,129],[-136,502,.83,44,28,31,130],
  [-39,855,.36,29,19,45,138],[-12,872,.59,31,22,52,141],
  [38,890,.11,58,25,43,141],[81,884,.31,61,29,66,142],
  [130,870,.15,58,22,57,133],[174,872,.93,42,29,41,128],
];

const snowlineGroves=[
  [771,-615,.65,43,18,32,119],[778,-584,.21,50,22,37,111],[778,-545,.17,52,21,33,112],
  [741,-528,-.21,57,19,45,106],[723,-479,1.17,42,17,34,110],[718,-453,.77,45,23,36,103],
  [683,-550,.52,58,24,44,106],[683,-531,-.32,47,15,42,100],[680,-512,-.17,43,21,52,101],
  [662,-485,-.10,41,16,44,98],[619,-473,1.11,46,20,41,96],[557,-493,.75,61,23,50,90],
  [546,-563,1.02,53,20,39,90],[562,-601,.67,56,21,44,86],[579,-635,.55,52,26,49,90],
  [623,-535,-.12,53,18,45,90],[637,-569,-.81,51,16,43,91],[667,-596,.81,46,18,44,91],
  [684,-636,-.27,41,21,41,94],[707,-651,.54,47,25,47,92],[704,-689,.39,49,17,42,89],
  [718,-725,1.37,51,20,43,89],[740,-758,.17,44,25,36,85],
  [781,-661,.63,38,12,37,119],[774,-647,-.42,32,14,42,118],[753,-597,1.33,37,15,48,107],
  [729,-474,.75,30,14,48,112],[719,-458,.94,31,14,40,113],[702,-435,.55,27,12,38,112],
  [692,-674,1.23,33,13,51,94],[698,-710,1.45,38,16,49,91],[707,-737,.72,31,14,38,89],
];

const lastValleyGroves=[
  [-126,-222,.27,42,18,49,43],[-163,-226,-.28,52,15,52,38],[-196,-226,-.17,44,17,53,48],
  [-221,-209,1.17,43,15,49,56],[-257,-143,1.05,51,20,54,58],[-294,-133,.7,49,21,53,52],
  [-233,-417,.33,56,19,54,35],[-253,-413,.61,64,20,48,44],[-280,-393,.59,53,15,54,32],
  [-307,-381,.42,59,19,59,32],[-332,-359,.61,51,17,51,39],[-320,-334,1.04,56,17,65,42],
  [-347,-305,1.27,48,17,54,39],[-350,-273,1.54,54,19,57,36],[-366,-244,1.05,55,19,63,39],
  [-389,-213,1.22,61,19,72,43],[-420,-265,.92,61,21,61,39],[-464,-222,.94,58,17,51,47],
  [-329,-426,.44,56,17,50,40],[-361,-419,1.31,64,19,50,35],[-400,-428,-.53,63,19,56,39],
  [-434,-455,1.05,51,22,52,36],[-468,-497,.91,78,18,48,37],[-505,-530,.79,54,22,49,35],
  [-401,-261,1.19,63,17,59,50],[-402,-224,1.33,59,23,64,57],
  [-431,-234,1.1,57,14,53,53],[-444,-194,1.53,56,20,53,55],
  [-467,-202,.93,61,18,55,57],[-494,-170,.9,59,15,53,60],
  [-496,-233,1.23,52,18,51,54],[-512,-266,.72,49,20,53,50],
  [-490,-414,-.99,54,16,41,42],[-512,-388,-.27,69,17,49,46],[-518,-344,.79,63,21,50,51],
];

const returnMoraines=[
  // The new lower terrace can carry a second line of trees below the
  // incised wall. Three gaps leave the gravel tongues visible from the road.
  [195,-658,-.24,41,14,23,32],[145,-643,.18,36,15,33,32],[117,-651,-.21,35,13,23,31],
  [74,-658,-.16,24,11,29,26],[47,-643,-.61,21,12,22,26],[-6,-632,-.41,36,15,35,28],
  [-32,-603,-.54,31,16,29,23],[-48,-570,.96,29,15,27,26],[-53,-530,1.43,43,19,24,28],
  [194,-718,-.34,69,19,56,52],[155,-708,-.16,45,22,53,57],[126,-700,-.36,57,21,51,59],
  [91,-693,-.36,49,15,53,61],[59,-687,-.29,52,21,57,50],[25,-678,-.42,52,15,59,44],
  [-15,-667,-.51,46,19,47,44],[-34,-649,-.68,51,24,53,46],[-67,-615,-.78,49,22,54,41],
  [-108,-574,-.89,60,19,50,43],[-109,-550,-.21,50,20,50,39],[-101,-526,1.01,52,16,51,44],
  [-123,-502,1.32,56,24,57,41],[-133,-473,1.21,55,20,49,39],[-108,-435,.48,47,23,48,40],
  [-75,-417,.52,43,19,40,39],[-60,-382,.42,50,21,44,43],
  [139,-650,-.06,31,15,44,31],[94,-643,.22,30,13,62,28],[61,-638,-.28,23,11,41,24],
  [132,-685,.71,31,23,48,48],[56,-665,.37,25,15,46,39],[-2,-659,.14,36,18,57,56],
  [24,-537,-1.2,28,10,32,18],[52,-561,-.45,24,11,24,20],[87,-578,.21,25,13,31,18],
  [143,-568,.21,28,9,23,18],[170,-565,-.01,31,9,32,21],
];

const refugeGroves=[
  [702,219,-.59,48,16,39,75],[665,175,1.15,56,19,45,90],[616,164,.69,50,20,33,98],
  [692,118,-.41,46,16,37,88],[751,131,.19,51,18,40,88],[809,133,.37,48,21,34,77],
  [902,109,-.31,42,18,41,95],[977,57,1.3,57,27,42,102],[972,-24,1.05,38,21,30,112],
  [854,-22,.18,38,15,37,116],[911,-87,.41,49,20,40,127],[823,-121,.08,41,14,31,128],
  [652,-83,1.35,49,23,44,131],[708,-158,.55,35,20,28,129],[748,-154,.18,44,17,36,128],
];

// Successive shelf fingers run off the downhill cut. Crowns gather in
// sunny lateral drainage pockets; the highest glacial slots stay open.
const woodlineGroves=[
  [159,704,1.14,53,28,44,106],[191,645,1.29,61,23,47,105],[218,563,1.21,50,26,47,101],
  [282,505,.55,61,23,72,105],[340,493,.52,57,22,52,101],[389,471,1.14,47,27,57,103],
  [379,431,1.57,46,16,52,96],[333,426,.31,55,17,48,101],[281,417,.16,59,21,59,112],
  [217,401,1.01,47,25,49,104],[198,339,1.61,47,19,41,113],[214,299,.80,44,19,49,105],
  [268,228,-.19,44,17,46,114],[317,219,.39,46,27,65,104],[363,216,.52,59,23,63,108],
  [384,252,-.22,47,19,49,103],[435,221,-.17,63,20,59,105],[503,193,.30,59,27,57,102],
  [515,238,.23,51,18,55,103],[573,226,.71,51,20,49,97],[621,266,1.20,54,24,62,90],
  [657,336,1.26,55,14,40,67],[682,374,.59,60,23,67,63],[739,377,-.39,49,25,56,65],
  [791,349,-.83,59,18,43,65],[803,299,-1.14,59,20,55,66],[696,512,-.31,61,25,52,87],
  [759,500,-.26,51,22,60,87],[809,467,-.26,42,22,52,86],[859,448,-.49,51,23,57,87],
  [905,416,-1.02,68,22,61,82],[934,382,-1.32,55,22,53,74],[946,333,1.21,55,25,61,74],
  [923,299,.77,58,23,60,82],[895,239,.97,49,25,53,84],
  [348,256,.32,34,11,42,94],[368,242,.75,39,16,48,96],[621,256,.82,34,16,48,78],
];


// These stands occupy the protected foot of the main spur and successive
// benches down-valley. The broad rock scar and active gravel bars stay open.
const outwashGroves=[
  [383,802,-1.17,58,20,85,61],[395,771,-.49,58,23,90,45],[421,745,-.12,48,17,81,40],
  [457,701,.39,59,22,68,33],[501,695,.57,57,18,71,30],[550,647,-.30,58,18,85,39],
  [592,626,-.29,68,18,72,42],[616,575,-.61,52,14,76,52],[602,535,-1.12,48,24,61,55],
  [646,501,-.42,44,21,64,56],
  [646,562,.78,51,19,41,61],[677,587,.64,61,25,56,58],[708,609,.37,55,19,44,57],
  [712,662,.96,57,18,36,47],[746,682,1.03,64,19,54,46],[783,712,1.27,54,17,45,48],
  [869,719,.82,61,21,43,72],[910,754,.40,53,19,38,69],[963,813,.28,54,20,45,59],
  [1018,811,.27,73,19,53,56],[1062,794,-.32,67,25,48,58],[1116,735,-.68,61,22,51,59],
  [1108,635,-1.37,64,21,43,73],[1111,574,-.71,64,24,56,69],[1151,533,-.57,52,17,47,59],
  [1185,467,-.86,49,20,30,62],[1214,425,-.49,63,16,55,55],[1281,372,-.27,59,20,40,61],
  [947,227,.32,38,15,55,68],[981,241,.29,48,14,60,62],[1006,242,-.17,34,13,56,65],
  [1055,233,.15,41,17,50,76],[1090,248,.34,59,20,63,65],[1135,269,.45,43,12,45,58],
  [1036,267,1.37,51,17,42,92],[1081,335,1.28,57,21,40,72],[1123,380,.91,58,24,37,70],
];

// At the shorter pass the same woodland follows a different watershed.
// The gallery, avalanche apron and lift stations retain a clear uphill side.
const classicBelts=[
  [91,-1,86,61,29,33],[132,1,105,59,25,44],[224,-1,62,64,28,27],
  [314,1,86,45,16,43],[337,-1,47,81,24,34],[480,-1,58,83,24,36],
  [565,1,61,67,21,33],[672,-1,82,53,21,58],[745,1,74,53,25,42],
  [792,-1,95,65,28,50],[884,-1,92,46,33,33],[955,1,74,64,28,42],
  [1047,-1,68,59,19,39],[1104,1,83,45,22,40],[1187,1,89,68,31,56],
  [1204,-1,71,54,27,44],[1283,-1,65,77,38,61],[1334,1,103,59,36,48],
  [1401,-1,96,46,35,52],[1448,1,70,68,37,42],[1510,1,77,44,14,53],
  [1630,-1,88,66,33,36],[1704,1,82,109,29,48],[1837,-1,91,114,24,40],
  [1923,1,80,89,36,34],[1989,-1,90,79,37,41],[2094,1,77,83,36,38],
  [2184,-1,63,77,25,36],[2271,1,49,64,24,39],
];

// Test the upslope edge of a crown, not just its centre. Low branches
// need flatter seed beds than mature trees with a clear trunk.
export function crownFits(ground,x,z,height,radius,young){
  const floor=ground(x,z),reach=Math.max(.45,radius*.78);
  const rise=Math.min(reach*(young?.46:.79),height*(young?.127:.225));
  for(let i=0;i<8;i++){
    const angle=i*Math.PI*.25;
    if(ground(x+Math.cos(angle)*reach,z+Math.sin(angle)*reach)-floor>rise)return false;
  }
  return true;
}

export function planAlpineForestBelts(track,ground,datum,landmarks,low){
  const classic=track.layout!=='grand';
  const sites=[],occupied=Object.values(landmarks),bins=new Map();
  if(classic)for(const [fraction,offset] of [[.742,22],[.764,22],[.801,24],[.853,20]]){
    const [x,z]=at(track,track.length*fraction,offset);
    occupied.push({x,z,radius:7.1});
  }
  const cell=7;
  function reserve(x,z,gap){
    const a=Math.floor(x/cell),b=Math.floor(z/cell),key=a+':'+b;
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      if(bins.get((a+i)+':'+(b+j))?.some(p=>Math.hypot(x-p.x,z-p.z)<gap))return false;
    }
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push({x,z});
    return true;
  }
  for(const [station,side,span,setback,depth,budget] of (classic?classicBelts:forestBelts)){
    const rng=seeded95(station*7897),scale=low?.40:1;
    for(let i=0;i<budget*2;i++){
      const u=rng()+rng()-1,v=rng()+rng()-1,age=rng(),select=rng(),yaw=rng()*TAU,survival=rng();
      const seam=Math.abs(Math.sin(u*6.3+station*.063));
      const axial=station+u*span,across=side*(setback+depth*v+seam*9.6);
      if(survival>scale*(.48+.52*seam)||axial>7720)continue;
      const [x,z]=at(track,axial,across),y=ground(x,z);
      if(y>103||y< -11||datum.near(x,z).d<track.width+12.5||occupied.some(q=>Math.hypot(x-q.x,z-q.z)<(q.radius||5)+9))continue;
      const dx=(ground(x+1,z)-ground(x-1,z))*.5,dz=(ground(x,z+1)-ground(x,z-1))*.5;
      const grade=Math.hypot(dx,dz);
      const channel=(ground(x-3.6,z)+ground(x+3.6,z)+ground(x,z-3.6)+ground(x,z+3.6))*.25-y;
      if(grade>.92||channel>1.04||channel< -1.18)continue;
      const exposed=ramp(38,93,y)*.69+ramp(.45,.87,grade)*.28;
      const moisture=ramp(-.3,.8,channel)*(1-.65*ramp(.31,.83,grade));
      const establishment=ramp(18,85,Math.abs(across));
      const young=age<.18+exposed*.23||establishment<.15;
      const kind=young?'juvenile':select<.32+exposed*.44-moisture*.16?'larch':'spruce';
      const height=(young?2.1+4.18*age:7.1+8.4*age+1.9*moisture)*(1-.54*exposed);
      const variation=exposed>.6&&select>.38?2:Math.floor(select*99)%3;
      if(!reserve(x,z,young?3.6:4.95+.48*height/5))continue;
      sites.push({station:axial,x,y:y-.09-.15*grade,z,kind,variation,
        yaw,height,vigor:.79+.23*seam+.18*select,color:exposed});
    }
  }
  if(classic)return sites;
  const shelterRanges=[[colGroves,1415,2680],[refugeGroves,4470,5510],[woodlineGroves,2795,4427],[snowlineGroves,6160,6780,'spruce'],[outwashGroves,2645,4427,'spruce',true],[lowerMoraineGroves,590,1430,'spruce',false,true],[returnMoraines,7260,7870,'spruce',false,false,true],[lastValleyGroves,8000,8510,'spruce',true]];
  for(const [groves,start,end,mature='fir',outwash=false,lowerMoraine=false,returnMoraine=false] of shelterRanges)for(const [cx,cz,angle,span,depth,budget,ceiling=119] of groves){
    const rand=seeded95(72513+cx*41+cz*83),u=Math.cos(angle),v=Math.sin(angle);
    const lastValley=groves===lastValleyGroves;
    for(let i=0;i<budget;i++){
      const a=rand()+rand()-1,b=rand()+rand()-1,phase=rand(),age=rand(),yaw=rand()*TAU,keep=rand();
      const density=returnMoraine?.31:outwash?.37:lowerMoraine?.43:.52;
      if(low&&keep>density)continue;
      const x=cx+u*span*a-v*depth*b,z=cz+v*span*a+u*depth*b;
      const d=datum.near(x,z).d,y=ground(x,z);
      if(y<(lastValley?5:outwash?12:returnMoraine?8:18)||y>ceiling||d<track.width+(outwash?46:18)||occupied.some(q=>Math.hypot(x-q.x,z-q.z)<(q.radius||5)+14))continue;
      const dx=(ground(x+1.35,z)-ground(x-1.35,z))/2.7,dz=(ground(x,z+1.35)-ground(x,z-1.35))/2.7;
      const grade=Math.hypot(dx,dz);
      if(lowerMoraine&&keep>.80)continue;
      const drainage=(ground(x-4,z)+ground(x+4,z)+ground(x,z-4)+ground(x,z+4))*.25-y;
      if(grade>(mature==='spruce'?.81:.70)||drainage>1.02||drainage<-.99)continue;
      const station=track.project(x,z).s;
      if(station<start||station>end)continue;
      const exposure=ramp(67,115,y)*(.58+.42*ramp(.11,.61,grade));
      const wind=ramp(.52,.91,exposure),shelteredScrub=ramp(108,143,y);
      const young=age<.20+.28*wind+.15*shelteredScrub||wind>.62&&phase>.63;
      const kind=young?'juvenile':phase<.22+.34*exposure?'larch':phase>.86?'fir':mature;
      const height=young?1.07+3.22*age:(6.15+10.1*age)*(1-.37*exposure-.34*shelteredScrub);
      if(!reserve(x,z,young?2.9:4.22+height*.139))continue;
      sites.push({station,x,y:y-.10-grade*.14,z,kind,variation:Math.floor(phase*93)%3,yaw,height,shadeEligible:!outwash,outwash,lowerMoraine,returnMoraine,lastValley,
        vigor:.88+.27*phase+.12*age,color:exposure});
    }
  }
  return sites.filter(({x,z,height,kind})=>{
    const young=kind==='juvenile';
    return crownFits(ground,x,z,height,height*(young?.35:.25),young);
  });
}

function refugeTerrace(T,shelf,{track,ground,datum,material,low}){
  const group=new T.Group();group.name='Haut du Col / refuge and maintenance terraces';shelf.add(group);
  const mats=alpineBuildingMaterials(T),gable=meridianGableGeometry(T),box=new T.BoxGeometry(),batches=new Map();
  const frame=new T.Object3D(),tint=new T.Color();
  const local=(o,a,b,c)=>[
    o[0]+Math.cos(o[3])*a+Math.sin(o[3])*c,o[1]+b,o[2]-Math.sin(o[3])*a+Math.cos(o[3])*c,
  ];
  function inst(_name,form,mat,x,y,z,sx,sy,sz,rot,color,pitch=0,roll=0){
    const geometry=form==='gable'?gable:box,key=mat.uuid+':'+form;
    if(!batches.has(key))batches.set(key,{geometry,mat,items:[]});
    frame.position.set(x,y,z);frame.rotation.set(pitch,rot,roll,'YXZ');frame.scale.set(sx,sy,sz);frame.updateMatrix();
    batches.get(key).items.push([frame.matrix.clone(),tint.setHex(color).clone()]);
  }
  const block=(name,mat,o,x,y,z,sx,sy,sz,color)=>inst(name,'box',mat,...local(o,x,y,z),sx,sy,sz,o[3],color);
  const placement={local,block,inst,ground},props=[];
  const lots=[
    [4834,25,9.4,16.7,4.65,1.24,0x997a5c,0x5e6c69,'refuge'],
    [4850,43,7.7,12.0,3.55,.83,0x9e9282,0x626b71,'byre'],
    [4804,45,7.0,10.2,4.05,.97,0x886849,0x575a5c,'chalet'],
  ];
  for(const [s,d,w,length,h,turn,bodyColor,roofColor,kind] of lots){
    const p=track.sample(s),angle=p.yaw+turn;
    const candidates=[[0,0],[0,5],[-5,3],[7,4],[-8,7],[6,10]];
    for(const [shift,farther] of candidates){
      const [x,z]=at(track,s+shift,d+farther),origin=[x,ground(x,z),z,angle];
      const feet=[];
      for(const u of [-w*.57,0,w*.57])for(const v of [-length*.58,0,length*.58]){
        const [x,,z]=local(origin,u,0,v);
        feet.push({y:ground(x,z),d:datum.near(x,z).d});
      }
      if(feet.some(q=>q.d<track.width+8.9)||Math.max(...feet.map(q=>q.y))-Math.min(...feet.map(q=>q.y))>5.2)continue;
      props.push({s:s+shift,d:d+farther,origin,w,length,h,kind,...buildAlpineLodge(placement,mats,
        {origin,w,d:length,h,bodyColor,roofColor,kind,downslopeAccess:true})});
      break;
    }
  }
  if(!props.length)return group;
  group.userData.alpineRefugeLots=props;

  // A softly graded gravel terrace along the contour ties the separate
  // drystone footings to the existing maintenance access outside the rail.
  const positions=[],indices=[],colors=[],uv=[],allow=[];
  const count=low?34:69;
  for(let i=0;i<=count;i++){
    const t=i/count,s=4781+t*120;
    const g=prop=>Math.exp(-(((s-prop.s)/12.5)**2));
    const d=22+4.2*Math.sin(t*2.9)+Math.max(0,...props.map(prop=>g(prop)*Math.max(0,prop.d-29)));
    const bay=.63+.45*Math.sin(t*10.7)**2+Math.max(0,...props.map(prop=>g(prop)*2.4));
    for(const v of [-1.2,-.71,0,.55,1.13]){
      const [x,z]=at(track,s,d+v*bay);
      positions.push(x,ground(x,z)+(1-Math.abs(v))*.16-.023,z);
      const grain=.78+.17*Math.cos(s*.39+v*2.4)+.14*Math.sin(z*.43+x*.17);
      colors.push(.59*grain,.561*grain,.506*grain);uv.push(x*.43,z*.43);
      allow.push(datum.near(x,z).d>track.width+8.9);
    }
  }
  for(let i=0;i<count;i++)for(let j=0;j<4;j++){
    const a=i*5+j,b=a+5;
    if(allow[a]&&allow[b]&&allow[a+1]&&allow[b+1])indices.push(a,b,a+1,a+1,b,b+1);
  }
  const gravel=new T.BufferGeometry();
  gravel.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  gravel.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  gravel.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  gravel.setIndex(indices);gravel.computeVertexNormals();
  const trail=new T.Mesh(gravel,material);trail.name='Refuge / contour gravel access';trail.receiveShadow=true;group.add(trail);

  for(const [from,to,offset] of [[4802,4824,18.5],[4840,4871,20.2],[4880,4892,21.4]]){
    for(let s=from;s<to;s+=1.4){
      const p=track.sample(s),[x,z]=at(track,s,offset+.32*Math.sin(s*.26));
      if(datum.near(x,z).d<track.width+8.9)continue;
      const h=.45+.29*Math.sin((s-from)/(to-from)*Math.PI);
      inst('Drystone retaining trace','box',mats.stone,x,ground(x,z)+h*.17,z,.58,h,1.43,p.yaw,
        s%2<1?0xa29b8a:0x8b8b7c,0,(s%1-.5)*.13);
    }
  }
  for(const {geometry,mat,items} of batches.values()){
    const mesh=new T.InstancedMesh(geometry,mat,items.length);
    mesh.name='Refuge / stone and timber buildings';mesh.receiveShadow=true;mesh.castShadow=!low;
    items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
    mesh.computeBoundingSphere();group.add(mesh);
  }
  return group;
}

export function installAlpineReach(T,parent,{track,ground,datum,low,legacyGround=true}){
  const shelf=new T.Group();shelf.name='Alpine traverse / successive moraines and melt gullies';parent.add(shelf);
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.94,envMapIntensity:.42});
  const forms=[];
  function addLegacyGround(){
    if(forms.length)return;
    for(const spec of cirques){
      const geo=scouredTerrain(T,track,ground,datum,spec,low),mesh=new T.Mesh(geo,material);
      mesh.name='Alpine '+spec[6]+' / plucked terraces and runoff';
      mesh.receiveShadow=true;
      shelf.add(mesh);forms.push(mesh);
    }
  }
  if(legacyGround)addLegacyGround();
  const hamlet=refugeTerrace(T,shelf,{track,ground,datum,material,low});
  const refuge=track.sample(4840);
  return {group:shelf,material,addLegacyGround,update(camera){
    for(const o of forms){
      const {center,radius}=o.geometry.boundingSphere;
      o.visible=Math.hypot(center.x-camera.position.x,center.z-camera.position.z)<radius+(low?250:410);
    }
    hamlet.visible=Math.hypot(refuge.x-camera.position.x,refuge.z-camera.position.z)<(low?298:475);
  }};
}
