const faces=[
 {file:'grand-wash-wingate',name:'Grand Wash / varnished Wingate',metres:[245,109],meanLuma:.20532},
 {file:'grand-wash-tafoni',name:'Grand Wash / weathered tafoni',metres:[68,34],meanLuma:.18520},
];

export async function loadBeds(T,low=false){
 const loader=new T.TextureLoader();
 return Promise.all(faces.map(async({file,name,metres,meanLuma})=>{
  const map=await loader.loadAsync(new URL(`${file}${low?'-lo':''}.webp`,import.meta.url).href);
  map.name=name;
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.ClampToEdgeWrapping;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.generateMipmaps=true;
  map.anisotropy=4;
  map.needsUpdate=true;
  return {map,metres:[...metres],meanLuma};
 }));
}

export async function loadScree(T){
 const map=await new T.TextureLoader().loadAsync(new URL('./castle-relief.jpg',import.meta.url).href);
 map.name='Fruita / scree, ledges, mudstone';
 map.colorSpace=T.NoColorSpace;
 map.wrapS=map.wrapT=T.MirroredRepeatWrapping;
 map.anisotropy=4;
 return map;
}
