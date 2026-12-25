import assert from 'node:assert/strict';
import {createPhoneLandscape} from '../../../src/presentation/phone-landscape.mjs';

// Model OS capabilities, not rendering. Browser interaction and real gameplay
// are separately covered by tests/browser/phone-grid.mjs.
function fixture({touch=true,api=false,reject=false}={}){
  const win=Object.assign(new EventTarget(),{innerWidth:390,innerHeight:844});
  const doc={};class Element extends EventTarget{
    dataset={};open=false;focus(){doc.activeElement=this;}
    showModal(){this.open=true;}close(){this.open=false;}hasAttribute(k){return k==='open'&&this.open;}
  }
  const nodes=Object.fromEntries(['phoneGrid','phoneGridTitle','phoneGridHint','phoneGridGo','phoneGridBack',
    'phoneGridAuto','hud'].map(k=>[k,new Element()]));
  doc.getElementById=id=>nodes[id];doc.documentElement=new Element();
  let starts=0,pauses=0,locks=0,unlocks=0,exits=0,driving=false;
  if(api){
    doc.fullscreenEnabled=true;
    doc.documentElement.requestFullscreen=async()=>{doc.fullscreenElement=doc.documentElement;};
    doc.exitFullscreen=async()=>{exits++;doc.fullscreenElement=null;};
    win.screen={orientation:Object.assign(new EventTarget(),{
      lock:async type=>{assert.equal(type,'landscape');locks++;if(reject)throw Error('Denied by OS');},
      unlock:()=>{unlocks++;}
    })};
  }
  const start=()=>{starts++;driving=true;};
  const grid=createPhoneLandscape({window:win,document:doc,coarse:touch,driving:()=>driving,
    onPortrait(){pauses++;driving=false;grid.gate(start,true);}});
  return {win,doc,grid,nodes,start,counts:()=>[starts,pauses,locks,unlocks,exits],
    click:id=>nodes[id].dispatchEvent(new Event('click')),
    size(w,h){win.innerWidth=w;win.innerHeight=h;win.dispatchEvent(new Event('resize'));}};
}
const next=()=>new Promise(resolve=>setTimeout(resolve,0));
{
  const f=fixture({touch:false});assert.equal(f.grid.gate(f.start),false);
  assert.equal(f.nodes.phoneGrid.open,false,'portrait desktop must still drive');
}
{
  const f=fixture();assert.equal(f.grid.gate(f.start),true);assert.equal(f.nodes.phoneGridAuto.hidden,true);
  f.click('phoneGridGo');assert.equal(f.counts()[0],0);
  f.click('phoneGridBack');f.size(844,390);assert.equal(f.nodes.phoneGrid.open,false);assert.equal(f.counts()[0],0);
  assert.equal(f.grid.gate(f.start),false);f.start();f.size(390,844);f.size(390,790);
  assert.equal(f.counts()[1],1);assert.equal(f.nodes.phoneGrid.open,true);assert.equal(f.nodes.phoneGridGo.hidden,true);
  f.size(844,390);assert.equal(f.counts()[0],1);assert.equal(f.nodes.phoneGridGo.textContent,'继续驾驶');
  f.click('phoneGridGo');f.click('phoneGridGo');assert.equal(f.counts()[0],2,'only one explicit resume accepted');
}
for(const reject of [false,true]){
  const f=fixture({api:true,reject});f.grid.gate(f.start);assert.equal(f.nodes.phoneGridAuto.hidden,false);
  f.click('phoneGridAuto');await next();assert.equal(f.counts()[2],1);
  if(reject){assert.equal(f.nodes.phoneGridAuto.hidden,true);assert.equal(f.doc.fullscreenElement,null);}
  f.size(844,390);f.click('phoneGridGo');assert.equal(f.counts()[0],1);f.grid.leave();
  assert.deepEqual(f.counts().slice(2),[1,reject?0:1,1]);
}
{
  const f=fixture({api:true});let enter;
  f.doc.documentElement.requestFullscreen=()=>new Promise(r=>{enter=()=>{f.doc.fullscreenElement=f.doc.documentElement;r();};});
  f.grid.gate(f.start);f.click('phoneGridAuto');f.click('phoneGridBack');enter();await next();
  assert.deepEqual(f.counts(),[0,0,0,0,1],'a late permission cannot lock or launch after cancellation');
}
console.log('Portrait lobby / deferred launch / interruption / manual resume / native-lock success, denial and cancellation / desktop controls passed.');
