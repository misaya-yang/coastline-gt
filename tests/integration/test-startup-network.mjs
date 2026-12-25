import assert from 'node:assert/strict';
import { fetch930Body } from '../../assets/cars/930/loader.mjs';
import { fetchVehicleBytes } from '../../assets/cars/geometry-stream.mjs';
// Production byte-stream loader, deterministic clock. No WAN or wall-clock speed claims.
const mt=()=>new Promise(resolve=>setImmediate(resolve));
const clock=()=>({at:0,next:1,tasks:new Map(),setTimeout(fn,ms){const k=this.next++;this.tasks.set(k,[this.at+ms,fn]);return k;},clearTimeout(k){this.tasks.delete(k);},async tick(ms){
 const end=this.at+ms;for(;;){const due=[...this.tasks.entries()].sort((a,b)=>a[1][0]-b[1][0])[0];if(!due||due[1][0]>end)break;this.at=due[1][0];this.tasks.delete(due[0]);due[1][1]();await mt();}this.at=end;await mt();
}});
async function verifyTransfer(fetchBytes){
function mock(opts={}){
 const timer=clock();let stream,signal;
 const fetchFn=async(url,o)=>{signal=o.signal;const body=new ReadableStream({start(c){stream=c;}});signal.addEventListener('abort',()=>stream.error(new Error('aborted')));return {ok:true,body};};
 const request=fetchBytes('simulated',{fetchFn,idleMs:8000,totalMs:90000,clock:timer,...opts});
 return {timer,request,aborted:()=>signal.aborted,write:v=>stream.enqueue(Uint8Array.from(v)),end:()=>stream.close()};
}
{
 const m=mock();await mt();for(let i=0;i<5;i++){await m.timer.tick(6000);m.write([i,31]);await mt();}m.end();
 assert.deepEqual([...await m.request],[0,31,1,31,2,31,3,31,4,31]);assert.equal(m.aborted(),false);assert.equal(m.timer.tasks.size,0);
}
{
 const m=mock();const check=assert.rejects(m.request,/stalled/);await mt();m.write([1]);await mt();await m.timer.tick(8001);await check;assert.ok(m.aborted());assert.equal(m.timer.tasks.size,0);
}
{
 const m=mock({totalMs:17000});const check=assert.rejects(m.request,/total download/);await mt();for(let i=0;i<2;i++){await m.timer.tick(6000);m.write([i]);await mt();}await m.timer.tick(5001);await check;assert.ok(m.aborted());assert.equal(m.timer.tasks.size,0);
}
{
 const m=mock({maxBytes:4});const check=assert.rejects(m.request,/oversized/);await mt();m.write([1,2,3,4,5]);await check;assert.ok(m.aborted());assert.equal(m.timer.tasks.size,0);
}
{
 const timer=clock();const res=await fetchBytes('simulated',{fetchFn:async()=>({ok:true,arrayBuffer:async()=>Uint8Array.of(11,13).buffer}),clock:timer});assert.deepEqual([...res],[11,13]);assert.equal(timer.tasks.size,0);
 await assert.rejects(fetchBytes('simulated',{fetchFn:async()=>({ok:false,status:404}),clock:timer}),/HTTP 404/);assert.equal(timer.tasks.size,0);
}
}
for (const [name, fetchBytes] of [['930',fetch930Body],['fleet',fetchVehicleBytes]]) {
  await verifyTransfer(fetchBytes);
  console.log(name+' transport: progress, idle & hard deadlines, cancellation, cap, fallback and HTTP failures passed.');
}
