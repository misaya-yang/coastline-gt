// Freight viaduct along the far side of the turning dock. The spans, pylons,
// approaches and cable fans are a single service route across the basin.
const concrete=0xada994,soffit=0x6c736f,steel=0x69777a,oxide=0xa76850;
function bridge(k,detail){
  const deck=x=>Math.max(2.44,19.06-.094*Math.max(0,Math.abs(x)-104));
  for(let x=-280;x<280;x+=8){
    const a=deck(x),b=deck(x+8),lowEdge=Math.min(a,b);
    k.beam('concrete',soffit,[x-.02,a-1.38,0],[x+8.02,b-1.38,0],2.39,10.65);
    k.beam('concrete',0x7d8681,[x-.02,a-.21,0],[x+8.02,b-.21,0],.46,13.29);
    for(const sign of [-1,1]){
      const side=sign*6.39;
      k.beam('concrete',concrete,[x-.02,a+.36,side],[x+8.02,b+.36,side],.81,.46);
      if(detail)k.beam('iron',steel,[x,a+1,side],[x+8,b+1,side],.106,.095);
    }
    if(Math.abs(x)>=120&&Math.abs(x)%32===0&&lowEdge>5.4){
      // A hammerhead transfers the deck onto paired reinforced piers.
      const top=a-3.25;
      k.slab('concrete',soffit,[x,-1.23,0],[6.61,6.66,12.64]);
      k.slab('concrete',0x8e887a,[x,2.09,0],[6.81,.62,12.93]);
      for(const s of [-1,1]){
        k.slab('concrete',concrete,[x,(top+2.04)*.5,s*2.81],[2.51,top-2.04,2.82]);
        k.beam('concrete',0x988e7d,[x,top-1.66,s*2.81],[x,top,s*5.24],1.94,1.46);
      }
      k.slab('concrete',soffit,[x,a-3.26,0],[3.35,1.54,11.47]);
    }
    k.slab('concrete',0x807d72,[x+4,(a+b)*.5-1.41,0],[1.08,1.87,12.05]);
    if(Math.abs(x)>=248)k.slab('concrete',0x878379,[x+4,.41,0],[8.04,2.87,9.7]);
  }
  for(const side of [-1,1])for(let i=0;i<8;i++){
    const x=side*(20+32*i),z=side*6.28,y=deck(x);
    k.beam('iron',steel,[x,y+.5,z],[x,y+6.57,z],.127);
    k.beam('iron',steel,[x,y+6.57,z],[x,y+7.26,z-side*1.97],.146);
    k.slab('iron',soffit,[x,y+7.26,z-side*2.18],[.34,.16,1.04]);
  }
  for(const d of [-1,1]){
    const x=80*d;
    k.slab('concrete',soffit,[x,-.86,0],[14.3,9.72,26.1]);
    k.slab('concrete',0x565a51,[x,.65,0],[14.39,1.89,26.19]);
    k.slab('concrete',0x9b9688,[x,4.15,0],[14.94,.58,26.6]);
    for(const side of [-1,1]){
      const z=8.71*side;
      k.beam('concrete',concrete,[x,2.9,z],[x,20,z],3.7,3.22);
      k.beam('concrete',concrete,[x,19,z],[x,69,side*2.97],3.42,2.29);
      k.slab('iron',oxide,[x,68.5,2.97*side],[3.57,1.24,2.34]);
      for(let i=1;i<=8;i++){
        const top=39+3.32*i;
        for(const leg of [-1,1]){
          const foot=x+leg*i*9.68;
          k.beam('iron',0xabb1a8,[x,top,side*(8.71-.1148*(top-19))],
            [foot,deck(foot)-.14,side*6.41],.188,.216);
        }
      }
    }
    for(const [y,length] of [[15.5,18.4],[41,12.5],[63,8.1]]){
      k.slab('concrete',concrete,[x,y,0],[3.36,2.46,length]);
    }
  }
}

// Product manifolds run alongside the berth and rise to two articulated
// loading arms. Piles pass down through the water surface to the bed.
function manifold(k,detail){
  for(let j=-5;j<=5;j++){
    const z=12*j;
    for(const x of [-4,4]){
      k.round('concrete',0x767b70,[x,-5.5,z],[x,3.52,z],.61);
      k.round('iron',0x4d5a54,[x,-.91,z],[x,.79,z],.69);
    }
    k.slab('concrete',0x93968f,[0,3.6,z],[10,1.13,11.99]);
    const length=j%2===0?8:2.8;
    k.slab('iron',steel,[4.94,2.66,z],[.56,2.8,length]);
    for(const x of [-2.94,1.32]){
      k.beam('iron',oxide,[x,4.1,z],[x,7.68,z],.33,.32);
    }
    k.slab('iron',steel,[-.81,7.42,z],[5.4,.39,.38]);
    if(detail&&j!==5)for(const h of [4.96,5.35]){
      k.beam('iron',0xb59d63,[-4.72,h,z],[-4.72,h,z+12],.07);
      k.beam('iron',0xb59d63,[-4.72,4.04,z],[-4.72,h,z],.073);
    }
  }
  for(let n=0;n<4;n++){
    const x=-2.5+n*1.1;
    k.round('iron',n===1?0x99775e:0xadb0a7,[x,8.04,-62],[x,8.04,62],.42);
    for(const d of [-1,1])k.round('iron',steel,[x,8.04,62*d],[x,4.16,62*d],.41);
  }
  for(const z of [-11,11]){
    k.round('concrete',concrete,[2.56,4,z],[2.56,11.8,z],1.02);
    for(const [side,a] of [[-1,22.4],[1,21.3]]){
      const start=[2.56,11.2,z+side*1.2],elbow=[8.36,a,z+side*1.2];
      k.round('iron',oxide,start,elbow,.55);
      k.round('iron',0xa29984,elbow,[16.3,5,z+side*1.2],.42);
      k.beam('iron',steel,[2.56,11.8,z],[1.16,21.1,z+side*.52],.29);
      k.beam('iron',steel,[1.16,21.1,z+side*.52],elbow,.13);
    }
  }
}

function customs(k){
  // Switching apron between the end of the viaduct and the cold store.
  k.slab('concrete',0x838783,[0,0,0],[128,.37,112]);
  k.slab('concrete',0x777870,[0,.26,0],[128,.21,12.76]);
  for(const side of [-1,1]){
    k.slab('concrete',0x77726b,[-16,1.1,side*28],[82,1.94,31.3]);
    k.slab('iron',side>0?0x917761:0x788987,[-16,7.4,side*28],[80,10.74,30]);
    for(const dx of [-1,1]){
      k.slab('iron',0x687372,[-16+dx*20,13.33,side*28],[40.36,.53,31.77],[0,0,-dx*.038]);
    }
    for(let i=0;i<7;i++){
      k.slab('concrete',soffit,[-51+i*11,8.43,side*12.94],[7.1,1.57,.26]);
      k.slab('iron',0x555c5a,[-51+i*11,4.2,side*12.91],[4.6,4.33,.31]);
    }
  }
  k.slab('iron',steel,[35,7,0],[8,.56,25]);
  for(const z of [-10,-4,4,10])k.slab('concrete',concrete,[35,3.68,z],[4.67,7.01,1.2]);
}

function craneRow(k){
  for(const [z,h,reach] of [[-42,39,53],[23,34,39],[112,45,42]]){
    const fade=z>0?0x718486:0x976651;
    k.slab('concrete',0x817870,[0,.24,z],[28,.85,48]);
    for(const a of [-1,1]){
      k.beam('iron',fade,[-10,.46,z+8*a],[-5,h,z+5*a],1.43,1.63);
      k.beam('iron',fade,[10,.46,z+8*a],[6,h,z+5*a],1.51,1.66);
      k.beam('iron',fade,[-9,12,z+6*a],[9,12,z+6*a],1.17);
      k.beam('iron',fade,[-5,h,z+5*a],[-2,h+13,z+3*a],1.1);
      k.beam('iron',fade,[-reach,h,z+5*a],[18,h,z+5*a],1.49,2);
      k.beam('iron',steel,[-2,h+13,z+3*a],[-reach+1,h+.53,z+5*a],.47);
      k.beam('iron',steel,[-2,h+13,z+3*a],[16,h+.53,z+5*a],.51);
    }
    k.slab('iron',fade,[9,h+1,z],[11,3.98,12.67]);
    k.slab('iron',soffit,[-32,h-.67,z],[3.7,1.98,10]);
    for(const d of [-1,1]){
      k.beam('iron',steel,[-32,h,z+d*3.9],[-32,10,z+d*3.9],.09);
    }
    k.slab('iron',oxide,[-32,10,z],[3,.9,10]);
  }
}
export function buildShippingChannel(place,tide){
  place('East reach / cold stores and service road',[1361,-238],0,customs,
    {range:1420,shadows:false,silhouette:true});
  place('East reach / outbound cranes',[1230,-56],0,craneRow,
    {range:1410,shadows:false,silhouette:true});
  place('East reach / twin-pylon freight viaduct',[1134,-238],0,bridge,
    {datum:tide,near:374,range:1530,shadows:false});
  place('East reach / pipe berth and loading arms',[1026,-87],0,manifold,
    {datum:tide,near:191,range:930});
  place('East reach / loading pier approach',[1000,-71],0,k=>{
    for(const x of [-22,-12,0,12,22]){
      k.slab('concrete',soffit,[x,-.72,0],[1.38,8.3,6.4]);
      k.beam('iron',oxide,[x,3.16,2.67],[x,7.45,2.67],.29);
      k.beam('iron',oxide,[x,3.16,-2.67],[x,7.45,-2.67],.29);
      k.slab('iron',steel,[x,7.43,0],[.36,.41,5.7]);
    }
    k.slab('concrete',concrete,[0,3.52,0],[45,1.16,6.7]);
    for(const z of [-2,-.75,.75,2])k.round('iron',0x9fa49c,[-22,7.94,z],[22,7.94,z],.34);
  },{datum:tide,range:730,silhouette:true});
}
