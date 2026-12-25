import {CatmullRomCurve3,Vector3} from '../../vendor/three/build/three.module.js';
import {createTrack} from '../world/track.mjs';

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
  const range=(axis)=>[Math.min(...outlinePoints.map(p=>p[axis])),Math.max(...outlinePoints.map(p=>p[axis]))];
  const [x0,x1]=range('x'),[z0,z1]=range('z');
  const dX=x1-x0,dZ=z1-z0,rotate=dZ>dX*1.15,scale=Math.min(145/(rotate?dZ:dX),73/(rotate?dX:dZ));
  const project=({x,z})=>{
    const a=(x-(x0+x1)/2)*scale,b=(z-(z0+z1)/2)*scale;
    return rotate?[80+b,44-a]:[80+a,44+b];
  };
  const [low,high]=range('y'),rise=high-low;
  const outline=path(outlinePoints.map(project),.23)+'Z';
  const mini=path(outlinePoints.map(project),.65)+'Z';
  const profile=path(outlinePoints.map(({y},i)=>[i*220/240,44-(y-low)*39/Math.max(1,rise)]),.25);
  const result=Object.freeze({length:track.length,rise,outline,mini,profile,start:project(outlinePoints[0]),cps:track.checkpoints.map(s=>project(track.sample(s)))});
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
  const svg=element(doc,'svg',{viewBox:'0 0 160 88','aria-hidden':'true',focusable:'false'});
  svg.appendChild(element(doc,'path',{d:detail?art.outline:art.mini,class:'tour-trace'}));
  if(detail){
    for(const [cx,cy] of art.cps)svg.appendChild(element(doc,'circle',{cx:number(cx),cy:number(cy),r:1.42,class:'tour-control'}));
  }
  svg.appendChild(element(doc,'circle',{cx:number(art.start[0]),cy:number(art.start[1]),r:detail?2.25:2.75,class:'tour-origin'}));
  return svg;
}

export function elevationGlyph(doc,art){
  const svg=element(doc,'svg',{viewBox:'0 0 220 49','aria-hidden':'true',focusable:'false'});
  svg.appendChild(element(doc,'path',{d:'M0 5H220M0 25H220M0 45H220',class:'tour-datum'}));
  svg.appendChild(element(doc,'path',{d:art.profile+'V50H0Z',class:'tour-grade'}));
  return svg;
}
