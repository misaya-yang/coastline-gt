// The saddle lies between Costa Alta and the descent to Cala di Calaforte.
// Broken beds and working orchard plots frame an open view across the bay.
export const sellaReach={
 id:'sella',name:'Sella del Belvedere',shared:false,bundle:'cala',reach:[1920,2300],bounds:[-127,352,452,784],
 houses:[],
 plots:[
  [276,703,-.12,46,8.8,3,75.8,1.53,'orchard'],
  [245,692,-1.95,42,7.2,2,73.3,1.15,'orchard'],
  [242,562,1.27,37,7.5,2,65.8,1.16,'orchard'],
  [158,601,-2.30,49,8.0,3,57.2,2.40,'orchard'],
  [93,639,2.98,49,8.5,2,47.5,2.25,'vine'],
  [79,649,2.58,37,7.2,2,47.0,1.43,'orchard'],
 ],
 woods:[
  [312,738,24,24,25,'oak'],[276,727,22,18,24,'villa-olive'],[242,707,38,24,34,'chestnut'],
  [255,650,25,19,43,'fonti-maquis'],[287,620,23,24,29,'oak'],[261,612,35,25,31,'villa-olive'],
  [234,683,24,21,35,'fonti-maquis'],[193,690,35,28,38,'oak'],[188,650,24,23,38,'fonti-maquis'],
  [272,560,26,27,33,'chestnut'],[233,532,27,18,25,'pine'],[257,516,30,25,33,'oak'],
  [188,509,38,24,25,'villa-olive'],[158,620,23,19,22,'villa-olive'],[141,659,53,27,38,'oak'],
  [121,607,29,19,35,'fonti-maquis'],[112,651,26,25,36,'chestnut'],[76,674,34,28,42,'pine'],
  [74,632,31,16,44,'fonti-maquis'],[20,653,29,23,41,'fonti-maquis'],[-5,633,23,21,20,'pine'],
  [39,545,23,15,32,'fonti-maquis'],[-23,567,38,22,39,'oak'],
  [252,692,15,13,24,'villa-olive'],[229,699,24,19,29,'oak'],[204,658,25,17,25,'villa-olive'],
  [88,653,20,14,31,'oak'],[62,659,23,16,31,'fonti-maquis'],[40,657,24,18,22,'chestnut'],
 ],
 trails:[[[302,723],[290,718],[277,713],[260,708],[245,707]],
  [[279,627],[268,618],[255,612],[241,607],[235,598]],
  [[215,534],[226,541],[244,541],[253,548],[261,562]],
  [[175,607],[159,611],[147,615],[136,623],[124,627]],
  [[94,640],[82,641],[71,644],[65,649],[52,650]]],
 walls:[[[298,708],[288,705],[273,705],[264,705]],
  [[268,688],[261,685],[251,684],[240,688],[226,690]],
  [[248,553],[243,558],[242,565],[239,571]],
  [[173,604],[164,602],[157,606],[147,610],[141,615]],
  [[97,632],[86,633],[78,635],[71,637]],
  [[95,651],[87,656],[79,656],[74,657],[65,660]]],
 quarry:[
  [232,683,255,707,11,5.0,1.26],[261,561,284,533,12,4.2,2.42],
  [217,514,243,536,15,4.7,1.64],[136,638,151,610,14,4.8,3.84],
  [91,657,118,631,16,5.3,1.32],[57,657,78,640,14,4.1,.69],
  [9,643,34,650,14,5.0,4.14],[-31,656,-5,642,17,5.3,4.67],
 ],
};

const ridges=[
 [270,703,58,25,.24,4.8,2.8],[263,555,55,32,-.76,5.6,3.3],
 [155,632,62,23,-.93,5.7,2.6],[100,649,51,28,-.77,6.4,3.9],
 [14,638,61,33,-.31,6.5,3.7],
 [245,687,37,21,-1.95,5.0,2.1],[91,646,48,24,-.92,8.1,3.3],
].map(([x,z,length,width,angle,crest,draw])=>({x,z,length,width,c:Math.cos(angle),s:Math.sin(angle),crest,draw}));

function ease(a,b,t){const u=Math.min(1,Math.max(0,(t-a)/(b-a)));return u*u*(3-2*u);}
export function shapeSellaShoulders(x,z,y,distance,width){
 if(distance<=width+12)return y;
 const apron=ease(width+12,width+38,distance);
 let height=0;
 for(const bank of ridges){
  const dx=x-bank.x,dz=z-bank.z,u=(dx*bank.c+dz*bank.s)/bank.length,v=(-dx*bank.s+dz*bank.c)/bank.width;
  const length=1-ease(.35,1.27,Math.abs(u));
  if(length===0||Math.abs(v)>1.70)continue;
  const bedding=v-.14*Math.sin(u*5.7)-.09*Math.sin(u*11.4+2.1);
  const wash=Math.exp(-14.5*(bedding+.34)**2);
  const crest=Math.exp(-4.1*(bedding-.18)**2);
  height+=length*(bank.crest*crest-bank.draw*wash);
 }
 return y+apron*Math.max(-5.0,Math.min(9.8,height));
}

export function inSellaWood(x,z){
 if(x< -36||x>337||z<481||z>757)return false;
 return sellaReach.woods.some(([cx,cz,rx,rz,,form])=>form!=='fonti-maquis'&&((x-cx)/rx)**2+((z-cz)/rz)**2<.47);
}

// Clay collects on the landward benches while the shoulder sheds surface soil.
const soils=[
 [244,689,46,23,-1.81,.63],[227,671,41,27,-.23,.40],
 [262,552,43,23,-.99,.58],[137,632,47,23,-.54,.43],
 [88,649,51,25,-.95,.58],[24,638,35,28,-.44,.36],
].map(([x,z,length,width,angle,strength])=>({x,z,length,width,c:Math.cos(angle),s:Math.sin(angle),strength}));

export function sellaSoilCover(x,z){
 let density=0;
 for(const stain of soils){
  const dx=x-stain.x,dz=z-stain.z;
  const u=(dx*stain.c+dz*stain.s)/stain.length,v=(-dx*stain.s+dz*stain.c)/stain.width;
  if(Math.abs(u)>1.3||Math.abs(v)>1.6)continue;
  const radius=u*u+(v+.12*Math.sin(u*5.4))**2;
  const ground=1-ease(.12,1.35,radius+.12*Math.sin(x*.22+z*.19));
  density=Math.max(density,ground*stain.strength);
 }
 return density;
}
