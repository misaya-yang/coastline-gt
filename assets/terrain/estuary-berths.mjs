import {OUTER_HARBOUR} from './estuary-landform.mjs';

const winch=0x717c74,deck=0x7a8377,light=0xa5a693;
const freightColors=[0x7b695c,0x87635a,0x83928d,0x617887,0x878a7d];

// Measured in local ship metres. Fairing is in the hull sections, and the
// painted waterline follows the basin datums used by both the tide and berths.
function hull(k,L,W,y,kind){
  const outer=[[-.44,-.50],[-.5,-.38],[-.5,.19],[-.44,.36],[-.27,.463],[0,.50],
    [.27,.463],[.44,.36],[.5,.19],[.5,-.38],[.44,-.50]];
  const rings=[
    [-2.4,.81,0x784a3e],[-.20,.98,0x764c40],[.20,.985,0x4b6064],[kind==='tug'?2.3:3.12,1,0x4a6066]
  ];
  const points=rings.map(([h,p])=>outer.map(([x,z])=>[x*W*p,y+h,z*L*(.9+.1*p)]));
  for(let i=0;i<points.length-1;i++){
    for(let j=0;j<outer.length;j++){
      const n=(j+1)%outer.length;
      k.face('vessel',rings[i+1][2],[points[i][j],points[i][n],points[i+1][n],points[i+1][j]]);
    }
  }
  // The outline is convex, so the trimmed foredeck remains a single cap
  // without the planar box silhouette forward of the ship stem.
  k.face('iron',deck,points.at(-1));
  return rings.at(-1)[0]+y;
}

function bulker(k,L,W,tide,detail,coastalFreight=false){
  const y=hull(k,L,W,tide,'bulker');
  const A=-.303*L;
  k.slab('vessel',0xa3a59b,[0,y+3.73,A],[W*.71,7.41,L*.177]);
  k.slab('iron',light,[0,y+7.58,A-.44],[W*.82,.35,L*.19]);
  k.slab('glass',0x536971,[0,y+6.97,A+L*.084],[W*.65,1.03,.17]);
  for(const side of [-1,1]){
    k.slab('glass',0x476269,[side*W*.36,y+6.97,A+.72],[.17,1.04,L*.095]);
    for(let i=0;i<8;i++){
      const z=-L*.406+i*L*.114;
      k.beam('iron',winch,[side*W*.457,y-.34,z],[side*W*.457,y+.91,z],.081);
      if(i<7)k.beam('iron',winch,[side*W*.457,y+.84,z],[side*W*.457,y+.84,z+L*.114],.063);
    }
  }
  k.round('vessel',0x8d715c,[W*.16,y+1.70,A-5.1],[W*.16,y+10.0,A-5.1],1.6);
  k.round('iron',winch,[W*.16,y+9.53,A-5.10],[W*.16,y+10.12,A-5.10],1.64);
  for(let i=0;i<4&&!coastalFreight;i++){
    const z=-L*.10+i*L*.13;
    k.slab('vessel',0x818980,[0,y+.16,z],[W*.70,.64,L*.108]);
    k.slab('iron',winch,[0,y+.53,z],[W*.59,.13,L*.086]);
    if(detail)for(let j=0;j<3;j++){
      const x=(j-1)*W*.198;
      k.beam('iron',winch,[x,y+.62,z-L*.05],[x,y+.62,z+L*.05],.097,.12);
    }
  }
  k.round('iron',light,[0,y+.18,L*.391],[0,y+8.59,L*.391],.17);
  k.round('iron',light,[0,y+6.62,L*.391],[-1.98,y+6.63,L*.416],.081);
  k.round('iron',winch,[0,y+.13,L*.364],[0,y+1.04,L*.364],.56);
  k.round('vessel',light,[1.8,y+7.60,A+.84],[1.8,y+12.55,A+.84],.118);
  if(coastalFreight){
    for(const [row,tiers] of [2,3,2].entries()){
      const z=-4.12+row*12.72;
      k.slab('iron',winch,[0,y+.38,z],[11.11,.76,12.52]);
      for(let tier=0;tier<tiers;tier++)for(let cell=0;cell<4;cell++){
        const tint=freightColors[(cell+row*2+tier)%freightColors.length];
        const x=(cell-1.5)*2.55,top=y+.78+(tier+.5)*2.59;
        k.slab('sheet',tint,[x,top,z],[2.44,2.59,12.19]);
        if(detail&&cell>=2){
          for(const side of [-1,1]){
            k.beam('iron',winch,[x+side*.81,top-1.19,z+6.13],[x+side*.81,top+1.18,z+6.13],.064,.091);
          }
        }
      }
    }
  }
}

function tug(k,tide,detail){
  const L=27.1,W=9.33,y=hull(k,L,W,tide,'tug');
  k.slab('vessel',0xb7b5a7,[0,y+1.60,1.65],[5.94,3.2,7.47]);
  k.slab('glass',0x597271,[0,y+4.04,2.47],[5.39,1.72,5.53]);
  k.slab('iron',0xacb2a4,[0,y+4.92,2.49],[5.86,.27,6.15]);
  k.round('iron',0x707e76,[0,y+4.89,2.75],[0,y+8.27,2.75],.079);
  for(const s of [-1,1]){
    k.slab('enamel',0xa58f6c,[s*1.4,y+2.46,-3.2],[1.17,3.71,1.06]);
    if(detail)for(let i=0;i<5;i++){
      const z=-9.3+i*3.05;
      k.round('rubber',0x394341,[s*4.59,y-.81,z],[s*4.98,y-.81,z],.45);
    }
  }
  k.round('iron',winch,[-.76,y+.48,-6.9],[.76,y+.48,-6.9],.68);
  k.beam('iron',winch,[-1.07,y+.16,-6.9],[-1.07,y+1.14,-6.9],.22);
}

function lighter(k,tide,detail){
  const h=hull(k,60.3,13.9,tide,'bulker');
  for(let z=-19.5;z<20;z+=13){
    for(const x of [-3.5,-.7,2.1]){
      const i=Math.round(x+z+70)%freightColors.length;
      k.slab('sheet',freightColors[i],[x,h+1.32,z],[2.438,2.591,12.19]);
      if(i%3!==2)k.slab('sheet',freightColors[(i+3)%5],[x,h+3.91,z],[2.438,2.591,12.19]);
      if(detail)k.slab('iron',winch,[x,h+.23,z+6.12],[2.46,.16,.22]);
    }
  }
  k.slab('enamel',0xaab1a4,[.46,h+1.36,-24],[3.73,2.69,5.14]);
  k.slab('glass',0x657a76,[.46,h+2.18,-21.42],[2.9,.54,.09]);
}

function berthYard(k,ground,x,z,y,detail){
  const mills=[[-4.3,.4,0x63786f],[-.5,6.3,0x7b8b79],[4.1,-6.8,0x8f826e]];
  for(const [a,b,c] of mills){
    const h=ground(x+a,z+b)-y;
    k.slab('concrete',0x87887e,[a,h+.029,b],[3.22,.12,11.7]);
    k.slab('iron',winch,[a,h+.42,b],[2.82,.41,10.72]);
    k.slab('sheet',c,[a,h+1.62,b+.72],[2.71,1.98,8.43]);
    k.slab('iron',winch,[a,h+1.39,b-4.6],[2.65,1.35,2.08]);
    if(detail)for(const d of [-1,1])for(const h0 of [-3.42,3.6]){
      k.round('rubber',0x344037,[a+d*.79,h+.39,b+h0],[a+d*1.28,h+.39,b+h0],.35);
    }
  }
}

// Coastal feeder berthed under the container cranes. The stations follow
// the turning dock, with the first hold forward of the deckhouse.
function feeder(k,detail,tide){
  const top=hull(k,142,24.2,tide,'feeder');
  k.slab('vessel',0xb9b5a5,[0,top+6.76,-50],[18.6,13.3,14.83]);
  k.slab('iron',winch,[0,top+13.46,-50],[21.6,.56,16.95]);
  k.slab('vessel',0xd1cabb,[0,top+15.22,-49.3],[22.3,3.12,10.68]);
  k.slab('glass',0x576774,[0,top+15.39,-49.26],[22.46,1.24,10.96]);
  k.round('iron',0x9d694a,[1.48,top,-63],[1.48,top+15.69,-63],2.66);
  k.round('iron',0x565850,[1.48,top+15.63,-63],[1.48,top+17.31,-63],2.68);
  k.beam('iron',light,[0,top+16.7,-49],[0,top+23,-49],.25);
  for(const side of [-1,1])for(let n=0;n<3;n++){
    k.slab('glass',0x556163,[side*9.34,top+3.7+n*3,-49],[.14,.93,11.8]);
  }
  const paint=[0x865144,0x63747a,0x485c67,0x9a8b6a,0x91533c,0x76786b,0x4f726e,0xaaa798];
  for(const [i,tiers] of [3,4,4,2,2,3,2,1].entries()){
    const z=-35+12.49*i;
    const n=i===7?4:8;
    k.slab('iron',winch,[0,top+.29,z],[n*2.57,.58,12.39]);
    for(let t=0;t<tiers;t++){
      const y=top+1.88+t*2.598;
      for(let j=0;j<(detail?n:3);j++){
        const x=detail?(j-(n-1)*.5)*2.49:(j-1)*2.49*n/3;
        k.slab('sheet',paint[(i*7+t*3+j*5+i*t)%8],[x,y,z],[detail?2.438:n*.816,2.56,12.19]);
      }
    }
  }
  k.beam('iron',light,[0,top,61],[0,top+9.2,61],.29);
}

export function buildEstuaryBerths({place,ground}){
  place('East reach / coastal feeder and eight working bays',[1160,-71],0,
    (k,detail,y)=>feeder(k,detail,OUTER_HARBOUR.tide-y),{near:272,range:1210,shadows:false});
  for(const [x,z,yaw,kind,L,W] of [
    [1042,-87,0,'bulk',123,21],[1126,-319,-.07,'lighter'],[1142,51,2.53,'tug'],
    [230,1019,-Math.PI/2,'bulk',94,16.3],[156,1042,-1.31,'tug'],
    [386,1037.1,-Math.PI/2,'lighter'],
    [1026,802,.03,'freight',101,17.9],[1032,617,Math.PI*.99,'bulk',88,14.7],
    [1018,436,.03,'tug'],[1044,302,1.31,'lighter'],
    [793,-684,1.61,'bulk',84,16.4],[796,-764,.10,'lighter'],[1031,-749,-1.04,'tug'],
    [372,-1053,-Math.PI*.5,'freight',81,14.3],[97,-1048,Math.PI*.5,'lighter'],[-240,-1071,-1.12,'tug'],
    [311.4,-1005.8,Math.PI,'tug'],
    [-471,-893,1.13,'bulk',99,19.6],
    [-302.8,-771,3.13,'coaster',82.4,16.3]
  ]){
    place('Outer berths / moored '+kind,[x,z],yaw,(k,detail,y)=>{
      const waterline=OUTER_HARBOUR.tide-y;
      if(kind==='tug')tug(k,waterline,detail);
      else if(kind==='lighter')lighter(k,waterline,detail);
      else bulker(k,L,W,waterline,detail,kind==='coaster');
    },{range:1120,near:150,shadows:false});
  }
  for(const [x,z] of [[855,732],[749,664],[796,447],[892,373],[663,-572],[519,-633],
    [493,-786],[404,-827],[315,-900],[162,-882],[-163,-897],[-112,-609],[-29,-570],[186,-608]]){
    place('Apron equipment / winches and transfer trailers',[x,z],0,(k,detail,y)=>berthYard(k,ground,x,z,y,detail),{near:99,range:490});
  }
}
