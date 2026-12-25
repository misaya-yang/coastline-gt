// Offline assets only. A packaged scan swaps onto an already rendered fallback;
// no zero-albedo flash or asset server is required. Shared per Three namespace.
const libraries=new WeakMap();
export function applyRoadScan(T,material,{albedo,normal,wear,coating,repeat=[1,1],normalWeight=.55,anisotropy=4}){
 if(typeof Image==='undefined'||typeof document==='undefined'||!document.createElementNS)return;
 let images=libraries.get(T);if(!images){images=new Map();libraries.set(T,images);}
 function get(file,color){
  const key=[file,color,...repeat,anisotropy].join('/');if(images.has(key))return images.get(key);
  const url=new URL('../../assets/road/'+file,import.meta.url).href;
  const p=new Promise(resolve=>{let closed=false;const timer=setTimeout(()=>{closed=true;resolve(null);},18000);new T.TextureLoader().load(url,tex=>{
    if(closed){tex.dispose();return;}closed=true;clearTimeout(timer);
    tex.name=file;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(repeat[0],repeat[1]);
    tex.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace;tex.anisotropy=anisotropy;
    tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
    resolve(tex);
  },undefined,()=>{if(closed)return;closed=true;clearTimeout(timer);console.warn('Road scan unavailable, retaining offline fallback: '+file);resolve(null);});});
  images.set(key,p);return p;
 }
 const p=Promise.all([albedo?get(albedo,true):null,normal?get(normal,false):null,wear?get(wear,false):null,coating?get(coating,true):null]).then(([m,n,w,c])=>{
  if(m)material.map=m;if(n){material.normalMap=n;material.normalScale.set(normalWeight,normalWeight);material.bumpMap=null;}
  if(w)material.userData.pavementWear=w;
  if(c)material.userData.railWear=c;
  if(m||n||w||c)material.needsUpdate=true;
  return (!albedo||!!m)&&(!normal||!!n)&&(!wear||!!w)&&(!coating||!!c);
 });
 return p;
}
