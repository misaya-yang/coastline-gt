import {footing,localGround,shoreSlabs} from '../estuary-working-reaches.mjs';
import {freightLead} from '../estuary-rail-and-materials.mjs';

// The raised customs turn looks across the old reed flat into the
// original city. Keep a planted drainage reserve between the dual yards,
// the elevated roadway and the first continuous row of office buildings.
export const northReturnBuildings=Object.freeze([
 {id:'north-railway-works',kind:'exchange',pack:'west-city',
  title:'Borough / bonded sorting arcade',point:[561,562],yaw:.21,range:764},
 {id:'north-railway-lift',kind:'hydraulic',pack:'north',
  title:'Borough / lower yard accumulator and freight tower',point:[607,511],yaw:.19,range:750},
 {id:'north-railway-market',kind:'market-hall',
  title:'Borough / market on the passenger street',point:[492,548],yaw:.05,range:693},
 {id:'north-railway-sidings',kind:'worker-street',
  title:'Borough / garden terraces beside the old city',point:[475,619],yaw:.29,range:680},
 {id:'north-railway-inwards',kind:'maintenance',pack:'west-city',
  title:'Borough / inward freight and carriage shed',point:[649,449],yaw:1.66,range:710},
 {id:'north-railway-boiler',kind:'pump-exchange',
  title:'Borough / steam house at the junction of two sidings',point:[575,413],yaw:1.59,range:746},
 {id:'north-grain-quay-goods',kind:'canal-house',pack:'east-basin',
  title:'North returns / original quay stock office and rail canopy',point:[468,1082],yaw:3.18,range:735},
 {id:'north-grain-engine-court',kind:'pump-exchange',
  title:'North returns / mechanical mill tower and worker court',point:[520,1098],yaw:2.81,range:727},
 {id:'north-grain-staff-terraces',kind:'worker-street',
  title:'North returns / dock workers terrace behind the grain house',point:[368,1129],yaw:3.26,range:737},
 {id:'north-quayside-hinterland',kind:'bonded',pack:'north',
  title:'North returns / quay-side processing and wagon exchange',point:[615,1084],yaw:2.52,range:725},
 {id:'north-river-return-town',kind:'freight-exchange',pack:'belt',
  title:'North returns / city parcel entrance and municipal freight loft',point:[708,1102],yaw:-2.42,range:748},
 {id:'north-river-mechanical-works',kind:'hydraulic',pack:'north',
  title:'North returns / quay-side gasworks and tower beyond the local customs branch',point:[675,1148],yaw:-2.47,range:765},
 {id:'north-inlet-repair-street',kind:'ropeworks',
  title:'North returns / inshore rope and wire repair frontage',point:[472,847],yaw:1.64,range:645},
 {id:'north-inlet-mechanical',kind:'hydraulic',pack:'north',
  title:'North returns / inland pump and filtration house',point:[503,766],yaw:.32,range:678},
 {id:'north-inlet-transfer-branch',kind:'dispatch',pack:'south',
  title:'North returns / drayage hall between quay and pumping works',point:[572,785],yaw:.63,range:685},
 {id:'north-town-assembly-bay',kind:'freight-exchange',pack:'belt',
  title:'North returns / freight exchange on the old borough street',point:[680,844],yaw:1.60,range:735},
 {id:'north-established-receipt',kind:'receiving',pack:'south',
  title:'North returns / brick and steel consolidated receipt hall',point:[805,668],yaw:-1.16,range:755,
  // Keep the original parcel key. Its fallback shed moved with the hall.
  replaces:[766,686],relocated:true},
 {id:'north-platform-cold-dispatch',kind:'dispatch',pack:'east-basin',
  title:'North returns / dedicated cold dispatch and upper crew gallery',point:[840,793],yaw:-1.61,range:755,
  replaces:[840,793]},
 {id:'north-fairway-grain-mill',kind:'coastal-mill',pack:'belt',
  title:'North returns / lighter grain finishing and roof ventilators',point:[942,851],yaw:-1.92,range:810,
  replaces:[944,853],replacesName:'Outer industrial lots / separate silo and transfer galleries'},
 {id:'north-hinterland-carriage-hall',kind:'handling',pack:'north',
  title:'North returns / carriage assembly and wash-down beside the city interface',point:[924,663],yaw:-1.91,range:770,
  replaces:[924,663],replacesName:'Outer industrial lots / separate silo and transfer galleries'},
 {id:'north-hinterland-trade-house',kind:'market-hall',
  title:'North returns / market and union rooms beyond the truck gate',point:[817,736],yaw:2.55,range:670}
]);

const rim=0x918b79, ballast=0x787971, kerb=0xa69b85, wet=0x656f65;
const oxide=0x8a745d;

function street({place,ground},{name,points,rail=false}){
 const runs=rail?[points]:points.slice(1).map((point,i)=>[points[i],point]);
 for(const line of runs){
  const [first,last]=[line[0],line.at(-1)];
  const point=[(first[0]+last[0])*.5,(first[1]+last[1])*.5];
  place('North returns / '+name,point,0,(k,detail,y)=>{
   for(let i=1;i<line.length;i++){
    const [x0,z0]=line[i-1],[x1,z1]=line[i],dx=x1-x0,dz=z1-z0,len=Math.hypot(dx,dz);
    const [c,s]=[dz/len,dx/len],cx=(x0+x1)*.5,cz=(z0+z1)*.5;
    const left=rail?-7.2:-4.47,right=rail?7.2:4.47;
    const P=(x,z,h=0)=>{
     const wx=cx+c*x+s*z,wz=cz-s*x+c*z;
     return [wx-point[0],ground(wx,wz)-y+h,wz-point[1]];
    };
    for(let a=-len*.5;a<len*.5-.03;a+=4.49){
     const b=Math.min(a+4.49,len*.5),throat=a<-len*.5+4.2||b>len*.5-4.23;
     // Keep the S-bend to the existing quay on its dry land bench.
     if(Math.min(P(left,a)[1],P(right,a)[1],P(left,b)[1],P(right,b)[1])+y<.87)continue;
     for(const [u,v,tone] of [[left,left+1.1,rim],[left+1.1,right-1.02,ballast],[right-1.02,right,wet]]){
      k.paving(tone,[P(u,a+.012,.123),P(u,b-.012,.123),P(v,b-.012,.122),P(v,a+.012,.122)]);
     }
     if(!throat){
      k.beam('concrete',kerb,P(left+.23,a,.17),P(left+.23,b,.17),.24,.25);
      k.beam('concrete',rim,P(right-.23,a,.15),P(right-.23,b,.15),.30,.20);
     }
     if(rail){
      // Hardwood keys support the two welded rails on the dry dock apron.
      for(const x of [-3.82,-2.385]){
       k.beam('iron',oxide,P(x,a,.157),P(x,b,.157),.126,.15);
       k.beam('rail',wet,P(x,a,.271),P(x,b,.271),.063,.081);
      }
      if(detail)k.beam('concrete',rim,P(-4.60,(a+b)*.5,.14),P(-1.60,(a+b)*.5,.14),.27,.14);
     }else if(!throat&&Math.floor((a+len*.5)/4.49+.02)%2===0)
      k.beam('paint',0xb2a57b,P(.01,a+.31,.14),P(.01,b-.10,.14),.084,.018);
    }
   }
  },{near:102,range:530,shadows:false});
 }
}

function yard({place,ground},{name,point,yaw,width,length,rails}){
 place('North returns / '+name,point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y),w=width*.5,l=length*.5;
  shoreSlabs(k,at,{left:-w,right:w,start:-l,end:l});
  if(rails)freightLead(k,at,[-w+4.34],-l+.32,l-.43,{cars:[],detail});
  const X=w-3.78;
  for(const [index,start] of [-l+1.85,-l+15.52,4.19,l-12.61].entries()){
   const end=Math.min(l-.52,start+7.2+(index%2)*2.9),middle=(end+start)*.5;
   const floor=footing(k,at,X,middle,3.6,end-start,.27);
   for(const x of [X-1.31,X+1.12])
    k.slab('concrete',rim,[x,floor+.12,middle],[.34,.23,end-start]);
   if(index!==1){
    for(let i=0;i<(detail?3:2);i++)
     k.slab('iron',i%2?0x6f756b:oxide,[X+(i%2)*.13,floor+.42+i*.33,middle],
      [3.72-i*.21,.30,end-start-.21*i]);
   }
   k.beam('concrete',kerb,[w-.37,at(w,start)+.17,start],[w-.37,at(w,end)+.17,end],.48,.32);
  }
 },{near:118,range:545,shadows:false});
}

function millHeadworks({place,ground}){
 const point=[967,835],yaw=-1.92;
 place('North returns / stepped grain wet-cleaner and mill headworks',point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y);
  const floor=footing(k,at,0,0,14.3,19.5,.35);
  const brick=0x9b7c63,wall=0xa59b89,iron=0x636c63;
  for(const [x,z,w,length,h] of [[-1.45,1.26,10.0,15.1,19.6],[3.8,-4.39,6.13,10.3,25.6],[-4.65,6.71,5.5,6.9,13.3]]){
   // Offset service volumes and separate cap levels preserve a readable
   // silhouette while keeping the conversion much narrower than the silo.
   k.slab('concrete',brick,[x,floor+h*.5,z],[w,h,length]);
   k.slab('sheet',iron,[x,floor+h+.16,z],[w+.55,.37,length+.55]);
   k.slab('concrete',wall,[x,floor+2.43,z],[w+.19,.45,length+.19]);
   for(const a of [-1,1]){
    const xx=x+a*(w*.5+.059);
    for(let h0=5.4;h0<h-2.0;h0+=4.15){
     k.slab('iron',iron,[xx,floor+h0,z+(a<0?-1.83:.86)],[.10,2.12,length*.46]);
     k.slab('concrete',wall,[xx,floor+h0-1.09,z+(a<0?-1.83:.86)],[.34,.20,length*.49]);
    }
   }
  }
  // Inclined conveyor leaves the screening tower toward the lower mill
  // roof. Both little towers stand on the former silo's concrete island.
  const hinge=[1.64,floor+18.3,9.05],head=[-1.72,floor+12.8,25.19];
  k.beam('sheet',0x838478,hinge,head,2.24,1.97);
  k.beam('iron',iron,[hinge[0],hinge[1]-1.07,hinge[2]],[head[0],head[1]-1.07,head[2]],2.56,.35);
  for(const x of [-3.15,.25]){
   const h=at(x,23.6);
   k.slab('concrete',rim,[x,h+.16,23.6],[1.91,.54,2.1]);
   k.beam('iron',iron,[x,h+.36,23.6],[x,floor+12.32,23.6],.38,.52);
   if(detail)k.beam('iron',iron,[x,h+.38,23.6],[x,floor+7.62,20.7],.27,.31);
  }
 },{near:153,range:765,shadows:false});
}

function returnedEmbankment({place,ground,track}){
 const start=1718,end=1846,edge=13.10,tread=17.44,toe=22.25,far=28.15;
 const ST=(s,side)=>{
  const a=track.sample(s);
  return [a.x+Math.cos(a.yaw)*side,a.z-Math.sin(a.yaw)*side,a.y];
 };
 for(let from=start;from<end-.1;from+=25.6){
  const stop=Math.min(end,from+25.6),middle=(from+stop)*.5,point=ST(middle,20).slice(0,2);
  const yaw=track.sample(middle).yaw,cos=Math.cos(yaw),sin=Math.sin(yaw);
  place('North returns / stair-stepped wall and lower railway access',point,yaw,(k,detail,y)=>{
   const P=(s,side,form)=>{
    const [x,z,road]=ST(s,side),dx=x-point[0],dz=z-point[1],land=ground(x,z);
    const fade=Math.min(1,(s-start)/12.2,(end-s)/14.2);
    const top=Math.max(land+.188,road-1.37)*fade+(land+.077)*(1-fade);
    const h=form==='crest'?top:form==='step'?Math.max(land+.15,top-fade*.72):land+.11;
    return [dx*cos-dz*sin,h-y,dx*sin+dz*cos];
   };
   const face=(color,a,b,c,d)=>k.paving(color,[a,b,c,d]);
   for(let a=from;a<stop-.03;a+=2.59){
    const b=Math.min(stop,a+2.59);
    const crest0=P(a,tread,'crest'),crest1=P(b,tread,'crest');
    const break0=P(a,tread+.25,'step'),break1=P(b,tread+.25,'step');
    const upper0=P(a,toe-.7,'step'),upper1=P(b,toe-.7,'step');
    const lower0=P(a,toe+.14),lower1=P(b,toe+.14);
    for(let x=edge;x<tread-.02;x+=1.09){
     const v=Math.min(tread,x+1.09);
     face(0x7b7869,P(a,x,'crest'),P(b,x,'crest'),P(b,v,'crest'),P(a,v,'crest'));
    }
    face(0x908877,crest0,crest1,break1,break0);
    face(0x63685f,break0,break1,upper1,upper0);
    face(0x82796b,upper0,upper1,lower1,lower0);
    for(let x=toe+.14;x<far-.02;x+=1.76){
     const v=Math.min(far,x+1.76);
     face(0x71766a,P(a,x),P(b,x),P(b,v),P(a,v));
    }
    k.beam('concrete',rim,crest0,crest1,.29,.24);
    if(detail&&a>start+11.5&&b<end-13&&Math.round((a-from)/2.59)%2===0){
     const p=P(a+.12,toe-.3,'step'),base=P(a+.12,toe+.55);
     if(p[1]>base[1]+.30)k.beam('concrete',0x746e61,base,p,.47,.37);
    }
   }
  },{near:98,range:366,shadows:false});
 }
}

export function buildNorthReturnWard(context){
 for(const plan of [
  {name:'terrace and market street beside the cargo branch',points:[[565,641],[525,609],[485,589],[436,603]]},
  {name:'lower rail branch to covered freight shed',rail:true,points:[[556,452],[594,477],[642,483],[707,469]]},
  {name:'grain quay service street from ladder to mills',rail:true,points:[[324,1134],[375,1139],[417,1123],[461,1106],[488,1092]]},
  {name:'quayside rail feed and dry road to warehouse branch',rail:true,points:[[488,1092],[567,1082],[598,1058],[654,1065],[705,1061]]},
  {name:'inshore works and interchange road',points:[[445,828],[476,819],[510,792],[554,796],[590,809],[610,820]]},
  {name:'city side of the inshore gate',points:[[625,807],[653,819],[679,833],[691,849]]},
  {name:'trucking street along the other side of the rail receipt hall',points:[[790,754],[802,736],[821,718],[837,724]]}
 ])street(context,plan);
 for(const plan of [
  {name:'dock workers and sack sorting forecourt',point:[415,1133],yaw:-1.08,width:16.9,length:56.1,rails:true},
  {name:'branch line to goods house and mechanical court',point:[549,1111],yaw:1.50,width:18.9,length:51.85,rails:true},
  {name:'truck checking and delivery forecourt facing the inshore work bank',point:[502,845],yaw:1.14,width:18.8,length:56.3,rails:false},
  {name:'city receipt hall transfer and wagon bank',point:[817,708],yaw:1.56,width:15.6,length:53.4,rails:true}
 ])yard(context,plan);
 millHeadworks(context);
 returnedEmbankment(context);
}
