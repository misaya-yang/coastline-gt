import {CatmullRomCurve3,Vector3} from '../../vendor/three/build/three.module.js';
import {createTrack} from '../world/track.mjs';
import {junctions,insetMarker} from '../../assets/track/junction-guide.mjs';

const cache=new Map();
const SVG='http://www.w3.org/2000/svg';
const number=n=>Math.round(n*10)/10;
const point=([x,y])=>number(x)+' '+number(y);

function simplify(points,tolerance){
  function reduce(from,to){
    const [x,y]=points[from],dx=points[to][0]-x,dy=points[to][1]-y;
    const size=dx*dx+dy*dy;
    let split=0,threshold=tolerance*tolerance;
    for(let i=from+1;i<to;i++){
      const a=points[i][0]-x,b=points[i][1]-y;
      const t=size?Math.min(1,Math.max(0,(a*dx+b*dy)/size)):0;
      const d=(a-t*dx)**2+(b-t*dy)**2;
      if(d>threshold){split=i;threshold=d;}
    }
    if(split){reduce(from,split);reduce(split,to);}
    else kept.push(points[to]);
  }
  const kept=[points[0]];
  reduce(0,points.length-1);
  return kept;
}

const path=(points,tolerance)=>simplify(points,tolerance).map((p,i)=>(i?'L':'M')+point(p)).join('');

// The same sampled centreline used for timing and tyre contact. Passing no
// scene makes this a survey query and skips every mesh and texture.
export function routeArt(circuitId,layout){
  const key=circuitId+':'+(layout??'classic');
  if(cache.has(key))return cache.get(key);
  const track=createTrack({CatmullRomCurve3,Vector3},null,{circuitId,layout});
  const outlinePoints=Array.from({length:241},(_,i)=>track.sample(track.length*i/240));
  const forks=junctions(track).map(({id,name,road,length,gain,deadEnd,colour,material,width,side,elevationChange,technique})=>{
    const count=Math.max(24,Math.ceil(length/12));
    // Horizontal coordinates in the elevation strip follow race order.
    // At both ends the shortcut must meet the same main-road station.
    const points=Array.from({length:count+1},(_,i)=>{
      const s=length*i/count;
      return {...road.sample(s),station:road.progressAt(s)};
    });
    return {id,name,points,deadEnd,colour,material,width,side,gain,elevationChange,technique};
  });
  const mapPoints=outlinePoints.concat(...forks.map(f=>f.points));
  const range=(axis,list=mapPoints)=>[Math.min(...list.map(p=>p[axis])),Math.max(...list.map(p=>p[axis]))];
  const [x0,x1]=range('x'),[z0,z1]=range('z');
  const dX=x1-x0,dZ=z1-z0,rotate=dZ>dX*1.15,scale=Math.min(145/(rotate?dZ:dX),73/(rotate?dX:dZ));
  const project=({x,z})=>{
    const a=(x-(x0+x1)/2)*scale,b=(z-(z0+z1)/2)*scale;
    return rotate?[80+b,44-a]:[80+a,44+b];
  };
  const [low,high]=range('y',outlinePoints),rise=high-low;
  const outline=path(outlinePoints.map(project),.23)+'Z';
  const mini=path(outlinePoints.map(project),.65)+'Z';
  const [bottom,top]=range('y');
  const grade=(s,y)=>[s*220/track.length,44-(y-bottom)*39/Math.max(1,top-bottom)];
  const profile=path(outlinePoints.map(({y},i)=>grade(track.length*i/240,y)),.25);
  const badgeAvoid=forks.length?mapPoints.map(project):null;
  const branches=forks.map(({points,...data})=>{
    const xy=points.map(project),[x,y]=xy.at(-1);
    // The marked terminus remains recognisable even on the small garage map.
    const cap=data.deadEnd?'M'+point([x-1.8,y-1.8])+'l3.6 3.6m0 -3.6l-3.6 3.6':'';
    const centre=xy[Math.floor(xy.length/2)];
    const profile=data.deadEnd?null:path(points.map(({y,station})=>grade(station,y)),.12);
    return Object.freeze({...data,trace:path(xy,.18)+cap,profile,centre,marker:insetMarker(centre,80,44,9.5,badgeAvoid)});
  });
  const width=(rotate?dZ:dX)*scale+13,height=(rotate?dX:dZ)*scale+13;
  // The nearest clear badge position can be outside the road's bounds,
  // especially in the western hook of the mesa. Keep the entire number.
  const w=Math.max(width*.5,...branches.map(b=>Math.abs(b.marker[0]-80)+5.5));
  const h=Math.max(height*.5,...branches.map(b=>Math.abs(b.marker[1]-44)+5.5));
  const bounds=[80-w,44-h,2*w,2*h].map(number).join(' ');
  const gravelFork=track.branches?.some(road=>/gravel/i.test(road.surface))??false;
  const result=Object.freeze({gravelFork,bounds,length:track.length,rise,outline,mini,branches:Object.freeze(branches),profile,start:project(outlinePoints[0]),cps:track.checkpoints.map(s=>project(track.sample(s)))});
  cache.set(key,result);
  return result;
}

export const formatDistance=metres=>(metres/1000).toFixed(2)+' km';

function element(doc,tag,attributes){
  const el=doc.createElementNS(SVG,tag);
  for(const [name,value] of Object.entries(attributes))el.setAttribute(name,value);
  return el;
}

export function routeGlyph(doc,art,{detail=false}={}){
  const svg=element(doc,'svg',{viewBox:detail&&art.branches.length?art.bounds:'0 0 160 88','aria-hidden':'true',focusable:'false'});
  svg.appendChild(element(doc,'path',{d:detail?art.outline:art.mini,class:'tour-trace',...(art.branches.length?{style:'stroke:#f3f5f4'}:{})}));
  for(const b of art.branches){
    svg.appendChild(element(doc,'path',{d:b.trace,fill:'none',stroke:b.colour,'stroke-width':detail?1.7:2.35,
      'data-branch':b.id,'stroke-linecap':'round','stroke-linejoin':'round'}));
  }
  if(detail){
    for(const [i,b] of art.branches.entries()){
      const [x,y]=b.marker;
      svg.appendChild(element(doc,'path',{d:'M'+point(b.centre)+'L'+point([x,y]),stroke:b.colour,'stroke-width':.8}));
      svg.appendChild(element(doc,'circle',{cx:number(x),cy:number(y),r:4.8,fill:'#122427',stroke:b.colour,'stroke-width':.8}));
      const label=element(doc,'text',{x:number(x),y:number(y+2.5),fill:b.colour,'font-size':7.3,'font-weight':700,'text-anchor':'middle'});
      label.textContent=i+1;svg.appendChild(label);
    }
    for(const [cx,cy] of art.cps)svg.appendChild(element(doc,'circle',{cx:number(cx),cy:number(cy),r:1.42,class:'tour-control'}));
  }
  svg.appendChild(element(doc,'circle',{cx:number(art.start[0]),cy:number(art.start[1]),r:detail?2.25:2.75,class:'tour-origin'}));
  return svg;
}

export function elevationGlyph(doc,art){
  const svg=element(doc,'svg',{viewBox:'0 0 220 49','aria-hidden':'true',focusable:'false'});
  svg.appendChild(element(doc,'path',{d:'M0 5H220M0 25H220M0 45H220',class:'tour-datum'}));
  svg.appendChild(element(doc,'path',{d:art.profile+'V50H0Z',class:'tour-grade'}));
  for(const b of art.branches)if(b.profile){
    svg.appendChild(element(doc,'path',{d:b.profile,fill:'none',stroke:b.colour,'stroke-width':2.2,
      'stroke-linecap':'round','stroke-linejoin':'round','data-branch':b.id}));
  }
  return svg;
}

// Both the setup sheet and pause map describe the actual roads in lap order.
// A width and a surface are more useful here than an invented time benefit.
export function branchLegend(doc,host,entries,showGrade=false){
  if(!host)return;
  host.textContent='';
  host.hidden=!entries.length;
  for(const [i,e] of entries.entries()){
    const row=doc.createElement('div'),title=doc.createElement('strong'),surface=doc.createElement('span'),value=doc.createElement('b');
    row.setAttribute('data-branch',e.id);
    row.setAttribute('style','--branch-ink:'+e.colour);
    title.textContent=(i+1)+(e.side>0?' ↖ ':' ↗ ')+e.name;
    const delta=e.elevationChange;
    const note=showGrade&&delta?(delta<0?'净降 ':'净升 ')+Math.abs(delta)+' m':e.technique;
    surface.textContent=e.material+' · '+e.width.toFixed(1)+' m 宽'+(note?' · '+note:'');
    value.textContent=e.deadEnd?'不通 · 折返':e.gain;
    row.append(title,surface,value);host.appendChild(row);
  }
}
