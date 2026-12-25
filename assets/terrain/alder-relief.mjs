function blend(a,b,x){
 const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
 return t*t*(3-2*t);
}

// Two headwater swales on the slope above the north switchback. Their
// upper catchments taper before the crest and join on the wider lower fan.
function northSwales(x,z){
 if(z<482||z>769||x< -135||x>109)return 0;
 const d=z-518;
 const head=-44+d*.39+7*Math.sin(d*.024);
 const trunk=x-head;
 const source=blend(482,538,z)*(1-blend(720,769,z));
 const narrow=12+4*(1-blend(538,718,z));
 const lower=1-blend(narrow*.24,narrow*1.48,Math.abs(trunk));
 const hollow=1-blend(3.4,14.4,Math.abs(trunk-(21+.16*d)));
 const branches=blend(550,610,z)*(1-blend(684,732,z));
 const shoulder=blend(narrow*.40,narrow*1.36,Math.abs(trunk))*(1-blend(narrow*1.52,narrow*2.67,Math.abs(trunk)));
 return (-4.45*lower+1.36*shoulder)*source-2.75*hollow*branches;
}

// Old glacial till is cut by two tributaries. A broad low fan closes the
// incision downslope while the uncovered crest and its east spur stay
// irregular. Dimensions account for Forest's 9–12 m terrain lattice.
function tillBench(x,z){
 if(x< -95||x>407||z<390||z>690)return 0;
 const rise=z-390;
 const main=x-(175+.17*rise+17*Math.sin(rise*.021));
 const join=x-(103+.41*rise+9*Math.sin(rise*.028));
 const active=blend(24,95,rise)*(1-blend(212,300,rise));
 const channel=1-blend(8,36,Math.abs(main));
 const tributary=(1-blend(5,28,Math.abs(join)))*blend(82,137,rise)*(1-blend(205,275,rise));
 const bank=blend(19,38,main)*(1-blend(56,95,main));
 const fan=(1-blend(18,85,Math.abs(main+13)))*blend(0,40,rise)*(1-blend(43,93,rise));
 return active*(5.1*bank-11.1*channel)-5.8*tributary+3.2*fan;
}

export function alderHillsideRelief(x,z){
 return northSwales(x,z)+tillBench(x,z)+outwashShoulders(x,z)+rawDraw(x,z,drawSample).relief;
}

// Eroded draws descend independently from the divide before meeting the
// flattened glacial benches. Each channel tapers at its crest and widens
// into an apron downslope. Dimensions are metres in the original terrain.
const headwalls=[
 // Lower end x/z, head x/z, half width, downcut, bend
 [-3,493,63,676,20,10.6,17],
 [31,518,150,691,18,11.9,-18],
 [160,521,252,754,24,13.6,17],
 [231,577,329,822,25,16.4,-24],
 [345,552,496,792,26,15.0,21],
 [304,340,440,481,19,9.0,15],
 [393,340,520,512,25,13.5,-18],
 // Wide upland cuts visible across the newer north and south switchbacks.
 [-253,513,-137,443,17,8.0,14],
 [-233,568,-119,661,19,8.8,-16],
 [381,654,615,915,35,22.3,-41],
 [539,691,844,936,43,22.6,44],
 [650,553,995,697,37,17.5,-35],
 [346,139,563,355,30,15.4,-23],
 [429,295,648,526,33,17.6,25],
 [518,-17,852,199,41,20.4,-35],
 [661,-415,1017,-131,48,23.1,47],
 [803,251,1082,479,42,19.8,31],
 [895,-737,1446,-477,54,27.1,-48],
 [1124,-274,1603,-95,53,21.3,46],
 [770,-450,953,-663,24,14.6,24],
 [851,-524,1067,-839,37,19.0,-41],
 [524,-638,768,-924,30,17.0,32],
 [211,-807,316,-1122,38,19.7,-38],
 [-64,-673,102,-1031,33,18.8,32],
];
const draws=headwalls.map(([x,z,endX,endZ,w,depth,bend])=>{
 const span=Math.hypot(endX-x,endZ-z);
 return {x,z,tx:(endX-x)/span,tz:(endZ-z)/span,span,w,depth,bend,
  minX:Math.min(x,endX)-w*3.6,maxX:Math.max(x,endX)+w*3.6,
  minZ:Math.min(z,endZ)-w*3.6,maxZ:Math.max(z,endZ)+w*3.6};
});
function rawDraw(x,z,out){
 out.relief=0;
 out.bank=0;
 out.toe=0;
 out.moist=0;
 for(const q of draws){
  if(x<q.minX||x>q.maxX||z<q.minZ||z>q.maxZ)continue;
  const dx=x-q.x,dz=z-q.z,along=(dx*q.tx+dz*q.tz)/q.span;
  if(along<-.16||along>1.14)continue;
  const cross=(dx*q.tz-dz*q.tx-q.bend*Math.sin(along*3.7+.15))/q.w;
  const incise=blend(-.025,.23,along)*(1-blend(.68,1.14,along));
  if(Math.abs(cross)>2.64||incise<.001)continue;
  const taper=.52+.54*(1-along);
  const edges=1-blend(.17,1.07,Math.abs(cross)/taper);
  const joint=cross-(.82-.36*along+.38*Math.sin(along*6.1));
  const branch=(1-blend(.08,.57,Math.abs(joint)))*blend(.31,.48,along)*(1-blend(.74,1.09,along));
  const cut=edges*incise;
  const bank=blend(.71,1.16,cross)*(1-blend(1.32,2.42,cross))*incise;
  const toe=blend(-.12,.075,along)*(1-blend(.18,.43,along))*(1-blend(.54,1.69,Math.abs(cross)));
  const jointLift=.55+.45*Math.sin(along*22.1+cross*1.17)**2;
  out.relief+=q.depth*(-cut-.35*branch+.40*bank*jointLift+.29*toe);
  out.bank=Math.max(out.bank,bank*jointLift);
  out.toe=Math.max(out.toe,toe);
  out.moist=Math.max(out.moist,cut+.35*branch);
 }
 return out;
}
const drawSample={};
export function alderDrainageAt(x,z,out={}){
 return rawDraw(x,z,out);
}

const shoulders=[
 // Rounded glacial deposits below the intact watershed crests.
 [481,86,174,101,-.57,14.8],
 [542,218,185,116,-.30,17.0],
 [605,415,149,112,.59,12.8],
 [691,-178,180,94,.61,16.9],
 [863,-378,211,113,-.26,19.0],
 [1051,-697,238,161,.48,19.4],
 [1227,-314,242,148,.38,20.7],
];
const deposits=shoulders.map(([cx,cz,w,l,a,h])=>({cx,cz,w,l,c:Math.cos(a),s:Math.sin(a),h}));
function outwashShoulders(x,z){
 if(x<286||x>1505||Math.abs(z)>975)return 0;
 let lift=0;
 for(const {cx,cz,w,l,c,s,h} of deposits){
  const dx=x-cx,dz=z-cz;
  if(Math.abs(dx)>w*1.23||Math.abs(dz)>w*1.23)continue;
  const a=(dx*c+dz*s)/w,b=(dz*c-dx*s)/l;
  const crest=1-blend(.13,1.13,Math.hypot(a,b));
  const fold=.84+.16*Math.cos(a*8.4+b*4.3+.53);
  lift=Math.max(lift,h*crest*fold);
 }
 return lift;
}
