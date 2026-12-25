import {assembly} from './geometry.mjs';

const dark=0x393e3f, zinc=0x798282, rubber=0x373735, cream=0xb6afa0, amber=0xc19d50;

function pallet(k,x,z,{yaw=0,close=false,loaded=false}={}){
  const wood=0x9a7e5e,c=Math.cos(yaw),s=Math.sin(yaw);
  const slab=(kind,col,a,y,b,w,h,d)=>k.slab(kind,col,[x+c*a+s*b,y,z-s*a+c*b],[w,h,d],[0,yaw,0]);
  for(const a of [-.43,0,.43])slab('paint',0x77705f,a,.061,0,.103,.122,.78);
  for(const b of [-.32,-.16,0,.16,.32])slab('paint',wood,0,.14,b,1.19,.052,.122);
  if(!loaded)return;
  slab('paint',0x9c886b,0,.64,0,1.06,.93,.71);
  if(close)for(const a of [-.43,.43]){
    slab('paint',0x8b6d4b,a,.66,.36,.09,.91,.035);
    slab('metal',0x4c5651,a,1.12,0,.033,.026,.75);
  }
}

function perimeter(k,a,b,close){
  const length=Math.hypot(b[0]-a[0],b[1]-a[1]),count=Math.ceil(length/2.7);
  const at=(u,y)=>[a[0]+u*(b[0]-a[0]),y,a[1]+u*(b[1]-a[1])];
  for(let i=0;i<=count;i++)k.round('metal',0x727d76,at(i/count,-.055),at(i/count,2.19),.046);
  for(const y of [.27,2.08])k.round('metal',0x727d76,at(0,y),at(1,y),.026);
  // Open galvanized welded mesh seen against the light bay wall.
  if(close){
    for(let i=0;i<=count*7;i++)k.beam('metal',0x89948d,at(i/(count*7),.27),at(i/(count*7),2.08),.015);
    for(const y of [.63,1.00,1.36,1.72])k.beam('metal',0x8c968f,at(0,y),at(1,y),.017);
  }
}

export function brickWarehouseService(T,materials,close){
  const k=assembly(T,materials,{segments:close?10:7});
  const pipe=0x707c78,plinthe=0x888477;
  // A shallow integral kerb and upright supports beneath the brick shed's existing canopy.
  k.slab('concrete',plinthe,[.15,.081,-.86],[27.8,.19,1.30]);
  for(const x of [-12.6,-4.7,4.3,12.2]){
    k.slab('concrete',0x888379,[x,.12,-.92],[.72,.29,.60]);
    k.beam('metal',dark,[x,.24,-.92],[x,2.27,-.92],.12,.14);
    k.beam('metal',zinc,[x-.24,2.20,-.92],[x+.24,2.20,-.92],.099);
  }
  for(const [y,r] of [[1.82,.111],[2.11,.074]]){
    k.round('metal',pipe,[-13.1,y,-.92],[12.35,y,-.92],r);
    k.round('metal',pipe,[12.35,.17,-.92],[12.35,y,-.92],r);
    k.round('metal',pipe,[12.35,y,-.92],[12.35,y,-4.97],r);
  }
  k.slab('paint',0x777b69,[-10.2,.58,-.40],[1.16,1.17,.62]);
  k.slab('paint',0x929488,[-10.2,.63,-.061],[.95,.88,.043]);
  pallet(k,-6.3,.20,{close,loaded:true,yaw:.071});
  pallet(k,-4.82,.42,{close,loaded:true,yaw:-.047});
  pallet(k,6.95,-.09,{close,yaw:.12});
  if(close){
    for(const x of [-9.1,-2.48,2.67,8.8])k.round('metal',0x928a76,[x-.06,1.82,-.92],[x+.06,1.82,-.92],.145);
    for(const x of [-12.54,4.22])k.slab('paint',0xa89b75,[x,2.29,-.77],[.42,.114,.22]);
    k.round('metal',0x716557,[8.1,.55,.29],[8.1,.55,.88],.52);
    for(const z of [.27,.91])k.round('paint',0x9d8669,[8.1,.55,z-.044],[8.1,.55,z+.044],.546);
    k.round('metal',dark,[8.1,.55,.20],[8.1,.55,.98],.107);
  }
  const ob=k.finish('Port Meridian / brick warehouse pipe and pallet apron');
  ob.userData.contactPatches=[[-12.6,0,-.92],[-4.7,0,-.92],[4.3,0,-.92],[12.2,0,-.92]];
  return ob;
}

function stackerTyres(T,k,close){
  const shape=[[.435,-.215],[.665,-.252],[.768,-.215],[.803,-.145],[.819,-.090],[.819,.090],
    [.803,.145],[.768,.215],[.665,.252],[.435,.215],[.435,-.215]].map(p=>new T.Vector2(...p));
  const wheel=new T.LatheGeometry(shape,close?24:12);wheel.rotateZ(Math.PI/2);
  for(const side of [-1,1])for(const [z,xs] of [[3.10,[1.43,1.99]],[-3.40,[1.75]]]){
    for(const x of xs)k.add(wheel,'rubber',0x363534,[x*side,.819,z]);
    const hub=(xs.at(-1)+.235)*side;
    k.round('metal',0x797367,[side*.96,.819,z],[hub,.819,z],.41);
    k.round('paint',0x6f6554,[hub,.819,z],[hub+side*.10,.819,z],.32);
    k.round('metal',0x867a63,[hub,.819,z],[hub+side*.135,.819,z],.139);
    if(close)for(let i=0;i<10;i++){
      const a=i/10*Math.PI*2,y=.819+Math.sin(a)*.267,s=z+Math.cos(a)*.267;
      k.round('metal',0x575955,[hub+side*.092,y,s],[hub+side*.142,y,s],.031);
    }
  }
  wheel.dispose();
}

function stackerCab(k,close){
  const cabX=-.82,left=cabX-.72,right=cabX+.72,top=4.15,bottom=2.63;
  k.profile('paint',0x8a8278,[[-.04,2.41],[1.59,2.41],[1.65,2.62],[-.02,2.62]],1.58,{x:cabX});
  k.profile('paint',0xa49d91,[[-.008,top],[1.18,top],[1.27,top+.16],[-.068,top+.19]],1.59,{x:cabX});
  k.face('glass',0x738181,[[left,bottom,1.57],[right,bottom,1.57],[right,top,1.20],[left,top,1.20]]);
  k.face('glass',0x667475,[[right,bottom,-.09],[left,bottom,-.09],[left,top,-.025],[right,top,-.025]]);
  for(const side of [-1,1]){
    const x=cabX+side*.722;
    const glass=[[x,bottom,-.09],[x,bottom,1.57],[x,top,1.20],[x,top,-.025]];
    k.face('glass',side<0?0x667879:0x536564,side<0?glass:glass.reverse());
    k.beam('paint',dark,[x,bottom,1.58],[x,top,1.20],.101,.105);
    k.beam('paint',dark,[x,bottom,-.10],[x,top,-.027],.098,.106);
    if(close){
      k.beam('paint',0x545a5a,[x,bottom,.674],[x,top,.57],.039);
      k.slab('metal',zinc,[x,bottom+.22,.804],[.065,.042,.177]);
      k.round('metal',dark,[x,3.79,.81],[x+side*.26,3.68,.93],.026);
      k.slab('glass',0x708080,[x+side*.28,3.67,.95],[.074,.28,.17]);
    }
  }
  if(close){
    k.round('metal',dark,[-.80,2.72,1.55],[-.46,3.18,1.45],.016);
    k.beam('rubber',0x363930,[-.59,2.99,1.48],[-.31,3.40,1.38],.035);
  }
}

export function reachStacker(T,materials,close){
  const k=assembly(T,materials,{segments:close?16:8}),yellow=0xb59a52,stain=0x9b853f,graphite=0x535651;
  // Full-size loaded-container handler. Local +Z is travel direction.
  k.profile('paint',stain,[[-4.73,.91],[-3.07,.51],[2.76,.56],[4.19,1.05],[4.51,1.29],
    [3.85,1.83],[-3.69,1.77],[-4.87,1.59]],2.58);
  k.profile('paint',yellow,[[-4.86,1.33],[-4.77,2.16],[-4.22,2.49],[-3.27,2.50],[-2.70,2.27],
    [-2.79,1.53]],2.84,{bevel:.12});
  k.profile('paint',0xac904d,[[-3.22,1.74],[-3.20,2.49],[-2.52,2.69],[-1.24,2.69],[-.80,2.19],[-.75,1.77]],2.24);
  k.slab('rubber',graphite,[0,1.87,-4.76],[1.51,.39,.11]);
  stackerTyres(T,k,close);
  for(const side of [-1,1]){
    const x=1.57*side;
    k.profile('paint',yellow,[[2.05,1.54],[2.37,1.79],[3.55,1.79],[4.03,1.51],[3.93,1.40],[2.14,1.40]],1.15,{x});
    k.profile('paint',0xa58d51,[[-4.26,1.41],[-4.01,1.76],[-2.81,1.76],[-2.60,1.48],[-2.72,1.33],[-4.21,1.33]],.81,{x});
    k.round('metal',zinc,[side*.90,1.10,.39],[side*.58,2.92,.35],.19);
    k.round('metal',0xb2b0a1,[side*.58,2.78,.35],[side*.46,3.51,.31],.086);
    k.slab('rubber',0x373636,[side*.85,1.66,4.12],[.33,.22,.152]);
    k.slab('glass',0xb3ada0,[side*.85,1.66,4.21],[.221,.134,.04]);
    if(close){
      for(let i=0;i<8;i++)k.slab('metal',graphite,[side*1.134,2.06,-2.86+i*.15],[.044,.21,.046]);
      k.slab('paint',0x978451,[side*1.18,1.46,-1.22],[.17,.29,1.30]);
      k.slab('metal',dark,[side*1.296,1.53,-.95],[.061,.077,.19]);
      k.slab('signal',0x8a4935,[side*1.07,1.52,-4.89],[.22,.13,.041]);
    }
  }
  stackerCab(k,close);
  k.profile('paint',0x81754b,[[-3.31,2.29],[-3.58,2.78],[-2.99,3.08],[3.64,5.14],[4.08,4.71],[3.82,4.41]],1.00,{bevel:.073});
  k.profile('metal',0x626057,[[2.55,4.01],[3.23,4.71],[5.49,5.28],[5.55,4.85],[4.10,4.45]],.66,{bevel:.029});
  k.round('metal',0x727573,[-.65,2.64,-3.18],[.65,2.64,-3.18],.276);
  k.round('metal',graphite,[0,5.05,5.31],[0,4.50,5.53],.34);
  k.slab('paint',amber,[0,4.36,5.53],[5.96,.34,.56]);
  for(const side of [-1,1]){
    const x=side*2.85;
    k.slab('paint',stain,[x,4.29,5.53],[.31,.33,2.22]);
    for(const end of [-1,1])k.round('metal',dark,[x,4.12,5.53+end*.97],[x,3.88,5.53+end*.97],.119);
  }
  if(close){
    const y=1.34;for(let i=0;i<4;i++){
      const x=-1.91+i*.132;
      k.slab('metal',i%2?zinc:graphite,[x,y+i*.29,.82],[.29,.078,.66]);
    }
    for(const dz of [.48,1.15]){
      k.round('paint',amber,[-1.92,1.39,dz],[-1.49,2.77,dz],.040);
      k.round('paint',amber,[-1.49,2.77,dz],[-1.46,3.18,dz],.035);
    }
    const hose=[[-.43,2.42,-2.99],[-.67,3.12,-3.20],[-.62,3.33,-2.64],[-.57,3.31,-1.48],[-.51,4.66,2.79]];
    for(let i=1;i<hose.length;i++)k.round('rubber',0x3e3c3a,hose[i-1],hose[i],.039);
    k.round('metal',dark,[1.08,2.44,-2.60],[1.08,3.24,-2.60],.084);
    k.round('metal',zinc,[1.08,3.23,-2.60],[1.08,3.27,-2.60],.129);
    k.round('signal',amber,[-.86,4.28,.03],[-.86,4.43,.03],.089);
  }
  const ob=k.finish('Port Meridian / 45 t reach stacker');
  ob.userData.contactPatches=[[-1.99,0,3.10],[1.99,0,3.10],[-1.75,0,-3.40],[1.75,0,-3.40]];
  return ob;
}

export function weighbridge(T,materials,close){
  const k=assembly(T,materials,{segments:close?12:8});
  const deck=0x7c7c72,booth=0x859391,concrete=0x8b8578,pier=0x696959;
  k.slab('concrete',concrete,[0,.12,0],[4.35,.28,21.34]);
  k.slab('paint',deck,[0,.269,0],[3.62,.075,21.34]);
  k.profile('concrete',concrete,[[-14.50,-.018],[-10.668,-.018],[-10.668,.30]],3.68,{bevel:0});
  k.profile('concrete',concrete,[[10.668,-.018],[14.50,-.018],[10.668,.30]],3.68,{bevel:0});
  for(const side of [-1,1]){
    k.slab('paint',pier,[side*1.935,.343,0],[.23,.143,21.18]);
    k.slab('paint',0xb2a08a,[side*1.719,.31,0],[.078,.014,20.92]);
    for(const z of [3,-4,-12.6,12.6]){
      k.round('paint',amber,[side*2.41,-.035,z],[side*2.41,.89,z],.104);
      if(close){
        k.round('rubber',dark,[side*2.41,.57,z],[side*2.41,.75,z],.108);
        k.slab('concrete',concrete,[side*2.41,.035,z],[.38,.091,.36]);
      }
    }
  }
  // The booth's glazed apron is recessed under a flared roof and deep sill.
  const x=-4.16,z=-4.31;
  k.slab('concrete',concrete,[x,.115,z],[3.33,.25,4.45]);
  k.profile('paint',booth,[[-6.20,.23],[-2.47,.23],[-2.47,1.39],[-6.20,1.39]],2.69,{x});
  k.slab('paint',0x6b7776,[x,2.92,z],[3.27,.195,4.28],[0,0,.034]);
  k.slab('glass',0x697975,[x,2.045,z],[2.62,1.3,3.63]);
  for(const sx of [-1,1])for(const sz of [-1,1])k.slab('metal',dark,[x+sx*1.312,2.061,z+sz*1.816],[.077,1.34,.090]);
  k.slab('paint',0x9a956c,[x,1.392,z],[2.84,.134,3.88]);
  k.slab('paint',0x526060,[x-.96,1.57,z+1.892],[.71,2.51,.075]);
  k.slab('metal',dark,[x-.96,1.57,z+1.940],[.056,2.32,.022]);
  if(close){
    for(const j of [-.92,.25,1.26])k.slab('metal',dark,[x+1.326,2.061,z+j],[.075,1.33,.062]);
    k.slab('concrete',cream,[x-.91,.27,z+2.12],[.95,.17,.39]);
    k.round('metal',zinc,[x+1.38,.18,z-1.73],[x+1.38,2.91,z-1.73],.039);
    for(const q of [-5.3,0,5.3])k.slab('rubber',0x56564e,[0,.309,q],[3.58,.015,.024]);
  }
  // Inbound lane is the apron, with a protected reader and a raised arm.
  k.slab('paint',0x86734c,[-2.42,.48,10.93],[.43,.91,.42]);
  k.beam('paint',0xb9ae96,[-2.45,.92,10.84],[-1.58,3.59,10.84],.104,.16);
  k.round('metal',dark,[-2.44,.04,12.06],[-2.44,2.33,12.06],.078);
  k.slab('metal',dark,[-2.44,2.25,12.012],[.24,.57,.202]);
  for(const i of [0,1])k.slab('signal',i?0x567650:0x983d2c,[-2.44,2.16+i*.22,11.899],[.112,.118,.036]);
  perimeter(k,[-5.82,-8.48],[-5.82,1.42],close);
  if(close)k.slab('concrete',0x77776c,[-3.54,.042,6.31],[1.19,.099,3.14]);
  const ob=k.finish('Port Meridian / truck scale and dispatch control');
  ob.userData.contactPatches=[[0,0,-14.5],[0,0,14.5],[x,0,z],[-2.42,0,10.93]];
  return ob;
}

export function coldStoreLoading(T,materials,close){
  const k=assembly(T,materials,{segments:close?16:8}),fascia=0x84908b,concrete=0x968d7d;
  // 48 inch dock, three 3.0 × 3.15 m openings, 2.44 m levellers.
  k.slab('concrete',concrete,[0,.602,-1.55],[17.8,1.235,3.11]);
  k.slab('concrete',0x777569,[0,.155,.045],[17.83,.346,.183]);
  k.slab('metal',0x565a52,[0,.024,1.28],[15.18,.039,.118]);
  k.profile('sheet',0x9c9c89,[[-8.46,.16],[-2.62,.16],[-2.62,5.31],[-8.46,6.17]],17.56);
  k.slab('metal',0x6e7870,[0,5.83,-5.55],[17.99,.14,6.07],[.146,0,0]);
  for(const side of [-1,1]){
    const x=side*8.81;
    k.slab('glass',0x677674,[x,4.91,-5.54],[.055,.54,4.13]);
    k.slab('metal',dark,[x+side*.02,4.62,-5.56],[.071,.044,4.29]);
    if(close)for(const z of [-7.29,-6.02,-4.93,-3.78])k.slab('metal',zinc,[x+side*.04,4.91,z],[.052,.58,.042]);
  }
  k.slab('paint',fascia,[0,4.95,-2.49],[17.7,.97,1.43]);
  k.slab('paint',0x87928a,[0,4.85,-.36],[17.99,.18,5.04],[.066,0,0]);
  k.slab('metal',0x666e67,[0,4.75,2.14],[18.05,.286,.17]);
  for(const [i,x] of [-5.73,0,5.73].entries()){
    const dockY=1.22;
    k.slab('metal',dark,[x,2.91,-2.48],[3.22,3.44,.251]);
    k.slab('sheet',i===1?0x7e877f:0x92968c,[x,2.86,-2.31],[2.99,3.15,.084]);
    k.slab('metal',0x525b56,[x,dockY+.015,-.85],[2.20,.027,2.44]);
    for(const side of [-1,1]){
      k.slab('rubber',0x3f3f36,[x+side*1.65,2.86,-2.12],[.238,3.43,.42]);
      k.slab('rubber',dark,[x+side*1.34,1.09,.039],[.32,.46,.32]);
      if(close){
        k.slab('metal',zinc,[x+side*1.663,3.71,-1.89],[.032,.80,.037]);
        k.slab('metal',0x747a74,[x+side*1.21,1.06,.214],[.071,.31,.026]);
      }
    }
    k.slab('rubber',0x42453e,[x,4.46,-2.12],[3.52,.264,.42]);
    k.slab('metal',dark,[x+1.96,1.52,-2.21],[.25,.39,.18]);
    k.slab('signal',i===1?0x98734b:0x995848,[x+1.96,1.59,-2.10],[.091,.13,.025]);
    if(close)for(let y=1.39;y<4.41;y+=.229)k.slab('paint',0x758078,[x,y,-2.262],[2.92,.019,.025]);
  }
  for(const x of [-8.65,-2.87,2.87,8.65]){
    k.slab('concrete',concrete,[x,.13,1.88],[.57,.33,.64]);
    k.beam('metal',0x66736e,[x,.23,1.88],[x,4.66,1.88],.16,.19);
    k.beam('metal',dark,[x,4.53,1.88],[x,4.70,-2.56],.16,.14);
  }
  // Access platforms, insulated headers and face to face bank of cooler fans.
  k.slab('paint',0x8d9790,[4.38,5.90,-2.67],[5.24,1.11,1.90]);
  for(const x of [2.82,4.38,5.94]){
    k.round('rubber',0x494c47,[x,5.90,-1.70],[x,5.90,-1.65],.45);
    k.round('metal',zinc,[x,5.90,-1.63],[x,5.90,-1.60],.093);
    if(close)for(let blade=0;blade<6;blade++){
      const theta=blade*Math.PI/3;
      const a=[x+.12*Math.cos(theta),5.90+.12*Math.sin(theta),-1.626];
      const b=[x+.36*Math.cos(theta+.24),5.90+.36*Math.sin(theta+.24),-1.625];
      k.beam('metal',0x727b76,a,b,.078,.056);
    }
  }
  k.round('metal',0x8a8b7e,[1.71,5.68,-1.78],[-5.41,5.68,-1.78],.094);
  k.round('metal',0x8a8b7e,[-5.41,5.68,-1.78],[-5.41,5.14,-1.78],.094);
  k.round('metal',0x7e897d,[8.62,.23,-2.28],[8.62,5.17,-2.28],.078);
  k.round('metal',0x7e897d,[8.62,.23,-2.28],[8.62,.15,-1.66],.078);
  pallet(k,-6.64,1.24,{close,loaded:true,yaw:-.087});
  pallet(k,-7.96,.68,{close,yaw:.146});
  perimeter(k,[9.12,-4.8],[9.12,.97],close);
  if(close){
    for(const x of [-5.80,-4.09,-2.30,-.55,1.37])k.round('metal',dark,[x,5.62,-1.78],[x,5.22,-1.78],.036);
    const x=-9.23;
    k.profile('concrete',concrete,[[.40,0],[.40,1.18],[1.32,1.18],[1.32,.79],[1.75,.79],[1.75,.39],[2.18,.39],[2.18,0]],1.08,{x,bevel:.02});
    k.round('paint',amber,[x-.57,.12,2.17],[x-.57,1.9,.74],.034);
    for(const z of [.73,1.41,2.12])k.round('paint',amber,[x-.57,.05,z],[x-.57,z<1.4?1.07:1.22,z],.034);
  }
  const ob=k.finish('Port Meridian / cold-store transfer gallery');
  ob.userData.contactPatches=[[-8.65,0,1.88],[-2.87,0,1.88],[2.87,0,1.88],[8.65,0,1.88]];
  return ob;
}
