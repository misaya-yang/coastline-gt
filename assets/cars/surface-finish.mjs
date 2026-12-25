// Paint follows manufacturing process and exposure. Each entry describes an
// individual livery; the painted body panels keep the UVs and albedo in the kit.
const paintFinishes = {
  '930': {rough:.39, coatRough:.119, flakes:.019, soil:.17, sills:.38, base:[.080,.053,.030]},
  r8: {rough:.33, coatRough:.123, flakes:.013, soil:.085, sills:.31, base:[.093,.065,.039]},
  amggt: {rough:.37, coatRough:.127, flakes:.017, soil:.100, sills:.29, base:[.078,.061,.041]},
  gt3: {rough:.35, coatRough:.140, flakes:.012, soil:.125, sills:.34, base:[.080,.060,.039]},
  chiron: {rough:.32, coatRough:.118, flakes:.008, soil:.072, sills:.26, base:[.053,.045,.034]},
  gtr: {rough:.33, coatRough:.111, flakes:.027, soil:.119, sills:.33, base:[.080,.065,.047]},
  svj: {rough:.31, coatRough:.118, flakes:.018, soil:.100, sills:.28, base:[.061,.049,.034]}
};

const fields = `
  varying vec3 coachPoint;
  float profileHash(vec2 p){
    vec3 h=fract(p.xyx*vec3(.1031,.1099,.13787));
    h+=dot(h,h.yzx+19.19);
    return fract((h.x+h.y)*h.z);
  }
  float filteredGrain(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    float s=mix(mix(profileHash(i),profileHash(i+vec2(1,0)),f.x),
                mix(profileHash(i+vec2(0,1)),profileHash(i+vec2(1,1)),f.x),f.y);
    vec2 w=fwidth(p);
    return mix(s,.5,smoothstep(.34,1.2,max(w.x,w.y)));
  }
`;

function applySurface(material,key,lib,albedo,rough,spec=''){
  const previous=material.onBeforeCompile,signature=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>signature+'|coachwork-'+key;
  material.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer);
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 coachPoint;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\ncoachPoint=position;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\n'+fields+'\n'+lib)
      .replace('#include <map_fragment>','#include <map_fragment>\n'+albedo)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+rough)
      .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\n'+spec);
  };
}

export function coachwork(material,model){
  const config=paintFinishes[model];
  material.roughness=config.rough;
  material.clearcoatRoughness=config.coatRough;
  applySurface(material,model,'',`
    vec3 p=coachPoint;
    vec2 surface=vec2(p.z+.23*p.x,p.y+.31*abs(p.x));
    float fleck=filteredGrain(surface*206.+vec2(20.7,1.9))-.5;
    float film=filteredGrain(surface*11.3);
    // A faint accumulation behind the rear wheel opening and along the
    // unpolished underside. At distance the coat retains its average colour.
    float road=exp(-max(0.,p.y-.11)/${config.sills});
    float side=smoothstep(.46,.86,abs(p.x));
    float rocker=exp(-4.1*pow(p.z+.18,2.))*side;
    float arch=exp(-8.6*pow(p.z+1.71,2.))*side;
    float dust=${config.soil}*road*(.25+.43*rocker+.41*arch)*(.42+.72*film);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(${config.base.join(',')}),dust)+
                     diffuseColor.rgb*(fleck*${config.flakes}*1.6);`,
    `roughnessFactor+=dust*.22+fleck*${config.flakes}*.62;`,`
    #ifdef USE_CLEARCOAT
    material.clearcoat*=1.-dust*.81;
    material.clearcoatRoughness+=dust*.39 + fleck*${config.flakes};
    #endif
  `);
}

const carbonLib = `
  float filteredWave(float x){
    return cos(x*6.2831853)*(1.-smoothstep(.36,1.04,fwidth(x)));
  }
`;

export function prePregCarbon(material,key,{twill=2,pitch=.0054,satin=.28}={}){
  material.roughness=Math.max(material.roughness,.37);
  applySurface(material,'carbon-'+key,carbonLib,`
    vec3 p=coachPoint;
    vec3 n=abs(cross(dFdx(p),dFdy(p)));
    n=max(n,vec3(1.e-11));
    n*=n;
    n/=dot(n,vec3(1.));
    // Use two cloth axes for the flat undertray and a second projection
    // through the diffuser returns to preserve the weave at steep angles.
    vec2 q=(p.xz*n.y+p.zy*n.x+p.xy*n.z)/${pitch};
    float warp=filteredWave(q.x)*filteredWave((q.y+q.x*.5)/${twill}.);
    float weft=filteredWave(q.y)*filteredWave((q.x-q.y*.5)/${twill}.);
    float bundle=warp*.55+weft*.45;
    float grain=filteredGrain(q*.05);
    diffuseColor.rgb*=.87+${satin}*bundle+.07*grain;`,
    `roughnessFactor+=.064*(1.-grain)-.055*bundle;`);
}
