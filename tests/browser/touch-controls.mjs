// Native Chromium multitouch input through the real game entry point. Uses an
// isolated phone-size context on desktop, NOT a claim of physical iOS/Android QA.
// Set PLAYWRIGHT_ROOT to a local project with Playwright installed, or
// PLAYWRIGHT_MODULE to the existing module directory. No production dependency.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||require.resolve('playwright',{paths:[process.env.PLAYWRIGHT_ROOT||process.cwd()]}));
const url=process.argv[2]||'http://127.0.0.1:8090/', output=process.argv[3];
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--enable-gpu']});
const result={version:browser.version(),platform:'Desktop Chromium, mobile viewport + native touch protocol; no physical phone',checks:{},errors:[]};
try{
 const size={width:844,height:390};
 const ctx=await browser.newContext({viewport:size,screen:size,isMobile:true,hasTouch:true,deviceScaleFactor:2,locale:'zh-CN'});
 await ctx.addInitScript(()=>localStorage.setItem('coast-gt-mute','1'));
 const page=await ctx.newPage(),dev=await ctx.newCDPSession(page);
 page.on('pageerror',e=>result.errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')result.errors.push(m.text())});
 page.on('response',r=>{if(r.status()>=400)result.errors.push(`${r.status()} ${new URL(r.url()).pathname}`)});
 const t=Date.now();await page.goto(url,{waitUntil:'domcontentloaded',timeout:90000});
 await page.waitForFunction(()=>window.__coastReady&&__coastState().launchReady,null,{timeout:90000});result.coldMenuMs=Date.now()-t;
 await page.locator('#startBtn').tap();
 await page.waitForFunction(()=>__coastState().mode==='drive'&&__coastState().countdown===0,null,{timeout:25000});
 const selectors={rail:'.steering',gas:'[data-pedal=throttle]',brake:'[data-pedal=brake]',hand:'[data-pedal=handbrake]',nitro:'[data-pedal=nitro]'};
 const box=async s=>{const r=await page.locator(s).boundingBox();assert.ok(r,s+' visible');assert.ok(r.width>=44&&r.height>=44,s+' touch target');return r};
 const boxes={};for(const [name,s] of Object.entries(selectors))boxes[name]=await box(s);result.boxes=boxes;
 const pt=(id,r,fx=.5,fy=.5)=>({id,x:r.x+r.width*fx,y:r.y+r.height*fy,radiusX:4,radiusY:4,force:.5});
 const send=(type,points)=>dev.send('Input.dispatchTouchEvent',{type,touchPoints:points});
 const tick=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 const state=async()=>{await tick();return page.evaluate(()=>{const s=__coastState();return {steer:s.steer,gas:s.throttle,brake:s.brake,speed:s.speed,yaw:s.yaw,mode:s.mode,hand:s.handbrake,nitro:s.boostActive,time:s.time,s:s.s}})};
 const rec=async name=>(result.checks[name]=await state());
 const fingers=(p,q)=>[p,q];
 const left=f=>pt(1,boxes.rail,f),right=(name='gas',y=.5)=>pt(2,boxes[name],.5,y);
 const start=await rec('idle');await send('touchStart',[right()]);
 await page.waitForFunction(()=>__coastState().speed>25,null,{timeout:15000});
 await send('touchStart',fingers(left(.62),right()));let s=await rec('trimWhileAccelerating');assert.ok(s.steer>.05&&s.steer<.4&&s.gas===1);
 await send('touchMove',fingers(left(.94),right()));s=await rec('hardRight');assert.ok(s.steer>.95&&s.gas===1);
 await send('touchMove',fingers(left(.51),right()));s=await rec('detent');assert.equal(s.steer,0);assert.equal(s.gas,1);
 await send('touchMove',fingers(left(.06),right()));s=await rec('countersteer');assert.ok(s.steer<-.95&&s.gas===1);
 await send('touchMove',fingers(left(.44),right('gas',.03)));s=await rec('feather');assert.ok(s.gas>.25&&s.gas<.8&&s.brake===0);
 await send('touchMove',fingers(left(.4),right('brake')));s=await rec('rollToBrake');assert.ok(s.steer<0&&s.brake===1&&s.gas===0);
 await send('touchMove',fingers(left(.61),right('hand')));s=await rec('rollToHandbrake');assert.ok(s.steer>0&&s.hand&&s.gas===0&&s.brake===0);
 await send('touchMove',fingers(left(.61),right('nitro')));await page.waitForFunction(()=>__coastState().boostActive,null,{timeout:4000});s=await rec('rollToNitro');assert.ok(s.steer>0&&s.nitro&&!s.hand);
 await send('touchMove',fingers(left(.61),right()));
 await send('touchStart',[left(.61),right(),pt(3,boxes.brake)]);s=await rec('thirdFingerBrake');assert.ok(s.steer>0&&s.brake===1&&s.gas===0);
 // touchEnd with an empty list releases all active fingers; pointercancel/loss
 // are covered explicitly below and in the offline v98 test for single owners.
 await send('touchEnd',[]);s=await rec('releaseAll');assert.ok(s.steer===0&&s.gas===0&&s.brake===0);
 await send('touchStart',fingers(left(.65),right()));await send('touchCancel',[]);s=await rec('systemCancel');assert.ok(s.steer===0&&s.gas===0&&s.brake===0);
 await send('touchStart',fingers(left(.65),right()));
 // Focus loss follows the same DOM path as an actual OS interruption, without
 // relying on a headless window manager; no scene state or input is written.
 await page.evaluate(()=>window.dispatchEvent(new Event('blur')));s=await rec('blurPause');assert.equal(s.mode,'paused');
 await send('touchEnd',[]);await page.locator('#resumeBtn').tap();s=await rec('resumeNeutral');assert.ok(s.mode==='drive'&&s.steer===0&&s.gas===0);
 assert.ok(Math.abs(result.checks.rollToBrake.yaw-start.yaw)>.00001,'the rendered car actually turns');
 result.render=await page.evaluate(()=>{const s=__coastState(),gl=document.querySelector('#world').getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info');return {viewport:[innerWidth,innerHeight],buffer:s.drawingBuffer,scene:s.scene,car:s.carModel,carFallback:s.carFallback,quality:s.quality,renderer:gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER),scroll:[scrollX,scrollY]}});
 assert.equal(result.render.carFallback,false);assert.equal(result.render.quality,'low');assert.deepEqual(result.render.scroll,[0,0]);
 result.raf=await page.evaluate(()=>new Promise(resolve=>{const ms=[];let last;const next=now=>{if(last)ms.push(now-last);last=now;if(ms.length<90)return requestAnimationFrame(next);const a=[...ms].sort((x,y)=>x-y);resolve({frames:ms.length,p50:a[Math.floor(a.length*.5)],p95:a[Math.floor(a.length*.95)],p99:a[Math.floor(a.length*.99)]})};requestAnimationFrame(next)}));
 if(output){await fs.mkdir(output,{recursive:true});await page.screenshot({path:path.join(output,'landscape-touch.png')});}
 assert.deepEqual(result.errors,[]);await ctx.close();console.log(JSON.stringify(result,null,2));
 if(output)await fs.writeFile(path.join(output,'touch-controls.json'),JSON.stringify(result,null,2)+'\n');
}catch(e){console.error(JSON.stringify(result));throw e}finally{await browser.close()}
