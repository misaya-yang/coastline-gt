// Bayanbulak's measured Tian Shan terrain, layered onto the established course.
import {bayinAlluvium} from './bayin-alluvium.mjs';
import {bayinWesternSlope} from './bayin-return-geology.mjs';
import {bayinTerraceShader} from './bayin-terraces.mjs';
import {decodeBayinReaches} from './bayin-sculpted-reaches.mjs';
import {bayinPastureCoverField} from './bayin-pasture-cover.mjs';

export const bayinExtent=2040;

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
  if(size!==1021||tributaries.byteLength!==count+4||new DataView(tributaries).getUint32(0)!==0x42595432)throw Error('Unexpected Tian Shan tributary size');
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
   .then(bytes=>bytes.byteLength===1021*1021+4?bytes:null).catch(()=>null)
 ]);
 return decodeBayinField(field,patch,tributaries);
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

export async function loadBayinLandscape(T,{low=false,track}={}){
 const loader=new T.TextureLoader(),suffix=low?'-lo':'';
 const [sample,relief,ortho,drainage,pasture,pastureRelief,reaches]=await Promise.all([
  readField(track),texture(T,loader,'tianshan-relief'+suffix+'.jpg',T.NoColorSpace),
  texture(T,loader,'tianshan-sentinel'+suffix+'.webp',T.SRGBColorSpace).catch(()=>{
   const blank=new T.DataTexture(new Uint8Array(4),1,1);
   blank.needsUpdate=true;
   return blank;
  }),
  texture(T,loader,'tianshan-drainage'+suffix+'.webp',T.NoColorSpace).catch(()=>null),
  texture(T,loader,'pasture-90m'+suffix+'.webp',T.SRGBColorSpace,true).catch(()=>null),
  !low?texture(T,loader,'pasture-90m-relief.webp',T.NoColorSpace,true).catch(()=>null):null,
  track?.layout==='grand'?readLayer(new URL('./bayin/long-reaches.bin.gz',import.meta.url)).then(decodeBayinReaches)
   .catch(error=>{console.warn('Optional Bayanbulak reach geometry unavailable',error);return null;}):null,
 ]);
 sample.measuredDrainage=Boolean(drainage);
 if(track)sample.alluvium=bayinAlluvium(track,sample,reaches);
 if(track?.layout==='grand'&&reaches){
  sample.pastureCover=bayinPastureCoverField(track);
  sample.fairSaddles=settleBayinPass;
 }
 return {sample,relief,ortho,drainage,pasture,pastureRelief,low,gravelBend:track?.layout==='grand'};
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
 const meadow=new Uint8Array(position.count*3),pasture=new Uint8Array(position.count*2),roots={};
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
    pasture[i*2]=255*roots.cover*margin;
    pasture[i*2+1]=255*roots.shelter*margin;
   }
  }
 }
 const field=new T.Uint8BufferAttribute(data,2,true);
 const habitats=new T.Uint8BufferAttribute(deposit,4,true);
 const meadowBeds=new T.Uint8BufferAttribute(meadow,3,true);
 const rootedPasture=new T.Uint8BufferAttribute(pasture,2,true);
 for(const tile of tiles){
  tile.geometry.setAttribute('basinHorizon',field);
  tile.geometry.setAttribute('basinHabitat',habitats);
  tile.geometry.setAttribute('basinMeadow',meadowBeds);
  tile.geometry.setAttribute('basinPasture',rootedPasture);
 }
 return field;
}

export function applyBayinLandscape(T,material,{relief,ortho,drainage,horizon,pasture,pastureRelief,gravelBend}){
 const old=material.onBeforeCompile,cache=material.customProgramCacheKey.bind(material);
 const hydro=drainage??new T.DataTexture(new Uint8Array(4),1,1);
 hydro.needsUpdate=true;
 material.customProgramCacheKey=()=>cache()+'|bayin-headwaters'+(pasture?'|aerial-pasture':'')+(pastureRelief?'|pasture-normal':'')+(gravelBend?'|gravel-bend':'');
 material.onBeforeCompile=function(shader,renderer){
  old.call(this,shader,renderer);
  if(horizon){
   shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
    attribute vec2 basinHorizon,basinPasture;attribute vec4 basinHabitat;attribute vec3 basinMeadow;
    varying vec2 basinLight,rootedGrass;varying vec4 localWetland;varying vec3 meadowGround;`)
    .replace('#include <begin_vertex>','#include <begin_vertex>\nbasinLight=basinHorizon;localWetland=basinHabitat;meadowGround=basinMeadow;rootedGrass=basinPasture;');
   shader.fragmentShader='varying vec2 basinLight,rootedGrass;varying vec4 localWetland;varying vec3 meadowGround;\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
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
    vec3 bayinSlope=(texture2D(bayinMeasure,bayinUV).rgb*255.-128.)/127.;
    vec3 bayinN=normalize(vec3(bayinSlope.x,sqrt(max(.004,1.-dot(bayinSlope.xy,bayinSlope.xy))),bayinSlope.y));
    vec3 flow=texture2D(bayinDrainage,bayinUV).rgb;
    vec4 satellite=texture2D(bayinCover,bayinUV);
    vec4 habitat=${horizon?'localWetland':'vec4(0.)'};
    vec3 meadowBed=${horizon?'meadowGround':'vec3(0.)'};
    vec2 grass=${horizon?'rootedGrass':'vec2(0.)'};
    const vec3 photopic=vec3(.213,.715,.072);
    float bayinRange=length(vViewPosition);
    float bayinClose=1.-smoothstep(33.,118.,bayinRange);
    float exposureBand=smoothstep(30.,58.,wp.y);
    float mantle=smoothstep(27.,68.,wp.y);
    // Separate fresh breaks and pale alluvial fans from long, dry ground.
    // Do not crossfade the same soil by altitude alone. West-facing meadow
    // retains root cover below the wind-scoured divide.
    float sourceRock=clamp(.46*flow.b+.47*bayinSlope.z+.18*bayinSlope.y,-.44,.86);
    float runoff=clamp(.66*flow.r-.48*bayinSlope.z,0.,1.)*bayinMeasureMix;
    // A second scale of the measured rib and drainage pattern contributes
    // sub-cell flutes. Mirrored coordinates stay inside the survey field.
    vec2 joint=mat2(.802,.598,-.598,.802)*wp.xz+vec2(.74,-.33)*wp.y;
    vec2 ridgeUv=joint/534.+vec2(.022*broadN,.027*fineN);
    vec2 mirrored=abs(fract(.5*ridgeUv+.5)*2.-1.);
    vec2 region=vec2(.075,.013)+mirrored*vec2(.81,.203);
    vec3 fissure=textureGrad(bayinMeasure,region,dFdx(ridgeUv)*vec2(.81,.203),
      dFdy(ridgeUv)*vec2(.81,.203)).rgb*2.-1.;
    vec2 dip=sign(fract(.5*ridgeUv+.5)-.5);
    vec2 rillSlope=transpose(mat2(.802,.598,-.598,.802))*(fissure.xy*dip);
    float face=1.-terrainAxis.y;
    float sunward=smoothstep(-.35,.62,dot(terrainAxis.xz,vec2(-.79,-.61)));
    float sheetFlow=smoothstep(.041,.55,flow.r)*bayinMeasureMix;
    float concave=smoothstep(.10,.76,-bayinSlope.z)*bayinMeasureMix;
    float hollow=max(concave*.64,smoothstep(.026,.23,vLandCurvature));
    float sheltered=max(hollow*.76,sheetFlow);
    float waterTable=max(max(meadowBed.y,habitat.z),habitat.x);
    float fringe=max(grass.y,meadowBed.x*(1.-habitat.w));
    float lee=max(waterTable,fringe*.82);
    float terrace=${gravelBend?'bayinTerraceFootprint(wp.xz)':'0.'};
    float scarp=max(habitat.w*smoothstep(.01,.24,face),exposureBand*smoothstep(.15,.45,face));
    float bank=smoothstep(.34,.89,.53*habitat.y+.55*meadowBed.z+.23*terrace*habitat.w)*(1.-.67*lee);

    // Scan luminances are linear (Rocky Terrain 02 median .071, Aerial
    // Rocks 02 .100). Reorient the 90 m field across broad drainage divides.
    vec2 acres=vec2(.029*wp.x-.013*wp.z,.041*wp.z+.014*wp.x);
    float swale=rgNoise(acres+vec2(1.41*broadN,.84*fineN));
    float drift=rgNoise(mat2(.116,.064,-.064,.116)*wp.xz+vec2(1.72*swale,.62*grit));
    float heath=smoothstep(.18,.77,.42*swale+.36*drift+.22*broadN);
    float scanMix=smoothstep(.27,.68,.73*swale+.27*drift);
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
    bayinSwardSlope=mix(transpose(turn)*vec2(1.,-1.)*((normA.rg*255.-128.)/111.),
                      transpose(crosswind)*vec2(1.,-1.)*((normB.rg*255.-128.)/111.),scanMix);
    swardRoughness=clamp(.42+.56*mix(normA.b,normB.b,scanMix),.70,.98);
    `:''}
    `:''}
    float bladeLuma=dot(aa,photopic),siltLuma=dot(bb,photopic);
    float turfGrain=clamp((dot(pastureSample,photopic)-.073)*14.,-.53,.74);
    float fineStems=clamp((bladeLuma-.32)*3.0,-.55,.68);
    float gravelGrain=clamp((siltLuma-.081)*6.8,-.47,.81);
    float strata=clamp((dot(diffuseColor.rgb,photopic)-.12)*3.,-.31,.58);
    #ifdef AERIAL_MOUNTAIN
     strata=clamp((aerialLuma-.116)*4.7,-.44,.74);
    #endif

    // The same sheltered hollows carry a saturated sedge margin, drained
    // fescue higher up, then wind-dried needlegrass with broken pale seed.
    float crop=satellite.a*clamp((satellite.g-satellite.r)*5.,-.14,.28);
    float pastureMoisture=smoothstep(.13,.85,.49*heath+.34*(1.-sunward)
       +.35*sheltered+.76*lee+.14*grass.x+.53*crop-.13*exposureBand+.25*turfGrain);
    float oldGrowth=smoothstep(.23,.83,.55*broadN+.45*swale+.23*sunward-.28*lee);
    vec3 hay=mix(vec3(.111,.124,.036),vec3(.272,.180,.060),oldGrowth);
    vec3 wetLeaf=mix(vec3(.043,.076,.022),vec3(.098,.145,.047),heath);
    vec3 tuft=mix(hay,wetLeaf,pastureMoisture);
    float amber=smoothstep(.18,.84,.49*sunward+.24*oldGrowth+.30*drift
        +.16*swale+.25*sourceRock-.40*runoff-.38*lee-.17*crop);
    vec3 stubble=mix(vec3(.100,.109,.045),vec3(.265,.172,.072),amber);
    float rooted=smoothstep(.36,.87,.38*heath+.28*flow.g+.73*runoff+.58*lee+.27*crop);
    vec3 herb=mix(stubble,vec3(.061,.113,.042),rooted);
    tuft=mix(tuft,herb,mantle*.87);
    float peat=smoothstep(.34,.85,waterTable+.23*drift)*(1.-.85*bank);
    tuft=mix(tuft,mix(vec3(.043,.032,.014),vec3(.050,.117,.029),heath),.78*peat);
    tuft*=max(.36,1.+.77*turfGrain+.55*fineStems*bayinClose+.23*strata);
    tuft*=(1.-.37*grass.x)*(.78+.38*drift)*(.89+.16*swale);

    // Raked debris and steep, darker bedrock meet on a broken contact.
    // Triplanar photographs retain detail across the vertical cut as well
    // as its level apron. No single-axis bank projection on oblique walls.
    float scree=clamp(.68*bank+.51*flow.g*bayinMeasureMix+.24*sheltered,0.,1.);
    float ragged=.23*turfGrain+.31*strata+.08*gravelGrain;
    float ridge=smoothstep(83.,172.,wp.y+27.*sunward+21.*grit);
    float stripped=smoothstep(.16,.54,face+.13*scarp+.12*ridge+.08*sunward
       +.08*habitat.w+.15*scree+ragged-.29*lee-.07*heath);
    float bayinRock=max(stripped,smoothstep(.50,.91,scarp+ragged-.39*lee));
    float furrow=clamp(.60*fissure.z+.72*fissure.x-.56*fissure.y,-1.,1.);
    float scarred=smoothstep(.06,.26,face)*smoothstep(37.,74.,wp.y);
    bayinRock=clamp(bayinRock+(furrow-.26)*.41*scarred,0.,1.);
    float lag=clamp(max(scree*(1.-.72*fringe),bank)+.20*sheetFlow,0.,1.);
    vec3 stone=mix(vec3(.096,.082,.069),vec3(.192,.160,.108),.50+.5*grit);
    float rawFace=dot(terrainBase,photopic);
    float contact=mix(.71,1.16,smoothstep(.06,.87,.77*drift+.45*swale-.28*hollow));
    contact*=1.+.43*furrow*(.28+.72*scarred);
    stone*=contact*max(.29,1.+.94*strata+.50*(rawFace-.137)+.19*gravelGrain*bayinClose);
    vec3 sediment=mix(vec3(.094,.070,.043),vec3(.238,.194,.127),heath);
    sediment*=max(.36,1.+.60*gravelGrain+.42*strata+.48*turfGrain)*(1.-.50*waterTable);
    float apron=smoothstep(.27,.85,lag+ragged*.54);
    // At glacial elevations a shallow break exposes mineral soil. The
    // captured 50 m rock and 90 m grass fields provide independent grain.
    float frost=smoothstep(93.,179.,wp.y+17.*sourceRock+23.*sunward+16.*grit);
    float spall=smoothstep(.085,.39,face+.31*frost+.18*habitat.w
      +.13*sourceRock+.13*ragged+.10*furrow-.14*rooted-.23*lee);
    bayinRock=mix(bayinRock,spall,mantle*.89);
    float shale=smoothstep(.17,.85,.43+.26*furrow+.34*sourceRock+.17*grit+.23*strata);
    vec3 exposedStone=mix(vec3(.063,.058,.049),vec3(.236,.169,.100),shale);
    exposedStone=mix(exposedStone,vec3(.135,.118,.10),.34*frost);
    exposedStone*=clamp(.96+.93*strata+.41*gravelGrain+.21*furrow+.31*sourceRock
                  -.27*runoff,.36,1.76);
    stone=mix(stone,exposedStone,.91*mantle);
    // The high pass is a thin, dry loess cover. Allow the contrasting
    // cracks, fans and veinlets to reach the stem layer of the pasture.
    float crust=smoothstep(.013,.20,face+.21*habitat.w);
    float fanFlow=smoothstep(.18,.86,hollow+.18*grit)*(.33+.67*crust);
    vec2 winnow=wp.xz*.078+vec2(.14,-.21)*wp.y;
    float spur=rgNoise(winnow+vec2(.26*swale,.18*sourceRock));
    float cutLine=smoothstep(.24,.66,.49*spur+.46*fanFlow+.12*strata+.32*runoff);
    float worn=smoothstep(.03,.19,face+.095*runoff)*smoothstep(23.,43.,wp.y);
    float shoulder=smoothstep(.04,.34,face+.21*runoff+.12*fanFlow);
    vec3 conglomerate=mix(vec3(.071,.050,.031),vec3(.214,.196,.132),spur);
    conglomerate*=clamp(1.+.82*gravelGrain+.89*strata,.42,1.77);
    stone=mix(stone,conglomerate,.56*cutLine*worn);
    bayinRock=max(bayinRock,.83*shoulder*cutLine);
    float raked=smoothstep(.40,.80,.55*swale+.31*drift+.24*runoff+.33*strata);
    float shingle=clamp(.34*habitat.y+.16*crust+.31*raked-.21*rooted,.0,.79)*mantle;
    float stems=clamp(1.+1.08*turfGrain+.87*strata+.48*gravelGrain,.32,1.76);
    float grazing=smoothstep(.23,.78,.51*drift+.44*swale+.28*grit-.29*runoff);
    vec3 downland=mix(vec3(.045,.078,.018),vec3(.186,.140,.049),grazing);
    tuft=mix(tuft,downland*stems,.58*mantle*(1.-.64*crust));
    tuft=mix(tuft,mix(vec3(.106,.077,.042),vec3(.252,.181,.115),shale),shingle);
    tuft*=1.+(.29*turfGrain+.46*strata+.32*gravelGrain)*mantle;
    stone*=1.+.33*strata+.28*gravelGrain;
    apron=max(apron,.83*mantle*smoothstep(.17,.75,runoff-.17*lee+.18*gravelGrain));
    sediment=mix(sediment,vec3(.174,.141,.091)*(.99+.66*strata+.22*gravelGrain),.55*mantle);
    vec3 bed=mix(mix(tuft,sediment,apron),stone,bayinRock*(1.-.59*bank));
    ${pastureRelief?`
    // The assembled banks diverge from the projected DEM and can turn
    // through 90 degrees. Use three rotated projections for their matching
    // albedo, roughness and normals. Preserve world scale on steep facets.
    mat2 across=mat2(.833,.553,-.553,.833);
    vec3 axis=abs(terrainAxis);
    vec3 directions=axis*axis;
    vec2 bedX=across*wp.zy/21.3+vec2(.03,.57);
    vec2 bedY=across*wp.xz/21.3+vec2(.39,.65);
    vec2 bedZ=across*wp.xy/21.3+vec2(.66,.11);
    vec3 ledgeX=texture2D(clR,bedX).rgb,ledgeY=texture2D(clR,bedY).rgb,ledgeZ=texture2D(clR,bedZ).rgb;
    vec3 seam=texture2D(clA,bedX).rgb*directions.x
      +texture2D(clA,bedY).rgb*directions.y+texture2D(clA,bedZ).rgb*directions.z;
    float middle=(1.-smoothstep(237.,595.,bayinRange))*smoothstep(14.,63.,bayinRange);
    float exposure=clamp(.54*crust+.42*bayinRock+.47*cutLine+.27*apron,0.,1.);
    float vein=clamp((dot(photopic,seam)-.071)*19.6,-.71,1.03);
    bed*=1.+middle*(.23+.51*exposure)*vein;
    `:''}
    float pocket=smoothstep(161.,245.,wp.y-134.*face-25.*sunward+34.*runoff+23.*strata);
    float snow=smoothstep(.25,.88,pocket+.21*sheltered+.25*strata-.13*sunward)
      *smoothstep(108.,154.,wp.y)*(1.-smoothstep(.32,.56,face));
    float bayinChannel=clamp(.40*sheetFlow+.36*hollow+.15*waterTable+.12*grass.x,0.,1.);
    bed=mix(bed,vec3(.54,.59,.63)*(.95+.17*strata),snow);
    diffuseColor.rgb=mix(diffuseColor.rgb,bed,.89+.08*bayinMeasureMix);
    #include <roughnessmap_fragment>`)
   .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
    float mineralWeight=max(apron,bayinRock);
    roughnessFactor=mix(mix(swardRoughness,roughnessFactor,.53*bayinClose),roughnessFactor,mineralWeight);
    ${pastureRelief?`
    float ledgeRoughness=.45+.53*dot(directions,vec3(ledgeX.b,ledgeY.b,ledgeZ.b));
    roughnessFactor=mix(roughnessFactor,ledgeRoughness,middle*exposure);
    `:''}
    roughnessFactor=clamp(roughnessFactor*(1.-.21*waterTable),.5,.98);`)
   .replace('#include <clearcoat_normal_fragment_begin>',`
    vec3 bayinViewNormal=normalize(mat3(viewMatrix)*bayinN);
    float bayinAgreement=smoothstep(.64,.92,dot(terrainAxis,bayinN));
    float measuredNormal=(.35+.48*mantle)*bayinMeasureMix*bayinAgreement
      *(1.-.72*max(fringe,habitat.w));
    normal=normalize(mix(normal,bayinViewNormal,measuredNormal));
    vec3 rillView=mat3(viewMatrix)*vec3(rillSlope.x,0.,rillSlope.y);
    float windWeather=mantle*(.18+.29*spall)*(.77+.34*sheetFlow);
    float microRelief=(.21+.21*scarred)*mineralWeight+windWeather;
    ${pastureRelief?`
    vec3 ledge=rgBasis(normal,-vViewPosition,bedZ)*rgNorm(ledgeZ.rg,.73)*directions.z
      +rgBasis(normal,-vViewPosition,bedX)*rgNorm(ledgeX.rg,.73)*directions.x
      +rgBasis(normal,-vViewPosition,bedY)*rgNorm(ledgeY.rg,.73)*directions.y;
    normal=normalize(mix(normal,ledge,middle*(.22+.59*exposure)));
    `:''}
    normal=normalize(normal+microRelief*(rillView-normal*dot(normal,rillView)));
    vec3 slopeView=mat3(viewMatrix)*vec3(bayinSwardSlope.x,0.,bayinSwardSlope.y);
    float tangle=.86*(1.-.90*mineralWeight)*(1.-smoothstep(86.,351.,bayinRange));
    normal=normalize(normal-tangle*(slopeView-normal*dot(normal,slopeView)));
    #include <clearcoat_normal_fragment_begin>`)
   .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
    reflectedLight.indirectDiffuse*=1.-.43*bayinChannel;`);
 };
 material.needsUpdate=true;
}
