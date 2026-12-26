// In the original layout, the near solar chart is deliberately fitted to
// the road. A shallow sun can put an entire mountain *in front* of its near
// clip plane. Extending that chart would cost most of the street resolution.
// The second orthographic view keeps the same basis, covering the entire
// watershed at a few metres per texel. Both charts live in the same atlas.
export function terrainSunView(T,site,reach=2350){
 const cam=site.cam.clone(),eye=site.direction;
 const back=reach+480;
 // Project the ground disc and the vertical relief separately. For a low
 // sun the vertical field is dominated by elevation, not road width.
 const rise=reach*eye.y+960*Math.hypot(eye.x,eye.z);
 cam.position.addScaledVector(eye,back);
 cam.far+=2*back;
 cam.left-=reach;cam.right+=reach;
 cam.top+=rise;cam.bottom-=rise;
 cam.updateMatrixWorld();
 cam.updateProjectionMatrix();
 cam.layers.set(1);
 return {cam,projection:new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)};
}

export function selectTerrainCasters(scene){
 let count=0;
 // Only the depth proxies own this layer. The actual meshes keep their
 // driving, collision and reflection layers, even with a restored context.
 for(const o of scene.children){
  const g=o.geometry;
  if(o.isInstancedMesh||o.material.alphaTest>0||!g?.attributes.position)continue;
  if(!g.boundingSphere)g.computeBoundingSphere();
  if(g.boundingSphere.radius*o.matrix.getMaxScaleOnAxis()<18)continue;
  o.layers.enable(1);
  count++;
 }
 return count;
}

export const terrainSunShader=`
 #ifdef TERRAIN_SUN
 float terrainBoundary(vec3 world){
   vec3 c=abs((terrainClip*vec4(world,1.)).xyz);
   return smoothstep(.87,.997,max(c.z,max(c.x,c.y)));
 }
 // A deposit or tree in front of the car already has a high resolution
 // shadow. Within that map accept only remote blockers. Outside it, use
 // a receiver-plane comparison against the wide landscape depth instead.
 float rangeLight(vec3 world,vec3 normalWorld,float local){
   if(local>=1.)return mountainBeam(world+siteDir[0].xyz*12.);
   float cosSun=dot(normalWorld,siteDir[0].xyz);
   float inv=cosSun/(cosSun*cosSun+.012);
   vec2 slope=vec2(dot(normalWorld,rangePixelX),dot(normalWorld,rangePixelY))*inv;
   float rise=rangePitch.x*(.13+.44*(1.-smoothstep(.06,.62,abs(cosSun))));
   #ifdef GLACIAL_SLOPE
    // The far chart spans several metres per texel. Across the edge of
    // a snow cornice the reconstructed map normal can point skyward
    // while the face itself is in grazing light. Bound the comparison
    // error by one projected diagonal, increasing only off the road.
    float distal=smoothstep(185.,675.,distance(world,cameraPosition));
    float tilt=1.-smoothstep(.13,.89,abs(cosSun));
    rise+=rangePitch.x*distal*(.75+1.04*tilt);
   #endif
   vec3 receiver=world+normalWorld*rise+siteDir[0].xyz*(.19+local*12.);
   vec3 clip=(terrainClip*vec4(receiver,1.)).xyz;
   float rim=max(abs(clip.z),max(abs(clip.x),abs(clip.y)));
   if(rim>=.997)return 1.;
   vec2 scale=1./vec2(textureSize(siteDepth,0));
   vec2 at=(vec2(.75,.25)+clip.xy*.25)/scale-.5;
   vec3 pixel=vec3(at,.5+.5*clip.z);
   vec2 f=fract(at);
   float a=mix(solarTap(pixel,vec2(0.,0.),slope,scale),solarTap(pixel,vec2(1.,0.),slope,scale),f.x);
   float b=mix(solarTap(pixel,vec2(0.,1.),slope,scale),solarTap(pixel,vec2(1.,1.),slope,scale),f.x);
   return mix(mix(a,b,f.y),1.,smoothstep(.87,.997,rim));
 }
 #endif`;
