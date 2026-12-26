// Preserve the photographed needle clusters on the original folded boughs.
// Local spray orientation modulates the crown volume; transmission follows the
// current direct light rather than adding emission in the shaded interior.
export function lightAlderNeedles(material) {
 const previous=material.onBeforeCompile, key=material.customProgramCacheKey;
 material.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer);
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
    vec3 branchNormal=mix(canopyNormal,sprayNormal,.52);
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
    reflectedLight.indirectDiffuse*=mix(.72,1.,crownSky);
   `).replace('reflectedLight.indirectSpecular *= foliageVolume.w;',`
    reflectedLight.indirectSpecular*=mix(.16,.74,crownSky)*mix(.45,1.,sprayCoverage);
   `);
 };
 material.customProgramCacheKey=function(){return key.call(this)+'|alder-needle-response-2';};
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
     float skirt=mix(.82,1.10,habit.x)+(level-.43)*(.57-.81*habit.x);
     float thinning=(1.-.51*gap*side)*mix(.85,1.12,mix(habit.y,1.-habit.y,side));
     transformed.xz*=mix(1.,skirt*thinning,outer);
     transformed.y+=outer*(.29*(habit.y-.58)*position.x-.056*gap*side);
     transformed.xz+=stalk*stalk*(habit.xy-.5)*vec2(.214,.125);
    #endif
  `);
 };
 material.needsUpdate=true;
}
