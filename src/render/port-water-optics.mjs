// The colour/depth pair comes from the existing road-plane reflected camera.
// Geometry behind the puddle stays at its real elevation and the water film
// carried by the main render selects where a surface can return that image.
export const PORT_WATER_RETURN_GLSL=`
 vec3 portWaterReturn(vec3 base,vec3 p,vec3 geometryNormal,vec3 dx,vec3 dy,float film){
  float hitRange=-p.z;
  if(returnEnabled<.5||film<.032||dot(geometryNormal,upView)<.84||hitRange>69.)return base;
  vec3 world=(wetWorld*vec4(p,1.)).xyz;
  vec3 planeNormal=roadPlane.xyz;
  float offPlane=dot(planeNormal,world)+roadPlane.w;
  float support=(1.-smoothstep(.095,.28,abs(offPlane)))*(1.-smoothstep(41.,69.,hitRange));
  if(support<.012)return base;

  vec3 waterPoint=world-offPlane*planeNormal;
  vec4 receiver=returnClip*vec4(waterPoint,1.);
  if(receiver.w<=.05)return base;
  vec2 uv=.5+.5*receiver.xy/receiver.w;
  if(max(abs(uv.x-.5),abs(uv.y-.5))>.496)return base;
  float depth=texture2D(returnDepth,uv).x;
  // Clear samples are handled by the real cube-UV overcast sky in the
  // pavement shader. Do not turn a missing reflected object into a stain.
  if(depth>=.999999)return base;
  vec4 hit=returnInverse*vec4(2.*vec3(uv,depth)-1.,1.);
  if(hit.w<=1e-6)return base;
  vec3 hitEye=hit.xyz/hit.w;
  float inFront=-hitEye.z-receiver.w;
  if(inFront<-.12)return base;
  float path=max(0.,inFront)*length(hitEye)/max(.15,-hitEye.z);
  float reach=path/(path+receiver.w);
  float present=1.-smoothstep(108.,181.,path+receiver.w);
  if(present<.012)return base;

  float connected=smoothstep(.045,.69,film);
  float porous=1.-connected;
  vec2 ground=world.xz;
  mat3 worldAxes=mat3(wetWorld);
  vec2 footprint=abs((worldAxes*dx).xz)+abs((worldAxes*dy).xz);
  float ripples=1.-smoothstep(.052,.43,max(footprint.x,footprint.y));
  // The slope is fixed in road metres. It bends the reflected ray by
  // milliradians and cannot slide the image when the camera or car moves.
  vec2 waterSlope=vec2(waveHeight(ground*vec2(5.8,8.7)+vec2(8.3,2.7)),
   waveHeight(ground.yx*vec2(8.8,6.1)+vec2(3.4,9.7)))-.5;
  waterSlope*=mix(.0045,.013,porous)*ripples;
  vec3 surfaceNormal=normalize(planeNormal+vec3(waterSlope.x,0.,waterSlope.y));
  vec3 eye=wetWorld[3].xyz;
  vec3 ray=reflect(normalize(waterPoint-eye),surfaceNormal);
  vec4 bent=returnClip*vec4(waterPoint+ray*path,1.);
  vec2 at=.5+.5*bent.xy/max(.1,bent.w);
  vec2 shift=at-uv;
  at=uv+shift*min(1.,.016/max(.00001,length(shift)));
  float frameEdge=1.-smoothstep(.463,.495,max(abs(at.x-.5),abs(at.y-.5)));

  // The filter cone is set in the auxiliary image. Contact under a tyre has
  // negligible reach. A reflected facade travels further through rough film.
  float width=float(textureSize(underside,0).x);
  float longPath=smoothstep(3.5,15.5,path);
  float spread=reach*(mix(.0018,.0061,porous)+longPath*.0035);
  float mip=clamp(log2(1.+width*spread),.05,2.55);
  vec2 cone=vec2(.12,.58)*spread;
  vec4 colour=.56*textureLod(underside,at,mip)+
   .22*textureLod(underside,at+cone,mip)+.22*textureLod(underside,at-cone,mip);
  if(colour.a<.009)return base;
  float cosView=clamp(dot(-normalize(waterPoint-eye),surfaceNormal),0.,1.);
  float fresnel=.0204+.9796*pow(1.-cosView,5.);
  float islands=film*(.52+.48*connected);
  float visibility=support*present*frameEdge*islands*fresnel;
  // Radiance was rendered over transparent black. Composite it once, so
  // a depth miss or the edge of a painted crest preserves the asphalt.
  float alpha=min(1.,colour.a);
  vec3 incoming=max(colour.rgb,vec3(0.));
  float highlight=dot(incoming,vec3(.2126,.7152,.0722))/max(.01,alpha);
  float weatherLimit=mix(.22,.47,connected)*(1.-.54*longPath);
  incoming/=1.+(1.-.55*connected+3.4*longPath)*max(0.,highlight-weatherLimit);
  visibility*=1.-.59*longPath*(.23+.77*porous);
  return max(vec3(0.),base+visibility*(incoming-base*alpha));
 }`;
