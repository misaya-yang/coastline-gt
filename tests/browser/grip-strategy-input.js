// Browser fixture: only controls a virtual gamepad and the production W key.
// It never sets poses, velocities, clocks in the physics solver, or lap state.
async ({sectionId,targetKmh,apexKmh,loose,hz})=>{
 const [T,{createTrack},{VEHICLE_DYNAMICS}]=await Promise.all([
  import('three'),import('/src/world/track.mjs'),import('/src/driving/physics.mjs')
 ]);
 const selected=__coastState();
 const track=createTrack(T,null,{circuitId:selected.circuitId,layout:selected.layout});
 const car=VEHICLE_DYNAMICS[selected.carModel];
 const section=track.practiceSections.find(p=>p.id===sectionId);
 const {start,apex,end}=section;
 const gate=apex-55;
 const angle=x=>Math.atan2(Math.sin(x),Math.cos(x));
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
 const side=Math.sign(angle(track.sample(apex+18).yaw-track.sample(apex-18).yaw));
 const axes=[0,0,0,0],buttons=Array.from({length:17},()=>({value:0,pressed:false}));
 const pad={id:'Grip comparison pad',index:0,mapping:'standard',connected:true,axes,buttons};
 Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad,null,null,null]});
 const gl=document.getElementById('world').getContext('webgl2');
 const meter=new Uint8Array(4);
 const canvas=document.getElementById('world');
 let strategy='early',commenced=false,wHeld=false,since=0,tick=0;
 let pictures=new Set();
 function gasKey(on){
  if(on===wHeld)return;
  wHeld=on;
  window.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code:'KeyW',bubbles:true,cancelable:true}));
 }
 function button(index,value){buttons[index].value=value;buttons[index].pressed=value>.5;}
 function commonLine(station){
  const a=track.sample(station),d=station-apex;
  const approach=smooth(-84,-59,d)*(1-smooth(-44,-23,d));
  const cut=smooth(-36,-7,d)*(1-smooth(5,30,d));
  const exit=smooth(8,31,d)*(1-smooth(38,66,d));
  const lane=side*(1.72*cut-1.40*(approach+exit));
  return {x:a.x+Math.cos(a.yaw)*lane,z:a.z-Math.sin(a.yaw)*lane};
 }
 function pedals(q,d){
  const speed=q.speed;
  if(strategy==='full')return [0,0];
  if(d>31){
   // Element of turn two is outside the first apex. The three part-throttle
   // strategies use the same safety governor on the rest of the sector.
   let limit=targetKmh;
   for(let ahead=0;ahead<=48;ahead+=4){
    const s=q.s+ahead;
    const curvature=Math.abs(angle(track.sample(s+4).yaw-track.sample(s-4).yaw))/8;
    const safe=Math.sqrt((loose?4.6:6.3)/Math.max(.0001,curvature)+7.1*ahead)*3.6;
    limit=Math.min(limit,safe);
   }
   return [clamp(.18+(limit-speed)*.081,0,1),clamp((speed-limit-.8)/17,0,.75)];
  }
  if(strategy==='early'){
   if(d< -17){
    const goal=apexKmh+Math.max(0,-d-18)*.17;
    return [.06,clamp((speed-goal)/20,0,.76)];
   }
   return [.075+.87*smooth(8,31,d),0];
  }
  if(strategy==='late'){
   if(d< -17)return [1,0];
   if(d<13)return [0,speed>apexKmh*.76?.96:0];
   return [.16+.80*smooth(13,31,d),0];
  }
  if(d< -46)return [.40,0];
  if(d<5){
   const releasing=1-smooth(-24,5,d);
   const goal=apexKmh+Math.max(0,-d-10)*.15;
   const excess=clamp((speed-goal+1.2)/18,0,1);
   return [0,(.32+.58*releasing)*releasing*excess];
  }
  return [.14+.82*smooth(5,31,d),0];
 }
 window.driveInput=()=>{
  const q=__coastState();
  if(q.mode!=='drive'||q.countdown>0){
   gasKey(false);button(6,0);button(7,0);axes[0]=0;
   return;
  }
  const [x,,z]=q.position,u=q.speed/3.6;
  const aim=commonLine(q.s+6+.43*u);
  const error=angle(Math.atan2(aim.x-x,aim.z-z)-q.yaw);
  const curvature=2*Math.sin(error)/Math.max(4,Math.hypot(aim.x-x,aim.z-z));
  const lock=.045+car.lock/(1+(u/10.3)**1.42);
  const steer=clamp(-Math.atan(car.wheelbase*curvature)/lock,-1,1);
  axes[0]=Math.abs(steer)<.002?0:Math.sign(steer)*(.13+.87*Math.abs(steer));
  if(!commenced&&q.s>=gate){commenced=true;since=q.time;}
  gasKey(strategy==='full'&&commenced);
  const [gas,brake]=commenced?pedals(q,q.s-apex):[clamp(.24+(targetKmh-q.speed)*.09,0,1),0];
  button(7,gas);button(6,brake);
 };
 window.resetStrategy=name=>{
  strategy=name;commenced=false;since=0;tick=0;pictures=new Set();
  gasKey(false);axes[0]=0;button(7,0);button(6,0);
 };
 window.strategyStop=()=>{gasKey(false);button(7,0);button(6,0);axes[0]=0;};
 window.strategyFrames=(n,collectVideo)=>{
  const frames=[],stills=[],video=[];
  for(let j=0;j<n;j++){
   advance(1,1000/hz);
   const q=__coastState();
   const {s,time,speed,gear,mode,rpm,countdown,steer,throttle,brake,driftAngle,slip,impact,onCourse,
    longitudinalAccel,lateralAccel,roadSurface,tyres,telemetry,assists,absActive,tcsActive,espActive}=q;
   if(countdown>0)continue;
   const lateral=track.project(q.position[0],q.position[2]).lateral;
   frames.push({s,time,speed,gear,rpm,mode,steer,throttle,brake,driftAngle,slip,impact,onCourse,
     longitudinalAccel,lateralAccel,roadSurface,lateral,tyres,assists,absActive,tcsActive,espActive,
     offroad:telemetry.offroad,rail:telemetry.rail});
   for(const [key,point] of [['start',start],['common-entry',gate],['turn-in',apex-18],['apex',apex],['exit',apex+28]]){
    if(pictures.has(key)||s<point-.12)continue;
    pictures.add(key);
    stills.push({key,s,time,speed,file:canvas.toDataURL('image/png').split(',')[1]});
   }
   if(collectVideo&&tick%Math.max(1,hz/30)===0)video.push(canvas.toDataURL('image/jpeg',.92).split(',')[1]);
   if(++tick%24===0)gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,meter);
   if(mode!=='drive'||time>26||commenced&&time-since>21){
    window.strategyStop();
    return {frames,stills,video,done:true};
   }
  }
  return {frames,stills,video,done:false};
 };
 return {start,apex,end,gate,entry:apex-18,exit:apex+28};
}
