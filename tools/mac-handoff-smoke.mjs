// Local desktop QA only. Uses an isolated temporary Chrome profile, no signed-in tabs.
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createServer} from 'node:net';
if(process.env.SITES_MANAGED_LINUX_CONTAINER==='1')throw Error('Run this smoke test on independent local Mac only');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const listen=async()=>{const s=createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;};
const root=resolve(process.argv[2]||'dist'),out=resolve(process.argv[3]||join(tmpdir(),'coast-v98-smoke'));
const matrix=[['ginestre','930','clear'],['forest','gt3','clear'],['alpine','chiron','fog'],['desert','f40','clear'],['city','amggt','rain'],['akina','gtr','clear'],['bayin','r8','clear'],['ginestre','svj','rain']];
// Fail before starting Chrome: a typo must not produce a successful zero-case run.
const routeIds=new Set(matrix.map(([id])=>id));
const requested=process.env.COAST_QA_CASES?.split(',').map(id=>id.trim());
if(requested?.some(id=>!routeIds.has(id))) {
  console.error('Invalid COAST_QA_CASES. Choose from: '+[...routeIds].join(', '));
  process.exit(2);
}
const cases=requested?matrix.filter(([id])=>requested.includes(id)):matrix;
const port=await listen(), profile=await mkdtemp(join(tmpdir(),'coast-chrome-'));
const server=spawn('python3',['tools/serve-local.py','--port',String(port),'--directory',root],{stdio:'ignore'});
const chrome=spawn(process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--no-proxy-server','--window-size=1280,720','about:blank'],{stdio:'ignore'});
const results=[];
async function poll(fn,ms=90000){const t=Date.now();while(Date.now()-t<ms){try{const r=await fn();if(r)return r;}catch{}await delay(100);}throw Error('poll timeout '+ms);}
async function connect(url){const ws=new WebSocket(url);await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});});let next=1;const pending=new Map(),errors=[],bad=[];
ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const d=pending.get(m.id);if(d){pending.delete(m.id);m.error?d.reject(Error(JSON.stringify(m.error))):d.resolve(m.result);}}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);else if(m.method==='Network.responseReceived'&&m.params.response.status>=400&&!m.params.response.url.endsWith('favicon.ico'))bad.push([m.params.response.status,m.params.response.url]);else if(m.method==='Log.entryAdded'&&m.params.entry.level==='error'&&!m.params.entry.text.includes('favicon.ico'))errors.push(m.params.entry.text+' '+(m.params.entry.url||''));});
const send=(method,params={})=>new Promise((resolve,reject)=>{const id=next++;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
const js=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
return {ws,send,js,errors,bad};}
try{
 await mkdir(out,{recursive:true});const debuggerPort=Number((await poll(()=>readFile(join(profile,'DevToolsActivePort'),'utf8'),30000)).split('\n')[0]);const base='http://127.0.0.1:'+debuggerPort;
 await poll(async()=> (await fetch('http://127.0.0.1:'+port+'/')).ok,10000);
 for(const [route,car,weather] of cases){
  const entry={route,car,weather};results.push(entry);const target=await (await fetch(base+'/json/new?about:blank',{method:'PUT'})).json();
  let c;try{
   c=await connect(target.webSocketDebuggerUrl);let {send,js,errors,bad}=c;for(const domain of ['Page','Runtime','Network','Log'])await send(domain+'.enable');
   await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});await send('Network.setCacheDisabled',{cacheDisabled:true});
   const start=performance.now();await send('Page.bringToFront');await send('Page.navigate',{url:'http://127.0.0.1:'+port+'/?circuit='+route+'&car='+car+'&weather='+weather});
   const state=await poll(()=>js('(()=>{const s=window.__coastState?.();return s?.launchReady && !document.querySelector("#startBtn").disabled?s:null})()'),100000);
   entry.wallReadyMs=Math.round(performance.now()-start);entry.loading=state.loading;entry.model=state.carModel;entry.actualRoute=state.circuitId;
   if(state.carFallback||state.carModel!==car||state.circuitId!==route||state.weather!==weather)throw Error('wrong selected combination: '+JSON.stringify([state.carModel,state.circuitId,state.weather]));
   entry.gpu=await js('(()=>{let gl=document.querySelector("canvas")?.getContext("webgl2");let x=gl?.getExtension("WEBGL_debug_renderer_info");return x?gl.getParameter(x.UNMASKED_RENDERER_WEBGL):"unreported"})()');
   await js('document.querySelector("#startBtn").click()');await poll(()=>js('window.__coastState().countdown===0 && window.__coastState().mode==="drive"'),30000);
   await send('Input.dispatchKeyEvent',{type:'keyDown',key:'w',code:'KeyW',windowsVirtualKeyCode:87,nativeVirtualKeyCode:87});
   const timings=await js('new Promise(resolve=>{let last=0,dt=[];function f(t){if(last)dt.push(t-last);last=t;if(dt.length===120)resolve(dt);else requestAnimationFrame(f)}requestAnimationFrame(f)})');
   await send('Input.dispatchKeyEvent',{type:'keyUp',key:'w',code:'KeyW',windowsVirtualKeyCode:87,nativeVirtualKeyCode:87});
   const final=await js('window.__coastState()');entry.speed=final.speed;entry.mode=final.mode;entry.triangles=final.triangles;entry.drawCalls=final.drawCalls;entry.renderScale=final.renderScale;
   const sorted=timings.sort((a,b)=>a-b);entry.fps=+(1000/(timings.reduce((a,b)=>a+b,0)/timings.length)).toFixed(1);entry.p95Ms=+sorted[Math.floor(sorted.length*.95)].toFixed(2);
   if(final.speed<5)throw Error('car did not respond to throttle');
   const png=await send('Page.captureScreenshot',{format:'png',fromSurface:true});await writeFile(join(out,route+'-'+car+'.png'),Buffer.from(png.data,'base64'));
   entry.errors=errors;entry.httpErrors=bad;if(errors.length||bad.length)throw Error('browser errors');
   entry.pass=true;
  }catch(error){entry.error=String(error);entry.pass=false;if(c){entry.page=await c.js('({href:location.href,body:document.body?.innerText?.slice(0,500),state:window.__coastState?.()})').catch(()=>null);entry.errors=c.errors;entry.httpErrors=c.bad;}}finally{c?.ws.close();await fetch(base+'/json/close/'+target.id).catch(()=>{});}
  console.log(JSON.stringify(entry));await writeFile(join(out,'results.json'),JSON.stringify(results,null,2));
 }
 if(results.some(x=>!x.pass))process.exitCode=1;
}finally{chrome.kill();server.kill();await delay(300);await rm(profile,{recursive:true,force:true});}
