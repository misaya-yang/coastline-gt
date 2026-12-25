import {valloneCascine} from './ginestre-vallone-plan.mjs';

// Between the Vallone house bends and the Lastre cut, the hillsides share a
// dry, eroded valley floor. The cultivated sites are kept on their old level.
const valleyRibs=[
 [209,144,250,117,15,5.8,.57],[234,162,277,140,17,5.9,2.44],
 [282,143,328,121,19,8.1,.83],[334,168,376,122,21,8.2,3.27],
 [378,160,429,149,22,8.7,1.56],[412,195,462,168,20,7.9,3.82],
 [390,216,435,192,17,5.1,.16],[344,156,384,139,19,5.9,2.04],
];
const valleyWoods=[
 [179,145,34,23,34,'oak'],[216,128,63,26,47,'chestnut'],[245,131,37,33,45,'pine'],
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

export function inValleyWoods(x,z){
 if(x<144||x>497||z<81||z>349)return false;
 return valleyWoods.some(([a,b,w,d,,kind])=>kind!=='fonti-maquis'&&((x-a)/w)**2+((z-b)/d)**2<.57);
}

export const valleyReach={
 id:'fondovalle',name:'Fondo di Vallone',shared:false,bundle:'cala',
 reach:[2700,3040],bounds:[123,534,39,378],houses:[],clearHouses:valloneCascine.houses,
 plots:[],quarry:valleyRibs,woods:valleyWoods,
};
