// The scale is marked in absolute thousands of crank revolutions per minute.
// Only the lit sector and the pointer move. Rebuild the face if the car changes.
const start = -106, sweep = 212;
const x = 132, y = 130;
const ns = 'http://www.w3.org/2000/svg';
const polar = (a, r) => {
  const t = a * Math.PI / 180;
  return [(x + Math.sin(t) * r).toFixed(2), (y - Math.cos(t) * r).toFixed(2)];
};
function arc(from, to, r) {
  return 'M'+polar(from,r).join(' ')+' A'+r+' '+r+' 0 '+(to-from>180?1:0)+' 1 '+polar(to,r).join(' ');
}
export function scaleFor(redline) {
  const limit = Math.ceil((redline + 600) / 1000) * 1000;
  const angle = rpm => start + sweep * Math.max(0, Math.min(1, rpm / limit));
  return {limit, angle, red:angle(redline)};
}

export function createRevCounter(el) {
  const face = el('tach'), pointer = el('analogNeedle'), fill = el('revFill');
  const gauge = el('revCounter');
  let scale, previous, previousReading = -1, warning;
  function mark(tag, attributes, text = '') {
    const item = document.createElementNS(ns,tag);
    for (const [name,value] of Object.entries(attributes)) item.setAttribute(name,value);
    if (text) item.textContent = text;
    face.append(item);
  }
  function graduate(redline) {
    scale = scaleFor(redline);
    const {red, limit, angle} = scale;
    face.textContent = '';
    const track = arc(start, start+sweep, 116);
    mark('path', {d:track, class:'rev-track'});
    mark('path', {d:arc(red,start+sweep,116), class:'rev-zone'});
    mark('path', {d:arc(start,red,123), class:'rev-hairline'});
    mark('path', {d:arc(red,start+sweep,123), class:'rev-hairline hot'});
    fill.setAttribute('d', track);
    for (let rpm=0; rpm<=limit; rpm+=200) {
      const major = rpm%1000===0, angleAt = angle(rpm);
      const a = polar(angleAt,110), b = polar(angleAt,major?100:106);
      const style = rpm>=redline?' hot':'';
      mark('path',{d:'M'+a.join(' ')+'L'+b.join(' '), class:(major?'rev-index':'rev-tick')+style});
      if (major) {
        const [tx,ty] = polar(angleAt,89);
        mark('text',{x:tx, y:ty, dy:'.35em',class:'rev-label'+style},String(rpm/1000));
      }
    }
    previous = redline;
    previousReading = -1;
  }
  return (rpm, redline) => {
    if (redline !== previous) graduate(redline);
    const value = Math.round(Math.min(scale.limit,Math.max(0,rpm))/5)*5;
    if (previousReading===value) return;
    previousReading = value;
    pointer.setAttribute('transform','rotate('+scale.angle(value).toFixed(2)+' '+x+' '+y+')');
    fill.setAttribute('stroke-dashoffset',(1000-value*1000/scale.limit).toFixed(2));
    const shift = value >= redline*.935;
    if (warning!==shift) {
      warning=shift;
      gauge.dataset.shift=shift?'up':'hold';
    }
  };
}
