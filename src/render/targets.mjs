// The only explicit raster targets. Keep the scene camera at the displayed
// aspect so a 16:9 internal raster also resolves correctly on tall displays.
export function renderTarget(name){
 switch(name){
  case '720p':return [1280,720];
  case '1080p':return [1920,1080];
  case '1440p':return [2560,1440];
  case '2160p':return [3840,2160];
  default:return null;
 }
}
const ecoPixels=[1280*720,1440*810,1600*900,1920*1080];
const standardPixels=1600*900;
const softwarePixels=[480*270,576*324,640*360,768*432];
// Use the budget as a maximum number of physical samples, including HiDPI
// panels. On small portrait displays keep the full rendered aspect ratio.
export function economyRaster(w,h,level){
 const pixels=ecoPixels[level]??ecoPixels[0];
 const ratio=Math.min(2,Math.sqrt(pixels/Math.max(1,w*h)));
 return [Math.round(w*ratio),Math.round(h*ratio)];
}

// Pace on the display clock instead of sleeping inside the fixed-step loop.
// Uncapped legacy low and flagship use the existing dynamic renderer.
export function profileClock(profile){
 if(!profile.targetHz)return null;
 const {standard,software,targetHz,pixelBudget}=profile;
 const adaptive=!profile.native&&!profile.fixed;
 // CPU rasterizer attachment reallocations can cost several hundred ms.
 // Start at the sustainable end and earn a larger buffer after quiet windows.
 let deadline=0,level=standard?3:software?0:1,frames=0,total=0,quiet=0;
 const period=1000/targetHz;
 return {
  adaptive,
  get level(){return level;},
  raster(w,h,dpr=1){
   if(!standard&&!software)return economyRaster(w,h,level);
   const pixels=software?softwarePixels[level]:pixelBudget;
   const scale=standard?[.72,.80,.90,1][level]:1;
   // Apply changes to the *effective* size. Merely lowering the ceiling
   // would never help a slower device with a smaller display.
   const ratio=Math.min(dpr,1.5,Math.sqrt(pixels/Math.max(1,w*h)))*scale;
   return [Math.max(1,Math.floor(w*ratio)),Math.max(1,Math.floor(h*ratio))];
  },
  due(now){
   if(now<deadline-1)return false;
   if(!deadline||now>deadline+period*2)deadline=now;
   // Real vblank intervals differ by tens of ppm from nominal. Correct
   // fractional drift inside the tolerance window only. Otherwise an
   // early refresh can alternate between a 50 ms hold and a 16 ms draw,
   // also fooling the budget controller into resizing the attachments.
   else if(Math.abs(now-deadline)<=1)deadline+=(now-deadline)*.20;
   deadline+=period;return true;
  },
  observe(dt){
   if(!adaptive||!(dt>0&&dt<.5))return false;
   // On 75/90/144 Hz displays a perfectly paced sequence can include
   // long and short intervals. Measure accumulated debt over 3 s of
   // frames, clamping isolated stalls such as a first camera switch.
   total+=Math.min(dt*targetHz,2);
   frames++;
   // A CPU rasterizer can take far longer than three seconds to present
   // ninety frames. Respond to a run of severe misses early, never to
   // a single first-use stall. Use the full window for recovery.
   if(frames<targetHz*3&&!(software&&level>0&&frames>=12&&total>frames*1.55))return false;
   const cost=total/frames;
   quiet=cost<1.035?quiet+1:0;
   const next=cost>1.12?Math.max(0,level-1):quiet>=6?Math.min(3,level+1):level;
   total=frames=0;
   if(next===level)return false;
   level=next;quiet=0;return true;
  }
 };
}
export function economyClock(){return profileClock({targetHz:30});}

// A software WebGL 2 driver can advertise 8K renderbuffers, HDR and 4x
// MSAA. Look for a positive signal, never infer software from a redacted
// vendor or from ANGLE itself. No driver identifier is retained or logged.
export function softwareRenderer(gl){
 try{
  const debug=gl.getExtension('WEBGL_debug_renderer_info');
  const key=debug?.UNMASKED_RENDERER_WEBGL??gl.RENDERER;
  if(key==null)return false;
  return /swiftshader|llvmpipe|softpipe|lavapipe|software (?:renderer|rasterizer|adapter)|basic render driver|\bwarp\b/i.test(gl.getParameter(key));
 }catch{return false;}
}

// The default framebuffer's sample count cannot be changed once a WebGL
// context exists. On *confirmed* CPU rasterizers only, trade multisampling
// for input responsiveness. Swap the empty canvas before anything has been
// mounted. Keep the original if a second context cannot be created.
export function drivingRenderer(T,canvas,powerPreference){
 const make=(element,antialias)=>new T.WebGLRenderer({canvas:element,antialias,powerPreference});
 const primary=make(canvas,true),gl=primary.getContext?.();
 if(!gl||!softwareRenderer(gl)||!gl.getContextAttributes()?.antialias)return primary;
 const release=renderer=>{
  renderer.dispose();
  renderer.forceContextLoss?.();
 };
 let replacement;
 try{
  replacement=make(canvas.cloneNode(false),false);
  const next=replacement.getContext();
  if(!softwareRenderer(next)||next.getContextAttributes()?.antialias!==false)throw Error('No single-sample software context');
  canvas.replaceWith(replacement.domElement);
 }catch{
  if(replacement)release(replacement);
  return primary;
 }
 release(primary);
 return replacement;
}

// Inspect once at startup. A touch screen can still be driven by a discrete GPU.
// A target label alone cannot guarantee the backing store or an HDR depth resolve.
export function renderProfile(renderer,selection,coarse=false,nativeBuffer=()=>[3840,2160]){
 const gl=renderer.getContext();
 const {maxTextureSize=0,maxCubemapSize=0}=renderer.capabilities;
 const limit=Math.min(maxTextureSize,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
 const viewport=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
 const maxRaster=[Math.min(limit,viewport[0]),Math.min(limit,viewport[1])];
 const fits=([w,h])=>w<=maxRaster[0]&&h<=maxRaster[1];
 const software=softwareRenderer(gl);
 const automatic=coarse?'low':limit<4096?'eco':'standard';
 const quality=software?'eco':selection.quality??automatic;
 const low=quality==='low'||quality==='eco',standard=quality==='standard';
 const compact=software||coarse&&low;
 const targetHz=standard?60:quality==='eco'?30:null;
 const pixelBudget=software?softwarePixels.at(-1):standard?standardPixels:
   quality==='eco'?ecoPixels.at(-1):low?1280*720:null;
 const target=renderTarget(selection.resolution);
 const nativeRequested=selection.resolution==='native';
 // Keep resolution independent of the scene assets. Never start a CPU
 // rasterizer at a previously saved 4K setting. Leave the URL untouched.
 const canFix=!software&&(!low||!!selection.quality);
 const native=!low&&nativeRequested&&fits(nativeBuffer());
 const fixed=canFix&&target&&fits(target)&&(!low||target[0]*target[1]<=pixelBudget)?target:null;
 const modes=!low&&gl.getExtension('EXT_color_buffer_float')?
   gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)??[]:[];
 const requested=selection.lighting==='ultra';
 const ultra=requested&&modes.includes(4)&&limit>=4096&&maxCubemapSize>=256;
 const samples=standard&&!ultra&&modes.includes(2)?2:modes.includes(4)?4:0;
 const fullOptics=samples===4&&(!standard||ultra);
 return {quality,low,standard,software,targetHz,pixelBudget,samples,fullOptics,
   compact,ultra,fixed,native,maxRaster,
   lighting:ultra?'ultra':low?'economy':'standard',
   limited:software||(requested&&!ultra)||(nativeRequested&&!native)||(!!target&&!fixed)};
}
