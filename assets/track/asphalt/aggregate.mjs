// Road geometry remains the contact datum. These two optional refinements
// replace existing sampler values without allocating additional GL units.
export const wideField={url:new URL('./asphalt-relief.webp',import.meta.url).href};
export const vergeField={url:new URL('./shoulder-stone.webp',import.meta.url).href};

export function pavementField(){
 const selector={value:0},image={value:null},gravel={value:0};
 const edges=new Set();
 return {
  gravel,
  addShoulder(material){edges.add(material);},
  attach(shader){
   if(!shader.uniforms.pavementWearMap)return;
   image.value??=shader.uniforms.pavementWearMap.value;
   shader.uniforms.pavementWearMap=image;
   shader.uniforms.courseLarge=selector;
  },
  surface(texture){
   if(!texture)return;
   image.value=texture;selector.value=1;
  },
  stones(texture){
   if(!texture)return;
   for(const material of edges){
    if(material.map?.name==='shoulder-gravel.webp')material.normalMap=texture;
   }
   gravel.value=1;
  }
 };
}

// The alpha channel in either 30 m survey is perceptual roughness. The
// larger scan also stores measured X/Z slopes in GB. Rotate each slope
// back from tile space before interpolating between the two surveys.
export const wearSample=`
uniform float courseLarge;
vec4 readRoadSurvey(mat2 basis,vec2 q,vec2 origin){
 vec4 field=texture2D(pavementWearMap,basis*q+origin);
 vec2 slope=transpose(basis)*(field.gb-vec2(128./255.))*(courseLarge*1.05263);
 return vec4(field.r,slope,field.a);
}`;

// Use the UV derivatives of the actual sloping verge. No screen-space
// noise or camera-relative coordinates should appear between rail posts.
export const vergeNormal=`
#ifdef USE_NORMALMAP_TANGENTSPACE
 vec4 measuredVerge=texture2D(normalMap,vNormalMapUv);
 vec2 xy=measuredVerge.rg*2.-1.;
 vec3 looseN=vec3(xy,sqrt(max(.012,1.-dot(xy,xy))));
 vec3 stoneN=mix(measuredVerge.xyz*2.-1.,looseN,vergeMeasured);
 float grit=vergeMeasured*regionalNear*(1.-smoothstep(2.04,3.86,metresPastEdge));
 float key=smoothstep(.03,.56,metresPastEdge+(.54*regionalFan-.26));
 float filmStrength=mix(.52,1.,key);
 stoneN.xy*=normalScale*mix(1.,1.64*filmStrength,grit);
 normal=normalize(tbn*stoneN);
 float localTone=clamp((measuredVerge.b-.5)*1.98,-.62,.81);
 // The side of the road receives runoff from the whole carriageway.
 // Wet fines and gravel alternate with washed strips of exposed binder.
 float gravelBank=smoothstep(.23,.68,regionalFan+.25*(gritPatch-.5)+.28*(raggedLip-.5));
 float fines=1.-smoothstep(.28,.92,abs(metresPastEdge-.85-.34*gravelBank));
 // As the world-anchored stone bed takes over, fade its road-UV fallback.
 // Retain the outer bank's roughness without counting the scan twice.
 float drifts=grit*filmStrength*(1.-.87*edgeRelief.a);
 vec3 till=vec3(1.16,1.05,.91)*regionalBinder;
 diffuseColor.rgb*=1.+drifts*(localTone*.83-.14+.24*(gravelBank-.5));
 diffuseColor.rgb*=mix(vec3(1.),till,drifts*gravelBank*fines*.88);
 roughnessFactor=mix(roughnessFactor,clamp(measuredVerge.a+.29,.63,.93),grit*.83*(1.-edgeRelief.a));
#else
 #include <normal_fragment_maps>
#endif`;

// Project the survey into several-metre-wide paving passes. The coarse
// drain-side lift is mineral-rich. In the loaded wheel paths the voids
// close up. A thin cold joint connects lifts of dissimilar surface age.
export const courseBed=`
   float transverse=abs(regionalLocal.x);
   float aggregateArea=sqrt(abs(determinant(mat2(dFdx(regionalWorld),dFdy(regionalWorld)))));
   float resolvedCourse=1.-smoothstep(.040,.143,aggregateArea);
   float liftFootprint=max(.002,regionalPixel.x+.033*regionalPixel.y);
   vec2 wideSlope=vec2(0.);
   float stoneExposure=.5,roadPatina=.5;
   #ifdef CGT_PAVING_SCAN
    float surveyBlend=smoothstep(.28,.72,regionalWeathering);
    vec4 metering=mix(pavementA,pavementB,surveyBlend);
    roadPatina=metering.r;
    wideSlope=metering.gb*resolvedCourse;
    stoneExposure=clamp(.5+1.58*(roadPatina-.5),.03,.93);
   #endif
   float outside=transverse-regionalRoadWidth;
   float wash=asphaltNoise(regionalWorld*.077+regionalSeed);
   float finesAt=outside+.33*regionalPatch+.39*wash+.27*(stoneExposure-.50);
   float sandEdge=smoothstep(-.38,.52,finesAt)*regionalProfile.w;
   float coldJoint=asphaltLine(regionalLocal.x+.052*(regionalPatch-.5)+.15*(wash-.5),
    .012+.028*regionalWeathering,liftFootprint)*smoothstep(.16,.70,wash);
   float exposedCourse=smoothstep(.28,.72,regionalWeathering+.43*(stoneExposure-.50));
   float polish=smoothstep(.16,.82,trafficPhase)*regionalTracks;
   vec3 gravelColour=vec3(1.27,1.13,.89)*regionalBinder;
   float colourRift=clamp(roadPatina-.50,-.29,.32);
   float agedChip=(regionalClose.b-.5)*resolvedCourse*regionalScanNear;
   float textureRatio=1.+colourRift*(.26+.47*resolvedCourse)
       +clamp(agedChip*(.76+.96*exposedCourse),-.25,.27);
   textureRatio*=1.+.090*(exposedCourse-.5)-.46*coldJoint-.115*polish;
   diffuseColor.rgb*=mix(vec3(1.),gravelColour*1.31,sandEdge)*textureRatio;`;
