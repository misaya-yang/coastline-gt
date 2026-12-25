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
