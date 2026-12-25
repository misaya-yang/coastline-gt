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
  let section,from,to;
  const text=(id,value)=>{el(id).textContent=value};
  function locate(browse){
    const fraction=Number(range.value)/1000;
    const point=section.at(fraction);
    el('profilePoint').setAttribute('transform','translate('+point.x.toFixed(2)+' '+point.y.toFixed(2)+')');
    el('profileStem').setAttribute('transform','translate('+point.x.toFixed(2)+' 0)');
    map.inspect(browse?point.s:null);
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
    const start=part?.start??0,end=part?.end??track.length;
    if(!(end>start))return;
    if(start!==from||end!==to){
      section=measureSection(s=>track.sample(s),start,end);
      from=start;to=end;
      el('profileLine').setAttribute('d',section.trace);
      el('profileArea').setAttribute('d',section.trace+'L440 72H0Z');
      const stations=part?[]:track.checkpoints;
      el('profileGates').setAttribute('d',(stations??[]).map(s=>'M'+(width*s/track.length).toFixed(1)+' 3V72').join(''));
    }
    if(book.hidden){
      el('surveyMount').appendChild(svg);
      map.enlarge(true);
    }
    book.hidden=false;
    text('surveyTitle',part?.name??title);
    text('surveyLength',section.length<1000?Math.round(section.length)+' m':(section.length/1000).toFixed(2)+' km');
    text('profileRange',section.rise.toFixed(1)+' m');
    map.mark(data.checkpoint??0,part);
    map.draw(data.s,data.yaw,data.raceMode==='rivals'?data.standings:null);
    const station=Number.isFinite(data.s)?data.s:0;
    const distance=((station-start)%track.length+track.length)%track.length;
    const leadIn=distance>section.length&&track.length-distance<distance-section.length;
    const t=mode==='finished'?1:leadIn?0:Math.min(1,distance/section.length);
    range.value=String(Math.round(1000*t));
    locate(false);
  };
}
