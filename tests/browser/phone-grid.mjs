// Real production page / WebGL in desktop Chromium with a touch viewport.
// No virtual clock, forced race state, or patched orientation events.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(require.resolve('playwright',{paths:[process.env.PLAYWRIGHT_ROOT||process.cwd()]}));
const base=new URL(process.argv[2]||'http://127.0.0.1:8090');
if(!['127.0.0.1','localhost','::1'].includes(base.hostname))throw Error('Use a loopback test server.');
const out=resolve(process.argv[3]||'test-results/phone-grid');await mkdir(out,{recursive:true});
const bin=process.env.CHROME_BIN;
const browser=await chromium.launch({...(bin?{executablePath:bin}:{}),headless:true,args:['--enable-gpu']});
const results=[];
try{
  for(const [label,width,height] of [['iphone-size',393,852],['android-size',360,800]]){
    const ctx=await browser.newContext({viewport:{width,height},screen:{width,height},hasTouch:true,isMobile:true,
      deviceScaleFactor:2,locale:'zh-CN',reducedMotion:'reduce'});
    try{
      const page=await ctx.newPage(),errors=[],calls=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
      page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
      await page.goto(new URL('/?quality=low',base).href,{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>window.__coastState?.().launchReady,{},{timeout:100000});
      assert.match(await page.title(),/Coastline GT/);
      const tick=()=>page.evaluate(()=>{const s=__coastState();return {mode:s.mode,time:s.time,s:s.s,countdown:s.countdown};});
      const waitMode=mode=>page.waitForFunction(s=>__coastState().mode===s,mode);
      const shot=name=>page.screenshot({path:resolve(out,label+'-'+name+'.png'),scale:'css'});
      const modal=page.locator('#phoneGrid'),go=page.locator('#phoneGridGo');
      assert.equal(await modal.isVisible(),false);assert.equal((await tick()).mode,'menu');
      await page.locator('#setupBtn').tap();assert.equal(await page.locator('#setupDialog').isVisible(),true);
      assert.deepEqual(await page.evaluate(()=>['setupCircuit','setupCar','setupWeather'].map(id=>document.getElementById(id).options.length)),[8,8,4]);
      await page.locator('#setupCircuit-akina').tap();
      await page.locator('#setupWeather-dynamic').tap();
      await page.locator('#setupForecast').selectOption('4');
      for(const selector of ['#setupWeather-dynamic','#setupForecast','#setupTime-night']){
        const box=await page.locator(selector).boundingBox();
        assert.ok(box&&box.width>=44&&box.height>=44&&box.x+box.width<=width,selector+' can be tapped');
      }
      await page.locator('#cancelSetup').tap();await shot('paddock');
      await page.locator('#practiceBtn').tap();await modal.waitFor();
      assert.equal((await tick()).mode,'menu');assert.equal(await go.isVisible(),false);
      await page.locator('#phoneGridBack').tap();assert.equal(await modal.isVisible(),false);
      await page.locator('#startBtn').tap();await modal.waitFor();await shot('rotate');
      assert.equal((await tick()).mode,'menu');
      await page.setViewportSize({width:height,height:width});
      await go.waitFor();assert.equal((await tick()).mode,'menu');
      await go.tap();await waitMode('drive');
      await page.waitForFunction(()=>__coastState().time>.1,{}, {timeout:30000});
      const landscape=await page.evaluate(()=>{
        const c=document.getElementById('world'),gl=c.getContext('webgl2'),e=gl.getExtension('WEBGL_debug_renderer_info');
        const inputs=[...document.querySelectorAll('[data-pedal]')].filter(x=>x.getBoundingClientRect().width>0);
        return {viewport:[innerWidth,innerHeight],canvas:[c.clientWidth,c.clientHeight],buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],
          gl:gl.getParameter(e?e.UNMASKED_RENDERER_WEBGL:gl.RENDERER),touchTargets:inputs.map(x=>{
            const r=x.getBoundingClientRect();return {name:x.dataset.pedal,width:r.width,height:r.height,
              visible:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,
              hits:x.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))};})};
      });
      assert.deepEqual(landscape.viewport,[height,width]);assert.deepEqual(landscape.canvas,landscape.viewport);
      assert.ok(Math.abs(landscape.buffer[0]/landscape.buffer[1]-height/width)<.015);
      for(const t of landscape.touchTargets)assert.ok(t.visible&&t.hits&&t.width>=44&&t.height>=44,JSON.stringify(t));
      await shot('driving');
      await page.setViewportSize({width,height});await waitMode('paused');await modal.waitFor();
      const paused=await tick();await new Promise(r=>setTimeout(r,400));assert.deepEqual(await tick(),paused);
      assert.equal(await go.isVisible(),false);await shot('paused');
      await page.setViewportSize({width:height,height:width});await go.waitFor();
      assert.deepEqual(await tick(),paused);await go.tap();await waitMode('drive');
      await page.waitForFunction(t=>__coastState().time>t+.05,paused.time);
      calls.push('portrait paddock/setup','cancel queued practice','rotate + explicit start','landscape GL + targets',
        'mid-race rotate pauses','rotation keeps timer and car still','explicit resume');
      assert.deepEqual(errors,[]);results.push({label,landscape,paused,calls,errors});
    }finally{await ctx.close();}
  }
  console.log(JSON.stringify(results,null,2));await writeFile(resolve(out,'phone-grid.json'),JSON.stringify(results,null,2));
}finally{await browser.close();}
