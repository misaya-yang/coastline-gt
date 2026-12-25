const standard=new URL('./fruita-relief.jpg',import.meta.url);
const compact=new URL('./fruita-relief-low.jpg',import.meta.url);

/**
 * World-space relief over surveyBounds, with the first row at zmin.
 * RG store signed +X/+Z normal components, B stores signed local convexity.
 * Each signed channel decodes as (encodedByte - 128) / 127.
 */
export async function loadRelief(T,low=false){
 const map=await new T.TextureLoader().loadAsync((low?compact:standard).href);
 map.name='Fruita LiDAR / world normal and valley curvature';
 map.colorSpace=T.NoColorSpace;
 map.flipY=false;
 map.wrapS=map.wrapT=T.ClampToEdgeWrapping;
 map.minFilter=T.LinearMipmapLinearFilter;
 map.magFilter=T.LinearFilter;
 map.generateMipmaps=true;
 map.anisotropy=low?2:4;
 map.needsUpdate=true;
 return map;
}
