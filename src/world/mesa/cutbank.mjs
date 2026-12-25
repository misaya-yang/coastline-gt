import {talusTrace} from './rock-seating.mjs';

// Strike, exposed span and lateral runout at the newly cut shoulders.
// Erosion strips the softer layers in between, leaving long bare intervals.
const beds=[
 // Two small shelves in the re-entrant below the first overhang.
 [64,201,5.4,6.7,1],[69,214,2.7,4.3,2],[55,185,3.1,4.6,0],
 [79,160,5.9,5.1,0],[55,145,3.4,7.3,1],[337,0,5.6,6.9,2],
 // Broader pieces at the foot of the high wall. The next cut exposes
 // much thinner, iron-rich mudstone with isolated sandstone caps.
 [338,-36,6.5,12.7,1],[335,-76,7.6,9.2,0],[309,-136,4.3,6.2,2],
 [186,-172,4.1,8.8,2],[180,-235,6.2,8.4,0],[209,-215,4.1,5.1,1],
 [-39,-386,3.65,7.2,0],[-47,-388,4.9,6.5,1],[-62,-387,4.8,6.8,2],
 [-82,-387,6.3,10.8,0],[-106,-389,4.2,8.7,1],[-136,-383,5.8,12.6,2],
 [-54,-337,5.1,6.3,1],[-77,-329,5.5,8.3,2]
];

function channel(field,x,z){
 let path=[],rating=-Infinity;
 for(const [u,v] of [[0,0],[3,-1],[-2,2],[.5,3.4],[-.4,-4.6]]){
  const trace=talusTrace(field,x+u,z+v,{steps:11,stride:1.68,minClearance:14.6});
  if(trace.length<3)continue;
  const first=trace[0],last=trace.at(-1);
  if(first.slope>1.63||first.y-last.y<.8)continue;
  const depth=(first.y-last.y)*.35;
  const score=Math.min(6,trace.length)+Math.min(depth,3)-Math.hypot(u,v)*.83;
  if(score>rating){rating=score;path=trace;}
 }
 return path;
}

export function placeCutbank(field,low,random,place){
 let count=0;
 for(const [x,z,size,width,stone] of beds){
  const line=channel(field,x,z);
  if(!line.length)continue;
  let found=false;
  const swing=random()-.5;
  const yaw=Math.atan2(-line[0].ux,-line[0].uz);
  const side=swing<0?-1:1;
  for(const [j,p] of line.entries()){
   const t=j/(line.length-1);
   function put(across,down,span,id,angle){
    const px=p.x+p.uz*across-p.ux*down,pz=p.z-p.ux*across-p.uz*down;
    if(place(px,pz,span,id,yaw+angle))found=true;
   }
   if(j===0){
    put(0,0,size,stone,swing*.54);
    put(-side*size*.39,-.27,size*.72,(stone+2)%3,-swing*.45);
   }
   if(j===1&&size>4)put(side*size*.43,.15,.39*size,3,swing);
   // Median size decreases with distance from the release. Scattered
   // large fragments stop where the grade levels and fans open laterally.
   const n=(low?2:5)+(j===1?3:0);
   for(let k=0;k<n;k++){
    const bank=(random()+random()-1)*width*(.56+.63*t)+swing*width*t;
    const length=1.93*random()-.48;
    const span=(.09+(1.-.67*t)*size*(.034+.25*random()**3))*(.65+.5*random());
    const id=span>1?3:span>.44&&random()>.43?4:random()>.54?5:6;
    put(bank,length,span,id,1.04*(random()-.5));
   }
  }
  if(found)count++;
 }
 // The wide southern ridge shelters the near face from the upstream
 // rockfall. These interbeds break directly out of the road-facing lip.
 for(const [x,z,span,yaw,rock] of [
  [-35.2,-383.8,3.4,.31,1],[-37.6,-383.2,3.8,.12,0],[-40.1,-382.9,2.5,-.14,2],
  [-47.1,-382.5,5.8,.15,2],[-50.6,-382.8,4.8,-.28,0],[-53.5,-382.6,3.9,-.38,1],
  [-73.1,-382.1,4.8,.40,1],[-76.5,-381.7,3.9,-.11,0],[-92.4,-379.8,4.4,-.09,2]
 ]){
  if(place(x,z,span,rock,yaw))count++;
  for(let j=0;j<(low?7:15);j++){
   const run=random(),side=span*(random()+random()-1)*(.65+.42*run);
   const size=(.13+1.39*random()**2.2)*(1.-.63*run);
   place(x+side,z+.47+2.93*run,size,size>.68?4:j%2?5:6,yaw+.76*random());
  }
 }
 return count;
}
