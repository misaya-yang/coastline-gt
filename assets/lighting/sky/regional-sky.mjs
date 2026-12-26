// Measured solar coordinates from tools/bake-regional-sky.py, in turns
// azimuth and fraction of a 90° elevation. See SOURCES.json for originals.
const plates=Object.freeze({
 squall:['squall.sky.webp',.1085205078125,.42041015625],
 galibier:['galibier.sky.webp',.2305908203125,.59033203125],
 galibierLow:['galibier.sky-low.webp',.2305908203125,.59033203125],
 storm:['storm.sky.webp',.5999755859375,.37158203125],
 fruita:['fruita.sky.webp',.4700927734375,.31689453125],
 canyon:['canyon.sky.webp',0.6722412109375,0.31396484375],
 canyonLow:['canyon.sky-low.webp',0.6722412109375,0.31396484375],
 forest:['forest.sky.webp',.5999755859375,.82763671875],
 alder:['alder.sky.webp',.6695556640625,.31689453125],
 alderLow:['alder.sky-low.webp',.6695556640625,.31689453125],
 alpine:['alpine.sky.webp',.5950927734375,.53173828125],
 desert:['desert.sky.webp',.5997314453125,.20458984375],
 bayin:['bayin.sky.webp',.600341796875,.4775390625]
});

export function regionalPlateFile(id){return plates[id][0];}

export function solarCentre(id){
 const [,x,y]=plates[id];
 return {x,y};
}

export function solarRegistration(T,id,sun){
 const {x:u,y:elevation}=solarCentre(id);
 const azimuth=Math.atan2(sun.z,sun.x)/(2*Math.PI)+.5;
 return new T.Vector3(u-azimuth,elevation,Math.asin(sun.y)/(Math.PI/2));
}

export async function mountRegionalSky(T,sky,id,loadTexture){
 if(!Object.hasOwn(plates,id))return null;
 const [file]=plates[id];
 const plate=await loadTexture(file);
 plate.name=id+' / CC0 photographic sky';
 plate.colorSpace=T.NoColorSpace;plate.wrapS=T.RepeatWrapping;
 plate.minFilter=plate.magFilter=T.LinearFilter;plate.generateMipmaps=false;
 const mat=sky.material,sun=mat.uniforms.sdir.value;
 mat.uniforms.plate={value:plate};
 mat.uniforms.plateSolar={value:solarRegistration(T,id,sun)};
 mat.defines={...mat.defines,HAS_LINEAR_SKY:1};
 mat.needsUpdate=true;
 sky.userData.photographicSky=true;
 return plate;
}
