// Local finish authored for the licensed Black Snow coachwork. The model
// supplies the panel, tread, vent and lens geometry. See CREDITS.md.
const layerCache=new WeakMap();

function markTexture(T){
 if(layerCache.has(T))return layerCache.get(T);
 const blank=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1);
 blank.needsUpdate=true;
 const marks={value:blank};
 if(typeof Image==='function'&&typeof globalThis.document?.createElementNS==='function'){
  new T.TextureLoader().load(new URL('./sidewall-relief.webp',import.meta.url).href,texture=>{
   texture.name='F40 / original molded sidewall relief';
   texture.colorSpace=T.NoColorSpace;
   texture.anisotropy=4;
   texture.wrapS=T.RepeatWrapping;
   marks.value=texture;
   blank.dispose();
  },undefined,()=>{});
 }
 layerCache.set(T,marks);
 return marks;
}

const grainGLSL=`
float f40Hash(vec3 v){
 v=fract(v*.1031);
 v+=dot(v,v.yxz+33.33);
 return fract((v.x+v.y)*v.z);
}
float f40Grain(vec3 p){
 vec3 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(
  mix(mix(f40Hash(i),f40Hash(i+vec3(1,0,0)),f.x),mix(f40Hash(i+vec3(0,1,0)),f40Hash(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(f40Hash(i+vec3(0,0,1)),f40Hash(i+vec3(1,0,1)),f.x),mix(f40Hash(i+vec3(0,1,1)),f40Hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float f40Fine(vec3 p,float rate){
 vec3 width=fwidth(p)*rate;
 float sampleWidth=max(width.x,max(width.y,width.z));
 return mix(f40Grain(p*rate),.5,smoothstep(.25,.95,sampleWidth));
}
vec3 f40Bump(vec3 n,float h){
 vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
 vec3 u=cross(dy,n),v=cross(n,dx);
 float d=dot(dx,u);
 return normalize(n*max(abs(d),1.e-10)-sign(d)*(dFdx(h)*u+dFdy(h)*v));
}
`;
function surface(material,key,{uniforms={},library='',color='',roughness='',normal='',coat='',physical='',reflection='',emission='',output=''}){
 const previous=material.onBeforeCompile,cache=material.customProgramCacheKey();
 material.customProgramCacheKey=()=>cache+'|F40/'+key;
 material.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer);
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nvarying vec3 f40Pos;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nf40Pos=position;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 f40Pos;\n'+library);
  for(const [chunk,addition] of [
   ['map_fragment',color],['roughnessmap_fragment',roughness],['normal_fragment_maps',normal],
   ['clearcoat_normal_fragment_maps',coat],['emissivemap_fragment',emission],['lights_physical_fragment',physical],
   ['lights_fragment_maps',reflection],['opaque_fragment',output]
  ])if(addition)shader.fragmentShader=shader.fragmentShader.replace('#include <'+chunk+'>',chunk==='opaque_fragment'?
   addition+'\n#include <'+chunk+'>':'#include <'+chunk+'>\n'+addition);
 };
 return material;
}

function paint(T,base){
 const material=new T.MeshPhysicalMaterial({...base,color:0x9d140e,metalness:0,roughness:.32,
  specularIntensity:.26,clearcoat:1,clearcoatRoughness:.088,ior:1.49,envMapIntensity:1.02,shadowSide:T.BackSide});
 material.userData.coastLacquerNormal=true;
 return surface(material,'coachwork',{
  library:grainGLSL,
  color:`
   // Airborne powder fades continuously up from the rocker. Fleck-scale
   // variance is filtered to the same mean in a wider driving shot.
   float nearAsphalt=exp(-7.6*max(0.,f40Pos.y-.115));
   float grit=f40Fine(f40Pos*vec3(.85,1.12,1.18),135.);
   float sidePanel=smoothstep(.58,.94,abs(f40Pos.x));
   float tyreWake=exp(-3.2*pow(abs(f40Pos.z+1.20),2.));
   float dust=.146*nearAsphalt*(.61+.29*sidePanel+.20*tyreWake)*(.79+.40*grit);
   // Shallow orange peel and laminate print-through. At a driving distance the
   // weave integrates to an average roughness, without sparkling or shimmer.
   float bonnet=smoothstep(.66,1.15,f40Pos.z)*(1.-smoothstep(.67,.89,abs(f40Pos.x)));
   float filmFlow=f40Grain(vec3(f40Pos.x*15.,f40Pos.y*24.,f40Pos.z*5.3));
   float highPanel=smoothstep(.884,1.058,f40Pos.y);
   float roof=highPanel*smoothstep(-1.05,-.71,f40Pos.z)*(1.-smoothstep(.27,.69,f40Pos.z))*
     (1.-smoothstep(.52,.78,abs(f40Pos.x)));
   float spoiler=highPanel*(1.-smoothstep(-1.68,-1.43,f40Pos.z));
   float rearDeck=smoothstep(.738,.844,f40Pos.y)*smoothstep(-2.181,-1.935,f40Pos.z)*
     (1.-smoothstep(-1.37,-1.09,f40Pos.z));
   float haunch=smoothstep(.674,.888,abs(f40Pos.x))*smoothstep(.613,.710,f40Pos.y)*
     (1.-smoothstep(.828,.922,f40Pos.y))*smoothstep(-1.83,-1.55,f40Pos.z)*
     (1.-smoothstep(-.32,.047,f40Pos.z));
   vec2 cloth=mat2(.917,.398,-.398,.917)*vec2(f40Pos.x,f40Pos.z)*456.;
   vec2 footprint=fwidth(cloth);
   float resolved=1.-smoothstep(.28,1.1,max(footprint.x,footprint.y));
   float printThrough=.64;
   #ifdef WORKSHOP_AUTOPAINT
    // The thin factory coat can reveal the cloth. Respray primer levels it.
    printThrough*=1.-workshopMix;
   #endif
   float woven=sin(cloth.x*6.283)*sin(cloth.y*6.283)*resolved*bonnet*printThrough;
   // Recessed NACA pockets lose part of their sky exposure. Mask the
   // donor's actual pocket floor below the tangent to the outer bonnet.
   float bonnetSurface=.766-.261*(f40Pos.z-1.385)-.030*f40Pos.x*f40Pos.x;
   float ductSide=smoothstep(.231,.267,abs(f40Pos.x))*(1.-smoothstep(.327,.362,abs(f40Pos.x)));
   float ductLength=smoothstep(1.462,1.505,f40Pos.z)*(1.-smoothstep(1.593,1.642,f40Pos.z));
   float ductShade=ductSide*ductLength*smoothstep(.0015,.011,bonnetSurface-f40Pos.y);
   float doorSurface=.902-.143*(f40Pos.y-.657)-.033*f40Pos.z;
   float intakeHeight=smoothstep(.604,.629,f40Pos.y)*(1.-smoothstep(.766,.796,f40Pos.y));
   float intakeLength=smoothstep(-.552,-.506,f40Pos.z)*(1.-smoothstep(.359,.478,f40Pos.z));
   float intakeDepth=doorSurface-abs(f40Pos.x);
   float intakeShade=intakeHeight*intakeLength*smoothstep(.738,.784,abs(f40Pos.x))*
     smoothstep(.010,.082,intakeDepth);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.219,.118,.066),dust)*(1.+.008*woven)*
     (1.-.49*ductShade-.56*intakeShade);`,
  roughness:`roughnessFactor+=.122*dust+.019*(grit-.5)+.023*bonnet*(filmFlow-.34)+.135*ductShade+.17*intakeShade;`,
  physical:`
   #ifdef USE_CLEARCOAT
    float doorHeight=smoothstep(.43,.58,f40Pos.y)*(1.-smoothstep(.76,.89,f40Pos.y));
    float doorLength=smoothstep(-.94,-.64,f40Pos.z)*(1.-smoothstep(.72,1.02,f40Pos.z));
    float doorPolish=doorHeight*doorLength*sidePanel;
    float wingUpright=smoothstep(.747,.873,abs(f40Pos.x))*smoothstep(.768,.940,f40Pos.y)*
      (1.-smoothstep(-1.84,-1.46,f40Pos.z));
    // The polished face of the pigmented enamel supplies the main lobe.
    // The underlying pigmented binder has a much smaller index step.
    material.clearcoatF0=vec3(.0387);
    material.clearcoat*=(1.-1.93*dust)*(1.-.67*ductShade-.84*intakeShade);
    float layup=.019*bonnet+.021*sidePanel*(1.-doorPolish)+.023*(filmFlow-.5)+
      wingUpright*(.044+.020*filmFlow)+(.022*roof+.026*spoiler+.013*rearDeck+.021*haunch)*(.65+.63*filmFlow);
    material.clearcoatRoughness=clamp(material.clearcoatRoughness+.37*dust+layup-.011*doorPolish+.10*ductShade+.18*intakeShade,.070,.41);
   #endif`,
  coat:`
   #ifdef USE_CLEARCOAT
    float lacquer=f40Fine(f40Pos,220.);
    float polishedLayup=f40Grain(f40Pos*vec3(13.5,26.,17.3))-.5;
    float waviness=f40Grain(f40Pos*vec3(28.,35.,19.))-.5;
    // The molded wing and its shoulders carry a smoother wet-sanded film.
    // Keep the fine relief there while reducing larger highlight distortion.
    float bridgePolish=smoothstep(.83,.98,f40Pos.y)*(1.-smoothstep(-1.76,-1.53,f40Pos.z));
    clearcoatNormal=f40Bump(clearcoatNormal,(lacquer-.5)*mix(.000038,.000029,bridgePolish)+.000016*woven+
     polishedLayup*(.00024*roof+.00031*spoiler)*mix(1.,.64,bridgePolish)+
     waviness*(.00014+.00020*bonnet+.00016*sidePanel+.00024*haunch)*mix(1.,.43,bridgePolish));
   #endif`,
  reflection:`
   #if defined(USE_ENVMAP) && defined(USE_CLEARCOAT)
    // Keep the shape of the reflected sky and the unfiltered solar lobe.
    // Average the high-energy sky crest over the resolved polish footprint.
    vec3 coatDirection=inverseTransformDirection(reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix);
    float upFace=inverseTransformDirection(geometryClearcoatNormal,viewMatrix).y;
    float broadPanel=max(max(roof,spoiler),max(.90*rearDeck,.68*haunch));
    float skyFootprint=smoothstep(-.066,mix(.206,.101,broadPanel),coatDirection.y)*
      smoothstep(mix(.22,.065,haunch),mix(.80,.57,haunch),upFace);
    float skyLevel=dot(clearcoatRadiance,vec3(.2126,.7152,.0722));
    float reflectionKnee=mix(.94,.70,broadPanel);
    float crest=max(0.,skyLevel-reflectionKnee);
    float polishedLevel=min(skyLevel,reflectionKnee)+crest/(1.+crest*(.51+1.57*broadPanel));
    clearcoatRadiance*=mix(1.,polishedLevel/max(.00001,skyLevel),skyFootprint*(.50+.35*broadPanel));
   #endif`
 });
}

function lampCover(T,base){
 const material=new T.MeshPhysicalMaterial({...base,color:0x778688,metalness:0,
  ior:1.49,roughness:.089,specularIntensity:.86,transparent:true,
  opacity:.183,depthWrite:false,forceSinglePass:true,envMapIntensity:.86});
 return surface(material,'lamp cover glazing',{
  library:grainGLSL,
  color:`float glassDust=f40Grain(f40Pos*vec3(19.,23.,21.))*(1.-smoothstep(.63,.98,f40Pos.y));`,
  roughness:`roughnessFactor+=.041*glassDust;`,
  output:`
   float glassView=max(0.,dot(normal,normalize(vViewPosition)));
   float glassEdge=pow(1.-glassView,3.2);
   diffuseColor.a=min(.84,mix(diffuseColor.a,.61,glassEdge*.78));
   diffuseColor.a*=1.+.043*glassDust;`
 });
}

function glazing(T,base,id){
 const deck=id===11,frontLamp=id===26,windshield=id===25;
 const material=new T.MeshPhysicalMaterial({...base,color:frontLamp?0x313c3b:deck?0x212e2f:0x273735,metalness:0,
  ior:deck?1.490:1.518,roughness:frontLamp?.090:deck?.121:windshield?.065:.082,specularIntensity:1,transparent:true,
  opacity:frontLamp?.31:deck?.173:windshield?.117:.178,depthWrite:false,forceSinglePass:true,
  envMapIntensity:frontLamp?.86:deck?.81:.96});
 return surface(material,deck?'lexan engine cover':'laminated cabin glazing',{
  library:grainGLSL,
  color:`float glassDust=f40Grain(f40Pos*vec3(19.,23.,21.))*(1.-smoothstep(.63,.98,f40Pos.y));`,
  roughness:`roughnessFactor+=.045*glassDust;`,
  normal:`
   float paneWave=f40Grain(f40Pos*vec3(13.,17.,23.));
   float glassGrain=f40Fine(f40Pos,138.);
   normal=f40Bump(normal,${deck?'.00029':'.00009'}*(paneWave-.5)+.000027*glassGrain);`,
  reflection:`
   #ifdef USE_ENVMAP
    vec3 glassDirection=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);
   float glassSky=smoothstep(.01,.35,glassDirection.y);
    float glassLevel=dot(radiance,vec3(.2126,.7152,.0722));
    float glassCrest=max(0.,glassLevel-${frontLamp?'.58':'.92'});
    float glassSafeLevel=min(glassLevel,${frontLamp?'.58':'.92'})+glassCrest/(1.+${frontLamp?'.85':'.98'}*glassCrest);
    radiance*=mix(1.,glassSafeLevel/max(.00001,glassLevel),glassSky*${deck?'.96':'.61'});
   #endif`,
  output:`
   // Unpolarised dielectric Fresnel. Masking a painted edge remains distinct
   // from the angular opacity of the transparent lens.
   float glassView=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
   float through=sqrt(1.-(1.-glassView*glassView)/(ior*ior));
   float sRatio=(glassView-ior*through)/(glassView+ior*through);
   float pRatio=(ior*glassView-through)/(ior*glassView+through);
   float glassReflect=.5*(sRatio*sRatio+pRatio*pRatio);
   float edgeMask=${deck?'smoothstep(.532,.617,abs(f40Pos.x))':'0.'};
   ${frontLamp?'float filmLoss=diffuseColor.a+.042*glassDust;diffuseColor.a=min(.95,filmLoss+(1.-filmLoss)*glassReflect);':`
   float filmLoss=1.-pow(1.-diffuseColor.a,1./max(through,.60));
   filmLoss=min(.72,filmLoss+edgeMask*.22+.039*glassDust);
   diffuseColor.a=min(.96,filmLoss+(1.-filmLoss)*glassReflect);
   // Standard alpha blends the surface over the cabin. Recover the portion
   // of the dielectric specular lobe that would also be attenuated by alpha.
   outgoingLight+=(reflectedLight.directSpecular+reflectedLight.indirectSpecular)*
     (1./max(.16,diffuseColor.a)-1.)*${deck?'.54':'.66'};`}`
 });
}

function rim(T,base){
 const material=new T.MeshPhysicalMaterial({...base,color:0x989a96,metalness:.80,roughness:.345,clearcoat:.10,
  clearcoatRoughness:.23,envMapIntensity:.85});
 return surface(material,'cast-aluminium',{
  color:`
   float radial=length(f40Pos.yz);
   float polished=smoothstep(.204,.244,radial);
   float barrel=(1.-smoothstep(.038,.145,abs(f40Pos.x)))*smoothstep(.136,.224,radial);
   float latheSpoke=smoothstep(.066,.214,radial);
   diffuseColor.rgb*=mix(.77,1.09,polished)*(1.-.36*barrel)*(1.-.05*latheSpoke);`,
  roughness:`
   float latheFrequency=10600.;
   float latheFade=1.-smoothstep(.36,2.2,fwidth(radial)*latheFrequency);
   float lathe=.5+.5*cos(radial*latheFrequency);
   roughnessFactor+=.14*barrel-.048*polished+.047*latheFade*lathe*polished;`
 });
}

function tyre(T,base,front){
 const material=new T.MeshStandardMaterial({...base,color:0x212124,metalness:0,roughness:.82,envMapIntensity:.74});
 return surface(material,'molded-rubber',{
  uniforms:{f40Marks:markTexture(T),f40FrontAxle:{value:front?1:0}},
  library:grainGLSL+'\nuniform sampler2D f40Marks;uniform float f40FrontAxle;',
  color:`
   float tyreR=length(f40Pos.yz)/.33444;
   float sideR=clamp((tyreR-.746)/.230,0.,1.);
   float tyrePhi=atan(f40Pos.z*sign(f40Pos.x),f40Pos.y)/6.2831853+.5;
   float rubberGrain=f40Fine(f40Pos,176.);
   float shoulder=smoothstep(.875,.989,tyreR);
   float sideMask=smoothstep(.763,.815,tyreR)*(1.-smoothstep(.928,.975,tyreR))*
                  smoothstep(.054,.102,abs(f40Pos.x));
   float marked=texture2D(f40Marks,vec2(tyrePhi,.018+.462*sideR+.5*f40FrontAxle)).r*sideMask;
   float moldRidge=smoothstep(.91,.92,tyreR)*(1.-smoothstep(.923,.931,tyreR))*sideMask;
   diffuseColor.rgb*=.90+.19*rubberGrain+.15*marked+.10*moldRidge;
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.040,.032,.025),.16*shoulder);`,
  roughness:`roughnessFactor+=.065*shoulder-.124*marked-.040*moldRidge+.041*(rubberGrain-.5);`,
  normal:`normal=f40Bump(normal,.00016*marked+.000055*rubberGrain);`
 });
}

function optics(T,base,id){
 const stop=id===28,amber=id===32,primary=id===30;
 const material=new T.MeshPhysicalMaterial({...base,color:stop?0x890e17:amber?0xba6611:primary?0xc5c5bc:0xb2b4ab,
  metalness:0,roughness:stop?.21:.18,clearcoat:.82,clearcoatRoughness:.115,ior:1.48,
  envMapIntensity:.84,
  ...(stop?{emissive:0xec261b,emissiveIntensity:.65}:primary?{emissive:0xffedca,emissiveIntensity:.33}:{})});
 return surface(material,'moulded-lens-'+id,{
  library:grainGLSL,
  color:`
   vec2 optical=vec2(abs(f40Pos.x)-${stop?'.5607':amber?'.7406':'.0'},f40Pos.y-${stop?'.6713':amber?'.6737':'.0'});
   float disk=length(optical);
   float prism=fwidth(optical.x)*1350.;
   float rib=mix(.5+.5*cos(1350.*optical.x+39.*optical.y),.5,smoothstep(.49,2.8,prism));
   float groove=mix(.5+.5*cos(850.*disk),.5,smoothstep(.48,2.8,850.*fwidth(disk)));
   float roundLens=${stop||amber?'1.-step(-1.90,f40Pos.z)':'0.'};
   float radialRim=roundLens*smoothstep(.043,.068,disk);
   float nested=1.-smoothstep(.006,.012,abs(disk-.041));
   float lensCore=mix(.72,1.06,rib)*(1.-.34*radialRim)*
     mix(1.,.83+.27*groove+.15*nested,roundLens);
   diffuseColor.rgb*=lensCore;`,
  roughness:`roughnessFactor+=.060*(1.-rib)+.052*radialRim;`,
  coat:`
   #ifdef USE_CLEARCOAT
    clearcoatNormal=f40Bump(clearcoatNormal,.00015*(.68*rib+.32*roundLens*groove));
   #endif`,
  emission:`totalEmissiveRadiance*=mix(.39,.79,rib)*(1.-radialRim*.55);
    ${stop?`// The filament, reflector ring and tinted outer lens resolve long
    // after the narrow moulding grooves have integrated to a single pixel.
    float hot=1.-smoothstep(.006,.038,disk);
    float crown=1.-smoothstep(.001,.009,abs(disk-.046));
    float lip=1.-smoothstep(.053,.068,disk);
    vec3 tint=vec3(.56,.16,.19)+hot*vec3(.98,.94,.61)+crown*vec3(.52,.18,.09);
    totalEmissiveRadiance*=mix(vec3(1.),tint*(.45+.55*lip),roundLens);`:''}`
 });
}

function grille(T,base){
 return surface(new T.MeshStandardMaterial({...base,color:0x43484a,metalness:.32,roughness:.59,envMapIntensity:.87,vertexColors:true}),'steel-screen',{
  library:grainGLSL,
  color:`
   float screenDust=f40Fine(f40Pos*vec3(.74,1.2,.91),49.);
   float rimShade=max(smoothstep(.72,.86,abs(f40Pos.x)),1.-smoothstep(.544,.592,f40Pos.y));
   float wirePatina=screenDust*screenDust*(.55+.45*rimShade);
   float centerVent=1.-smoothstep(.21,.55,abs(f40Pos.x));
   diffuseColor.rgb*=.73+.31*wirePatina-.23*rimShade+.12*centerVent;
   diffuseColor.rgb+=vec3(.015,.012,.008)*wirePatina;`,
  roughness:`roughnessFactor+=.08*wirePatina+.089*rimShade;`
 });
}

function reflector(T,base){
 const material=new T.MeshPhysicalMaterial({...base,color:0x919390,metalness:0,roughness:.215,ior:1.53,
   clearcoat:.69,clearcoatRoughness:.106,envMapIntensity:.94});
 return surface(material,'prismatic-reflector',{
  library:grainGLSL,
  color:`
   float rearLamp=1.-step(-1.9,f40Pos.z);
   vec2 lens=vec2((abs(f40Pos.x)-.739)/.067,(f40Pos.y-.368)/.038);
   vec2 p=vec2(abs(f40Pos.x),f40Pos.y);
   vec2 cells=p*vec2(129.,169.);
   vec2 lineWidth=fwidth(cells);
   vec2 rib=.5+.5*cos(cells*6.2831853);
   rib=mix(rib,vec2(.5),smoothstep(vec2(.28),vec2(.91),lineWidth));
   float prisms=.51*rib.x+.31*rib.y+.18*rib.x*rib.y;
   float inset=1.-smoothstep(.66,1.05,max(abs(lens.x),abs(lens.y)));
   float upperFacet=smoothstep(-.64,.71,lens.y);
   float lampTone=mix(.36,.79+.39*prisms+.19*upperFacet,inset);
   diffuseColor.rgb*=mix(.80+.23*prisms,lampTone,rearLamp);`,
  roughness:`roughnessFactor+=.11*rearLamp*(1.-inset)+.037*(1.-prisms);`,
  coat:`
   #ifdef USE_CLEARCOAT
    clearcoatNormal=f40Bump(clearcoatNormal,.00015*prisms*mix(.59,inset,rearLamp));
   #endif`
 });
}

function chrome(T,base){
 return surface(new T.MeshStandardMaterial({...base,metalness:.88,roughness:.29,envMapIntensity:.77}),'brightwork',{
  library:grainGLSL,
  color:`
   float surround=step(f40Pos.z,-2.049)*smoothstep(.535,.552,f40Pos.y)*
                   (1.-smoothstep(.565,.593,f40Pos.y));
   float pipe=step(f40Pos.z,-1.99)*(1.-smoothstep(.105,.192,abs(f40Pos.x)))*
              (1.-smoothstep(.31,.421,f40Pos.y));
   float soot=f40Grain(f40Pos*vec3(118.,121.,172.));
   float heatTint=pipe*smoothstep(.06,.23,(-f40Pos.z-2.)+soot*.14);
   vec3 steelTint=mix(vec3(.56,.52,.42),vec3(.44,.50,.61),soot);
   diffuseColor.rgb*=mix(vec3(1.),steelTint,heatTint*.77)*mix(1.,.35,surround);`,
  roughness:`roughnessFactor+=pipe*(.10+.048*soot)+.21*surround;`
 });
}


function castHardware(T,base,red){
 const m=new T.MeshStandardMaterial({...base,color:red?0x8b3023:0x747068,
  metalness:red?.11:.51,roughness:red?.57:.62,envMapIntensity:.78});
 return surface(m,red?'engine-red-crinkle':'engine-castings',{
  library:grainGLSL,
  color:`
   float sand=f40Fine(f40Pos*vec3(.97,.91,1.14),201.);
   float bay=step(f40Pos.z,-.52)*smoothstep(.30,.66,f40Pos.y);
   float under=exp(-3.4*(max(.0,f40Pos.y-.10)));
   diffuseColor.rgb*=.81+.22*sand+.12*bay-.17*under;
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.073,.062,.046),.17*under*(1.-sand));`,
  roughness:`roughnessFactor+=.12*(sand-.1)+.047*under;`,
  normal:`normal=f40Bump(normal,(sand-.5)*${red?'.00022':'.00014'});`
 });
}

function upholstery(T,base){
 const material=new T.MeshStandardMaterial({...base,color:0x252421,metalness:0,roughness:.68});
 return surface(material,'Vigogna cloth and steering wheel',{
  library:grainGLSL,
  color:`
   // The two textile shells share a donor batch with the steering wheel.
   // Its frontmost vertices are separate from the seats in car coordinates.
   float seat=1.-step(.369,f40Pos.z);
   float thread=f40Fine(f40Pos*vec3(1.01,.86,1.2),286.);
   float nap=f40Grain(f40Pos*vec3(62.,40.,65.));
   vec3 cloth=vec3(.225,.022,.025)*(.87+.24*thread+.11*nap);
   diffuseColor.rgb=mix(diffuseColor.rgb,cloth,seat);`,
  roughness:`roughnessFactor+=seat*(.154+.039*thread);`,
 });
}

function cockpitTrim(T,base){
 return surface(new T.MeshPhysicalMaterial({...base,color:0x383430,metalness:0,roughness:.81,
  specularIntensity:.28,envMapIntensity:.55}),'matte vinyl dash and cabin trim',{
  library:grainGLSL,
  color:`float vinyl=f40Fine(f40Pos*vec3(.98,1.14,1.02),225.);
   diffuseColor.rgb*=.97+.06*vinyl;`,
  roughness:`roughnessFactor+=.053*(vinyl-.5);`,
  normal:`normal=f40Bump(normal,(vinyl-.5)*.000052);`
 });
}

export function finishF40Materials(T,descriptions){
 const materials=descriptions.map((desc,id)=>{
  const p=desc.pbrMetallicRoughness??{},[r,g,b,a]=p.baseColorFactor??[.75,.77,.78,1];
  const base={name:desc.name,color:new T.Color(r,g,b),metalness:p.metallicFactor??.65,
   roughness:Math.max(.16,p.roughnessFactor??.5),side:T.DoubleSide};
  if(desc.alphaMode==='BLEND')Object.assign(base,{transparent:true,opacity:a,depthWrite:false,forceSinglePass:true});
  if(id===0)return paint(T,base);
  if([10,11,25,26].includes(id))return glazing(T,base,id);
  if(id===14)return lampCover(T,base);
  if([28,30,31,32].includes(id))return optics(T,base,id);
  if(id===19)return rim(T,base);
  if(id===27)return tyre(T,base,false);
  if(id===13)return grille(T,base);
  if(id===24)return reflector(T,base);
  if(id===3)return chrome(T,base);
  if(id===5)return cockpitTrim(T,base);
  if(id===1)Object.assign(base,{color:0x6c6a65,metalness:.73,roughness:.53});
  if(id===2)Object.assign(base,{color:0x28292b,metalness:.08,roughness:.68});
  if(id===21)return upholstery(T,base);
  if(id===16||id===17)return castHardware(T,base,id===17);
  return new T.MeshStandardMaterial(base);
 });
 const tyreDescription=descriptions[27];
 const frontTyre=tyre(T,{name:tyreDescription.name,side:T.DoubleSide},true);
 return {materials,frontTyre};
}
