import {valloneCascine} from './ginestre-vallone-plan.mjs';

// Between the Vallone house bends and the Lastre cut, the hillsides share a
// dry, eroded valley floor. The cultivated sites are kept on their old level.
const valleyRibs=[
 [209,144,250,117,15,5.8,.57],[234,162,277,140,17,5.9,2.44],
 [282,143,328,121,19,8.1,.83],[334,168,376,122,21,8.2,3.27],
 [378,160,429,149,22,8.7,1.56],[412,195,462,168,20,7.9,3.82],
 [390,216,435,192,17,5.1,.16],[344,156,384,139,19,5.9,2.04],
];
// The upper lane follows the shelf between the slate ribs. Fronts face
// south-west across the vineyard. A second, lower row follows the Lastre cut.
const hillStreet=[
 [250,166,6.8,8.6,-2.82,2,'loggia'],[258,166,7.4,8.2,-2.99,3,'loggia'],
 [268,168,7.1,8.7,-2.76,4,'intonaco'],[277,171,6.3,8.1,-2.81,3,'loggia'],
 [288,176,7.4,8.6,-2.67,2,'intonaco'],[298,179,7.7,8.3,-2.58,3,'loggia'],
 [258,154,7.1,7.6,-2.98,3,'intonaco'],[266,155,6.3,8.8,-2.87,4,'loggia'],
 [275,157,7.1,8.2,-2.63,2,'intonaco'],[286,162,6.2,9.5,-2.42,3,'loggia'],
 [268,141,7.5,8.2,-2.8,3,'intonaco'],[277,143,6.3,8.6,-2.9,2,'loggia'],
 [290,144,7.8,8.4,-2.84,3,'intonaco'],[298,146,6.4,8.4,-2.93,2,'cantina'],
 [384,213,7.5,8.6,-1.72,2,'loggia'],[395,215,8,8.5,-1.81,3,'intonaco'],
 [399,225,7.2,8.7,-1.88,3,'loggia'],[406,236,7.3,8.2,-2.07,2,'intonaco'],
 [417,246,7.2,8.7,-2.12,3,'loggia'],[422,258,7.3,8.6,-1.93,4,'intonaco'],
 [429,270,7.2,8.4,-1.88,3,'loggia'],[436,280,7.4,8.7,-2.08,2,'intonaco'],
 [431,291,6.7,7.4,-1.91,2,'cantina'],[423,231,7.4,8.5,-1.83,3,'intonaco'],
];
const valleyWoods=[
 [214,159,29,18,48,'fonti-maquis'],[237,158,14,17,26,'villa-olive'],
 [246,132,32,24,54,'pine'],[313,137,22,26,45,'chestnut'],
 [335,131,41,22,72,'oak'],[394,159,45,17,72,'chestnut'],
 [393,202,48,11,66,'fonti-maquis'],[417,174,45,22,51,'pine'],
 [455,184,53,34,84,'chestnut'],[472,237,43,24,54,'oak'],
 [362,255,17,12,26,'fonti-maquis'],[350,296,22,31,47,'oak'],
 [279,204,43,23,56,'fonti-maquis'],[315,226,26,31,37,'fonti-maquis'],
 [198,154,27,22,42,'villa-pine'],[226,149,27,21,47,'villa-olive'],
 [252,122,34,19,42,'oak'],[310,115,41,22,52,'oak'],
 [363,95,65,39,108,'chestnut'],[417,135,35,31,68,'villa-pine'],
 [394,185,36,24,56,'oak'],[439,218,32,28,53,'oak'],
 [451,264,42,35,65,'chestnut'],[454,300,42,31,53,'pine'],
 [367,213,21,17,33,'fonti-maquis'],[385,233,32,22,44,'fonti-maquis'],
 [409,265,17,23,35,'villa-olive'],[409,290,14,23,36,'fonti-maquis'],
 [179,145,34,23,34,'oak'],[216,128,63,26,47,'chestnut'],[245,131,37,33,45,'pine'],
 [304,114,29,18,24,'villa-pine'],[353,133,38,19,41,'villa-pine'],
 [231,153,18,31,38,'villa-olive'],[237,172,21,14,26,'fonti-maquis'],
 [263,146,37,27,42,'oak'],[290,169,32,18,42,'fonti-maquis'],[295,122,41,26,42,'chestnut'],
 [331,117,36,29,35,'oak'],[369,144,28,31,44,'chestnut'],[416,143,40,27,40,'pine'],
 [415,187,33,21,34,'oak'],[461,168,44,35,44,'chestnut'],[445,208,36,18,39,'fonti-maquis'],
 [203,246,39,22,32,'oak'],[245,254,34,19,32,'chestnut'],[283,258,38,24,35,'villa-olive'],
 [320,271,32,28,48,'fonti-maquis'],[361,220,17,13,25,'villa-olive'],[351,156,32,25,31,'oak'],[370,164,32,23,30,'chestnut'],[376,304,44,28,48,'oak'],[398,336,34,23,41,'chestnut'],
];

const folds=[
 [244,133,67,25,-.66,10.2,4.8],[306,150,76,25,-.49,10.6,6.7],
 [364,140,67,34,-.74,10.8,4.0],[419,175,73,34,-.24,10.9,5.1],
 [446,211,76,28,-.72,10.1,6.1],
].map(([x,z,length,width,az,step,draw])=>({x,z,length,width,c:Math.cos(az),s:Math.sin(az),step,draw}));

function ease(a,b,t){const u=Math.min(1,Math.max(0,(t-a)/(b-a)));return u*u*(3-2*u);}
export function ginestreValleyRise(x,z,distance,width){
 if(x<154||x>507||z<68||z>250||distance<=width+13)return 0;
 const edge=ease(154,190,x)*(1-ease(469,507,x))*ease(68,101,z)*(1-ease(228,250,z));
 // Preserve the older masonry house and approach at the bend above Lastre.
 let reserve=ease(11,26,Math.hypot(x-361,z-219));
 for(const [hx,hz,w,d] of valloneCascine.houses){
  const r=Math.hypot(x-hx,z-hz);
  if(r<13+Math.hypot(w,d))reserve=Math.min(reserve,ease(8,13+Math.hypot(w,d),r));
 }
 if(reserve===0)return 0;
 let h=0;
 for(const stone of folds){
  const dx=x-stone.x,dz=z-stone.z,u=(dx*stone.c+dz*stone.s)/stone.length,v=(-dx*stone.s+dz*stone.c)/stone.width;
  const end=1-ease(.27,1.25,Math.abs(u));
  if(end===0||Math.abs(v)>1.9)continue;
  const ripples=.17*Math.sin(6.1*u+.82)+.10*Math.sin(13.0*u);
  const bed=Math.exp(-5.3*(v-.22+ripples)**2);
  const erosion=Math.exp(-12.9*(v+.49+ripples)**2);
  h+=end*(stone.step*bed-stone.draw*erosion);
 }
 return edge*reserve*ease(width+13,width+41,distance)*Math.max(-6.7,Math.min(13.5,h));
}

// Three lanes occupy the natural fold above the wine press. The field
// retains its broader dip beyond the last cellar, with a drainage notch
// between the hamlet and the next shoulder.
export function seatValloneLanes(x,z,y,d,width){
 if(x<201||x>307||z<115||z>194||d<=width+12)return y;
 const weight=ease(201,245,x)*(1-ease(284,307,x))*ease(115,138,z)*(1-ease(178,194,z))*ease(width+12,width+22,d);
 const crown=171-z+.18*(x-253)+.92*Math.sin(.117*x);
 const ground=30.7+.054*(x-245)+.16*crown+3.7*ease(3,9,crown)+4.86*ease(15,22,crown)+4.4*ease(31,42,crown);
 return y+(ground-y)*weight;
}

export function inValleyWoods(x,z){
 if(x<144||x>497||z<81||z>349)return false;
 return valleyWoods.some(([a,b,w,d,,kind])=>kind!=='fonti-maquis'&&((x-a)/w)**2+((z-b)/d)**2<.57);
}

export const valleyReach={
 id:'fondovalle',name:'Fondo di Vallone',shared:false,bundle:'cala',
 reach:[2700,3040],bounds:[123,534,39,378],houses:hillStreet,
 clearHouses:[...valloneCascine.houses,...hillStreet],
 trails:[[[231,176],[248,173],[259,172],[269,175],[283,178],[303,188],[315,188]],
  [[244,158],[256,159],[272,162],[281,164],[297,169]],
  [[369,211],[388,223],[399,239],[410,249],[414,264],[424,282],[427,301]]],
 walls:[[[217,177],[233,173],[247,172],[257,172],[272,174],[289,183],[301,186]],
  [[243,156],[253,160],[269,162],[280,164],[295,169]],
  [[370,215],[380,221],[392,232],[407,249],[414,262],[418,276],[423,292]]],
 vineyards:[[236,183,3.04,64,6.9,3],[280,182,-2.96,44,6.2,1],
  [382,231,-2.48,47,6.3,3],[408,272,-1.97,59,7.1,3],
  [413,319,-1.47,56,6.3,3],[236,226,.024,79,7.7,3]],
 plantedEdges:[[232,171,6.1,'villa-olive'],[249,181,5.2,'villa-olive'],
  [231,164,5.4,'villa-olive'],[226,156,5.8,'villa-olive'],[223,171,5.3,'villa-olive'],
  [233,179,5.7,'villa-olive'],[241,181,4.3,'villa-olive'],[237,175,8.5,'cypress'],
  [235,175,6.9,'cypress'],[230,169,5.1,'villa-olive'],[226,177,4.3,'villa-olive'],
  [370,201,6.1,'villa-olive'],[374,190,7.8,'villa-pine'],[382,193,7.7,'villa-olive'],
  [354,171,7.6,'villa-pine'],[374,197,5.9,'villa-olive'],[394,179,7.4,'villa-pine'],
  [222,173,5.6,'villa-olive'],[227,162,6.7,'villa-olive'],[230,166,8.3,'villa-pine'],
  [235,163,6.4,'villa-olive'],[241,172,7.6,'cypress'],[240,170,9.1,'cypress'],
  [252,179,4.8,'villa-olive'],[271,183,4.2,'villa-olive'],[275,184,5.4,'villa-olive'],
  [284,185,7.5,'cypress'],[286,185,6.1,'cypress'],[337,236,6.3,'villa-olive'],
  [209,176,9,'cypress'],[211,177,7.5,'cypress'],[239,168,5.4,'villa-olive'],
  [245,165,9.4,'cypress'],[301,161,8.9,'cypress'],[303,160,10.5,'cypress'],
  [307,188,7.7,'cypress'],[387,225,7.7,'cypress'],[389,226,10.3,'cypress'],
  [413,241,8.8,'cypress'],[410,254,5.6,'villa-olive'],[338,245,8.3,'cypress'],[341,247,10.8,'cypress']],
 plots:[],quarry:valleyRibs,woods:valleyWoods,
};
