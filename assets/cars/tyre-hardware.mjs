// Positions in the workshop archive are normalized. Original wheels are
// measured in metres and supply their own friction-track radius.
export function finishWheelMetal(material,finish,radius,width){
  const rotor=finish==='steel'||finish==='ceramic';
  const ceramic=finish==='ceramic';
  const lip=finish==='lip';
  const hat=finish==='hat';
  const lighting={
    map_fragment:`
      float hardwareR=length(hardwarePosition.yz)/${radius};
      float hardwareX=abs(hardwarePosition.x)/${width};
      float hardwareTrack=smoothstep(.48,.61,hardwareR)*(1.-smoothstep(.94,.991,hardwareR));
      float hardwareRecess=smoothstep(.25,.86,hardwareR)*(1.-smoothstep(.22,.72,hardwareX));
      float hardwareCut=hardwareR*${ceramic?'845.':'1180.'};
      float hardwareLathe=cos(hardwareCut+.54*sin(hardwareR*179.))*
        (1.-smoothstep(.52,2.6,fwidth(hardwareCut)));
      vec3 hardwarePoreSpace=hardwarePosition*vec3(${ceramic?'571.,619.,633.':'394.,455.,486.'});
      float hardwarePores=sin(dot(hardwarePoreSpace,vec3(.74,.39,.49)))*
        sin(dot(hardwarePoreSpace,vec3(-.59,.72,.38)));
      hardwarePores*=1.-smoothstep(.48,2.7,length(fwidth(hardwarePoreSpace)));
      ${rotor?`
      diffuseColor.rgb*=mix(.56,1.04,hardwareTrack);
      diffuseColor.rgb*=1.+${ceramic?'.14*hardwarePores+.018*hardwareLathe':'.07*hardwareLathe+.035*hardwarePores'}*hardwareTrack;
      diffuseColor.rgb=mix(diffuseColor.rgb,
        diffuseColor.rgb*vec3(.93,.83,.71),(1.-hardwareTrack)*.31);`:hat?`
      diffuseColor.rgb*=.73+.15*hardwareX+.05*hardwarePores;`:`
      diffuseColor.rgb*=${lip?'1.':'(.96-.33*hardwareRecess)'}*(1.+.046*hardwareLathe+.042*hardwarePores);`}
    `,
    roughnessmap_fragment:`
      roughnessFactor=clamp(roughnessFactor+
        ${rotor?`(1.-hardwareTrack)*.17+${ceramic?'.09*hardwarePores':'.046*hardwareLathe'}*hardwareTrack`:
          `${lip?'.032*hardwareLathe':'.13*hardwareRecess+.052*hardwarePores'}`},.24,.94);`,
    lights_fragment_end:`
      reflectedLight.indirectSpecular *=
        ${rotor?'(.59+.33*hardwareTrack)':lip?'.93':hat?'.53':'(.81-.34*hardwareRecess)'};`
  };
  const prior=material.onBeforeCompile,cache=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>cache+'|wheel-metal/'+finish+'/'+radius+'/'+width;
  material.onBeforeCompile=function(shader,renderer){
    prior.call(this,shader,renderer);
    const local='#include <common>\nvarying vec3 hardwarePosition;';
    shader.vertexShader=shader.vertexShader.replace('#include <common>',local)
      .replace('#include <begin_vertex>','#include <begin_vertex>\nhardwarePosition=position;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',local);
    for(const [chunk,source] of Object.entries(lighting)){
      const anchor='#include <'+chunk+'>';
      shader.fragmentShader=shader.fragmentShader.replace(anchor,anchor+'\n'+source);
    }
  };
  return material;
}
