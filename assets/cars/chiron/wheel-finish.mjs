// Diamond-cut faces and satin spoke flanks; the wheel barrel recedes behind
// the machined rim. Coordinates are local to the actual donor wheel.
export function finishRim(T){
  const material=new T.MeshStandardMaterial({
    name:'Machined wheels and signature C rails',
    color:0x939591,metalness:.79,roughness:.365,envMapIntensity:.78
  });
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 rimLocal;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nrimLocal=position;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec3 rimLocal;')
      .replace('#include <map_fragment>',`#include <map_fragment>
        float rimRadius=length(rimLocal.yz);
        float axleDist=abs(rimLocal.x);
        float turned=smoothstep(.263,.298,rimRadius)*smoothstep(.127,.191,axleDist);
        float guarded=(1.-smoothstep(.061,.159,axleDist))*
                      smoothstep(.143,.251,rimRadius);
        float lathePitch=1396.;
        float spacing=fwidth(rimRadius)*lathePitch;
        float grooved=(.5+.5*cos(rimRadius*lathePitch))*
                      (1.-smoothstep(.24,1.31,spacing));
        diffuseColor.rgb*=.93+.12*turned-.33*guarded;
      `)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor+=.18*guarded-(.051-.073*grooved)*turned;
      `)
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        // The solid spoke and hub block broad skylight from dishing into
        // the inner barrel. The exposed machined edge stays more reflective.
        reflectedLight.indirectDiffuse*=1.-.46*guarded;
        reflectedLight.indirectSpecular*=.82+.18*turned-.29*guarded;
      `);
  };
  return material;
}
