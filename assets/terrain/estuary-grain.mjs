// Northern elevator terminal. The gallery crosses open tidal water on piles.
// Coordinates are metres, positive Z is towards the far quay. All profiles
// use the same water datum as the fairway and the ship hulls.
import {vergeStoneGeometry} from './arid-verge.mjs';
import {OUTER_HARBOUR} from './estuary-landform.mjs';

const iron=0x606d6e, chalk=0xb8b0a0, rim=0x8b9290, oxide=0x904e38;
function grainElevator(k,detail){
  const slab=0x9b9486, masonry=0xa67b64, sheet=0x6f7b72, zinc=0x919688;
  k.slab('concrete',0x77776d,[-.30,-1.06,3.42],[105.6,3.18,31.4]);
  // One high bank receives imports from the swing loader. The shorter
  // addition blends grain from small wagons and feeds the eastern packhouse.
  const banks=[
    {z:-4.64,start:-30.65,heights:[34.7,34.7,34.7,28.8,28.8],pitch:9.83,radius:4.74},
    {z:7.41,start:-22.91,heights:[38.8,38.8,32.8,32.8,25.6,25.6,22.5],pitch:9.30,radius:4.40}
  ];
  for(const {z,start,heights,pitch,radius} of banks){
    for(const [i,height] of heights.entries()){
      const x=start+i*pitch,c=[0xb0a796,0xb7ad9b,0xafaa9b][(i*5)%3];
      k.round('concrete',c,[x,.48,z],[x,height,z],radius);
      k.round('concrete',slab,[x,height-.42,z],[x,height+.20,z],radius+.05);
      k.round('concrete',0x8b8172,[x,.48,z],[x,1.31,z],radius+.04);
      if(detail){
        k.slab('iron',iron,[x,height+.65,z],[1.18,.92,1.35]);
        k.round('iron',rim,[x,height-.17,z-radius-.06],[x,.65,z-radius-.06],.076);
      }
    }
    for(let i=1;i<heights.length;i++){
      const a=start+(i-1)*pitch,b=start+i*pitch,low=Math.min(heights[i-1],heights[i]);
      const high=Math.max(heights[i-1],heights[i]);
      k.beam('sheet',sheet,[a,heights[i-1]+1.07,z],[b,heights[i]+1.07,z],2.35,1.66);
      k.beam('iron',iron,[a,heights[i-1]+.20,z],[b,heights[i]+.20,z],2.69,.31);
      if(high-low>4)
        k.beam('iron',rim,[b,low+1.9,z-.30],[b,high+.31,z-.30],.27,.25);
    }
  }
  // Original brick tower faces the railway and conceals the buckets. Open
  // inspection doors and the splayed enclosure show depth from the fairway.
  k.slab('concrete',masonry,[-41.6,19.66,1.1],[10.68,36.8,13.6]);
  k.slab('concrete',0x8f735f,[-40.78,34.66,1.85],[12.92,8.14,15.37]);
  k.slab('concrete',slab,[-42,18.39,-5.73],[11.25,.47,1.02]);
  k.slab('iron',sheet,[-41,38.89,1.12],[13.66,.43,16.02]);
  k.slab('iron',zinc,[-39.59,39.42,4.16],[8.30,.79,7.06]);
  for(const h of [7.2,12.26,17.34,22.12,27.41,33.91]){
    k.slab('iron',iron,[-42.8,h,-5.71],[3.38,2.37,.16]);
    k.slab('iron',0x6b726d,[-46.99,h,-1.87],[.14,2.22,3.44]);
    k.slab('concrete',slab,[-42.8,h-1.20,-5.77],[3.82,.36,.47]);
  }
  k.beam('iron',iron,[-42.1,40.0,4],[-42.1,46.3,4],.15);
  // A broad shed flank meets its old rail bank below the concrete cylinders.
  for(const x of [-44.25,-30.68,-17.95,-4.88,7.83,20.92,35.8,45.7]){
    k.slab('concrete',0x938b7b,[x,1.18,-13.59],[1.98,1.54,2.61]);
    k.beam('iron',iron,[x,1.82,-13.59],[x,9.68,-13.59],.44,.68);
    k.beam('iron',iron,[x,8.92,-13.59],[x,10.2,-8.17],.32,.45);
    if(detail)k.beam('iron',rim,[x,7.67,-13.55],[x,9.3,-12.2],.13,.18);
  }
  for(const [left,right,h] of [[-45.4,-17.95,10.15],[-17.83,21.03,9.77],[21.21,47.3,8.94]]){
    k.slab('sheet',sheet,[(left+right)*.5,h,-9.77],[right-left,.26,9.60],[-.082,0,0]);
    k.beam('iron',iron,[left,h-.22,-14.49],[right,h-.22,-14.49],.22,.30);
    k.slab('concrete',slab,[(left+right)*.5,1.88,-13.51],[right-left,.58,3.62]);
  }
  // The elevated belt lands at the sea face of the headhouse.
  k.slab('iron',0x98958c,[-40,14.27,-58],[3.47,2.35,98]);
  k.slab('iron',iron,[-40,13.04,-58],[4.31,.34,98]);
  for(let i=0;i<5;i++){
    const z=-106+i*21;
    for(const sign of [-1,1]){
      const x=-40+sign*1.69;
      k.round('concrete',0x827e72,[x,-8,z],[x,1.7,z],.64);
      k.beam('iron',iron,[x,1.47,z],[x,13,z],.42);
      k.beam('iron',iron,[x,1.47,z],[-40,10.8,z],.27);
    }
    k.slab('concrete',0x9e9c8b,[-40,1.61,z],[5.4,.66,2]);
  }
  if(detail)for(let z=-106;z< -9;z+=4.71){
    for(const sign of [-1,1]){
      k.slab('iron',iron,[-40+1.76*sign,14.27,z],[.126,2.36,.14]);
    }
  }
}

function shipLoader(k,detail){
  for(const x of [-38,-16,5,28,39]){
    for(const s of [-1,1]){
      k.round('concrete',0x827f72,[x,-5.5,s*2.5],[x,2.4,s*2.5],.72);
      k.round('iron',iron,[x,-1.02,s*2.5],[x,.62,s*2.5],.75);
    }
  }
  k.slab('concrete',0x8d8d83,[0,2.59,0],[81,.96,7.94]);
  k.slab('iron',iron,[0,13.82,0],[74,.41,3.2]);
  k.slab('iron',0x9b9281,[0,14.95,0],[74,2.04,2.91]);
  for(const x of [-35,-17,0,19,34]){
    for(const side of [-1,1]){
      k.beam('iron',iron,[x,3,side*2.71],[x,14,side*1.21],.47);
      k.beam('iron',iron,[x,3,side*2.71],[x,10,-side*1.44],.28);
    }
  }
  for(const x of [-11,17]){
    for(const dx of [-3.4,3.4]){
      k.beam('iron',oxide,[x+dx,2.96,-2.86],[x+dx*.73,20.2,-3.36],.91);
      k.beam('iron',oxide,[x+dx,2.96,2.82],[x+dx*.73,20.2,-3.36],.83);
      k.beam('iron',oxide,[x+dx*.73,20.2,-3.36],[x+dx*.39,25.8,-2.94],.52);
      k.beam('iron',iron,[x+dx*.39,25.8,-2.94],[x,17.4,-14.2],.17);
    }
    k.slab('iron',oxide,[x,17.12,-6.2],[3.1,1.79,19.75]);
    k.round('iron',iron,[x,17.58,-14.13],[x,8.1,-14.13],.95);
    if(detail){
      k.slab('concrete',chalk,[x+2.56,16.75,-6.44],[2.25,2.73,3.22]);
      k.slab('iron',iron,[x+2.56,17.39,-7.98],[2.27,1.09,.35]);
    }
  }
}

// Scour protection and inspection catwalk tie the tower to the tidal pool.
function gaugePier(k,detail){
  for(let i=0;i<5;i++){
    k.slab('concrete',0x918b7f,[0,2.38+.17*i,-28.14+.36*i],[3.76,.32,.39]);
  }
  k.slab('concrete',0x888479,[0,3.04,0],[3.82,.52,53.28]);
  k.slab('concrete',0x948e83,[0,3.04,26],[13,.52,4.3]);
  for(let n=-24;n<=26;n+=10){
    for(const s of [-1,1]){
      k.round('concrete',0x766f60,[1.25*s,-5.03,n],[1.25*s,2.93,n],.34);
      k.round('iron',0x555d55,[1.25*s,-.6,n],[1.25*s,1.27,n],.35);
      k.beam('iron',rim,[1.73*s,3.33,n],[1.73*s,4.42,n],.098);
      if(n<26){
        if(detail)k.beam('iron',iron,[1.73*s,3.33,n+5],[1.73*s,4.42,n+5],.081);
        for(const y of [3.73,4.36])k.beam('iron',rim,[1.73*s,y,n],[1.73*s,y,n+10],.077);
      }
    }
  }
  for(const s of [-1,1]){
    k.round('iron',iron,[5.35*s,-5.06,26],[5.35*s,5.8,26],.44);
    k.round('iron',chalk,[5.35*s,5.37,26],[5.35*s,5.89,26],.45);
    k.slab('iron',oxide,[4.36*s,4.1,26],[.78,1.66,.77]);
  }
}

// A few broken stretches of protective riprap follow the real bank profile.
// Solve the tide intersection on the rendered triangulation in both tiers.
function toeProtection({T,place,ground}){
  const stone=vergeStoneGeometry(T,3,false);
  try{
    for(const [cx,cz,span] of [[154,872,72],[222,898,64],[282,917,56],[391,948,44]]){
      place('North channel / revetment and mooring dolphins',[cx,cz],0,(k,detail,h)=>{
        let last=null;
        for(let dx=-span*.5;dx<=span*.5;dx+=2){
          const x=cx+dx;
          let a=cz-54,b=cz+60;
          if(ground(x,a)<.05||ground(x,b)>.05){last=null;continue;}
          for(let n=0;n<9;n++){
            const z=(a+b)/2;
            if(ground(x,z)>.05)a=z;else b=z;
          }
          const foot=[dx,.04-h,a-cz],crest=[dx,ground(x,a-4.9)-h+.15,a-cz-4.9];
          if(last&&Math.abs(foot[2]-last.foot[2])<3.8){
            k.face('concrete',0x656b62,[last.foot,foot,crest,last.crest]);
          }
          last={foot,crest};
          const phase=dx*6.29+.4*x;
          for(let i=0;i<(detail?5:1);i++){
            const jitter=Math.sin(phase*14.77+i*21.6);
            const sx=dx+jitter*.94;
            const sz=a-.67*i-.54+.55*Math.cos(phase+i);
            const scale=1.2+.32*Math.sin(x*1.19+2.67*i);
            const sy=ground(cx+sx,sz)-h+.14*scale;
            k.add(stone,'concrete',jitter>0?0x777871:0x666860,[sx,sy,sz-cz],
              [1.54*scale,1.18*scale,1.23*scale],[jitter*.35,phase+2.3*i,.16],.74);
          }
          if((dx+span/2)%26===0){
            const z=foot[2]+5.7;
            for(const i of [-1,0,1]){
              k.round('iron',0x5b5348,[dx+.57*i,-5-h,z+.39*i*i],
                [dx+.46*i,2.48-h,z+.31*i*i],.21);
            }
            k.slab('concrete',rim,[dx,2.38-h,z+.13],[1.84,.37,1.21]);
            k.round('iron',chalk,[dx,2.5-h,z],[dx,2.92-h,z],.18);
          }
        }
      },{near:142,range:505,shadows:false});
    }
  }finally{stone.dispose();}
}

export function buildGrainReach(context){
  const {T,place}=context;
  toeProtection(context);
  const y=OUTER_HARBOUR.tide;
  const tide=new T.Mesh(new T.PlaneGeometry(690,332),place.waterMaterial);
  tide.name='North channel / turning basin at chart datum';
  tide.rotation.x=-Math.PI/2;
  tide.position.set(127,y,983);
  tide.receiveShadow=true;
  place.group.add(tide);
  place('North channel / grain elevator and transfer bridge',[270,1140],0,grainElevator,
    {near:366,range:1440,shadows:false});
  // The deck elevations follow the tide datum, independent of seabed relief.
  place('North channel / pile-supported loader',[230,1034],0,shipLoader,
    {near:237,range:1180,datum:y});
  place('North tideworks / gauge pier',[354,957],0,gaugePier,
    {near:126,range:540,datum:y});
}
