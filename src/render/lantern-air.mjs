// Scattering along the visible part of a ray through each lantern's downward
// lobe. The emitter pose, colour and distance fade also feed the receivers.
const shaft = `
 uniform vec4 fixturePosition[9],fixtureAim[9];
 uniform vec3 fixtureColour[9];
 uniform int fixtureCount;
 uniform float lampExtinction;
 vec3 lanternAir(vec3 viewPoint){
   vec3 ray=mat3(wetWorld)*viewPoint;
   float lengthM=max(.01,length(ray));
   ray/=lengthM;
   vec3 sum=vec3(0.);
   for(int i=0;i<min(4,fixtureCount);++i){
     vec3 src=fixturePosition[i].xyz-wetWorld[3].xyz;
     float t=dot(src,ray);
     if(t<-8.||t>lengthM+8.)continue;
     vec3 normalOffset=ray*t-src;
     float b2=dot(normalOffset,normalOffset);
     if(b2>=121.)continue;
     // Analytic inverse-square integral over the clipped segment.
     float b=sqrt(b2+.17);
     float lo=max(-11.,-t),hi=min(11.,lengthM-t);
     float power=(atan(hi/b)-atan(lo/b))/b;
     vec3 axis=fixtureAim[i].xyz;
     vec3 p=normalOffset+ray*clamp(dot(ray,axis)*b*.82,lo,hi);
     float cosine=clamp(dot(p,axis)*inversesqrt(.026+dot(p,p)),0.,1.);
     float phase=.045+.96*cosine*cosine;
     float air=power*phase*(1.-smoothstep(12.,121.,b2));
     sum+=fixtureColour[i]*(air*fixtureAim[i].w*lampExtinction);
   }
   return sum;
 }`;

export function mountLanternAir(surface,fixtures,weather) {
  if (surface.uniforms.lampExtinction) return;
  Object.assign(surface.uniforms,fixtures,{
    lampExtinction:{value:weather==='fog'?.00039:weather==='rain'?.00020:.000048}
  });
  surface.fragmentShader=surface.fragmentShader
    .replace('void main(){',shaft+'\n void main(){')
    .replace('col+=glare*mix(.005,.012,night);',
      'col+=glare*mix(.005,.012,night);\n   col+=lanternAir(point);');
  surface.needsUpdate=true;
}
