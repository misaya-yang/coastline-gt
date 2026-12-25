// Deterministic game loop: points are earned by travelled contact and time,
// not frame count or toggling Shift. A heavy crash loses only the active chain.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function createSkillChain(){
 let total=0,raw=0,multi=1,ttl=0,best=0,last='',serial=0,age=0,heldImpact=false;
 let drift=0,speed=0,near=0,air=0,nearLatch=false,airLatch=false,cooldown=0,old=null;
 function clear(){raw=0;multi=1;ttl=0;drift=speed=near=air=0;nearLatch=airLatch=false;old=null;}
 function reset(){clear();total=best=serial=age=0;last='';heldImpact=false;cooldown=0;}
 function add(kind,points){if(cooldown>0||points<=0)return;raw+=points;multi=Math.min(5,1+Math.floor(raw/250)*.25);ttl=4;last=kind;serial++;best=Math.max(best,Math.round(raw*multi));}
 function bank(){if(raw>0){total+=Math.round(raw*multi);last='bank';serial++;}clear();}
 function drop(){if(raw>0){last='lost';serial++;}clear();cooldown=.85;}
 function tick(s,h,{wreckage=0,nearRail=false}={}){
  if(!(h>0&&h<=.15))return;
  age+=h;cooldown=Math.max(0,cooldown-h);
  const velocity=Math.abs(s.speed||0),move=old?Math.hypot(s.x-old.x,s.z-old.z):velocity*h;
  if(old&&move>Math.max(2,velocity*h*3+.5)){drop();old={x:s.x,z:s.z};return;}
  old={x:s.x,z:s.z};
  const on=s.onCourse??s.surface==='asphalt',hit=(s.impact||0)>.46;
  if(hit&&!heldImpact)drop();heldImpact=hit;
  if(ttl>0){ttl-=h;if(ttl<=0)bank();}
  if(cooldown>0)return;
  const theta=Math.abs(s.driftAngle||0);
  if(on&&velocity>8&&s.drifting&&theta>.10&&move>.001){drift+=h*(.75+Math.min(.6,theta));while(drift>=.65){drift-=.65;add('drift',55);}}
  else drift=Math.max(0,drift-h*2);
  if(on&&velocity>39&&move>.001){speed+=h;while(speed>=1.1){speed-=1.1;add('speed',65);}}
  else speed=Math.max(0,speed-h*1.5);
  if(on&&nearRail&&!hit&&(s.impact||0)<.07&&velocity>14){near+=h;if(near>.24&&!nearLatch){nearLatch=true;add('near',85);}}
  else{near=0;nearLatch=false;}
  if(s.airborne===true&&velocity>10){air+=h;if(air>.12&&!airLatch){airLatch=true;add('air',110);}}
  else {air=0;airLatch=false;}
  if(wreckage>0&&velocity>5)add('wreck',60*Math.min(3,wreckage));
 }
 return {tick,reset,bank,drop,snapshot:()=>({total,raw,multi,ttl:clamp(ttl,0,4),best,last,serial,active:raw>0})};
}
