// Preserve the photographed needle clusters on the original folded boughs.
// Local spray orientation modulates the crown volume; transmission follows the
// current direct light rather than adding emission in the shaded interior.
export function lightAlderNeedles(material,branchSky=false) {
 const previous=material.onBeforeCompile, key=material.customProgramCacheKey;
 material.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer);
  if(branchSky){
   // A narrow twig group sees openings in its own crown. Blend its local
   // escape direction with the broader stand normal before the sky lookup.
   shader.vertexShader=shader.vertexShader
    .replace('#include <common>','#include <common>\nattribute vec4 branchSky;')
    .replace('#include <normal_vertex>',`
     #include <normal_vertex>
     vec3 opening=branchSky.xyz*vec3(2.,.43,2.)-vec3(1.,.13,1.);
     #ifdef USE_INSTANCING
      opening=mat3(instanceMatrix)*opening/max(length(instanceMatrix[1].xyz),.01);
     #endif
     foliageVolume.xyz=normalize(foliageVolume.xyz+.86*normalMatrix*opening);
     foliageVolume.w=mix(foliageVolume.w,.62+.38*branchSky.w,.72);
    `);
   // Three's default one-sided fwidth cuts the silhouette back by up to
   // half a projected twig. Centre the MSAA ramp on the measured cutoff.
   // Coarse mips below the mean coverage still discard instead of exposing
   // the rectangular border when a branch shrinks to a couple of pixels.
   shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
    #if defined(USE_ALPHATEST) && defined(ALPHA_TO_COVERAGE)
     float edgeWidth=clamp(.48*fwidth(diffuseColor.a),.026,.26);
     diffuseColor.a=smoothstep(alphaTest-edgeWidth,alphaTest+edgeWidth,diffuseColor.a);
     if(diffuseColor.a<.075)discard;
    #else
     #include <alphatest_fragment>
    #endif
   `);
  }
  // The negative UV is the inward fold of the same shoot. Resolve it
  // before constructing the tangent frame for the photographed needles.
  shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
   #include <uv_vertex>
   #ifdef USE_NORMALMAP
    vNormalMapUv.y=abs(vNormalMapUv.y);
   #endif
  `);
  shader.fragmentShader=shader.fragmentShader.replace(
   'normal = normalize(canopyNormal + .10 * normal);',`
    vec3 sprayNormal=normal;
    sprayNormal*=dot(sprayNormal,canopyNormal)<0.?-1.:1.;
    // On a drooping limb the underside still sees side sky through the
    // outer shoots. Use an upper-hemisphere cluster normal across the
    // needle cylinders. Preserve the directional shadow from real branches.
    vec3 upDirection=normalize(mat3(viewMatrix)*vec3(0.,1.,0.));
    vec3 branchNormal=mix(canopyNormal,sprayNormal,${branchSky?'.38':'.52'});
    float upward=dot(branchNormal,upDirection);
    normal=normalize(branchNormal+upDirection*(.19-.69*min(0.,upward)));
   `).replace('float exitance = saturate(-dot(canopyNormal, directLight.direction));',`
    float exitance=saturate(-dot(normal, directLight.direction));
    exitance=mix(.26,1.,exitance)*mix(1.20,.73,sprayCoverage);
   `).replace('#include <lights_physical_fragment>',`
    // Alpha in the photograph expresses packed needle coverage. Thin tips
    // retain less of the glossy open-sky response than a full lit cluster.
    float sprayCoverage=smoothstep(.25,.95,diffuseColor.a);
    float needleTone=smoothstep(.016,.17,dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)));
    roughnessFactor=mix(.96,.76,sprayCoverage*needleTone);
    #include <lights_physical_fragment>
   `).replace('reflectedLight.indirectDiffuse *= mix(.24,1.,foliageVolume.w);',`
    float crownSky=smoothstep(.60,1.,foliageVolume.w);
    reflectedLight.indirectDiffuse*=mix(${branchSky?'.75':'.72'},1.,crownSky);
    ${branchSky?`// Only direct light at the shaded crotches is attenuated.
    reflectedLight.directDiffuse*=mix(.77,1.06,crownSky);
    // Daylight already integrates transmitted sky in the site atlas.
    // Overcast light has no measured rear hemisphere. Recover the part
    // scattered by the underside of the drooping fronds from the actual
    // sky light. Leave the upper sunlit tips and the road untouched.
    #if !defined(SITE_LEAF) && NUM_HEMI_LIGHTS > 0
     float underside=1.-smoothstep(.10,.91,dot(normal,upDirection));
     float throughShoots=(.12+.48*underside)*(.68+.32*sprayCoverage);
     reflectedLight.indirectDiffuse+=material.diffuseColor*hemisphereLights[0].skyColor
       * vec3(.92,1.,.72)*(RECIPROCAL_PI*throughShoots*foliageVolume.w);
    #endif`:''}
   `).replace('reflectedLight.indirectSpecular *= foliageVolume.w;',`
    // The crown normal deliberately points out of the shoot even on its
    // underside. Feeding a negative N.V into the ordinary reflection lobe
    // produced white sheets when looking back towards a low sun. Keep the
    // visible facets' glints and the transmitted light through the shoot.
    float visibleFacet=smoothstep(-.035,.32,dot(normal,geometryViewDir));
    reflectedLight.directSpecular*=mix(.045,1.,visibleFacet);
    reflectedLight.indirectSpecular*=mix(.16,.74,crownSky)*mix(.45,1.,sprayCoverage);
   `);
 };
 material.customProgramCacheKey=function(){return key.call(this)+'|alder-needle-response-4'+(branchSky?'|local-sky':'');};
 material.needsUpdate=true;
}

// Competition removes lower whorls on one side and encourages lateral
// growth towards a gap. Use a fixed root position as the seed, so a tree
// keeps its profile through camera motion, LOD changes and shadow passes.
// Bark and foliage receive exactly the same object-space deformation.
export function shapeAlderCrown(T,material){
 const previous=material.onBeforeCompile,base=material.customProgramCacheKey;
 const inherited=base===T.Material.prototype.customProgramCacheKey;
 material.customProgramCacheKey=function(){
  return (inherited?previous.toString():base.call(this))+'|alder-crown-growth';
 };
 material.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer);
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    #ifdef USE_INSTANCING
     vec3 habit=fract(instanceMatrix[3].xzx*vec3(.1917,.1737,.2611)+instanceMatrix[3].zzx*vec3(.17,.099,.181));
     float level=clamp(position.y,0.,1.);
     float stalk=smoothstep(.09,.95,level);
     float gap=1.-smoothstep(.015,.181,abs(level-.22-.45*habit.z-.14*position.z));
     float side=smoothstep(-.15,.14,position.x-.38*position.z);
     float outer=smoothstep(.035,.20,length(position.xz))*smoothstep(.07,.20,level);
     float skirt=mix(.80,1.18,habit.x)+(level-.43)*(.70-1.08*habit.x);
     // Different storms expose different whorls. Do the bending in
     // model space, before instancing, for both foliage and its scaffold.
     float windward=smoothstep(-.21,.23,position.z+position.x*(habit.x-.5));
     float torn=1.-smoothstep(.018,.156,abs(level-.27-.39*habit.x));
     float release=1.+.24*(habit.y-.5)-.31*windward*torn;
     float thinning=(1.-.51*gap*side)*mix(.85,1.12,mix(habit.y,1.-habit.y,side));
     transformed.xz*=mix(1.,skirt*thinning*release,outer);
     transformed.y+=outer*(.34*(habit.y-.56)*position.x-.054*gap*side-.062*torn*windward);
     transformed.xz+=stalk*stalk*(habit.xy-.5)*vec2(.214,.125);
    #endif
  `);
 };
 material.needsUpdate=true;
}
