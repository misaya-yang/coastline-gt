import {setBrakeBias} from './build.mjs';
import {decalZones,finishes,hexColor,hexFor,hsvFor,levels,paintZones,presets,shapes,zoneCameras} from './panel-data.mjs';

export function elements(doc){
 function make(tag,attrs={},text){
  const node=doc.createElement(tag);
  for(const [k,v] of Object.entries(attrs))if(v!==undefined)node.setAttribute(k,v);
  if(text!==undefined)node.textContent=text;
  return node;
 }
 function button(text,action,attrs={}){
  const node=make('button',{type:'button',...attrs},text);
  node.addEventListener('click',action);
  return node;
 }
 function select(root,{id,label,options,value,onChange}){
  const input=make('select',{id});
  for(const [option,name] of options)input.append(make('option',{value:option},name));
  input.value=String(value);input.addEventListener('change',()=>onChange(input.value));
  root.append(make('label',{for:id},label),input);
  return input;
 }
 function choices(root,{id,label,options,value,onChange}){
  const group=make('div',{class:'wk-options',role:'group','aria-label':label});
  for(const [key,name] of options){
   group.append(button(name,()=>onChange(key),{id:id+'-'+key,'aria-pressed':String(value===key)}));
  }
  root.append(group);
  return group;
 }
 function range(root,{id,label,value,min,max,step,show,onInput,settle}){
  const line=make('div',{class:'wk-range'}),head=make('div',{class:'wk-range-label'});
  const control=make('input',{id,type:'range',min,max,step,value});
  const measured=make('output',{for:id},show(value));
  head.append(make('label',{for:id},label),measured);line.append(head,control);root.append(line);
  control.addEventListener('input',()=>{
   const value=Number(control.value);measured.textContent=show(value);onInput(value);
  });
  if(settle){control.addEventListener('change',settle);control.addEventListener('blur',settle);}
  return {control,measured};
 }
 function row(root,label){
  const field=make('div',{class:'wk-field'});
  if(label)field.append(make('h3',{},label));
  root.append(field);
  return field;
 }
 return {make,button,select,choices,range,row};
}

const categories={
 exterior:[['aero','空气动力套件',presets],['rims','轮圈款式',presets]],
 power:[['intake','进气增压',[['stock','原厂'],['turbo','涡轮增压'],['supercharger','机械增压']]],
  ['exhaust','排气',levels],['ecu','ECU 标定',levels],['gearbox','变速箱',levels],['weight','轻量化',levels]],
 chassis:[['drive','驱动方式',[['stock','原厂'],['rwd','后轮驱动'],['awd','四轮驱动']]],['brakes','制动系统',levels],
  ['suspension','悬架套件',presets],['tires','轮胎',presets]]
};

export function partControls(ui,root,page){
 const b=ui.draft();
 if(page==='power'){
  const panel=ui.row(root);
  ui.select(panel,{id:'wk-engine',label:'发动机',options:[['stock','原厂发动机'],...ui.donors.map(id=>[id,ui.engineLabel(id)])],value:b.engine,
   onChange:engine=>ui.edit(next=>{next.engine=engine;})});
 }
 for(const [key,label,options] of categories[page]){
  const view=key==='aero'?'rear':key==='rims'?'rim':null;
  ui.choices(ui.row(root,label),{id:'wk-'+key,label,options,value:b[key],onChange:value=>{
   ui.edit(next=>{next[key]=value;});
   if(view)ui.look(view);
  }});
 }
}

export function currentPaint(ui,active){
 const paints=ui.draft().paint,original=paints[active];
 const inherited=['hood','mirrors','wing'].includes(active)?paints.body:undefined;
 return original??inherited??{color:ui.factoryPaint?.(active)??'#e5e5e5',finish:'gloss'};
}

export function paintControls(ui,root,state){
 const active=state.zone;
 const choose=ui.row(root,'喷漆部位');
 choose.classList.add('wk-paint-zones');
 ui.choices(choose,{id:'wk-paint-zone',label:'喷漆部位',options:paintZones,value:active,onChange:zone=>{
  state.zone=zone;ui.look(zoneCameras[zone]);ui.render();
 }});
 const original=ui.draft().paint[active];
 let paint=currentPaint(ui,active),hsv=hsvFor(paint.color);
 const lab=ui.row(root);
 const hdr=ui.make('div',{class:'wk-color-top'}),swatch=ui.make('span',{class:'wk-color-chip','aria-hidden':'true'}),form=ui.make('form',{class:'wk-hex-form'});
 const value=ui.make('input',{id:'wk-hex',type:'text',inputmode:'text',autocomplete:'off',spellcheck:'false',maxlength:'7',pattern:'#[0-9a-fA-F]{6}',value:paint.color.toUpperCase()});
 const set=ui.make('button',{type:'submit'},'设定');
 form.append(ui.make('label',{for:value.id},'HEX'),value,set);
 const origin=ui.button('恢复原厂',()=>ui.edit(next=>{delete next.paint[active];}),{id:'wk-paint-reset',disabled:original?undefined:''});
 hdr.append(swatch,form,origin);lab.append(hdr);
 const channels=ui.make('div',{class:'wk-color-channels'});lab.append(channels);
 const h=s=>Math.round(s)+'°',sv=s=>Math.round(s)+'%';
 function useColor(color,continuous){
  paint={...paint,color};
  ui.edit(next=>{next.paint[active]=paint;},{continuous,refresh:false});
  updateAppearance();
 }
 const ranges=[['h','色相',359,h],['s','饱和度',100,sv],['v','明度',100,sv]].map(([key,label,max,show])=>{
  return ui.range(channels,{id:'wk-'+key,label,min:0,max,step:1,value:Math.round(hsv[key]),show,settle:ui.settle,onInput:n=>{
   hsv[key]=n;useColor(hexFor(hsv),true);
  }});
 });
 function updateAppearance(){
  value.value=paint.color.toUpperCase();value.setCustomValidity('');swatch.style.background=paint.color;
  for(const [i,key] of ['h','s','v'].entries()){
   const channel=Math.min(i===0?359:100,Math.round(hsv[key]));
   ranges[i].control.value=String(channel);
   ranges[i].measured.textContent=(i===0?h:sv)(channel);
  }
  ranges[1].control.style.setProperty('--wk-range-color',`linear-gradient(90deg,#aab0b0,hsl(${hsv.h} 100% 49%))`);
  ranges[2].control.style.setProperty('--wk-range-color',`linear-gradient(90deg,#17191a,${hexFor({...hsv,v:100})})`);
  origin.disabled=!ui.draft().paint[active];
 }
 value.addEventListener('input',()=>value.setCustomValidity(''));
 form.addEventListener('submit',event=>{
  event.preventDefault();const color=value.value.trim().toLowerCase();
  if(!hexColor.test(color)){value.setCustomValidity('输入 # 加六位十六进制数字。');value.reportValidity();return;}
  hsv=hsvFor(color);useColor(color,false);
 });
 updateAppearance();
 ui.choices(ui.row(root,'漆面'),{id:'wk-finish',label:'漆面',options:finishes,value:paint.finish,onChange:finish=>{
  ui.edit(next=>{next.paint[active]={color:paint.color,finish};});
 }});
}

export function decalControls(ui,root,state){
 const list=ui.draft().decals;
 state.layer=Math.max(0,Math.min(list.length-1,state.layer));
 const hdr=ui.make('div',{class:'wk-layer-head'});
 hdr.append(ui.make('strong',{},`图层 ${list.length} / 8`),ui.button('＋ 新建贴花',()=>{
  state.layer=list.length;
  ui.edit(next=>next.decals.push({shape:'stripe',zone:'hood',color:'#e9e7e1',text:'23',x:0,y:0,angle:0,scale:1,mirror:false}));
  ui.look('hood');ui.focus('wk-decal-shape');
 },{id:'wk-decal-add',disabled:list.length>=8?'':undefined}));
 root.append(hdr);
 if(!list.length){root.append(ui.make('p',{class:'wk-empty'},'新建贴花后，可调整图形、位置与大小。'));return;}
 const layer=ui.make('div',{class:'wk-layer-list',role:'group','aria-label':'已有贴花'});
 for(const [i,item] of list.entries()){
  const name=shapes.find(([key])=>key===item.shape)?.[1];
  const title=`${i+1} · ${name}${item.shape==='number'?' '+item.text:''}`;
  const choose=ui.button(title,()=>{
   state.layer=i;ui.look(zoneCameras[item.zone]);ui.render();
  },{id:'wk-layer-'+i,'aria-pressed':String(state.layer===i)});
  choose.style.setProperty('--wk-layer',item.color);layer.append(choose);
 }
 root.append(layer);
 const index=state.layer,item=list[index];
 const edit=(values,continuous=false)=>ui.edit(next=>Object.assign(next.decals[index],values),{continuous});
 const properties=ui.make('div',{class:'wk-field-pair'});
 ui.select(ui.row(properties),{id:'wk-decal-shape',label:'图形',options:shapes,value:item.shape,onChange:shape=>edit({shape})});
 ui.select(ui.row(properties),{id:'wk-decal-zone',label:'区域',options:decalZones,value:item.zone,onChange:zone=>{
  edit({zone});ui.look(zoneCameras[zone]);
 }});
 root.append(properties);
 const format=ui.make('div',{class:'wk-decal-color'});
 const color=ui.make('input',{type:'color',id:'wk-decal-color',value:item.color});
 color.addEventListener('input',()=>edit({color:color.value},true));color.addEventListener('change',()=>{ui.settle();ui.render();});
 format.append(ui.make('label',{for:color.id},'颜色'),color);
 if(item.shape==='number'){
  const number=ui.make('input',{type:'text',inputmode:'numeric',id:'wk-decal-text',maxlength:'3',value:item.text});
  number.addEventListener('change',()=>{const text=number.value.replace(/\D/g,'').slice(0,3)||item.text;edit({text});number.value=text;});
  format.append(ui.make('label',{for:number.id},'号码'),number);
 }
 root.append(format);
 const position=ui.row(root,'位置与大小');
 const ranges=[['x','水平',-1,1,.01,n=>`${Math.round(n*100)}%`],['y','垂直',-1,1,.01,n=>`${Math.round(n*100)}%`],
  ['scale','缩放',.15,3,.01,n=>n.toFixed(2)+'×'],['angle','旋转',-360,360,1,n=>n+'°']];
 for(const [key,label,min,max,step,show] of ranges){
  ui.range(position,{id:'wk-decal-'+key,label,value:item[key],min,max,step,show,settle:ui.settle,onInput:n=>edit({[key]:n},true)});
 }
 const actions=ui.make('div',{class:'wk-layer-actions'});
 if(item.zone==='left'||item.zone==='right')actions.append(ui.button('对侧镜像',()=>edit({mirror:!item.mirror}),{id:'wk-decal-mirror','aria-pressed':String(item.mirror)}));
 const move=to=>{
  state.layer=to;ui.edit(next=>{[next.decals[index],next.decals[to]]=[next.decals[to],next.decals[index]];});
 };
 actions.append(ui.button('层级上移',()=>move(index+1),{id:'wk-decal-up',disabled:index===list.length-1?'':undefined}),
  ui.button('层级下移',()=>move(index-1),{id:'wk-decal-down',disabled:index===0?'':undefined}),
  ui.button('移除',()=>ui.edit(next=>next.decals.splice(index,1)),{id:'wk-decal-remove',class:'wk-danger'}));
 root.append(actions);
}

const tuneFields=[
 ['lock','差速锁止',0,1,.01,n=>`${Math.round(n*100)}%`,'逐步提高给漂移或低附着出弯更多锁止力。'],
 ['brakeBias','前轴制动力',.5,.75,.01,n=>`${Math.round(n*100)}%`,'前轴比例越高，制动时后轴越稳定。'],
 ['rideHeight','车身高度',-4,4,.25,n=>`${n>0?'+':''}${n} cm`,'升高能给砂石路和路肩留出行程。'],
 ['downforce','下压力',0,1,.01,n=>`${Math.round(n*100)}%`,'增加高速弯抓地，也会增大直线阻力。']
];

export function tuneControls(ui,root,perf,state){
 const tune=ui.draft().tune,gearing=ui.row(root,'传动比');
 const ratio=n=>n.toFixed(2)+'×';
 ui.range(gearing,{id:'wk-finalDrive',label:'终传',value:tune.finalDrive,min:.75,max:1.35,step:.01,show:ratio,settle:ui.settle,
  onInput:finalDrive=>ui.edit(next=>{next.tune.finalDrive=finalDrive;},{continuous:true})});
 const gears=ui.make('details',{class:'wk-gears'});
 gears.open=state.gearsOpen;
 gears.addEventListener('toggle',()=>{state.gearsOpen=gears.open;});
 gears.append(ui.make('summary',{},`${perf.maxGear??tune.gears.length} 个前进档 · 单独调整`));
 for(const [i,value] of tune.gears.slice(0,perf.maxGear??tune.gears.length).entries()){
  ui.range(gears,{id:'wk-gear-'+(i+1),label:`${i+1} 档`,value,min:.8,max:1.2,step:.01,show:ratio,settle:ui.settle,
   onInput:n=>ui.edit(next=>{next.tune.gears[i]=n;},{continuous:true})});
 }
 gearing.append(gears);
 for(const [key,label,min,max,step,show,note] of tuneFields){
  const row=ui.row(root);
  const bias=key==='brakeBias';
  ui.range(row,{id:'wk-'+key,label,value:bias?perf.setup.brakeBias:tune[key],min,max,step,show,settle:ui.settle,
   onInput:n=>ui.edit(next=>{
    if(bias)setBrakeBias(next.tune,n,perf.setup.factoryBrakeBias);
    else next.tune[key]=n;
   },{continuous:true})});
  row.append(ui.make('p',{class:'wk-field-note'},note));
 }
}
