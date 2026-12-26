// The two repair inlets have different gauge, deck heights and tide-facing
// headings. Fix the rolling machinery to its rail crowns, not to the seabed.
import {OUTER_HARBOUR} from '../estuary-landform.mjs';
import {surveyPortBounds} from './renewal.mjs';
import {localGround} from '../estuary-working-reaches.mjs';

const deck=OUTER_HARBOUR.tide+2.96;
export const launchShop={point:[538,-933],yaw:.32};
export const shopPlinth=.78;
export const liftingSlips=[
 {id:'East ship lift',point:[613,-902],yaw:.46,gauge:76,scale:1.56,run:42},
 {id:'West fitting basin',point:[289.5,-1013],yaw:0,gauge:61,scale:1.19,run:61}
];
// The floating tender uses chart datum, not the travelled crane's rail height.
export const eastTender=Object.freeze({
 id:'East cable repair berth',point:[616,-905],yaw:.54,y:OUTER_HARBOUR.tide,scale:1
});

export function repairCradle(track){
 const p=track.sample(4110);
 return {point:[p.x-37.8*Math.cos(p.yaw),p.z+37.8*Math.sin(p.yaw)],yaw:p.yaw+.102};
}

export function buildSlipRunways({place,ground}){
 for(const {id,point,yaw,gauge,run} of liftingSlips){
  place(id+' / pile cap and paired travelling tracks',point,yaw,(k,detail,y)=>{
   const at=localGround(ground,point,yaw,y),h=deck-y;
   const n=Math.ceil(run/6.2);
   for(const side of [-1,1]){
    const x=side*gauge*.5;
    k.slab('concrete',0x9a9584,[x,h-.57,.0],[4.31,1.14,run]);
    k.slab('iron',0x754938,[x,h+.09,0],[.68,.19,run]);
    k.slab('rail',0x747d78,[x,h+.225,0],[.25,.112,run]);
    for(let j=0;j<n;j++){
     const z=(j+.5)*run/n-run*.5;
     for(const u of [x-1.41,x+1.41]){
      const a=Math.min(at(u,z)-.81,h-1.81);
      k.round('concrete',0x717770,[u,a,z],[u,h-.97,z],.55);
     }
     k.slab('concrete',0x7e796c,[x,h-1.04,z],[4.19,.83,1.89]);
     if(detail)for(const off of [-.43,.43]){
      k.slab('iron',0x775644,[x+off,h+.11,z],[.37,.14,.43]);
     }
    }
    for(const z of [run*.5-.41,-run*.5+.41])
     k.slab('enamel',0xaa6537,[x,h+.68,z],[1.56,1.36,.65]);
   }
  },{near:175,range:1080,datum:deck,shadows:false});
 }
}

export async function installSlipway(T,district,art,{track,ground,low}){
 const cradle=repairCradle(track);
 const vessels=[
  {id:'Inner transfer hall',...cradle,y:deck,offset:1.3,scale:.77},
  {id:'Outer hull shop',...launchShop,y:ground(...launchShop.point)+shopPlinth,offset:0,scale:1.08}
 ];
 const tasks=[['traveller',liftingSlips],['launch',vessels],['tender',[eastTender]]];
 const records=[];
 await Promise.all(tasks.map(async ([kind,sites])=>{
  try{
   const indices=low?['far']:['near','far'];
   const models=await Promise.all(indices.map(tier=>art.load('slip-'+kind+'-'+tier)));
   for(const {point,yaw,id,gauge,y,offset,scale} of sites){
    const traveller=kind==='traveller';
    const lod=new T.LOD();
    lod.name=id+' / '+kind;
    lod.rotation.y=yaw;
    const [x,z]=point;
    lod.position.set(x,y??deck+.28,z);
    lod.translateX(offset??0);
    const parts=models.map(model=>model.clone());
    lod.scale.set(gauge?gauge/50:scale,scale,scale);
    for(const [i,part] of parts.entries()){
     if(low)for(const mesh of part.children)mesh.castShadow=false;
     // The nearest visible head of a 76 m gantry can still fill the
     // screen well beyond the centre of the pocket.
     lod.addLevel(part,i?(traveller?221:166):0,.13);
    }
    lod.addLevel(new T.Group(),traveller?1170:525,.13);
    const bounds=new T.Box3().setFromObject(lod);
    // The ground below the berth is submerged. Only test road clearance
    // here, the spread footing on each pier is built against that ground.
    const {clearance}=surveyPortBounds(track,ground,bounds,0,0,0);
    if(clearance<track.width+4.4)throw new Error(id+' touches the road reserve');
    district.add(lod);
    records.push({name:lod.name,clearance});
   }
  }catch(e){console.warn('Slipway equipment unavailable',kind,e);}
 }));
 return records;
}
