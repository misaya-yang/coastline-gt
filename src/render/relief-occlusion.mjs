// Integrate the visible horizon around each receiver. A thin occluder and
// the larger object behind it can cover the same piece of sky: retain the
// highest angle per direction instead of summing a stack of dark points.
// See Jiménez et al., Practical Realtime Strategies for Accurate Indirect
// Occlusion (2016), for horizon integration. Here we sample the elevation
// relative to the local surface and bound the returned diffuse radiance.
// Screen-space approximation, using the high-quality linear resolve's
// existing depth and light buffers. No new map, frame history or grain.
export const reliefOcclusion=`
 #ifdef LANDSCAPE_CONTACT
 vec3 shelterLight(vec3 lit,vec3 p,vec3 axis,float water){
   float metres=-p.z;
   float confidence=smoothstep(4.,11.,metres)*(1.-smoothstep(260.,850.,metres));
   if(confidence<=0.)return lit;
   float r=min(38.,.37+.094*metres);
   vec2 pixel=2.*metres*tangent*texel;
   vec2 support=r/pixel;
   // Six sections span a hemisphere. Each covers the short contact and
   // the second, broader recess between a stand of trees or two buildings.
   vec2 direction=vec2(.966,.2588);
   mat2 spin=mat2(.5,.8660254,-.8660254,.5);
   float blocked=0.;
   vec3 incoming=vec3(0.);
   for(int i=0;i<6;i++){
     float horizon=0.;
     vec2 hit=uvScreen;
     for(int j=0;j<3;j++){
       float fraction=j==0?.042:(j==1?.172:.496);
       vec2 uv=uvScreen+texel*round(direction*(support*fraction+vec2(.66)));
       vec3 v=pointAt(uv)-p;
       float d2=max(dot(v,v),1.e-7);
       float sine=max(0.,(dot(axis,v)*inversesqrt(d2)-.095)*1.105);
       // The cosine-weighted blocked solid angle is proportional to sin².
       // Suppress unrelated foreground silhouettes and off-frame samples.
       float coverage=sine*sine*max(0.,1.-d2/(r*r));
       if(any(greaterThan(abs(uv-.5),vec2(.4999))))coverage=0.;
       if(coverage>horizon){horizon=coverage;hit=uv;}
     }
     blocked+=horizon;
     if(horizon>.001){
       // The visible side of a nearby wall can return coloured light to
       // this surface. Cap highlights; never propagate the solar disc.
       vec3 energy=textureLod(radiance,hit,0.).rgb;
       if(!any(isnan(energy))&&!any(isinf(energy)))
        incoming+=horizon*clamp(energy,vec3(0.),vec3(.65));
     }
     direction=spin*direction;
   }
   float facing=clamp(dot(axis,-normalize(p)),0.,1.);
   float weight=confidence*(.52+.48*smoothstep(.02,.42,facing))*(1.-.68*water)/6.;
   // Retain the specular / direct component. The return cannot make a
   // black surface luminous, nor fill a crevice beyond the light it lost.
   vec3 albedo=min(vec3(.63),lit*1.8);
   vec3 indirect=lit/(1.+.89*lit);
   vec3 loss=max(vec3(0.),indirect*blocked-incoming*albedo*.65);
   return max(lit*.53,lit-loss*weight);
 }
 #endif`;
