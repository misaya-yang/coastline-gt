import {fruitaPrecipitation,fruitaRainScattering} from './fruita-precipitation.mjs';

// A clear column has a short mineral-dust layer beneath much clearer air.
// Rain adds a moving low shelf and a second bank below cloud base. Integrate
// extinction in metres and use the sky's horizon radiance as the far limit.
const wetColumn=`
uniform float mesaWeatherClock;
float cloudCell(vec2 p){
 vec2 a=floor(p),t=fract(p);t=t*t*(3.-2.*t);
 vec4 h=fract(vec4(dot(a,vec2(.1031,.0973)))+vec4(0.,.1031,.0973,.2004));
 h*=h+33.33;h=fract(h*h);
 return mix(mix(h.x,h.y,t.x),mix(h.z,h.w,t.x),t.y);
}
float mistLayer(vec3 p){
 vec2 drift=vec2(2.24,.61)*mesaWeatherClock;
 vec2 uv=(p.xz-drift)*vec2(.0025,.0043);
 float front=cloudCell(uv+vec2(.47,7.03));
 float tuft=cloudCell(uv*3.3+vec2(6.31+.003*p.y,21.4));
 float rainband=smoothstep(.26,.75,front*.72+tuft*.28);
 float base=154.+84.*front-59.*tuft;
 float low=1.-smoothstep(14.,76.,p.y);
 // Wind tears holes in low scud on one slope while the adjacent cliff
 // stays visible. The transition is in metres and moves with the front.
 float wisps=cloudCell(uv*8.+vec2(.011*p.y,-.006*p.y));
 float scud=smoothstep(base-74.,base+33.,p.y+(wisps-.5)*52.);
 return .27+rainband*(.8+.69*low)+scud*(1.18+1.35*tuft);
}
`;
const rainDepth=`
 vec3 q=cameraPosition;
 // The short path stays in one cell. Integrate the entire front for
 // distant geology, keeping both results continuous at the transition.
 if(range>14.){
  float column=mistLayer(q+.51*ray);
  if(range>75.){
   float sides=.26*mistLayer(q+.15*ray)+.32*mistLayer(q+.87*ray);
   column+=smoothstep(75.,140.,range)*(sides-.58*column);
  }
  tau+=(range-14.)*.00076*column;
 }
`;

export function canyonAir(weather,low,{regional=false}={}){
 const clock={value:0},wet=weather==='rain';
 return {
  key:(regional?'|regional-column-':'|fruita-air-')+weather+(low?'-light':''),
  uniforms:wet?{mesaWeatherClock:clock}:{},
  code(source){
   if(!wet)return source;
   if(!regional){
    const samples=low?4:12;
    return '#define FRUITA_RAIN_SAMPLES '+samples+'\nuniform float mesaWeatherClock;\n'+
     fruitaPrecipitation+fruitaRainScattering+source.replace(
      'return mix(surface,air,f);',
      'return fruitaRainThrough(mix(surface,air,f),cameraPosition,ray,air,mesaWeatherClock);');
   }
   const density=low?'tau+=max(0.,range-14.)*.00076*mistLayer(cameraPosition+.56*ray);':rainDepth;
   return wetColumn+source.replace('float f=1.-exp(-clamp(tau,0.,12.));',density+'\n float f=1.-exp(-clamp(tau,0.,12.));');
  },
  tune(U){
   if(weather==='fog'){
    U.coastAirLayer.value.set(13,1/25,.075,2.2);
    U.coastAirRho.value=.0098;
    U.coastAirSky.value.setHex(0xabb7c4);
    U.coastAirLight.value.setHex(0xd5c2ae);
    return;
   }
   const near=U.coastAirLayer.value;
   near.set(10,1/(wet?44:82),wet?.25:.29,wet?3:5);
   U.coastAirRho.value=wet?.00074:.00034;
   if(wet){
    U.coastAirSky.value.setRGB(.143,.178,.215);
    U.coastAirLight.value.setRGB(.242,.28,.31);
    U.coastAirSunK.value=.35;
   }
  },
  update(time){clock.value=time;}
 };
}
