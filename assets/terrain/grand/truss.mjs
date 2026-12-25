// A continuous through truss on the eastern crossing of Alder Creek. Plates
// and uprights follow the approach grade as well as the bend of the deck.
import {station} from './fabrication.mjs';

import {alderBridge} from '../../track/grand-crossings.mjs';
const {centre:crossing,halfSpan}=alderBridge;
export function creekTruss({track,low,block,beam,pad}){
 const red=0x823934,lip=0x995040,web=0x753734,dark=0x4a3d33;
 const N=10,W=9.16;
 const s=i=>crossing+halfSpan*(2*i/N-1);
 const pt=(i,d,h)=>{
  const p=station(track,s(i),d);p[1]+=h;return p;
 };
 const top=i=>8.4+1.47*Math.sin(Math.PI*i/N);
 for(let i=0;i<=N;i++){
  const yaw=track.sample(s(i)).yaw;
  for(const side of [-1,1]){
   const x=W*side,h=top(i);
   const at=(dx,y)=>pt(i,x+dx,y);
   if(!i||i===N){
    pad(at(0,-.62),2.94,3.9,yaw);
    block('base',0x918d80,at(0,-.38),2.9,.54,3.81,yaw);
    block('zinc',dark,at(0,-.08),1.64,.22,1.46,yaw);
   }
   block('steel',red,at(0,(h-1.13)/2),.42,h+1.23,.48,yaw);
   for(const flange of [-1,1]){
    block('steel',lip,at(.227*flange,(h-.27)/2),.065,h+.4,.60,yaw);
    for(const y of [.67,h-.37])block('steel',web,at(.282*flange,y),.07,1.31,1.22,yaw);
   }
   // Knee braces and transverse portal. Keep the chase camera and the
   // entire width of the driving lane clear below the upper chords.
   beam('steel',red,at(0,h-2.24),pt(i,(W-2.13)*side,h-.14),.31,.36);
   if(!low){
    // Short lower battens brace the angle sections between portal and deck.
    for(let k=0;k<4;k++){
     const y=1.93+1.21*k;
     block('steel',web,at(-.265*side,y),.038,.29,.60,yaw);
     for(const sign of [-1,1]){
      const m=at(-.296*side,y);m[0]+=.21*sign*Math.sin(yaw);m[2]+=.21*sign*Math.cos(yaw);
      block('zinc',0x4d3c32,m,.038,.078,.078,yaw);
     }
    }
    for(const y of [.28,.68,1.08,h-.78,h-.34,h+.10])for(const d of [-.39,.39]){
     const m=at(-.334*side,y);m[0]+=d*Math.sin(yaw);m[2]+=d*Math.cos(yaw);
     block('zinc',0x534a3e,m,.05,.088,.09,yaw);
    }
   }
   if(i===N)continue;
   const next=(dx,y)=>pt(i+1,x+dx,y);
   const rise=i%2===0;
   beam('steel',red,at(0,rise?.44:h-.28),next(0,rise?top(i+1)-.28:.44),.438,.34);
   for(const f of [-1,1])beam('steel',lip,at(.223*f,rise?.44:h-.28),next(.223*f,rise?top(i+1)-.28:.44),.057,.39);
   for(const [y,height] of [[-.6,1.08],[.06,.105],[-1.24,.14]]){
    beam('steel',y===-.6?web:red,at(0,y),next(0,y),.58,height);
   }
   beam('steel',red,at(0,h),next(0,top(i+1)),.74,.52);
   beam('steel',lip,at(0,h+.30),next(0,top(i+1)+.30),.83,.082);
   beam('wire',dark,at(0,1.22),next(0,1.22),.078,.078,true);
   beam('steel',web,at(0,h+.1),pt(i+1,-x,top(i+1)+.10),.16,.19);
   if(side===1)for(let k=0;k<4;k++){
    const a=i+k*.25,b=a+.25;
    block('base',0x777568,pt((a+b)*.5,0,-.66),18.2,.57,2.48,track.sample(s((a+b)*.5)).yaw);
   }
  }
  beam('steel',red,pt(i,-W,top(i)),pt(i,W,top(i)),.42,.69);
  beam('steel',dark,pt(i,-W,-1.13),pt(i,W,-1.13),.33,.68);
  if(!i||i===N){
   block('steel',web,pt(i,0,top(i)-.83),18.3,.41,.42,yaw);
   for(let k=0;k<14;k++){
    const u=(2*k/14-1)*W,v=u+W/7;
    beam('steel',red,pt(i,u,top(i)-(k%2?.73:0)),pt(i,v,top(i)-(k%2?0:.73)),.103,.125);
   }
   for(const side of [-1,1]){
    const p=pt(i,side*8.79,1.58);
    block('zinc',0xe0b23d,p,.58,1.44,.075,yaw);
    for(let j=-1;j<=1;j++){
     const y=pt(i,side*8.79,1.58+j*.394);
     block('zinc',0x2f2c24,[y[0]-.05*Math.sin(yaw),y[1],y[2]-.05*Math.cos(yaw)],.64,.177,.035,yaw,.47*side);
    }
   }
  }
 }
}
