import {junctions,insetMarker} from '../../assets/track/junction-guide.mjs';

const SVG='http://www.w3.org/2000/svg';
const WIDTH=220,HEIGHT=154;
const INK='#10151b',AMBER='#ffb13a',WHITE='#f3f5f4';
const hide={display:'none'};
const show={display:'inline'};
const rounded={'stroke-linecap':'round','stroke-linejoin':'round'};
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const wrap=(x,length)=>((x%length)+length)%length;
const pair=([x,y])=>x.toFixed(2)+' '+y.toFixed(2);

function set(node,attrs){
 for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
 return node;
}

function mapProjection(points){
 let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
 for(const {x,z} of points){
  minX=Math.min(minX,x);maxX=Math.max(maxX,x);
  minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);
 }
 const dx=Math.max(.01,maxX-minX),dz=Math.max(.01,maxZ-minZ);
 const wide=dz>dx*1.15;
 const scale=Math.min(180/(wide?dz:dx),103/(wide?dx:dz));
 const x0=(minX+maxX)/2,z0=(minZ+maxZ)/2;
 const cx=WIDTH*.5,cy=HEIGHT*.48;
 const project=wide?({x,z})=>[cx+(z-z0)*scale,cy-(x-x0)*scale]:
  ({x,z})=>[cx+(x-x0)*scale,cy+(z-z0)*scale];
 const groundAt=wide?(x,y)=>[x0-(y-cy)/scale,z0+(x-cx)/scale]:
  (x,y)=>[x0+(x-cx)/scale,z0+(y-cy)/scale];
 return {project,groundAt,scale,turn:yaw=>(wide?90:180)-yaw*180/Math.PI};
}

function drawRelief(nodes,ground,groundAt,resolution=1){
 const cols=28*resolution,rows=18*resolution,sx=WIDTH/cols,sy=HEIGHT/rows;
 const grid=Array.from({length:rows+1},(_,j)=>Array.from({length:cols+1},(_,i)=>
  ground(...groundAt(i*sx,j*sy))));
 const rank=grid.flat().filter(Number.isFinite).sort((a,b)=>a-b);
 if(!rank.length)return;
 const low=rank[Math.floor(rank.length*.06)],high=rank[Math.floor(rank.length*.94)];
 const target=(high-low)/7;
 if(target<.55)return;
 const unit=10**Math.floor(Math.log10(target));
 const step=[1,2,2.5,5,10].find(n=>n*unit>=target)*unit;
 const start=Math.ceil(low/step)*step;
 const levels=[];
 for(let level=start;level<=high+step*.25;level+=step)levels.push(level);
 const paths=['',''];
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const values=[grid[j][i],grid[j][i+1],grid[j+1][i+1],grid[j+1][i]];
  if(!values.every(Number.isFinite))continue;
  const min=Math.min(...values),max=Math.max(...values);
  const verts=[[i*sx,j*sy],[(i+1)*sx,j*sy],[(i+1)*sx,(j+1)*sy],[i*sx,(j+1)*sy]];
  const at=(level,band)=>{
   const crossings=[];
   for(let k=0;k<4;k++){
    const next=(k+1)%4,a=values[k],b=values[next];
    if((a<level)===(b<level))continue;
    const t=(level-a)/(b-a);
    crossings.push(pair(verts[k].map((v,axis)=>v+(verts[next][axis]-v)*t)));
   }
   if(crossings.length===2)paths[band]+='M'+crossings[0]+'L'+crossings[1];
   if(crossings.length===4){
    const mean=(values[0]+values[1]+values[2]+values[3])*.25;
    const offset=(mean>=level)===(values[0]>=level)?0:1;
    paths[band]+='M'+crossings[offset]+'L'+crossings[(offset+1)%4]+
     'M'+crossings[(offset+2)%4]+'L'+crossings[(offset+3)%4];
   }
  };
  for(const [n,level] of levels.entries()){
   if(level>min&&level<=max)at(level,n%2);
  }
 }
 nodes.forEach((node,i)=>node.setAttribute('d',paths[i]));
}

function routeLine(sample,project,start,end,count){
 const controls=Array.from({length:count+1},(_,i)=>project(sample(start+(end-start)*i/count)));
 const distances=[0];
 for(let i=1;i<controls.length;i++){
  const a=controls[i-1],b=controls[i];
  distances[i]=distances[i-1]+Math.hypot(a[0]-b[0],a[1]-b[1]);
 }
 return {
  d:controls.map((p,i)=>(i?'L':'M')+pair(p)).join(''),
  portion(s){
   const t=clamp((s-start)/(end-start)*count,0,count),i=Math.min(count-1,Math.floor(t));
   return (distances[i]+(distances[i+1]-distances[i])*(t-i))/(distances[count]||1);
  },
 };
}

export function makeMap(track,el){
 const svg=el('routeMap'),back=el('mapBack'),line=el('mapLine'),gates=el('mapGates'),pin=el('playerPin');
 const points=(track?.points??[]).filter(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z));
 if(points.length<2||!svg||!back||!line||!gates||!pin)return {draw(){},mark(){}};
 const doc=svg.ownerDocument??document;
 function node(tag,attrs={},parent=null){
  const e=set(doc.createElementNS(SVG,tag),attrs);
  if(parent)parent.append(e);
  return e;
 }
 const layer=(shape,before)=>svg.insertBefore?svg.insertBefore(shape,before):svg.append(shape);
 const forks=junctions(track);
 for(const {road,length} of forks)for(let i=0;i<=64;i++)points.push(road.sample(length*i/64));
 const lap=mapProjection(points);
 let projection=lap;
 const project=p=>projection.project(p);
 const turn=yaw=>projection.turn(yaw);
 const length=Number.isFinite(track.length)&&track.length>0?track.length:1;
 const sample=track.sample??(s=>points[Math.floor(wrap(s,length)/length*points.length)]);
 const series=routeLine(sample,project,0,length,Math.max(64,Math.min(points.length,380)));
 const closed=series.d+'Z';
 const practice=el('mapPractice'),rivals=el('mapRivals');
 set(svg,{viewBox:'0 0 220 154','aria-label':'赛道地图，白色箭头标示车辆方向，琥珀色标示行驶进度'+
  (forks.some(e=>!e.deadEnd)?'，青色捷径':'')+(forks.some(e=>e.deadEnd)?'，红叉表示尽头':'')});

 const prefix=svg.id||'routeMap';
 const fadeId=prefix+'-relief-fade',maskId=prefix+'-relief-mask';
 const defs=node('defs'),shade=node('radialGradient',{id:fadeId,cx:'.50',cy:'.48',r:'.51'},defs);
 for(const [offset,opacity] of [[0,1],[.61,1],[.84,.63],[1,0]]){
  node('stop',{offset,'stop-color':'#fff','stop-opacity':opacity},shade);
 }
 const mask=node('mask',{id:maskId,x:0,y:0,width:WIDTH,height:HEIGHT,maskUnits:'userSpaceOnUse','mask-type':'alpha'},defs);
 node('rect',{width:WIDTH,height:HEIGHT,fill:'url(#'+fadeId+')'},mask);
 const tile=node('g',{'aria-hidden':'true'});
 const contours=node('g',{fill:'none',stroke:'#8297a5',mask:'url(#'+maskId+')',...rounded},tile);
 const relief=[node('path',{'data-map':'relief','stroke-opacity':'.35','stroke-width':'.66'},contours),
  node('path',{'stroke-opacity':'.23','stroke-width':'.49'},contours)];
 let surveyContours,surveyProjection;
 function enlarge(active){
  for(const {badge} of forkInk)set(badge,active?show:hide);
  if(typeof track.groundY!=='function')return;
  if(active&&!surveyContours){
   surveyContours=relief.map((_,index)=>node('path',{'stroke-opacity':index?'.25':'.4','stroke-width':index?'.35':'.46'},contours));
  }
  if(!surveyContours)return;
  if(active&&surveyProjection!==projection){
   drawRelief(surveyContours,(x,z)=>track.groundY(x,z),projection.groundAt,3);
   surveyProjection=projection;
  }
  relief.forEach(path=>set(path,active?hide:show));
  surveyContours.forEach(path=>set(path,active?show:hide));
 }
 const scaleBar=node('g',{transform:'translate(22 140)',fill:'#bec9cf',opacity:'.86'},tile);
 const ruler=node('path',{fill:'none',stroke:'#9baab5','stroke-width':'.8'},scaleBar);
 const unitLabel=node('text',{y:1,'font-size':'8.7','font-family':'inherit',
  'font-feature-settings':'"tnum"','letter-spacing':'.25'},scaleBar);
 layer(defs,back);
 layer(tile,back);
 function calibrate(){
  const basis=projection,{scale,groundAt}=basis;
  const meters=10**Math.floor(Math.log10(26/scale));
  const amount=[1,2,5,10].find(n=>n*meters*scale>=20)*meters;
  const bar=amount*scale;
  ruler.setAttribute('d','M0 -3V0H'+bar.toFixed(2)+'v-3');
  unitLabel.setAttribute('x',(bar+6).toFixed(2));
  unitLabel.textContent=amount+' m';
  if(typeof track.groundY!=='function')return;
  relief.forEach(n=>n.setAttribute('d',''));
  const render=()=>{
   if(basis===projection)drawRelief(relief,(x,z)=>track.groundY(x,z),groundAt);
  };
  if(typeof requestIdleCallback==='function')requestIdleCallback(render,{timeout:750});
  else render();
 }
 calibrate();
 set(back,{d:closed,fill:'none',stroke:'#080d12','stroke-width':'8.0','stroke-opacity':'.94',...rounded});
 const verge=node('path',{d:closed,fill:'none',stroke:'#56636b','stroke-width':'5.1','stroke-opacity':'.73',...rounded});
 layer(verge,line);
 set(line,{d:closed,fill:'none',stroke:WHITE,'stroke-width':'3.15','stroke-opacity':'.90',...rounded});
 const badgeAvoid=forks.length?points.filter((_,i)=>i%4===0).map(project):null;
 const forkInk=forks.map((e,i)=>{
  const {id,road,length,start,end,deadEnd,colour}=e;
  // Cap the segment in both metres and map units. On the compact Alpine
  // circuit an eight-metre interval spans more than a whole SVG pixel.
  const count=Math.ceil(length*Math.max(1/8,lap.scale));
  const route=routeLine(road.sample,project,0,length,count);
  const group=node('g',{'data-map':'branch','data-branch':id,fill:'none',...rounded});
  layer(group,practice??gates);
  node('path',{d:route.d,stroke:INK,'stroke-width':5.4},group);
  node('path',{d:route.d,stroke:colour,'stroke-width':2.9},group);
  if(deadEnd){
   const cap=node('g',{transform:'translate('+pair(project(road.sample(length)))+')'},group);
   node('circle',{r:4.6,fill:INK},cap);
   node('path',{d:'M-2 -2L2 2M-2 2L2 -2',stroke:colour,'stroke-width':2},cap);
  }
  const trace=deadEnd?null:node('path',{d:route.d,stroke:AMBER,'stroke-width':3.15,
    'data-map':'branch-progress',pathLength:1000,...hide},group);
  const centre=project(road.sample(length*.5)),label=insetMarker(centre,WIDTH*.5,HEIGHT*.48,15,badgeAvoid);
  const badge=node('g',hide,group);
  node('path',{d:'M'+pair(centre)+'L'+pair(label),stroke:colour,'stroke-width':1},badge);
  node('circle',{cx:label[0],cy:label[1],r:5.7,fill:INK,stroke:colour,'stroke-width':1},badge);
  node('text',{x:label[0],y:label[1]+3,fill:colour,'font-size':9,'text-anchor':'middle'},badge).textContent=i+1;
  return {id,group,trace,road,route,badge,extent:0,from:Math.round(series.portion(start)*1000),
   to:deadEnd?null:Math.round(series.portion(end)*1000)};
 });
 // Cut the bypassed section out of the main road's amber trace. Never
 // highlight both choices after a rejoin, or award a spur any lap progress.
 function traceForks(pose,s,finished){
  let change=false;
  for(const f of forkInk){
   if(!f.trace)continue;
   const {road}=f;
   let extent=f.extent;
   if(pose?.branchId===f.id)extent=Math.round(f.route.portion(pose.branchS)*1000);
   else if(extent)extent=finished||s>=road.end-(road.mouths?.[1]?.d??0)?1000:0;
   if(extent===f.extent)continue;
   change=true;f.extent=extent;
   set(f.trace,extent?{'stroke-dasharray':extent+' 1000',...show}:hide);
  }
  if(change)drawnProgress=-1;
 }
 function progressDashes(extent){
  let at=0,dashes='';
  for(const f of forkInk){
   if(!f.extent||f.from>=extent)continue;
   dashes+=(f.from-at)+' '+(f.to-f.from)+' ';
   at=f.to;
  }
  return dashes+Math.max(0,extent-at)+' 1000';
 }
 const progress=node('path',{'data-map':'progress',d:closed,fill:'none',stroke:AMBER,'stroke-width':'3.3',
  pathLength:'1000','stroke-dasharray':'0 1000',...rounded,...hide});
 layer(progress,practice??gates);
 const sectorInk=node('path',{'data-map':'section-progress',fill:'none',stroke:AMBER,'stroke-width':'3.25',
  pathLength:'1000','stroke-dasharray':'0 1000',...rounded,...hide});
 layer(sectorInk,gates);
 if(practice){
  practice.removeAttribute?.('hidden');
  set(practice,{fill:'none',stroke:WHITE,'stroke-width':'3.15',...rounded,...hide});
 }

 const checkpointMeters=(track.checkpoints??[]).filter(s=>Number.isFinite(s)&&s>=0&&s<length);
 const gateNodes=checkpointMeters.map((s,i)=>{
  const pos=pair(project(sample(s)));
  const heading=sample(s).yaw;
  const group=node('g',{'data-map':'checkpoint','data-index':i,transform:'translate('+pos+') rotate('+
    (Number.isFinite(heading)?turn(heading).toFixed(1):'0')+')'},gates);
  const stripe=node('path',{d:'M-4.6 0H4.6',stroke:'#161e24','stroke-width':'3.0',...rounded},group);
  const core=node('path',{d:'M-3.6 0H3.6',stroke:'#b9c2c7','stroke-width':'1.25',...rounded},group);
  return {group,stripe,core,pos};
 });
 const target=node('g',{'data-map':'next-checkpoint',...hide},gates);
 node('circle',{r:'7.5',fill:INK,'fill-opacity':'.90',stroke:AMBER,'stroke-opacity':'.37','stroke-width':'.8'},target);
 node('circle',{r:'4.65',fill:AMBER,'stroke':'#211913','stroke-width':'1'},target);
 node('circle',{r:'1.53',fill:'#ffecce'},target);
 const flag=node('g',{'data-map':'finish'},gates);
 const finishTarget=node('circle',{r:'4.6',fill:INK,stroke:AMBER,'stroke-width':'1.35',...hide},flag);
 const tether=node('path',{fill:'none',stroke:'#d1d8de','stroke-opacity':'.79','stroke-width':'.85',...rounded},flag);
 const field=node('g',{},flag);
 node('path',{d:'M0 1V-16',fill:'none',stroke:INK,'stroke-width':'3.2',...rounded},field);
 node('path',{d:'M0 1V-16',fill:'none',stroke:WHITE,'stroke-width':'1.1',...rounded},field);
 const cloth='M0 -16H12V-7H0Z';
 node('path',{d:cloth,fill:WHITE,stroke:INK,'stroke-width':'1.2','stroke-linejoin':'round'},field);
 node('path',{d:'M0 -16h3v3H0ZM6 -16h3v3H6ZM3 -13h3v3H3ZM9 -13h3v3H9ZM0 -10h3v3H0ZM6 -10h3v3H6Z',fill:'#192027'},field);
 function placeFlag(s){
  const [x,y]=project(sample(s));
  const side=x<WIDTH*.5?-1:1;
  const px=clamp(x+side*10,16,WIDTH-16)-x;
  const py=clamp(y+(y>HEIGHT*.61?5:-5),19,HEIGHT-16)-y;
  flag.setAttribute('transform','translate('+pair([x,y])+')');
  tether.setAttribute('d','M0 0L'+pair([px,py]));
  field.setAttribute('transform','translate('+pair([px,py])+') scale('+side+' 1)');
 }
 placeFlag(0);
 const sectionStart=node('g',{'data-map':'section-start',...hide},gates);
 node('path',{d:'M-4.2 0H4.2',stroke:INK,'stroke-width':'4.8',...rounded},sectionStart);
 node('path',{d:'M-4.2 0H4.2',stroke:AMBER,'stroke-width':'1.9',...rounded},sectionStart);
 const opponents=rivals?Array.from({length:3},()=>node('circle',{
  r:'3.35',fill:'#bac6ce',stroke:INK,'stroke-width':'1.6',...hide
 },rivals)):[];
 pin.textContent='';
 node('path',{d:'M0 -9.6 6.2 6.0 0 3.5-6.2 6.0Z',fill:WHITE,stroke:INK,'stroke-width':'2.4',
  'stroke-linejoin':'round','paint-order':'stroke fill'},pin);
 node('path',{d:'M0 -3.85 1.78 1.8 0 1.13-1.78 1.8Z',fill:AMBER},pin);

 let locator;
 function inspect(s,branchId){
  if(!Number.isFinite(s)){
   if(locator)set(locator,hide);
   return;
  }
  if(!locator){
   locator=node('g',{'aria-hidden':'true','data-map':'survey-cursor'},svg);
   node('circle',{r:7.2,fill:'none',stroke:INK,'stroke-width':2.6},locator);
   node('circle',{r:7.2,fill:'none',stroke:WHITE,'stroke-width':1.3},locator);
   node('circle',{r:2.7,fill:AMBER,stroke:INK,'stroke-width':1.1},locator);
  }
  const road=track.branchById?.get(branchId)??track;
  set(locator,{transform:'translate('+pair(project(road.sample(s)))+')',...show});
 }
 let nextMark=-1,section=null,training=null,drawnProgress=-1,lastPin='';
 const opponentPositions=[];
 // Fit a single-corner exercise plus its approach and run-out. Reframe
 // only on event changes. Pin, flag, survey cursor, contours and scale use
 // the exact same transform, including sections crossing station zero.
 let framing='',markedProjection=lap;
 function frame(part){
  const start=part?.start,end=part?.end;
  const focus=Number.isFinite(start)&&end>start&&end-start<length*.6;
  const key=focus?start+':'+end:'';
  for(const fork of forkInk){
   set(fork.group,focus?hide:show);
   if(fork.trace)set(fork.trace,hide);
   fork.extent=0;
  }
  drawnProgress=-1;
  if(framing===key)return;
  framing=key;
  let road=closed;
  if(focus){
   const margin=Math.min(44,(end-start)*.17);
   const a=start-margin,b=end+margin;
   projection=mapProjection(Array.from({length:129},(_,i)=>sample(a+(b-a)*i/128)));
   road=routeLine(sample,project,a,b,128).d;
  }else projection=lap;
  for(const layer of [back,verge,line])layer.setAttribute('d',road);
  calibrate();
  lastPin='';
 }
 function mark(next,window=null){
  const start=window?.start,end=window?.end;
  const active=Number.isFinite(start)&&Number.isFinite(end)&&end>start;
  const changed=projection!==markedProjection||
   (active?section?.start!==start||section?.end!==end:section!==null);
  if(next===nextMark&&!changed)return;
  nextMark=next;
  markedProjection=projection;
  if(changed){
   section=active?{start,end}:null;
   training=section?routeLine(sample,project,start,end,64):null;
   if(practice)set(practice,training?{d:training.d,...show}:hide);
   if(training){
    set(progress,hide);
    set(sectorInk,{d:training.d,...hide});
    const p=sample(start),angle=Number.isFinite(p.yaw)?turn(p.yaw).toFixed(1):'0';
    set(sectionStart,{transform:'translate('+pair(project(p))+') rotate('+angle+')',...show});
   }else{
    set(sectorInk,hide);set(sectionStart,hide);
   }
   placeFlag(section?.end??0);
   drawnProgress=-1;
  }
  set(line,{'stroke-opacity':training?'.33':'.90'});
  set(verge,{'stroke-opacity':training?'.40':'.73'});
  for(const [i,{group,stripe,core}] of gateNodes.entries()){
   set(group,training||i===next?hide:show);
   set(stripe,{'stroke-opacity':i<next?'.78':'1'});
   set(core,{stroke:i<next?'#788992':'#d4d9dc'});
  }
  const gate=gateNodes[next];
  set(target,gate&&!training?{transform:'translate('+gate.pos+')',...show}:hide);
  set(finishTarget,training||!gate?show:hide);
  set(field,{opacity:!training&&gate?'.86':'1'});
 }
 mark(0,null);

 return {
  mark,frame,inspect,enlarge,
  draw(s,heading,standings,pose){
   if(Number.isFinite(s)){
    const branch=pose?.branchId&&track.branchById?.get(pose.branchId);
    const p=branch?branch.sample(pose.branchS):sample(s);
    const actual=forkInk.length&&Number.isFinite(pose?.x)&&Number.isFinite(pose.z)?pose:p;
    let yaw=Number.isFinite(heading)?heading:p.yaw;
    if(!Number.isFinite(yaw)){
     const q=sample(s+Math.max(.5,length/points.length));
     yaw=Math.atan2(q.x-p.x,q.z-p.z);
    }
    const transform='translate('+pair(project(actual))+') rotate('+turn(yaw).toFixed(1)+')';
    if(lastPin!==transform){lastPin=transform;pin.setAttribute('transform',transform);}
    const passed=wrap(s,length);
    let portion,stroke;
    if(training){
     const traveled=wrap(s-section.start,length);
     const outside=traveled-(section.end-section.start);
     portion=training.portion(section.start+(outside>length-traveled?0:traveled));
     stroke=sectorInk;
    }else{
     const atStart=passed>length*.91&&nextMark===0;
     const finished=nextMark>=gateNodes.length&&passed<length*.055&&gateNodes.length>0;
     if(forkInk.length)traceForks(pose,passed,finished);
     portion=finished?1:atStart?0:series.portion(passed);
     stroke=progress;
    }
    const extent=Math.round(portion*1000);
    if(drawnProgress!==extent){
     drawnProgress=extent;
     set(stroke,extent?{'stroke-dasharray':training||!forkInk.length?extent+' 1000':progressDashes(extent),...show}:hide);
    }
   }
   let index=0;
   if(Array.isArray(standings))for(const standing of standings){
    if(index>=opponents.length)break;
    const station=standing?.s??standing?.progress;
    if(standing?.id==='player'||!Number.isFinite(station))continue;
    const remote=standing.branchId&&track.branchById?.get(standing.branchId);
    const pos=Number.isFinite(standing.x)&&Number.isFinite(standing.z)?standing:
     remote?remote.sample(standing.branchS):sample(station);
    const [x,y]=project(pos),spot=pair([x,y]);
    if(opponentPositions[index]!==spot){
     set(opponents[index],{cx:x.toFixed(2),cy:y.toFixed(2),...show});
     opponentPositions[index]=spot;
    }
    index++;
   }
   for(;index<opponents.length;index++)if(opponentPositions[index]){
    set(opponents[index],hide);opponentPositions[index]=null;
   }
  },
 };
}
