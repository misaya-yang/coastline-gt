// World-space showers. Positions refer to the playable valley, metres in XZ.
// Wind also drives the visible drops. Cloud base is an elevation in the map
// datum, so it stays fixed when the car dives into a lower switchback.
export const banks={
 ginestre:{wind:[3.7,-1.14],base:166,front:[-421,370,144,296],far:[169,-363,285,110],
  horizon:[.225,.298,.356],ribbon:.00234,scud:.0046,drop:0xc5d6de},
 alpine:{wind:[-1.93,1.17],base:143,front:[-142,327,163,261],far:[357,-113,247,169],
  horizon:[.295,.344,.411],ribbon:.00185,scud:.0089,drop:0xbdcad9},
 bayin:{wind:[4.57,1.36],base:285,front:[-605,265,209,345],far:[366,134,390,189],
  horizon:[.269,.309,.329],ribbon:.00215,scud:.0035,drop:0xb7cedb},
 city:{wind:[-2.12,1.76],base:141,front:[-76,419,185,215],far:[189,-294,228,87],
  horizon:[.207,.249,.285],ribbon:.00285,scud:.0046,drop:0xb9cbd2},
 haruna:{wind:[-.96,.49],base:152,front:[-250,294,150,190],far:[282,-156,138,154],
  horizon:[.204,.263,.308],ribbon:.0036,scud:.0068,drop:0xb6c4cb},
 akina:{wind:[-.96,.49],base:152,front:[-250,294,150,190],far:[282,-156,138,154],
  horizon:[.052,.081,.118],ribbon:.0036,scud:.0068,drop:0x899cad},
 forest:{wind:[.93,.42],drop:0x9ab6ba}
};
const number=value=>value.toFixed(6);
const vec=values=>'vec'+values.length+'('+values.map(number).join(',')+')';

export function showerSource(id){
 const climate=banks[id];
 if(!climate?.front)return '';
 const {wind,base,front,far,ribbon,scud}=climate;
 return `
 uniform float mesaWeatherClock;
 const vec2 showerWind=${vec(wind)};
 const float showerBase=${number(base)};
 float showerNoise(vec2 p){
  vec2 a=floor(p),t=fract(p);t=t*t*(3.-2.*t);
  vec4 h=fract(dot(a,vec2(.1031,.0973))+vec4(0.,.1031,.0973,.2004));
  h*=h+33.33;h=fract(h*h);
  return mix(mix(h.x,h.y,t.x),mix(h.z,h.w,t.x),t.y);
 }
 float showerBank(vec2 p,vec4 edge){
  vec2 q=(p-edge.xy)/edge.zw;
  return exp(-dot(q,q));
 }
 // Rain falls below a broken cloud shelf. Higher droplets were blown a
 // shorter distance. Fine veils tear away from the main upwind front.
 vec3 showerAt(vec3 p){
  vec2 drift=showerWind*mesaWeatherClock;
  vec2 q=p.xz-drift+showerWind*(.086*p.y);
  float broad=showerNoise(q*.0041+vec2(27.1,.47));
  vec2 shear=mat2(.895,-.447,.447,.895)*q;
  float filament=showerNoise(shear*vec2(.015,.0053)+broad*1.43+vec2(2.8,.0029*p.y));
  float front=max(showerBank(q,${vec(front)}),showerBank(q,${vec(far)}));
  float bottom=showerBase+66.*(broad-.5)+32.*(filament-.5)-39.*front;
  float high=smoothstep(bottom-49.,bottom+21.,p.y);
  float exitLayer=1.-smoothstep(bottom+23.,bottom+129.,p.y);
  float water=(.053+.27*smoothstep(.24,.86,broad)+front*(.17+1.17*filament))*exitLayer;
  float fog=high*(.13+.86*front+.24*filament)*exitLayer;
  return vec3(water,fog,filament);
 }
 float mistLayer(vec3 p){
  vec3 eventCell=showerAt(p);
  return ${number(ribbon)}*eventCell.x+${number(scud)}*eventCell.y;
 }
 `;
}

// Integrate from the near road to the first solid surface. The same kernel
// sees the cloud deck on sky rays. Fronts cannot follow the camera or
// bleed across a foreground tree trunk.
export function rainColumn(id,low){
 return showerSource(id)+`
 const int bankSteps=${low?3:8};
 const vec3 showerTint=${vec(banks[id].horizon)};
 vec3 rainPath(vec3 film,vec3 ray){
  float range=length(ray);
  if(range<22.)return film;
  float stepM=(min(range,1660.)-22.)/float(bankSteps);
  vec3 direction=ray/range;
  float transmittance=1.;
  vec3 light=vec3(0.);
  for(int i=0;i<bankSteps;i++){
   float d=22.+(float(i)+.5)*stepM;
   vec3 p=cameraPosition+direction*d;
   float density=mistLayer(p);
   float through=exp(-stepM*density*smoothstep(22.,90.,d));
   float shade=1.-.49*smoothstep(.00033,.00327,density);
   vec3 veil=showerTint*mix(vec3(.83,.91,1.03),vec3(1.06,1.04,.98),shade);
   light+=transmittance*(1.-through)*veil*shade;
   transmittance*=through;
  }
  return film*transmittance+light;
 }
 `;
}

export function rainCeiling(id,low){
 return rainColumn(id,low)+`
 uniform sampler2D wxCapture;
 uniform vec3 wxSun,wxGround;
 varying vec3 wxDir;
 void main(){
  vec3 d=normalize(wxDir);
  float h=max(0.,d.y);
  // Horizontal advection, retaining the orientation of the captured sky.
  vec3 up=normalize(d-vec3(showerWind.x,0.,showerWind.y)*mesaWeatherClock*.00013);
  vec2 uv=vec2(atan(up.z,up.x)*.159154943+.5+wxSun.x,asin(clamp(up.y,0.,1.))*.63662);
  vec3 raw=texture2D(wxCapture,uv).rgb;
  vec3 photo=(exp2(raw*7.6)-1.)*.2*wxSun.y;
  ${id==='akina'?'photo=mix(photo,photo.b*vec3(.49,.78,1.18),.91);':''}
  vec3 deck=mix(showerTint,photo,smoothstep(.0,.144,h));
  float reach=clamp((showerBase+125.-cameraPosition.y)/max(.04,h),165.,1660.);
  vec3 sky=rainPath(deck,d*reach);
  gl_FragColor=vec4(mix(wxGround,sky,smoothstep(-.106,.004,d.y)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;
}
