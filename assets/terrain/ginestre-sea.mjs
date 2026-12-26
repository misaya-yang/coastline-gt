import {capeShallows} from './cape-shallows.mjs';

/** The water covers the existing sea datum. The main shore curve and each
 * detached reef's surveyed waterline drive refraction, foam and wave height.
 * Offshore wind waves use an analytic slope, with screen-footprint filtering. */
export function ginestreSeaMaterial(T,{coastT,shores,seaLevel,sunlight,weather,shoreMaterial,low=false}) {
 const isClear=weather==='clear';
 const material=new T.ShaderMaterial({
  name:'Ligurian Sea / offshore swell and broken surf',
  defines:low?{}:{COAST_FINE_WAVES:1},
  uniforms:{
   ...capeShallows(T,shores,seaLevel),
   clock:{value:0},
   coastT:{value:coastT},
   coastPlate:{value:null},
   coastPlateOn:{value:0},
   coastShower:{value:new T.Vector4(0,1,0,0)},
   coastFrontClock:{value:0},
   coastRainHorizon:{value:new T.Color()},
   seabedMap:{value:null},
   seabedOn:{value:0},
   stormWind:{value:isClear?0:weather==='rain'?1:.34},
   sunDir:{value:new T.Vector3(...sunlight).normalize()},
  },
  vertexShader:`
   varying vec3 wp;
   void main(){
    wp=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
   }`,
  fragmentShader:`
   varying vec3 wp;
   uniform float clock,stormWind,coastPlateOn,seabedOn,coastFrontClock;
   uniform vec4 coastShower;
   #ifdef COAST_FRONT
    uniform sampler2D coastStormPlate;
   #endif
   uniform vec3 coastRainHorizon;
   uniform vec3 sunDir;
   uniform sampler2D coastT,coastPlate,capeShelf,seabedMap;
   uniform vec4 shelfRect;

   float hash(vec2 p){
    vec3 h=fract(p.xyx*.1031);
    h+=dot(h,h.yzx+33.33);
    return fract((h.x+h.y)*h.z);
   }
   float noise(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
   }
   float coastAt(float z){
    vec2 rg=texture2D(coastT,vec2(clamp((z+1500.)/3600.,0.,1.),.5)).rg;
    return -540.+620.*dot(rg,vec2(65280.,255.))/65535.;
   }
   vec3 reflectedSkyPlate(vec2 uv){
    #ifdef COAST_FINE_WAVES
      // Angular equirectangular coordinates wrap at the west meridian.
      // Preserve the local footprint so the reflection cannot jump mips.
      vec2 dx=dFdx(uv),dy=dFdy(uv);
      dx.x-=round(dx.x);dy.x-=round(dy.x);
      return textureGrad(coastPlate,uv,dx,dy).rgb;
    #else
      return texture2D(coastPlate,uv).rgb;
    #endif
   }
   vec3 skyDir(vec3 d){
    d=normalize(vec3(d.x,max(d.y,.015),d.z));
    if(coastPlateOn>2.5){
     // A breaking crest reflects the same cloud and horizon as its shore.
     vec3 ray=normalize(d-vec3(coastShower.z,0.,coastShower.w)*coastFrontClock*.00013);
     vec2 uv=vec2(atan(ray.z,ray.x)*.159154943+.5+coastShower.x,asin(clamp(ray.y,0.,1.))*.636619772);
     vec3 incoming=(exp2(reflectedSkyPlate(uv)*7.6)-1.)*(.2*coastShower.y);
     return mix(coastRainHorizon,incoming,smoothstep(.0,.144,d.y));
    }
    if(coastPlateOn>1.5){
     vec2 uv=vec2(atan(d.z,d.x)*.159154943+.5,asin(clamp(d.y,0.,1.))*.636619772);
     vec3 bright=(exp2(reflectedSkyPlate(uv)*7.6)-1.)*.2;
     #ifdef COAST_FRONT
      vec3 ray=normalize(d-vec3(coastShower.z,0.,coastShower.w)*coastFrontClock*.00013);
      vec2 wetUV=vec2(atan(ray.z,ray.x)*.159154943+.5+coastShower.x,asin(clamp(ray.y,0.,1.))*.636619772);
      vec3 grey=(exp2(texture2D(coastStormPlate,wetUV).rgb*7.6)-1.)*(.2*coastShower.y);
      bright=mix(bright,mix(coastRainHorizon,grey,smoothstep(.0,.144,d.y)),stormWind);
     #endif
     return bright;
    }
    if(coastPlateOn>.5) return reflectedSkyPlate(vec2(atan(d.z,d.x)*.159154943+.5,asin(d.y)*.318309886+.5));
    vec3 overcast=vec3(.35,.41,.45)*mix(.97,1.04,smoothstep(.01,.8,d.y));
    return mix(vec3(.25,.43,.57),overcast,stormWind);
   }
   // For each gravity-wave band the angular frequency is sqrt(g * k).
   // Integrate the screen footprint as a filtered phase, including at the
   // horizon where a single pixel can cover several wavelengths.
   vec2 wave(vec2 pos,vec2 axis,float waveNumber,float amplitude,float phase0){
    float phase=dot(pos,axis)*waveNumber-clock*sqrt(9.81*waveNumber)+phase0;
    float waveCoverage=1.-smoothstep(.61,3.14,fwidth(phase));
    return axis*(amplitude*waveNumber*cos(phase)*waveCoverage);
   }
   void main(){
    vec3 eye=normalize(cameraPosition-wp);
    float dist=length(cameraPosition-wp);
    vec2 q=wp.xz;
    float shoreAt=coastAt(q.y);
    float shoreGrade=(coastAt(q.y+4.)-shoreAt)*.25;
    float coastRun=max(0.,(shoreAt-q.x)*inversesqrt(1.+shoreGrade*shoreGrade));
    vec2 shelfUV=(q-shelfRect.xy)*shelfRect.zw;
    float rockShelf=texture2D(capeShelf,shelfUV).r;
    float reefRun=29.*(1.-rockShelf);
    // The offshore mask is truncated at the extent of the intertidal shelf.
    bool nearReef=rockShelf>.018&&reefRun<coastRun;
    float run=nearReef?reefRun:coastRun;
    float depth=run*(.19+.052*run);
    float shallows=1.-smoothstep(.48,11.5,depth);
    // The converging breakwaters shelter the inner marina from long swell.
    float shelter=smoothstep(-222.,-174.,q.x)*smoothstep(-509.,-486.,q.y)
      *(1.-smoothstep(-441.,-413.,q.y));

    vec2 footprint=fwidth(q);
    float footprintM=max(footprint.x,footprint.y);
    float gust=mix(noise(q*.012+clock*vec2(.037,.016)),.5,smoothstep(8.,75.,footprintM));
    float phase=gust*1.87+noise(q*.035+vec2(-13.,37.));
    vec2 offshore=wave(q,vec2(.759,.651),.41,.24,phase);
    offshore+=wave(q,vec2(-.156,.988),.63,.17,phase*1.4+2.27);
    offshore+=wave(q,vec2(.963,-.269),1.07,.068,phase*.83+4.9);
    vec2 ripple=wave(q,vec2(.551,.835),4.21,.013,phase+7.6);
    #ifdef COAST_FINE_WAVES
      offshore+=wave(q,vec2(.398,-.917),1.73,.036,phase+8.27);
      ripple+=wave(q,vec2(.804,-.595),7.31,.005,phase+3.2);
    #endif
    float surge=run*.96+phase-clock*1.32;
    vec2 onshore=normalize(vec2(1.,-shoreGrade));
    if(nearReef&&shallows>.02){
      vec2 delta=shelfRect.zw*3.5;
      vec2 gradient=vec2(texture2D(capeShelf,shelfUV+vec2(delta.x,0.)).r-rockShelf,
                        texture2D(capeShelf,shelfUV+vec2(0.,delta.y)).r-rockShelf);
      onshore=normalize(gradient+.001*onshore);
    }
    vec2 surgeSlope=.070*cos(surge)*onshore*(1.-smoothstep(.95,2.75,fwidth(surge)));
    vec2 slope=mix(offshore,surgeSlope,.72*shallows)+ripple*(.78+.46*gust);
    slope*=(1.+stormWind*.40)*(1.-shelter*.65);
    vec3 normal=normalize(vec3(-slope.x,1.,-slope.y));

    float incidence=max(.001,dot(normal,eye));
    float fresnel=.0204+.9796*pow(1.-incidence,5.);
    vec3 mirror=reflect(-eye,normal);
    vec3 reflected=skyDir(mirror);
    // For steep wavelets the mirror ray meets another wave before it sees
    // the sky. Cross-polarised shooting also rejects part of the fixed glare.
    float horizonVisibility=smoothstep(-.12,.125,mirror.y);
    vec3 ambientReflection=mix(vec3(.12,.225,.341),vec3(.23,.28,.30),stormWind);
    reflected=mix(ambientReflection,reflected,horizonVisibility*.83);
    fresnel*=mix(.63,.89,stormWind);
    // Windward slopes obscure grazing reflections from the lee. Carry
    // unresolved slope variance into the limit where wave() has faded.
    if(coastPlateOn>1.5&&coastPlateOn<2.5){
     float sigma=.083+.044*gust;
     float spread=clamp(length(slope)*.6+sigma,.08,.31);
     float clearance=clamp(eye.y,.0,1.);
     float masking=clearance/(clearance+spread);
     fresnel*=.38+.49*masking;
     vec3 trough=vec3(.008,.071,.178)*(.81+.39*gust);
     reflected=mix(trough,reflected,smoothstep(-spread,.40,mirror.y));
    }
    vec3 skyHorizon=skyDir(vec3(-eye.x,.026,-eye.z));
    // Broad forward scatter between waves is much darker than the sky.
    // Beer-Lambert attenuation leaves more green light on the rocky shelf.
    vec3 transmission=exp(-vec3(.69,.30,.22)*depth/max(.29,incidence));
    float crestFace=clamp(dot(normal.xz,vec2(.69,-.72)),-.23,.23);
    vec3 water=vec3(.008,.061,.118)*mix(1.,.69,stormWind)*(1.+.51*crestFace);
    if(coastPlateOn>1.5&&coastPlateOn<2.5){
     vec2 axis=vec2(.861,.508);
     vec2 fetch=vec2(dot(q,axis),dot(q,vec2(-axis.y,axis.x)));
     float shear=mix(noise(fetch*vec2(.005,.026)+vec2(.014*clock,0.)),.5,smoothstep(16.,66.,footprintM));
     float bed=smoothstep(.06,.52,shallows);
     water=mix(vec3(.004,.052,.143),vec3(.013,.212,.218),bed)
        *(.67+.47*shear+.23*gust+.81*crestFace);
    }
    vec3 stone=vec3(.158,.193,.133);
    if(seabedOn>.5&&shallows>.01){
     vec3 scan=texture2D(seabedMap,q*.173+normal.xz*.78).rgb;
     stone*=mix(.58,1.52,smoothstep(.04,.34,dot(scan,vec3(.2126,.7152,.0722))));
    }
    vec3 sea=mix(mix(water,stone,transmission*.68),reflected,fresnel);
    vec3 halfLight=normalize(eye+sunDir);
    float facet=max(.01,dot(normal,halfLight));
    float gloss=mix(306.,48.,smoothstep(100.,1300.,dist));
    float receive=smoothstep(0.,.27,dot(normal,sunDir));
    sea+=vec3(.66,.49,.31)*(1.-stormWind)*pow(facet,gloss)*receive*(.40+.60*gust);

    // A wave field below pixel resolution still reflects a varying
    // fraction of the solar disc. Integrate a rough wind-driven lobe
    // across that footprint in place of individual distant facets.
    if(coastPlateOn>1.5&&coastPlateOn<2.5){
      float froth=smoothstep(.11,.19,length(slope))*smoothstep(.65,.9,gust);
      float ms=.028+.015*gust;
      float angle2=dot(halfLight.xz,halfLight.xz);
      float shimmer=exp(-angle2/ms)*smoothstep(1.5,17.,footprintM);
      sea+=vec3(.81,.83,.84)*.32*froth+vec3(1.,.896,.73)*shimmer*(.27+1.04*gust)*(1.-stormWind);
    }
    // Breaking waves arrive in sets. Foam follows the receding crest and
    // becomes patchy on their advancing and turbulent edges.
    float pulse=noise(vec2(q.y*.043,clock*.079))+gust*.24;
    float foamAge=fract(surge*.159154943);
    float foamStrip=smoothstep(.04,.25,foamAge)*(1.-smoothstep(.30,.65,foamAge));
    float swash=smoothstep(.18,.90,run)*(1.-smoothstep(2.3,5.8+2.*stormWind,run));
    float lace=noise(q*vec2(.83,.62)+vec2(clock*.40,-clock*.23));
    float foam=swash*foamStrip*smoothstep(.40,.84,pulse+.38*lace)*(1.-shelter*.83);
    float openCaps=stormWind*smoothstep(.74,.92,gust+.15*lace)*smoothstep(.093,.21,length(slope));
    sea=mix(sea,vec3(.53,.59,.60),clamp(.83*foam+.35*openCaps,0.,.87));
    float air=1.-exp(-pow(.00052*max(0.,dist-280.),2.0));
    sea=mix(sea,skyHorizon,air*.91);
    gl_FragColor=vec4(sea,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
 shoreMaterial?.then(ground=>{
  const map=ground?.userData.shoreTile;
  if(!map)return;
  material.uniforms.seabedMap.value=map;
  material.uniforms.seabedOn.value=1;
 }).catch(()=>{});
 return material;
}
