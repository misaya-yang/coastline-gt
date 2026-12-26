// Two different working loads on the surveyed north quay. Build in the
// parent portal's coordinate frame so the rails and loads switch LOD together.
const iron=0x515b59,ochre=0xafa068,red=0xa45436,light=0xb4b09b,glass=0x425863;
function machineHouse(k,x,y,z,detail){
 k.slab('enamel',light,[x,y+.38,z],[2.7,.76,3.41]);
 k.slab('glass',glass,[x,y+1.43,z],[2.52,1.37,3.22]);
 k.slab('iron',iron,[x,y+2.16,z],[2.98,.19,3.73]);
 for(const d of [-1,1])for(const a of [-1,1]){
  k.slab('enamel',light,[x+1.25*d,y+1.42,z+1.61*a],[.13,1.44,.13]);
  if(detail)k.slab('iron',iron,[x+1.27*d,y+1.42,z+.67*a],[.063,1.38,.073]);
 }
}

export function containerHoist(k,detail,shippingBox){
 // The right-hand runway rises 0.44 m in a 53 m rail length, as does its mate.
 const z=-9.6,x=2.27,top=v=>10.66+.44*(v+23)/53+.0425,h=top(z);
 for(const u of [-10,6.8]){
  k.slab('iron',iron,[u,h+.51,z],[.79,.55,5.77]);
  for(const d of [-1,1]){
   const v=z+d*2.13;
   k.round('iron',0x45463f,[u-.37,top(v)+.292,v],[u+.37,top(v)+.292,v],.30);
   if(detail)k.round('enamel',ochre,[u-.41,top(v)+.292,v],[u+.41,top(v)+.292,v],.15);
  }
 }
 for(const d of [-1,1]){
  const v=z+d*1.91;
  k.slab('enamel',ochre,[-1.6,h+1.27,v],[17.84,1.14,.69]);
  k.slab('iron',iron,[-1.6,h+1.93,v],[17.97,.22,.85]);
  if(detail)for(let i=0;i<11;i++)k.slab('enamel',0x947849,[-9.78+i*1.61,h+1.26,v],[.1,1.06,.79]);
  k.slab('iron',iron,[x+d*1.07,h+2.19,z],[.43,.47,5.34]);
  k.slab('enamel',red,[x+d*1.13,h-3.12,z],[.22,.37,12.07]);
  for(const a of [-1,1]){
   k.round('iron',iron,[x+d*.82,h+2.23,z+a*2.49],[x+d*1.13,h-3,z+a*5.84],.061);
   k.slab('enamel',red,[x+d*1.13,h-3.33,z+a*6],[.19,.28,.22]);
  }
  k.slab('enamel',red,[x,h-3.18,z+5.89*d],[2.45,.36,.24]);
 }
 machineHouse(k,-5.9,h+2,z,detail);
 k.slab('iron',iron,[x,h+2.56,z],[3.17,.33,5.26]);
 k.round('enamel',red,[x-.99,h+3.22,z],[x+.99,h+3.22,z],.58);
 for(const d of [-1,1])k.slab('iron',iron,[x+1.08*d,h+3.18,z],[.22,1.05,1.15]);
 shippingBox(k,x,h-3.46-2.591,z,0x944d38,detail);
}

export function timberHoist(k,detail,at){
 // Hardwood quay trolley already carries a short crosshead at centre −3.20.
 const x=1.7,z=4.6,h=at(0,z)+10.38;
 machineHouse(k,x,h+.81,z+1.11,detail);
 k.round('iron',iron,[x-1.09,h+1.37,z-1.66],[x+1.09,h+1.37,z-1.66],.51);
 for(const a of [-1,1]){
  k.slab('iron',iron,[x+a*1.16,h+1.32,z-1.66],[.21,1.17,1.27]);
  k.slab('iron',iron,[x,h-5.33,z+2.36*a],[2.94,.17,.28]);
  for(const b of [-1,1]){
   k.round('iron',iron,[x+b*.72,h-3.25,z+1.46*a],[x+b*1.41,h-5.33,z+2.36*a],.06);
  }
 }
 for(let i=0;i<4;i++){
  const datum=h-5.05+.37*i;
  k.slab('sheet',i%2?0x9d7b52:0xbe9e72,[x,datum,z],[2.49,.34,7.67]);
  for(const a of [-1,1])k.slab('iron',iron,[x,datum,z+a*2.07],[2.55,.36,.109]);
 }
 if(detail)for(const a of [-1,1])for(let i=1;i<6;i++)
  k.slab('iron',iron,[x-1.25+i*.415,h-4.5,z+a*3.841],[.023,1.45,.024]);
}
