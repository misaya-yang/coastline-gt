// The slate road follows the wooded shoulder between Vallone and the aqueduct.
// Its lower spoil aprons, working benches and orchard lanes share the same bed.
export const pietraSettlement={
 id:'pietra',name:'Costa delle Lastre',shared:false,bundle:'cala',reach:[3040,3505],bounds:[285,758,227,596],
 houses:[
  [451,283,7.9,9.5,1.33,1,'cantina'],[456,298,7.5,9.7,1.37,2,'casale'],
  [460,311,7.0,8.7,1.48,2,'intonaco'],[459,327,7.3,10.2,1.51,1,'cantina'],
  [332,393,7.7,9.7,-.81,2,'doppia'],[339,380,7.4,9.1,-.72,1,'cantina'],
  [543,401,7.7,10.5,.77,2,'casale'],[553,415,7.1,9.7,.72,2,'ballatoio'],
  [562,427,7.0,9.4,.72,1,'cantina'],[555,389,7.4,9.2,.65,2,'intonaco'],
  [639,426,7.4,10.3,-.52,1,'cantina'],[651,417,8.2,10.2,-.49,2,'casale'],
  [687,527,7.5,9.4,-.65,2,'doppia'],[702,535,6.9,8.8,-.53,1,'cantina'],
 ],
 courts:[[454,304,1.31,14,7],[549,407,.70,18,8],[657,423,-.57,14,7]],
 trails:[
  [[428,279],[437,282],[446,289],[454,305],[459,323],[459,341],[453,356]],
  [[343,363],[342,376],[336,384],[331,397],[323,407],[323,422]],
  [[507,379],[523,387],[536,396],[544,408],[553,418],[565,428],[580,438]],
  [[632,439],[642,432],[656,422],[669,414],[686,412]],
  [[679,522],[693,525],[705,532],[718,541]],
 ],
 walls:[[[436,279],[446,288],[450,301],[453,314],[453,329]],
  [[526,394],[538,402],[550,416],[561,425],[574,433]],
  [[684,520],[691,522],[701,529],[711,536]]],
 plots:[
  [447,278,1.36,57,7.4,3,46,1.60,'orchard'],[458,317,1.48,69,8.2,3,52.5,1.76,'orchard'],
  [347,376,-.69,56,7.2,2,49.7,1.48,'orchard'],[400,457,-.54,62,7.2,3,58.4,1.55,'orchard'],
  [530,386,.75,67,7.5,3,62,1.8,'vine'],[552,403,.73,78,8.2,3,69.8,1.65,'orchard'],
  [570,426,.77,64,8.3,2,71.7,1.75,'orchard'],
  [684,521,-.65,78,8.4,3,74.8,2.08,'orchard'],[704,539,-.60,67,7.8,3,81,1.74,'vine'],
 ],
 woods:[
  [423,246,32,24,24,'oak'],[471,305,37,31,53,'chestnut'],[442,350,30,21,34,'oak'],
  [328,386,31,26,29,'chestnut'],[367,441,35,30,48,'oak'],[401,477,42,27,28,'villa-olive'],
  [487,352,42,33,52,'chestnut'],[533,404,32,24,25,'villa-olive'],[576,383,41,34,53,'chestnut'],
  [610,426,41,27,47,'oak'],[683,406,39,29,46,'chestnut'],[655,522,28,27,22,'villa-olive'],
  [721,553,38,31,50,'oak'],[695,489,34,32,43,'pine'],
  [716,448,37,24,48,'chestnut'],[739,433,27,22,37,'oak'],[704,464,26,20,25,'villa-olive'],
 ],
 quarry:[
  // Endpoints follow the strike. Width, maximum scarp and seed are metre-scale.
  [423,286,430,309,11,4.8,.62],[431,310,443,344,12,6.1,2.37],
  [446,324,462,353,15,6.4,1.45],[383,429,405,455,13,5.3,3.21],
  [513,390,546,416,12,3.9,2.94],
  [547,393,576,423,15,4.2,.39],[561,394,585,413,11,3.5,2.44],
  [676,503,691,530,16,6.6,2.37],[688,523,713,548,17,6.4,.76],[692,421,718,448,13,4.6,1.64],
 ],
};

const lobes=[
 [434,310,1.25,58,16,6.2,2.3,.26],[397,447,.91,47,18,5.4,2.2,1.55],
 [527,410,.74,73,21,6.0,3.1,2.37],[565,403,.86,69,22,7.3,2.8,.83],
 [691,520,.93,49,25,7.7,2.4,2.81],[714,447,.76,51,18,5.2,3.3,1.74],
].map(([x,z,a,span,width,relief,cut,seed])=>({x,z,c:Math.cos(a),s:Math.sin(a),span,width,relief,cut,seed}));
const bell=(t,w)=>Math.exp(-((t/w)**2));
function fade(a,b,t){const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);}
export function shapePietraBanks(x,z,height,roadDistance,width){
 if(x<310||x>731||z<251||z>565||roadDistance<=width+11)return height;
 const reserve=fade(width+11,width+33,roadDistance);
 let displacement=0;
 for(const l of lobes){
  const dx=x-l.x,dz=z-l.z,u=dx*l.c+dz*l.s,v=-dx*l.s+dz*l.c;
  if(Math.abs(u)>l.span||Math.abs(v)>l.width*2.7)continue;
  const along=1-fade(l.span*.23,l.span,Math.abs(u));
  const bedding=v-3.4*Math.sin(u*.070+l.seed)-1.4*Math.sin(u*.152);
  const ledge=bell(bedding-l.width*.31,l.width*.75);
  const draw=bell(bedding+l.width*.44,l.width*.32);
  const fissures=.67+.24*Math.sin(u*.13+l.seed)**2+.09*Math.cos(u*.33);
  displacement+=along*(l.relief*ledge*fissures-l.cut*draw);
 }
 return height+reserve*Math.max(-4.5,Math.min(10.8,displacement));
}

// Inside the new woodland cores, retire the older scattered inland trees.
export function inPietraGrove(x,z){
 if(x<295||x>756||z<230||z>596)return false;
 return pietraSettlement.woods.some(([cx,cz,rx,rz])=>((x-cx)/rx)**2+((z-cz)/rz)**2<.59);
}
