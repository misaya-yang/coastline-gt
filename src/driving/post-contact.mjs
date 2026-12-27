// Breakaway furniture touches a local swept rectangular vehicle envelope.
// Posts absorb a bounded impulse and never become positional constraints.
const EPS=1e-9;
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

function slabEntry(x,z,dx,dz,w,l){
  const ax=Math.abs(dx)<EPS,az=Math.abs(dz)<EPS;
  if(ax&&Math.abs(x)>w||az&&Math.abs(z)>l)return Infinity;
  const a=ax?-Infinity:(-w-x)/dx,b=ax?Infinity:(w-x)/dx;
  const c=az?-Infinity:(-l-z)/dz,d=az?Infinity:(l-z)/dz;
  const enter=Math.max(0,Math.min(a,b),Math.min(c,d));
  const exit=Math.min(1,Math.max(a,b),Math.max(c,d));
  return enter<=exit?enter:Infinity;
}

function circleEntry(x,z,dx,dz,radius){
  const c=x*x+z*z-radius*radius;
  if(c<=0)return 0;
  const a=dx*dx+dz*dz,b=x*dx+z*dz,d=b*b-a*c;
  if(a<EPS||b>=0||d<0)return Infinity;
  const t=c/(-b+Math.sqrt(d));
  return t<=1?t:Infinity;
}

function roundedEntry(x,z,dx,dz,w,l,r){
  const t=Math.min(slabEntry(x,z,dx,dz,w+r,l),slabEntry(x,z,dx,dz,w,l+r));
  if(t===0)return 0;
  return Math.min(t,circleEntry(x+w,z+l,dx,dz,r),circleEntry(x+w,z-l,dx,dz,r),
    circleEntry(x-w,z+l,dx,dz,r),circleEntry(x-w,z-l,dx,dz,r));
}

export function createPostContact(track,{halfWidth:w,halfLength:l,mass}){
  // Production posts carry shared hit state (including race resets and
  // re-mounted fixtures). Only stateless replay tracks need a local latch.
  const list=[],queue=[],replayIds=new Set(),bounds={};
  const lever=Math.hypot(w,l);
  const poseHullBottom=.155,poseHullTop=1.10;

  function sweep(from,to,dt){
    if(typeof track.postContactsIn!=='function'||typeof track.hitPost!=='function')return null;
    const dx=to.x-from.x,dz=to.z-from.z,dy=to.y-from.y,da=wrap(to.yaw-from.yaw);
    if(Math.abs(dx)+Math.abs(dz)+Math.abs(da)+Math.abs(dy)<.00001)return null;
    const minX=Math.min(from.x,to.x),maxX=Math.max(from.x,to.x);
    const minZ=Math.min(from.z,to.z),maxZ=Math.max(from.z,to.z);
    // The half diagonal encloses the car in every orientation. Find nearby
    // posts before calculating the tighter, rotated box for actual contacts.
    bounds.minX=minX-lever;bounds.maxX=maxX+lever;
    bounds.minZ=minZ-lever;bounds.maxZ=maxZ+lever;
    track.postContactsIn(bounds,list);
    if(!list.length)return null;
    const yawSlack=lever*Math.abs(da);
    const c0=Math.cos(from.yaw),s0=Math.sin(from.yaw),c1=Math.cos(to.yaw),s1=Math.sin(to.yaw);
    const rx=Math.min(lever,Math.max(w*Math.abs(c0)+l*Math.abs(s0),w*Math.abs(c1)+l*Math.abs(s1))+yawSlack);
    const rz=Math.min(lever,Math.max(w*Math.abs(s0)+l*Math.abs(c0),w*Math.abs(s1)+l*Math.abs(c1))+yawSlack);
    const left=minX-rx,right=maxX+rx,near=minZ-rz,far=maxZ+rz;
    queue.length=0;

    function contactTime(post,lo,hi,r){
      let start=0,end=1;
      const bottom=lo-poseHullTop,top=hi-poseHullBottom;
      if(Math.abs(dy)<EPS){
        if(from.y<bottom||from.y>top)return Infinity;
      }else{
        const a=(bottom-from.y)/dy,b=(top-from.y)/dy;
        start=Math.max(start,Math.min(a,b));end=Math.min(end,Math.max(a,b));
        if(start>end)return Infinity;
      }

      const gapAt=t=>{
        const a=from.yaw+da*t,c=Math.cos(a),s=Math.sin(a);
        const dx0=post.x-from.x-dx*t,dz0=post.z-from.z-dz*t;
        const x=Math.max(0,Math.abs(dx0*c-dz0*s)-w),z=Math.max(0,Math.abs(dx0*s+dz0*c)-l);
        return x*x+z*z-r*r;
      };
      function bracket(a,b,depth){
        const f=b-a,m=(a+b)*.5,angle=from.yaw+da*m,c=Math.cos(angle),s=Math.sin(angle);
        const x=post.x-from.x-dx*a,z=post.z-from.z-dz*a;
        const t=roundedEntry(x*c-z*s,x*s+z*c,(-dx*c+dz*s)*f,(-dx*s-dz*c)*f,w,l,r+yawSlack*f*.5);
        if(!Number.isFinite(t))return Infinity;
        if(yawSlack<EPS)return a+t*f;
        if(gapAt(a)<=0)return a;
        if(depth===0){
          const guess=a+t*f;
          if(gapAt(guess)<=0)return guess;
          if(gapAt(m)<=0)return m;
          return gapAt(b)<=0?b:Infinity;
        }
        const first=bracket(a,m,depth-1);
        return Number.isFinite(first)?first:bracket(m,b,depth-1);
      }
      return bracket(start,end,10);
    }

    for(const post of list){
      if(post.id==null||post.hit||replayIds.has(post.id)||!Number.isFinite(post.radius)||post.radius<=0||
         !Number.isFinite(post.x)||!Number.isFinite(post.z)||!Number.isFinite(post.minY)||
         !Number.isFinite(post.maxY)||post.maxY<=post.minY)continue;
      if(post.x<left-post.radius||post.x>right+post.radius||post.z<near-post.radius||post.z>far+post.radius)continue;
      const shaft=Number.isFinite(post.shaftRadius)&&post.shaftRadius>0&&
        Number.isFinite(post.shaftMinY)&&post.shaftMinY>post.minY&&post.shaftMinY<post.maxY;
      const baseTime=contactTime(post,post.minY,shaft?post.shaftMinY:post.maxY,post.radius);
      const t=shaft?Math.min(baseTime,contactTime(post,post.shaftMinY,post.maxY,post.shaftRadius)):baseTime;
      if(!Number.isFinite(t))continue;

      const a=from.yaw+da*t,c=Math.cos(a),s=Math.sin(a);
      const rx=post.x-from.x-dx*t,rz=post.z-from.z-dz*t;
      const lx=rx*c-rz*s,lz=rx*s+rz*c;
      const px=clamp(lx,-w,w),pz=clamp(lz,-l,l);
      let nx=px-lx,nz=pz-lz;
      if(Math.abs(nx)+Math.abs(nz)<EPS){
        if(w-Math.abs(lx)<l-Math.abs(lz))nx=-Math.sign(lx||1);
        else nz=-Math.sign(lz||1);
      }
      const length=Math.hypot(nx,nz);
      const normalX=(nx*c+nz*s)/length,normalZ=(-nx*s+nz*c)/length;
      const driftX=dx/dt+da/dt*(-px*s+pz*c);
      const driftZ=dz/dt+da/dt*(-px*c-pz*s);
      const horizontal=-(driftX*normalX+driftZ*normalZ);
      // A descending chassis can land squarely on a cone, even with no
      // horizontal closing speed. Require a real upper-plane crossing.
      const landing=dy<0&&from.y+poseHullBottom>post.maxY&&
        from.y+dy*t+poseHullBottom<=post.maxY+EPS?-dy/dt:0;
      const approach=Math.max(horizontal,landing);
      if(approach<=(t<EPS ? .025 : EPS))continue; // ignore receding overlap and exact tangency
      queue.push({post,t,normalX,normalZ,approach});
    }
    if(!queue.length)return null;
    queue.sort((a,b)=>a.t-b.t);
    return queue;
  }

  function apply(from,to,vx,vz,dt){
    const contacts=sweep(from,to,dt);
    if(!contacts)return null;
    let last=null,count=0,pulse=0;
    for(const {post,normalX,normalZ,approach} of contacts){
      if(post.hit||replayIds.has(post.id))continue;
      const normalSpeed=Math.max(0,-(vx*normalX+vz*normalZ));
      const speed=Math.hypot(vx,vz);
      const step=Math.min(normalSpeed*.18,(11+Math.min(375,12.5*approach))/mass);
      const tx=speed>.025?vx/speed:-normalX,tz=speed>.025?vz/speed:-normalZ;
      const dirX=.62*tx-.38*normalX,dirZ=.62*tz-.38*normalZ;
      const d=Math.hypot(dirX,dirZ)||1;
      const event={id:post.id,x:post.x,y:post.minY,z:post.z,dirX:dirX/d,dirZ:dirZ/d,speed,impulse:step*mass};
      if(track.hitPost(post.id,event)===false)continue;
      if(!post.hit)replayIds.add(post.id);
      count++;
      pulse=Math.max(pulse,Math.min(.102,.039+.0031*approach));
      last=event;
      vx+=normalX*step;vz+=normalZ*step;
    }
    return count?{vx,vz,count,last,pulse}:null;
  }

  return {apply,reset(){replayIds.clear();}};
}
