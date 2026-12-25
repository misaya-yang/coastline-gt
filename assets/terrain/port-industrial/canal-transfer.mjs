// East canal goods yard, looking inland from the high ship-channel curve.
// World axes in metres. A single railhead elevation spans the canal, both
// approaches, and the siding beside the sawtooth-roof transfer hall.
import {EAST_CANAL} from '../estuary-landform.mjs';
import {shippingBox} from '../estuary-yard.mjs';

const grade=4.08;
const girder=0x596565,shadow=0x454e4d,copper=0x92654a,stain=0x67554b;
const cement=0x88857a,old=0x776a5a,glass=0x586d71,roof=0x7e8580;
const trackX=751,centre=EAST_CANAL.centre(trackX);

function trackBed(k,z0,z1,detail,bridge=false,x=0){
  const length=z1-z0,z=(z1+z0)/2;
  if(!bridge){
    k.slab('concrete',cement,[x,-1.87,z],[5.2,2.96,length]);
    for(const side of [-1,1]){
      k.slab('concrete',0x736f64,[x+3.05*side,-1.52,z],[3.29,.74,length],[0,0,-.64*side]);
    }
  }
  if(detail)for(let t=z0+.35;t<z1;t+=.68){
    k.slab('concrete',bridge?stain:0x998f81,[x,-.303,t],[2.66,.197,.255]);
  }
  for(const side of [-1,1]){
    const along=x+side*.7175;
    k.slab('iron',stain,[along,-.134,z],[.098,.189,length]);
    k.slab('rail',0x968e83,[along,-.031,z],[.086,.065,length]);
  }
}

function canalTruss(k,detail){
  const span=84;
  trackBed(k,-span/2,span/2,detail,true);
  k.slab('iron',shadow,[0,-.81,0],[6.32,.86,span]);
  for(const s of [-1,1]){
    const x=s*3.68;
    const elevation=z=>9.72-5.67*(Math.abs(z)/42)**2;
    for(let z=-42;z<42;z+=7){
      const h=elevation(z),h1=elevation(z+7);
      k.beam('enamel',girder,[x,-.48,z],[x,h,z],.31,.29);
      k.beam('enamel',girder,[x,h,z],[x,h1,z+7],.52,.59);
      const a=[x,z<0?h:0,z],b=[x,z<0?0:h1,z+7];
      k.beam('iron',shadow,a,b,.27,.34);
      if(s===1&&h>6.12)k.beam('iron',girder,[-x,h,z],[x,h,z],.25,.28);
      if(detail){
        k.slab('iron',shadow,[x,h-.22,z],[.56,1.13,.97]);
        k.slab('iron',girder,[x,-.37,z],[.83,1.23,1.21]);
        if(s===1&&Math.abs(z)<26)k.beam('iron',girder,[-x,h,z],[x,h1,z+7],.17);
      }
    }
    k.slab('iron',girder,[x,-.41,0],[.83,1.08,span+.7]);
    k.slab('iron',girder,[x*1.20,-.51,0],[1.1,.21,span]);
    k.beam('iron',0xac9666,[x*1.28,.66,-42],[x*1.28,.66,42],.085);
    for(let z=-42;z<=42;z+=3.5)k.beam('iron',girder,[x*1.28,-.54,z],[x*1.28,.67,z],.08);
    k.slab('concrete',old,[0,-4.64,s*41.14],[12.4,6.8,6.42]);
    k.slab('concrete',cement,[0,-1.24,s*41.14],[13,.58,6.7]);
    k.beam('enamel',girder,[x,-.72,42],[x,elevation(42),42],.32,.34);
  }
}

// Low-sided mineral hoppers have an open lip, sloping body and real bogies.
// Side plates use two adjacent stations and a folded rim over the wheels.
function hopper(k,z,index,detail){
  const paint=[0x836354,0x856144,0x6a716b,0x6f594f][index%4];
  k.slab('iron',shadow,[0,1,z],[2.87,.39,12.41]);
  k.slab('iron',shadow,[0,3.35,z],[2.7,.29,11.66]);
  for(const side of [-1,1]){
    for(const d of [-1,1]){
      k.slab('iron',girder,[1.02*side,.62,z+d*4.16],[.34,.5,2.33]);
      for(const off of detail?[-.72,.72]:[0]){
        k.round('iron',shadow,[.51*side,.436,z+d*4.16+off],[1.04*side,.436,z+d*4.16+off],.432);
      }
    }
    k.slab('enamel',paint,[1.37*side,2.9,z],[.20,2.24,11.71],[0,0,side*-.057]);
    k.slab('iron',shadow,[1.44*side,4.01,z],[.24,.15,11.93]);
    k.slab('enamel',paint,[.91*side,1.62,z],[.21,1.38,11.61],[0,0,side*-.81]);
    k.slab('enamel',stain,[0,2.52,z+side*5.82],[2.93,3.03,.16]);
    if(detail)for(let j=-5.5;j<5.8;j+=1.39){
      k.beam('iron',stain,[1.29*side,1.04,z+j],[1.54*side,4,z+j],.13);
    }
  }
  k.slab('iron',shadow,[0,1.07,z+6.23],[.38,.26,.53]);
}

function elevationTower(k,x,z,h,detail){
  k.slab('concrete',cement,[x,-.6,z],[10.95,1.39,10.68]);
  for(const i of [-1,1])for(const j of [-1,1]){
    k.beam('iron',girder,[x+i*4.44,0,z+j*4.15],[x+i*3.93,h,z+j*3.57],.51,.48);
    for(let n=0;n<3;n++){
      const a=i*(4.44-.15*n),b=h*n/3,c=h*(n+1)/3;
      k.beam('enamel',copper,[x+a,b,z+j*4],[x+a,c,z-j*3.69],.19);
    }
  }
  k.slab('sheet',0x8c8371,[x,h+.44,z],[9.34,6.1,8.72]);
  k.slab('iron',girder,[x,h+3.61,z],[10.38,.37,9.85]);
  k.slab('glass',glass,[x+4.69,h+1.51,z],[.16,1.17,6.15]);
  if(detail)for(const m of [-1,1]){
    k.slab('iron',shadow,[x,h+1.5,z+m*4.39],[6.29,1.68,.19]);
    k.slab('iron',cement,[x,h+2.46,z+m*4.55],[7.24,.13,.72]);
  }
}

function transitHall(k,detail){
  // Narrow north-facing glazing, three unequal unloading sections along
  // the lateral aisle. The hall has actual recessed openings at the east.
  k.slab('concrete',cement,[0,-.32,0],[48,1.51,86]);
  k.slab('sheet',0x857465,[-3.7,5.64,0],[32.45,10.55,82.32]);
  for(const end of [-1,1])k.slab('concrete',old,[.0,5.5,end*41],[40,10.9,.54]);
  for(let i=0;i<7;i++){
    const z=-35.4+i*11.8;
    k.slab('iron',roof,[.26,12.42,z-.8],[41.9,.23,11.03],[-.296,0,0]);
    k.slab('glass',glass,[.18,12.33,z+4.93],[40.17,3.39,.22],[.25,0,0]);
    const profile=[[z-6,10.56],[z+4.41,14.07],[z+5.51,10.56]];
    for(const side of [-1,1]){
      const face=profile.map(([a,b])=>[19.87*side,b,a]);
      k.face('sheet',0x907e6b,side>0?face:face.reverse());
    }
    k.slab('concrete',cement,[19.84,5.72,z-5.70],[.62,10.75,.7]);
    k.slab('iron',girder,[19.83,9.06,z],[.53,3.53,11.9]);
    k.slab('iron',0x434544,[12.69,3.72,z],[.31,6.59,10.9]);
    if(i===0||i===3||i===4)k.slab('sheet',0x5a6664,[19.45,3.72,z],[.18,6.48,10.73]);
    k.slab('iron',0x6e7974,[21.7,7.33,z],[5.42,.24,11.81],[0,0,-.086]);
    if(detail)for(const off of [-3.91,0,3.91]){
      k.slab('glass',glass,[20.14,9.72,z+off],[.15,1.16,3.58]);
      k.beam('iron',girder,[19.91,5.86,z+off],[23.51,7.11,z+off],.14);
    }
  }
}

function transferSpan(k,detail){
  for(const [x,h] of [[-38,18],[38,26]])elevationTower(k,x,0,h,detail);
  for(const side of [-1,1]){
    const z=1.93*side;
    k.beam('iron',girder,[-35,17.55,z],[35,24.94,z],.46,.51);
    k.beam('iron',shadow,[-35,15.31,z],[35,22.71,z],.31);
    for(let j=0;j<14;j++){
      const x=-35+j*5,y=17.55+7.39*j/14;
      k.beam('enamel',copper,[x,y,z],[x+5,y-1.72,z],.22);
      k.beam('iron',girder,[x,y-2.16,z],[x,y,z],.18);
    }
  }
  k.beam('sheet',0x948d80,[-35,18.56,0],[35,25.95,0],1.96,4.04);
  for(const x of [-16,16]){
    const h=15.31+(x+35)*7.39/70;
    for(const side of [-1,1]){
      k.slab('concrete',cement,[x,-.15,side*2.54],[2.17,.83,2.3]);
      k.beam('iron',girder,[x,.11,side*2.54],[x,h+.4,side*1.82],.54);
      k.beam('iron',girder,[x,.11,side*2.54],[x,h*.64,-side*1.82],.24);
    }
  }
}

export function buildTransferYard({place,ground}){
  place('East transfer / tidal rail truss',[trackX,centre],0,canalTruss,
    {datum:grade,range:746,near:143,shadows:false});
  for(const [z0,z1,train] of [[-125,4,true],[4,centre-42,true],[centre+42,302,false],[302,396,false]]){
    const z=(z1+z0)/2;
    place('East transfer / ballasted lead and hoppers',[trackX,z],0,(k,detail)=>{
      trackBed(k,z0-z,z1-z,detail);
      if(train)for(let n=0;n<Math.floor((z1-z0)/12.65);n++)hopper(k,z0-z+6.35+12.65*n,n,detail);
      for(const i of [-1,1]){
        for(let t=z0-z+4;t<z1-z;t+=31.4){
          k.beam('iron',girder,[i*3.26,-2.82,t],[i*3.26,6.49,t],.204);
          k.beam('iron',girder,[0,6.45,t],[i*3.35,6.45,t],.14);
        }
      }
    },{datum:grade,near:153,range:596,shadows:false});
  }
  place('East transfer / warehouse and northlight bays',[811,-37],0,transitHall,{near:146,range:720});
  place('East transfer / enclosed gallery and bucket lifts',[766,-93],0,transferSpan,
    {near:153,range:812});
  place('East transfer / sorting floor',[864,-49],0,(k,detail,y)=>{
    for(let j=0;j<5;j++){
      const u=-12+7.13*j;
      const length=j===1?4:j===3?1:3;
      for(let i=0;i<length;i++){
        const v=-21+13.79*i+(j%2)*3.22;
        const top=ground(864+u,-49+v)-y;
        k.slab('concrete',cement,[u,top-.27,v],[6.88,.68,13.73]);
        const count=1+(i*7+j*3)%4;
        for(let h=0;h<count;h++)shippingBox(k,u,top+.075+h*2.591,v,
          [0x92583f,0x77786a,0x566e73,0x795c52,0x987a57][(h+j*7+i)%5],detail);
      }
    }
  },{near:115,range:530});
}
