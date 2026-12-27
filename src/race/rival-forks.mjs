// Rivals plan in metres of road travelled, not the equivalent main-road
// station used to rank a race. An open edge gets a braking approach and a
// run-out, including the first main-road corner beyond the merge.
const apron=300;
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

export function surveyLine(track,edge=null){
 const start=edge?edge.start-apron:0,extent=edge?edge.length+2*apron:track.length;
 const count=Math.max(32,Math.ceil(extent/3)),ds=extent/count;
 const origin=edge?.start??0,exit=origin+(edge?.length??0),saving=(edge?.end??0)-exit;
 const onEdge=s=>s>=origin&&s<=exit;
 const sample=edge?s=>onEdge(s)?edge.sample(s-origin):track.sample(s>exit?s+saving:s):track.sample.bind(track);
 const surface=edge?s=>onEdge(s)?edge.surface:track.surfaceType?.(s>exit?s+saving:s):track.surfaceType?.bind(track);
 function read(a,s){
  const ix=(edge?clamp(s-start,0,extent-ds):((s%extent)+extent)%extent)/ds;
  const n=Math.min(count-1,Math.floor(ix));
  return a[n]+(a[(n+1)%count]-a[n])*(ix-n);
 }
 function turn(s,h){
  // At a shared apron two survey tangents can meet at an angle. Estimate
  // the turn over a wheel path through that open pavement, never a zero-
  // radius kink, while retaining the tight-radius samples on either road.
  if(edge&&Math.min(Math.abs(s-origin),Math.abs(s-exit))<14)h=Math.max(h,15);
  return angle(sample(s+h).yaw-sample(s-h).yaw)/(2*h);
 }
 const curves=Float64Array.from({length:count},(_,i)=>turn(start+i*ds,4.5));
 const severity=Float64Array.from(curves,(k,i)=>Math.max(
  Math.abs(k),.85*Math.abs(turn(start+i*ds,2.6)),.95*Math.abs(turn(start+i*ds,9))));
 const grade=Float64Array.from({length:count},(_,i)=>(sample(start+i*ds+4).y-sample(start+i*ds-4).y)/8);
 return {edge,start,count,ds,read,sample,surface,curves,severity,grade};
}

// Commit before the braking point. Bias towards the shorter climb. A
// downhill gravel shelf needs a larger braking reserve, especially in rain.
// These preferences affect the decision only. Grip comes from the tyres.
function choose(edge,style,q){
 const saving=1-edge.length/(edge.end-edge.start);
 const loose=/gravel/i.test(edge.surface),wet=q.wetness||0;
 const affinity=q.driveLayout==='AWD'?(loose?.09:.025):0;
 const narrow=(8-edge.width)*.055;
 const climb=(edge.sample(edge.length).y-edge.sample(0).y)/edge.length;
 return style.risk+affinity+saving*.52+climb*.35>.56+narrow+(loose?.10:0)+wet*.1;
}

export function navigateFork(unit){
 const {state:q,forks,style,plan}=unit;
 plan.forkId=null;
 for(const option of forks){
  const b=option.line.edge;
  if(q.s<b.start-240||q.s>b.end+65)continue;
  if(option.take==null)option.take=choose(b,style,q);
  // A nudge through an open fork can change the road actually reached.
  // Follow the road reached without steering back through a closed rail.
  let pose=q;
  const [entry,exit]=b.mouths;
  if(q.branchId===b.id){
   option.take=true;
   pose={s:b.start+q.branchS,lateral:q.lateral,roadYaw:q.roadYaw};
  }else if(option.take&&q.s>=b.start&&q.s<=b.end){
   // Projection favours the main road in the overlapping pavement. Use
   // local heading and lane coordinates here so the turn into the branch
   // isn't mistaken for running off the outside of the main carriageway.
   const hit=q.s>entry.hi&&q.s<exit.lo?null:b.project(q.x,q.z);
   if(!hit||hit.distance>b.halfWidth+1)option.take=false;
   else pose={s:b.start+hit.s,lateral:hit.lateral,roadYaw:hit.yaw};
  }
  const onCut=option.take&&q.s<=b.end;
  if(onCut)plan.forkId=b.id;
  // Reserve opposite sides of the shared approach and run-out. Ease into
  // the chosen lane over several car lengths before steering round the Y.
  const entering=q.s<b.start+(b.end-b.start)*.5;
  const mouth=entering?entry:exit,d=mouth.at-q.s;
  const split=entering?clamp((95-d)/60,0,1)*clamp((d+32)/28,0,1):
   clamp((78-d)/55,0,1)*clamp((d+60)/45,0,1);
  const lane=mouth.side*(option.take?(entering?1.28:1.62):-1.85);
  return {pose,option:onCut?option:null,lane,split,entering};
 }
 return null;
}

// A car can be on the same road as us, on an unrelated deck at the same
// race progress, or converging at the open merge. Only the first and last
// cases can affect our steering or pedals. Keep all traffic read-only.
export function inSight(track,edge,pose,pace,p,merge){
 const other=p.edge;
 if(edge===other)return edge?{...p,s:edge.start+p.d}:p;
 if(edge&&other)return null;
 const b=edge||other;
 const fromBranch=!!edge;
 const [entry,exit]=b.mouths;
 if(Math.abs(p.lateral)>(other?b.halfWidth:track.width)+p.wide)return null;
 if(fromBranch){
  if(p.s<=b.start)return p;
  if(p.s>=b.end)return {...p,s:p.s-b.end+b.start+b.length};
  if(p.s>entry.hi&&p.s<exit.lo)return null;
 }else if(!b.atMouth(p.d))return null;
 // One lead-in, two parallel roads and one run-out. Far down the divided
 // section even equal times-to-exit are not yet a reason to lift.
 const remaining=(fromBranch?b.start+b.length:b.end)-pose.s;
 const ahead=fromBranch?b.end-p.s:b.length-p.d;
 if(remaining>0&&ahead>0&&remaining<=exit.d&&ahead<=exit.d&&pace>3&&p.pace>3){
  const us=remaining/pace,them=ahead/p.pace;
  // At a tie the car entering from the side road yields. If one has
  // already cleared the merge by a full headway, neither must lift.
  if(us<2.1&&us-them>=(fromBranch?-.18:.18)&&us-them<.78){
   const target=Math.max(Math.min(9,p.pace*.7),remaining/(them+.78));
   if(target<merge.speed){merge.speed=target;merge.id=p.id;}
  }
 }
 if(Math.abs(p.s-pose.s)>100+b.end-b.start-b.length)return null;
 if(!Number.isFinite(p.x)||!Number.isFinite(p.z))return null;
 const hit=fromBranch?b.project(p.x,p.z):track.projectMain(p.x,p.z);
 if(fromBranch?hit.distance>b.halfWidth+2:Math.abs(hit.lateral)>track.width+2)return null;
 const yaw=p.roadYaw-hit.yaw,cos=Math.cos(yaw),sin=Math.sin(yaw);
 return {...p,s:hit.s+(fromBranch?b.start:0),lateral:hit.lateral,
  pace:p.pace*cos-p.lateralSpeed*sin,lateralSpeed:clamp(p.pace*sin+p.lateralSpeed*cos,-9,9)};
}
