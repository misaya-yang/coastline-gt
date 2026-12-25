// Fonti and Costa Alta are linked by two agricultural saddles and a
// wooded rock shoulder. The old belfries retain their surveyed benches.
export const replacedRidgeHomes=new Set(['Poggio delle Fonti','Case della Costa Alta']);
export const fontiRebuild={
 id:'fonti',name:'Borgate delle Fonti',shared:false,bundle:'cala',reach:[1400,1910],bounds:[168,578,597,1049],
 houses:[
  [320,928,7.8,10.8,-.74,1,'cantina'],[328,915,6.4,9.2,-.62,2,'casale'],
  [338,924,7.5,9.7,-.64,2,'doppia'],[333,942,6.3,9.2,-.63,1,'cantina'],
  [345,939,7.6,10.7,-.71,2,'casale'],[357,930,6.5,9.5,-.51,3,'intonaco'],
  [370,932,7.1,9.8,-.59,2,'ballatoio'],[381,931,7.4,10.7,-.58,2,'doppia'],
  [393,924,6.8,11.0,-.49,1,'cantina'],[403,932,8.4,10.2,-.70,2,'casale'],
  [354,954,7.2,9.3,-.71,2,'ballatoio'],[366,950,6.9,9.2,-.68,2,'intonaco'],
  [448,705,7.1,10.1,-.09,1,'cantina'],[451,718,7.8,10.9,-.16,2,'doppia'],
  [455,733,6.5,9.0,-.16,3,'intonaco'],[459,746,7.0,9.3,-.31,2,'ballatoio'],
  [463,756,6.7,9.5,-.14,1,'cantina'],[466,771,8.1,10.7,-.10,2,'casale'],
  [474,707,7.1,8.9,-.05,2,'casale'],[480,722,6.4,9.5,-.03,2,'intonaco'],
  [485,737,8.2,10.0,-.25,2,'doppia'],[485,750,6.6,9.3,-.12,1,'cantina'],
  [488,765,7.6,9.8,-.17,2,'ballatoio'],[501,733,7.7,9.6,.06,2,'casale'],
  [500,755,7.1,8.7,-.21,1,'cantina'],
 ],
 courts:[[343,934,-.61,16,10],[378,927,-.57,17,7],[460,736,-.2,14,9],[488,749,-.16,17,8]],
 porticos:[[342,910,-.57,14.5,5.7,false],[451,763,-.26,13.5,5.5,false]],
 walls:[[[316,915],[329,917],[341,925],[353,928],[365,927]],
  [[367,922],[378,924],[391,918],[402,924]],[[444,716],[449,725],[450,739],[454,753],[458,768]]],
 trails:[[[316,921],[329,920],[339,928],[351,933],[365,935],[378,927],[392,926],[404,931]],
  [[338,938],[341,945],[352,949],[366,947],[376,941]],
  [[442,708],[445,721],[449,734],[451,750],[457,763],[460,777]],
  [[466,706],[473,719],[476,734],[473,750],[474,765],[481,779]],
  [[453,765],[447,779],[442,794],[435,808]]],
 plots:[
  [373,903,-.49,68,7.6,3,103.0,2.0,'vine'],
  [437,801,-1.39,82,8.4,3,86.0,1.8,'orchard'],[407,796,-1.25,61,7.5,3,82.8,1.6,'orchard'],
  [300,897,-.49,53,8.0,2,79.2,1.6,'orchard'],
 ],
 woods:[
  [325,896,35,21,30,'villa-olive'],[362,875,43,28,35,'oak'],[383,970,31,39,37,'pine'],
  [421,822,29,26,26,'villa-olive'],[454,803,28,23,22,'villa-olive'],[501,785,39,36,42,'chestnut'],
  [515,704,36,24,37,'oak'],[391,897,32,23,33,'chestnut'],[436,846,40,28,39,'oak'],
  [259,934,55,35,52,'oak'],[284,973,43,41,48,'pine'],[238,983,32,48,32,'fonti-maquis'],
  [299,887,32,17,52,'fonti-maquis'],[326,880,28,17,48,'fonti-maquis'],[361,906,43,23,41,'chestnut'],
  [376,879,27,24,35,'oak'],[326,902,25,23,29,'villa-olive'],[381,928,24,27,31,'chestnut'],
  [382,668,36,22,31,'oak'],[397,642,36,30,40,'pine'],[419,670,31,22,31,'villa-olive'],
  [406,680,22,17,39,'fonti-maquis'],[365,648,36,25,43,'chestnut'],
 ],
 quarry:[
  [242,942,279,905,12,5.2,.98],[277,928,314,896,15,5.1,3.12],
  [323,898,355,879,12,4.8,.86],[355,905,383,881,14,5.3,2.17],
  [405,657,384,679,11,4.5,.22],[392,636,370,673,17,6.9,1.64],
 ],
};

const folds=[
 [368,895,53,32,.55,5.8,3.9],[402,861,58,41,-.21,4.3,3.4],[460,806,53,30,-.31,5.3,3.5],
 [491,756,41,33,.16,4.2,3.0],
 [268,924,66,30,-.62,7.9,5.6],[358,889,57,24,-.63,9.8,4.9],
 [388,662,45,29,-.91,8.6,4.5],
].map(([x,z,a,b,angle,crest,draw])=>({x,z,a,b,c:Math.cos(angle),s:Math.sin(angle),crest,draw}));
function ease(min,max,x){const t=Math.max(0,Math.min(1,(x-min)/(max-min)));return t*t*(3-2*t);}
export function shapeFontiFlanks(x,z,y,distance,width){
 if(x<212||x>553||z<613||z>1006||distance<=width+13)return y;
 const reserve=ease(width+13,width+45,distance);
 let out=0;
 for(const ridge of folds){
  const dx=x-ridge.x,dz=z-ridge.z,u=(dx*ridge.c+dz*ridge.s)/ridge.a,v=(-dx*ridge.s+dz*ridge.c)/ridge.b;
  if(Math.abs(u)>1.65||Math.abs(v)>1.7)continue;
  const swell=Math.exp(-2.7*(v-.21+.16*Math.sin(3.1*u))**2);
  const wash=Math.exp(-11.0*(v+.43-.15*Math.cos(3.2*u))**2);
  out+=(1-ease(.41,1.65,Math.abs(u)))*(ridge.crest*swell-ridge.draw*wash);
 }
 return y+reserve*Math.max(-6.0,Math.min(10.8,out));
}

export function inFontiWood(x,z){
 if(x<196||x>540||z<610||z>1024)return false;
 return fontiRebuild.woods.some(([cx,cz,rx,rz,,kind])=>kind!=='fonti-maquis'&&((x-cx)/rx)**2+((z-cz)/rz)**2<.47);
}
