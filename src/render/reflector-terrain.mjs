// The survey is in world space. A reflected camera reuses the exact position,
// normal and light buffers, with a separate index for its much wider footprint.
// Keep registrations outside userData so cloning a scene never copies buffers.
const footprints=new WeakMap();
export function registerSurveyTile(mesh,index){
  footprints.set(mesh,index);
}

// The wet film can only receive a surface within 28 m of the eye, and its
// radiance fades to zero after 110 m of additional eye-space depth. Oblique
// clipping moves the near plane, so use the unmodified view Z row for range.
export function beyondFilm(box,m){
  const {min,max}=box;
  const nearestZ=m[14]+m[2]*(m[2]>0?max.x:min.x)+m[6]*(m[6]>0?max.y:min.y)+m[10]*(m[10]>0?max.z:min.z);
  return nearestZ < -142;
}

export function reflectionTiles(scene){
  const tiles=[];
  scene.traverse(o=>{
    if(footprints.has(o))tiles.push({o,index:footprints.get(o),saved:null,hidden:false});
  });
  return {
    begin(camera){
      const view=camera?.matrixWorldInverse.elements;
      for(const tile of tiles){
        const {o,index}=tile;
        if(!o.visible)continue;
        const g=o.geometry;
        if(view&&beyondFilm(g.boundingBox,view)){
          tile.hidden=true;
          o.visible=false;
        }else if(index&&index.count<g.index.count){
          tile.saved=g.index;
          g.setIndex(index);
        }
      }
    },
    end(){
      for(const tile of tiles){
        if(tile.hidden){tile.o.visible=true;tile.hidden=false;}
        if(tile.saved){tile.o.geometry.setIndex(tile.saved);tile.saved=null;}
      }
    }
  };
}
