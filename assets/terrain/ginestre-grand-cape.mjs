// Capo Nord's salt-dwarfed scrub lies below maritime pine copses. The baffle
// between them is the north-facing shoulder; sheltered pockets have taller
// trees while the exposed outcrops stay open.
const patches=[
 [-113,758,30,34,'pine',.88],
 [-146,809,15,18,'maquis',.95],
 [-179,804,13,19,'maquis',.94],
 [-157,852,16,21,'maquis',.91],
 [-145,902,37,32,'pine',.94],
 [-184,928,40,36,'pine',.92],
 [-163,978,56,51,'pine',.87],
 [-206,960,34,30,'maquis',.84],
 [-77,1047,47,41,'maquis',.92],
 [-93,1099,66,38,'pine',.94],
 [-141,1112,53,33,'pine',.92],
 [-198,1151,56,39,'pine',.89],
 [-202,1072,47,37,'maquis',.80],
 [-103,811,36,25,'pine',.83],
 [-124,865,37,28,'maquis',.78],
 [-87,881,44,29,'pine',.93],
 [-56,912,53,31,'pine',.81],
 [-26,867,48,36,'pine',.82],
 [-190,779,24,44,'maquis',.75],
 [-202,825,27,38,'maquis',.77],
 [-181,878,36,31,'maquis',.86],
 [-119,936,57,44,'pine',.78],
 // The inland loop returns below the cool sides of these ridges.
 [529,462,45,23,'pine',.78],
 [557,421,45,37,'maquis',.88],
 [573,379,49,31,'pine',.90],
 [506,324,37,27,'maquis',.87],
 [486,388,28,25,'maquis',.92],
 [459,367,35,31,'pine',.90],
 [567,-14,58,27,'pine',.85],
 [493,-44,32,24,'maquis',.84],
 [581,-116,45,33,'maquis',.81],
];
const smooth=(a,b,x)=>{
 const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
 return t*t*(3-2*t);
};
function field(x,z) {
 return .66+.18*Math.sin(x*.076+z*.048)+.14*Math.cos(z*.129-x*.091);
}
function cover(x,z,patch) {
 const [a,b,w,h]=patch;
 return (1-smooth(.23,1.07,Math.hypot((x-a)/w,(z-b)/h)))*field(x,z);
}

export function paintGinestreGrandCape(T) {
 const soil=new T.Color(0x685f48),shrubs=new T.Color(0x596347),pine=new T.Color(0x45533c);
 return (color,x,z,d,slope)=>{
  if(d<10||z< -170||x< -232||x>640)return;
  for(const p of patches){
   const [a,b,w,h,kind,density]=p;
   if(Math.abs(x-a)>w*1.08||Math.abs(z-b)>h*1.08)continue;
   const footprint=cover(x,z,p)*density;
   color.lerp(soil,footprint*.43);
   color.lerp(kind==='pine'?pine:shrubs,footprint*(1-smooth(.55,.92,slope))*.86);
  }
 };
}

export function plantGinestreGrandCape(plant,bed,accept,{low=false}={}) {
 let seed=0x8717084;
 const random=()=>{
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296;
 };
 const planted=[];
 // A handful of individual wind-pruned trees and brush pockets are set
 // from the bank's visible height. They break the outline around the cape
 // bend before the denser, lower woodland comes into view.
 const promontory=[
  [-139,789,'scrub',1.24],[-140,794,'scrub',1.64],[-139,801,'scrub',1.39],
  [-137,814,'scrub',1.71],[-133,822,'scrub',1.84],[-139,825,'scrub',1.25],
  [-130.9,835.5,'pine',6.81],[-136.9,832,'pine',5.91],[-126.7,829.9,'pine',7.43],
  [-147.7,857.9,'pine',6.70],[-152.5,864.3,'pine',7.49],[-156,868,'scrub',1.41],
  [-177,872,'pine',6.56],[-175,886,'pine',6.42],[-165,895,'pine',5.68],
  [-171,916,'pine',7.24],[-186,935,'pine',6.60],[-195,952,'pine',5.77],
  [-65.9,1089.9,'pine',6.92],[-88.2,1085.1,'pine',7.35],[-96.2,1091.0,'pine',6.82],
  [-111.6,1081.8,'pine',5.62],[-121.7,1095.2,'pine',7.46],[-163.9,1107.4,'pine',6.82],
 ];
 for(const [i,[x,z,kind,h]] of promontory.entries()){
  if(low&&i%3===1||!accept(x,z,4.2))continue;
  const y=bed(x,z),slope=Math.hypot(bed(x+2,z)-y,bed(x,z+2)-y)*.5;
  if(slope>.84||y<7.5)continue;
  if(plant(x,z,kind,h,i*1.83,{sx:1.19,sz:1.09,tint:0xa1ac8a}))planted.push({x,z,r:kind==='pine'?4.7:1.5});
 }
 for(const p of patches){
  const [cx,cz,w,h,kind,density]=p;
  const pine=kind==='pine',spacing=pine?(low?16:12):(low?8.3:6.8);
  for(let ix=-w;ix<w;ix+=spacing)for(let iz=-h;iz<h;iz+=spacing){
   const x=cx+ix+(random()-.5)*spacing*.89,z=cz+iz+(random()-.5)*spacing*.89;
   const fraction=cover(x,z,p)*density;
   const age=random(),angle=random()*Math.PI*2;
   if(random()+.12>fraction||!accept(x,z,3.5))continue;
   const y=bed(x,z),grade=Math.hypot(bed(x+2,z)-y,bed(x,z+2)-y)*.5;
   if(y<3||grade>(pine?.73:.88))continue;
   const tree=pine&&age>.37;
   const r=tree?3.1+age*2.5:.63+age*.70;
   if(planted.some(p=>Math.hypot(p.x-x,p.z-z)<p.r+r))continue;
   const size=tree?4.3+age*3.7:.68+age*1.54;
   const tint=tree?0x9faa85:age>.4?0xa2a98a:0x7c936e;
   if(plant(x,z,tree?'pine':'scrub',size,angle,{sx:tree?1.12:1.49,sz:tree?1.02:1.28,tint}))
    planted.push({x,z,r});
  }
 }
}
