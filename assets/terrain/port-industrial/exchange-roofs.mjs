// The old bonded block and the redeveloped quays are visible together from
// the elevated interchange. Each tower occupies the original parcel; levels
// are whole floors, and services share the instancing of the street facade.
export function exchangeTower(body,materials,lot,stories,floor,podium,wall){
 const {origin:[x,datum,z],width:w,depth:d}=lot;
 const {office,stone,iron,masonryReturn,blocks,low}=materials;
 const central=x>221&&x<346&&z>0&&z<156;
 const point=x>258&&x<314&&z>0&&z<52;
 const east=x>420&&z>45;
 const hotel=x<190||z<0;
 // The centre of the exchange has a pair of staggered commercial spines.
 // Outside the centre a converted mill or hotel steps down to the river.
 const count=point?36:east?21:central?stories+(z>108?2:6):hotel?Math.max(10,stories-4):stories;
 const ridge=podium+count*floor;
 const shaft=hotel?0x977b63:point?0x4b6469:east?0x837769:0x556e71;
 const lintel=hotel?0xa49883:0x738184;
 const dark=0x454f50;
 const screen=(a,y,b,W,H,D,color)=>body('roof services and flanges',iron,a,y,b,W,H,D,color);
 const wallPier=(a,y,b,W,H,D,color)=>body('exchange brick and precast walls',masonryReturn,a,y,b,W,H,D,color);
 function mass(a,b,W,D,lo,hi,tint){
  body('exchange glazed floors',office,a,podium+floor*(hi+lo)*.5,b,W,floor*(hi-lo),D,tint);
  blocks?.add(x+a,datum+podium+floor*hi,z+b,W,D,tint);
  screen(a,podium+hi*floor+.05,b,W+.36,.27,D+.36,dark);
 }
 body('street plinths',stone,0,-.05,0,w+.21,1.16,d+.21,0x827f72);
 body('canopied street frontage',office,0,podium*.5,0,w-.65,podium-.08,d-.65,wall);
 screen(0,podium-.17,0,w+.86,.38,d+.86,dark);
 for(const f of [-1,1])for(const t of [-.42,0,.42]){
  wallPier(w*.48*f,podium*.5,d*t,.59,podium,.68,lintel);
  wallPier(w*t,podium*.5,d*.48*f,.68,podium,.59,lintel);
 }
 if(point||central&&z>105){
  // The exchange's signal tower rises between two return wings. The other
  // end of the block carries a much lower limestone trading hall. The
  // setbacks are whole occupied floors above the common street arcade.
  const light=point?0x8d9c98:0xb8ac96;
  const cap=point?0x425a60:0x70645a;
  const stop=point?count-12:count-5;
  const fins=point?4:6;
  mass(0,0,w*.96,d*.95,0,stop,point?0x3e5962:wall);
  mass(-w*.043,-d*.12,w*.77,d*.68,stop,count-2,shaft);
  mass(-w*.05,-d*.18,w*.58,d*.46,count-2,count,cap);
  for(const side of [-1,1]){
   // The vertical elevation mouldings bear on the original street piers.
   const Y=podium+floor*stop;
   for(let j=0;j<=fins;j++){
    const u=(j/fins-.5)*.91;
    wallPier(w*u,(Y+podium)*.5,d*.479*side,point?.43:.51,Y-podium,.68,light);
    if(j%2===0)wallPier(w*.487*side,(Y+podium)*.5,d*u,.69,Y-podium,.59,light);
   }
   const core=w*(side*.346-.043),h=ridge-2*floor;
   wallPier(core,(h+podium)*.5,-d*.12,w*.116,h-podium+1.03,d*.74,light);
   screen(core,h+.71,-d*.12,w*.13,.54,d*.76,cap);
   for(const y of [Y-2*floor,Y-.83,h-.45]){
    const high=y>Y;
    screen(high?-w*.043:0,y,side*d*(high?.344:.489)-(high?d*.12:0),
     w*(high?.79:.99),.91,.47,cap);
   }
   if(!low)for(let j=1;j<stop;j+=point?4:3){
    screen(0,podium+j*floor,d*side*.493,w*.96,.25,.55,light);
   }
  }
  if(point){
   // Open navigation beacon crown, stepped aerials and enclosed lift house.
   const cx=-w*.05,cz=-d*.18;
   for(const a of [-1,1])for(const b of [-1,1]){
    wallPier(cx+w*.256*a,ridge+4.19,cz+b*.207*d,.76,8.49,.63,light);
   }
   screen(cx,ridge+8.42,cz,w*.59,.56,d*.48,light);
   screen(cx,ridge+3.11,cz,w*.38,6.21,d*.31,cap);
   for(const [a,h] of [[-.213,15.63],[.164,9.44]]){
    screen(cx+w*a,ridge+8.58+h*.5,cz,.44,h,.44,light);
    screen(cx+w*a,ridge+9.31,cz,1.11,1.33,1.09,cap);
   }
  }else{
   screen(-w*.05,ridge+1.93,-d*.18,w*.51,3.86,d*.43,cap);
   screen(-w*.05,ridge+3.97,-d*.18,w*.55,.28,d*.47,light);
  }
 }else if(hotel){
  // Deep piers carry the old hotel and its stepped two-storey lantern.
  const lo=count-3;
  mass(0,0,w*.97,d*.96,0,lo,wall);
  mass(.07*w,-.04*d,.79*w,.73*d,lo,count,shaft);
  for(const f of [-1,1])for(const t of [-.44,-.17,.17,.44]){
   wallPier(w*t,podium+floor*lo*.5,d*f*.486,.66,floor*lo+.23,.46,shaft);
   wallPier(w*f*.488,podium+floor*lo*.5,d*t,.52,floor*lo+.23,.63,shaft);
  }
  const top=ridge+2.57;
  wallPier(-w*.11,ridge+1.36,0,w*.45,2.72,d*.47,shaft);
  screen(-w*.11,top+.18,0,w*.48,.37,d*.50,lintel);
  screen(-w*.11,top+.71,0,w*.35,1.04,d*.37,dark);
 }else{
  // Offset curtain walls with an independently rising masonry escape
  // core and a lower wing, separated at the mechanical transfer floor.
  const hand=east||x<255?1:-1;
  const lo=Math.round(count*(point?.52:east?.64:.41)),upper=count-(point?6:3);
  mass(0,0,.99*w,.98*d,0,lo,wall);
  mass(hand*w*.095,-.046*d,w*.78,d*.87,lo,upper,shaft);
  mass(hand*w*.16,-.11*d,w*.65,d*.70,upper,count,shaft);
  const wing=-hand*w*.334;
  wallPier(wing,podium+floor*(upper+1)*.5,-d*.17,w*.25,floor*(upper+1),d*.48,lintel);
  screen(wing,podium+floor*(upper+1),-d*.17,w*.28,.40,d*.5,dark);
  const cx=hand*w*.228,cz=-d*.185;
  const service=point?6.18:east?4.19:2.84;
  screen(cx,ridge+service*.5,cz,w*.44,service,d*.45,shaft);
  for(const side of [-1,1]){
   const stair=hand*(w*.48+.016);
   wallPier(stair,podium+floor*count*.5,d*side*.252,.42,floor*count+.59,.58,lintel);
   for(let j=0;j<(low?2:5);j++)
    screen(cx,ridge+.51+(service-1)*j/(low?1:4),cz+side*(d*.225+.083),.45*w,.19,.19,dark);
  }
  if(point||east){
   screen(cx,ridge+service+.08,cz,w*.47,.34,d*.48,lintel);
   screen(cx,ridge+service+2.46,cz,w*.20,4.79,d*.24,dark);
   screen(cx,ridge+service+9.60,cz,.31,14.02,.31,lintel);
   screen(cx,ridge+service+6.27,cz,5.18,.17,.36,lintel);
  }
 }
}

// Whole attached roof bays turn the surrounding lower workshops into a
// pitched district. The footprint and floor of the preceding building stay put.
export function millRoof({inst,local},materials,{origin,width,depth},top,variant){
 const {sheet,iron}=materials;
 const bays=width>17?2:1;
 const w=width*.97/bays,d=depth*.97;
 const rise=w*(variant===0?.27:.19);
 for(let i=0;i<bays;i++){
  const dx=w*(i+.5-bays*.5),pitch=Math.atan2(2*rise,w);
  const tint=variant===3?0x7e624f:variant===7?0x59686b:0x827260;
  inst('Meridian / pitched mill returns','gable',sheet,...local(origin,dx,top+rise*.50,0),
   w,rise,d,0,tint);
  for(const side of [-1,1]){
   inst('Meridian / lead-clad mill roofs','box',sheet,...local(origin,dx+side*w*.25,top+rise*.5+.037,0),
    Math.hypot(w*.5,rise)+.25,.215,d+.38,0,0x5d6768,0,-side*pitch);
  }
  inst('Meridian / brick flues','box',iron,...local(origin,dx-w*.22,top+rise*.72,-d*.28),
   .91,rise+2.58,1.26,0,tint);
 }
}
