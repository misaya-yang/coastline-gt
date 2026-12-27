export function createTelemetry(){
 let peak=0,rail=0,offroad=0,drift=0,distance=0,usedBoost=0,impactHeld=false,previous=null;
 let contacts=0,posts=0,hardContact=false;
 return {
  reset(){contacts=posts=0;hardContact=false;peak=rail=offroad=drift=distance=usedBoost=0;impactHeld=false;previous=null;},
  tick(s,dt){const speed=Math.abs(s.speed||0);peak=Math.max(peak,speed*3.6);
   const impact=(s.impact||0)>.13&&(s.impactMaterial==null||s.impactMaterial==='rail'||s.impactMaterial==='steel');if(impact&&!impactHeld)rail++;impactHeld=impact;
   // Keep the existing rail-only series. For the driver's summary, count
   // individual breakaways and de-bounce the larger impacts separately.
   const total=s.postHits??0;
   contacts+=total>=posts?total-posts:total;
   posts=total;
   const hard=s.impact>.12&&s.impactMaterial!=='post';
   if(hard&&!hardContact)contacts++;
   hardContact=hard;
   const onRoad=s.onCourse??(s.surface==='asphalt');
   offroad+=onRoad?0:dt;
   drift+=s.drifting&&onRoad?dt:0;
   usedBoost+=s.boostActive?dt:0;
   if(previous){const move=Math.hypot(s.x-previous.x,s.z-previous.z);if(move<=speed*dt+1.5)distance+=move;}
   previous={x:s.x,z:s.z};
  },
  snapshot(){return {peak,rail,contacts,offroad,drift,distance,usedBoost};}
 };
}
