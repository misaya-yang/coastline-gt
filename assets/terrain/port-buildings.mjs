import {exchangeTower,millRoof} from './port-industrial/exchange-roofs.mjs';
import {installRoomDepth,harbourBlocks,installGlazedReflection} from './port-interior.mjs';
import {emitRecessedOffice,emitBondStreet} from './port-facades.mjs';
import {cargoExchangeWarehouse,dispatchUpperDetails,dressFreightEnd,exchangeBacklotBlock} from './port-industrial/backlot.mjs';

// Original Port Meridian building forms. Inputs and facade modules are in metres.
export function meridianDistrict(x,z) {
  const harbor = x < -107 || (x < 27 && z < -212);
  if (harbor) return 'logistics';
  const exchange = Math.hypot((x-250)/254,(z-33)/198);
  return exchange < 1 ? 'exchange' : 'workshops';
}

function exteriorMaterial(T, type, blocks) {
  const offices = type === 'office';
  const blank = type === 'masonry';
  const material = new T.MeshStandardMaterial({
    name: offices ? 'Meridian glazing and spandrels' : 'Meridian painted concrete and glazing',
    roughness: .84, metalness: 0, envMapIntensity: .83
  });
  let concrete=null;
  material.userData.setConcreteMaps=(albedo,relief)=>{
    concrete=[albedo,relief];material.needsUpdate=true;
  };
  material.customProgramCacheKey = () => 'meridian-facade-meters-' + type + !!concrete + '/' + !!blocks;
  material.onBeforeCompile = shader => {
    if(concrete){
      shader.uniforms.meridianPatina={value:concrete[0]};
      shader.uniforms.meridianMineral={value:concrete[1]};
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vMeridianPosition, vMeridianSpan, vMeridianFace, vMeridianOrigin;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vMeridianPosition=position+.5;
vMeridianFace=abs(normal);
#ifdef USE_INSTANCING
  vMeridianSpan=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
  vMeridianOrigin=instanceMatrix[3].xyz;
#else
  vMeridianSpan=vec3(1.);
  vMeridianOrigin=modelMatrix[3].xyz;
#endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vMeridianPosition, vMeridianSpan, vMeridianFace, vMeridianOrigin;
${concrete?'uniform sampler2D meridianPatina,meridianMineral;':''}
float meridianHash(vec2 p) {
  vec3 a=fract(vec3(p.xyx)*.1031);
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
// Choose the entire number of bays that fits each wall. Roofs and cores have
// their own finish. This keeps apparent floor heights and glass scale stable.
float side=vMeridianFace.x;
vec2 wall=vec2(mix(vMeridianPosition.x,vMeridianPosition.z,side),vMeridianPosition.y);
vec2 span=vec2(mix(vMeridianSpan.x,vMeridianSpan.z,side),vMeridianSpan.y);
float parcel=meridianHash(floor(vMeridianOrigin.xz*.113)+vec2(71.7,19.5));
float banded=${offices?'step(.34,parcel)*(1.-step(.70,parcel))':'0.'};
float curtain=${offices?'step(.70,parcel)':'0.'};
vec2 centres=mix(vec2(${offices?'2.77,3.75':'3.30,3.50'}),vec2(3.89,3.75),banded);
centres.x=mix(centres.x,1.61,curtain);
vec2 bays=max(vec2(1.),floor(.5+span/centres));
vec2 bay=wall*bays;
vec2 localBay=fract(bay);
vec2 pixel=clamp(fwidth(bay)*.67,vec2(.008),vec2(.23));
vec2 opening=vec2(${offices ? '.301,.343' : '.347,.308'});
opening=mix(mix(opening,vec2(.493,.307),banded),vec2(.464,.424),curtain);
vec2 centre=vec2(.5,.541-.045*curtain);
vec2 pane=1.-smoothstep(opening-pixel,opening+pixel,abs(localBay-centre));
float sill=smoothstep(.19,.29,localBay.y);
float id=meridianHash(floor(bay)+floor(vMeridianOrigin.xz)*vec2(.17,.23)+side*11.4);
float elevation=meridianHash(floor(vMeridianOrigin.xz*.17)+side*9.5);
float edge=min(wall.x,1.-wall.x)*span.x;
float spine=smoothstep(.77,.81,wall.x)*(1.-smoothstep(.30,.55,elevation))*(1.-banded*.84);
float frame=(1.-smoothstep(.024,.052+pixel.x,abs(localBay.x-.50)))*(1.-curtain);
float inset=smoothstep(.12,.33,edge)*(1.-.80*frame);
float glass=${blank?'0.':'pane.x*pane.y*(1.-vMeridianFace.y)*(1.-spine)*inset'};
vec3 glassColor=mix(vec3(.028,.037,.041),vec3(.085,.111,.117),.25+.61*id)*(.71+.26*sill);
glassColor=mix(glassColor,vec3(.047,.066,.067)*(.86+.17*id),curtain*.63);
// Some offices have lowered blinds. Most stay dark where the sky reflection
// misses the viewer. Avoid random lit checkerboards through daylight or mist.
float blind=step(.74,id)*smoothstep(.62-id*.19,.73-id*.19,localBay.y)*(1.-.77*curtain);
glassColor=mix(glassColor,vec3(.17,.149,.119),blind*.63);
float rainStreak=.5+.5*sin(bay.x*13.1+vMeridianOrigin.z*.13);
float footer=1.-smoothstep(.05,2.6,wall.y*span.y);
vec2 masonryUV=wall*span/2.10+vMeridianOrigin.xz*.021;
vec3 masonry=diffuseColor.rgb*(.87+.13*id-.24*footer*rainStreak-.13*spine);
vec3 exchangeBelt=mix(vec3(.219,.177,.150),vec3(.101,.124,.129),curtain);
float ledgeShadow=(1.-smoothstep(.12,.23+pixel.y,abs(localBay.y-.191)))*banded;
masonry=mix(masonry,exchangeBelt,.66*banded+.86*curtain);
masonry*=1.-.27*ledgeShadow;
${concrete?`vec3 capture=texture2D(meridianPatina,masonryUV).rgb;
float concreteValue=dot(capture,vec3(.213,.715,.072));
// Broad discolouration remains visible after the real aggregate mips out.
// The dark marks follow joints and drain down from the spandrels.
float wetVein=.62+.21*sin(masonryUV.x*2.13+sin(masonryUV.y*.25))
                     +.17*sin(masonryUV.x*7.67+.57*sin(masonryUV.y*.63));
float flowed=wetVein*(1.-smoothstep(.13,.44,localBay.y));
float roughConcrete=clamp(.56+1.45*concreteValue,.65,1.19)*(1.-.20*flowed);
masonry*=mix(roughConcrete,1.,.80*curtain);`:''}
diffuseColor.rgb=mix(masonry,glassColor,glass);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
${concrete?'roughnessFactor=mix(roughnessFactor,.45+.55*texture2D(meridianMineral,masonryUV).b,.51);':''}
roughnessFactor=mix(roughnessFactor,.27+.18*blind+.05*id,glass);`);
    if(!blank&&blocks){
      installRoomDepth(shader);
      installGlazedReflection(shader,blocks.map);
    }
  };
  return material;
}

const signGlyphs={
  A:'01110/10001/10001/11111/10001/10001/10001',C:'01111/10000/10000/10000/10000/10000/01111',
  D:'11110/10001/10001/10001/10001/10001/11110',E:'11111/10000/10000/11110/10000/10000/11111',
  G:'01111/10000/10000/10111/10001/10001/01110',H:'10001/10001/10001/11111/10001/10001/10001',
  I:'11111/00100/00100/00100/00100/00100/11111',N:'10001/11001/10101/10011/10001/10001/10001',
  P:'11110/10001/10001/11110/10000/10000/10000',R:'11110/10001/10001/11110/10100/10010/10001',
  S:'01111/10000/10000/01110/00001/00001/11110',T:'11111/00100/00100/00100/00100/00100/00100',
  V:'10001/10001/10001/10001/10001/01010/00100'
};

// Small in-world painted job signs, built synchronously so the warehouse
// contracts also work without a canvas, fonts or new image requests.
function depotSign(T,label,col){
  const width=128,height=32,rgba=new Uint8Array(width*height*4),base=new T.Color(col);
  const bg=[Math.round(base.r*255),Math.round(base.g*255),Math.round(base.b*255)];
  const paint=(x,y,r,g,b)=>{
    const i=(x+(height-1-y)*width)*4;
    rgba[i]=r;rgba[i+1]=g;rgba[i+2]=b;rgba[i+3]=255;
  };
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const edge=x<2||y<2||x>width-3||y>height-3;
    const patina=Math.round(4*Math.sin(x*.53+y*1.97)+3*Math.cos(x*.18-y*.64));
    if(edge)paint(x,y,162+patina,153+patina,129+patina);
    else paint(x,y,...bg.map(k=>k+patina));
  }
  const left=Math.floor((width-(label.length*12-2))/2);
  for(let i=0;i<label.length;i++)for(const [y,row] of signGlyphs[label[i]].split('/').entries()){
    for(let x=0;x<5;x++)if(row[x]==='1')for(let a=0;a<2;a++)for(let b=0;b<2;b++){
      paint(left+i*12+x*2+a,9+y*2+b,219,212,183);
    }
  }
  const texture=new T.DataTexture(rgba,width,height);
  texture.name='Meridian depot sign / '+label;texture.colorSpace=T.SRGBColorSpace;
  texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
  return new T.MeshStandardMaterial({map:texture,roughness:.87,metalness:0,envMapIntensity:.59});
}

export function meridianBuildingMaterials(T,low=false) {
  const blocks=low?null:harbourBlocks(T);
  const workshop=exteriorMaterial(T,'workshop',blocks), masonryReturn=exteriorMaterial(T,'masonry');
  const office=exteriorMaterial(T,'office',blocks);
  const applyWorkshopMaps=workshop.userData.setConcreteMaps;
  workshop.userData.setConcreteMaps=(albedo,relief)=>{
    applyWorkshopMaps(albedo,relief);
    masonryReturn.userData.setConcreteMaps(albedo,relief);
    office.userData.setConcreteMaps(albedo,relief);
  };
  return {
    office,low,blocks,
    workshop,masonryReturn,
    glass: new T.MeshStandardMaterial({roughness:.29,metalness:0,envMapIntensity:.85}),
    warmGlazing:new T.MeshStandardMaterial({color:0x7b7563,roughness:.38,emissive:0xb19461,emissiveIntensity:.24}),
    receivingSign:depotSign(T,'RECEIVING',0x727f7b),
    dispatchSign:depotSign(T,'DISPATCH',0x7a7160)
  };
}

export function meridianGableGeometry(T) {
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([
    -.5,-.5,-.5, 0,.5,-.5, .5,-.5,-.5,
    -.5,-.5,.5, 0,.5,.5, .5,-.5,.5
  ],3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute([0,0,.5,1,1,0, 0,0,.5,1,1,0],2));
  geometry.setIndex([0,1,2, 3,5,4, 0,3,4, 0,4,1, 1,4,5, 1,5,2, 0,2,5, 0,5,3]);
  const flat=geometry.toNonIndexed();
  geometry.dispose();
  flat.computeVertexNormals();
  return flat;
}

// The working pier has independent finish from the land, which slopes beneath
// it. Reuse the photographic concrete textures already used by the apron.
export function quayDeckMaterial(T) {
  const material=new T.MeshStandardMaterial({color:0x747774, roughness:.73, envMapIntensity:.43});
  const concrete={value:null}, relief={value:null};
  material.userData.setConcreteMaps=(albedo,normals)=>{
    concrete.value=albedo;relief.value=normals;
    material.needsUpdate=true;
  };
  material.customProgramCacheKey=()=>concrete.value?'quay-working-concrete-scanned':'quay-working-concrete-fallback';
  material.onBeforeCompile=shader=>{
    const scanned=!!concrete.value;
    if(scanned){
      shader.uniforms.quayConcrete=concrete;
      shader.uniforms.quayRelief=relief;
    }
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vQuayLocal;
varying float vQuayHorizontal;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vQuayLocal=position;
vQuayHorizontal=abs(normal.y);`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vQuayLocal;
varying float vQuayHorizontal;
${scanned?'uniform sampler2D quayConcrete,quayRelief;':''}
float quayHash(vec2 k){
  vec3 a=fract(vec3(k.xyx)*.1031);
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float quayNoise(vec2 k){
  vec2 i=floor(k), f=fract(k); f=f*f*(3.-2.*f);
  return mix(mix(quayHash(i),quayHash(i+vec2(1.,0.)),f.x),
             mix(quayHash(i+vec2(0.,1.)),quayHash(i+vec2(1.)),f.x),f.y);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec2 p=vQuayLocal.xz;
vec2 joinGrid=p/vec2(4.80,5.55);
vec2 joinWidth=fwidth(joinGrid);
vec2 edge=abs(fract(joinGrid+.5)-.5);
float slabSeam=1.-min(smoothstep(.003,.008+joinWidth.x,edge.x),
                      smoothstep(.003,.008+joinWidth.y,edge.y));
float slab=quayHash(floor(joinGrid+.5));
float stain=quayNoise(p*vec2(.47,.12)+vec2(6.1,-1.));
float seaward=1.-smoothstep(.4,3.75,p.x+25.);
float railBand=1.-smoothstep(.14,.68,abs(p.x-13.8));
float axleWear=(1.-smoothstep(.36,1.46,min(abs(p.x-18.3),abs(p.x-21.1))))*(.48+.51*stain);
float loadingZone=smoothstep(104.,113.,p.y)*(1.-smoothstep(184.,190.,p.y));
float dashMask=1.-smoothstep(.52,.79,fract(p.y*.17));
float marker=1.-smoothstep(.037,.068+fwidth(p.x),abs(p.x-23.02));
float wetMix=(.12+.42*stain+.24*seaward+.31*axleWear)*vQuayHorizontal;
vec2 quayUV=vec2(vQuayHorizontal>.9?p.x:vQuayLocal.y,p.y)/2.10;
${scanned?`vec3 mineral=texture2D(quayConcrete,quayUV+vec2(.83,1.5)).rgb;
float washed=dot(vec3(.2126,.7152,.0722),mineral);
diffuseColor.rgb*=clamp(.59+1.33*washed,.7,1.16);`:'diffuseColor.rgb*=.88+.16*stain;'}
diffuseColor.rgb*=mix(vec3(.55,.61,.64),vec3(.84+.18*slab),vQuayHorizontal);
diffuseColor.rgb*=1.-vQuayHorizontal*(.24*slabSeam+.17*railBand+.18*wetMix);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.37,.29,.13),.68*loadingZone*dashMask*marker*vQuayHorizontal);
`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor=mix(roughnessFactor,${scanned?'texture2D(quayRelief,quayUV).b':'roughnessFactor'},.46);
roughnessFactor=mix(roughnessFactor,.38,wetMix);`);
  };
  return material;
}

function transferTower(body,mats,lot){
  const {x,y,z,w,d,height,floor,kind}=lot;
  const {stone,iron,sheet,office,masonryReturn,warmGlazing,blocks}=mats;
  const tides=kind==='marine-insurance';
  const masonry=tides?0x918a79:0x838e8e,trim=tides?0x8d8070:0x636f6b;
  const podium=4.46,lower=Math.round(height/floor*(tides?.71:.64))*floor;
  const top=podium+height,step=podium+lower;
  const upperW=w*(tides?.67:.74),upperD=d*(tides?.68:.64);
  const sx=tides?w*.102:-w*.092,sz=tides?-d*.073:d*.103;
  body('transfer tower stone plinths',stone,0,.199,0,w+.18,1.15,d+.31,0x878172);
  body('transfer tower tall arcade',masonryReturn,0,podium*.47,0,w*.91,podium*.89,d*.92,masonry);
  body('exchange office podium canopy',stone,0,podium-.19,0,w+.61,.35,d+.69,trim);
  body('transfer tower street shaft',office,0,podium+lower*.5,0,w,lower,d,masonry);
  body('transfer tower upper setbacks',office,sx,(step+top)/2,sz,upperW,top-step,upperD,tides?0x9d9079:0x7c8989);
  blocks?.add(x,y+step,z,w,d,masonry);
  blocks?.add(x+sx,y+top,z+sz,upperW,upperD,masonry);
  // Real stone belts shelter the windows and form a large shadow under the
  // upper setback.  Columns continue to the base independently of the glass.
  for(const [W,D,X,Z,bottom,roof] of [[w,d,0,0,podium,step],[upperW,upperD,sx,sz,step,top]]){
    body('transfer tower overhanging cornices',stone,X,roof+.025,Z,W+.52,.35,D+.52,trim);
    for(const face of [-1,1]){
      const corner=tides?.434:.473;
      for(const u of [-corner,corner]){
        body('transfer tower continuous corner piers',masonryReturn,X+face*(W*.50+.085),(roof+bottom)*.5,
          Z+D*u,.64,roof-bottom,.77,masonry);
        body('transfer tower continuous corner piers',masonryReturn,X+W*u,(roof+bottom)*.5,
          Z+face*(D*.50+.055),.81,roof-bottom,.57,masonry);
      }
      const div=tides?4:3;
      for(let i=1;i<div;i++){
        const t=i/div-.5,offset=tides?.19:.36;
        body('transfer tower tall glazed bays',stone,X+face*(W*.50+offset),(roof+bottom)*.5,Z+t*D,
          tides?.55:.85,roof-bottom-.27,tides?.38:.30,trim);
        if(!tides)body('transfer tower tall glazed bays',stone,X+t*W,(roof+bottom)*.5,Z+face*(D*.5+offset),
          .31,roof-bottom-.27,.76,trim);
      }
      if(tides){
        body('transfer tower suspended gutter ledges',stone,X,(roof+bottom)*.5,Z+face*(D*.50+.291),
          W+.38,.227,.66,trim);
      }
    }
  }
  const loftW=upperW*(tides?.73:.52),loftD=upperD*(tides?.50:.75);
  const loftX=sx+upperW*(tides?-.05:.19),loftZ=sz+upperD*(tides?-.126:.0);
  const rise=tides?4.71:5.13;
  body('transfer tower lifted rooftop workshops',tides?masonryReturn:sheet,loftX,top+rise/2,loftZ,loftW,rise,loftD,masonry);
  body('transfer tower weather-capped roof',stone,loftX,top+rise+.125,loftZ,loftW+.48,.25,loftD+.44,trim);
  if(tides){
    body('transfer roof clerestory glass',warmGlazing,loftX,top+rise-1.26,loftZ+loftD*.5+.091,loftW*.79,.64,.197,0x7e8173);
    for(let i=-2;i<=2;i++)body('transfer tower rooftop casements',iron,loftX+i*loftW*.146,top+rise-1.26,
      loftZ+loftD*.5+.214,.111,.72,.142,0x5d6660);
    body('transfer tower roof stack',masonryReturn,loftX-loftW*.36,top+rise+1.40,loftZ-.17,1.12,2.75,1.31,0x82745d);
    body('transfer tower stack cap',iron,loftX-loftW*.36,top+rise+2.80,loftZ-.17,1.35,.15,1.54,0x595e58);
  }else{
    for(let j=0;j<8;j++)body('transfer tower mechanical louvres',iron,loftX-loftW*.501,top+.82+j*.445,
      loftZ,.35,.126,loftD*.78,0x626d66);
    body('transfer tower shaded aerial support',iron,loftX+loftW*.39,top+rise+1.32,loftZ-.56,.223,2.72,.226,0x656d65);
    body('transfer tower rooftop aerial',iron,loftX+loftW*.39,top+rise+2.33,loftZ-.56,2.94,.10,.12,0x6b746d);
  }
}

function relayHouse(emit,materials,{x,y,z,w,d,floor,stories}){
  const {stone,iron,sheet,office,masonryReturn,glass,warmGlazing}=materials;
  const finishes=new Map([
    [stone,'cast bands'],[iron,'structural steel'],[sheet,'roof flashing'],
    [office,'glazed upper shell'],[masonryReturn,'solid walls'],[glass,'glazing'],[warmGlazing,'transoms']
  ]);
  // One instanced batch per finish across all the openings and structural
  // pieces of this parcel. It remains in sight from North Transfer.
  const body=(_part,material,...dimensions)=>
    emit('relay house / '+finishes.get(material),material,...dimensions);
  const lower=5,plinth=4.23,belt=plinth+lower*floor,crown=plinth+stories*floor;
  const stonework=0x9e9685,trim=0x7c7f71,centralW=w*.72,centralD=d*.74;
  body('relay house raised landing',stone,0,.13,0,w+.48,1.31,d+.57,0x847e70);
  emitRecessedOffice(body,materials,
    {y:.28,w,d,stories:1,floor:plinth-.28,facade:masonryReturn,wall:stonework,style:6});
  emitRecessedOffice(body,materials,
    {y:plinth,w:w*.94,d:d*.95,stories:lower,floor,facade:masonryReturn,wall:stonework,style:6});
  body('relay house plinth lintel',stone,0,plinth-.04,0,w+.56,.35,d+.51,trim);
  body('relay house upper shoulder',stone,0,belt+.018,0,w+.31,.37,d+.52,trim);
  body('relay house stepped extension',office,w*.082,(belt+crown)*.5,-d*.059,
    centralW,crown-belt,centralD,0x6d7f81);
  body('relay house terrace screen',iron,w*.082,belt+.56,-d*.059,centralW+.41,1.10,centralD+.39,0x5e6e68);
  body('relay house cap',stone,w*.082,crown,-d*.059,centralW+.65,.39,centralD+.60,trim);
  body('relay house rooftop lift overrun',masonryReturn,w*.138,crown+1.44,-d*.115,w*.31,2.84,d*.39,0x8e9181);
  body('relay house roof flashing',sheet,w*.138,crown+2.89,-d*.115,w*.34,.18,d*.43,trim);
  materials.blocks?.add(x,y+belt,z,w*.94,d*.95,stonework);
  materials.blocks?.add(x+w*.082,y+crown,z-d*.059,centralW,centralD,0x6d7f81);

  // West is the public street front. The taller, narrow openings at the
  // return are joined to the side by a layered stone bracket canopy.
  const front=-w*.5,door=d*.185;
  body('relay house vestibule liner',iron,front-.081,2.32,door,.29,3.36,4.45,0x525b51);
  body('relay house vestibule glazing',glass,front-.249,1.88,door,.16,2.59,4.11,0x687876);
  body('relay house glazed transom',warmGlazing,front-.232,3.47,door,.121,.67,4.07,0x8b8775);
  body('relay house canopy fascia',iron,front-.79,4.02,door,1.70,.28,5.15,0x5d6e67);
  body('relay house canopy limestone cap',stone,front-.82,4.192,door,1.79,.16,5.34,0x898777);
  for(const t of [-1,1]){
    body('relay house stone canopy bracket',stone,front-.40,3.75,door+t*2.09,.87,.55,.33,trim);
    body('relay house door stiles',iron,front-.353,1.91,door+t*.72,.093,2.51,.091,0x515b54);
    body('relay house left and right return piers',masonryReturn,front+.08,(belt+plinth)*.5,d*.417*t,
      .63,belt-plinth,.89,stonework);
  }
}

/**
 * Emit each building into the shared instanced batches. The former parcel
 * grid defines the outer footprint and preserves the route/prop clearance.
 * The footprint never grows by more than the previous 1.25m podium allowance.
 */
export function buildMeridianParcel({block,inst,local}, materials, lot) {
  const {origin,width:w,depth:d,height,cladding,plantX,plantWidth,antenna,nearTrack,nearestRoad}=lot;
  const [x,,z]=origin;
  const {stone,iron,sheet,office,workshop,masonryReturn,glass,warmGlazing,receivingSign,dispatchSign}=materials;
  const variant=Math.abs(Math.floor(x*71.19+z*107.03))%9;
  const district=meridianDistrict(x,z);
  const body=(key,mat,dx,y,dz,sx,sy,sz,color)=>block('Meridian / '+key,mat,origin,dx,y,dz,sx,sy,sz,color);
  const chandlery=x>148&&x<161&&z>-356&&z<-343;
  const refrigeration=x>103&&x<117&&z>-309&&z<-297;
  if(district==='workshops'&&(chandlery||refrigeration)){
    cargoExchangeWarehouse(body,materials,{w,d,refrigeration});
    return district;
  }
  const baseGround=-.62;
  const northWorks=district==='workshops'&&x>-106&&x<26&&z>83&&z<268;
  if(northWorks){
    const plant=z>152&&z<196&&x<-43;
    const siding=!plant&&(z<145||z>201);
    const h=plant?9.10:siding?6.25:8.19;
    const coat=plant?0x9b7864:siding?0x788584:0x999181;
    const roof=plant?0x606a61:siding?0x4f6567:0x746e63;
    body('north transfer concrete foundations',stone,0,(baseGround+.40)/2,0,w,.40-baseGround,d,0x817b6e);
    body(plant?'north transfer insulated masonry':'north transfer steel shells',plant?masonryReturn:sheet,0,h*.50+.08,0,w-.19,h,d-.18,coat);
    // The camera approaches from the west. Three distinct lower frontages
    // exchange work with the handling yard in front of them.
    const front=-w*.50;
    const yroof=plant?3.75:3.48;
    for(const j of [-1,0,1]){
      const dz=j*d*.294,width=d*.24;
      if(siding||j===0){
        body('north transfer shutter panels',sheet,front-.105,1.80,dz,.224,3.28,width,0x65786f);
        for(const k of [-1,1])body('north transfer door stops',iron,front-.46,1.11,dz+k*(width*.53),.37,1.87,.154,0x7d6b48);
      }else{
        body('north transfer warm workshop windows',warmGlazing,front-.13,2.13,dz,.183,1.32,width,0xa59b83);
        for(const k of [-1,1])body('north transfer door stops',iron,front-.24,2.13,dz+k*width*.17,.076,1.49,.073,0x61685a);
      }
    }
    body('north transfer service canopies',iron,front-.66,yroof,0,1.53,.22,d*.91,roof);
    body('north transfer loading steps',stone,front-.48,.28,0,1.17,.47,d*.88,0x8c8376);
    body('north transfer upper coping',iron,0,h+.128,0,w+.14,.238,d+.11,roof);
    if(plant){
      // Concrete headhouse on one side of the wide blind refrigeration hall.
      const tower=6.72;
      body('north transfer refrigeration headhouse',masonryReturn,w*.24,h+tower*.5,-d*.24,w*.41,tower,d*.47,0x8d8579);
      body('north transfer headhouse flashing',iron,w*.24,h+tower+.12,-d*.24,w*.44,.27,d*.50,roof);
      body('north transfer plant vent surrounds',iron,w*.019,h+4.23,-d*.25,.22,2.22,d*.28,0x505c54);
      for(let j=0;j<8;j++)body('north transfer plant vent surrounds',iron,w*.006,h+3.29+j*.262,-d*.25,.26,.074,d*.258,0x78837a);
      body('north transfer cooler banks',sheet,-w*.23,h+.87,d*.22,w*.30,1.79,d*.36,0x8a9185);
      body('north transfer old flashing patch',iron,front-.018,h-.37,d*.25,.105,.47,d*.40,0x5d6259);
    }else if(siding){
      for(const side of [-1,1]){
        const angle=.14;
        inst('Meridian / north transfer weathered shed roof','box',sheet,...local(origin,side*w*.25,h+.43,0),w*.533/Math.cos(angle),.16,d+.61,0,roof,0,-side*angle);
      }
      inst('Meridian / north transfer roof infill','gable',sheet,...local(origin,0,h+.39,0),w,.78,d,0,coat);
      body('north transfer clerestory bases',glass,-w*.09,h+1.02,0,w*.23,1.02,d*.72,0x748884);
      body('north transfer clerestory caps',iron,-w*.09,h+1.63,0,w*.28,.198,d*.77,roof);
    }else{
      body('north transfer maintenance upper wing',workshop,w*.17,h+1.79,d*.19,w*.65,3.50,d*.51,0x887f71);
      body('north transfer side returns',iron,front-.12,3.07,-d*.46,.192,5.32,.38,0x5e685d);
    }
    return district;
  }
  if (district==='logistics') {
    const backlot=z<-326&&x>-31&&x<34;
    const freightLantern=backlot&&x>0;
    const receiving=x>14&&x<35&&z>-278&&z<-239;
    const wall=receiving?0x9b9b84:backlot?(freightLantern?0x8d9693:0xa18c72):[0x959c97,0xb5ab96,0x8b9a95,0xaaa99d][variant%4];
    const roof=backlot?(freightLantern?0x5e7778:0x745e50):[0x747f7e,0x777871,0x8d8981][variant%3];
    const h=backlot&&!freightLantern?5.3:5.1+(variant%4)*.59;
    const gable=backlot?freightLantern:variant%3!==0;
    const rise=gable ? .095*w : .050*w;
    const angle=Math.atan2(rise,w*.5);
    body('concrete loading plinths',stone,0,(.71+baseGround)/2,0,w,.71-baseGround,d,0x827c70);
    const gatehouse=x< -128&&z> -215&&z< -84;
    if(backlot)dressFreightEnd(body,materials,{w,d,h,lantern:freightLantern,low:materials.low});
    else if(gatehouse){
      // The old quay turns past the end wall. Carry the roof on the side
      // girders, leaving deep freight openings facing the quay approach.
      const head=h-1.56;
      for(const side of [-1,1]){
        body('quay repair side girder',masonryReturn,side*(w/2-.28),(h+.71)/2,0,
          .54,h-.71,d,0x936646);
        const z0=side*(d/2-.26),bay=(w-.85)/3;
        body('quay repair lintel',masonryReturn,0,head+.15,z0,w,.35,.72,0x9d7356);
        body('quay repair clerestory',glass,0,head+.78,z0-side*.35,w-.83,.98,.14,0x4a6060);
        body('quay repair soffit',iron,0,h-.16,z0,w,.35,.81,0x696858);
        body('quay repair bays',iron,0,head*.5+.34,z0-side*3.32,w-.77,head-.62,.21,0x302f2b);
        for(let i=0;i<=3;i++){
          const u=bay*(i-1.5);
          body('quay repair brick piers',masonryReturn,u,(h+.71)/2,z0,.78,h-.71,.87,0x9f6f57);
          body('quay repair pier boots',stone,u,1.06,z0,.98,.89,1.08,0xa89980);
          if(i===3)continue;
          const door=u+bay*.5;
          if(i!==1||side===1)body('quay repair recessed shutters',sheet,door,.29+head*.5,z0-side*.62,
            bay-.67,head-.74,.16,i===2?0x687876:0x8e978e);
          for(const k of [-1,1])body('quay repair jamb',iron,door+k*(bay/2-.52),.33+head*.5,
            z0-side*1.73,.14,head-.74,3.32,0x41403d);
        }
        body('quay repair canopy',sheet,0,head+.05,z0+side*.77,w+.16,.2,2.18,roof);
        body('quay repair fascia',iron,0,head-.1,z0+side*1.82,w+.20,.32,.13,0x733f32);
        if(!materials.low)for(let i=-8;i<=8;i++){
          body('quay repair steel sash',iron,w*.053*i,head+.79,z0-side*.22,.085,1.01,.11,0x575c59);
        }
      }
    }
    else body('sheet-clad warehouses',sheet,0,(h+.71)/2,0,w-.13,h-.71,d-.12,wall);
    if (gable) {
      for (const side of [-1,1]) {
        const q=local(origin,side*w*.255,h+rise*.5,0);
        inst('Meridian / pitched warehouse sheets','box',sheet,...q,w*.526/Math.cos(angle),.135,d+.31,0,roof,0,-side*angle);
      }
      // Triangular gable ends close the roof volume behind the sheet fascia.
      for (const end of [-1,1]) {
        const q=local(origin,0,h+rise/2,end*(d/2-.08));
        inst('Meridian / gable infill','gable',sheet,...q,w,rise,.17,0,wall);
      }
    } else {
      // A low parapet screens the plant from the service yard.
      body('industrial roof and coping',iron,0,h+.02,0,w+.24,.23,d+.24,roof);
      body('warehouse roof plant',iron,w*.14,h+.68,d*.19,w*.29,1.30,d*.26,0x7e8382);
    }
    if(backlot){
      // This track-side pair has distinct silhouettes: the old workshop's
      // extraction stack and the glazed monitor of a later freight shed.
      if(freightLantern){
        const head=h+rise+.43;
        body('freight shed rooftop monitor',glass,0,head,0,2.87,.87,d*.63,0x52645f);
        body('freight shed crown flashing',sheet,0,head+.57,0,3.22,.20,d*.68,0x667977);
        for(let z=-d*.30;z<d*.33;z+=2.98)body('freight shed monitor mullions',iron,0,head,z,2.96,.89,.11,0x4f615d);
      }else{
        body('old workshop dust collector',sheet,w*.27,h+.76,d*.24,1.57,1.73,2.0,0x848276);
        body('old workshop collector flue',iron,w*.28,h+2.53,d*.23,.47,3.51,.51,0x686b5e);
        body('old workshop flue cap',iron,w*.28,h+4.34,d*.23,.75,.13,.76,0x75786a);
      }
    }
    if (nearTrack<115) {
      const face=receiving||variant%2 ? 1 : -1;
      const n=d>=19 ? 3 : 2;
      const bay=d/n, doorW=Math.min(3.65,bay-.54);
      for (let i=0;i<n;i++) {
        const dz=(i-(n-1)/2)*bay;
        body('recessed load doors',iron,face*w*.501,1.94,dz,.1,3.57,doorW+.17,0x424946);
        body('roller shutter infill',sheet,face*w*.507,1.99,dz,.075,3.26,doorW,0x79817e);
        for (const j of [-1,1]) {
          body('dock shelter stops',iron,face*(w*.516+.09),1.35,dz+j*(doorW*.5+.065),.19,1.71,.16,0x424543);
        }
        if ((i+variant)%4!==0) {
          body('workshop strip windows',glass,face*w*.505,4.41,dz,.09,.52,doorW+.20,0x435353);
        }
      }
      body('loading canopy',iron,face*(w*.5+.56),3.89,0,1.18,.16,d-.28,0x636d6a);
    }
    if(receiving){
      // The southbound driver sees the north gable first, alongside the east
      // loading bays. Keep both elevations legible during the approach.
      const north=d*.5;
      const gate=w*.050;
      body('receiving concrete frontage',stone,0,.85,north+.028,w-.08,.83,.15,0x888070);
      body('receiving structural and shutter iron',iron,gate,1.92,north+.084,4.48,3.83,.26,0x48504a);
      body('receiving profiled steel',sheet,gate,2.01,north+.23,4.07,3.36,.14,0x798477);
      for(let y=.41;y<3.65;y+=.27)body('receiving structural and shutter iron',iron,gate,y,north+.319,3.96,.055,.056,0x7a826d);
      for(const u of [gate-2.28,gate+2.28]){
        body('receiving structural and shutter iron',iron,u,2.10,north+.25,.21,4.02,.48,0x535e54);
        body('receiving structural and shutter iron',iron,u,.69,north+1.34,.154,1.33,.155,0xa18b56);
      }
      body('receiving main headboard',receivingSign,gate,4.57,north+.13,5.85,.95,.11,0xffffff);
      body('receiving structural and shutter iron',iron,gate,4.08,north+.71,5.19,.20,1.42,0x6e746e);
      body('receiving concrete frontage',stone,gate,.11,north+1.27,5.47,.22,2.55,0x8c8572);
      for(const u of [-w*.294,w*.319]){
        body('receiving structural and shutter iron',iron,u,3.42,north+.089,2.64,1.27,.19,0x53594c);
        body('receiving warm utility windows',warmGlazing,u,3.42,north+.20,2.41,.99,.063,0x929180);
        for(const offset of [-.43,.43])body('receiving structural and shutter iron',iron,u+offset,3.42,north+.249,.081,1.04,.08,0x626a5a);
        body('receiving structural and shutter iron',iron,u,2.86,north+.23,2.72,.105,.248,0x75796b);
      }
      const louver=w*.33;
      body('receiving structural and shutter iron',iron,louver,4.63,north+.078,1.63,.68,.125,0x5b665b);
      for(let i=0;i<4;i++)body('receiving profiled steel',sheet,louver,4.38+i*.145,north+.166,1.47,.052,.106,0x818476);
      for(const u of [-w*.46,w*.46]){
        body('receiving profiled steel',sheet,u,2.85,north+.112,.17,4.88,.13,0x7f8371);
        body('receiving structural and shutter iron',iron,u-.20,2.53,north+.255,.098,4.74,.11,0x687367);
      }
      // Vehicles back to the opening. The return rail leaves that slab open.
      const x0=w*.36,x1=w*.48;
      for(const [u,v] of [[x0,north+2.36],[x1,north+2.36],[x1,north+.78]]){
        body('receiving structural and shutter iron',iron,u,.47,v,.145,.91,.145,0xab9359);
      }
      for(const y of [.41,.79]){
        body('receiving structural and shutter iron',iron,(x0+x1)/2,y,north+2.36,x1-x0,.079,.082,0x8d8053);
        body('receiving structural and shutter iron',iron,x1,y,north+1.57,.081,.079,1.58,0x8d8053);
      }
    }
    return district;
  }

  // In the southern freight quarter the old parcel fronts are undergoing
  // conversion. A service or lobby floor has a different height and fittings
  // from the former workshops above. Keep the major windows behind this line.
  if(district==='workshops'&&x>98&&x<164&&z<-374){
    exchangeBacklotBlock(body,materials,{w,d,variant,z});
    return district;
  }
  const trades=nearestRoad&&district==='workshops'&&z<-212&&x>32&&x<185;
  if(trades){
    const use=variant%3, floor=3.50,stories=use===0?2:use===1?3:4;
    const h=stories*floor,shop=4.16;
    const hues=[0x906a55,0x817466,0xa49784],wall=hues[use];
    const dispatch=x>60&&x<71&&z>-360&&z<-332;
    const streetOffice=x>97&&x<112&&z>-275&&z<-244;
    const offset=use===0?w*.055:0,upperW=w*(use===0?.85:.97),upperD=d*.94;
    body('south exchange stone feet',stone,0,(baseGround+.34)/2,0,w+.19,.34-baseGround,d+.19,0x777466);
    body('south exchange ground floors',stone,0,shop*.5+.09,0,w,shop,d,0x858075);
    if(dispatch||streetOffice){
      emitRecessedOffice(body,materials,{x:offset,y:shop,w:upperW,d:upperD,stories,floor,facade:masonryReturn,wall,style:dispatch?1:2});
      // Full-height lift core stiffens the outer shell and backs the roof plant.
      body('south exchange converted workshops',masonryReturn,offset,shop+h/2,0,upperW*.23,h,upperD*.34,wall);
      if(dispatch)dispatchUpperDetails(body,materials,{w:upperW,d:upperD,h,base:shop,low:materials.low});
    }else{
      body('south exchange converted workshops',workshop,offset,shop+h/2,0,upperW,h,upperD,wall);
    }
    body('south exchange slate coping',iron,offset,shop+h+.027,0,upperW+.21,.21,upperD+.22,0x666b65);
    body('south exchange setback roof plant',sheet,plantX*.56,shop+h+.70,d*.13,w*.31,1.28,d*.42,0x777971);
    const dx=nearestRoad.x-x,dz=nearestRoad.z-z;
    const onX=Math.abs(dx)>Math.abs(dz), side=Math.sign(onX?dx:dz), frontage=onX?d:w, depth=onX?w:d;
    const street=(label,mat,u,y,out,width,hh,projection,color)=>{
      if(onX)body(label,mat,side*(depth/2+out),y,u,projection,hh,width,color);
      else body(label,mat,u,y,side*(depth/2+out),width,hh,projection,color);
    };
    const bay=frontage/3;
    for(let j=-1;j<=1;j++){
      const u=bay*j,bw=bay*.76;
      street('south exchange steel lintels',iron,u,3.55,.14,bw+.24,.34,.28,0x4e5652);
      if((j+1+use)%3===0){
        street('south exchange roller doors',sheet,u,1.81,.067,bw,3.0,.15,0x697d78);
        for(const side of [-1,1])street('south exchange impact stops',iron,u+side*(bw*.5+.08),1.12,.41,.14,2.05,.16,0x977a41);
      }else{
        street('south exchange ground-floor glazing',glass,u,1.87,.115,bw,2.47,.17,0x4f5b5a);
        for(const d of [-.31,.31])street('south exchange mullions',iron,u+bw*d,1.90,.23,.065,2.48,.078,0x535950);
      }
    }
    street('south exchange continuous canopy',iron,0,3.61,.76,frontage-.58,.21,1.52,0x6e756f);
    street('south exchange entrance terrace',stone,0,.124,.81,frontage-.22,.22,1.62,0x898374);
    street('south exchange lintel fascia',sheet,0,3.82,1.55,frontage-.58,.22,.084,use===1?0x6d6253:0x6b7771);
    if(onX&&streetOffice){
      // The west frontage turns the corner into the north staff entrance.
      // The station camera approaches on that north axis.
      const north=d*.5, lobby=-w*.35;
      body('south exchange north masonry belt',masonryReturn,0,2.04,north+.019,w-.06,3.76,.12,0x9e8f79);
      body('south exchange north return iron',iron,-w*.16,3.57,north+.72,w*.68,.195,1.50,0x6c7770);
      body('south exchange north dispatch sign',dispatchSign,lobby,3.84,north+.114,4.69,.72,.12,0xffffff);
      body('south exchange north return iron',iron,lobby,1.61,north+.126,2.71,3.17,.22,0x4c534b);
      body('south exchange north lit windows',warmGlazing,lobby,2.84,north+.248,2.46,.43,.10,0xb3ac91);
      body('south exchange double staff door',glass,lobby,1.40,north+.255,2.39,2.31,.084,0x626759);
      body('south exchange north return iron',iron,lobby,1.48,north+.312,.07,2.47,.063,0x586054);
      for(const u of [w*.08,w*.324]){
        body('south exchange north lit windows',warmGlazing,u,2.09,north+.164,2.72,1.36,.17,0x9e9780);
        body('south exchange north concrete and landings',stone,u,1.37,north+.268,2.95,.18,.47,0xa09783);
        body('south exchange north return iron',iron,u,2.09,north+.262,.09,1.43,.076,0x5d6258);
      }
      body('south exchange north concrete and landings',stone,-w*.12,.143,north+.76,w*.79,.24,1.56,0x929080);
      body('south exchange north concrete and landings',stone,lobby,.065,north+1.65,3.61,.14,.54,0x807c6c);
    }
    if(dispatch){
      // The isolated office belongs to the service yard. An older one-storey
      // annex and its public frontage make the lower silhouette continuous.
      body('south dispatch office foundation',stone,-w*.48,.33,d*.34,w*1.73,1.04,d*.81,0x7d7a6c);
      body('south dispatch office annex',masonryReturn,-w*.62,1.85,d*.30,w*1.08,3.44,d*.80,0x9c9181);
      body('south dispatch annex coping',iron,-w*.55,3.67,d*.37,w*1.22,.22,d*.93,0x616d64);
      body('south dispatch annex glass',warmGlazing,-w*.57,2.16,d*.712,w*.79,.88,.145,0x9a9b87);
      for(let i=-2;i<=2;i++)body('south dispatch annex coping',iron,-w*.57+i*w*.137,2.16,d*.725,.09,1.04,.12,0x596459);
      body('south dispatch annex coping',iron,-w*.54,1.51,d*.758,w*.84,.109,.64,0x777b6c);
      body('south dispatch covered pedestrian entrance',stone,-w*.51,.21,d*.74,w*1.18,.27,d*.39,0x8a8173);
    }
    return district;
  }

  const modern=district==='exchange' && variant%4!==0;
  const floor=modern ? 3.75 : 3.50;
  const upperStories=modern
    ? Math.max(5,Math.min(22,Math.round(height*.83/floor)))
    : variant%4+2;
  const podium=modern ? 3.9 : 3.58;
  const h=upperStories*floor;
  const inset=modern && variant%3!==0;
  const shifted=inset ? w*.10*(variant%2 ? 1 : -1) : 0;
  const coreW=w*(inset?.74:.96), coreD=d*(inset?.80:.96);
  const civicMaterials=[0x776961,0x7c8584,0x82786b,cladding,0x707b7e,0x8d8a77,0x8c7564];
  const wall=modern ? civicMaterials[variant%civicMaterials.length] : [0xa49380,0x9b9393,0xb3a493,0x9b9d96,0xaad0cb][variant%5];
  const sailor=Math.abs(x-158.99)<.14&&Math.abs(z-120.89)<.14;
  const terminal=Math.abs(x-193.80)<.14&&Math.abs(z-217.70)<.14;
  const relays=Math.abs(x-280.74)<.14&&Math.abs(z+25.90)<.14;
  if(modern&&relays){
    relayHouse(body,materials,{x,y:origin[1],z,w,d,floor,stories:upperStories});
    return district;
  }
  if(modern&&(sailor||terminal)){
    transferTower(body,materials,{x,y:origin[1],z,w,d,height:h,floor,kind:sailor?'marine-insurance':'freight-authority'});
    return district;
  }
  if(modern&&upperStories>=14){
    exchangeTower(body,materials,lot,upperStories,floor,podium,wall);
    return district;
  }
  const customs=!modern&&Math.abs(x-194.39)<.14&&Math.abs(z-264.19)<.14;
  const crossing=!modern&&Math.abs(x-239.43)<.14&&Math.abs(z-267.40)<.14;
  if(customs||crossing){
    const facade=customs?0x8c8a7c:0x9d9381,sill=customs?0x82796b:0x8e887a;
    const lobby=customs?4.28:4.06,roof=lobby+h;
    body('Customs concrete foundations',stone,0,(.26+baseGround)/2,0,w+.21,.26-baseGround,d+.17,0x72736c);
    emitRecessedOffice(body,materials,{y:.26,w,d,stories:1,floor:lobby-.26,facade:masonryReturn,wall:facade,style:5});
    emitRecessedOffice(body,materials,{y:lobby,w:coreW,d:coreD,stories:upperStories,floor,
      facade:masonryReturn,wall:facade,style:customs?3:4});
    materials.blocks?.add(x,origin[1]+roof,z,coreW,coreD,facade);
    body('Customs separating granite belt',stone,0,lobby-.02,0,w+.13,.27,d+.20,sill);
    body('Customs inset mortar cornice',stone,0,roof,0,coreW+.58,.352,coreD+.45,sill);
    body('Customs rain cap flashing',iron,0,roof+.207,0,coreW+.39,.104,coreD+.38,0x5a615d);
    for(const u of [-1,1]){
      body('Customs street corner conduits',iron,coreW*.495*u,(lobby+roof)*.5,coreD*.505,.14,h+.23,.153,0x656962);
      body('Customs copper inlet shoe',iron,coreW*.495*u,lobby-.26,coreD*.516,.21,.49,.224,0x68716b);
    }
    for(const dz of [-d*.286,d*.299]){
      body('Customs continuous entry step',stone,-w*.5-.43,.152,dz,.94,.29,3.47,0x847e72);
      body('Customs door transom',iron,-w*.506,3.45,dz,.161,.13,3.2,0x585f57);
      body('Customs flashing above entrance',iron,-w*.521,3.66,dz,.46,.163,3.31,0x65726e);
    }
    body('Customs mechanical stair overrun',masonryReturn,w*.18,roof+1.21,-d*.205,w*.31,2.42,d*.34,facade);
    body('Customs roof overrun cap',stone,w*.18,roof+2.44,-d*.205,w*.34,.21,d*.37,sill);
    body('Customs under-roof screen',iron,w*.184,roof+1.71,-d*.205-d*.181,w*.226,1.22,.117,0x646d65);
    for(let j=0;j<6;j++)body('Customs under-roof screen',iron,w*.184,roof+1.13+.193*j,-d*.205-d*.19,w*.220,.053,.18,0x72796e);
    return district;
  }
  if(!modern&&x<192&&z< -51&&z> -218){
    emitBondStreet({inst,local},body,materials,lot,variant);
    return district;
  }
  // Retain the original lot and floor levels. At the street, the plinth is
  // low, revealing recessed ground-floor glazing beneath the heavy canopy.
  body('street plinths',stone,0,(.56+baseGround)/2,0,w+.22,.56-baseGround,d+.22,0x7d796f);
  body('canopied street frontage',modern?office:workshop,0,podium*.53,0,w-.68,podium*.91,d-.68,wall);
  const top=h+podium;
  materials.blocks?.add(x+shifted,origin[1]+top,z,coreW,coreD,wall);
  if (inset && variant%3===1) {
    const lower=floor*Math.round(upperStories*.62);
    body('exchange lower floors',office,0,podium+lower/2,0,w,lower,d,wall);
    body('setback coping',stone,0,podium+lower+.08,0,w+.26,.19,d+.24,0x76736a);
    body('exchange glazed upper floors',office,shifted,podium+(h+lower)/2,0,coreW,h-lower,coreD,wall);
  } else {
    body(modern?'exchange glazed floors':'workshops and union offices',modern?office:workshop,shifted,podium+h/2,0,coreW,h,coreD,wall);
  }
  body('coping and cornices',stone,shifted,top-.02,0,coreW+.38,.38,coreD+.34,modern?0x747d79:0xaca091);
  if(!materials.low&&nearTrack<152){
    // Real drip ledges and corner services break the silhouette beyond
    // the shader's sill. Follow the two different widths of a setback.
    const split=inset&&variant%3===1?Math.round(upperStories*.62):0;
    const tone=modern?0x747775:0x928470;
    for(let j=1;j<upperStories;j++){
      if(j===split||modern&&variant%4===2&&j%3!==0)continue;
      const wide=j<split;
      body('projecting facade drip ledges',stone,wide?0:shifted,podium+j*floor+.047,0,
           (wide?w:coreW)+.33,.145,(wide?d:coreD)+.33,tone);
    }
    if(!modern){
      for(const side of [-1,1]){
        for(const zSide of [-1,1]){
          const u=coreW*.50+.071,v=coreD*.5-.33;
          body('external rain leaders',iron,shifted+u*side,podium+h*.5,v*zSide,.148,h,.135,0x596360);
          body('external rain leaders',iron,shifted+u*side,top-.29,v*zSide,.246,.37,.211,0x5d6460);
        }
      }
    }
  }
  if (modern && nearTrack < 127) {
    const color=variant%2===0?0x756f65:0x586963;
    const overhang=variant%3===1?.58:.37;
    body('plinth canopy fascia',stone,0,podium-.17,0,w+overhang*2,.31,d+overhang*2,color);
    const xFace=w*.5;
    const zFace=d*.5;
    for (const side of [-1,1]) {
      for (const u of [-.42,-.13,.17,.43]) {
        body('arcade columns and returns',stone,side*xFace,podium*.47,d*u,.47,podium*.91,.42,color);
      }
      for (const u of [-.38,.09,.39]) {
        body('arcade columns and returns',stone,w*u,podium*.47,side*zFace,.48,podium*.91,.39,color);
      }
    }
    if (variant%3===1) {
      // Glass roofs and shafts align with the terraced floor plane. A few
      // towers have solid stair cores instead of a completely uniform grid.
      const rise=(variant===1?1.28:variant===4?1.93:1.08)*floor;
      const cx=shifted+coreW*.29,cz=-coreD*.23;
      body('exchange terrace stair volume',masonryReturn,cx,top+rise*.5,cz,coreW*.29,rise,coreD*.48,wall);
      body('exchange terrace stair cap',stone,cx,top+rise+.05,cz,coreW*.32,.21,coreD*.52,0x696d5f);
      if(!materials.low){
        for(let j=0;j<6;j++)body('terrace louvre blades',iron,cx,top+rise-.51-.21*j,cz-coreD*.24,
           coreW*.234,.144,.35,0x515e61);
        if(variant===4)for(const u of [-.48,.48]){
          body('repeater mast and aerial',iron,cx+u,top+rise+2.7,cz,.061,5.5,.061,0x576165);
          body('repeater mast and aerial',iron,cx+u,top+rise+4.4,cz-.098,.19,1.58,.18,0xa5a192);
        }
      }
    }
  }
  if(modern&&!materials.low&&variant%3!==1){
    // Setbacks, penthouse mechanical decks and condenser screens are
    // different sizes on the three streets. All rest on the roof surface.
    const wx=coreW*.67,wz=coreD*.67;
    if(variant%3===0){
      body('penthouse weather screens',sheet,shifted,top+1.21,0,wx,2.42,wz,0x727d80);
      for(let i=0;i<3;i++){
        body('penthouse condenser pots',iron,shifted+wx*(i-1)*.292,top+2.78,0,wx*.24,.87,wz*.45,0x606562);
      }
    }
    for(const side of [-1,1]){
      body('penthouse perimeter rail',iron,shifted,top+.92,coreD*.46*side,coreW*.93,.097,.073,0x494d49);
      for(let k=-3;k<=3;k++)body('penthouse perimeter rail',iron,shifted+coreW*k*.154,top+.5,coreD*.46*side,.088,1.01,.085,0x4c5250);
    }
  }
  if(!modern&&[0,3,6,7].includes(variant)){
    millRoof({inst,local},materials,lot,top,variant);
    return district;
  }
  if (variant%3!==0) body('lift overruns and service screens',sheet,shifted+plantX*.7,top+.85,coreD*.10,Math.min(plantWidth,coreW*.78),1.85,coreD*.50,0x777d7a);
  if (antenna>0 && modern) body('roof antennae',iron,shifted,top+antenna*.34,0,.15,antenna*.68,.15,0x9e9d96);
  return district;
}

// Public sightlines follow two different yards. Continuous curved strips
// connect the quay dispatch canopy and the older transfer loading stage.
export const workingYardRoutes=[
  {name:'Wharf-side dispatch', width:4.65,points:[[-238,110],[-237,121],[-234,132],[-230,138],[-222,141],[-209,140],[-202,135]]},
  {name:'North transfer approach',width:5.2,points:[[-151,124],[-143,132],[-135,140],[-125,143],[-115,141],[-108,135],[-108,129]]}
];
export function buildHarborYards(T,parent,track,groundY){
  const p=[],c=[],ix=[],tone=new T.Color(),markColor=0x9d915c;
  const h=groundY.rendered||groundY,guard=track.width+4;
  function V(x,z,y,color){
    const i=p.length/3; p.push(x,y,z);tone.setHex(color);c.push(tone.r,tone.g,tone.b);return i;
  }
  const stats=[];
  for(const route of workingYardRoutes){
    const points=route.points;
    const rows=[];
    for(let i=1;i<points.length;i++){
      const [a,b]=points[i-1],[d,e]=points[i],n=Math.ceil(Math.hypot(d-a,e-b)/1.1);
      for(let j=0;j<n;j++)rows.push([a+(d-a)*j/n,b+(e-b)*j/n]);
    }
    rows.push(points.at(-1));
    let prev=null,minDistance=Infinity,laneLength=0;
    for(let i=0;i<rows.length;i++){
      const [x,z]=rows[i],before=rows[Math.max(0,i-1)],after=rows[Math.min(rows.length-1,i+1)];
      if(i)laneLength+=Math.hypot(x-before[0],z-before[1]);
      const dx=after[0]-before[0],dz=after[1]-before[1],L=Math.hypot(dx,dz);
      const row=[],edge=route.width*.5;
      for(const offset of [-edge,-edge+.11,-edge+.20,0,edge-.20,edge-.11,edge]){
        const X=x+dz/L*offset,Z=z-dx/L*offset;
        const q=track.project(X,Z);minDistance=Math.min(minDistance,Math.abs(q.lateral));
        const dash=laneLength%4.45<3.52;
        const paint=dash&&Math.abs(offset)>.90*edge&&Math.abs(offset)<edge;
        row.push(V(X,Z,h(X,Z)+.024,paint?markColor:Math.abs(offset)===edge?0x717469:offset===0?0x606660:0x696a62));
      }
      if(prev)for(let j=0;j<row.length-1;j++){
        ix.push(prev[j],row[j],prev[j+1],prev[j+1],row[j],row[j+1]);
      }
      prev=row;
    }
    if(minDistance<guard)throw Error('The harbor service strip touches the route: '+route.name);
    stats.push({name:route.name,length:laneLength,roadClearance:minDistance-track.width});
  }
  const meshGeo=new T.BufferGeometry();
  meshGeo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  meshGeo.setAttribute('color',new T.Float32BufferAttribute(c,3));
  meshGeo.setIndex(ix);meshGeo.computeVertexNormals();meshGeo.computeBoundingSphere();
  const lanes=new T.Mesh(meshGeo,new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,color:0xffffff,roughness:.66,envMapIntensity:.39
  }));
  lanes.name='Port / continuous service drives';lanes.receiveShadow=true;
  lanes.userData.routes=stats;
  parent.add(lanes);
  return lanes;
}
