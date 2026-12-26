// Bayanbulak's measured Tian Shan terrain, layered onto the established course.
import {bayinAlluvium} from './bayin-alluvium.mjs';
import {bayinWesternSlope} from './bayin-return-geology.mjs';
import {bayinTerraceShader} from './bayin-terraces.mjs';
import {decodeBayinReaches} from './bayin-sculpted-reaches.mjs';
import {bayinPastureCoverField} from './bayin-pasture-cover.mjs';

export const bayinExtent=2040;

function validTributaries(bytes,count){
 return bytes.byteLength===count+4&&new DataView(bytes).getUint32(0)===0x42595432;
}

export function decodeBayinField(buffer,eastWall,tributaries){
 const data=new DataView(buffer);
 if(data.byteLength<8||data.getUint32(0,false)!==0x42594e31)throw new Error('Invalid Tian Shan field');
 const size=data.getUint16(4,true),radius=data.getInt16(6,true),count=size*size;
 if(size<2||size>1500||radius!==bayinExtent||data.byteLength!==8+count*3)throw new Error('Incomplete Tian Shan field');
 const heights=new Int16Array(count),hollows=new Uint8Array(buffer,8+2*count,count);
 for(let row=0;row<size;row++){
  let h=0;
  for(let i=0;i<size;i++){
   const k=row*size+i;
   h+=data.getInt16(8+2*k,true);
   heights[k]=h;
  }
 }
 // Metre-scale residuals are applied once, before interpolation, runoff
 // sampling, and skyline visibility. All three consume the same relief.
 if(eastWall){
  if(size!==1021||eastWall.byteLength!==352*304)throw new Error('Unexpected Tian Shan catchment size');
  const offsets=new Int8Array(eastWall);
  for(let j=0;j<304;j++)for(let i=0;i<352;i++){
   heights[(j+46)*size+i+530]+=8*offsets[j*352+i];
  }
 }
 // The raster is a signed half-metre residual above the floodplain. Apply it
 // once, before road protection, shadows, normals and rock footing queries.
 if(tributaries){
  if(size!==1021||!validTributaries(tributaries,count))throw Error('Unexpected Tian Shan tributary size');
  const deltas=new Int8Array(tributaries,4);
  for(let k=0;k<count;k++)heights[k]+=4*deltas[k];
 }
 const scale=(size-1)/(2*radius);
 return function sample(x,z,out={}){
  const a=Math.max(0,Math.min(size-1,(x+radius)*scale));
  const b=Math.max(0,Math.min(size-1,(z+radius)*scale));
  const i=Math.min(size-2,Math.floor(a)),j=Math.min(size-2,Math.floor(b));
  const f=a-i,g=b-j,k=j*size+i;
  const interp=s=>(s[k]*(1-f)+s[k+1]*f)*(1-g)+(s[k+size]*(1-f)+s[k+size+1]*f)*g;
  out.y=interp(heights)*.125;
  out.hollow=interp(hollows)/255;
  return out;
 };
}

async function readLayer(url){
 const response=await fetch(url,{signal:AbortSignal.timeout(18000)});
 if(!response.ok)throw new Error('Tian Shan elevation HTTP '+response.status);
 let buffer=await response.arrayBuffer();
 const head=new Uint8Array(buffer,0,2);
 if(head[0]===31&&head[1]===139){
  const stream=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  buffer=await new Response(stream).arrayBuffer();
 }
 return buffer;
}

async function readField(track){
 const [field,patch,tributaries]=await Promise.all([
  readLayer(new URL('./bayin/tianshan-field.bin.gz',import.meta.url)),
  track?.layout==='grand'?readLayer(new URL('./bayin/east-wall.bin.gz',import.meta.url))
   .then(bytes=>bytes.byteLength===352*304?bytes:null).catch(()=>null):null,
  readLayer(new URL('./bayin/tributaries.bin.gz',import.meta.url))
   .then(bytes=>validTributaries(bytes,1021*1021)?bytes:null).catch(()=>null)
 ]);
 return {sample:decodeBayinField(field,patch,tributaries),complete:!!(tributaries&&(track?.layout!=='grand'||patch))};
}

async function texture(T,loader,file,space,tile=false){
 const image=await loader.loadAsync(new URL('./bayin/'+file,import.meta.url).href);
 image.colorSpace=space;
 image.flipY=tile;
 image.wrapS=image.wrapT=tile?T.RepeatWrapping:T.ClampToEdgeWrapping;
 image.minFilter=T.LinearMipmapLinearFilter;
 image.magFilter=T.LinearFilter;
 image.anisotropy=4;
 image.needsUpdate=true;
 return image;
}

// Fair the two upland divides after the survey and the Blender sheets have
// been added together. The lattice has unequal intervals, so integrate the
// surface in metres. Take more off sharp noses than is filled into gullies.
export function fairBayinSaddles(axis,baked,positions,clearance){
 const n=axis.length;
 for(const [x0,x1,z0,z1] of [[164,310,-911,-766],[-404,-161,-963,-792]]){
  const rows=[],next=[];
  for(let j=1;j<n-1;j++){
   const z=axis[j];
   if(z<=z0||z>=z1)continue;
   for(let i=1;i<n-1;i++){
    const x=axis[i],k=j*n+i,y=baked[k];
    if(x<=x0||x>=x1||clearance[k]<32||y<48)continue;
    // Feather the catchment boundary. The entire approach, road and
    // shoulder are outside the convolution, even on the coarser grid.
    const support=Math.min(1,(x-x0)/24,(x1-x)/24,(z-z0)/24,(z1-z)/24,
     (clearance[k]-32)/17,(y-48)/14);
    let total=0,height=0;
    let left=i,top=j;
    while(left>1&&x-axis[left-1]<19)left--;
    while(top>1&&z-axis[top-1]<19)top--;
    for(let b=top;b<n-1&&axis[b]-z<19;b++){
     const dz=axis[b]-z;
     for(let a=left;a<n-1&&axis[a]-x<19;a++){
      const dx=axis[a]-x,weight=1-(dx*dx+dz*dz)/361;
      if(weight<=0)continue;
      const mass=weight**3*(axis[a+1]-axis[a-1])*(axis[b+1]-axis[b-1]);
      total+=mass;
      height+=mass*baked[b*n+a];
     }
    }
    const change=height/total-y;
    const influence=.69-.23*Math.tanh(change*.73);
    rows.push(k);next.push(y+change*influence*support*support*(3-2*support));
   }
  }
  // Commit only after sampling the whole patch. The visible triangles and
  // the shared sampler always get the same rounded single-precision height.
  for(let u=0;u<rows.length;u++)positions[3*rows[u]+1]=baked[rows[u]]=next[u];
 }
}

// Headwater scarps are the sum of a regional survey, the road bench and
// several intersecting Blender surfaces. Relax their *assembled* grade.
// Integrate across physical distances rather than a number of samples so
// the two tessellations share the same wetland, ramp and valley openings.
export function settleBayinPass(axis,baked,positions,clearance){
 fairBayinSaddles(axis,baked,positions,clearance);
 const n=axis.length;
 // Upper pass and its main right-bank tributary. Leave the standing pools,
 // Kaidu crossing and the edge of the graded racing ribbon untouched.
 relax(-724,518,-1200,-573,39,42,73,.74);
 relax(105,968,175,786,24,26,36,.59);
 function relax(x0,x1,z0,z1,radius,toe,crest,strength){
  const first=axis.findIndex(q=>q>=x0),end=axis.findIndex(q=>q>=x1);
  const begin=axis.findIndex(q=>q>=z0),last=axis.findIndex(q=>q>=z1);
  const span=end-first;
  if(first<0||span<=0||begin<0||last<=begin)return;
  // Factor the area integral into two one-dimensional traversals. Reuse
  // the weights across the grid as both axes have the same sample pitch.
  const weights=[];
  for(let i=0;i<n;i++){
   if((i<first||i>=end)&&(i<begin||i>=last))continue;
   const links=[];
   let j=Math.max(1,i),total=0;
   while(j>1&&axis[i]-axis[j-1]<radius)j--;
   for(;j<n-1&&axis[j]-axis[i]<radius;j++){
    const t=(axis[j]-axis[i])/radius;
    const area=(axis[j+1]-axis[j-1])*(1-t*t)**3;
    links.push(j,area);
    total+=area;
   }
   for(let m=1;m<links.length;m+=2)links[m]/=total;
   weights[i]=links;
  }
  const rows=new Float32Array(span*n);
  for(let j=0;j<n;j++){
   if(axis[j]<z0-radius||axis[j]>z1+radius)continue;
   for(let i=first;i<end;i++){
    const w=weights[i];let height=0;
    for(let m=0;m<w.length;m+=2)height+=baked[j*n+w[m]]*w[m+1];
    rows[j*span+i-first]=height;
   }
  }
  for(let j=begin;j<last;j++){
   const z=axis[j],w=weights[j];
   for(let i=first;i<end;i++){
    const k=j*n+i,y=baked[k],x=axis[i];
    if(clearance[k]<=23||y<=toe)continue;
    const inset=Math.min(x-x0,x1-x,z-z0,z1-z);
    const edge=Math.min(1,(clearance[k]-23)/22,(y-toe)/(crest-toe),inset/(3*radius));
    let height=0;
    for(let m=0;m<w.length;m+=2)height+=rows[w[m]*span+i-first]*w[m+1];
    // Overlapping scarps give up more material than reaches the active
    // drainage. Leave part of the channel open under the colluvial cover.
    const exposure=strength-.15*Math.tanh(.58*(height-y));
    positions[3*k+1]=baked[k]=y+(height-y)*exposure*edge*edge*(3-2*edge);
   }
  }
 }
}

// The Blender key is relative to the assembled road, valley and survey.
// Its source axes retain the non-uniform terrain pitch. On low, sample the
// same key in metres on the coarser mesh. Never displace the driving ribbon,
// bank shelves at water level or any triangle sitting on the verge.
export function decodeBayinFoothills(bytes,classic=false){
 const data=new DataView(bytes);
 const n=bytes.byteLength>=8?data.getUint32(4,true):0;
 if(n<2||n>1200||bytes.byteLength!==8+4*n+2*n*n||data.getUint32(0)!==0x42594632)
  throw new Error('Invalid Bayanbulak foothills');
 const source=new Float32Array(bytes,8,n),lift=new Int8Array(bytes,8+4*n,n*n);
 const soil=new Uint8Array(bytes,8+4*n+n*n);
 if(source[0]!==-bayinExtent||source[n-1]!==bayinExtent||
  source.some((x,i)=>i&&!(x>source[i-1])))throw new Error('Invalid Bayanbulak slope spacing');
 function soilAt(a,u,v,out,k){
  // Unpack before interpolation. Otherwise a high humidity value in one
  // cell bleeds into the unrelated scree nibble on its neighbour.
  const b=soil[a],c=soil[a+1],d=soil[a+n],e=soil[a+n+1];
  out[k]=Math.round(17*((1-v)*((1-u)*(b>>4)+u*(c>>4))+v*((1-u)*(d>>4)+u*(e>>4))));
  out[k+1]=Math.round(17*((1-v)*((1-u)*(b&15)+u*(c&15))+v*((1-u)*(d&15)+u*(e&15))));
 }
 function weather(axis,ground,positions,clearance){
  if(!classic)settleBayinPass(axis,ground,positions,clearance);
  const w=axis.length;
  const index=new Uint16Array(w),fraction=new Float32Array(w);
  for(let i=0,j=0;i<w;i++){
   while(j<n-2&&source[j+1]<axis[i])j++;
   index[i]=j;
   fraction[i]=Math.min(1,Math.max(0,(axis[i]-source[j])/(source[j+1]-source[j])));
  }
  // The first two channels are filled with local grazing cover later.
  // The same four bytes go straight to the terrain's existing attribute.
  const pasture=weather.pasture=new Uint8Array(w*w*4);
  for(let z=0,k=0;z<w;z++){
   const row=index[z]*n,v=fraction[z];
   for(let x=0;x<w;x++,k++){
    const u=fraction[x],a=row+index[x];
    soilAt(a,u,v,pasture,4*k+2);
    if(clearance[k]<=24||ground[k]<=23.5)continue;
    const change=(1-v)*((1-u)*lift[a]+u*lift[a+1])+v*((1-u)*lift[a+n]+u*lift[a+n+1]);
    positions[3*k+1]=ground[k]+=change/8;
   }
  }
 }
 function cell(x){
  let lo=0,hi=n-1;
  while(hi-lo>1){
   const mid=(hi+lo)>>1;
   if(source[mid]<=x)lo=mid;else hi=mid;
  }
  return lo;
 }
 // Called once per stand neighbourhood, never from the vehicle update.
 weather.soil=(x,z,out)=>{
  const i=cell(x),j=cell(z);
  const u=Math.max(0,Math.min(1,(x-source[i])/(source[i+1]-source[i])));
  const v=Math.max(0,Math.min(1,(z-source[j])/(source[j+1]-source[j])));
  soilAt(j*n+i,u,v,out,0);
 };
 return weather;
}

export async function loadBayinLandscape(T,{low=false,track}={}){
 const loader=new T.TextureLoader(),suffix=low?'-lo':'';
 const grand=track?.layout==='grand',key=grand?'foothills':'headwaters';
 const original=()=>texture(T,loader,'tianshan-relief'+suffix+'.jpg',T.NoColorSpace);
 const [{sample,complete},slopeMap,ortho,drainage,pasture,pastureRelief,reaches,weatherSlopes]=await Promise.all([
  readField(track),track?texture(T,loader,key+suffix+'.jpg',T.NoColorSpace).catch(()=>null):original(),
  texture(T,loader,'tianshan-sentinel'+suffix+'.webp',T.SRGBColorSpace).catch(()=>{
   const blank=new T.DataTexture(new Uint8Array(4),1,1);
   blank.needsUpdate=true;
   return blank;
  }),
  texture(T,loader,'tianshan-drainage'+suffix+'.webp',T.NoColorSpace).catch(()=>null),
  texture(T,loader,'pasture-90m'+suffix+'.webp',T.SRGBColorSpace,true).catch(()=>null),
  !low?texture(T,loader,'pasture-90m-relief.webp',T.NoColorSpace,true).catch(()=>null):null,
  grand?readLayer(new URL('./bayin/long-reaches.bin.gz',import.meta.url)).then(decodeBayinReaches)
   .catch(error=>{console.warn('Optional Bayanbulak reach geometry unavailable',error);return null;}):null,
  track?readLayer(new URL('./bayin/'+key+'.bin.gz',import.meta.url)).then(bytes=>decodeBayinFoothills(bytes,!grand))
   .catch(error=>{console.warn('Optional Bayanbulak slope geometry unavailable',error);return null;}):null,
 ]);
 sample.measuredDrainage=Boolean(drainage);
 if(track)sample.alluvium=bayinAlluvium(track,sample,reaches);
 // slope-reference.mjs bakes both residuals, the terrace mesh and the
 // measured drainage branch. A partial survey is still usable on its own.
 const assembled=!!(complete&&sample.measuredDrainage&&(!grand||reaches)&&slopeMap&&weatherSlopes);
 if(track&&!assembled)slopeMap?.dispose();
 const relief=!track||assembled?slopeMap:await original();
 if(reaches)sample.pastureCover=bayinPastureCoverField(track);
 if(assembled){
  sample.fairSaddles=weatherSlopes;
  sample.alluvium.soil=weatherSlopes.soil;
 }else if(grand)sample.fairSaddles=settleBayinPass;
 return {sample,relief,ortho,drainage,pasture,pastureRelief,low,gravelBend:grand,assembled};
}

// Precompute the translated x/z sample addresses once per ray. Both axes
// of the regional lattice have the same irregular pitch. The top surface
// is formed by two triangles per cell, never by the unedited DEM underneath.
export function basinHorizon(position,dir,low){
 const n=Math.sqrt(position.count),xyz=position.array;
 if(!Number.isInteger(n))throw Error('Unexpected Bayanbulak terrain lattice');
 const data=new Uint8Array(position.count*2);
 const distances=low?[22,68,174]:[9,22,46,89,155,264];
 const xz=Math.max(.0001,Math.hypot(dir.x,dir.z)),dx=dir.x/xz,dz=dir.z/xz,elevation=dir.y/xz;
 const azimuth=low?[[dx,dz,1],[-dz,dx,0],[-dx,-dz,0],[dz,-dx,0]]:
  [[dx,dz,.72],[.82*dx-.572*dz,.82*dz+.572*dx,.14],[-dz,dx,0],[-dx,-dz,0],
   [dz,-dx,0],[.82*dx+.572*dz,.82*dz-.572*dx,.14]];
 function addresses(offset){
  const cell=new Uint16Array(n),t=new Float32Array(n);
  for(let i=0,j=0;i<n;i++){
   const place=xyz[3*i]+offset;
   while(j<n-2&&xyz[3*j+3]<place)j++;
   cell[i]=j;
   t[i]=Math.min(1,Math.max(0,(place-xyz[3*j])/(xyz[3*j+3]-xyz[3*j])));
  }
  return {cell,t};
 }
 const shadow=new Float32Array(position.count),sky=new Float32Array(position.count);
 const slope=new Float32Array(position.count);
 for(const [u,v,weight] of azimuth){
  slope.fill(0);
  for(const r of distances){
   const x=addresses(u*r),z=addresses(v*r);
   for(let j=0,k=0;j<n;j++){
    const row=z.cell[j]*n,b=z.t[j];
    for(let i=0;i<n;i++,k++){
     const index=3*(row+x.cell[i])+1,opposite=index+3*n+3,a=x.t[i];
     const y=a+b<=1?xyz[index]*(1-a-b)+xyz[index+3]*a+xyz[index+3*n]*b:
      xyz[opposite]*(a+b-1)+xyz[index+3*n]*(1-a)+xyz[index+3]*(1-b);
     slope[k]=Math.max(slope[k],(y-xyz[3*k+1])/r);
    }
   }
  }
  for(let k=0;k<position.count;k++){
   const sin2=slope[k]*slope[k];
   sky[k]+=sin2/(1+sin2);
   shadow[k]+=weight*Math.max(0,Math.min(1,5*(slope[k]-elevation+.08)));
  }
 }
 for(let k=0;k<position.count;k++){
  data[k*2]=255*(1-.87*shadow[k]);
  data[k*2+1]=255*(1-Math.min(.67,sky[k]*(low?.34:.25)));
 }
 return data;
}

export function basinVisibility(T,group,material,sample,dir,low,datum){
 const tiles=group.children.filter(o=>o.material===material&&o.geometry?.attributes.survey95);
 if(!tiles.length)return;
 const {position}=tiles[0].geometry.attributes;
 const data=basinHorizon(position,dir,low),h={},deposit=new Uint8Array(position.count*4);
 const meadow=new Uint8Array(position.count*3),roots={};
 const pasture=sample.fairSaddles?.pasture??new Uint8Array(position.count*4);
 for(let i=0;i<position.count;i++){
  const x=position.getX(i),z=position.getZ(i);
  const westCuts=bayinWesternSlope(x,z);
  if(datum&&sample.alluvium&&Math.abs(x)<1050&&(Math.abs(z)<1060||westCuts)&&position.getY(i)<(westCuts?211:143)){
   const site=sample.alluvium(x,z,position.getY(i),datum.near(x,z).d,h);
   const growth=255*Math.max(0,Math.min(1,(143-position.getY(i))/52));
   deposit[i*4]=growth*site.damp;
   deposit[i*4+1]=Math.max(growth*site.sediment,westCuts?237*site.returnFines:0);
   deposit[i*4+2]=growth*site.riparian;
   deposit[i*4+3]=255*site.incision;
   meadow[i*3]=255*site.meadowCover;
   meadow[i*3+1]=255*site.meadowMud;
   meadow[i*3+2]=255*site.meadowSilt;
   const rootFootprint=x>174&&x<976&&z>-660&&z<-67||
    x> -337&&x<796&&z> -1058&&z< -500||x>174&&x<846&&z>146&&z<395||
    x>435&&x<858&&z>546&&z<872;
   if(sample.pastureCover&&rootFootprint){
    sample.pastureCover(x,z,roots);
    const margin=1-Math.min(1,site.incision*.65+site.sediment*.48);
    pasture[i*4]=255*roots.cover*margin;
    pasture[i*4+1]=255*roots.shelter*margin;
   }
  }
 }
 const field=new T.Uint8BufferAttribute(data,2,true);
 const habitats=new T.Uint8BufferAttribute(deposit,4,true);
 const meadowBeds=new T.Uint8BufferAttribute(meadow,3,true);
 const rootedPasture=new T.BufferAttribute(pasture,4,true);
 for(const tile of tiles){
  tile.geometry.setAttribute('basinHorizon',field);
  tile.geometry.setAttribute('basinHabitat',habitats);
  tile.geometry.setAttribute('basinMeadow',meadowBeds);
  tile.geometry.setAttribute('basinPasture',rootedPasture);
 }
 return field;
}

export function applyBayinLandscape(T,material,{relief,ortho,drainage,horizon,pasture,pastureRelief,gravelBend,assembled}){
 const old=material.onBeforeCompile,cache=material.customProgramCacheKey.bind(material);
 const hydro=drainage??new T.DataTexture(new Uint8Array(4),1,1);
 hydro.needsUpdate=true;
 material.customProgramCacheKey=()=>cache()+'|bayin-foothills'+(pasture?'|aerial-pasture':'')+(pastureRelief?'|pasture-normal':'')+(gravelBend?'|gravel-bend':'')+(assembled?'|assembled':'');
 material.onBeforeCompile=function(shader,renderer){
  old.call(this,shader,renderer);
  if(horizon){
   shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
    attribute vec2 basinHorizon;attribute vec4 basinHabitat,basinPasture;attribute vec3 basinMeadow;
    varying vec2 basinLight;varying vec4 rootedGrass,localWetland;varying vec3 meadowGround;`)
    .replace('#include <begin_vertex>','#include <begin_vertex>\nbasinLight=basinHorizon;localWetland=basinHabitat;meadowGround=basinMeadow;rootedGrass=basinPasture;');
   shader.fragmentShader='varying vec2 basinLight;varying vec4 rootedGrass,localWetland;varying vec3 meadowGround;\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
    reflectedLight.indirectDiffuse*=basinLight.y;
    reflectedLight.directDiffuse*=basinLight.x;
    reflectedLight.directSpecular*=basinLight.x;`);
  }
  shader.uniforms.bayinMeasure={value:relief};
  shader.uniforms.bayinCover={value:ortho};
  shader.uniforms.bayinDrainage={value:hydro};
  if(pasture)shader.uniforms.bayinPasture={value:pasture};
  if(pastureRelief)shader.uniforms.bayinPastureN={value:pastureRelief};
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
   #define BAYIN_CATCHMENT
   uniform sampler2D bayinMeasure,bayinCover,bayinDrainage;
   ${gravelBend?bayinTerraceShader:''}
   ${pasture?'uniform sampler2D bayinPasture;':''}
   ${pastureRelief?'uniform sampler2D bayinPastureN;':''}`)
   .replace('#include <roughnessmap_fragment>', `
    // One cover decision for the valley floor, scarps and divides. The cut,
    // gravel, turf and water table have the same support as the sculpt.
    vec2 bayinUV=(wp.xz+2040.)/4080.;
    float bayinMeasureMix=vSurvey95.x*(1.-smoothstep(.467,.50,max(abs(bayinUV.x-.5),abs(bayinUV.y-.5))));
    // Align the first and last DEM vertices with texel centres. A half
    // sample is several metres on the low tier.
    vec2 measureSize=vec2(textureSize(bayinMeasure,0));
    vec2 gradeUV=(bayinUV*(measureSize-1.)+.5)/measureSize;
    vec3 bayinSlope=(texture2D(bayinMeasure,gradeUV).rgb*255.-128.)/127.;
    vec3 bayinN=normalize(vec3(bayinSlope.x,sqrt(max(.004,1.-dot(bayinSlope.xy,bayinSlope.xy))),bayinSlope.y));
    vec3 flow=texture2D(bayinDrainage,bayinUV).rgb;
    vec4 satellite=texture2D(bayinCover,bayinUV);
    vec4 habitat=${horizon?'localWetland':'vec4(0.)'};
    vec3 meadowBed=${horizon?'meadowGround':'vec3(0.)'};
    vec4 grass=${horizon?'rootedGrass':'vec4(0.)'};
    const vec3 photopic=vec3(.213,.715,.072);
    float bayinRange=length(vViewPosition);
    float bayinClose=1.-smoothstep(33.,118.,bayinRange);
    float bayinAgreement=smoothstep(.64,.92,dot(terrainAxis,bayinN));
    // Each slope map is relative to its own alignment. A partial survey
    // falls back to the unedited DEM, weighted outside the road grade.
    float gradeWeight=bayinAgreement*${assembled?'(.85+.15*bayinMeasureMix)':'bayinMeasureMix'};
    vec3 hillside=normalize(mix(terrainAxis,bayinN,gradeWeight*.81));
    // The vegetation responds to the broader slope as well as the
    // fractured normal. A single chip cannot clear an entire terrace.
    float face=1.-mix(hillside.y,terrainAxis.y,.28);
    // Exposure changes with aspect. North-facing slopes retain meadow
    // and thaw water even above the warmer, gravelly south-facing fans.
    float sunward=smoothstep(-.39,.63,dot(hillside.xz,vec2(-.866,-.50)));
    float bankShape=mix(-vLandCurvature,bayinSlope.z,gradeWeight);
    float recess=smoothstep(.035,.73,-bankShape);
    float shoulder=smoothstep(.06,.84,bankShape);
    // The second pair is runoff and talus settled on this exact grade.
    // The older DEM flow remains valid on classic and outside the valley.
    float seep=smoothstep(.085,.62,grass.z);
    float drift=smoothstep(.042,.32,grass.w);
    float waterTable=max(max(meadowBed.y,habitat.z),max(habitat.x,.74*seep));
    float turfShelf=max(grass.y,meadowBed.x*(1.-habitat.w));
    float terrace=${gravelBend?'bayinTerraceFootprint(wp.xz)':'0.'};
    float bank=smoothstep(.32,.76,.54*habitat.y+.61*meadowBed.z+.23*terrace*habitat.w);
    float runoff=smoothstep(.07,.69,flow.r)*bayinMeasureMix;
    float fan=max(max(.58*flow.g*bayinMeasureMix,bank),.83*drift);
    float frost=smoothstep(107.,184.,wp.y+18.*sunward+16.*grit);
    float exposed=smoothstep(.074,.32,face);

    // Fine turf, the valley catchments and broad pastures retain separate
    // lengths. Elevation contributes to habitat, never to a shearing UV.
    vec2 acrossWind=mat2(.906,.423,-.423,.906)*wp.xz;
    float vale=rgNoise(acrossWind*vec2(.008,.013)+vec2(.27*broadN,.35*fineN));
    float swale=rgNoise(acrossWind*vec2(.026,.048)+vec2(.57*vale,.51*broadN));
    float fleece=rgNoise(mat2(.077,-.109,.109,.077)*wp.xz+vec2(.58*swale,.31*fineN));
    float heath=.37*swale+.41*vale+.22*fleece;
    float scanMix=smoothstep(.30,.68,.69*swale+.31*vale);
    vec3 pastureSample=vec3(.071);
    vec2 bayinSwardSlope=vec2(0.);
    float swardRoughness=.90;
    ${pasture?`
    mat2 turn=mat2(.823,.568,-.568,.823),crosswind=mat2(.204,-.979,.979,.204);
    vec2 scanUV=turn*wp.xz/90.+vec2(.38,.61);
    vec2 otherUV=crosswind*wp.xz/90.+vec2(.71,.26);
    pastureSample=mix(texture2D(bayinPasture,scanUV).rgb,texture2D(bayinPasture,otherUV).rgb,scanMix);
    ${pastureRelief?`
    vec3 normA=texture2D(bayinPastureN,scanUV).rgb,normB=texture2D(bayinPastureN,otherUV).rgb;
    bayinSwardSlope=mix(transpose(turn)*(vec2(1.,-1.)*((normA.rg*255.-128.)/111.)),
                      transpose(crosswind)*(vec2(1.,-1.)*((normB.rg*255.-128.)/111.)),scanMix);
    swardRoughness=clamp(.42+.56*mix(normA.b,normB.b,scanMix),.70,.98);
    `:''}
    `:''}
    float turfGrain=clamp((dot(pastureSample,photopic)-.068)*15.,-.62,.83);
    // Rocky Terrain 02 contains both low mat and emergent pale heads.
    // Retain that structure only in the turf, not as an overall tint.
    float thatch=smoothstep(-.008,.018,pastureSample.r-pastureSample.g);
    float closeField=bayinClose*(1.-smoothstep(.025,.20,face));
    float stems=clamp((dot(aa,photopic)-.32)*3.,-.58,.65)*closeField;
    float gravel=clamp((dot(bb,photopic)-.075)*7.,-.49,.79)*closeField;
    float fracture=clamp((dot(diffuseColor.rgb,photopic)-.12)*3.,-.31,.58);
    #ifdef AERIAL_MOUNTAIN
     // The scan contains long straight light/dark contacts. A second
     // independent strike breaks these before they select the soil class.
     ${pastureRelief?`
     vec3 seamPoint=wp/terrainAerialInfo.x;
     vec3 secondStone=texture2D(terrainAerial,seamPoint.zy+vec2(.16,.71)).rgb*basisW.x+
       texture2D(terrainAerial,mat2(.583,.812,-.812,.583)*seamPoint.xz+vec2(.82,.43)).rgb*basisW.y+
       texture2D(terrainAerial,seamPoint.xy+vec2(.26,.94)).rgb*basisW.z;
     float opposing=clamp((dot(secondStone,photopic)-.112)*5.8,-.53,.68);
     `:'float opposing=.66*turfGrain+.24*grit;'}
     float primary=clamp((aerialLuma-.112)*5.8,-.53,.68);
     fracture=mix(primary,opposing,.38+.26*swale);
    #endif

    // Three orthogonal views of the rock scan, each with the same scale
    // and tangent frame. Its relief only emerges through the turf where
    // the settled slope allows it. Do not stretch an overhead image over
    // steep terrain by adding height to both texture coordinates.
    float vein=0.;
    ${pastureRelief?`
    mat2 across=mat2(.833,.553,-.553,.833);
    vec3 directions=pow(abs(hillside),vec3(3.));
    directions/=dot(directions,vec3(1.));
    vec2 bedX=across*wp.zy/15.7+vec2(.03,.57);
    vec2 bedY=across*wp.xz/15.7+vec2(.39,.65);
    vec2 bedZ=across*wp.xy/15.7+vec2(.66,.11);
    vec3 ledgeX=texture2D(clR,bedX).rgb,ledgeY=texture2D(clR,bedY).rgb,ledgeZ=texture2D(clR,bedZ).rgb;
    vec3 seam=texture2D(clA,bedX).rgb*directions.x
      +texture2D(clA,bedY).rgb*directions.y+texture2D(clA,bedZ).rgb*directions.z;
    vein=clamp((dot(photopic,seam)-.069)*24.,-.70,.93);
    `:''}

    // Valley-bottom sedge continues up the heads of concave tributaries.
    // Convex noses lose turf first. A rocky outer fan still has a green
    // core below the thaw line, where its drainage reaches gentler ground.
    float crop=satellite.a*clamp((satellite.g-satellite.r)*5.,-.15,.27);
    float discharge=max(max(runoff*(.46+.54*recess),.72*recess),seep);
    float recharge=discharge*(1.-.82*exposed);
    float floodToe=(1.-smoothstep(21.5,30.3,wp.y))*(1.-smoothstep(.095,.38,face));
    // Height alone used to turn the entire floodplain into a single
    // saturated material. Split dry crests, lee grass and sedge by the
    // up-valley catchment, wind shelter and the grain of the actual scan.
    float spring=max(max(waterTable,.64*turfShelf),max(.83*recharge,
      floodToe*(.24+.37*swale+.21*recess-.22*shoulder)));
    float renewal=.43*heath+.23*broadN+.14*(1.-sunward)+.17*crop-.24*shoulder;
    renewal+=.073*turfGrain-.16*thatch+.053*stems-.13*drift;
    // A winter flood leaves pale windrows on convex banks and fed
    // pastures in the hollows. Avoid colouring every exposed hillside
    // like a flat ortho. Break up the terrace boundary with the pasture
    // survey in its own tangent frame, preserving long avalanche tracks.
    float alpineMeadow=(1.-smoothstep(.075,.32,face+.016*vein-.058*seep))
      *(1.-smoothstep(68.,138.,wp.y-23.*recess+18.*sunward));
    float snowmelt=max(max(.71*recess,.84*seep),.65*runoff);
    float ripples=rgNoise(1.61*scanMix+mat2(.048,.057,-.057,.048)*wp.xz+swale);
    float leeward=smoothstep(.23,.76,.31*heath+.43*vale+.26*ripples-.10*shoulder);
    float greenup=alpineMeadow*(.32+.38*leeward+.29*snowmelt+.18*waterTable);
    float growth=smoothstep(.29,.74,renewal+.41*spring+.11*grass.x-.30*frost+.245*greenup);
    float wet=smoothstep(.47,1.04,spring+.11*fleece+.12*turfGrain-.10*shoulder);
    float husk=smoothstep(.18,.79,.39*sunward+.24*fleece+.19*vale+.18*shoulder+.19*thatch-.31*spring);
    vec3 grazed=mix(vec3(.078,.094,.021),vec3(.202,.150,.038),husk);
    vec3 green=mix(vec3(.046,.088,.019),vec3(.116,.186,.031),heath);
    float swath=smoothstep(.20,.88,.62*swale+.22*ripples+.16*sunward+.13*turfGrain);
    green=mix(green,mix(vec3(.032,.079,.017),vec3(.124,.167,.024),swath),.83*greenup);
    vec3 tuft=mix(grazed,green,growth);
    tuft=mix(tuft,mix(vec3(.023,.068,.016),vec3(.063,.123,.018),swale),.80*wet);
    tuft*=mix(vec3(1.),vec3(.91,.98,.90),greenup);
    // Leave the stone scan out of vegetated soil. Near the camera use
    // metre-scale dried stems, then a larger grass-and-tussock footprint.
    tuft*=clamp(1.+.72*turfGrain+.62*stems+.15*(thatch-.5),.32,1.84);
    tuft*=(1.-.38*grass.x)*(.77+.43*fleece)*(.96+.15*swale);

    // Isolated exposures coalesce into fractured walls above the grass.
    // A separate, warmer talus apron settles below the outcrop. Soil,
    // exposed bedrock and frozen crests share the same chipped boundary.
    float chips=.11*turfGrain+.062*fracture+.065*vein+.04*gravel;
    float strip=face+.070*shoulder+.069*habitat.w+.05*flow.b+.25*frost+chips;
    float soilLoss=strip-.11*spring-.036*heath-.14*floodToe+.031*drift;
    // The shorter survey cuts expose freshly fractured rock above the
    // meadow. Let the captured cracks break up the boundary, including
    // on shallow shoulders where the large-scale normal is still smooth.
    float joint=smoothstep(38.,87.,wp.y)*smoothstep(.025,.26,face+.056*recess);
    float cleavage=joint*smoothstep(.10,.62,.34*recess+.34*runoff-.67*fracture-.29*vein);
    float bedrock=soilLoss+.17*cleavage-.135*greenup;
    float stoneMask=smoothstep(.17,.446,bedrock);
    // Allow exposed spurs to break tall slopes. At lower elevations
    // keep continuous turf to the toe of all but the steepest scarps.
    float matEdge=smoothstep(.15,.27,face+.077*shoulder+.057*cleavage+chips*.71);
    stoneMask*=mix(1.,matEdge,alpineMeadow);
    float colluvium=.69*fan+.19*shoulder+.27*habitat.w+.21*exposed+.13*sunward-.08*floodToe;
    float apron=smoothstep(.37,.86,colluvium+chips*.86+.093*fracture-.24*spring);
    // Bars below eroded turf occupy the landward side of the waterline.
    // They use the same measured gravel as the unpaved section of road.
    float strand=smoothstep(.24,.76,.69*meadowBed.z+.32*habitat.z+.17*bank+.22*gravel+.10*fleece);
    apron=max(apron,strand*(1.-.60*grass.x));
    float contact=smoothstep(.037,.22,soilLoss)*(1.-stoneMask);
    apron=max(apron,contact*(.30+.34*swale));
    apron*=1.-.55*alpineMeadow*(1.-max(bank,strand));
    float raw=smoothstep(.26,.75,.43*swale+.22*sunward+.19*fleece+.26*fracture+.18*shoulder);
    vec3 stone=mix(vec3(.035,.031,.025),vec3(.144,.106,.073),raw);
    stone=mix(stone,vec3(.10,.097,.084),.23*frost);
    stone*=clamp(1.+1.13*fracture+.79*vein+.24*gravel-.24*discharge-.19*cleavage,.21,1.76);
    vec3 debris=mix(vec3(.070,.047,.024),vec3(.169,.127,.062),heath);
    debris*=clamp(1.+.94*gravel+.42*vein+.61*fracture+.17*turfGrain,.31,1.75)*(1.-.38*wet);
    // A tilted bedding plane emerges and disappears along neighbouring
    // spurs. Exposure and drainage define broad lithological contacts,
    // with angle of repose controlling the transition back into soil.
    float bedHeight=wp.y+.18*wp.x-.073*wp.z+8.4*vale+1.8*vein;
    float unit=rgNoise(vec2(bedHeight*.032,acrossWind.x*.0025)+.34*seep);
    float seamWidth=.19+.21*face;
    float ledges=smoothstep(.45-seamWidth,.45+seamWidth,unit+.15*fracture);
    float scarp=smoothstep(.065,.31,face+.17*cleavage+.08*exposed+.044*vein);
    float lithic=scarp*smoothstep(19.,59.,wp.y);
    vec3 schist=vec3(.43,.50,.56)+vec3(.41,.32,.24)*ledges;
    stone*=mix(vec3(1.),schist,lithic);
    stone*=1.-.21*joint*(1.-smoothstep(.037,.163,abs(unit-.39)));
    debris*=mix(vec3(.81,.83,.84),schist,.48*lithic);
    tuft*=mix(vec3(.98,.98,.97),vec3(.72,.78,.74),smoothstep(.02,.26,face)*(.5+.5*leeward));
    vec3 bed=mix(mix(tuft,debris,apron),stone,stoneMask);
    float slopeFoot=smoothstep(25.,133.,bayinRange);
    float fineSilt=clamp(mix(.37*turfGrain,.37*fracture+.29*vein,max(apron,stoneMask)),-.43,.43);
    bed*=1.+slopeFoot*fineSilt;
    float cold=wp.y+29.*discharge-115.*face-23.*sunward+30.*fracture+18.*grit;
    float snow=smoothstep(177.,237.,cold)*(1.-smoothstep(.30,.59,face));
    float bayinChannel=clamp(.45*recess+.12*runoff+.26*waterTable+.22*grass.x,0.,1.);
    bed=mix(bed,vec3(.52,.57,.61)*(.93+.17*fracture),snow);
    diffuseColor.rgb=mix(diffuseColor.rgb,bed,.95+.03*bayinMeasureMix);
    #include <roughnessmap_fragment>`)
   .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
    float mineralWeight=max(apron,stoneMask);
    roughnessFactor=mix(mix(swardRoughness,roughnessFactor,.42*closeField),roughnessFactor,mineralWeight);
    ${pastureRelief?`
    float ledgeRoughness=.45+.53*dot(directions,vec3(ledgeX.b,ledgeY.b,ledgeZ.b));
    float rockDetail=(1.-smoothstep(208.,704.,bayinRange))*(.19+.73*mineralWeight);
    roughnessFactor=mix(roughnessFactor,ledgeRoughness,rockDetail);
    `:''}
    roughnessFactor=clamp(roughnessFactor*(1.-.24*waterTable),.5,.98);`)
   .replace('#include <clearcoat_normal_fragment_begin>',`
    vec3 bayinViewNormal=normalize(mat3(viewMatrix)*bayinN);
    vec3 broadNormal=normalize(mat3(viewMatrix)*terrainAxis);
    // Reorient the existing scan detail onto the edited surface. Mixing
    // whole normals would erase fine relief on the steepest faces.
    vec3 settled=normalize(mix(broadNormal,bayinViewNormal,gradeWeight*.85));
    vec3 grainVector=normal-broadNormal;
    normal=normalize(settled+grainVector-settled*dot(grainVector,settled));
    ${pastureRelief?`
    vec3 ledge=rgBasis(normal,-vViewPosition,bedZ)*rgNorm(ledgeZ.rg,.91)*directions.z
      +rgBasis(normal,-vViewPosition,bedX)*rgNorm(ledgeX.rg,.91)*directions.x
      +rgBasis(normal,-vViewPosition,bedY)*rgNorm(ledgeY.rg,.91)*directions.y;
    normal=normalize(mix(normal,ledge,rockDetail));
    `:''}
    vec3 slopeView=mat3(viewMatrix)*vec3(bayinSwardSlope.x,0.,bayinSwardSlope.y);
    float tangle=1.44*(1.-.95*mineralWeight)*(1.-smoothstep(84.,327.,bayinRange));
    normal=normalize(normal-tangle*(slopeView-normal*dot(normal,slopeView)));
    #include <clearcoat_normal_fragment_begin>`)
   .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
    reflectedLight.indirectDiffuse*=1.-.43*bayinChannel;`);
 };
 material.needsUpdate=true;
}
