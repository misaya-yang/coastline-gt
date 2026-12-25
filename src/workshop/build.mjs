// Data-only v1 garage format. Keep this module independent of the renderer,
// vehicle integration and sound graph so a stock car pays no parts preload.
const packages=['stock','street','track','drift','rally'];
const grades=['stock','sport','race'];
export const choices=Object.freeze({
 intake:['stock','turbo','supercharger'],drive:['stock','rwd','awd'],
 exhaust:grades,ecu:grades,gearbox:grades,brakes:grades,weight:grades,
 aero:packages,suspension:packages,tires:packages,rims:packages
});
export const zones=Object.freeze(['body','hood','mirrors','rims','calipers','wing']);
const bounds={
 finalDrive:[1,.75,1.35],lock:[.35,0,1],brakeBias:[.61,.50,.75],
 rideHeight:[0,-4,4],downforce:[.5,0,1]
};
const oneOf=(choices,value)=>choices.includes(value)?value:choices[0];
const n=(value,[fallback,min,max])=>Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback;
const isColor=s=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s);

// V1 used 0.61 to mean the car's own factory split. Keep those saves
// unchanged and only tag a new, explicit choice of exactly 61 percent.
export const hasBrakeOverride=tune=>tune.brakeBias!==bounds.brakeBias[0]||tune.explicitBrakeBias===true;
export function setBrakeBias(tune,value,factory){
 const useFactory=Math.abs(value-factory)<1e-7;
 tune.brakeBias=useFactory?bounds.brakeBias[0]:value;
 if(!useFactory&&value===bounds.brakeBias[0])tune.explicitBrakeBias=true;
 else delete tune.explicitBrakeBias;
}

export function cleanBuild(input,donors=[]){
 const b=input??{};
 const engine=typeof b.engine==='string'&&donors.includes(b.engine)?b.engine:'stock';
 const next={engine};
 for(const [key,list] of Object.entries(choices))next[key]=oneOf(list,b[key]);
 const tune={};
 for(const [key,limits] of Object.entries(bounds))tune[key]=n(b.tune?.[key],limits);
 if(b.tune?.brakeBias===bounds.brakeBias[0]&&b.tune.explicitBrakeBias===true)tune.explicitBrakeBias=true;
 tune.gears=Array.from({length:8},(_,i)=>n(b.tune?.gears?.[i],[1,.8,1.2]));
 const paint={},decals=[];
 for(const zone of zones){
  const p=b.paint?.[zone];
  if(!isColor(p?.color))continue;
  paint[zone]={color:p.color,finish:oneOf(['gloss','metallic','pearl','satin','matte'],p.finish)};
 }
 if(Array.isArray(b.decals))for(const d of b.decals.slice(0,8)){
  if(!d||!isColor(d.color))continue;
  decals.push({
   shape:oneOf(['stripe','number','bolt','roundel'],d.shape),
   zone:oneOf(['hood','roof','left','right'],d.zone),color:d.color,
   text:/^\d{1,3}$/.test(String(d.text))?String(d.text):'23',
   x:n(d.x,[0,-1,1]),y:n(d.y,[0,-1,1]),angle:n(d.angle,[0,-360,360]),
   scale:n(d.scale,[1,.15,3]),mirror:d.mirror===true
  });
 }
 return {...next,tune,paint,decals};
}
export const stockBuild=()=>cleanBuild({});
export function preset(name){
 if(!packages.includes(name)||name==='stock')return stockBuild();
 const item=name==='street'?'sport':'race';
 const tune={
  street:{rideHeight:-1,lock:.42},
  track:{downforce:.84,lock:.54,rideHeight:-2,finalDrive:1.06,brakeBias:.59},
  drift:{downforce:.3,lock:.94,rideHeight:-1,finalDrive:1.18,brakeBias:.64},
  rally:{downforce:.6,lock:.65,rideHeight:3,finalDrive:1.14,brakeBias:.56}
 }[name];
 return cleanBuild({aero:name,tires:name,suspension:name,rims:name,exhaust:item,ecu:item,
  gearbox:item,brakes:item,weight:item,drive:name==='drift'?'rwd':name==='rally'?'awd':'stock',tune});
}

// Separate the timed competition classes without making a multi-megabyte
// ghost for every click of a tuning slider. Livery/wheel style is cosmetic.
export function hasTuning(build){
 if(!build)return false;
 const stock=stockBuild();
 return ['engine',...Object.keys(choices)].some(key=>key!=='rims'&&build[key]!==stock[key])||
  build.tune.explicitBrakeBias===true||Object.keys(bounds).some(k=>build.tune[k]!==stock.tune[k])||build.tune.gears.some(r=>r!==1);
}
export function hasWorkshop(build){
 return !!build&&(hasTuning(build)||build.rims!=='stock'||build.decals.length>0||Object.keys(build.paint).length>0);
}
export function readStorage(){try{return globalThis.window?.localStorage??globalThis.localStorage;}catch{return null;}}
export const workshopKey=id=>'coast-gt-workshop-v1:'+id;
export function readBook(storage,id,donors=[]){
 const clean=b=>cleanBuild(b,donors);
 const blank={current:stockBuild(),saves:[]};
 try{
  const book=JSON.parse(storage?.getItem(workshopKey(id))??'null');
  if(!book||book.version!==1||book.carId!==id)return blank;
  const names=new Set(),saves=[];
  if(Array.isArray(book.saves))for(const entry of book.saves.slice(0,16)){
   if(typeof entry?.name!=='string'||!entry.name.trim()||entry.name.length>40||names.has(entry.name))continue;
   names.add(entry.name);saves.push({name:entry.name,build:clean(entry.build)});
  }
  return {current:clean(book.current),saves};
 }catch{return blank;}
}
export function hasBook(storage,id){
 try{return Boolean(storage?.getItem(workshopKey(id)));}catch{return false;}
}
export function library(storage,id,donors){
 const read=()=>readBook(storage,id,donors);
 function persist({current,saves}){
  // One atomic entry per vehicle. Never expire, clear or overwrite other saves
  // to work around a quota error. The caller keeps the editor open on failure.
  if(saves.length>16)throw new Error('最多保存 16 个方案，请先移除一项。');
  try{
   storage.setItem(workshopKey(id),JSON.stringify({version:1,carId:id,current,saves}));
  }catch{throw new Error('当前浏览器无法写入本地存档，修改还在预览中。');}
  return saves;
 }
 return {read,
  save(name,build){
   name=String(name??'').trim().slice(0,40);
   if(!name)throw new Error('请填写方案名称。');
   const {current,saves}=read();
   return persist({current,saves:[{name,build:cleanBuild(build,donors)},...saves.filter(e=>e.name!==name)]});
  },
  remove(name){const {current,saves}=read();return persist({current,saves:saves.filter(e=>e.name!==name)});},
  apply(build){const current=cleanBuild(build,donors);persist({...read(),current});return current;}
 };
}
