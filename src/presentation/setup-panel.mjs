import {fittedSpecs,savedSetup} from './workshop-specs.mjs';
import {readStorage} from '../workshop/build.mjs';
import {selectionHref,fillOptions,routeLayout,selectedGrip} from '../app/selection.mjs';
import {CAR_CHARACTER,ROUTE_CHARACTER,ROUTE_DETAIL,routeNote} from '../catalog/tour-profile.mjs';
import {grandRoute} from '../../assets/track/grand-routes.mjs';
import {regionalForks} from '../../assets/track/choices/index.mjs';
import {VEHICLE_DYNAMICS} from '../driving/physics.mjs';
import {WEATHER_CHOICES,weatherProfile} from '../weather/weather-profile.mjs';
import {routeArt,routeGlyph,elevationGlyph,formatDistance,branchLegend} from './tour-graphics.mjs';

const SVG='http://www.w3.org/2000/svg';
const weatherOptions=[{id:'clear',label:'晴'},{id:'rain',label:'雨'},{id:'fog',label:'雾'},{id:'dynamic',label:'动态'}];
const timeOptions=[{id:'day',label:'白天',icon:'clear'},{id:'night',label:'夜间',icon:'night'}];
const layouts=[{id:'classic',label:'经典线'},{id:'grand',label:'长线'}];
const qualityOptions=[{id:'auto',label:'自动选档'},{id:'eco',label:'兼容 · 节能'},{id:'standard',label:'标准'},{id:'high',label:'旗舰'}];
const qualityChoice=q=>q==='low'?'eco':q??'auto';
const resolutionOptions=[{id:'auto',label:'自适应'},{id:'720p',label:'720p'},{id:'1080p',label:'1080p'},{id:'1440p',label:'1440p'},{id:'2160p',label:'2160p'},{id:'native',label:'固定原生'}];
const gripOptions=[{id:'classic',label:'经典'},{id:'advanced',label:'进阶'},{id:'wheel',label:'四轮动态'}];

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

export function connectSetup(doc,el,put,catalog,selection,installed,onSelect,onPreview){
  const dialog=el('setupDialog'),open=el('setupBtn'),apply=el('applySetup');
  const route=el('setupCircuit'),vehicle=el('setupCar'),weather=el('setupWeather'),time=el('setupTime');
  const layout=el('setupLayout'),forecast=el('setupForecast');
  const panel=el('setupAdvanced'),advancedToggle=el('setupAdvancedToggle');
  const lighting=el('setupLighting');
  const quality=el('setupQuality'),resolution=el('setupResolution'),grip=el('setupGrip');
  const assists=[['abs',el('setupABS')],['tcs',el('setupTCS')],['esp',el('setupESP')]];
  const manual=el('setupManual');
  const initial={route:selection.circuitId,layout:selection.layout??'classic',vehicle:selection.carId,weather:selection.weather??'clear',time:selection.time??'night'};
  const car=()=>catalog.car(vehicle.value);
  const course=()=>catalog.circuit(route.value);

  fillOptions(doc,route,catalog.circuits,e=>e.localName,initial.route);
  fillOptions(doc,layout,layouts,e=>e.label,initial.layout);
  fillOptions(doc,vehicle,catalog.cars,e=>e.label,initial.vehicle);
  fillOptions(doc,weather,WEATHER_CHOICES,e=>e.label,initial.weather);
  const forecasts=Array.from({length:9},(_,i)=>({id:String(i+1)}));
  fillOptions(doc,forecast,forecasts,e=>e.id+' 号',String(selection.weatherSeed??1));
  fillOptions(doc,time,timeOptions,e=>e.label,initial.time);
  fillOptions(doc,lighting,[{id:'auto',label:'标准'},{id:'ultra',label:'增强 · Ultra'}],e=>e.label,selection.lighting??'auto');
  fillOptions(doc,quality,qualityOptions,e=>e.label,qualityChoice(selection.quality));
  fillOptions(doc,resolution,resolutionOptions,e=>e.label,selection.resolution??'auto');
  fillOptions(doc,grip,gripOptions,e=>e.label,selection.grip??'classic');
  put('routeCount',catalog.circuits.length+' 条赛道');put('carCount',catalog.cars.length+' 辆车');
  put('contentSummary',catalog.circuits.length+' 条赛道 · '+catalog.cars.length+' 辆车');

  const shortNames={akina:'秋名山',bayin:'巴音布鲁克'};
  const carNames={'930':'930 Turbo',gt3:'911 GT3',svj:'SVJ'};
  const routeName=id=>shortNames[id]??catalog.circuit(id).localName;
  let activeRoute,activeLayout,activeVehicle;
  const routeCards=new Map();

  function updateRouteCard(id,variant){
    const {button,figure,distance,marker}=routeCards.get(id);
    const art=routeArt(id,variant),grand=variant==='grand',supportsGrand=routeLayout(id,'grand',selection.scene);
    const longForks=supportsGrand&&(grandRoute(id)?.branches??regionalForks(id,'grand'));
    const label=grand?(art.branches.length?'长线岔路':'长线'):art.branches.length?'岔路':
      longForks?.length?'长线有岔':supportsGrand?'有长线':'';
    distance.textContent=formatDistance(art.length);
    marker.textContent=label||ROUTE_DETAIL[id]?.difficulty||'';
    marker.setAttribute('class',label?'setup-grand-available':'');
    figure.textContent='';figure.appendChild(routeGlyph(doc,art));
    button.setAttribute('aria-label',routeName(id)+'，'+distance.textContent+'，高差 '+Math.round(art.rise)+' 米'+(label?'，'+label:''));
  }
  const routes=picker(doc,route,el('setupCircuitCards'),catalog.circuits,(button,entry)=>{
    const accent=ROUTE_CHARACTER[entry.id]?.accent;
    if(accent)button.setAttribute('style','--route-ink:'+accent);
    const figure=add(doc,button,'span',undefined,'setup-route-figure');
    add(doc,button,'strong',entry.id==='yunling'?'云岭峡谷':routeName(entry.id));
    const stats=add(doc,button,'div',undefined,'setup-route-stats');
    const distance=add(doc,stats,'small'),marker=add(doc,stats,'span');
    routeCards.set(entry.id,{button,figure,distance,marker});
    updateRouteCard(entry.id,'classic');
  },refresh);
  const vehicleCards=new Map();
  const cars=picker(doc,vehicle,el('setupCarCards'),catalog.cars,(button,entry)=>{
    add(doc,button,'span',carNames[entry.id]??entry.shortLabel);
    vehicleCards.set(entry.id,{button,drive:add(doc,button,'small')});
  },refresh);
  function refreshCars(){
    const storage=readStorage();
    for(const entry of catalog.cars){
      const card=vehicleCards.get(entry.id);
      const setup=entry.id===initial.vehicle?installed:savedSetup(storage,entry.id);
      card.spec=fittedSpecs(entry.id,setup);
      const drive=card.spec?.layout??VEHICLE_DYNAMICS[entry.physicsModel]?.layout??'';
      card.drive.textContent=drive;
      card.button.setAttribute('aria-label',entry.label+'，'+drive+(card.spec?'，改装':''));
    }
    activeVehicle=undefined;
  }
  const choice=(control,container,options)=>picker(doc,control,el(container),options,(button,entry)=>{
    icon(doc,button,entry.icon??entry.id);add(doc,button,'span',entry.label);
  },refresh);
  const layoutDistances=new Map();
  const routeVariants=picker(doc,layout,el('setupLayoutCards'),layouts,(button,entry)=>{
    layoutDistances.set(entry.id,{entry,title:add(doc,button,'span',entry.label),distance:add(doc,button,'strong')});
  },refresh);
  const pickers=[routes,routeVariants,cars,choice(weather,'setupWeatherCards',weatherOptions),choice(time,'setupTimeCards',timeOptions)];

  function updateRoute(){
    const entry=course(),character=ROUTE_CHARACTER[entry.id],detail=ROUTE_DETAIL[entry.id],art=routeArt(entry.id,layout.value);
    const sample=entry.id==='desert'&&selection.scene==='mesa';
    const grand=layout.value==='grand'?grandRoute(entry.id):null;
    const label=grand?.localName??(sample?'赤岩峡谷':routeName(entry.id));
    const map=el('setupRouteMap'),elevation=el('setupRouteElevation'),accent=character?.accent;
    el('setupRouteDetail').dataset.layout=layout.value;
    if(accent)el('setupRouteDetail').setAttribute('style','--route-ink:'+accent);
    map.textContent='';map.appendChild(routeGlyph(doc,art,{detail:true}));
    elevation.textContent='';elevation.appendChild(elevationGlyph(doc,art));
    const forks=art.branches.filter(b=>!b.deadEnd).length,spurs=art.branches.length-forks;
    map.setAttribute('aria-label',label+'的赛道路线，圆点为起终点和检查点'+
      (forks?'，青色为 '+forks+' 条捷径':'')+(spurs?'，红叉为尽头':''));
    put('setupLengthLabel',art.branches.length?'主路':'全程');
    branchLegend(doc,el('setupJunctions'),art.branches,entry.id==='akina'||entry.id==='alpine');
    put('setupRouteDistance',formatDistance(art.length));
    put('setupRouteRise',Math.round(art.rise)+' m');
    put('setupRouteLabel',label);
    put('setupRouteName',grand?.name??(sample?'FRUITA GORGE':entry.id==='akina'?'AKINA TOUGE':entry.name));
    put('setupRouteTerritory',detail?[detail.terrain,art.gravelFork?'柏油 / 砂石':detail.surface,detail.difficulty].join('  ·  '):'');
    put('setupRouteCharacter',routeNote(entry.id,grand));
  }
  function updateCar(){
    const entry=car(),fitted=vehicleCards.get(entry.id)?.spec;
    const profile=fitted??CAR_CHARACTER[entry.id],spec=fitted??VEHICLE_DYNAMICS[entry.physicsModel];
    put('setupCarName',entry.shortLabel);
    put('setupCarProfile',profile?profile.engine+'  ·  '+profile.layout+(fitted?' · 改装':''):'');
    put('setupCarPower',spec?.kw??'—');
    put('setupCarMass',spec?.kg??'—');
    put('setupCarRedline',spec?.red??'—');
    const pic=el('setupCarPhoto'),src=entry.preview?.front;
    if(pic&&src&&pic.getAttribute('src')!==src){
      // A pending decode may still display the previous model and paint.
      pic.hidden=true;
      pic.onload=()=>{if(pic.getAttribute('src')===src)pic.hidden=false;};
      pic.setAttribute('src',src);
    }
  }
  let pickedTier=false;
  quality.addEventListener('change',()=>{pickedTier=true;});
  function advancedOptions(){
    const driving=Object.fromEntries(assists.map(([key,control])=>[key,control.checked?undefined:false]));
    if(manual.checked)driving.manual=true;else driving.manual=undefined;
    const needsAssists=selectedGrip(driving)==='advanced';
    const mode=selectedGrip({...driving,grip:grip.value});
    if(mode)grip.value=mode;
    grip.children[0].disabled=needsAssists;
    const note=el('setupGripNote');
    note.hidden=!needsAssists;
    note.textContent=mode==='wheel'?'当前辅助与换挡设置使用四轮动态。':'当前辅助与换挡设置使用进阶抓地。';
    // Old low URLs have an uncapped clock and a 720p budget. Keep them
    // intact across a car change, but honour the displayed 30 Hz economy
    // tier when the user explicitly picks it or edits the raster target.
    const target=resolution.value==='auto'?undefined:resolution.value;
    const legacy=selection.quality==='low'&&quality.value==='eco'&&!pickedTier&&target===selection.resolution;
    return {...driving,grip:mode,
      lighting:lighting?.value==='ultra'?'ultra':undefined,
      quality:legacy?'low':quality.value==='auto'?undefined:quality.value,resolution:target};
  }
  function revealAdvanced(show){
    panel.hidden=!show;advancedToggle.setAttribute('aria-expanded',String(show));
    if(!show)return;
    const state=window.__coastState?.(),active=el('setupActiveRendering');
    const size=state?.drawingBuffer;
    if(active){
      const light={economy:'轻量光照',standard:'标准光照',ultra:'增强光照'}[state?.lighting];
      active.hidden=!light||!Array.isArray(size)||size.length!==2||!size.every(n=>n>0);
      if(!active.hidden){
        const raster=state.resolution==='fixed'?'固定':'自适应';
        const limited=state.limited?'当前画质或显卡限制了所选设置，偏好已保留。':'';
        const tier=state.software?'软件绘制':({high:'旗舰',standard:'标准',eco:'兼容 · 节能',low:'兼容'}[state.quality]);
        if(tier)quality.children[0].textContent='自动选档'+(!selection.quality?' · '+tier:'');
        put('setupActiveRendering',`当前绘制 ${size.join(' × ')}（${raster}），${light}。${limited}`);
      }
    }
    panel.scrollIntoView?.({block:'start'});quality.focus({preventScroll:true});
  }
  function refresh(){
    const lightBudget=quality.value==='eco';
    if(lighting)lighting.disabled=lightBudget;
    put('setupRenderingHint',lightBudget?'兼容档优先节能，建议自适应。超出设备上限时保留偏好，自动调整绘制尺寸。':
      quality.value==='high'?'旗舰档保留高精度反射与远景。增强光照提升阴影与雾层精度。':
      '标准档兼顾续航和远景。自适应会根据帧时间调整分辨率，固定分辨率可单独选择。');
    const akina=route.value==='akina';
    const supportsGrand=routeLayout(route.value,'grand',selection.scene)==='grand';
    el('setupLayoutGroup').hidden=!supportsGrand;
    if(!supportsGrand)layout.value='classic';
    el('setupTimeGroup').hidden=!akina;
    const dynamic=weather.value==='dynamic';
    if(forecast)forecast.hidden=!dynamic;
    const changedForecast=dynamic&&Number(forecast?.value)!==(selection.weatherSeed??1);
    const preferences=advancedOptions();
    const preferencesChanged=changedForecast||Object.entries(preferences).some(([key,value])=>selection[key]!==value);
    const samePlace=!changedForecast&&route.value===initial.route&&layout.value===initial.layout&&weather.value===initial.weather&&(!akina||time.value===initial.time);
    const renderChanged=['resolution','quality','lighting'].some(key=>preferences[key]!==selection[key]);
    const local=samePlace&&!renderChanged;
    apply.disabled=!preferencesChanged&&samePlace&&vehicle.value===initial.vehicle;
    put('applySetup',onSelect&&local&&!apply.disabled?(vehicle.value===initial.vehicle?'应用驾驶设置':'原地换车'):'载入所选组合');
    onPreview?.(local&&vehicle.value!==initial.vehicle?{...selection,...preferences,carId:vehicle.value}:null);
    put('weatherNote',weather.value==='clear'?'干燥路面':weatherProfile(weather.value).note);
    if(activeRoute!==route.value||activeLayout!==layout.value){
      if(activeLayout==='grand'&&(activeRoute!==route.value||layout.value!=='grand'))updateRouteCard(activeRoute,'classic');
      if(layout.value==='grand')updateRouteCard(route.value,'grand');
      if(supportsGrand&&activeRoute!==route.value){
        for(const {entry,title,distance} of layoutDistances.values()){
          const art=routeArt(route.value,entry.id);
          const count=art.branches.filter(b=>!b.deadEnd).length;
          title.textContent=entry.label+(count?' · '+count+' 条捷径':'');
          distance.textContent=formatDistance(art.length);
        }
      }
      updateRoute();activeRoute=route.value;activeLayout=layout.value;
    }
    if(activeVehicle!==vehicle.value){updateCar();activeVehicle=vehicle.value;}
    for(const item of pickers)item.sync();
  }

  for(const control of [route,layout,vehicle,weather,forecast,time,quality,resolution,lighting,grip,manual,...assists.map(([,item])=>item)])control?.addEventListener('change',refresh);
  advancedToggle.addEventListener('click',()=>revealAdvanced(panel.hidden));
  open.disabled=false;
  open.addEventListener('click',()=>{
    if(dialog.open)return;
    pickedTier=false;
    // Draw once on entry, never during driving. The number is selectable
    // before launch and remains in the URL for repeat attempts.
    if(forecast)forecast.value=String(selection.weatherSeed??(1+Math.floor(Math.random()*9)));
    route.value=initial.route;layout.value=initial.layout;vehicle.value=initial.vehicle;weather.value=initial.weather;time.value=initial.time;
    if(lighting)lighting.value=selection.lighting??'auto';
    quality.value=qualityChoice(selection.quality);resolution.value=selection.resolution??'auto';grip.value=selection.grip??'classic';
    for(const [key,input] of assists)input.checked=selection[key]!==false;
    manual.checked=selection.manual===true;revealAdvanced(false);
    for(const item of pickers)item.mount();
    refreshCars();refresh();
    dialog.showModal();
    routes.focus();
  });
  el('cancelSetup').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{onPreview?.(null);open.focus();});
  // Escape closes natively. Keep the global driving keys outside the picker.
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
  apply.addEventListener('click',()=>{
    if(apply.disabled)return;
    const next={...selection,...advancedOptions(),carId:vehicle.value,circuitId:route.value,layout:layout.value,
      weather:weather.value,weatherSeed:forecast?.value,time:route.value==='akina'&&(time.value==='day'||selection.time)?time.value:undefined};
    if(!onSelect)return window.location.assign(selectionHref(catalog,next));
    dialog.close();
    onSelect(next);
  });
  return setup=>{installed=setup;initial.vehicle=selection.carId;};
}
