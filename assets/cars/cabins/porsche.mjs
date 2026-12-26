import {cabinIslands,cabinMeshKit,cabinSubset} from '../cabin-mesh-kit.mjs';
import {cabinSurface} from '../optical-materials.mjs';
import {digits,gauge,gt3Display,steering} from './porsche-controls.mjs';
import {classicTrim,gt3Trim} from './porsche-trim.mjs';

export const specs={
 '930':{eye:[.338,1.018,-.322],fov:67,pitch:-.085,ratio:14.6,glass:'930 / Green laminated glass',
  parked:{mesh:'930 / Satin rubber / grille / cockpit',match:({min:[x,y,z],max:[a,b,c],triangles})=>
   x>-.173&&a<.671&&y>.867&&b>.888&&b<.928&&z>.414&&c<.693&&[112,120,339,476].includes(triangles.length/3)},
  pane:{base:.879,rise:.300,length:.526,half:.632,taper:.137,x:.176,inner:.101,outer:.508,pair:true,
   z:[.6146,.5739,.5331,.4922,.4509,.4094,.3676,.3254,.2830,.2400,.1967],
   bow:[0,.0031,.014,.038,.079,.157,.278],relief:-.22}},
 gt3:{eye:[.337,1.071,-.219],fov:67,pitch:-.071,ratio:12.5,glass:'GT3 / Tinted cabin glazing',
  parked:{mesh:'GT3 / Bumper grilles, sill and window rubber',match:({min:[x,y,z],max:[a,b,c],triangles})=>
   x>-.682&&a<.530&&y>.848&&b<.916&&z>.689&&c<1.015&&[16,30,32,43,44,50,56].includes(triangles.length/3)},
  pane:{base:.902,rise:.289,length:.632,half:.655,taper:.107,x:.216,inner:.095,outer:.584,pair:true,
   z:[.8836,.8299,.7762,.7225,.6688,.6151,.5614,.5039,.4459,.3878,.3301],
   bow:[0,.012,.038,.074,.135,.205,.278],relief:.11}}
};

function finish(T,classic){
 function m(name,c,roughness,metalness=0,emissive=0,emissiveIntensity=0){
  return new T.MeshStandardMaterial({name,color:c,roughness,metalness,emissive,emissiveIntensity,
   side:T.DoubleSide,envMapIntensity:metalness>.5?.49:.46});
 }
 const materials={
  upper:m('Pebbled black vinyl',0x373530,.89),
  grip:m('Leather rim and horn skin',classic?0x292621:0x2d2c2b,.84),
  headliner:m('Woven anthracite headliner',0x34322d,.98),
  floor:m('Tufted grey footwell',0x292826,.95),
  door:m('Padded original door cards',0x363330,.86),
  seat:m('930 pleated seat upholstery',0x50483f,.94),
  microsuede:m('GT3 seat microsuede inserts',0x3b3a37,.98),
  thread:m('GT3 double-thickness piping thread',0x5b554c,.96),
  seatEdge:m('Seat bolsters and dash moulding',0x262520,.87),
  piping:m('Rolled black piping',0x191816,.84),
  gauge:m('Recessed black instrument cans',0x262927,.91),
  face:m('Recessed instrument faces',0x141916,.87),
  rim:m('Satin black cockpit hardware',0x222421,.74,.13),
  silver:m('Brushed aluminium inserts',0x858b89,.51,.68),
  steel:m('Brushed steel shift and fasteners',0x898477,.46,.65),
  marks:m('Instrument graduations',classic?0xc4cba9:0xd5dadd,.66,.03,classic?0xa3b479:0xa9d4ed,.24),
  warning:m('Tachometer redline',classic?0xbd4631:0xb74534,.70,.02,0x9e2217,.26),
  needle:m('Analogue parked needles',classic?0xdb6a37:0xe94336,.63,.03,0xa33a2a,.34),
  badge:m('Shield inlay',classic?0x986c37:0x75613d,.52,.38),
  radio:m('Tuned radio dial',0x3c6d4a,.46,.13,0x5d7760,.24),
  console:m('Padded GT3 transmission console',0x3b3a36,.82),
  display:m('Anti-glare GT3 display glass',0x192830,.57,.04,0x11191e,.20),
  lcd:m('Ice blue TFT pixels',0xb0d6dd,.88,0,0xa7e5ee,.49)
 };
 for(const [key,nap,scale] of [['upper',.045,183],['grip',classic?.09:.18,191],['seat',.16,138],['microsuede',.14,201],
  ['headliner',.09,179],['door',.062,134],['console',.077,177]]){
  cabinSurface(materials[key],`porsche-${classic?'air':'water'}-${key}`,{nap,scale});
 }
 return materials;
}

function classicCluster(T,kit){
 const cans=[
  {x:.532,y:.794,z:.188,r:.038,aux:true},
  {x:.447,y:.807,z:.197,r:.044,aux:true},
  {x:.338,y:.825,z:.201,r:.054,range:8000,step:1000,kind:'tachometer',redline:6800},
  {x:.228,y:.807,z:.201,r:.049,range:300,step:50,kind:'speedometer'},
  {x:.134,y:.793,z:.199,r:.038,aux:true}
 ];
 const needles=cans.map(spec=>gauge(T,kit,spec));
 kit.cord('upper',[[.087,.819,.243],[.118,.852,.237],[.206,.874,.237],[.331,.889,.241],
  [.455,.880,.235],[.554,.850,.210],[.584,.806,.193]],.016);
 const tach=cans[2],speed=cans[3];
 kit.solid('rim',new T.BoxGeometry(.032,.008,.0014),speed.x,speed.y-.017,speed.z-.008);
 digits(kit,'marks','000000',speed.x,speed.y-.019,speed.z-.010,.0037);
 kit.solid('radio',new T.BoxGeometry(.010,.003,.0018),tach.x,tach.y-.015,tach.z-.009);
 return needles;
}

function gt3Cluster(T,kit){
 const cans=[
  {x:.482,y:.804,z:.435,r:.034,silver:true,aux:true},
  {x:.423,y:.832,z:.434,r:.044,silver:true,range:350,step:50,kind:'speedometer'},
  {x:.335,y:.853,z:.430,r:.053,silver:true,range:10000,step:1000,kind:'tachometer',redline:9000},
  {x:.250,y:.829,z:.433,r:.038,silver:true},
  {x:.185,y:.803,z:.434,r:.033,silver:true,aux:true}
 ];
 const needles=cans.map(spec=>gauge(T,kit,spec)).filter(Boolean);
 kit.solid('display',new T.CircleGeometry(.032,32),.250,.829,.422);
 kit.solid('rim',new T.BoxGeometry(.039,.0012,.001),.250,.831,.421);
 kit.solid('lcd',new T.BoxGeometry(.0045,.002,.001),.268,.849,.420);
 kit.solid('warning',new T.BoxGeometry(.027,.001,.001),.335,.832,.421);
 return needles;
}

function oldGT3Wheel(T,skin){
 const donor=skin.getObjectByName('GT3 / Alcantara cockpit');
 if(!donor)return null;
 const original=donor.geometry,keep=[];
 for(const {min:[x,y,z],max:[a,b,c],triangles} of cabinIslands(original).islands){
  const wheel=x>.145&&a<.533&&y>.57&&b<.987&&z>.174&&z<.324&&c<.559;
  if(!wheel)for(const i of triangles)keep.push(i);
 }
 const cabin=cabinSubset(T,original,keep);
 return {show(){donor.geometry=cabin;},hide(){donor.geometry=original;},dispose(){cabin.dispose();}};
}

export function mount(T,skin,model){
 if(!Object.hasOwn(specs,model))throw new RangeError('Unsupported Porsche cockpit '+model);
 const classic=model==='930',materials=finish(T,classic);
 const kit=cabinMeshKit(T),group=new T.Group(),label=classic?'930 cockpit':'GT3 cockpit';
 group.name=label;group.visible=false;
 if(classic)classicTrim(T,kit);
 else gt3Trim(T,kit);
 const needles=classic?classicCluster(T,kit):gt3Cluster(T,kit);
 group.add(...kit.build(materials,label));
 for(const {g,x,y,z,range,sweep,name} of needles){
  const mesh=new T.Mesh(g,materials.needle);
  mesh.position.set(x,y,z);mesh.name=name;Object.assign(mesh.userData,{range,sweep});group.add(mesh);
 }
 group.add(steering(T,model,materials));skin.add(group);
 const old=classic?null:oldGT3Wheel(T,skin),display=classic?null:gt3Display(T,materials);
 const exterior=classic?skin.getObjectByName('930 cabin / passenger cell'):null;
 if(display)group.add(display.mesh);
 let disposed=false;
 function hide(){group.visible=false;old?.hide();if(exterior)exterior.visible=true;}
 return {
  hide,
  show(){if(!disposed){old?.show();if(exterior)exterior.visible=false;group.visible=true;}},
  update(state){if(!disposed&&group.visible)display?.update(state);},
  dispose(){
   if(disposed)return;
   hide();disposed=true;old?.dispose();group.removeFromParent();
   group.traverse(o=>o.geometry?.dispose());
   for(const material of Object.values(materials))material.dispose();
  }
 };
}
