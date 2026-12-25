import {assembly} from './geometry.mjs';
import {MERIDIAN_BERTH} from '../port-quay.mjs';

// A ship-to-store conveyor joins the existing elevator to a receiving
// hopper on the pier. The glazed cab above the grain bins remains clear.
// Both abutments are in the environment, outside the crash barriers.
export function grainGallery(T,materials,track,elevator,{low=false}={}){
 if(!elevator)return null;
 const q=track.sample(elevator.s);
 const west=-274.94,east=elevator.x-9.42;
 const centre=elevator.z-.69+9.42*Math.sin(q.yaw);
 const span=east-west,bottom=MERIDIAN_BERTH.deck;
 const receiving=13.98,store=elevator.y+20.75;
 const slope=(store-receiving)/span;
 const at=x=>receiving+x*slope;
 const sideClearance=x=>{
  const p=track.sample(track.project(x,centre).s);
  return Math.hypot(p.x-x,p.z-centre);
 };
 if(span<36||span>65||[west,east].some(x=>sideClearance(x)<track.width+9))return null;
 const k=assembly(T,materials,{segments:low?6:9});
 const grey=0x81847b,oxide=0x7c5241,blue=0x385359,shade=0x494c48,cream=0xb6ad8c,ochre=0xbf873b;
 const col=[0x64726b,0x8f9180,0xa5a78d,0x888c82];
 const rod=(a,b,width,tone=blue,height=width)=>k.beam('metal',tone,a,b,width,height);
 const side=(x,y,z)=>[x,at(x)+y,z];
 const posts=[-2.81,2.81],width=2.14;
 for(const x of posts)for(const z of [-width,width]){
  k.slab('concrete',0x978f77,[x,bottom+.35,z],[1.24,.74,1.2]);
  k.slab('metal',oxide,[x,bottom+.76,z],[.94,.13,.89]);
  rod([x,bottom+.79,z],[x,at(x)+.18,z],.45,blue,.40);
  k.slab('paint',ochre,[x,bottom+1.25,z],[.47,.74,.425]);
  for(const y of [bottom+5.6,bottom+9.3]){
   k.slab('metal',grey,[x,y,z],[.52,.24,.52]);
  }
 }
 for(const z of [-width,width]){
  for(const [a,b] of [[bottom+.84,bottom+5.6],[bottom+5.6,bottom+9.3],[bottom+9.3,receiving]]){
   rod([posts[0],a,z],[posts[1],b,z],.16);
   rod([posts[1],a,z],[posts[0],b,z],.134);
   rod([posts[0],b,z],[posts[1],b,z],.23);
  }
 }
 // Low apron for the road hopper, with a clear truck-width passage below.
 for(const x of posts){
  for(const y of [bottom+5.6,bottom+9.3,receiving])rod([x,y,-width],[x,y,width],.29);
  rod([x,bottom+5.6,-width],[x,bottom+9.3,width],.16,grey);
  rod([x,bottom+5.6,width],[x,bottom+9.3,-width],.16,grey);
 }
 k.profile('sheet',grey,[[-1.78,12.9],[-1.78,10.72],[-.54,8.59],[.64,8.59],[1.83,10.72],[1.83,12.9]],4.5);
 k.slab('metal',shade,[0,8.07,0],[1.59,1.21,1.22]);
 k.slab('metal',blue,[0,receiving,0],[6.93,.53,5.24]);
 k.slab('sheet',0x9a9c8c,[-.48,receiving+2.28,0],[5.03,4.15,4.76]);
 k.slab('metal',blue,[-.48,receiving+4.42,0],[5.71,.21,5.11]);
 k.slab('glass',0x41565c,[-.48,receiving+2.97,-2.39],[4.67,1.06,.115]);
 for(const x of [-2.48,-1.48,-.48,.52,1.52])
  k.slab('metal',grey,[x,receiving+2.97,-2.48],[.092,1.22,.087]);
 // A service deck on the transverse truss leaves the inclined conveyor
 // enclosed. Slope, idler pitch, floor joists and guards share a datum.
 const bays=12,length=span/bays;
 for(const z of [-1.43,1.43]){
  for(const h of [0,2.96])rod(side(1,h,z),side(span,h,z),.25,blue,.21);
  for(let i=1;i<=bays;i++){
   const x=length*i;
   rod(side(x,0,z),side(x,2.94,z),.144,grey);
   const x0=Math.max(2,x-length);
   rod(side(x0,i%2?0:2.96,z),side(x,i%2?2.96:0,z),.17,i%3===0?grey:blue);
   if(!low)for(const h of [.14,2.83])k.slab('metal',shade,side(x,h,z),[.41,.42,.25]);
  }
 }
 for(let i=1;i<=bays;i++){
  const x=length*i;
  rod(side(x,-.04,-1.6),side(x,-.04,1.6),.18,blue,.27);
  const dye=col[i%col.length];
  rod(side(x-length,.23,0),side(x,.23,0),.14,shade,2.89);
  if(!low){
   rod(side(x-length,2.87,.04),side(x,2.87,.04),.119,dye,3.35);
   rod(side(x-length,.76,-1.37),side(x,.76,-1.37),.055,ochre);
   rod(side(x-length,1.31,-1.37),side(x,1.31,-1.37),.063,ochre);
   for(const u of [.31,.66]){
    rod(side(x-length*u,.22,-1.37),side(x-length*u,1.32,-1.37),.054,ochre);
   }
  }
 }
 // Brackets carry a pair of dust extraction lines under the weather skin.
 const rise=Math.atan(slope);
 k.slab('sheet',cream,side(span*.5,1.29,.42),[Math.hypot(span,store-receiving),1.58,1.49],[0,0,rise]);
 if(!low){
  for(const h of [1.95,2.31])k.round('metal',grey,side(2,h,-.86),side(span,h,-.86),.132);
  for(const x of [-2.35,-1.78])rod([x,bottom+.62,-2.65],[x,receiving+1.36,-2.65],.057,ochre);
  for(let y=bottom+.72;y<receiving+.61;y+=.319)rod([-2.35,y,-2.65],[-1.78,y,-2.65],.045,grey);
  for(let y=bottom+1.25;y<receiving;y+=2.1)rod([-2.08,y,-2.65],[-2.08,y,-2.15],.092,grey);
  k.slab('metal',blue,[-1.91,receiving+.18,-2.55],[2.75,.14,1.19]);
  for(const x of [-3.12,-.72])rod([x,receiving+.18,-3.03],[x,receiving+1.33,-3.03],.06,ochre);
  rod([-3.12,receiving+1.33,-3.03],[-.72,receiving+1.33,-3.03],.06,ochre);
 }
 const group=k.finish('Meridian / ship-to-store gallery');
 group.position.set(west,0,centre);
 group.userData.belt={west,east,centre,receiving,store,bottom};
 for(const mesh of group.children)mesh.castShadow=true;
 return group;
}
