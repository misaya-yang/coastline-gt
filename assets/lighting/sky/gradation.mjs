// Only expand a display gradient on clear, featureless skies. The mean
// radiance for hard cloud edges and the sun stays at the source resolution.
export const skyGradation=`
 vec3 skyCode(sampler2D skyTex,vec2 skyUV){
  #ifdef CONTINUOUS_SKY
   // The atan seam is one revolution, not a one-pixel footprint across
   // the entire panorama. Keep mip selection continuous over the meridian.
   vec2 du=dFdx(skyUV),dv=dFdy(skyUV);
   du.x-=round(du.x);dv.x-=round(dv.x);
   vec3 encoded=textureGrad(skyTex,skyUV,du,dv).rgb;
   // On a clear stretch of dome a single code step in the packed log
   // radiance creates visible rings. Interpolate the low frequencies in
   // angle space, preserving the solar disc, cloud edges and small stars.
   vec3 average=textureLod(skyTex,skyUV,3.25).rgb;
   vec3 coarse=textureLod(skyTex,skyUV,4.7).rgb;
   float detail=length(average-encoded)+.34*length(coarse-average);
   float weight=1.-smoothstep(.006,.026,detail);
   encoded=mix(encoded,mix(average,coarse,.69),weight);
  #else
   vec3 encoded=texture2D(skyTex,skyUV).rgb;
  #endif
  return encoded;
 }`;
