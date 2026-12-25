// Exposed flysch in two of the inland motorway cuts. Build the crevices
// into the ground itself so the soil, rock and vegetation share one slope.
const OUTCROPS=[
 {s:1470,d:-29,len:76,deep:33,height:5.6,strike:.20,dip:.29,seed:3.42},
 {s:1510,d:-35,len:45,deep:32,height:3.7,strike:-.12,dip:.19,seed:7.01},
 {s:1541,d:29,len:54,deep:34,height:4.1,strike:.22,dip:.22,seed:9.15},
 {s:1956,d:26,len:77,deep:36,height:5.8,strike:-.12,dip:.31,seed:4.50},
 {s:1985,d:32,len:44,deep:37,height:4.7,strike:.11,dip:.27,seed:12.05},
 {s:2001,d:-25,len:59,deep:27,height:3.6,strike:.16,dip:.24,seed:11.34},
];
const smooth=(a,b,x)=>{
 const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
 return t*t*(3-2*t);
};
const inReturn=z=>(z>-110&&z<142)||(z>-415&&z<-284);

export function ginestreRoadcuts(track) {
 const sections=OUTCROPS.map(q=>{
  const p=track.sample(q.s);
  const side=Math.sign(q.d);
  const a=p.yaw+(side<0?Math.PI:0)+q.strike*.59;
  return {...q,dirX:Math.sin(a),dirZ:Math.cos(a),
   x:p.x+Math.cos(p.yaw)*q.d,z:p.z-Math.sin(p.yaw)*q.d};
 });
 function evaluate(x,z,base,d,mode){
  if(x<-54||x>317||!inReturn(z)||d<=track.width+7)return mode?0:base;
  const safety=smooth(track.width+7,track.width+19,d);
  let offset=0,stone=0;
  for(const q of sections){
   const dx=x-q.x,dz=z-q.z;
   const along=dx*q.dirX+dz*q.dirZ,across=dx*q.dirZ-dz*q.dirX;
   const u=along/q.len;
   if(Math.abs(u)>.53||Math.abs(across)>q.deep*.70)continue;
   const slope=across/q.deep-.07*Math.sin(u*9.4+q.seed);
   const margin=(1-smooth(.18,.53,Math.abs(u)))*(1-smooth(.21,.59,Math.abs(slope)));
   if(margin<=0)continue;
   const bed=(base+.112*along+q.dip*across+1.68*Math.sin(u*5.13+q.seed))/(3.25+.34*Math.cos(u*7.7+q.seed));
   const phase=bed-Math.floor(bed);
   const bedrock=smooth(.07,.22,phase)*(1-smooth(.65,.94,phase));
   const seams=smooth(.47,.90,.57+.36*Math.sin(u*32.1+1.5*Math.sin(slope*4.9)+q.seed));
   const northRib=smooth(-.39,-.12,slope)*(1-smooth(.18,.49,slope));
   // Weak shale cuts beneath the folded sandstone beds, while rain rills
   // expose their edges and break the regularity of the benches.
   offset+=(q.height*.40*northRib+.95*bedrock-1.40*seams-.62)*margin*safety;
   const face=.52+.35*bedrock+.22*seams;
   stone=Math.max(stone,face*margin*safety);
  }
  return mode?Math.min(1,stone):base+offset;
 }
 return {
  shape:(x,z,base,d)=>evaluate(x,z,base,d,false),
  exposure:(x,z,base,d)=>evaluate(x,z,base,d,true),
  denseAxis:(p,xAxis)=>xAxis?p>9&&p<317:inReturn(p)||(p>302&&p<519),
 };
}
