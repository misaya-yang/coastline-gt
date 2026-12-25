import {atRpm} from './panel-data.mjs';

const SVG='http://www.w3.org/2000/svg';
const fmt=new Intl.NumberFormat('zh-CN');
const chartWidth=340,chartHeight=153;
const plot={x:32,y:14,w:270,h:116};

function mark(doc,tag,attrs,text){
 const node=doc.createElementNS(SVG,tag);
 for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
 if(text!==undefined)node.textContent=text;
 return node;
}

export function dyno(doc,root,current,baseline){
 const curves=[baseline.curve,current.curve];
 const maxRpm=Math.max(1000,Math.ceil(Math.max(current.redline,baseline.redline)/1000)*1000);
 const caps=Object.fromEntries(['hp','nm'].map(key=>[key,Math.max(100,Math.ceil(Math.max(...curves.flatMap(curve=>curve.map(point=>point[key])))/100)*100)]));
 const x=rpm=>plot.x+rpm/maxRpm*plot.w;
 const y=(n,metric)=>plot.y+plot.h*(1-n/caps[metric]);
 const svg=mark(doc,'svg',{viewBox:`0 0 ${chartWidth} ${chartHeight}`,role:'img','aria-label':'当前方案与基准的扭矩、功率随转速变化图'});
 for(const f of [0,.25,.5,.75,1]){
  const py=y(f*caps.hp,'hp');
  svg.append(mark(doc,'line',{x1:plot.x,x2:plot.x+plot.w,y1:py,y2:py,class:'wk-chart-grid'}));
  if(f===0||f===.5||f===1){
   svg.append(mark(doc,'text',{x:plot.x-5,y:py+3,'text-anchor':'end',class:'wk-hp-text'},Math.round(f*caps.hp)),
    mark(doc,'text',{x:plot.x+plot.w+5,y:py+3,class:'wk-nm-text'},Math.round(f*caps.nm)));
  }
 }
 for(const f of [0,.25,.5,.75,1]){
  const px=x(maxRpm*f),y1=plot.y+plot.h;
  svg.append(mark(doc,'line',{x1:px,x2:px,y1:plot.y,y2:y1,class:'wk-chart-grid'}),
   mark(doc,'text',{x:px,y:y1+17,'text-anchor':'middle'},Math.round(maxRpm*f/100)/10+'k'));
 }
 for(const [i,curve] of curves.entries())for(const metric of ['hp','nm']){
  const d=curve.map((point,n)=>(n?'L':'M')+x(point.rpm).toFixed(1)+' '+y(point[metric],metric).toFixed(1)).join('');
  svg.append(mark(doc,'path',{d,class:`wk-curve wk-curve-${metric}${i?'':' wk-curve-reference'}`}));
 }
 const cursor=mark(doc,'line',{x1:0,x2:0,y1:plot.y,y2:plot.y+plot.h,class:'wk-chart-needle'});
 const dots=['hp','nm'].map(metric=>mark(doc,'circle',{r:3.4,fill:`var(--wk-${metric})`}));
 svg.append(cursor,...dots);
 const seek=doc.createElement('input');
 seek.type='range';seek.min=String(Math.ceil(Math.max(current.idle??1000,baseline.idle??1000)/100)*100);
 seek.max=String(maxRpm);seek.step='100';seek.value=String(Math.round(current.redline*.65/100)*100);
 seek.setAttribute('aria-label','对比转速');seek.id='wk-rpm';
 const read=doc.createElement('output');read.htmlFor=seek.id;
 function update(){
  const rpm=Number(seek.value),rpmX=x(rpm),cur=atRpm(current.curve,rpm),ref=atRpm(baseline.curve,rpm);
  cursor.setAttribute('x1',rpmX);cursor.setAttribute('x2',rpmX);
  for(const [i,metric] of ['hp','nm'].entries()){
   const visible=cur&&rpm<=current.redline;
   dots[i].style.display=visible?'':'none';
   if(visible){dots[i].setAttribute('cx',rpmX);dots[i].setAttribute('cy',y(cur[metric],metric));}
  }
  const stats=(at,perf)=>at&&rpm<=perf.redline?`${fmt.format(Math.round(at.hp))} hp · ${fmt.format(Math.round(at.nm))} Nm`:'超出红线';
  read.textContent=`${fmt.format(rpm)} RPM　当前 ${stats(cur,current)} / 基准 ${stats(ref,baseline)}`;
 }
 seek.addEventListener('input',update);
 svg.addEventListener('pointerdown',event=>{
  const bounds=svg.getBoundingClientRect();
  const fraction=((event.clientX-bounds.left)*chartWidth/bounds.width-plot.x)/plot.w;
  seek.value=String(Math.round(fraction*maxRpm/100)*100);
  update();
 });
 update();root.append(svg,seek,read);
}
