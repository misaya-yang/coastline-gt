// South Exchange freight parcels in metres. All elevations attach to the
// existing parcel datum. These fronts address the yard and its service lane.
export function dressFreightEnd(body,mats,{w,d,h,lantern,low}) {
 const {stone,iron,sheet,glass,warmGlazing,masonryReturn}=mats;
 const north=d*.50,coat=lantern?0x7d8b87:0x94745a,trim=lantern?0x505e58:0x685a4c;
 const wall=lantern?sheet:masonryReturn;
 const skin=(key,mat,x,y,out,width,height,depth,color)=>body(key,mat,x,y,north+out,width,height,depth,color);
 const door=lantern?-w*.207:w*.177,span=Math.min(4.44,w*.34),left=door-span*.5,right=door+span*.5;
 const doorTop=h-1.21;
 body('south freight storage shell',wall,0,h*.50+.34,-.22,w-.12,h-.67,d-.50,coat);
 skin('south freight lower apron wall',stone,0,.60,-.079,w,.72,.41,0x827a68);
 skin('south freight braced edge wall',wall,(-w*.5+left)*.5,(doorTop+.89)*.5,-.055,left+w*.5,doorTop-.89,.40,coat);
 skin('south freight braced edge wall',wall,(w*.5+right)*.5,(doorTop+.89)*.5,-.055,w*.5-right,doorTop-.89,.40,coat);
 skin('south freight shutter lintel',iron,door,doorTop+.145,.031,span+.19,.29,.31,trim);
 skin('south freight old clerestory lintel',wall,0,h-.21,-.046,w,.49,.41,coat);
 skin('south freight inner rolling gate',sheet,door,(doorTop+.91)*.5,-.285,span-.04,doorTop-.91,.11,0x596961);
 for(const x of [left,right]){
  skin('south freight shutter jamb and roller guides',iron,x,(doorTop+.88)*.5,.064,.16,doorTop-.88,.42,trim);
  skin('south freight dock bumpers',iron,x,.87,.41,.34,.76,.39,0x353a34);
 }
 for(const x of [-w*.40,-w*.125,w*.13,w*.40]){
  if(x>left-.45&&x<right+.45)continue;
  const size=Math.min(2.44,w*.152);
  skin('south freight upper window pockets',iron,x,h-1.0,.05,size,.91,.18,trim);
  skin('south freight dark wire glass',lantern?glass:warmGlazing,x,h-1.0,.145,size-.23,.67,.035,lantern?0x596a68:0x827665);
  if(!low)for(const off of [-.24,0,.24])skin('south freight riveted window frames',iron,x+size*off,h-1.0,.17,.052,.69,.049,trim);
 }
 const awning=span+1.13;
 skin('south freight reinforced dock platform',stone,door,.31,.98,awning+.37,.62,2.27,0x858073);
 skin('south freight channel curb',iron,door,.61,2.10,awning+.31,.10,.13,0x51594f);
 skin('south freight dock hood',sheet,door,doorTop+.157,.84,awning,.17,1.73,0x71796b);
 for(const x of [left-.39,right+.39]){
  skin('south freight bearing columns',iron,x,(doorTop+.30)*.5,1.51,.11,doorTop-.30,.13,trim);
 }
}

export function dispatchUpperDetails(body,mats,{w,d,h,base,low}){
 const {stone,iron,sheet,masonryReturn,glass}=mats;
 const roof=base+h,ochre=0x8e826b,metal=0x515c57;
 const nx=w*.233,nz=-d*.188;
 body('dispatch brick and steel stair overrun',masonryReturn,nx,roof+1.38,nz,w*.445,2.77,d*.405,0x837663);
 body('dispatch asymmetric staircase head flashing',iron,nx,roof+2.81,nz,w*.492,.194,d*.447,metal);
 body('dispatch stair clerestory liner',iron,nx,roof+1.79,nz+d*.209,w*.291,1.08,.124,0x414945);
 body('dispatch stair clerestory',glass,nx,roof+1.79,nz+d*.214,w*.277,.91,.061,0x607475);
 for(const j of [-1,0,1])body('dispatch divided roof sash',iron,nx+w*.087*j,roof+1.79,nz+d*.218,.067,.92,.088,metal);
 // The office retains its original vertical service core and footprint.
 // Split the deep visible north cap into structural concrete and zinc.
 body('dispatch exposed concrete capital',stone,0,roof-.126,d*.503,w+.25,.357,.506,ochre);
 body('dispatch exposed concrete capital',stone,-w*.502,roof-.126,0,.506,.357,d-.27,ochre);
 body('dispatch retained brick goods lift',masonryReturn,-w*.329,(roof+base)*.5,d*.502,w*.202,h+.04,.19,0x9d8270);
 body('dispatch goods lift chain guide',iron,-w*.332,(roof+base)*.5,d*.529,.255,h-.21,.209,metal);
 for(let y=base+.70;y<roof-.37;y+=3.50){
  body('dispatch cast stone drip',stone,0,y,d*.510,w-.24,.145,.47,ochre);
  body('dispatch cast stone drip',stone,-w*.508,y,0,.42,.145,d-.24,ochre);
 }
 for(const x of [-w*.452,w*.453]){
  body('dispatch rain leaders',iron,x,(roof+base)*.5,d*.528,.162,h,.146,0x686c5c);
  body('dispatch rain leader hopper',sheet,x,roof-.315,d*.548,.322,.43,.304,0x646b61);
  if(!low)for(let y=base+1.0;y<roof-.40;y+=2.20)
   body('dispatch leader clamps',iron,x,y,d*.532,.204,.074,.184,metal);
 }
}

export function exchangeBacklotBlock(body,mats,{w,d,variant,z}){
 const {stone,iron,sheet,workshop,masonryReturn,glass,low}=mats;
 const laboratory=z<-418;
 const wide=variant%3===0;
 const h=laboratory?(wide?8.82:12.13):wide?6.74:9.68;
 const setback=laboratory?d*.102:-d*.116;
 const wall=laboratory?0x85908c:0x997b62,trim=laboratory?0x65716a:0x766552;
 body('south exchange backlot foundation',stone,0,-.12,0,w+.17,1.02,d+.14,0x766f62);
 body('south exchange backlot working floor',masonryReturn,0,1.95,0,w-.11,3.76,d-.14,wall);
 body('south exchange backlot belt cornice',stone,0,3.84,0,w+.15,.25,d+.16,trim);
 body('south exchange backlot shifted upper storeys',laboratory?workshop:masonryReturn,-w*.081,(h+3.97)*.5,setback,w*.83,h-3.97,d*.73,wall);
 body('south exchange backlot roof fascia',iron,-w*.081,h+.11,setback,w*.88,.23,d*.80,trim);
 const north=setback+d*.375,west=-w*.502;
 const windows=laboratory?4:3;
 for(let j=0;j<windows;j++){
  const x=(j-(windows-1)*.5)*(w*.68/windows)-w*.081;
  if(!laboratory&&j===1)continue;
  body('south exchange backlot dark casements',iron,x,h-1.48,north, w*.60/windows,1.78,.14,0x4a5350);
  body('south exchange backlot casement glass',glass,x,h-1.48,north+.08,w*.53/windows,1.43,.074,0x586968);
  if(!low)body('south exchange backlot projecting sills',stone,x,h-2.32,north+.125,w*.66/windows,.15,.39,trim);
 }
 for(const z of [-d*.275,d*.017,d*.264]) {
  body('south exchange backlot access door steel frames',iron,west,1.65,z,.19,2.56,d*.153,0x59615a);
  body('south exchange backlot access door paint',sheet,west-.114,1.65,z,.10,2.33,d*.127,0x778177);
 }
 if(laboratory){
  body('south exchange backlot ventilation penthouse',sheet,w*.132,h+1.04,-d*.155,w*.28,1.85,d*.35,0x78837d);
  body('south exchange backlot exhaust guy rail',iron,w*.245,h+2.16,-d*.15,w*.309,.208,d*.37,0x68766e);
 }else{
  body('south exchange backlot tall service riser',masonryReturn,-w*.31,(h+1.67)*.5,-d*.243,w*.24,h+1.67,d*.21,0x997f69);
  body('south exchange backlot tall riser coping',iron,-w*.31,h+1.75,-d*.243,w*.268,.192,d*.25,trim);
 }
}

// Existing cadastral footprints. This pair serves different decades and uses:
// the water-side chandlery takes rail freight, the later exchange keeps cold stores.
export function cargoExchangeWarehouse(body,mats,{w,d,refrigeration}){
 const {stone,iron,sheet,masonryReturn,glass,warmGlazing,low}=mats;
 const h=refrigeration?9.18:13.40;
 const coal=refrigeration?0x6a7780:0x5b5d51,cap=refrigeration?0xa3a398:0xa99b87;
 const brick=refrigeration?0xb0a393:0xae826d,frame=0x59635c;
 const wall=masonryReturn;
 const plinth=.37;
 body('exchange warehouse sunk raft',stone,0,-.21,0,w+.23,1.16,d+.24,0x797668);
 const front=(axis,sign,u,y,o,span,hh,depth,key,mat,tone)=>{
  const width=axis==='x'?w:d,edge=sign*(width/2+o);
  if(axis==='x')body(key,mat,edge,y,u,depth,hh,span,tone);
  else body(key,mat,u,y,edge,span,hh,depth,tone);
 };
 function elevation(axis,sign,faces){
  const size=(axis==='x'?d:w),outer=.36;
  const half=size*.5;
  const part=(u,y,o,span,hh,depth,key,mat,tone)=>front(axis,sign,u,y,o,span,hh,depth,key,mat,tone);
  const levels=[plinth,h,...faces.flatMap(({bottom,top})=>[bottom,top])].sort((a,b)=>a-b);
  for(let i=0;i<levels.length-1;i++){
   const lo=levels[i],hi=levels[i+1];
   if(hi-lo<.015)continue;
   let edge=-half;
   const ports=faces.filter(({bottom,top})=>bottom<hi-.001&&top>lo+.001).sort((a,b)=>a.u-b.u);
   for(const {u,span} of ports){
    const tip=u-span*.5;
    if(tip>edge+.010)part((tip+edge)*.5,(lo+hi)*.5,-outer*.5,tip-edge,hi-lo,outer,'exchange bonded face',wall,brick);
    edge=u+span*.5;
   }
   if(half-edge>.010)part((half+edge)*.5,(lo+hi)*.5,-outer*.5,half-edge,hi-lo,outer,'exchange bonded face',wall,brick);
  }
  for(const {u,bottom,top,span,type} of faces){
   const hh=top-bottom,y=(bottom+top)*.5;
   if(type==='open'){
    part(u,y,-2.42,span+.19,hh+.04,.13,'exchange loading bay rear wall',wall,0x5d584e);
    part(u,bottom-.078,-.86,span-.05,.16,2.68,'exchange loaded bay solid floor',stone,0x9e9785);
    part(u,top+.07,.085,span+.34,.24,.51,'exchange high cargo lintel',stone,cap);
   }else{
    const shutter=type==='roll';
    part(u,y,-.29,span-.03,hh-.025,.12,'exchange deep frame reveal',iron,frame);
    part(u,y,-.198,span-.13,hh-.15,.090,shutter?'exchange door folded steel':'exchange workshop glazing',
     shutter?sheet:glass,shutter?coal:type==='warm'?0x6c716a:0x536b6c);
    if(shutter){
     if(!low)for(let v=bottom+.23;v<top-.22;v+=.32)
      part(u,v,-.143,span-.19,.082,.035,'exchange individual shutter folds',iron,0x6d7771);
    }else{
     for(const a of low?[0]:[-.24,.23])part(u+a*span,y,-.132,.071,hh-.11,.08,'exchange window stiles',iron,frame);
     part(u,y+hh*.154,-.114,span-.12,.075,.081,'exchange headlight transom',iron,frame);
    }
   }
   if(type!=='roll')part(u,bottom-.045,.061,span+.23,.125,.32,'exchange overhanging sill',stone,cap);
   for(const a of [-1,1]){
    part(u+a*(span*.50+.061),y,.052,.133,hh+.037,.209,'exchange edge and jamb brickwork',wall,brick);
    if(type==='roll'||type==='open')
     part(u+a*(span*.50+.25),bottom+.22,.44,.24,.50,.28,'exchange bollard and loading buffer',iron,0x88734d);
   }
  }
  part(0,plinth+.005,.004,half*2+.06,.33,.21,'exchange rubbing skirt',stone,0x807969);
  part(0,h-.211,.003,half*2+.07,.39,.22,'exchange eaves frieze',stone,cap);
  for(const o of [-.43,.42]){
   part(size*o,h*.49,.077,.085,h-.54,.133,'exchange clay-lined rain leader',iron,0x686953);
   if(!low)part(size*o,h-.58,.123,.30,.32,.24,'exchange rain leader collector',iron,0x7b7866);
  }
 }
 const holes=(width,records)=>records.map(([u,bottom,top,span,type])=>({u:u*width,bottom,top,span:span*width,type}));
 if(refrigeration){
  elevation('x',-1,holes(d,[[-.23,.58,3.63,.24,'roll'],[.18,.57,3.82,.26,'open'],
   [-.14,5.2,7.18,.60,'warm'],[.315,5.2,7.18,.17,'window']]));
  elevation('z',-1,holes(w,[[-.28,1.32,3.08,.24,'window'],[.17,.52,3.66,.24,'roll'],[.06,5.99,7.10,.55,'warm']]));
  elevation('x',1,[]);elevation('z',1,[]);
  body('exchange cooler roof stone deck',stone,0,h,0,w+.26,.26,d+.27,cap);
  body('exchange refrigeration penthouse',sheet,-w*.218,h+1.32,-d*.178,w*.43,2.61,d*.48,coal);
  body('exchange refrigeration penthouse cap',iron,-w*.218,h+2.68,-d*.178,w*.46,.17,d*.52,0x737b76);
  for(const i of [-1,1]){
   body('exchange paired cooling fans',iron,-w*.218+i*w*.102,h+1.37,-d*.421,w*.164,1.48,.26,frame);
   if(!low)for(let j=0;j<6;j++)
    body('exchange cooler louvers',sheet,-w*.218+i*w*.102,h+.727+j*.209,-d*.433,w*.151,.061,.24,0x777b71);
  }
  body('exchange freezer ramp landing',stone,-w*.5-.47,.30,d*.16,1.17,.61,d*.70,cap);
  body('exchange freezer rain canopy',sheet,-w*.5-.62,4.19,d*.15,1.41,.22,d*.75,coal);
 }else{
  elevation('z',-1,holes(w,[[-.29,.53,4.31,.193,'roll'],[.065,.53,4.67,.253,'open'],[.40,1.35,3.05,.094,'warm'],
   [-.29,6.25,8.46,.24,'window'],[.27,6.34,8.27,.25,'window'],[-.08,9.66,12.16,.153,'open'],
   [.285,10.02,11.96,.213,'window']]));
  elevation('x',-1,holes(d,[[-.18,.61,3.95,.32,'roll'],[.24,2.08,3.89,.22,'warm'],
   [-.21,6.21,8.62,.26,'window'],[.18,9.88,12.0,.24,'window']]));
  elevation('x',1,holes(d,[[-.23,5.36,8.19,.43,'window']]));
  elevation('z',1,[]);
  body('exchange chandlery old roof',sheet,0,h+.093,0,w+.38,.29,d+.34,coal);
  body('exchange chandlery raised breast',wall,-w*.16,h+1.32,-d*.28,w*.46,2.68,d*.427,brick);
  body('exchange chandlery hoist roof',iron,-w*.16,h+2.72,-d*.28,w*.50,.26,d*.45,coal);
  body('exchange chandlery fixed lifting beam',iron,-w*.08,11.87,-d*.5-.43,.24,.31,1.27,frame);
  body('exchange chandlery hoist hanging link',iron,-w*.08,10.97,-d*.5-.98,.059,1.68,.067,frame);
  body('exchange chandlery projecting loading canopy',sheet,-w*.097,4.86,-d*.5-.66,w*.75,.21,1.49,coal);
  for(const u of [-w*.414,w*.236]){
   body('exchange chandlery dock-light housing',iron,u,4.55,-d*.5-.98,.34,.36,.23,frame);
   body('exchange chandlery dock-light glass',warmGlazing,u,4.48,-d*.5-1.06,.25,.16,.062,0xaca19a);
  }
  body('exchange chandlery granite loading stage',stone,-w*.087,.295,-d*.50-.58,w*.80,.59,1.30,cap);
 }
}
