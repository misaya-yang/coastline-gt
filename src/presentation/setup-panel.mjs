import {selectionHref,fillOptions} from '../app/selection.mjs';
import {CAR_CHARACTER,ROUTE_CHARACTER,ROUTE_DETAIL} from '../catalog/tour-profile.mjs';
import {VEHICLE_DYNAMICS} from '../driving/physics.mjs';
import {WEATHER,weatherProfile} from '../weather/weather-profile.mjs';
import {routeArt,routeGlyph,elevationGlyph} from './tour-graphics.mjs';

const SVG='http://www.w3.org/2000/svg';
const weatherOptions=[{id:'clear',label:'晴'},{id:'rain',label:'雨'},{id:'fog',label:'雾'}];
const timeOptions=[{id:'day',label:'白天',icon:'clear'},{id:'night',label:'夜间',icon:'night'}];
const formatDistance=metres=>(metres/1000).toFixed(2)+' km';

function add(doc,parent,tag,value,className){
  const node=doc.createElement(tag);
  if(className)node.setAttribute('class',className);
  if(value!==undefined)node.textContent=value;
  parent.appendChild(node);
  return node;
}

function icon(doc,parent,name){
  const svg=doc.createElementNS(SVG,'svg'),use=doc.createElementNS(SVG,'use');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  use.setAttribute('href','#cg-'+name);
  svg.appendChild(use);parent.appendChild(svg);
}

function picker(doc,control,container,entries,draw,onChange){
  const choices=new Map();
  const select=(id,moveFocus=false)=>{
    control.value=id;
    onChange();
    if(moveFocus)choices.get(id).focus();
  };
  function mount(){
    if(choices.size)return;
    for(const [i,entry] of entries.entries()){
      const button=add(doc,container,'button');
      button.id=control.id+'-'+entry.id;
      button.setAttribute('type','button');
      button.setAttribute('role','radio');
      draw(button,entry);
      button.addEventListener('click',()=>select(entry.id));
      button.addEventListener('keydown',e=>{
        const code={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key];
        const next=code?entries[(i+code+entries.length)%entries.length]:
          e.key==='Home'?entries[0]:e.key==='End'?entries.at(-1):null;
        if(next){e.preventDefault();select(next.id,true);}
      });
      choices.set(entry.id,button);
    }
  }
  return {
    mount,
    sync(){
      for(const [id,button] of choices){
        const current=id===control.value;
        button.setAttribute('aria-checked',String(current));
        button.setAttribute('tabindex',current?'0':'-1');
      }
    },
    focus(){choices.get(control.value)?.focus();}
  };
}

export function connectSetup(doc,el,put,catalog,selection){
  const dialog=el('setupDialog'),open=el('setupBtn'),apply=el('applySetup');
  const route=el('setupCircuit'),vehicle=el('setupCar'),weather=el('setupWeather'),time=el('setupTime');
  const initial={route:selection.circuitId,vehicle:selection.carId,weather:selection.weather??'clear',time:selection.time??'night'};
  const car=()=>catalog.car(vehicle.value);
  const course=()=>catalog.circuit(route.value);

  fillOptions(doc,route,catalog.circuits,e=>e.localName,initial.route);
  fillOptions(doc,vehicle,catalog.cars,e=>e.label,initial.vehicle);
  fillOptions(doc,weather,WEATHER,e=>e.label,initial.weather);
  fillOptions(doc,time,timeOptions,e=>e.label,initial.time);
  put('routeCount',catalog.circuits.length+' 条赛道');put('carCount',catalog.cars.length+' 辆车');
  put('contentSummary',catalog.circuits.length+' 条赛道 · '+catalog.cars.length+' 辆车');

  const shortNames={akina:'秋名山',bayin:'巴音布鲁克'};
  const carNames={'930':'930 Turbo',gt3:'911 GT3',svj:'SVJ'};
  const routeName=id=>shortNames[id]??catalog.circuit(id).localName;
  let activeRoute,activeVehicle;

  const routes=picker(doc,route,el('setupCircuitCards'),catalog.circuits,(button,entry)=>{
    const art=routeArt(entry.id),label=routeName(entry.id);
    const accent=ROUTE_CHARACTER[entry.id]?.accent;
    if(accent)button.setAttribute('style','--route-ink:'+accent);
    button.setAttribute('aria-label',label+'，'+formatDistance(art.length)+'，高差 '+Math.round(art.rise)+' 米');
    button.appendChild(routeGlyph(doc,art));
    add(doc,button,'strong',label);
    const stats=add(doc,button,'div',undefined,'setup-route-stats');
    add(doc,stats,'small',formatDistance(art.length));
    add(doc,stats,'span',ROUTE_DETAIL[entry.id]?.difficulty??'');
  },refresh);
  const cars=picker(doc,vehicle,el('setupCarCards'),catalog.cars,(button,entry)=>{
    button.setAttribute('aria-label',entry.label+'，'+(VEHICLE_DYNAMICS[entry.physicsModel]?.layout??''));
    add(doc,button,'span',carNames[entry.id]??entry.shortLabel);
    add(doc,button,'small',VEHICLE_DYNAMICS[entry.physicsModel]?.layout??'');
  },refresh);
  const choice=(control,container,options)=>picker(doc,control,el(container),options,(button,entry)=>{
    icon(doc,button,entry.icon??entry.id);add(doc,button,'span',entry.label);
  },refresh);
  const pickers=[routes,cars,choice(weather,'setupWeatherCards',weatherOptions),choice(time,'setupTimeCards',timeOptions)];

  function updateRoute(){
    const entry=course(),character=ROUTE_CHARACTER[entry.id],detail=ROUTE_DETAIL[entry.id],art=routeArt(entry.id);
    const sample=entry.id==='desert'&&selection.scene==='mesa';
    const map=el('setupRouteMap'),elevation=el('setupRouteElevation'),accent=character?.accent;
    if(accent)el('setupRouteDetail').setAttribute('style','--route-ink:'+accent);
    map.textContent='';map.appendChild(routeGlyph(doc,art,{detail:true}));
    elevation.textContent='';elevation.appendChild(elevationGlyph(doc,art));
    map.setAttribute('aria-label',(sample?'赤岩峡谷':routeName(entry.id))+'的赛道路线，圆点为起终点和检查点');
    put('setupRouteRise',Math.round(art.rise)+' m');
    put('setupRouteLabel',sample?'赤岩峡谷':routeName(entry.id));
    put('setupRouteName',sample?'FRUITA GORGE':entry.id==='akina'?'AKINA TOUGE':entry.name);
    put('setupRouteTerritory',detail?[detail.terrain,detail.surface,detail.difficulty].join('  ·  '):'');
    put('setupRouteCharacter',character?.note??'');
  }
  function updateCar(){
    const entry=car(),profile=CAR_CHARACTER[entry.id],spec=VEHICLE_DYNAMICS[entry.physicsModel];
    put('setupCarName',entry.shortLabel);
    put('setupCarProfile',profile?profile.engine+'  ·  '+profile.layout:'');
    put('setupCarPower',spec?.kw??'—');
    put('setupCarMass',spec?.kg??'—');
    put('setupCarRedline',spec?.red??'—');
    const pic=el('setupCarPhoto'),src=entry.preview?.front;
    if(pic&&src&&pic.getAttribute('src')!==src)pic.setAttribute('src',src);
  }
  function refresh(){
    const akina=route.value==='akina';
    el('setupTimeGroup').hidden=!akina;
    apply.disabled=vehicle.value===initial.vehicle&&route.value===initial.route&&weather.value===initial.weather&&(!akina||time.value===initial.time);
    put('weatherNote',weather.value==='clear'?'干燥路面':weatherProfile(weather.value).note);
    if(activeRoute!==route.value){updateRoute();activeRoute=route.value;}
    if(activeVehicle!==vehicle.value){updateCar();activeVehicle=vehicle.value;}
    for(const item of pickers)item.sync();
  }

  for(const control of [route,vehicle,weather,time])control.addEventListener('change',refresh);
  open.disabled=false;
  open.addEventListener('click',()=>{
    if(dialog.open)return;
    route.value=initial.route;vehicle.value=initial.vehicle;weather.value=initial.weather;time.value=initial.time;
    for(const item of pickers)item.mount();
    refresh();
    dialog.showModal();
    routes.focus();
  });
  el('cancelSetup').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>open.focus());
  // Escape closes natively. Keep the global driving keys outside the picker.
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
  apply.addEventListener('click',()=>{
    if(apply.disabled)return;
    window.location.assign(selectionHref(catalog,{...selection,carId:vehicle.value,circuitId:route.value,
      weather:weather.value,time:route.value==='akina'&&time.value==='day'?'day':undefined}));
  });
}
