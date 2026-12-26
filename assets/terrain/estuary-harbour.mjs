import {bankGeometry} from './port-industrial/embankment.mjs';
import {buildTransferYard} from './port-industrial/canal-transfer.mjs';
import {buildShippingChannel} from './port-industrial/channel-crossing.mjs';
import {OUTER_HARBOUR,SOUTH_FITTING_POCKET} from './estuary-landform.mjs';
import {buildRepairWaterfront} from './port-industrial/repair-waterfront.mjs';

const wetStone=0x737e77,cap=0x9c9d92,steel=0x748180,signal=0xa4935f;
const cargo=[0x7c685b,0x8d7062,0x788886,0x657783,0x8a8980];
const TAU=2*Math.PI;

function basinSurface(T,parent,base,x0,x1,z0,z1,name){
  const water=new T.Mesh(new T.PlaneGeometry(x1-x0,z1-z0),base);
  water.rotation.x=-Math.PI/2;water.position.set((x0+x1)/2,OUTER_HARBOUR.tide,(z0+z1)/2);
  water.name=name;water.receiveShadow=true;parent.add(water);
}

function quayWall(k,length,top,detail){
  const bottom=top-4.7;
  k.slab('concrete',0x7f8881,[0,(bottom+top)*.5,0],[3.67,top-bottom,length]);
  k.slab('concrete',cap,[.29,top+.08,0],[3.85,.23,length]);
  for(let s=-length*.5+3;s<length*.5-2;s+=7.4){
    k.slab('rubber',0x3c4642,[1.97,top-1.20,s],[.50,1.9,1.43]);
    if(detail){
      k.slab('iron',wetStone,[1.98,top-.43,s],[.51,.141,1.57]);
      k.slab('iron',wetStone,[1.71,top-2.15,s],[.34,.158,1.55]);
      k.round('iron',steel,[.66,top+.06,s],[.66,top+.42,s],.19);
      k.round('iron',steel,[.66,top+.35,s],[.66,top+.45,s],.28);
    }
  }
}

function breakwater(k,length,top,detail){
  const bottom=top-3.9,L=length*.5;
  k.slab('concrete',0x797f76,[0,top-.34,0],[5.87,.64,length]);
  for(const d of [-1,1]){
    const face=[[d*2.96,top-.04,-L],[d*2.96,top-.04,L],[d*10.8,bottom,L],[d*10.8,bottom,-L]];
    k.face('concrete',wetStone,d>0?face:face.reverse());
    for(let z=-L+2;z<L-2;z+=detail?3.4:6.6){
      const w=Math.sin(z*6.06+d);
      const x=d*(3.9+Math.abs(w)*2.95);
      k.slab('concrete',w<0?0x899087:0x7a8279,[x,top-.78-Math.abs(w)*.73,z],[2.33,1.57,2.96],
        [.13*w,z*.51,.20*w]);
    }
  }
}

function beacon(k,top){
  for(const x of [-1,1])for(const z of [-1,1]){
    k.beam('iron',steel,[x*1.60,top-.48,z*1.6],[x*.49,top+12.4,z*.49],.111);
    for(let j=0;j<4;j++){
      const a=1.55-j*.23,b=1.33-j*.23,h=top+j*2.72;
      k.beam('iron',steel,[x*a,h,z*a],[-x*b,h+2.72,z*b],.065);
    }
  }
  k.slab('enamel',0xadaba0,[0,top+12.5,0],[1.54,.17,1.54]);
  k.round('glass',0x657d75,[0,top+12.6,0],[0,top+13.79,0],.47);
  k.round('enamel',0x8a6054,[0,top+13.78,0],[0,top+14.03,0],.57);
}

function crane(k,{y=0,h=31,rear=13,water=31,color=0x809f9c,angle=0,detail=true}={}){
  const H=y+h,reach=water;
  for(const dir of [-1,1]){
    for(const x of [-rear,0]){
      k.beam('enamel',color,[x,y+.83,dir*6.8],[x*.91+.41,H+.08,dir*5.02],1.12,1.17);
      k.slab('iron',steel,[x,y+.62,dir*6.8],[2.25,1.22,4.05]);
      k.slab('concrete',cap,[x,y-.19,dir*6.8],[3.78,.43,5.1]);
    }
    k.beam('enamel',color,[-rear*.91,H-3.35,dir*5.48],[.05,H-3.35,dir*5.48],.71,.65);
    k.beam('iron',steel,[-rear*.93,H-4.1,dir*5.65],[-.54,y+8.47,dir*6.7],.29);
    k.beam('enamel',color,[-rear-7,H,dir*5.0],[reach,H+angle,dir*5.0],1.11,1.16);
    k.beam('enamel',color,[-rear-4,H+3.43,dir*5.0],[reach,H+angle+1.43,dir*5.0],.58);
    for(let x=-rear-4;x<reach-3;x+=4.4){
      const h=H+Math.max(0,x)/reach*angle;
      k.beam('enamel',color,[x,h+.38,dir*5.0],[x+4.4,h+2.72,dir*5.0],.19);
    }
  }
  k.slab('enamel',0x86958a,[-8,H+1.29,0],[8.5,2.6,11.7]);
  k.slab('glass',0x536970,[reach*.47,H+angle*.47-.77,5.61],[2.84,1.62,2.34]);
  const t=reach*.47;
  for(const dir of [-1,1]){
    k.round('iron',steel,[t,H+angle*.47,dir*3.5],[t,y+11.16,dir*3.5],.038);
    k.beam('iron',steel,[-rear,H+8.98,dir*3.85],[reach*.87,H+angle*.86+2.10,dir*4.2],.165);
  }
  k.round('iron',steel,[-rear,H+1.90,0],[-rear,H+9.2,0],.38);
  k.slab('enamel',signal,[t,y+11.01,0],[2.36,.45,8.48]);
  if(detail){
    k.beam('iron',steel,[-rear-4,H-.61,5.61],[reach*.98,H+angle-.58,5.61],.18,.53);
    for(let t=-rear;t<reach-1;t+=4.8){
      const h=H+Math.max(0,t)*angle/reach;
      k.beam('iron',steel,[t,h-.55,5.89],[t,h+.51,5.89],.05);
    }
  }
}

function outboundBerth(k,{w,d,h,detail,clad,style=0}){
  k.slab('concrete',cap,[0,-.08,0],[w+2.8,.66,d+2.3]);
  k.slab(style===1?'concrete':'sheet',clad,[0,h*.48,0],[w,h*.96,d]);
  const front=d*.5;
  const throat=style===1?w*.60:w*.91;
  const sill=style===1?3.0:1.26;
  k.slab('concrete',0x84887e,[0,sill*.25,front+.15],[throat,sill*.5,.52]);
  for(let x=-w*.41;x<w*.47;x+=style===1?7.5:5.75){
    k.slab('glass',0x527071,[x,h-.94,front+.08],[4.21,.78,.14]);
    k.slab('iron',steel,[x,h-1.32,front+.10],[4.35,.087,.19]);
    if(style!==1){
      k.slab('rubber',0x414942,[x,2.06,front+.20],[3.62,3.81,.37]);
      if(detail)k.slab('sheet',clad,[x,2.02,front+.393],[3.14,3.43,.06]);
      k.slab('iron',steel,[x,4.28,front+.87],[4.28,.17,2.21],[.12,0,0]);
    }else{
      k.slab('concrete',cap,[x,h*.53,front+.32],[.51,h*.93,.78]);
    }
  }
  if(style===0){
    for(const s of [-1,1])k.slab('sheet',0x737c76,[s*w*.26,h+1.13,0],[w*.53,.22,d+1.92],[0,0,-s*.092]);
    k.slab('iron',steel,[0,h+1.13+w*.024,0],[.27,.28,d+2.01]);
  }else{
    k.slab('sheet',0x7c8580,[0,h+.18,0],[w+1.12,.28,d+1.24]);
    for(let x=-w*.31;x<w*.43;x+=11)k.slab('enamel',0x788782,[x,h+.84,-d*.15],[5.38,1.40,3.44]);
  }
  if(detail)for(const x of [-w*.5,w*.5])k.round('iron',steel,[x,0,front+.27],[x,h,front+.27],.12);
}

function railReceiptHall(k,{w,d,h,detail}){
  const w0=w*.5,d0=d*.5,wall=0xa19d8c,clad=0x78857c,frame=0x586760;
  k.slab('concrete',0x908c80,[0,-.10,0],[w+1.3,.76,d+1.45]);
  const front=-w0,deck=.58,head=4.98;
  // Individual open docks pierce the full shell. Far-end shutters are closed
  // and sit behind the structural jambs, above the same fork-lift apron.
  const loading=[[-17.9,5.91,true],[-7.62,6.77,false],[4.83,6.13,true],[16.4,5.75,false]];
  let prior=-d0;
  for(const [z,span,open] of loading){
    const lo=z-span*.5,hi=z+span*.5;
    k.slab('concrete',wall,[front+.25,(deck+head)*.5,(lo+prior)*.5],[.52,head-deck,lo-prior]);
    for(const t of [lo,hi]){
      k.slab('concrete',0xa09783,[front-.086,2.62,t],[.69,4.26,.33]);
      k.slab('rubber',0x454943,[front-.42,1.18,t],[.23,1.06,.36]);
      k.slab('iron',frame,[front-.15,2.71,t],[.21,4.05,.113]);
    }
    k.slab('iron',frame,[front+.009,head-.08,z],[.53,.33,span+.28]);
    if(open){
      k.slab('concrete',0x55594e,[front+4.38,2.91,z],[.19,4.72,span+.19]);
      k.slab('concrete',0x908b7a,[front+1.51,deck-.079,z],[4.83,.20,span+.21]);
    }else{
      k.slab('sheet',clad,[front+.32,2.69,z],[.15,4.30,span-.064]);
      if(detail)for(let y=1.06;y<4.67;y+=.387)
        k.slab('iron',0x777f73,[front+.217,y,z],[.056,.079,span-.091]);
    }
    k.slab('concrete',0x969184,[front-1.71,.27,z],[3.45,.53,span+1.48]);
    k.slab('enamel',0x968353,[front-3.46,.46,z],[.097,.14,span+1.44]);
    prior=hi;
  }
  k.slab('concrete',wall,[front+.25,(deck+head)*.5,(d0+prior)*.5],[.52,head-deck,d0-prior]);
  k.slab('concrete',wall,[front+.25,deck*.5,0],[.50,deck,d]);
  k.slab('sheet',clad,[front+.24,head+1.08,0],[.51,2.18,d]);
  k.slab('sheet',clad,[front+.24,(h+8.75)*.5,0],[.51,h-8.75,d]);
  k.slab('sheet',0x7c8681,[w0-.21,h*.5,0],[.43,h,d]);
  for(const side of [-1,1])k.slab('concrete',wall,[0,h*.5,side*(d0-.23)],[w,h,.45]);
  for(let z=-d0+1.75;z<d0-1.8;z+=5.45){
    k.slab('glass',0x596d69,[front+.065,7.91,z],[.08,1.49,4.81]);
    k.slab('concrete',0x91897a,[front-.21,7.11,z],[.62,.28,5.11]);
    for(const a of [-2.49,0,2.49])k.slab('iron',frame,[front-.035,7.95,z+a],[.22,1.55,.13]);
  }
  for(const [z,len] of [[-12.2,21.4],[12.1,19.58]]){
    k.slab('sheet',0x6d7d75,[front-1.24,5.76,z],[2.83,.21,len],[0,0,.075]);
    k.slab('iron',0x706f61,[front-2.665,5.67,z],[.20,.29,len+.14]);
    for(const u of [z-len*.45,z+len*.44]){
      k.beam('iron',frame,[front-.05,4.87,u],[front-2.49,5.67,u],.17,.199);
      k.beam('iron',0x73786d,[front-.13,.548,u],[front-.13,5.25,u],.10);
    }
  }
  k.slab('sheet',0x7e8681,[0,h+.023,0],[w+.34,.21,d+.25]);
  for(const [x,z,len] of [[-9.4,-4.8,22.1],[13.6,6.8,14.43]]){
    k.slab('glass',0x61756d,[x,h+.497,z],[5.13,.83,len]);
    k.slab('sheet',0x7f877e,[x,h+.97,z],[5.66,.21,len+.63]);
  }
}

function grainWorks(k,{width,detail,paint=0xa5a596,height=27,river=false}){
  const d=19.4,x0=-width*.46;
  k.slab('concrete',0x879088,[0,.30,0],[width+5.4,.73,d+7.2]);
  const n=Math.floor(width/9.7);
  for(let i=0;i<n;i++){
    const x=x0+i*9.7;
    for(const [bank,z] of [-5.15,5.15].entries()){
      const build=river?height+(bank===0?[2.1,-.50,-.50,-4.1,-4.1,-7.7][i%6]:[-8.1,-7.6,-6.1,-6.1,-7.8,-10.8][i%6])
        :i===0?height+3.8:height;
      const centre=x+(river&&bank?1.73:0);
      const tone=river&&bank?0x919486:paint;
      k.round('concrete',tone,[centre,.51,z],[centre,build,z],4.78);
      k.round('vessel',0x999a8b,[centre,build-.44,z],[centre,build+.04,z],4.89);
    }
  }
  // An enclosed bucket elevator rises from the bank between cylindrical
  // bins, with the access stair and head machinery on separate bearings.
  const hx=width*.456,rise=height*1.34,side=width>62?-1:1;
  k.slab('concrete',paint,[hx,rise*.5,-1.8],[9.93,rise,14.3]);
  k.slab('sheet',0x576f73,[hx+side*2.09,rise+2.37,-2.72],[5.09,4.79,9.66]);
  k.slab('iron',wetStone,[hx+side*2.09,rise+4.89,-2.72],[5.79,.35,10.51]);
  for(const sign of [-1,1]){
    const edge=hx+sign*5.03;
    k.slab('sheet',0x6e7e77,[edge,rise*.51,-4.73],[.53,rise*.98,4.15]);
    for(let j=0;j<Math.floor(rise/3.76);j++){
      const y=2.49+3.76*j;
      k.slab('glass',0x526f70,[edge,y,1.88],[.18,1.91,4.89]);
      k.slab('iron',wetStone,[edge+.16*sign,y-1.05,1.88],[.63,.19,5.36]);
    }
    k.slab('iron',0x885339,[edge,rise*.51,5.39],[.67,rise*1.02,.77]);
    const q=-1.8+sign*7.21;
    k.slab('sheet',0x667c79,[hx+1.74,rise*.46,q],[2.64,rise*.88,.41]);
    k.slab('iron',wetStone,[hx-1.29,rise*.81,q],[7.15,.37,2.16]);
    for(let j=0;j<=4;j++){
      const x=hx-4.52+j*1.61;
      k.slab('iron',steel,[x,rise*.81+.58,q+sign*.95],[.12,1.11,.134]);
    }
    k.slab('iron',steel,[hx-1.29,rise*.81+1.12,q+sign*.95],[7.17,.13,.14]);
  }
  for(let i=0;i<n;i++){
    const tx=x0+i*9.7;
    if(river)continue;
    const h=i?height:height+3.8;
    const at=height+.90+(tx-x0)*(height*.31-.90)/(width*.46-x0);
    for(const side of [-1,1]){
     const z=side*5.15;
     k.slab('sheet',steel,[tx,h+.41,z],[2.4,.88,1.83]);
     k.beam('iron',wetStone,[tx,h+.8,z],[tx,at,0],.86,.72);
     if(detail)k.round('iron',steel,[tx,h*.35,z],[tx,h*.35+.19,z],4.82);
    }
  }
  k.slab('glass',0x5c7372,[width*.456,height*1.28,5.41],[7.43,1.6,.17]);
  k.slab('sheet',0x828f87,[width*.46,rise+.12,-1.78],[11.3,.39,15.54]);
  k.beam('sheet',0x91998c,[x0,height+.90,0],[width*.46,height*1.31,0],3.18,2.72);
  for(let i=0;i<n;i+=2){
    const x=x0+i*9.7;
    k.slab('concrete',cap,[x,1.1,15.2],[7.7,1.41,9.9]);
    k.beam('iron',steel,[x,1.8,14.5],[x,height*(river?.48:.57),10.3],.75);
    if(detail)for(const side of [-1,1])k.round('iron',steel,[x+side,1.8,14.16],[x+side,height*.57,10.3],.10);
  }
  if(river){
    const h=height*.54;
    for(const x of [-width*.36,-width*.08,width*.22]){
      k.slab('concrete',cap,[x,.37,19.09],[1.37,.75,1.79]);
      k.beam('iron',steel,[x,.66,19.08],[x,h,19.08],.362,.419);
      k.beam('iron',wetStone,[x,h-2.00,18.99],[x+.96,h-.13,16.83],.176,.204);
    }
    k.slab('sheet',0x75867a,[-width*.075,h+.33,17.26],[width*.66,1.90,4.20]);
    k.slab('enamel',0x959988,[-width*.075,h+1.38,17.26],[width*.67,.24,4.47]);
  }
}

function productRow(k,{depth=132,detail,overhead=6.22}){
  const half=depth*.5;
  for(let z=-half;z<=half;z+=12){
    for(const x of [-3.5,3.5]){
      k.slab('concrete',cap,[x,.12,z],[1.20,.52,1.18]);
      k.beam('iron',steel,[x,.30,z],[x,overhead,z],.31,.34);
    }
    for(const h of [overhead*.72,overhead*.94])k.beam('iron',steel,[-3.5,h,z],[3.5,h,z],.21,.32);
    k.beam('iron',wetStone,[-3.5,1.65,z],[3.5,overhead*.65,z],.12,.19);
  }
  for(const [i,x] of [-2.91,-1.17,1.16,2.91].entries()){
    const h=overhead*(i%2?.83:1.02),r=i===1?.51:.31;
    k.round('iron',i%2?0x828b82:0x999e8f,[x,h,-half],[x,h,half],r);
    if(detail)for(let z=-half+4;z<half;z+=11.7)k.round('enamel',0x939689,[x,h,z-.11],[x,h,z+.11],r*1.16);
  }
}

function serviceGate(k,detail){
  k.slab('concrete',cap,[0,.12,0],[27.7,.49,11.5]);
  k.slab('concrete',0x929991,[-8.2,1.91,0],[7.8,3.82,8.5]);
  k.slab('glass',0x5e7777,[-6.7,2.68,4.26],[4.29,1.19,.055]);
  k.slab('sheet',0x7d8c8a,[1.9,4.21,0],[28.4,.29,11.73]);
  for(const x of [-12.0,1.2,11.7,15.1]){
    k.beam('iron',steel,[x,.02,-4.81],[x,4.17,-4.81],.34,.28);
    k.beam('iron',steel,[x,.02,4.75],[x,4.17,4.75],.34,.28);
  }
  for(const x of [1.42,9.54]){
    k.slab('concrete',0x96988b,[x,.18,0],[1.27,.35,9.8]);
    k.slab('enamel',signal,[x+1.73,1.03,4.28],[3.7,.097,.103]);
    k.slab('enamel',signal,[x,1.1,4.14],[.27,2.22,.28]);
  }
  if(detail)for(const x of [-4.46,4.19,13.7])k.slab('iron',steel,[x,3.98,5.11],[1.21,.20,.29]);
}

function truckApron(k,{side=1,detail,ground,x,z,y}){
  const span=detail?3:2;
  for(let i=0;i<span;i++){
    const offset=(i-(span-1)*.5)*4.06;
    const yy=ground(x+offset,z)-y;
    const target=side*(5.4+i*2.74);
    const box=cargo[(i+span)%cargo.length];
    k.slab('concrete',0x85857a,[offset,yy-.03,target],[3.32,.14,17.6]);
    k.slab('iron',0x576159,[offset,yy+.56,target],[2.45,.51,13.8]);
    k.slab('sheet',box,[offset,yy+2.16,target],[2.438,2.591,12.192]);
    for(const z of [-1,1]){
      k.slab('iron',0x828b83,[offset,yy+.97,target+z*6.11],[2.57,.18,.19]);
      k.slab('iron',0x828b83,[offset,yy+3.40,target+z*6.11],[2.57,.15,.19]);
    }
    for(const d of [-1,1]){
      k.round('rubber',0x353e38,[offset+d*.78,yy+.53,target+side*4.18],[offset+d*1.25,yy+.53,target+side*4.18],.48);
      k.round('rubber',0x353e38,[offset+d*.78,yy+.53,target+side*5.39],[offset+d*1.25,yy+.53,target+side*5.39],.48);
    }
  }
}

export function buildEstuaryHarbour({T,place,attach,ground,track}){
  bankGeometry({place,ground,track});
  const {tide,eastShore,repairShore}=OUTER_HARBOUR;
  buildShippingChannel(place,tide);
  buildTransferYard({place,ground});
  basinSurface(T,attach.group,attach.waterMaterial,932,1226,-511,123,'East reach / tidal fairway');
  // Cloning MeshStandardMaterial drops its shader callbacks. Keep the tide,
  // wind field, roughness and wet-weather response continuous over the cuts.
  const base=attach.waterMaterial;
  basinSurface(T,attach.group,base,961,1255,235,1063,'East harbour / working basin');
  basinSurface(T,attach.group,base,709,1118,-867,-511,'South repair / dredged berth');
  basinSurface(T,attach.group,base,-279.19,661,-1185, -974,'South outer harbour / estuary at chart datum');
  const southSlip=SOUTH_FITTING_POCKET;
  basinSurface(T,attach.group,base,southSlip.left-.65,southSlip.right+.65,-974,southSlip.head+4.8,
    'South fitting ward / inlet surface');
  basinSurface(T,attach.group,base,625,708.999,-870,-714,'South repair / inner working basin');
  basinSurface(T,attach.group,base,539,708.999,-973.999,-870.001,'South repair / secondary slip basin');
  basinSurface(T,attach.group,base,539,624.999,-870,-798,'South repair / inner slip approach');
  basinSurface(T,attach.group,base,444,494,-935,-901,'South repair / wet fitting dock');
  basinSurface(T,attach.group,base,-1485,661,-1795,-1185.001,'South outer harbour / approaches at chart datum');
  buildRepairWaterfront({place,ground,tide});

  for(const [start,end,shore] of [[282,1025,eastShore],[-826,-555,repairShore]]){
    for(let z=start;z<end;z+=64){
      const x=shore(z)-1.3,slope=(shore(z+1)-shore(z-1))*.5;
      place('Outer harbour / fendered sheet-pile quay',[x,z],Math.atan(slope),(k,detail,y)=>{
        quayWall(k,63.8,tide+2.40-y,detail);
      },{range:680,near:112});
    }
  }
  for(const [x,z,l,yaw] of [
    [1191,-34,135,-.02],[1188,-168,126,.04],[1191,-360,149,.02],[1191,-470,65,-.06],
    [1153,929,114,-.12],[1154,813,114,.07],[1164,699,111,.10],[1171,585,105,.03],
    [1170,469,108,-.04],[1164,352,113,-.15],[1088,-565,113,-.35],[1137,-629,102,-.55],
    [1109,-739,118,-.21],[1029,-802,112,-.21],[463,-1094,157,Math.PI*.53],
    [304,-1082,160,Math.PI*.51],[145,-1073,159,Math.PI*.51],[-15,-1062,155,Math.PI*.53],
    [-166,-1053,147,Math.PI*.49],[-320,-1050,147,Math.PI*.47],[-450,-1033,116,Math.PI*.49]
  ]){
    place('Outer harbour / breakwater armour crest',[x,z],yaw,(k,detail,y)=>breakwater(k,l,tide+3.02-y,detail),
      {range:1080,near:126,shadows:false});
  }
  for(const [x,z] of [[1147,991],[1155,293],[1090,-790],[-504,-1034],[543,-1100]]){
    place('Outer harbour / open lattice navigation beacon',[x,z],0,(k,detail,y)=>beacon(k,tide+2.9-y),
      {range:1060,shadows:false,silhouette:true});
  }
  for(const z of [-422,-358,-294,-172,-108,-44,20,84]){
    place('East reach / continuous seawall',[998.2,z],0,(k,detail,y)=>quayWall(k,63.92,tide+2.62-y,detail),
      {near:129,range:831});
  }
  for(const [i,[x,z,h,r,a]] of [
    [995,896,36,35,.2],[997,748,28,27,0],[986,591,35,32,4.3],[994,435,30,31,2.4],
    [755,-605,31,35,2.2],[768,-756,37,41,6.2],[271,-1033,26,29,4.1],[43,-1029,34,34,.2],[-180,-1031,25,26,2.0]
  ].entries()){
    place('Outer harbour / shore-to-vessel handling crane',[x,z],i<6?0:Math.PI/2,(k,detail,y)=>{
      const surface=tide+2.36-y,rear=12+i%3*2;
      k.slab('concrete',cap,[-rear*.49,surface-.38,0],[rear+9.4,.79,33.9]);
      for(const off of [-13,-5,5,13])for(const a of [-rear,0]){
        k.round('concrete',wetStone,[a,surface-5.42,off],[a,surface-.42,off],.53);
      }
      for(const a of [-rear,0])k.slab('iron',steel,[a,surface+.04,0],[.22,.09,31.8]);
      crane(k,{h,rear,water:r,y:surface,color:i%3===1?0xb2a173:0x778f91,angle:a,detail});
    },{range:960,near:150});
  }

  // Foregrounds on the terminal loop; the slip face and deck cranes are seen
  // behind transit sheds from the road rather than in detached rows.
  for(const [x,z,yaw,w,d,h,color,style] of [
    [943,-315,.04,35,58,13.8,0x7e8885,1],[960,-404,.03,42,78,10.67,0x89887f,0],
    [840,793,-.94,69,31,12.8,0x7c8e88,0],[880,705,-.12,78,45,12.0,0x8e9287,1],
    [766,686,-1.03,52,34,11.5,0x809197,1],[919,564,2.89,80,41,11.7,0x969b8c,0],
    [842,403,1.34,67,49,14.3,0x889a92,1],[962,355,.54,47,29,9.0,0x808f91,0],
    [730,-535,-1.54,59,31,13.3,0x7b8b87,1],[674,-668,-1.29,72,41,12.7,0x9a9b8e,0],
    [491,-626,2.74,64,44,13.5,0x87948a,1],[482,-755,2.95,58,32,11.9,0x98978e,0],
    [352,-997,Math.PI,49,24,10.26,0x849497,1],[211,-1004,Math.PI,51,26,9.2,0x949486,0],
    [6,-964,Math.PI*.16,62,28,13.8,0xa2a195,1],[-179,-927,Math.PI*.12,50,27,13.1,0x95988d,0],
    [-115,-603,.17,65,36,9.1,0x8b978b,0],[18,-532,2.97,66,41,13.1,0x989d94,1],
    [283,-539,.64,74,39,11.3,0x7d928d,0],[227,-670,.24,59,44,12.0,0x989a89,1]
  ]){
    const connected=x===842&&z===403;
    place('Outer industrial lots / split-bay transit shed',[x,z],yaw,(k,detail)=>{
      if(connected)railReceiptHall(k,{w,d,h,detail});
      else outboundBerth(k,{w,d,h,detail,clad:color,style});
    },
      {range:740,near:125});
  }
  for(const [x,z,w,h,yaw] of [
    [944,853,64,25,.27],[924,663,59,30,.05],[920,476,56,30,-.27],
    [480,-534,83,25,.19],[725,-748,60,20,-1.57],[-105,-989,59,26,.04],
    [102,-988,66,27,.04],[-187,-580,56,26,-.11],[169,-586,67,27,.08]
  ]){
    place('Outer industrial lots / separate silo and transfer galleries',[x,z],yaw,
      (k,detail)=>grainWorks(k,{width:w,detail,height:h,river:x===944&&z===853}),{range:1050,near:135});
  }
  for(const [x,z,d,yaw] of [[894,600,83,.27],[947,509,118,.09],[661,-579,104,-.16],[546,-699,96,1.22],
    [-72,-621,46,1.37],[107,-700,81,-.34],[194,-533,73,.21]]){
    place('Outer industrial lots / overhead trunk headers',[x,z],yaw,(k,detail)=>productRow(k,{depth:d,detail}),
      {range:790,near:110});
  }
  for(const [x,z,yaw] of [[784,578,-.49],[830,558,1.44],[677,-578,-1.67],[378,-847,2.54],
    [-100,-841,2.90],[-184,-619,-1.12],[34,-617,2.73],[182,-583,1.52]]){
    place('Access court / security and vehicle processing',[x,z],yaw,k=>serviceGate(k,true),{range:575,silhouette:true});
  }
  for(const [x,z,s] of [[774,772,-1],[790,586,1],[931,501,1],[844,385,1],[684,-631,1],[480,-785,1],
    [338,-977,1],[61,-953,-1],[-145,-915,1],[-25,-602,1],[193,-574,-1]]){
    place('Transfer court / parked outbound trailers',[x,z],0,(k,detail,y)=>truckApron(k,{detail,side:s,x,z,y,ground}),
      {range:575,near:100});
  }
}
