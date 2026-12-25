import assert from 'node:assert/strict';
import {economyClock} from '../../../src/render/targets.mjs';

// M4 Max: rAF timestamps landed approximately 0.8 ms early after 20 s.
// The old scheduler would cross the same boundary repeatedly at ±0.1 ms.
for(const hz of [60,90,120]){
 for(const ppm of [-1000,-42,42,1000]){
  const clock=economyClock(),refresh=1000/hz*(1+ppm/1e6);
  let last=-1,n=0;
  for(let i=0;i<180*hz;i++){
   const now=Math.round((411.35+i*refresh)*10)/10;
   if(!clock.due(now))continue;
   if(last>=0)assert.equal(i-last,hz/30,'cadence slips at '+now+' ms, '+hz+' Hz, '+ppm+' ppm');
   last=i;n++;
  }
  assert.equal(n,180*30);
 }
}
// Non-integral refresh ratios must not lock to the nearest whole divisor.
for(const hz of [50,75,100,144,165]){
 const clock=economyClock();let n=0;
 for(let i=0;i<120*hz;i++)if(clock.due(i*1000/hz))n++;
 assert.ok(Math.abs(n-3600)<=1,'non-integral rate '+hz+' '+n);
}
console.log('Stable 30 Hz cadence under quantized callback timestamps and fractional display rates');
