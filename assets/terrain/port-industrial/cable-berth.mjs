import {assembly} from './geometry.mjs';
import {MERIDIAN_BERTH} from '../port-quay.mjs';
import {railwayBuilding} from './works.mjs';

// After the container pier the lighter quay narrows. Sheer, beam and mooring
// points refer to the 58 m cable tender in tools/port-works/cable_ship.py.
const tender={id:'cable-repair-berth',kind:'slip-tender',yaw:Math.PI,range:548};
const tide=MERIDIAN_BERTH.tide;
const aboard=[-288.92,tide,267];
const concrete=0x918779,steel=0x495859,red=0x985437,cable=0x303939,zinc=0x939984;
const deck=2.18;

function dockside(T,materials,detail){
 const k=assembly(T,materials,{segments:detail?14:8});
 const beam=(a,b,w,c=steel,d=w)=>k.beam('steel',c,a,b,w,d);
 const box=(p,d,c=steel)=>k.slab('steel',c,p,d);
 const line=(a,b,w=.071)=>k.round('steel',cable,a,b,w);
 for(let i=0;i<8;i++){
  const z=232.5+i*9;
  // The wall and the ship have independent foundations.
  k.slab('concrete',concrete,[-272.22,deck-.53,z],[15.64,1.06,8.98]);
  for(const x of [-278.60,-271.92,-265.78]){
   k.round('concrete',0x7c756b,[x,-4.17,z],[x,deck-.73,z],.72);
   k.round('steel',0x575851,[x,-.94,z],[x,.24,z],.778);
  }
  for(const sign of [-1,1])box([-279.89,deck-.59,z+sign*1.18],[.61,1.94,.63],cable);
  box([-280.28,deck-.48,z],[.42,2.01,3.62],0x363939);
  for(const dz of [-3.32,-2.54]){
   k.round('steel',steel,[-278.53,deck,z+dz],[-278.53,deck+.65,z+dz],.26);
   k.round('steel',zinc,[-278.53,deck+.56,z+dz],[-278.53,deck+.72,z+dz],.32);
  }
  if(detail){
   box([-277.62,deck+.029,z],[.14,.058,8.91],0xb69d65);
   box([-264.77,deck+.09,z],[.47,.18,8.86],concrete);
  }
 }
 for(const [a,b] of [
  [[-283.28,tide+6.32,246],[-278.53,deck+.32,238.2]],
  [[-282.07,tide+4.76,288],[-278.53,deck+.32,293.2]]
 ]){
  const mid=a.map((v,i)=>(v+b[i])*.5-(i===1?.52:0));
  line(a,mid);line(mid,b);
 }
 // Separate cast pedestal and slew ring, asymmetric counterweight, hoist
 // housing, access galleries and a triangulated jib over the stern drum.
 const mast=[-271.95,0,280.6],at=(x,y,z)=>[mast[0]+x,y,mast[2]+z];
 k.slab('concrete',concrete,at(0,deck+.48,0),[8.1,.96,8.51]);
 for(const dx of [-3.34,3.34])for(const dz of [-3.06,3.06]){
  beam(at(dx,deck+.79,dz),at(dx*.44,9.82,dz*.44),.93,red,.84);
  beam(at(dx,deck+.79,dz),at(-dx*.44,9.82,dz*.44),.27,zinc);
 }
 k.round('steel',steel,at(0,9.08,0),at(0,10.52,0),3.18);
 k.round('steel',red,at(0,10.36,0),at(0,11.03,0),3.44);
 box(at(1.33,11.13,0),[11.07,.77,6.23],steel);
 k.slab('sheet',0x777962,at(3.67,13.21,0),[5.98,3.57,5.22]);
 box(at(3.67,15.11,0),[6.41,.23,5.74]);
 for(let i=0;i<3;i++)k.slab('concrete',0x7c7466,at(6.61,10.45+i*.64,0),[2.32,.61,5.44]);
 for(const d of [-1,1]){
  beam(at(-2.71,11.22,d*2.13),at(3.21,24.65,d*1.26),.55,red);
  beam(at(5.97,11.37,d*2.12),at(3.21,24.65,d*1.26),.41,red);
  line(at(3.21,24.65,d*1.26),at(-19.01,28.91,d*.51));
  line(at(3.21,24.65,d*1.26),at(-12.72,23.62,d*.89));
  const spar=(s,r)=>at(-2.69-16.32*s+r*(.47+.39*Math.sin(s*Math.PI)),
     12.13+s*16.78+r*(.47+.39*Math.sin(s*Math.PI)),d*(1.78-1.25*s));
  for(let j=0;j<9;j++){
   const a=j/9,b=(j+1)/9;
   for(const r of [-1,1])beam(spar(a,r),spar(b,r),.27,red);
   beam(spar(a,j%2?1:-1),spar(b,j%2?-1:1),.19,zinc);
   if(detail)beam(spar(a,1),spar(a,-1),.138,red);
  }
  // Link the top and lower chords at both pin bearings.
  for(const end of [0,1])beam(spar(end,1),spar(end,-1),.34,red);
  line(at(-19.01,28.91,d*.46),at(-19.01,16.32,d*.31),.056);
 }
 box(at(3.21,24.64,0),[.61,.65,3.36],red);
 box(at(-19.01,28.91,0),[1.57,.92,1.61],red);
 box(at(-19.01,16.24,0),[.97,.92,.82],0xb0813d);
 box(at(-3.24,11.77,-2.83),[3.14,.68,2.75],red);
 k.slab('glass',0x537075,at(-3.21,13.17,-2.84),[2.94,2.11,2.48]);
 box(at(-3.21,14.28,-2.84),[3.26,.17,2.84],steel);
 if(detail){
  for(const u of [-4.62,-3.22,-1.83])beam(at(u,11.97,-4.09),at(u,14.27,-4.09),.13);
  for(let j=0;j<6;j++)box(at(3.47,12.23+j*.29,-2.66),[3.35,.112,.16]);
  for(let j=0;j<7;j++)beam(at(-1.49+j*1.17,11.46,-3.17),at(-1.49+j*1.17,12.43,-3.17),.073);
  beam(at(-1.49,12.43,-3.17),at(5.54,12.43,-3.17),.084,zinc);
 }
 const unit=k.finish('Meridian / cable berth shearlegs and moorings');
 for(const mesh of unit.children){
  mesh.castShadow=detail&&mesh.material!==materials.glass;
  if(mesh.material===materials.glass){
   // The slewing cab has no building interior. Provide an explicit zero
   // pane extent rather than depending on a previous mesh's attribute.
   const n=mesh.geometry.attributes.position.count;
   mesh.geometry.setAttribute('pane',new T.BufferAttribute(new Float32Array(n*4),4));
  }
  mesh.geometry.translate(-aboard[0],-tide,-aboard[2]);
 }
 return unit;
}

export async function cableBerth(T,art,track,ground,low){
 const ship=await railwayBuilding(T,art,tender,aboard,track,low);
 const fixture=new T.LOD();
 fixture.name='Meridian / powered west cable berth';
 fixture.position.fromArray(aboard);
 if(!low)fixture.addLevel(dockside(T,art.materials,true),0);
 fixture.addLevel(dockside(T,art.materials,false),low?0:122,.14);
 fixture.addLevel(new T.Group(),tender.range,.19);
 for(const x of [-296.9,-288.9,-281])for(const z of [238,267,296]){
  if(ground(x,z)>tide-2.8)throw Error('Insufficient cable berth draft');
 }
 return [ship,fixture];
}
