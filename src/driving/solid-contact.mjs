// Continuous contact against a fixed vertical cross section. Use the car's
// real plan-view extents, not a circle around its centre. The moving frame
// is X right across the chassis, Z forward. Y is measured from the road.
const EPS=1e-7,SKIN=.0015;
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

export function createSolidContact(track,{halfWidth:w,halfLength:l,height=1.22,clearance=.12}){
 const lever=Math.hypot(w,l),list=[],bounds={};
 const plane={nx:0,nz:0},start={},end={};
 // A positive result is a free separating distance along the reported
 // normal (obstacle towards car). Inside, use the least penetration axis.
 function gap(body,x,z,yaw){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  if(body.radius){
   const dx=x-body.x,dz=z-body.z;
   const u=dx*c-dz*s,v=dx*s+dz*c;
   let a=u-clamp(u,-w,w),b=v-clamp(v,-l,l);
   let d=Math.hypot(a,b);
   if(d>EPS){a/=d;b/=d;}
   else if(Math.abs(u)-w>Math.abs(v)-l){a=u<0?-1:1;b=0;d=Math.abs(u)-w;}
   else{a=0;b=v<0?-1:1;d=Math.abs(v)-l;}
   plane.nx=a*c+b*s;plane.nz=b*c-a*s;
   return d-body.radius;
  }
  const p=body.points,axes=body.planes;
  let best=-Infinity;
  for(let i=0;i<axes.length;i+=3){
   const nx=axes[i],nz=axes[i+1],r=w*Math.abs(nx*c-nz*s)+l*Math.abs(nx*s+nz*c);
   const d=x*nx+z*nz-axes[i+2]-r;
   if(d>best){best=d;plane.nx=nx;plane.nz=nz;}
  }
  for(let i=0;i<2;i++){
   const nx=i?s:c,nz=i?c:-s,extent=i?l:w;
   let low=Infinity,high=-Infinity;
   for(let k=0;k<p.length;k+=2){
    const loc=(p[k]-x)*nx+(p[k+1]-z)*nz;
    low=Math.min(low,loc);high=Math.max(high,loc);
   }
   if(low-extent>best){best=low-extent;plane.nx=-nx;plane.nz=-nz;}
   if(-high-extent>best){best=-high-extent;plane.nx=nx;plane.nz=nz;}
  }
  return best;
 }
 function sweep(from,to){
  const index=track.worldSolids;
  if(!index)return null;
  const dx=to.x-from.x,dz=to.z-from.z,dy=to.y-from.y;
  const angle=wrap(to.yaw-from.yaw),turn=lever*Math.abs(angle);
  if(!Number.isFinite(dx+dz+dy+turn))return null;
  const cx=Math.abs(Math.cos(from.yaw)),sz=Math.abs(Math.sin(from.yaw));
  const rx=Math.min(lever,w*cx+l*sz+turn),rz=Math.min(lever,w*sz+l*cx+turn);
  bounds.minX=Math.min(from.x,to.x)-rx;bounds.maxX=Math.max(from.x,to.x)+rx;
  bounds.minZ=Math.min(from.z,to.z)-rz;bounds.maxZ=Math.max(from.z,to.z)+rz;
  index.query(bounds,list);
  if(!list.length)return null;
  // The undertray at the leading axle can sit below the car centre on
  // descents. Bound its vertical span, then clip against the inclined
  // floor/roof plane as well so the raised end does not catch a low kerb.
  const slope=Math.tan(from.roadPitch||0),bank=Math.tan(from.roadBank||0);
  const rise=l*Math.abs(slope)+w*Math.abs(bank);
  const sn=Math.sin(from.yaw),cs=Math.cos(from.yaw);
  const gx=sn*slope+cs*bank,gz=cs*slope-sn*bank;
  const angularMargin=turn*Math.hypot(slope,bank);
  let first=null;
  for(let i=0;i<list.length;i++){
   const body=list[i];
   const low=body.minY-height-from.y-rise,high=body.maxY-clearance-from.y+rise;
   let t=0,limit=first?.t??1;
   if(Math.abs(dy)<EPS){if(low>0||high<0)continue;}
   else{
    t=Math.max(t,(dy>0?low:high)/dy);
    limit=Math.min(limit,(dy>0?high:low)/dy);
   }
   if(t>limit)continue;
   if(rise>EPS){
    // Support of the obstacle along the grade. A plane's relative
    // velocity is constant within one physics step, even in reverse.
    let bottom,top;
    if(body.radius){
     const mid=(body.x-from.x)*gx+(body.z-from.z)*gz;
     const r=body.radius*Math.hypot(gx,gz);
     bottom=mid-r;top=mid+r;
    }else{
     bottom=Infinity;top=-Infinity;
     for(let k=0;k<body.points.length;k+=2){
      const h=(body.points[k]-from.x)*gx+(body.points[k+1]-from.z)*gz;
      bottom=Math.min(bottom,h);top=Math.max(top,h);
     }
    }
    const floor=body.minY-height-from.y-top-angularMargin;
    const ceiling=body.maxY-clearance-from.y-bottom+angularMargin;
    const delta=dy-dx*gx-dz*gz;
    if(Math.abs(delta)<EPS){if(floor>0||ceiling<0)continue;}
    else{
     t=Math.max(t,(delta>0?floor:ceiling)/delta);
     limit=Math.min(limit,(delta>0?ceiling:floor)/delta);
     if(t>limit)continue;
    }
   }
   // Separation cannot close faster along this *fixed world axis* than
   // translation towards the plane plus the speed of the outside corner.
   // Re-evaluate at the next possible contact, including a corner sweep
   // with no translation at all. No speed-dependent sampling interval.
   for(let step=0;step<48&&t<=limit+EPS;step++){
    const d=gap(body,from.x+dx*t,from.z+dz*t,from.yaw+angle*t);
    const {nx,nz}=plane;
    const approach=-nx*dx-nz*dz;
    if(d<.00003){
     // An existing contact must not glue a car to the obstacle in reverse.
     if(t===0&&approach<=turn&&gap(body,to.x,to.z,to.yaw)>d+EPS&&
        (dx*nx+dz*nz>=-EPS||turn>0&&approach<=turn&&
         gap(body,from.x+dx*.01,from.z+dz*.01,from.yaw+angle*.01)>d))break;
     if(!first||t<first.t-EPS||Math.abs(t-first.t)<EPS&&approach>first.approach){
      first={object:body,nx,nz,t:Math.min(t,1),depth:Math.max(0,-d),approach};
     }
     break;
    }
    const speed=approach+turn;
    if(speed<=EPS)break;
    t+=d/speed;
   }
  }
  return first;
 }
 function slide(from,to,vx,vz){
  if(!track.worldSolids)return null;
  let hit=sweep(from,to);
  if(!hit)return null;
  Object.assign(start,from);Object.assign(end,to);
  let peak=0,dominant=hit;
  for(let n=0;n<4&&hit;n++){
   const {nx,nz,t}=hit;
   const speed=Math.max(0,-(vx*nx+vz*nz));
   if(speed>peak){peak=speed;dominant=hit;}
   // Tangential speed is reserved for a scrape. A square hit stops the
   // normal component. Never let rebound inject speed on persistent contact.
   vx+=speed*nx;vz+=speed*nz;
   const dx=end.x-start.x,dz=end.z-start.z;
   const push=SKIN+Math.min(.045,hit.depth);
   start.x+=dx*t+push*nx;start.z+=dz*t+push*nz;
   start.y+=t*(end.y-start.y);
   start.yaw+=t*wrap(end.yaw-start.yaw);
   const into=Math.min(0,dx*nx+dz*nz);
   end.x=start.x+(1-t)*(dx-into*nx);end.z=start.z+(1-t)*(dz-into*nz);
   end.yaw=start.yaw;
   if(Math.abs(end.x-start.x)+Math.abs(end.z-start.z)<EPS)break;
   hit=sweep(start,end);
   if(n===3&&hit){end.x=start.x;end.z=start.z;vx=vz=0;}
  }
  return {x:end.x,z:end.z,yaw:end.yaw,vx,vz,peak,hit:dominant};
 }
 return {sweep,slide};
}
