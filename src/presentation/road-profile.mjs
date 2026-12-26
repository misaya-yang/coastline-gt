// A section is unwrapped in road metres. A training corner can cross the lap seam.
// Sample the same centre line used by the wheels. No geographic altitude datum
// is assumed: the vertical axis is relative to the low point of this section.
const width=440;
export function measureSection(sample,start,end){
  const length=end-start;
  const count=Math.min(1024,Math.max(80,Math.ceil(length/4)));
  const heights=Array.from({length:count+1},(_,i)=>sample(start+length*i/count).y);
  const low=Math.min(...heights),high=Math.max(...heights),rise=high-low;
  const y=h=>64-56*(h-low)/Math.max(1,rise);
  const trace=heights.map((h,i)=>(i?'L':'M')+(width*i/count).toFixed(2)+' '+y(h).toFixed(2)).join('');
  function at(fraction){
    const s=start+fraction*length;
    const h=sample(s).y;
    const before=Math.max(start,s-5),after=Math.min(end,s+5);
    const grade=(sample(after).y-sample(before).y)*100/(after-before);
    return {s,relative:h-low,grade,x:fraction*width,y:y(h)};
  }
  return {length,trace,rise,at};
}

export function createRoadBook(track,el,map,title){
  const book=el('roadBook'),range=el('roadCursor'),svg=el('routeMap');
  if(!book||!range||!map.inspect||!track.sample)return ()=>{};
  let section,from,to,road;
  const text=(id,value)=>{el(id).textContent=value};
  function locate(browse){
    const fraction=Number(range.value)/1000;
    const point=section.at(fraction);
    el('profilePoint').setAttribute('transform','translate('+point.x.toFixed(2)+' '+point.y.toFixed(2)+')');
    el('profileStem').setAttribute('transform','translate('+point.x.toFixed(2)+' 0)');
    map.inspect(browse?point.s:null,road.id);
    const distance=Math.round(section.length*fraction)+' m';
    const grade=(point.grade>=.05?'+':'')+(Math.abs(point.grade)<.05?'0.0':point.grade.toFixed(1))+'%';
    text('profileLocation',distance);
    text('profileGrade',grade);
    range.setAttribute('aria-valuetext',distance+'，坡度 '+grade);
  }
  range.addEventListener('input',()=>locate(true));
  return (mode,data)=>{
    const visible=mode==='paused'||mode==='finished';
    if(!visible){
      if(!book.hidden){
        map.inspect(null);
        map.enlarge(false);
        el('mapMount').appendChild(svg);
        book.hidden=true;
      }
      return;
    }
    const part=data.practice;
    // The cursor follows the road the driver is actually on. An uphill
    // shortcut and the main loop can have opposite grades at the same rank.
    const occupied=(!part&&track.branchById?.get(data.branchId))||track;
    const start=part?.start??0,end=part?.end??occupied.length;
    if(!(end>start))return;
    if(start!==from||end!==to||road!==occupied){
      road=occupied;
      section=measureSection(s=>road.sample(s),start,end);
      from=start;to=end;
      el('profileLine').setAttribute('d',section.trace);
      el('profileArea').setAttribute('d',section.trace+'L440 72H0Z');
      const stations=part||road!==track?[]:track.checkpoints;
      el('profileGates').setAttribute('d',(stations??[]).map(s=>'M'+(width*s/track.length).toFixed(1)+' 3V72').join(''));
    }
    if(book.hidden){
      el('surveyMount').appendChild(svg);
      map.enlarge(true);
    }
    book.hidden=false;
    const legend=el('surveyJunctions');
    if(legend){
      legend.hidden=!!part||!track.branches?.length;
      if(!legend.hidden)for(const row of legend.children)row.setAttribute('aria-current',String(row.getAttribute('data-branch')===road.id));
    }
    text('surveyTitle',part?.name??(road!==track?road.name+(road.deadEnd?' · 折返':' · 捷径'):title+(track.branches?.length?' · 主路':'')));
    text('surveyLength',section.length<1000?Math.round(section.length)+' m':(section.length/1000).toFixed(2)+' km');
    text('profileRange',section.rise.toFixed(1)+' m');
    map.mark(data.checkpoint??0,part);
    map.draw(data.s,data.yaw,data.raceMode==='rivals'?data.standings:null,data);
    const station=road!==track?data.branchS:Number.isFinite(data.s)?data.s:0;
    const distance=((station-start)%track.length+track.length)%track.length;
    const leadIn=distance>section.length&&track.length-distance<distance-section.length;
    const t=mode==='finished'?1:leadIn?0:Math.min(1,distance/section.length);
    range.value=String(Math.round(1000*t));
    locate(false);
  };
}

// The old pass label said "downhill" all the way back up the mountain.
// Sample the occupied centreline, even where two roads share race progress.
// As on the pause graph, span the five metres either side of the cursor.
export function mountainReadout(track){
  let lastRoad,lastMetre=-1,reading;
  return pose=>{
    const road=track.branchById?.get(pose.branchId)??track;
    const metre=Math.round((road===track?pose.s:pose.branchS)??0);
    if(road===lastRoad&&metre===lastMetre)return reading;
    lastRoad=road;lastMetre=metre;
    const a=road===track?metre-5:Math.max(0,metre-5);
    const b=road===track?metre+5:Math.min(road.length,metre+5);
    const grade=(road.sample(b).y-road.sample(a).y)*100/(b-a);
    const percent=Math.abs(grade).toFixed(1)+'%';
    reading={grade,height:Math.round(road.sample(metre).y),
      label:grade>.35?'上坡 '+percent:grade<-.35?'下坡 '+percent:'缓坡 '+percent};
    return reading;
  };
}
