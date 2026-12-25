import {repairCradle} from './slipway.mjs';
import {OUTER_HARBOUR} from '../estuary-landform.mjs';
import {localGround} from '../estuary-working-reaches.mjs';

const tide=OUTER_HARBOUR.tide,deck=tide+2.96;
const concrete=0x9e9784,soaked=0x747b71,oxide=0x97754e,steel=0x526762;
const spanTrim=0xa08f72,weatheredTeal=0x788c80;
const nearEdge=27.0;

function roadside(track,station,offset){
 const q=track.sample(station);
 return [q.x-Math.cos(q.yaw)*offset,q.z+Math.sin(q.yaw)*offset];
}

// The fender wall, loading apron and staff lane share the same floor. The
// outer skirt steps out at the receiving berth and narrows beyond the hoists.
function quayApproach({place,track,ground}){
 const parcels=[
  [4045,4080,41.5,47.7,0x8d8e7e],
  [4080,4122,47.7,52.7,0xa39a87],
  [4122,4158,52.7,45.1,0x918f80],
  [4158,4189,45.1,33.3,0x868d81]
 ];
 for(const [start,end,front,back,tone] of parcels){
  const mid=(start+end)*.5,yaw=track.sample(mid).yaw,origin=roadside(track,mid,nearEdge+8.5);
  place('South inner slip / repair apron on piles and sheet-pile berth wall',origin,yaw,(k,detail,y)=>{
   const c=Math.cos(yaw),sin=Math.sin(yaw),level=deck-y;
   const side=s=>front+(back-front)*(s-start)/(end-start);
   const position=(s,offset,height)=>{
    const [x,z]=roadside(track,s,offset),dx=x-origin[0],dz=z-origin[1];
    return [c*dx-sin*dz,height,dx*sin+c*dz];
   };
   const bottom=(s,offset,h)=>{
    const p=roadside(track,s,offset);
    return Math.min(ground(...p)-y-.87,h);
   };
   for(let s=start;s<end-.04;s+=4.9){
    const next=Math.min(end,s+4.9),a=side(s),b=side(next),n=nearEdge;
    const far=(s,d,h)=>position(s,d,level+h);
    const slab=(d0,d1,h0,h1,color)=>{
     k.face('concrete',color,[far(s,d0,h0),far(s,d1,h1),far(next,d1,h1),far(next,d0,h0)]);
    };
    slab(n,n+6.12,.002,.001,0x74786e);
    slab(n+6.12,n+8.62,.001,.0,0x9c9683);
    k.face('concrete',tone,[far(s,n+8.62,0),far(s,a,0),far(next,b,0),far(next,n+8.62,0)]);
    k.beam('concrete',spanTrim,far(s,n,.07),far(next,n,.07),.44,.31);
    k.beam('concrete',concrete,far(s,a,-.21),far(next,b,-.21),.96,.45);
    const depth=bottom(s,a,tide-y-3.8);
    k.face('concrete',soaked,[far(s,a,-.38),position(s,a,depth),
      position(next,b,bottom(next,b,tide-y-3.8)),far(next,b,-.38)]);
    for(const d of [n+2.8,(n+a)*.5,a-1.05]){
     const upper=far(s,d,-.19),lower=position(s,d,bottom(s,d,tide-y-.83));
     k.round('concrete',soaked,lower,upper,.61);
     k.slab('concrete',concrete,far(s,d,-.31),[1.53,.34,1.48]);
    }
    const post=far(s,a-.57,.0),lift=far(s,a-.57,.56);
    if(detail)k.round('iron',steel,post,lift,.114);
    if(Math.floor((s-start)/4.9+.02)%2===0){
     k.slab('rubber',0x414a45,far(s,a+.25,-.76),[.53,1.12,1.16]);
     k.round('iron',steel,far(s,a-.66,.02),far(s,a-.66,.62),.174);
    }
   }
  },{near:142,range:665,shadows:false,datum:tide});
 }
}

function girder(k,from,to,width,height,tone){
 const level=(p,offset)=>[p[0],p[1]+offset,p[2]];
 const flange=height*.5-.052;
 for(const dir of [-1,1])k.beam('iron',tone,level(from,dir*flange),level(to,dir*flange),width,.105);
 k.beam('iron',tone,from,to,.102,height-.125);
}

function transferHall({place,track,ground}){
 const {point,yaw}=repairCradle(track);
 place('South inner slip / open hull-transfer hall and pump-side machinery',point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y),top=deck-y,runway=top+8.57,eave=top+11.44;
  const baseX=[-9.82,7.75];
  for(const z of [-24.21,-12.67,.87,13.31,25.53]){
   for(const x of baseX){
    const lower=Math.min(at(x,z)-.55,tide-y-1.05);
    k.round('concrete',soaked,[x,lower,z],[x,top-.09,z],.68);
    k.slab('concrete',concrete,[x,top+.43,z],[1.43,.86,1.51]);
    k.slab('iron',steel,[x,top+.83,z],[1.087,.19,1.19]);
    k.beam('iron',steel,[x,top+.92,z],[x,eave,z],.43,.53);
    k.beam('iron',oxide,[x,eave-3.17,z],[x-Math.sign(x)*2.31,eave-.33,z],.218,.29);
   }
   girder(k,[baseX[0]-.18,eave-.29,z],[baseX[1]+.18,eave-.29,z],.36,.54,oxide);
   k.beam('iron',steel,[baseX[0],eave-.05,z],[-1.18,eave+2.23,z],.19,.24);
   k.beam('iron',steel,[baseX[1],eave-.05,z],[-1.18,eave+2.23,z],.19,.24);
   if(detail)for(const x of [-6.42,3.42]){
    k.beam('iron',oxide,[x,eave-.35,z],[-1.18,eave+2.06,z],.119,.137);
   }
  }
  for(const x of [-9.20,7.11]){
   girder(k,[x,runway,-25.15],[x,runway,26.18],.41,.61,oxide);
   k.beam('rail',steel,[x,runway+.4,-25.13],[x,runway+.4,26.15],.131,.086);
  }
  for(const z of [-9.71,12.21]){
   girder(k,[-9.09,runway+.37,z],[7.60,runway+.37,z],.62,.89,0xa7895c);
   k.slab('enamel',oxide,[3.41,runway+.61,z],[2.81,.55,1.98]);
   if(detail){
    k.round('iron',steel,[3.54,runway+.25,z],[3.54,top+6.07,z],.068);
    k.slab('iron',steel,[3.54,top+5.99,z],[.51,.19,.71]);
   }
  }
  // The landward face stays open to the road so the volume, two cranes and
  // maintenance bays are visible. Staggered cladding keeps the wharf sightline.
  for(const [a,b] of [[-25.34,-1.03],[.42,26.19]]){
   const z=(a+b)*.5,L=b-a;
   k.slab('sheet',weatheredTeal,[-5.83,eave+1.03,z],[9.69,.23,L],[0,0,.237]);
   k.slab('sheet',0x71847c,[3.51,eave+1.02,z],[9.67,.23,L],[0,0,-.235]);
   k.beam('iron',steel,[-1.18,eave+2.24,a],[-1.18,eave+2.24,b],.28,.21);
   k.slab('sheet',0x88998f,[-9.66,top+8.2,z],[.21,2.28,L-.36]);
  }
  // The inner slip has an enclosed plate store and a clerestory along
  // the water side. Light enters beneath the road-facing runway.
  for(const [a,b] of [[-24.21,-12.67],[-12.67,.87],[.87,13.31],[13.31,25.53]]){
   const z=(a+b)*.5,len=b-a;
   k.slab('sheet',0x53706c,[-9.78,top+3.58,z],[.29,7.16,len]);
   k.slab('glass',0x6b8986,[-9.78,top+10.02,z],[.18,1.48,len-.21]);
   k.slab('iron',steel,[-9.78,top+10.98,z],[.32,.57,len]);
   k.slab('sheet',0x866956,[7.73,top+10.43,z],[.18,1.91,len]);
   k.slab('iron',steel,[7.82,top+9.42,z],[.32,.17,len]);
   k.beam('iron',steel,[-9.47,top+.31,a],[-9.47,top+6.91,b],.12,.19);
   if(detail)for(let j=a+1.92;j<b;j+=1.92)
    k.slab('iron',steel,[-9.69,top+10.06,j],[.15,1.63,.091]);
  }
  for(const z of [-24.2,25.5]){
   k.slab('sheet',0x6b8176,[-1.02,top+10.22,z],[17.29,2.24,.19]);
   const pts=[[-9.68,eave,z],[7.64,eave,z],[-1.18,eave+2.17,z]];
   k.face('sheet',0x637773,z<0?pts.reverse():pts);
   k.slab('iron',steel,[-1.00,top+9.07,z],[17.39,.17,.37]);
  }
  const bayStart=-22.85,bayEnd=3.23;
  // Tall control bay behind the transfer opening, with physical window jambs
  // and a separate open power train on the lower apron.
  for(const z of [bayStart,-15.9,-8.95,-1.52,bayEnd]){
   k.slab('concrete',concrete,[-8.15,top+2.8,z],[2.19,5.23,.60]);
  }
  k.slab('concrete',0xa58b75,[-8.47,top+4.76,-9.62],[2.88,1.11,26.4]);
  k.slab('concrete',0x8b806d,[-8.33,top+1.51,-9.62],[2.67,.43,26.26]);
  for(const z of [-19.4,-12.48,-5.23,0.96]){
   k.slab('glass',0x586f69,[-7.27,top+3.27,z],[.11,2.02,5.71]);
  }
  for(const z of [-18.4,5.37,20.09]){
   k.slab('concrete',concrete,[-5.17,top+.23,z],[3.77,.46,4.69]);
   for(const x of [-6.40,-5.14,-3.95]){
    k.round('iron',x<-4?steel:oxide,[x,top+.71,z-1.70],[x,top+.71,z+1.72],.29);
   }
  }
 },{near:142,range:670,shadows:false,datum:tide});
}

function lockWorks({place,ground}){
 const point=[658,-825.9],yaw=.19;
 place('South inner slip / opposite machinery gallery and caisson house',point,yaw,(k,detail,y)=>{
  const at=localGround(ground,point,yaw,y),p=tide-y+2.59;
  for(let z=-24;z<24;z+=5.6){
   const n=Math.min(24,z+5.6),mid=(z+n)*.5;
   k.slab('concrete',concrete,[.0,p-.32,mid],[23.8,.66,n-z+.02]);
   for(const x of [-11.25,-.8,11.19]){
    const base=Math.min(at(x,z)-.48,tide-y-3.1);
    k.round('concrete',soaked,[x,base,z],[x,p-.52,z],.70);
   }
   k.slab('rubber',0x424d46,[-11.87,p-.73,mid],[.42,1.38,.87]);
  }
  const wallTop=p+11.31;
  k.slab('concrete',0x998170,[4.42,p+3.99,-8.53],[12.96,7.93,26.27]);
  k.slab('sheet',weatheredTeal,[4.40,p+8.12,-8.67],[13.68,.29,27.21],[0,0,-.067]);
  for(const z of [-17.16,-10.13,-3.38,3.51]){
   k.slab('glass',0x637774,[-2.11,p+5.70,z],[.095,1.99,4.82]);
   k.slab('concrete',concrete,[-2.18,p+4.69,z],[.34,.15,5.06]);
  }
  const x=5.11,z=12.77;
  for(const u of [-3.12,3.12]){
   k.slab('concrete',soaked,[x+u,p+4.31,z],[1.66,8.61,10.12]);
   k.beam('iron',steel,[x+u,p+1.5,z-3.46],[x+u,wallTop,z-3.46],.40,.47);
  }
  k.slab('concrete',0xa19377,[x,p+8.23,z],[8.04,2.68,10.11]);
  k.slab('sheet',weatheredTeal,[x,wallTop+.35,z],[8.56,.35,10.71],[0,0,.071]);
  k.slab('sheet',0x88958a,[x,p+10.70,z],[8.04,1.17,10.13]);
  k.slab('glass',0x566c68,[x-4.04,p+10.71,z],[.091,.85,5.88]);
  girder(k,[-10.62,p+6.2,11.8],[3.98,p+6.2,11.8],.36,.57,oxide);
  k.beam('iron',steel,[-10.59,p+.26,11.83],[-10.59,p+6.29,11.83],.42,.51);
  k.round('iron',oxide,[x+1.93,wallTop+.42,z+1.44],[x+1.93,wallTop+4.22,z+1.44],.32);
  if(detail)for(const q of [-19.8,-12.4,-4.3,3.51,12.46,20.65]){
   k.round('iron',steel,[-11.43,p,q],[-11.43,p+.71,q],.142);
  }
 },{near:148,range:740,shadows:false,datum:tide});
}

export function buildRepairWardBerths(context){
 quayApproach(context);
 transferHall(context);
 lockWorks(context);
}
