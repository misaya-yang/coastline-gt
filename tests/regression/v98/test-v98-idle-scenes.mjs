import assert from 'node:assert/strict';
import {wantsSceneTick} from '../../../assets/lighting/launch-frame.mjs';
const count=mode=>{let ticks=0,last=0;for(let frame=1;frame<=600;frame++){const now=frame*1000/60;if(wantsSceneTick(mode,now,last)){last=now;ticks++;}}return ticks;};
assert.equal(count('drive'),600);assert.equal(count('menu'),40);assert.equal(count('paused'),30);
assert(wantsSceneTick('menu',101,100,true),'first calibrated render bypasses idle pacing');
console.log('PASS: 600 displayed frames -> 40 menu, 30 paused, 600 active simulation ticks; initial render is never delayed.');
