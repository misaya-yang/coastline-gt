// An off-axis projection keeps the standing car framed beside the entry form,
// or above it on a narrow screen, without skewing its actual view direction.
export function entryFrame(width,height,panel) {
  const stacked = width <= height;
  if(stacked) {
    const available = Math.min(height*.52, Math.max(.28*height, panel.top));
    const center = width/height > .65 ? .60 : .51;
    return {x:width*center, y:available*.59, width:width*(center > .55 ? .70 : .86), height:available*.76};
  }
  const free = Math.max(.36*width,width-panel.right);
  return {x:width-free*.49, y:height*.568, width:free*.86, height:height*.48};
}

export function frameVehicle(camera,pose,forward,car,frame,width,height) {
  camera.updateMatrixWorld();
  const corner=camera.position.clone();
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
  for(const along of [-car.halfLength,car.halfLength]){
    for(const side of [-car.halfWidth,car.halfWidth]){
      for(const up of [0,1.32]){
        corner.set(pose.x+along*forward.x-side*forward.z,pose.y+up,pose.z+along*forward.z+side*forward.x);
        corner.applyMatrix4(camera.matrixWorldInverse);
        const x=-corner.x/corner.z,y=corner.y/corner.z;
        l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
      }
    }
  }
  const focal=Math.min(frame.width/(r-l),frame.height/(b-t));
  camera.fov=Math.atan(.5*height/focal)*360/Math.PI;
  camera.setViewOffset(width,height,(width+focal*(l+r))*.5-frame.x,(height+focal*(t+b))*.5-frame.y,width,height);
}

// No layout reads per frame. Recalculate only when the entry sheet, viewport
// or type layout changes. Projection state must be cleared on the first grid frame.
export function createEntryLens(camera,car,sheet) {
  let dirty=true,active=false,observer;
  if(sheet && typeof ResizeObserver!=='undefined'){
    observer=new ResizeObserver(()=>{dirty=true});
    observer.observe(sheet);
  }
  return {
    resize(){dirty=true;},
    dispose(){observer?.disconnect();},
    apply(pose,forward){
      if(active&&!dirty)return;
      const width=window.innerWidth,height=window.innerHeight;
      const bounds=sheet?.getBoundingClientRect?.()??{right:width*.4,top:height*.4};
      frameVehicle(camera,pose,forward,car,entryFrame(width,height,bounds),width,height);
      dirty=false;active=true;
    },
    clear(){
      if(active){camera.clearViewOffset();active=false;}
    },
  };
}
