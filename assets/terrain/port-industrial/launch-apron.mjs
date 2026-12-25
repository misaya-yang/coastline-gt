// Local coordinates of the Blender launch cradle. Keep the north approach
// free of cargo and ramp the tracks down to the measured slab elevation.
import {renewalSites,placement} from './renewal.mjs';

const dark=0x525750,rust=0x8f573d,steel=0x838987,cast=0x8b8c82;
function cableDrum(k,detail,x,y,z,r){
  k.round('iron',dark,[x-.52,y+r,z],[x+.52,y+r,z],r*.64);
  for(const side of [-1,1]){
    k.round('iron',rust,[x+side*.52,y+r,z],[x+side*.63,y+r,z],r);
    k.round('iron',steel,[x+side*.61,y+r,z],[x+side*.71,y+r,z],r*.24);
    if(detail){
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3;
        k.beam('iron',0x9e7559,[x+.64*side,y+r,z],
          [x+.64*side,y+r+.88*r*Math.sin(a),z+.88*r*Math.cos(a)],.06,.10);
      }
    }
  }
}
function skid(k,x,y,z){
  k.slab('iron',rust,[x,y+.17,z],[2.46,.34,1.18]);
  for(const side of [-1,1]){
    k.beam('iron',steel,[x+side*1.06,y+.22,z],[x+side*.76,y+1.55,z],.18,.32);
    k.beam('iron',dark,[x+side*1.08,y+.22,z],[x-side*.67,y+1.18,z],.10);
    k.slab('iron',0x4a453e,[x+side*.76,y+1.57,z],[.77,.16,1.22],[0,0,side*.18]);
  }
}
export function buildLaunchApron({place,ground,track}){
  const [x,z,angle]=placement(track,renewalSites.find(s=>s.id==='hull'));
  const c=Math.cos(angle),s=Math.sin(angle);
  place('South shore / slipway tracks, skids and maintenance stands',[x,z],angle,(k,detail,h)=>{
    const sample=(u,v)=>ground(x+c*u+s*v,z-s*u+c*v)-h;
    const dock=.16;
    for(const side of [-1,1]){
      const count=side===1?6:5;
      for(let i=0;i<count;i++){
        const u=(12.8+i*6)*side;
        const level=Math.max(dock,sample(u,2)+.13);
        k.slab('concrete',i%3?cast:0x817f77,[u,level-.31,-.64],[5.98,.62,10.41]);
        for(const v of [-1.47,1.47]){
          k.slab('iron',dark,[u,level+.009,v],[6.01,.04,.36]);
          k.slab('iron',steel,[u,level+.037,v],[6.00,.048,.132]);
          if(detail)for(const dir of [-1,1])for(let j=0;j<5;j++){
            k.slab('iron',0x6e675c,[u+1.2*j-2.37,level+.035,v+dir*.124],[.16,.036,.085]);
          }
        }
        k.slab('concrete',0xc5ac71,[u,level+.005,3.92],[4.81,.012,.133]);
        if(i===count-1)for(const v of [-1.47,1.47]){
          k.beam('iron',rust,[u-.51*side,level,v],[u+1.35*side,level+.98,v],.23);
          k.slab('iron',dark,[u+1.34*side,level+.53,v],[.35,1.05,.35]);
        }
        if(i===1||i===2&&side<0)skid(k,u,level,0);
      }
    }
    for(const u of [17.7,19.24,21.25,-25.36])cableDrum(k,detail,u,sample(u,-7.6)-.03,-7.6,u>21?.93:.72);
    // Tide-side material stock, braced at 4.8 m centres.
    for(const u of [-14.4,11.4]){
      const v=-14.2,base=sample(u,v)+.22;
      for(let i=-2;i<=2;i++){
        const a=u+i*4.8;
        k.slab('concrete',cast,[a,base-.27,v],[.89,.62,3.85]);
        for(const b of [-1,1])k.beam('iron',rust,[a,base,v+b*1.62],[a,base+2.65,v+b*1.62],.19);
        for(const h of [.16,1.26])k.slab('iron',dark,[a,base+h,v],[.26,.16,3.51]);
      }
      for(let j=-1;j<=1;j++)for(const height of [.65,1.75]){
        k.round('iron',j>0?0x687571:steel,[u-10.1,base+height,v+j*.91],[u+10.1+j,base+height,v+j*.91],.41);
      }
    }
  },{near:104,range:354});
}
