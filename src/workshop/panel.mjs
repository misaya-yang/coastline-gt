import {engineLabel} from '../presentation/workshop-specs.mjs';
import {GAME_CATALOG} from '../catalog/game-catalog.mjs';
import {CAR_CHARACTER} from '../catalog/tour-profile.mjs';
import {cleanBuild} from './build.mjs';
import {sections,presets,paintZones,finishes,swatches,zoneCameras} from './panel-data.mjs';
import {currentPaint,decalControls,elements,paintControls,partControls,tuneControls} from './panel-controls.mjs';
import {dyno} from './panel-graph.mjs';

const icons={
 back:'m14.5 5-7 7 7 7',undo:'m10 4-6 5 6 5M4 9h11a5 5 0 0 1 0 10h-3',redo:'m14 4 6 5-6 5m6-5H9a5 5 0 0 0 0 10h3',
 body:'M3 17v-4l3-2 2-4h8l2 4 3 2v4m-18 0h18M7 17v2m10-2v2M6 11h12',
 paint:'m6 13 8-9 5 4-8 9-5-4Zm0 0-2 5 5-1m4-11 5 4m-7 10h9',
 layers:'m12 4 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5',
 engine:'M8 5h8m-4 0v3M5 11h3l2-3h6l2 3h3v8h-4v-2H8v-2H5zm-3 0v5m0-2h3',
 wheel:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-5v5m0 8v5M4 8l4 2m8 4 4 2m-16 0 4-2m8-4 4-2',
 tune:'M7 4v16m10-16v16M4 8h6m4 8h6',chart:'M4 4v16h16m-12-6 4-5 4 2 4-6m-12 12 4-2 4 1 4-3',
 save:'M5 4h11l3 3v13H5zm3 0v6h8V4m-7 16v-6h6v6',
 sound:'M4 10h4l4-4v12l-4-4H4zm12-1a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10'
};

function icon(doc,key){
 const ns='http://www.w3.org/2000/svg',svg=doc.createElementNS(ns,'svg'),path=doc.createElementNS(ns,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
 path.setAttribute('d',icons[key]);svg.append(path);return svg;
}

const views=[['front','前 45°'],['rear','车尾'],['side','左侧'],['sideRight','右侧'],['rim','轮圈'],['hood','引擎盖'],['orbit','自由']];
const number=new Intl.NumberFormat('zh-CN');
const fmt=n=>Number.isFinite(n)?number.format(Math.round(n)):'–';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const estimates=[['zeroTo100','0–100 km/h','秒',2],['topSpeed','极速','km/h',0],['braking','100–0 km/h','米',1],['grip','横向抓地','g',2]];

export function createWorkshopPanel({host,carId,build,saves,change,save,remove,apply,cancel,audition,camera,performanceFor,donorsFor,preset,estimate,factoryPaint}){
 const doc=host.ownerDocument,dom=elements(doc),{make,button}=dom;
 const win=doc.defaultView;
 const compatible=donorsFor(carId);
 const carLabel=id=>GAME_CATALOG.cars.find(item=>item.id===id)?.shortLabel??id;
 const original=cleanBuild(build,compatible),stock=cleanBuild(preset('stock'),compatible);
 const history=[],redo=[];
 const paint={zone:'body'},decal={layer:0},tuning={gearsOpen:false};
 let draft=original,library=saves??[],active='exterior',currentView='front',pending,ended=false,drawer=false;
 let reference='stock',referencePreview=false,estimateTask=null,measured=null,measureError='';
 let saveName='',confirmRemove='',confirmOverwrite=false,listenSerial=0;
 const status=(message,error=false)=>{feedback.textContent=message;feedback.dataset.error=String(error);refreshDock();};

 const shell=make('div',{class:'wk-shell',id:'wk-shell','data-drawer':'false'});
 const header=make('header',{class:'wk-header'}),identity=make('div',{class:'wk-identity'}),plate=make('div',{class:'wk-plate'});
 const exit=button('车库',leave,{class:'wk-exit',id:'wk-cancel',title:'返回车库，放弃未应用的更改'});
 exit.prepend(icon(doc,'back'));
 const mark=doc.querySelector('.mark-link svg')?.cloneNode(true);
 if(mark)plate.append(mark);
 plate.append(make('span',{},'COASTLINE GT'));
 identity.append(exit,plate);
 const hero=make('div',{class:'wk-hero'}),carTitle=make('div',{class:'wk-car-title'}),carName=make('h1',{class:'wk-car'},carLabel(carId));
 carName.dataset.long=String(carLabel(carId).length>8);
 const engineProfile=make('p');carTitle.append(carName,engineProfile);hero.append(carTitle);
 const historyBar=make('div',{class:'wk-history',role:'group','aria-label':'修改历史'});
 const undoBtn=button('',undo,{id:'wk-undo','aria-label':'撤销','aria-keyshortcuts':'Control+Z Meta+Z',title:'撤销'});
 const redoBtn=button('',replay,{id:'wk-redo','aria-label':'重做',title:'重做'});
 undoBtn.append(icon(doc,'undo'));redoBtn.append(icon(doc,'redo'));historyBar.append(undoBtn,redoBtn);
 const headerActions=make('div',{class:'wk-header-actions'});
 headerActions.append(make('span',{class:'wk-workshop-name'},'改装工坊'),historyBar);header.append(identity,headerActions);

 const nav=make('nav',{class:'wk-rail',role:'tablist','aria-label':'改装分区',id:'wk-sections','aria-orientation':'horizontal'});
 const tabs=new Map();
 for(const [i,[id,label,,symbol]] of sections.entries()){
  const tab=button('',()=>switchTab(id),{id:'wk-tab-'+id,role:'tab','aria-controls':'wk-panel-body'});
  tab.append(icon(doc,symbol),make('span',{},label));tabs.set(id,tab);nav.append(tab);
  tab.addEventListener('keydown',event=>{
   const offset={ArrowUp:-1,ArrowDown:1,ArrowLeft:-1,ArrowRight:1}[event.key];
   const chosen=offset?sections[(i+offset+sections.length)%sections.length]:event.key==='Home'?sections[0]:event.key==='End'?sections.at(-1):null;
   if(chosen){event.preventDefault();switchTab(chosen[0]);tabs.get(chosen[0]).focus();}
  });
 }

 const viewBar=make('div',{class:'wk-views',role:'group','aria-label':'预览视角'}),viewButtons=new Map();
 for(const [id,label] of views){
  const action=button(label,()=>look(id),{id:'wk-camera-'+id,'aria-label':id==='sideRight'?'右侧视角':id==='side'?'左侧视角':label+'视角'});
  viewButtons.set(id,action);viewBar.append(action);
 }
 const stageUI=make('div',{class:'wk-stage-ui'}),previewTag=make('span',{class:'wk-preview-tag',hidden:''},'基准预览');
 const stageActions=make('div',{class:'wk-stage-actions'});
 const sound=button('',listen,{id:'wk-listen','aria-label':'试听所见方案的发动机'}),soundLabel=make('span',{},'试听');
 sound.append(icon(doc,'sound'),soundLabel);stageActions.append(sound,viewBar);stageUI.append(previewTag,stageActions);

 const panel=make('section',{class:'wk-panel'}),panelHead=make('header',{class:'wk-panel-head'}),heading=make('h2',{id:'wk-panel-title'});
 const panelTitles=make('div'),panelScope=make('p',{class:'wk-panel-scope',hidden:''});
 panelTitles.append(heading,panelScope);
 const panelActions=make('div',{class:'wk-panel-actions'});
 const morePaint=button('更多调色 ↓',()=>{
  const hue=content.querySelector('#wk-h');
  hue.scrollIntoView({block:'start',inline:'nearest'});
  hue.focus({preventScroll:true});
 },{id:'wk-more-paint','aria-controls':'wk-panel-body',hidden:''});
 const closeDetail=button('收起',()=>showDrawer(false,true),{id:'wk-close-detail','aria-controls':'wk-panel-body'});
 const summary=make('dl',{class:'wk-stat-strip','aria-label':'当前方案性能'});
 const stats=[['peakHp','功率','hp'],['peakNm','扭矩','Nm'],['mass','车重','kg']].map(([field,label,unit])=>{
  const stat=make('div'),amount=make('b',{id:'wk-'+field}),data=make('dd');
  data.append(amount,make('small',{},unit));stat.append(make('dt',{},label),data);summary.append(stat);
  return [field,amount];
 });
 panelActions.append(morePaint,closeDetail);panelHead.append(panelTitles,panelActions);hero.append(summary);
 const content=make('div',{class:'wk-panel-body',id:'wk-panel-body',role:'tabpanel',tabindex:'0'});
 panel.append(panelHead,content);

 const footer=make('footer',{class:'wk-footer'}),presetBar=make('div',{class:'wk-presets',role:'group','aria-label':'快速预设'});
 presetBar.append(make('span',{class:'wk-preset-label'},'预设'));
 const presetButtons=new Map();
 for(const [id,name] of presets){
  const variant=cleanBuild(preset(id),compatible);
  const item=button(name,()=>replace(variant),{id:'wk-preset-'+id,'aria-pressed':'false'});
  presetButtons.set(id,{item,variant});presetBar.append(item);
 }
 const feedback=make('span',{class:'wk-feedback',role:'status','aria-live':'polite'});
 const dock=make('div',{class:'wk-dock'}),dockLabel=make('div',{class:'wk-dock-label'}),dockName=make('strong'),dockValue=make('span');
 dockLabel.append(dockName,dockValue);
 const palette=make('div',{class:'wk-palette',role:'group','aria-label':'常用颜色'}),swatchButtons=new Map();
 for(const [color,name] of swatches){
  const item=button('',()=>edit(next=>{next.paint[paint.zone]={...currentPaint(ui,paint.zone),color};}),
   {id:'wk-paint-swatch-'+color.slice(1),'aria-label':name,title:name});
  item.style.setProperty('--wk-color',color);swatchButtons.set(color,item);palette.append(item);
 }
 const dockActions=make('div',{class:'wk-dock-actions'}),openDetail=button('分区与漆面',()=>showDrawer(!drawer,true),
  {id:'wk-open-detail','aria-controls':'wk-panel-body','aria-expanded':'false'});
 dockActions.append(openDetail);dock.append(dockLabel,palette,dockActions);
 const actions=make('div',{class:'wk-finish-actions'});
 const applyBtn=button('应用改装',()=>{
  settle();abortMeasure();
  try{apply(draft);}catch(error){status(error.message,true);}
 },{class:'wk-primary',id:'wk-apply'});
 actions.append(applyBtn);const footerNav=make('div',{class:'wk-footer-nav'});footerNav.append(nav,presetBar,actions);footer.append(dock,footerNav,feedback);
 shell.append(header,hero,stageUI,panel,footer);host.replaceChildren(shell);

 const focus=id=>{if(id)shell.querySelector('#'+id)?.focus({preventScroll:true});};
 const displayBuild=()=>referencePreview?referenceBuild():draft;
 function referenceBuild(){
  if(reference==='original')return original;
  if(reference.startsWith('saved:'))return library.find(entry=>entry.name===reference.slice(6))?.build??stock;
  return stock;
 }

 function synchronize(){
  const perf=performanceFor(carId,draft);
  for(const [key,node] of stats)node.textContent=fmt(perf[key]);
  engineProfile.textContent=[engineLabel(perf),perf.layout==='AWD'?'四轮驱动':perf.layout==='RWD'?'后轮驱动':perf.layout].filter(Boolean).join(' · ');
  for(const {item,variant} of presetButtons.values())item.setAttribute('aria-pressed',String(same(draft,variant)));
  undoBtn.disabled=!history.length&&!pending;redoBtn.disabled=!redo.length||!!pending;
  previewTag.hidden=!referencePreview;shell.dataset.dirty=String(!same(original,draft));refreshDock();
  return perf;
 }

 function viewChanged(){
  for(const [id,control] of viewButtons)control.setAttribute('aria-pressed',String(id===currentView));
 }
 function look(view){currentView=view;viewChanged();camera(view);}
 function enterOrbit(){currentView='orbit';viewChanged();}
 async function listen(){
  const ticket=++listenSerial;
  soundLabel.textContent='准备中';
  try{
   const result=await audition(displayBuild());
   if(ended||ticket!==listenSerial)return;
   if(result?.status!=='playing'){status('试听暂时无法播放。',true);return;}
   soundLabel.textContent='试听中';
   await result.finished;
  }catch{
   if(!ended&&ticket===listenSerial)status('试听暂时无法播放。',true);
  }finally{
   if(!ended&&ticket===listenSerial)soundLabel.textContent='试听';
  }
 }

 function abortMeasure(){
  const request=estimateTask;
  estimateTask=null;
  request?.abort();
 }
 function resetMeasure(){abortMeasure();measured=null;measureError='';}
 function leave(){abortMeasure();cancel();}
 function notifyChange(){listenSerial++;soundLabel.textContent='试听';change(displayBuild());}
 function addHistory(previous){
  if(same(previous,draft))return;
  history.push(previous);if(history.length>60)history.shift();redo.length=0;
 }
 function settle(){
  if(pending){addHistory(pending);pending=undefined;synchronize();}
 }
 function replace(next,{continuous=false,refresh=!continuous}={}){
  const updated=cleanBuild(next,compatible);
  // When the donor has fewer forward gears, drop the now-invisible ratios.
  // Undo still restores the complete donor build from the history.
  if(updated.engine!==draft.engine)updated.tune.gears.fill(1,performanceFor(carId,updated).maxGear);
  if(!continuous)settle();
  if(same(updated,draft))return;
  const before=draft;
  if(continuous&&!pending)pending=before;
  draft=updated;
  if(!continuous)addHistory(before);
  referencePreview=false;resetMeasure();notifyChange();
  const perf=synchronize();
  if(refresh)render(false,perf);
 }
 function edit(fn,options){const next=structuredClone(draft);fn(next);replace(next,options);}
 function restore(next){
  draft=next;referencePreview=false;resetMeasure();notifyChange();render();
 }
 function undo(){settle();if(history.length){redo.push(draft);restore(history.pop());}}
 function replay(){settle();if(redo.length){history.push(draft);restore(redo.pop());}}
 function switchTab(id){
  if(active===id)return;
  settle();abortMeasure();active=id;confirmRemove='';confirmOverwrite=false;
  if(referencePreview){referencePreview=false;notifyChange();}
  setDrawer(!['exterior','paint'].includes(id));
  if(id==='paint')look(paint.zone==='body'?'front':zoneCameras[paint.zone]);
  render(true);
 }

 function setDrawer(open){
  if(drawer===open)return;
  drawer=open;shell.dataset.drawer=String(drawer);
  win.dispatchEvent(new win.Event('coast-studio-frame'));
 }
 function showDrawer(open,moveFocus=false){
  settle();if(!open)abortMeasure();setDrawer(open);render(true);
  if(moveFocus)focus(open?'wk-close-detail':'wk-open-detail');
 }
 function refreshDock(){
  const painting=active==='paint';
  palette.hidden=!painting;dockLabel.hidden=!painting;
  openDetail.hidden=active==='exterior'||drawer&&!painting;
  panelScope.hidden=!painting;
  morePaint.hidden=!painting||!drawer;
  openDetail.textContent=painting?'分区与漆面':'展开'+sections.find(([id])=>id===active)[1];
  openDetail.setAttribute('aria-expanded',String(drawer));
  if(painting){
   const selected=currentPaint(ui,paint.zone);
   const zone=paintZones.find(([id])=>id===paint.zone)[1],finish=finishes.find(([id])=>id===selected.finish)[1];
   dockName.textContent=zone+' · '+finish;
   dockValue.textContent=selected.color.toUpperCase();
   panelScope.textContent=dockName.textContent;
   for(const [color,item] of swatchButtons)item.setAttribute('aria-pressed',String(color===selected.color.toLowerCase()));
  }
 }

 const ui={...dom,draft:()=>draft,edit,donors:compatible,engineLabel:id=>`${carLabel(id)} · ${CAR_CHARACTER[id].engine}`,factoryPaint,look,settle,render:()=>render(),focus};
 function render(reset=false,knownPerformance){
  const focusId=content.contains(doc.activeElement)?doc.activeElement.id:'';
  const scroll=reset?0:content.scrollTop;
  const perf=knownPerformance??synchronize();
  for(const [id,tab] of tabs){tab.tabIndex=active===id?0:-1;tab.setAttribute('aria-selected',String(active===id));}
  heading.textContent=sections.find(([id])=>id===active)[2];
  shell.dataset.section=active;
  panel.dataset.dock=String(!drawer&&active==='exterior');
  panel.hidden=!drawer&&active!=='exterior';
  content.setAttribute('aria-labelledby','wk-tab-'+active);
  content.replaceChildren();
  if(active==='exterior'||active==='power'||active==='chassis')partControls(ui,content,active);
  if(active==='paint'&&drawer)paintControls(ui,content,paint);
  if(active==='decals')decalControls(ui,content,decal);
  if(active==='tune')tuneControls(ui,content,perf,tuning);
  if(active==='compare')comparison(perf);
  if(active==='saves')saveShelf();
  content.scrollTop=scroll;focus(focusId);
 }

 function comparison(perf){
  const choices=ui.row(content);choices.classList.add('wk-compare-config');
  ui.select(choices,{id:'wk-compare-reference',label:'比较基准',value:reference,
   options:[['stock','原厂'],['original','进入工坊时'],...library.map(entry=>['saved:'+entry.name,entry.name])],onChange:value=>{
    reference=value;resetMeasure();if(referencePreview)notifyChange();render();
   }});
  ui.choices(choices,{id:'wk-compare-view',label:'车辆预览',options:[['draft','当前预览'],['reference','基准预览']],value:referencePreview?'reference':'draft',onChange:value=>{
   referencePreview=value==='reference';notifyChange();render();
  }});
  const plot=ui.row(content,'功率与扭矩'),baseline=performanceFor(carId,referenceBuild());
  const legend=make('div',{class:'wk-chart-legend'});
  legend.append(make('span',{class:'wk-hp-text'},'功率 hp'),make('span',{class:'wk-nm-text'},'扭矩 Nm'),make('span',{class:'wk-chart-dashed'},'虚线为基准'));
  const chart=make('div',{class:'wk-chart'});plot.append(legend,chart);dyno(doc,chart,perf,baseline);
  const head=make('div',{class:'wk-estimate-head'});
  const test=button(estimateTask?'正在计算…':'计算性能',measure,{id:'wk-estimate',disabled:estimateTask?'':undefined});
  head.append(make('h3',{},'性能估算'),test);content.append(head);
  if(measureError)content.append(make('p',{class:'wk-error'},measureError));
  if(measured){
   const table=make('table',{class:'wk-result-table','aria-label':'当前方案与基准性能估算'}),top=make('thead'),r=make('tr');
   for(const col of ['指标','当前','基准'])r.append(make('th',{scope:'col'},col));
   const body=make('tbody');top.append(r);
   for(const [key,label,unit,digits] of estimates){
    const row=make('tr');row.append(make('th',{scope:'row'},label));
    for(const data of measured){const value=data[key];row.append(make('td',{},Number.isFinite(value)?`${value.toFixed(digits)} ${unit}`:'—'));}
    body.append(row);
   }
   table.append(top,body);content.append(table);
  }
 }

 async function measure(){
  if(estimateTask||documentHidden())return;
  const request=new AbortController(),source=draft,baseline=referenceBuild();
  const options={signal:request.signal};
  estimateTask=request;measureError='';render();
  try{
   const results=await Promise.all([estimate(carId,source,options),same(source,baseline)?null:estimate(carId,baseline,options)]);
   if(ended||estimateTask!==request)return;
   measured=[results[0],results[1]??results[0]];
  }catch{
   if(!ended&&estimateTask===request){request.abort();measureError='性能估算未完成，可再试一次。';}
  }finally{
   if(!ended&&estimateTask===request){estimateTask=null;if(active==='compare')render();}
  }
 }

 function saveShelf(){
  const form=make('form',{class:'wk-save-form'}),line=make('div'),name=make('input',{type:'text',id:'wk-save-name',maxlength:'40',required:'',value:saveName,placeholder:'例如：雨地赛道'});
  const store=make('button',{type:'submit',id:'wk-save'},confirmOverwrite?'覆盖方案':'保存方案');
  line.append(name,store);form.append(make('label',{for:name.id},'方案名称'),line);
  name.addEventListener('input',()=>{saveName=name.value;if(confirmOverwrite){confirmOverwrite=false;store.textContent='保存方案';}});
  form.addEventListener('submit',event=>{
   event.preventDefault();const trimmed=saveName.trim();
   if(!trimmed){status('请输入方案名称。',true);return;}
   if(!confirmOverwrite&&library.some(entry=>entry.name===trimmed)){
    confirmOverwrite=true;store.textContent='覆盖方案';status('同名方案已存在，再按一次确认覆盖。');return;
   }
   try{library=save(trimmed,draft);saveName='';confirmOverwrite=false;status('已保存 '+trimmed);render();}
   catch(error){status(error.message,true);}
  });
  content.append(form);
  const head=make('div',{class:'wk-saved-head'});head.append(make('h3',{},'已保存'),make('span',{},`${library.length} / 16`));content.append(head);
  if(!library.length){content.append(make('p',{class:'wk-empty'},'给当前方案命名，之后可重新载入或作为性能基准。'));return;}
  const list=make('ul',{class:'wk-saved-list'});
  for(const [i,entry] of library.entries()){
   const row=make('li'),name=make('strong',{},entry.name);
   const load=button('载入',()=>{replace(entry.build);status('已载入 '+entry.name);},{id:'wk-load-'+i,'aria-label':'载入 '+entry.name});
   const deleting=confirmRemove===entry.name;
   const del=button(deleting?'确认移除':'移除',()=>{
    if(!deleting){confirmRemove=entry.name;render();return;}
    try{
     library=remove(entry.name);confirmRemove='';
     if(reference==='saved:'+entry.name){reference='stock';resetMeasure();}
     status('已移除 '+entry.name);render();
    }catch(error){status(error.message,true);}
   },{id:'wk-remove-'+i,class:'wk-danger','aria-label':(deleting?'确认移除 ':'移除 ')+entry.name});
   row.append(name,load,del);list.append(row);
  }
  content.append(list);
 }

 function keydown(event){
  if(event.defaultPrevented)return;
  if(event.key==='Escape'){event.preventDefault();if(drawer)showDrawer(false,true);else leave();return;}
  if((event.metaKey||event.ctrlKey)&&['z','y'].includes(event.key.toLowerCase())&&
   !event.target?.matches?.('input:not([type=range]),textarea,[contenteditable]')){
   event.preventDefault();if(event.shiftKey||event.key.toLowerCase()==='y')replay();else undo();
  }
 }
 function documentHidden(){return ended||doc.hidden||host.hidden||host.inert;}
 function visibility(){
  if(documentHidden())abortMeasure();
  else if(active==='compare'&&drawer)render();
 }
 doc.addEventListener('keydown',keydown);
 doc.addEventListener('visibilitychange',visibility);
 win.addEventListener('pagehide',abortMeasure);
 const visibilityObserver=new win.MutationObserver(visibility);
 visibilityObserver.observe(host,{attributes:true,attributeFilter:['hidden','inert']});
 const canvas=doc.getElementById('garage-view');
 canvas?.addEventListener('pointerdown',enterOrbit);
 viewChanged();render();focus('wk-tab-exterior');
 return {dispose(){
  if(ended)return;
  ended=true;abortMeasure();listenSerial++;
  visibilityObserver.disconnect();
  doc.removeEventListener('keydown',keydown);doc.removeEventListener('visibilitychange',visibility);
  win.removeEventListener('pagehide',abortMeasure);
  canvas?.removeEventListener('pointerdown',enterOrbit);shell.remove();
 }};
}
