// The only explicit raster targets. Keep the scene camera at the displayed
// aspect so a 16:9 internal raster also resolves correctly on tall displays.
export function renderTarget(name){
 switch(name){
  case '1080p':return [1920,1080];
  case '1440p':return [2560,1440];
  case '2160p':return [3840,2160];
  default:return null;
 }
}
// Use the budget as a maximum number of physical samples, including HiDPI
// panels. On small portrait displays keep the full rendered aspect ratio.
export function economyRaster(w,h,level){
 const pixels=[1280*720,1440*810,1600*900,1920*1080][level]??1280*720;
 const ratio=Math.min(2,Math.sqrt(pixels/Math.max(1,w*h)));
 return [Math.round(w*ratio),Math.round(h*ratio)];
}

// Pace on the display clock instead of sleeping inside the fixed-step loop.
// Use a deadline so 60, 90 and 120 Hz displays all get the same budget.
// Keep a longer cool-down after an overload before increasing resolution.
export function economyClock(){
 let deadline=0,level=1,frames=0,late=0,quiet=0;
 const period=1000/30;
 return {
  get level(){return level;},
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
   if(dt>.043)late++;
   if(++frames<90)return false;
   quiet=late<=1?quiet+1:0;
   const next=late>=9?Math.max(0,level-1):quiet>=6?Math.min(3,level+1):level;
   late=frames=0;
   if(next===level)return false;
   level=next;quiet=0;return true;
  }
 };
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
 const low=selection.quality==='low'||selection.quality==='eco';
 const compact=coarse&&selection.quality!=='high';
 const target=renderTarget(selection.resolution);
 const nativeRequested=selection.resolution==='native';
 const canFix=!low&&!compact;
 const native=canFix&&nativeRequested&&fits(nativeBuffer());
 const fixed=canFix&&target&&fits(target)?target:null;
 const hdr=!!gl.getExtension('EXT_color_buffer_float');
 const multisample=hdr&&gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES).includes(4);
 const requested=selection.lighting==='ultra';
 const ultra=requested&&!low&&!compact&&multisample&&limit>=4096&&maxCubemapSize>=256;
 return {compact,ultra,fixed,native,maxRaster,
   lighting:ultra?'ultra':low||compact?'economy':'standard',
   limited:(requested&&!ultra)||(nativeRequested&&!native)||(!!target&&!fixed)};
}
