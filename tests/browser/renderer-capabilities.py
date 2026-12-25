"""Inspect the real renderer and measure a local WebGL 2 → WebGPU colour copy.

Run through the system's Playwright/Chrome environment. Each synthetic path
presents the same moving pattern. The queue/fence tests measure completion
latency and include synchronization overhead. The paced tests report observed
rAF intervals and CPU submit time. Neither estimates whole-game FPS.
"""
import argparse
import json
from pathlib import Path
import runpy

from playwright.sync_api import sync_playwright

from local_case import case_url, read_hardware_webgl, verify_case

HERE = Path(__file__).resolve().parent
CLOCK = runpy.run_path(HERE / 'drive-replay.py')['CLOCK']

CAPABILITIES = r"""gl => {
 const paramNames = ['MAX_TEXTURE_SIZE','MAX_RENDERBUFFER_SIZE','MAX_CUBE_MAP_TEXTURE_SIZE',
  'MAX_TEXTURE_IMAGE_UNITS','MAX_COMBINED_TEXTURE_IMAGE_UNITS','MAX_COLOR_ATTACHMENTS',
  'MAX_DRAW_BUFFERS','MAX_SAMPLES','MAX_VIEWPORT_DIMS'];
 const limits = Object.fromEntries(paramNames.map(name => {
  const value = gl.getParameter(gl[name]);
  return [name, ArrayBuffer.isView(value) ? Array.from(value) : value];
 }));
 const extensions = gl.getSupportedExtensions().sort();
 gl.getExtension('EXT_color_buffer_float');
 const color = gl.createTexture(), depth = gl.createTexture(), fbo = gl.createFramebuffer();
 gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
 gl.bindTexture(gl.TEXTURE_2D, color);
 gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, 64, 64);
 gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
 gl.bindTexture(gl.TEXTURE_2D, depth);
 gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 64, 64);
 gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
 const hdrDepthComplete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
 gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null);
 gl.deleteFramebuffer(fbo); gl.deleteTexture(color); gl.deleteTexture(depth);
 return {limits, extensions, hdrDepthComplete, context:gl.getContextAttributes(), glError:gl.getError()};
}"""

COMPARE = r"""async ({size,samples,repeat}) => {
 const [width,height]=size;
 const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
 const stats=values=>{
  const sorted=values.toSorted((a,b)=>a-b), at=q=>sorted[Math.ceil(sorted.length*q)-1];
  return {count:values.length,p50:at(.5),p95:at(.95),p99:at(.99)};
 };
 const wrapper=document.createElement('main');
 document.body.replaceChildren(wrapper);
 document.documentElement.style.cssText='background:#101212;margin:0;';
 document.body.style.margin='0';
 const make=()=>{
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  canvas.style.cssText='width:100vw;height:100vh;display:block;';
  return canvas;
 };
 const glCanvas=make();
 const gl=glCanvas.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:false});
 if(!gl)throw new Error('Synthetic WebGL 2 context is unavailable');
 const rgba=gl.createTexture(),buffer=gl.createFramebuffer();
 gl.bindTexture(gl.TEXTURE_2D,rgba);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,width,height);
 gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,rgba,0);
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('Synthetic RGBA8 FBO incomplete');
 // Four exact colour patches catch stale frames, black exports and a row flip.
 const points=[[width>>2,height>>2],[width*3>>2,height>>2],[width>>2,height*3>>2],[width*3>>2,height*3>>2]];
 const paint=(sequence,target)=>{
  const b=(sequence%81+35)/255;
  gl.bindFramebuffer(gl.FRAMEBUFFER,target); gl.enable(gl.SCISSOR_TEST);
  for(let y=0;y<2;y++)for(let x=0;x<2;x++){
   gl.scissor(x*width/2,y*height/2,width/2,height/2);
   gl.clearColor(x?.71:.09,y?.78:.17,b,1); gl.clear(gl.COLOR_BUFFER_BIT);
  }
  gl.disable(gl.SCISSOR_TEST);
 };
 // Sample an RGBA8 texture, as a normal terminal postprocessing draw does.
 const shader=(type,source)=>{
  const value=gl.createShader(type);gl.shaderSource(value,source);gl.compileShader(value);
  if(!gl.getShaderParameter(value,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(value));
  return value;
 };
 const program=gl.createProgram();
 gl.attachShader(program,shader(gl.VERTEX_SHADER,`#version 300 es
  void main(){
   vec2 p=vec2(float((gl_VertexID << 1) & 2),float(gl_VertexID & 2));
   gl_Position=vec4(p*2.-1.,0.,1.);
  }`));
 gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`#version 300 es
  precision highp float;
  uniform highp sampler2D tex;
  out vec4 color;
  void main(){color=texelFetch(tex,ivec2(gl_FragCoord.xy),0);}`));
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);gl.uniform1i(gl.getUniformLocation(program,'tex'),0);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
 const glPass=sequence=>{
  paint(sequence,buffer);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.viewport(0,0,width,height);
  gl.drawArrays(gl.TRIANGLES,0,3);
 };
 const glRead=(x=0,y=0)=>{
  const pixel=new Uint8Array(4);
  gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
  return Array.from(pixel);
 };
 const adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
 let device,gpuCanvas,format,copy,presented,info,webgpuError;
 const queueErrors=[], paths={gl:{canvas:glCanvas,draw:glPass,drain:()=>glRead()}};
 if(adapter){
  const keys=['maxTextureDimension2D','maxTextureArrayLayers','maxColorAttachments',
   'maxSampledTexturesPerShaderStage','maxBindGroups','maxStorageTexturesPerShaderStage'];
  info={features:[...adapter.features].sort(),limits:Object.fromEntries(keys.map(k=>[k,adapter.limits[k]])),
   adapter:Object.fromEntries(['vendor','architecture','device','description','isFallbackAdapter',
    'subgroupMinSize','subgroupMaxSize'].map(k=>[k,adapter.info[k]]))};
  try{
   device=await adapter.requestDevice();
   device.addEventListener('uncapturederror',event=>queueErrors.push(event.error.message));
   gpuCanvas=make();
   const context=gpuCanvas.getContext('webgpu');
   format=navigator.gpu.getPreferredCanvasFormat();
   context.configure({device,format,alphaMode:'opaque',
    usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
   const usage=GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT|
    GPUTextureUsage.COPY_DST|GPUTextureUsage.COPY_SRC;
   copy=device.createTexture({size,format:'rgba8unorm',usage});
   const uniform=device.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
   const shaders=device.createShaderModule({code:`
    @vertex fn triangle(@builtin(vertex_index) v:u32)->@builtin(position) vec4f {
     let p=array(vec2f(-1.,-1.),vec2f(3.,-1.),vec2f(-1.,3.));
     return vec4f(p[v],0.,1.);
    }
    struct Pattern { halfSize:vec2f, blue:f32 }
    @group(0) @binding(0) var<uniform> pattern:Pattern;
    @group(0) @binding(1) var source:texture_2d<f32>;
    @fragment fn paint(@builtin(position) p:vec4f)->@location(0) vec4f {
     return vec4f(select(.09,.71,p.x>pattern.halfSize.x),select(.78,.17,p.y>pattern.halfSize.y),pattern.blue,1.);
    }
    @fragment fn blit(@builtin(position) p:vec4f)->@location(0) vec4f {
     return textureLoad(source,vec2i(p.xy),0);
    }`});
   const [drawPattern,drawCopy]=await Promise.all(['paint','blit'].map(entryPoint=>
    device.createRenderPipelineAsync({layout:'auto',vertex:{module:shaders,entryPoint:'triangle'},
     fragment:{module:shaders,entryPoint,targets:[{format:entryPoint==='paint'?'rgba8unorm':format}]}})));
   const patternGroup=device.createBindGroup({layout:drawPattern.getBindGroupLayout(0),entries:[
    {binding:0,resource:{buffer:uniform}}
   ]});
   const copyView=copy.createView();
   const copyGroup=device.createBindGroup({layout:drawCopy.getBindGroupLayout(0),entries:[
    {binding:1,resource:copyView}
   ]});
   const pattern=new Float32Array([width/2,height/2,0,0]);
   function pass(encoder,texture,pipeline,group){
    const render=encoder.beginRenderPass({colorAttachments:[
     {view:texture,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}
    ]});
    render.setPipeline(pipeline);render.setBindGroup(0,group);render.draw(3);render.end();
   }
   function gpuPass(sequence,hybrid){
    const commands=device.createCommandEncoder();
    if(hybrid){
     paint(sequence,null);gl.flush();
     device.queue.copyExternalImageToTexture({source:glCanvas},{texture:copy},size);
    }else{
     pattern[2]=(sequence%81+35)/255;
     device.queue.writeBuffer(uniform,0,pattern);
     pass(commands,copyView,drawPattern,patternGroup);
    }
    presented=context.getCurrentTexture();
    pass(commands,presented.createView(),drawCopy,copyGroup);
    device.queue.submit([commands.finish()]);
   }
   for(const [name,hybrid] of [['gpu',false],['hybrid',true]]){
    paths[name]={canvas:gpuCanvas,draw:sequence=>gpuPass(sequence,hybrid),drain:()=>device.queue.onSubmittedWorkDone()};
   }
  }catch(error){webgpuError=String(error);}
 }
 const results={};
 for(let trial=0;trial<repeat;trial++){
  // Alternate the order across repetitions so the warm device does not favour
  // a particular backend when only the last trials are thermally settled.
  const ordered=Object.entries(paths);if(trial%2)ordered.reverse();
  for(const [name,path] of ordered){
   wrapper.replaceChildren(path.canvas);
   const submit=[], pacing=[], completion=[];
   let prev=await frame();
   for(let i=0;i<samples+12;i++){
    const timestamp=await frame(),at=performance.now();path.draw(i);
    if(i>=12){pacing.push(timestamp-prev);submit.push(performance.now()-at);}
    prev=timestamp;
   }
   await path.drain();
   for(let i=0;i<12;i++){
    await frame();
    const start=performance.now();path.draw(i+95);await path.drain();
    completion.push(performance.now()-start);
   }
   const sequence=37;
   await frame();
   path.draw(sequence);
   let pixels;
   if(path.canvas===glCanvas){
    pixels=points.map(([x,y])=>glRead(x,height-1-y));
   }else{
    const transfer=device.createBuffer({size:1024,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    const c=device.createCommandEncoder();
    points.forEach(([x,y],i)=>c.copyTextureToBuffer({texture:presented,origin:[x,y,0]},
     {buffer:transfer,bytesPerRow:256,offset:i*256},[1,1,1]));
    device.queue.submit([c.finish()]);await transfer.mapAsync(GPUMapMode.READ);
    const readback=new Uint8Array(transfer.getMappedRange());
    pixels=points.map((_,i)=>{
     const [a,g,b,alpha]=readback.subarray(i*256,i*256+4);
     return format==='bgra8unorm'?[b,g,a,alpha]:[a,g,b,alpha];
    });
    transfer.unmap();transfer.destroy();
   }
   const expected=[[23,199,72,255],[181,199,72,255],[23,43,72,255],[181,43,72,255]];
   const valid=pixels.every((pixel,i)=>pixel.every((value,j)=>Math.abs(value-expected[i][j])<=2));
   const row={rAF:stats(pacing),cpuSubmit:stats(submit),drained:stats(completion),valid,pixels};
   (results[name]??=[]).push(row);
  }
 }
 const glError=gl.getError();
 device?.destroy();
 gl.getExtension('WEBGL_lose_context')?.loseContext();
 return {size,rgba8MiB:width*height*4/1048576,adapter:info??null,features:!!navigator.gpu,
  glError,queueErrors,webgpuError:webgpuError??null,results};
}"""


def game_probe(browser, args):
    case = dict(scene='regional', circuit='ginestre', car='f40', weather='rain', quality='high')
    viewport = dict(width=1920, height=1080)
    with browser.new_context(viewport=viewport, screen=viewport, device_scale_factor=2) as context:
        page = context.new_page()
        page.add_init_script(CLOCK)
        page.add_init_script("localStorage.setItem('coast-gt-mute','1')")
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
        def track_probe(route):
            response = route.fetch()
            source = response.text()
            marker = '   if(delta>22**2)cube.update(renderer,scene);'
            if source.count(marker) == 1:
                source = source.replace(marker,
                    "   const report=(window.__probeReport??={faces:0,refreshes:0,"
                    "size:rt.width,materials:materials.size,float:rt.texture.type===T.HalfFloatType});\n"
                    "   report.faces+=delta>22**2?6:1;report.refreshes++;\n" + marker)
            route.fulfill(response=response, body=source)

        page.route('**/src/render/reflections.mjs', track_probe)
        url = case_url(args.url, case) + '&resolution=native'
        page.goto(url, wait_until='domcontentloaded')
        page.wait_for_function('()=>{advance(1);return window.__coastReady&&__coastState().launchReady}',
                               polling=35, timeout=100000)
        verify_case(page.evaluate('__coastState()'), case)
        hardware = read_hardware_webgl(page)
        # Capture directly after a controlled step while the normal drawing
        # buffer is live. The readback/PNG is excluded from all timing tests.
        page.locator('#startBtn').dispatch_event('click')
        page.evaluate((HERE / 'line-driver.js').read_text(), 98)
        for _ in range(9):
            page.evaluate('advance(32)')
        observed = page.evaluate("""() => {
         const s=__coastState();
         return Object.fromEntries(['circuitId','carModel','weather','mode','speed','s','drawingBuffer',
          'pixelRatio','resolution','renderScale','depthOptics','contactOcclusion','shadows','drawCalls',
          'triangles'].map(k=>[k,s[k]]).concat([['paintProbe',window.__probeReport??null]]));
        }""")
        page.screenshot(path=args.output / 'ginestre-f40-rain-native.png')
        capability_page = context.new_page()
        capability_page.set_content('<!doctype html><title>WebGL capability probe</title>')
        capability = capability_page.evaluate(
            '() => (' + CAPABILITIES + ')(document.createElement("canvas").getContext("webgl2"))')
        return dict(url=url, viewport=viewport, dpr=2, hardware=hardware, observed=observed,
                    capabilities=capability, errors=errors)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default='http://127.0.0.1:18308')
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--chrome', default='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    parser.add_argument('--samples', type=int, default=72)
    parser.add_argument('--repeat', type=int, default=2)
    parser.add_argument('--skip-game', action='store_true')
    args = parser.parse_args()
    if args.samples < 24 or args.repeat < 1:
        parser.error('At least 24 samples per run and one repetition are required.')
    args.output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=args.chrome, headless=True, args=['--enable-gpu'])
        reports = dict(browser=browser.version, synthetic=[])
        # Service the benchmark page on the supplied local secure-context origin
        # with no game code, downloads or auxiliary browser windows.
        with browser.new_context(viewport={'width': 1440, 'height': 810}) as context:
            context.route('**/__renderer-capabilities', lambda route: route.fulfill(
                content_type='text/html', body='<!doctype html><title>Renderer capability probe</title>'))
            for size in ([1920, 1080], [3840, 2160]):
                page = context.new_page()
                page.goto(args.url.rstrip('/') + '/__renderer-capabilities', wait_until='domcontentloaded')
                sample = page.evaluate(COMPARE, dict(size=size, samples=args.samples, repeat=args.repeat))
                reports['synthetic'].append(sample)
                print(size, {name: [row['valid'] for row in records]
                             for name, records in sample['results'].items()}, flush=True)
                page.close()
        if not args.skip_game:
            reports['game'] = game_probe(browser, args)
            print('Game', reports['game']['observed'], flush=True)
        (args.output / 'renderer-capabilities.json').write_text(json.dumps(reports, ensure_ascii=False, indent=2) + '\n')
        browser.close()
    rejected = [f"{item['size']} {name}" for item in reports['synthetic']
                for name, runs in item['results'].items() if not all(run['valid'] for run in runs)]
    if rejected:
        raise RuntimeError('Colour readback differed from the moving pattern: ' + ', '.join(rejected))


if __name__ == '__main__':
    main()
