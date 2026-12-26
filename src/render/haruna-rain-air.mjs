import { akinaBeamUVScale } from './akina-headlamps.mjs';

// Integrate light scattered by rain between the eye and the first opaque
// receiver. Use the same angular distribution as the physical projectors.
const wetBeam = `
 uniform sampler2D harunaLampProfile;
 uniform vec3 harunaOrigin,harunaAxis,harunaSide,harunaLampTint;
 uniform float harunaLampHalf,harunaLampFlux;

 void clipHarunaRain(vec2 plane, inout vec2 interval){
   if(abs(plane.y)<1e-5){
     if(plane.x<0.) interval.y=interval.x;
   }else{
     float hit=-plane.x/plane.y;
     if(plane.y>0.) interval.x=max(interval.x,hit);
     else interval.y=min(interval.y,hit);
   }
 }

 vec3 harunaRainLight(vec3 eyePoint){
   if(harunaLampFlux<.001)return vec3(0.);
   vec3 ray=mat3(wetWorld)*eyePoint;
   float depth=max(length(ray),.01);
   ray/=depth;
   float forward=dot(ray,harunaAxis);
   if(forward<.46||depth<.25) return vec3(0.);
   vec3 up=normalize(cross(harunaAxis,harunaSide));
   vec3 from=wetWorld[3].xyz-harunaOrigin;
   vec3 p=vec3(dot(from,harunaSide),dot(from,up),dot(from,harunaAxis));
   vec3 v=vec3(dot(ray,harunaSide),dot(ray,up),forward);
   vec2 interval=vec2(max(.12,(1.8-p.z)/v.z),min(depth,(52.-p.z)/v.z));
   float width=harunaLampHalf+.13;
   clipHarunaRain(vec2(width+.45*p.z-p.x,.45*v.z-v.x),interval);
   clipHarunaRain(vec2(width+.45*p.z+p.x,.45*v.z+v.x),interval);
   clipHarunaRain(vec2(.06*p.z+.12-p.y,.06*v.z-v.y),interval);
   clipHarunaRain(vec2(p.y+.27*p.z+.13,v.y+.27*v.z),interval);
   if(interval.x>=interval.y) return vec3(0.);

   float stepSize=(interval.y-interval.x)*.125;
   float scatter=0.;
   for(int i=0;i<8;i++){
     float distanceToEye=interval.x+(float(i)+.5)*stepSize;
     vec3 q=p+distanceToEye*v;
     // The spots converge about 42 m out. Their map's horizontal axis
     // points left as seen from the front of the lamp, opposite vehicle X.
     float lampGap=harunaLampHalf-.015*q.z;
     float uvScale=${akinaBeamUVScale.toFixed(8)}/q.z;
     vec2 uvLeft=.5+vec2(-q.x+lampGap,q.y)*uvScale;
     vec2 uvRight=.5+vec2(-q.x-lampGap,q.y)*uvScale;
     float beam=texture2D(harunaLampProfile,uvLeft).r+texture2D(harunaLampProfile,uvRight).r;
     float support=smoothstep(1.8,5.,q.z)*(1.-smoothstep(28.,52.,q.z));
     float transmittance=exp(-.00158*(q.z+distanceToEye));
     scatter+=beam*support*transmittance/(1.+.09*q.z*q.z);
   }
   float phase=.36+.64*pow(forward,6.);
   return harunaLampTint*min(.012,scatter*stepSize*phase*harunaLampFlux*.0047);
 }
`;

export function mountHarunaRainAir(material, uniforms, projectors) {
  Object.assign(uniforms, {
    harunaOrigin: projectors.origin, harunaAxis: projectors.axis,
    harunaSide: projectors.side, harunaLampHalf: projectors.spacing,
    harunaLampProfile: projectors.profile, harunaLampTint: projectors.tint,
    harunaLampFlux: projectors.flux
  });
  material.fragmentShader = material.fragmentShader
    .replace('void main(){', wetBeam + '\n void main(){')
    .replace('gl_FragColor=vec4(col,1.);', 'gl_FragColor=vec4(col+harunaRainLight(point),1.);');
}
