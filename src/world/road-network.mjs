// Open edges have independent arc length, crossfall and grade. The closed
// main spline is still the common reference for signs, ranking and lap splits.
// No selected route or mutable projection cursor is shared between vehicles.
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const lerp=(a,b,t)=>a+(b-a)*t;
function smooth(a,b,x){const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);}
const cell=36,key=(x,z)=>x*65536+z;
export const offsetPoint=(p,d)=>({x:p.x+Math.cos(p.yaw)*d,z:p.z-Math.sin(p.yaw)*d});

function openEdge(T,main,def,bins,all){
 const curve=new T.CatmullRomCurve3(def.points.map(p=>new T.Vector3(...p)),false,'centripetal');
 curve.arcLengthDivisions=4096;
 curve.updateArcLengths();
 const length=curve.getLength(),count=Math.ceil(length/1.35),ds=length/count;
 const pts=Array.from({length:count+1},(_,i)=>curve.getPointAt(i/count));
 const yaw=pts.map((p,i)=>{
  const a=pts[i-1]??p,b=pts[i+1]??p;
  return Math.atan2(b.x-a.x,b.z-a.z);
 });
 const dy=yaw.slice(1).map((q,i)=>Math.atan2(Math.sin(q-yaw[i]),Math.cos(q-yaw[i])));
 const halfWidth=def.width*.5;
 const halfWidthAt=def.deadEnd?s=>lerp(halfWidth,11,smooth(length-42,length-20,s)):()=>halfWidth;
 function sample(s){
  const k=clamp(s/ds,0,count),i=Math.min(count-1,Math.floor(k)),a=pts[i],b=pts[i+1],f=k-i;
  return {x:lerp(a.x,b.x,f),y:lerp(a.y,b.y,f),z:lerp(a.z,b.z,f),yaw:yaw[i]+dy[i]*f};
 }
 const edge={...def,length,halfWidth,halfWidthAt,sample};
 const segments=[];
 for(let i=0;i<count;i++){
  const a=pts[i],b=pts[i+1],x=b.x-a.x,z=b.z-a.z;
  const segment={edge,a,x,z,inv:1/(x*x+z*z),s:i*ds,ds};
  segments.push(segment);all.push(segment);
  const ix=Math.floor((a.x+b.x)/2/cell),iz=Math.floor((a.z+b.z)/2/cell);
  // One cell of overlap is wider than both carriageways and their shoulders.
  for(let k=ix-1;k<=ix+1;k++)for(let j=iz-1;j<=iz+1;j++){
   const id=key(k,j);let list=bins.get(id);
   if(!list)bins.set(id,list=[]);
   list.push(segment);
  }
 }
 edge.project=(x,z)=>nearestEdge(segments,x,z);
 // Measure the actual splay instead of assuming a fixed fork angle. This
 // opens only the steel on the intersecting side, also at the merge.
 function mouth(atEnd){
  const at=atEnd?def.end:def.start;
  const lead=sample(atEnd?length-20:20);
  const side=Math.sign(main.projectMain(lead.x,lead.z).lateral)||def.side;
  let d=0,lo=at,hi=at;
  for(;d<length*.45;d++){
   const s=atEnd?length-d:d,p=sample(s),q=main.projectMain(p.x,p.z);
   if(d===0&&Math.hypot(p.x-q.x,p.z-q.z,p.y-q.y)>.5)throw new Error('Detached road '+def.id);
   if(d===0&&Math.abs(q.s-at)>1)throw new Error('Wrong junction station '+def.id);
   lo=Math.min(lo,q.s);hi=Math.max(hi,q.s);
   if(q.lateral*side>main.width+halfWidth+5)break;
  }
  if(d>=length*.45)throw new Error('Unresolved junction '+def.id);
  return {lo:lo-5,hi:hi+5,side,atEnd,d,at};
 }
 const entry=mouth(false),exit=def.deadEnd?null:mouth(true);
 edge.mouths=exit?[entry,exit]:[entry];
 // The approach and return of an added road may meet *at the centreline*
 // while differing by metres at the edge of the original pavement. Fit a
 // vertical curve from that lip to the surveyed grade, before sampling the
 // crossfall. A lateral blend alone can turn this discrepancy into a ramp.
 if(main.retainMainDynamics)for(const m of edge.mouths){
  const at=u=>sample(m.atEnd?length-u:u);
  const project=u=>{const p=at(u);return main.projectMain(p.x,p.z);};
  const crown=u=>{const p=project(u);return main.surfaceY(p.s,clamp(p.lateral,-main.width,main.width));};
  let lo=0,hi=m.d;
  for(let i=0;i<16;i++){
   const u=(lo+hi)*.5;
   if(project(u).lateral*m.side<main.width+halfWidth)lo=u;else hi=u;
  }
  const run=Math.min(62,length*.46-hi),end=hi+run;
  const from=crown(hi),to=at(end).y;
  const rise=(from-crown(hi-3))*run/3,fall=(at(end+2).y-at(end-2).y)*run/4;
  for(let i=0;i*ds<end;i++){
   const u=i*ds,t=(u-hi)/run;
   pts[m.atEnd?count-i:i].y=t<0?crown(u):
    lerp(from,to,t*t*(3-2*t))+t*(1-t)*((1-t)*rise-t*fall);
  }
 }
 edge.atMouth=s=>s<=entry.d+5||!!exit&&length-s<=exit.d+5;
 // Keep the actual metres near a junction. Distribute only the saved distance
 // over the interior. The dead end never earns race distance beyond the fork.
 edge.progressAt=def.deadEnd?()=>def.start:s=>def.start+s+
    (def.end-def.start-length)*clamp((s-entry.d)/(length-entry.d-exit.d),0,1);
 const segment={id:def.id,label:def.name,type:def.surface};
 edge.segmentAt=()=>segment;
 edge.surfaceType=()=>def.surface;
 function deck(s,d=0){
  const p=sample(s),w=halfWidthAt(s),a=Math.abs(d),e=clamp((a-w)/1.95,0,1);
  let y=p.y-.085*Math.min(1,a/w)**1.7-(a>w?.02+.16*e+.08*e*e:0);
  // The branch deck terminates on the actual crown of the main pavement.
  // Fade away from that grade across the first few metres of the flare.
  if(edge.atMouth(s)){
   const v=offsetPoint(p,d),q=main.projectMain(v.x,v.z),out=Math.abs(q.lateral)-main.width;
   if(out<6){
    const lip=main.surfaceY(q.s,clamp(q.lateral,-main.width,main.width));
    y=lerp(lip,y,smooth(0,6,out));
   }
  }
  return y;
 }
 edge.surfaceY=deck;
 const begin=entry.d,finish=exit?length-exit.d:length;
 edge.rails=[-1,1].map(side=>({
  id:'branch:'+def.id+':'+side,side,start:begin,end:finish,sample,
  base:s=>halfWidthAt(s)+1.83+.56*(1-smooth(0,4.6,Math.min(s-begin,exit?finish-s:Infinity)))
 }));
 if(!exit){
  const p=sample(length),r=halfWidthAt(length)+1.93;
  // A visible transverse W-beam closes the overlook. Its contact strip uses
  // exactly these same stations; the apron in front is wide enough to U-turn.
  edge.rails.push({id:'end:'+def.id,side:1,start:0,end:2*r,cap:true,base:()=>0,
   sample:s=>({...offsetPoint(p,s-r),y:p.y,yaw:p.yaw+Math.PI*.5})});
 }
 return edge;
}

function nearestEdge(segments,x,z){
 let best=Infinity,hit,f;
 for(let i=0;i<segments.length;i++){
  const q=segments[i],dx=x-q.a.x,dz=z-q.a.z;
  const u=clamp((dx*q.x+dz*q.z)*q.inv,0,1),rx=dx-u*q.x,rz=dz-u*q.z;
  const d=rx*rx+rz*rz;
  if(d<best){best=d;hit=q;f=u;}
 }
 if(!hit)return null;
 const edge=hit.edge,s=hit.s+hit.ds*f,p=edge.sample(s);
 p.s=s;p.lateral=(x-p.x)*Math.cos(p.yaw)-(z-p.z)*Math.sin(p.yaw);
 p.width=edge.halfWidthAt(s);p.distance=Math.sqrt(best);p.branchId=edge.id;
 return p;
}

export function installNetwork(T,main,definitions,{retainMainDynamics=false}={}){
 main.projectMain=main.project;
 if(retainMainDynamics)main.retainMainDynamics=true;
 const bins=new Map(),all=[];
 const branches=definitions.map(def=>openEdge(T,main,def,bins,all));
 const byId=new Map(branches.map(b=>[b.id,b]));
 if(byId.size!==branches.length)throw new Error('Duplicate road id');
 const mouths=branches.flatMap(b=>b.mouths);
 for(const gate of main.checkpoints)for(const b of branches){
  if(gate>=b.start-40&&gate<=(b.end??b.start)+60)throw new Error('Timing gate on a split road '+b.id);
 }
 main.inJunction=(s,side)=>mouths.some(m=>m.side===side&&s>=m.lo&&s<=m.hi);
 for(const m of mouths){
  const lo=m.lo/main.length,hi=m.hi/main.length;
  main.railRanges[m.side]=main.railRanges[m.side].flatMap(([a,b])=>
   b<=lo||a>=hi?[[a,b]]:[[a,lo],[hi,b]].filter(([u,v])=>(v-u)*main.length>5));
 }
 main.branches=branches;
 main.branchById=byId;
 if(!retainMainDynamics)main.crestPhysics=true;
 // A bin and its neighbours cover all bank excavation and placement
 // queries (radius < 35 m). Do not scan the full spline for each DEM post.
 const nearby=(x,z)=>{
  const list=bins.get(key(Math.floor(x/cell),Math.floor(z/cell)));
  return list?nearestEdge(list,x,z):null;
 };
 if(retainMainDynamics)main.nearbyBranch=nearby;
 main.project=(x,z)=>{
  // Avoid falling back to a full main-loop search for a vehicle hundreds
  // of metres up a shortcut. The grid lookup is shared by all four tyres.
  let b=nearby(x,z);
  const p=main.projectMain(x,z,b&&b.distance<30?Math.max(main.width+(retainMainDynamics?5:1),b.distance+3):Infinity);
  if((!b||b.distance>30)&&p&&Math.abs(p.lateral)>30)b=nearestEdge(all,x,z);
  // Select an in-lane projection on the overlap. The 20 cm clean-line
  // margin at the main edge must not turn the open fork into dirt.
  if(!b||p&&(Math.abs(p.lateral)<=main.width-.25||
      Math.abs(p.lateral)<=main.width&&b.distance>b.width-.25||
      Math.abs(p.lateral)-main.width<=b.distance-b.width&&b.distance>b.width)){
   p.branchId=null;p.branchS=0;p.width=main.width;
   return p;
  }
  const edge=byId.get(b.branchId),d=b.s;
  b.branchS=d;b.s=edge.progressAt(d);
  // The two longitudinal coordinates need not agree at an oblique cut.
  // Carry the main-road station through the common pavement and converge
  // to race progress as the roads separate. Never stretch physical branchS.
  if(retainMainDynamics&&p&&edge.atMouth(d)&&!edge.deadEnd){
   b.s=lerp(p.s,b.s,smooth(0,5,Math.abs(p.lateral)-main.width));
  }
  if(edge.deadEnd&&d>=edge.length-1e-5&&b.distance>b.width)b.lateral=Math.sign(b.lateral||1)*b.distance;
  return b;
 };
}

// Take a physical look-ahead along the occupied edge. At a merge continue
// on the main road. On the spur, never wrap the far end onto the entry.
export function roadAhead(track,pose,delta){
 const edge=pose.branchId&&track.branchById?.get(pose.branchId);
 if(!edge)return track.sample(pose.s+delta);
 const d=pose.branchS+delta;
 if(d<0)return track.sample(edge.start+d);
 if(d>edge.length&&!edge.deadEnd)return track.sample(edge.end+d-edge.length);
 return edge.sample(d);
}
export function roadSupport(track,pose,lateral=pose.lateral,offset=0){
 const edge=pose.branchId&&track.branchById?.get(pose.branchId);
 return edge?edge.surfaceY(pose.branchS+offset,lateral):track.surfaceY(pose.s+offset,lateral);
}
