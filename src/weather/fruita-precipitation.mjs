// Stratified monsoon shower over Fruita. All positions are in scene metres.
// The drops and the distant scattering field share the same advecting cells.
export const fruitaPrecipitation=`
float fruitaWetHash(vec2 v){
 vec3 p=fract(v.xyx*vec3(.1031,.11369,.13787));
 p+=dot(p,p.yzx+19.19);
 return fract((p.x+p.y)*p.z);
}
float fruitaWetNoise(vec2 p){
 vec2 cell=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(fruitaWetHash(cell),fruitaWetHash(cell+vec2(1.,0.)),f.x),
            mix(fruitaWetHash(cell+vec2(0.,1.)),fruitaWetHash(cell+1.),f.x),f.y);
}
float fruitaStormCore(vec2 q,vec2 centre,vec2 scale){
 vec2 p=q-centre;
 vec2 shear=vec2(p.x-p.y*.31,p.y+p.x*.31)/scale;
 return exp(-dot(shear,shear));
}
vec3 fruitaRainField(vec3 p,float time){
 // The layers slope downwind. Falling rain shears more than the cloud base.
 vec2 drift=vec2(2.54,.94)*time;
 float height=max(0.,p.y);
 vec2 q=p.xz-drift+height*vec2(.19,.095);
 float crest=fruitaWetNoise(q*.0047+vec2(6.81,13.9));
 float ribbons=fruitaWetNoise(vec2(q.x*.020+q.y*.008,q.y*.007)
                 +vec2(crest*.79,height*.0024));
 float cloudBase=184.+81.*crest-22.*ribbons;
 float frontal=fruitaStormCore(q,vec2(-151.,474.),vec2(139.,279.));
 float curtain=fruitaStormCore(q,vec2(-238.,421.),vec2(64.+23.*crest,169.));
 float lee=fruitaStormCore(q,vec2(249.,779.),vec2(183.,244.));
 float rim=fruitaStormCore(q,vec2(913.,437.),vec2(217.,351.));
 float cell=max(frontal,max(lee*.88,rim*.96));
 float scattered=smoothstep(.39,.81,crest*.7+ribbons*.3);
 float streak=smoothstep(.18,.83,ribbons);
 float below=1.-smoothstep(cloudBase,cloudBase+51.,p.y);
 float shower=below*(.085+.19*scattered+cell*(.37+.99*streak)+
              curtain*(.37+.85*streak));
 // Scud hangs beneath the base and breaks at the edge of each rain core.
 float lowShelf=cloudBase-48.+27.*(ribbons-.5);
 float shelf=smoothstep(lowShelf-44.,lowShelf+10.,p.y)*
             (1.-smoothstep(cloudBase+6.,cloudBase+51.,p.y));
 float scud=shelf*(.08+.41*cell+.37*curtain)*(.28+.72*scattered);
 return vec3(shower,scud,crest);
}
`;

export const fruitaRainScattering=`
vec3 fruitaRainThrough(vec3 surface,vec3 eye,vec3 ray,vec3 air,float time){
 float range=length(ray);
 if(range<24.)return surface;
 vec3 direction=ray/range;
 float end=min(range,1500.);
 float segment=(end-24.)/float(FRUITA_RAIN_SAMPLES);
 float transmitted=1.;
 vec3 scattered=vec3(0.);
 // Opaque geometry terminates the interval. Sky rays cross the same
 // cells before they reach the captured cloud deck.
 for(int i=0;i<FRUITA_RAIN_SAMPLES;i++){
  float along=24.+(float(i)+.5)*segment;
  vec3 p=eye+along*direction;
  vec3 cell=fruitaRainField(p,time);
  float rain=cell.x*.00224;
  float scud=cell.y*.0048;
  float extinction=(rain+scud+.000095)*smoothstep(24.,88.,along);
  float through=exp(-extinction*segment);
  float shade=clamp(.26+.60*cell.z-.17*cell.x,.0,1.);
  vec3 skyFill=mix(vec3(.71,.80,.90),vec3(.99,1.025,1.05),shade);
  vec3 cloudFill=mix(vec3(.66,.76,.88),vec3(.90,.96,1.04),shade);
  vec3 light=air*mix(skyFill,cloudFill,scud/max(rain+scud,.0001));
  scattered+=transmitted*(1.-through)*light;
  transmitted*=through;
 }
 return surface*transmitted+scattered;
}
`;

export function mountFruitaRainSky(scene,clock,low){
 const material=scene.getObjectByName('Atmosphere / layered cirrus and directional sun')?.material;
 if(!material?.defines?.MESA_STORM||material.uniforms.fruitaSkyRainTime)return;
 material.uniforms.fruitaSkyRainTime=clock;
 material.fragmentShader=
  '#define FRUITA_RAIN_SAMPLES '+(low?4:12)+'\nuniform float fruitaSkyRainTime;\n'+
  fruitaPrecipitation+fruitaRainScattering+material.fragmentShader.replace(
   'gl_FragColor=vec4(color,1.);',`
    // Extend the under-cloud extinction through the unobstructed sky.
    // Upward rays terminate at the photographed ceiling before zenith.
    float cloudPath=min(1510.,max(105.,(306.-cameraPosition.y)/max(.036,v.y)));
    color=fruitaRainThrough(color,cameraPosition,v*cloudPath,low*.67,fruitaSkyRainTime);
    gl_FragColor=vec4(color,1.);
   `);
 material.needsUpdate=true;
}
