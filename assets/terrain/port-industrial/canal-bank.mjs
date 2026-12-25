import {EAST_CANAL} from '../estuary-landform.mjs';

const mineral=[0x837f70,0x76786e,0x8d8776,0x6d756c,0x929081,0x7b7a70];
const random = (a,b)=> {
 const value=Math.sin((a+732.42)*91.37+(b-213.63)*37.16)*29341.128;
 return value-Math.floor(value);
};

function southAbutment({attach,track,ground}){
 const x0=849,z0=EAST_CANAL.centre(x0)-30.7;
 attach('East causeway / keyed south abutment and flared return',[x0,z0],0,(kit,detail,y)=>{
  const front=x=>EAST_CANAL.centre(x)-30.7+Math.max(0,x-855)*.14;
  const abut=x=>{
   const z=front(x), bearing=track.project(x,z);
   const top=Math.min(ground(x,z-6.9)+.19,bearing.y-1.14);
   return {x:x-x0,z:z-z0,cap:top-y};
  };
  const bottom=EAST_CANAL.bottom-.32-y,base=EAST_CANAL.level+.42-y;
  const point=(q,Y,offset)=>[q.x,Y,q.z+offset];
  const face=(a,b,loA,loB,hiA,hiB,toe,head,colour)=>
   kit.face('concrete',colour,[point(a,loA,toe),point(b,loB,toe),point(b,hiB,head),point(a,hiA,head)]);
  for(let x=816;x<876;x+=3.0){
   const a=abut(x),b=abut(x+3),topA=a.cap-.33,topB=b.cap-.33;
   // Broad buried toe, tidal wash line, batter and projecting load-bearing cap.
   face(a,b,bottom,bottom,base,base,2.0,1.31,0x686c61);
   face(a,b,base,base,base+.84,base+.84,1.31,.88,0x838276);
   face(a,b,base+.84,base+.84,topA,topB,.88,.04,x%9===0?0xada394:0xa19c8e);
   face(a,b,topA,topB,a.cap,b.cap,.14,.19,0xa5a399);
   kit.face('concrete',0xa6a092,[point(a,a.cap,.19),point(b,b.cap,.19),
    point(b,b.cap-.11,-1.04),point(a,a.cap-.11,-1.04)]);
   // Backfill cross-section reaches the underlying rendered shore on both sides.
   kit.face('concrete',0x888574,[point(a,a.cap-.11,-1.04),point(b,b.cap-.11,-1.04),
    point(b,Math.min(b.cap-.08,ground(x+3,front(x+3)-6.9)-y+.03),-6.9),
    point(a,Math.min(a.cap-.08,ground(x,front(x)-6.9)-y+.03),-6.9)]);
   if(detail&&x%6===0){
    const mid=abut(x+1.45),weep=Math.min(mid.cap-.8,base+1.65);
    kit.round('iron',0x6c6758,point(mid,weep,.38),point(mid,weep,.85),.139);
    kit.round('rubber',0x403f36,point(mid,weep,.84),point(mid,weep,.853),.095);
    kit.beam('iron',0x817969,point(b,base+.96,.855),point(b,topB-.02,.083),.031,.047);
   }
  }
  for(const [x,side] of [[816,-1],[876,1]]){
   const a=abut(x),next=abut(x+side*6.0);
   kit.face('concrete',0x817b71,[point(a,bottom,1.38),point(next,bottom,-6.9),
    point(next,next.cap,-6.9),point(a,a.cap,.18)]);
  }
 },{near:129,range:415,bridge:true,shadows:false});
}

/** The canal bridge runs through cut and fill. Protect the visible earth above
 * the original water, with a washout beside the downstream access stair. */
export function buildCanalArmour({T,attach,track,ground}){
 southAbutment({attach,track,ground});
 const stone = new T.IcosahedronGeometry(.56,0);
 const up = new T.Vector3(0,1,0),normal = new T.Vector3(),turn = new T.Quaternion(),spin = new T.Quaternion();
 const position = stone.attributes.position;
 for(let i=0;i<position.count;i++){
  const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
  position.setXYZ(i,x*(.96+.24*z),Math.max(-.32,y*.84)+.14*x,z+.1*y);
 }
 stone.computeVertexNormals();
 try{
  for(const [start,end,side] of [[2776,2810,-1],[2810,2849,-1],[2782,2821,1],[2821,2857,1],
   [2907,2933,-1],[2933,2962,-1],[2908,2947,1]]){
   const p=track.sample((start+end)*.5);
   attach('East cut / quarried riprap, weep band and settled toe',[p.x,p.z],0,(kit,detail,y)=>{
    const at=(s,lateral,lift=0)=>{
     const q=track.sample(s),x=q.x+side*lateral*Math.cos(q.yaw),z=q.z-side*lateral*Math.sin(q.yaw);
     return [x-p.x,ground(x,z)-y+lift,z-p.z];
    };
    // Angular stones seat into the actual slope and widen downhill. The grade
    // remains the ground mesh, so there is no second surface over its triangles.
    for(let s=start;s<end-.6;s+=2.68){
     const next=Math.min(s+2.68,end);
     for(let row=0;row<4;row++){
      const inner=(start>=2907?11.2:13.0)+row*3.75+random(s,9)*.6;
      const count=detail?6:3;
      for(let i=0;i<count;i++){
       const f=random(s+row,i),width=(.66+random(s+i,9+row)*1.23)*(1+row*.10);
       if(random(s+i,23+row)<.19+.12*Math.cos(s*.26+row*.7))continue;
       const point=at(s+(i+.17+f*.64)*(next-s)/count,inner+.24+random(s+i,3+row)*3.0);
       if(point[1]+y<EAST_CANAL.level+.14)continue;
       const color=mineral[Math.floor(f*mineral.length)];
       const x=point[0]+p.x,z=point[2]+p.z;
       normal.set(ground(x-.62,z)-ground(x+.62,z),1.24,ground(x,z-.62)-ground(x,z+.62)).normalize();
       for(let a=0;a<3;a++)point[a]-=normal.getComponent(a)*width*.118;
       turn.setFromUnitVectors(up,normal).multiply(spin.setFromAxisAngle(up,f*5.28));
       kit.add(stone,'concrete',color,point,[width,.65+f*.66,width*(.72+f*.65)],turn,.89);
      }
     }
    }
    // The sloped path sits outside the crash barrier, with a split point
    // engineered around the flood position rather than cutting the road deck.
    if(side<0&&start===2907){
     const s=2927.5;
     for(let i=0;i<7;i++){
      const d=13.7+i*.52, left=at(s-1.25,d,.086),right=at(s+1.22,d,.087);
      const h=Math.min(left[1],right[1]),n=at(s,d+.52,.092);
      if(h+y<EAST_CANAL.level+.20)continue;
      kit.beam('concrete',0x8d897a,[left[0],h+.03,left[2]],[right[0],h+.03,right[2]],Math.abs(h-n[1])+.30,.53);
      if(i%2===0)for(const side of [-1,1]){
       const foot=at(s+side*1.21,d,.06),top=[foot[0],foot[1]+1.09,foot[2]];
       kit.round('iron',0x747f78,foot,top,.048);
       if(i<6){const next=at(s+side*1.21,d+1.04,1.15);kit.round('iron',0x839087,top,next,.039);}
      }
     }
    }
   },{near:128,range:375,bridge:true,shadows:false});
  }
 }finally{stone.dispose();}
}
