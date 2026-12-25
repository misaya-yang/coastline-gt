// Orient light over a crown rather than tracing the changing front/back side of
// a twig cutout. Thin leaf transmission is driven by the actual weather lights.
export function lightFoliage(T, material, {center = .38, spread = 2.35, transmission = .29} = {}) {
  const settings = [center, spread, transmission].map(n => n.toFixed(4));
  const [crownCenter, crownSpread, transmissionGain] = settings;
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey;
  const previousSource = previous.toString();
  const useDefaults = previousKey === T.Material.prototype.customProgramCacheKey;
  const lightCall = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const lightChunk = T.ShaderChunk.lights_fragment_begin.replaceAll(lightCall, lightCall + `
    {
      // Three has already attenuated this light for distance, cookie and shadows.
      float exitance = saturate(-dot(canopyNormal, directLight.direction));
      float towardLight = saturate(-dot(geometryViewDir, directLight.direction));
      float scattering = .30 + .70 * towardLight * towardLight;
      reflectedLight.directDiffuse += directLight.color * material.diffuseColor
        * vec3(.97, 1.0, .65) * (RECIPROCAL_PI * ${transmissionGain} * exitance * scattering)
        * foliageVolume.w;
    }
  `);
  material.emissiveIntensity = 0;
  material.emissiveMap = null;
  material.customProgramCacheKey = function () {
    return (useDefaults ? previousSource : previousKey.call(this)) + '|foliage-volume-' + settings.join('/');
  };
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec4 foliageVolume;')
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
        float radius = length(position.xz);
        vec3 crownNormal = vec3(position.x * ${crownSpread}, position.y - ${crownCenter} + .08, position.z * ${crownSpread});
        #ifdef USE_INSTANCING
          mat3 crownTransform = mat3(instanceMatrix);
          crownNormal /= vec3(dot(crownTransform[0], crownTransform[0]), dot(crownTransform[1], crownTransform[1]), dot(crownTransform[2], crownTransform[2]));
          crownNormal = crownTransform * crownNormal;
        #endif
        foliageVolume = vec4(normalize(normalMatrix * crownNormal + .02 * transformedNormal),
          mix(.63, 1., max(smoothstep(.02,.27,radius), smoothstep(.46,.96,position.y))));
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 foliageVolume;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 canopyNormal = normalize(foliageVolume.xyz);
        // Fine twigs retain some orientation without a hard terminator at card boundaries.
        normal = normalize(canopyNormal + .10 * normal);
      `)
      .replace('#include <lights_fragment_begin>', lightChunk)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.indirectDiffuse *= mix(.24,1.,foliageVolume.w);
        reflectedLight.indirectSpecular *= foliageVolume.w;
      `);
  };
  material.needsUpdate = true;
}
