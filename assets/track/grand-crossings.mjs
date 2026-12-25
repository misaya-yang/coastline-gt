// This is the eastern crossing of Alder Creek, not the mill's low ford.
// Both the apron and the through truss read this same span.
export const alderBridge=Object.freeze({centre:4384,halfSpan:40});

// Ends of the physical barrier runs on the alternate roads, in metres.
// Low meadows, the wash and the inside of broad forestry bends use marker
// posts. Leave steel on the fill side, at culverts and through both bridges.
const clearings={
 bayin:[
  [-1,168,380],[1,230,441],[1,561,819],[-1,806,971],
  [-1,1730,2095],[1,1840,2120],[-1,2260,2578],[1,2410,2660],
  [-1,2850,3075],[1,2978,3155],[1,4605,4720],[-1,6865,7080]
 ],
 desert:[
  [-1,154,318],[1,273,489],[-1,955,1178],[-1,1770,2000],[1,1974,2117],
  [1,2560,2710],[-1,3180,3520],[1,3270,3475],[1,4285,4487],
  [1,5390,5510],[-1,6890,7100],[1,7270,7590],[-1,7425,7730]
 ],
 forest:[
  [1,361,468],[-1,888,1035],[1,1486,1704],[-1,2117,2252],
  [1,2810,2950],[-1,3656,3784],[1,4994,5154],[1,6440,6680],[-1,6655,6775]
 ],
 alpine:[[1,1260,1360],[-1,2290,2472],[1,3640,3730],[-1,5157,5227],[1,6942,7091],[-1,7405,7570]]
};
export function extendedBarriers(id,original,length){
 const gaps=clearings[id];
 if(!gaps)return original;
 return Object.fromEntries([-1,1].map(side=>{
  let runs=original[side].map(([a,b])=>[a*length,b*length]);
  for(const [sign,start,end] of gaps){
   if(side!==sign)continue;
   runs=runs.flatMap(([a,b])=>end<=a||start>=b?[[a,b]]:
    [[a,start],[end,b]].filter(([lo,hi])=>hi-lo>=18));
  }
  return [side,runs.map(([a,b])=>[a/length,b/length])];
 }));
}
