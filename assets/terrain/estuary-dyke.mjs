import {vergeStoneGeometry} from './arid-verge.mjs';

export function buildEstuaryDyke({T,place,ground}){
  const stone=vergeStoneGeometry(T,2,false);
  try{
    for(const [x,z,length,yaw] of [
      [-249,-804,76,-.21],[-251,-738,56,.04],[-238,-679,57,.26],
      [26,-921,56,Math.PI*.48],[142,-974,62,Math.PI*.39],
      [206,-980,67,Math.PI*.48],[273,-970,50,Math.PI*.51]
    ]){
      place('South dyke / riprap and crest maintenance path',[x,z],yaw,(k,detail,y)=>{
        const cos=Math.cos(yaw),sin=Math.sin(yaw);
        const at=(dx,dz)=>ground(x+cos*dx+sin*dz,z-sin*dx+cos*dz)-y;
        for(let s=-length*.5;s<length*.5;s+=4.5){
          const a=at(0,s),b=at(0,s+4.5);
          const crest=Math.min(a,b)+.87;
          k.slab('concrete',0x8e8e7e,[0,crest-.29,s+2.3],[2.32,.58,4.5]);
          k.slab('concrete',0x777b72,[0,crest+.032,s+2.3],[2.26,.068,4.51]);
          for(const side of [-1,1]){
            const h=at(side*2.65,s+2.3)-.13,h1=at(side*2.60,s+4.5)-.13;
            const face=[
              [side*1.15,crest-.11,s],[side*2.70,h,s],[side*2.70,h1,s+4.5],[side*1.15,crest-.11,s+4.5]
            ];
            k.face('concrete',0x777c72,side<0?face:face.reverse());
          }
          if(detail)for(let i=0;i<6;i++){
            const side=i%2?1:-1,d=side*(1.37+(i%3)*.46),along=s+.76*i;
            const h=at(d,along)+.45-(Math.abs(d)-1.37)*.31;
            const scale=.73+.26*Math.abs(Math.sin(s*4.94+i*9.99));
            k.add(stone,'concrete',i%3?0x808478:0x888a80,[d,h,along],[scale,scale,scale*1.31],[.29,1.13*i,.14],.52);
          }
        }
        for(let s=-length*.46;s<length*.48;s+=13.5){
          k.slab('iron',0x828679,[0,at(0,s)+1.15,s],[.091,1.15,.096]);
          k.slab('paint',0xaaa488,[0,at(0,s)+1.64,s],[.101,.18,.106]);
        }
      },{near:119});
    }
  }finally{stone.dispose();}
}
