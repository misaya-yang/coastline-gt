// Integrate a finite, moving bank up to the actual opaque surface. Retain
// the material-space height integral in reflections and on the direct path.
// Only the final view through fog replaces it with a heterogeneous column.
const clouds={
 // upwind drift (m/s), optical depth per metre, air tint, base height
 ginestre:[2.34,-.35,.0108,0xb3bfcc,9],city:[1.28,.82,.0132,0xabbbc6,3],
 alpine:[-1.9,1.3,.0095,0xb4cadd,37],forest:[.49,.7,.0138,0x96a8ad,22],
 bayin:[2.76,1.2,.0098,0xb4c4c8,26],desert:[.75,-.48,.0116,0xc5bdb3,16],
 haruna:[-.72,.36,.0122,0xa5b5ba,76],
 akina:[-.72,.36,.0114,0x475c78,76]
};

export function humidityLattice(T){
 const n=32,values=new Uint8Array(n*n*n);
 let seed=54089;
 for(let i=0;i<values.length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  values[i]=seed>>>24;
 }
 const field=new T.Data3DTexture(values,n,n,n);
 field.format=T.RedFormat;field.type=T.UnsignedByteType;
 field.wrapS=field.wrapT=field.wrapR=T.RepeatWrapping;
 field.magFilter=field.minFilter=T.LinearFilter;
 field.unpackAlignment=1;field.needsUpdate=true;
 return field;
}
const column=`
 uniform highp sampler2DShadow airAtlas;
 uniform mat4 airClip;
 uniform vec3 airSource;
 uniform vec3 airHue;
 uniform float airTime;
 uniform vec4 airMotion;
 uniform highp sampler3D dewField;
 uniform vec3 airLamp,airAxis,airRight;
 uniform float airHalf;
 // Integrate the actual tilted and steered projectors between the viewer
 // and the depth hit. No translucent cone protrudes above the road surface.
 float inBeam(vec3 q){
   float d=dot(q,airAxis);
   if(d<.0||d>45.)return .0;
   float lateral=dot(q,airRight);
   float vertical=dot(q,cross(airAxis,airRight));
   vec2 lamps=(lateral+vec2(-1.,1.)*(airHalf-.015*d))/(.19+.157*d);
   float cutoff=1.-smoothstep(.047,.19,vertical/(d+1.4));
   float drop=vertical/(.11+.071*d);
   return dot(exp(-lamps*lamps),vec2(.5))*exp(-drop*drop)*cutoff*
          smoothstep(.03,1.2,d)*(1.-smoothstep(29.,45.,d))/(1.+.053*d*d);
 }
 float fogLights(vec3 eye,vec3 dir,float dist){
   float forward=dot(dir,airAxis);
   vec3 start=eye-airLamp;
   if(forward<.42||dist<.14)return .0;
   float a=max(.0,-dot(start,airAxis)/forward);
   float b=min(dist,a+34.);
   if(a>=b)return .0;
   float z=min(b,a+6.);
   vec3 pt=start+dir*z;
   if(abs(dot(pt,cross(airAxis,airRight)))>1.75||abs(dot(pt,airRight))>4.4)return .0;
   float total=.0;
   for(int i=0;i<10;i++){
     float end=min(b,a+.63+.19*float(i*i));
     float u=.5*(a+end);
     total+=(end-a)*inBeam(start+dir*u)*exp(-airMotion.z*u);
     a=end;
     if(a>=b)break;
   }
   return total;
 }
 float wetAir(vec3 p){
   vec3 advected=p-vec3(airMotion.x,.0,airMotion.y)*airTime;
   vec3 q=advected*vec3(.00043,.0021,.00067);
   float a=texture(dewField,q).r;
   float b=texture(dewField,q.zyx*2.62+.039*vec3(a,1.-a,.72)).r;
   float low=exp(-clamp((p.y-airMotion.w)*.021,-.59,2.2));
   float wet=smoothstep(.26,.74,.69*a+.31*b);
   #ifdef MESA_LENS
    // The race climbs out of the cold valley pool. Inversion height
    // follows the large-scale moisture field, with wisps on its upper
    // boundary. The high sandstone remains visible through breaks.
    float top=airMotion.w+15.+23.*a-9.*b;
    float valley=1.-smoothstep(top-12.,top+25.,p.y);
    return (.054+.92*valley*low)*(.32+1.29*wet);
   #endif
   return (.26+.74*low)*(.39+1.17*wet);
 }
 float airDirect(vec3 p){
   vec3 v=(airClip*vec4(p,1.)).xyz;
   if(max(abs(v.x),abs(v.y))>.998)return 1.;
   return texture(airAtlas,vec3((v.xy+1.)/vec2(4.,3.),v.z*.5+.4999));
 }
 vec3 travelAir(vec3 light,vec3 point){
   vec3 ray=mat3(wetWorld)*point;
   float dist=max(length(ray),.01);
   vec3 dir=ray/dist,eye=wetWorld[3].xyz;
   float lobe=pow(max(.0,dot(dir,airSource)),9.);
   float end=min(dist,480.);
   float last=1.64,through=1.;
   vec3 scattered=vec3(0.);
   // End each interval exactly at the receiver. Close surfaces use only
   // the first few intervals so even small lamps can light low scud.
   #ifdef DEEP_LIGHT
    const int strata=24;
    const float stepLength=2.1,growth=1.156;
   #else
    const int strata=16;
    const float stepLength=3.3,growth=1.24;
   #endif
   for(int i=0;i<strata;i++){
    if(last>=end)break;
    float finish=min(end,(last+stepLength)*growth);
    if(i==strata-1)finish=end;
    vec3 p=eye+dir*(last+finish)*.5;
    float depth=(finish-last)*airMotion.z*wetAir(p);
    float transmitted=exp(-depth);
    float lit=airDirect(p);
    // A bank in shade is darker and cooler than the sunlit shelf.
    float opening=smoothstep(.0,58.,p.y-airMotion.w);
    float occlusion=smoothstep(.48,1.33,wetAir(p+airSource*22.));
    vec3 ambient=airHue*(.46+.38*lit+.12*opening-.13*occlusion);
    vec3 sunward=airHue*vec3(.59,.51,.42)*lit*lobe;
    #ifdef MESA_LENS
     // Cool sky fills shadowed fog. Only sun-facing layers pick up
     // the warmer rock glow at the opening of the ravine.
     ambient*=mix(vec3(.65,.78,.98),vec3(1.02,.97,.91),lit);
     sunward*=vec3(1.09,.97,.86);
    #endif
    scattered+=through*(1.-transmitted)*(ambient+sunward);
    through*=transmitted;
    last=finish;
   }
   if(dist>480.){
    // Trace a finite inversion layer. Upward rays can escape the fog
    // and recover the brightness of the moving overcast beyond it.
    float high=exp(-max(.0,(eye.y+dir.y*480.-airMotion.w)*.036));
    float tail=exp(-.0025*(dist-480.)*high);
    scattered+=through*(1.-tail)*airHue*(.84+.48*lobe);
    through*=tail;
   }
   float backscatter=fogLights(eye,dir,dist)*airMotion.z;
   return light*through+scattered+vec3(1.,.953,.85)*backscatter*mix(.97,.41,night);
 }`;

export function mountAirlight(T,material,uniforms,visibility,region,projectors){
 const x=material.defines?.MESA_LENS?[1.04,-.69,.0098,0xb7c1c9,13]:clouds[region];
 const field=humidityLattice(T),time={value:0};
 const {depth,clip,direction}=visibility;
 Object.assign(uniforms,{
  airLamp:projectors.origin,airAxis:projectors.axis,airRight:projectors.side,airHalf:projectors.spacing,
  airAtlas:{value:depth},airClip:{value:clip},airSource:{value:direction},
  airHue:{value:new T.Color(x[3])},airTime:time,dewField:{value:field},
  airMotion:{value:new T.Vector4(x[0],x[1],x[2],x[4])}
 });
 material.fragmentShader=material.fragmentShader
  .replace('void main(){',column+'\n void main(){')
  .replace('gl_FragColor=vec4(col,1.);','gl_FragColor=vec4(travelAir(col,point),1.);');
 return {advance(dt){time.value+=Math.min(.08,dt);},dispose(){field.dispose();}};
}
