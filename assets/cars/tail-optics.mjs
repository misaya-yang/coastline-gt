// The light guides sit underneath polished acrylic. Work in body metres so
// the controls and reflector dimensions survive UV-free mesh compression.
const opticalLayouts = {
  // Rounded twin reflector pockets, short-pitch prisms in the dead chambers,
  // and a separately filtered indicator/reversing edge.
  r8: `
    float side = abs(p.x);
    vec2 q = vec2(side, p.y + .082 * (side - .48));
    vec2 inner = q - vec2(.495,.751);
    vec2 outer = q - vec2(.627,.749);
    float bowl = min(length(inner * vec2(.84,1.)) - .039,
                     length(outer * vec2(.84,1.)) - .037);
    float guide = edge(bowl, .0039) - edge(bowl + .0078, .0039);
    float cell = max(capsule(inner,vec2(-.021,0.),vec2(.020,0.),.011),
                     capsule(outer,vec2(-.020,0.),vec2(.020,0.),.012));
    float lower = capsule(q,vec2(.441,.707),vec2(.701,.706),.0068);
    float repeat = facets(q, vec2(.007,.007));
    float flute = edge(abs(fract(q.x/.006)-.5)-.18,.082) * band(q.x,.698,.782,.005);
    vec3 pigment = mix(vec3(.43,.095,.14),vec3(1.29,.29,.28),max(guide,cell*.55));
    pigment *= .81 + .25*repeat + .27*flute;
    pigment = mix(pigment,vec3(1.26,.50,.18),lower*.65);
    return Optic(pigment, .06 + guide*.64 + cell*(.59 + .31*repeat), .78+.36*repeat);
  `,
  // The C190 lamp uses a flattened perimeter guide around a denser recessed
  // strip of individual emitters. Follow the sweep toward the quarter panel.
  amggt: `
    float x = abs(p.x);
    vec2 q = vec2(x,p.y - .075*(x-.51));
    float guide = capsule(q,vec2(.365,.752),vec2(.778,.750),.0208);
    float inner = capsule(q,vec2(.370,.753),vec2(.776,.751),.0126);
    float stripe = capsule(q,vec2(.375,.744),vec2(.775,.743),.0039);
    float prism = facets(q,vec2(.010,.004));
    vec3 ruby = mix(vec3(.54,.21,.21),vec3(1.3,.41,.36),guide-inner);
    ruby *= .88+.26*prism;
    return Optic(ruby,.07+.78*(guide-inner)+stripe*(.43+.56*prism),.86+.27*prism);
  `,
  // The 991.1 uses a single fine tapered guide on the outboard pod, and a
  // third stop lamp under the wing. Leave the lower passive reflectors dark.
  gt3: `
    float x=abs(p.x);
    vec2 q=vec2(x,p.y+.086*(x-.52));
    float rail=capsule(q,vec2(.419,.784),vec2(.760,.768),.0038);
    float bed=capsule(q,vec2(.404,.754),vec2(.748,.758),.0088);
    float recess=capsule(q,vec2(.402,.767),vec2(.748,.764),.0152);
    float cell=facets(q,vec2(.0105,.004));
    float high=band(p.y,1.025,1.120,.003)*band(x,0.,.22,.013);
    float pod=band(p.y,.691,.840,.006)*band(x,.325,.858,.013);
    vec3 ruby=mix(vec3(.73,.23,.23),vec3(.41,.14,.19),recess);
    ruby=mix(ruby,vec3(1.65,.58,.34),rail*.92+bed*.16);
    ruby*=.91+.37*cell;
    return Optic(ruby,.018+pod*(rail*.77+bed*(.37+.19*cell))+high,.83+.33*cell);
  `,
  // 82 red emitters behind a continuous 1.60m diffuser. The dark border
  // shades the surrounding aluminum trim, which keeps its own material.
  chiron: `
    float x=abs(p.x);
    // The moulded centre band measures 678–694 mm, horizontally through both shoulders.
    float slope=.687;
    float guide=band(p.y,slope-.014,slope+.006,.005);
    float cell=facets(vec2(p.x,p.y-slope),vec2(1.6/82.,.009));
    vec3 ruby=mix(vec3(.64,.22,.26),vec3(1.28,.43,.34),guide);
    return Optic(ruby*(.89+.21*cell),.12+guide*(.82+.15*cell),.86+.30*cell);
  `
};

const opticFunctions = `
  varying vec3 coastlineOpticalPoint;
  struct Optic { vec3 pigment; float light; float scatter; };
  float edge(float d,float penumbra){
    float w=max(penumbra,fwidth(d)*.65);
    return 1.-smoothstep(-w,w,d);
  }
  float band(float x,float lo,float hi,float edgeSize){
    return edge(lo-x,edgeSize)*edge(x-hi,edgeSize);
  }
  float capsule(vec2 p,vec2 a,vec2 b,float r){
    vec2 d=b-a;
    return edge(length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.))-r,.0014);
  }
  float facets(vec2 p,vec2 pitch){
    vec2 q=p/pitch;
    vec2 w=max(fwidth(q),vec2(.02));
    vec2 t=1.-smoothstep(vec2(.18)-w*.4,vec2(.42)+w*.4,abs(fract(q)-.5));
    float resolved=1.-smoothstep(.26,1.05,max(w.x,w.y));
    return mix(.45,t.x*t.y,resolved);
  }
`;

export function finishTailOptics(material, model){
  const layout = opticalLayouts[model];
  if (!layout) return;
  const prior = material.onBeforeCompile;
  const program = material.customProgramCacheKey();
  material.customProgramCacheKey = () => program + '|tail-optics:' + model;
  material.onBeforeCompile = function(shader,renderer){
    prior.call(this,shader,renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 coastlineOpticalPoint;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\ncoastlineOpticalPoint = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        ${opticFunctions}
        Optic lampLayout(vec3 p){${layout}}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        Optic lamp = lampLayout(coastlineOpticalPoint);
        diffuseColor.rgb *= lamp.pigment;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor *= lamp.scatter;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance *= lamp.light;`);
  };
}
