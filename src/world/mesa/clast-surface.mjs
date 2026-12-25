// Linear medians of the existing photos. Normalize the specimen exposure
// against the local Fruita colour while retaining its own UV and normal.
const median={'cliff-01':.090,'cliff-02':.103,'sandstone-face':.133,
 'boulder-02':.081,'boulder-05':.276,'scree':.250};

export function coatFragments(scans,surface,wet){
 const materials=new Set();
 const ortho=surface.userData.orthophoto;
 const measured=!!(ortho?.map&&ortho.bounds?.length===4);
 for(const rock of scans){
  const mat=rock.material;
  if(materials.has(mat))continue;
  materials.add(mat);
  const deposits=rock.kind==='cliff'||rock.kind==='face';
  const key=mat.customProgramCacheKey(),before=mat.onBeforeCompile;
  const source=median[rock.id]??median.scree;
  const low=!!surface.defines?.MESA_COMPACT;
  mat.aoMapIntensity=deposits?.67:.57;
  mat.customProgramCacheKey=()=>key+'|fruita-mineral-'+source+Number(deposits)+Number(measured)+Number(low)+(wet?'-wet':'');
  mat.onBeforeCompile=function(s,r){
   before.call(this,s,r);
   s.uniforms.mesaClast={value:surface.userData.apron};
   if(measured){
    s.uniforms.mesaClastPhoto={value:ortho.map};
    s.uniforms.mesaClastBounds={value:ortho.bounds};
   }
   s.vertexShader='varying vec3 rubbleP;varying float rubbleHeight;\n'+s.vertexShader
    .replace('#include <project_vertex>',`#include <project_vertex>
     rubbleP=cameraPosition+mvPosition.xyz*mat3(viewMatrix);
     rubbleHeight=position.y;`);
   s.fragmentShader='varying vec3 rubbleP;varying float rubbleHeight;uniform sampler2D mesaClast;\n'+
    (measured?'uniform sampler2D mesaClastPhoto;uniform vec4 mesaClastBounds;\n':'')+s.fragmentShader
    .replace('#include <color_fragment>',`#include <color_fragment>
     float bed=rubbleP.y+.168*rubbleP.x+.114*rubbleP.z;
     vec3 bedding=texture2D(mesaClast,vec2(rubbleP.x*.031+rubbleP.z*.025,bed*.093)).rgb-.5;
     float sediment=.51+.56*bedding.b;
     float gravel=texture2D(mesaClast,rubbleP.xz*vec2(.064,.091)).r-.5;
     vec3 mineral=mix(vec3(.208,.104,.064),vec3(.318,.200,.126),sediment);
     ${measured?`
      vec2 location=(rubbleP.xz-mesaClastBounds.xy)/(mesaClastBounds.zw-mesaClastBounds.xy);
      vec3 photo=textureLod(mesaClastPhoto,location,${low?'2.45':'3.5'}).rgb;
      vec3 soil=photo*vec3(.526,.354,.304)+vec3(.018,.011,.006);
      mineral=mix(mineral,clamp(soil*1.44,vec3(.079,.037,.023),vec3(.36,.28,.205)),.56);
     `:''}
     vec3 captured=diffuseColor.rgb;
     float luma=max(.004,dot(captured,vec3(.213,.715,.072)));
     float contrast=clamp(pow(luma/(${source.toFixed(3)}*${wet?'.66':'1.'}),.64),.33,2.10);
     vec3 preservedHue=mix(vec3(1.),clamp(captured/luma,.55,1.52),${deposits?'.24':'.31'});
     float lowToe=1.-smoothstep(.012,.255,rubbleHeight);
     float upward=smoothstep(.18,.78,(normalize(vNormal)*mat3(viewMatrix)).y);
     float dustWeight=clamp(.16+.43*lowToe+.24*upward+.43*gravel,0.,1.)*${wet?'.49':'1.'};
     vec3 wear=calcDiffuseDust(mineral,contrast,preservedHue,dustWeight);
     diffuseColor.rgb=wear*clamp(1.+.48*bedding.g+.22*gravel,.64,1.39)*${wet?'(.68+.09*upward)':'1.'};`)
    .replace('#include <common>',`#include <common>
     vec3 calcDiffuseDust(vec3 mineral,float contrast,vec3 hue,float coating){
      return mineral*mix(contrast*hue,vec3(.77+.32*contrast),coating);
     }`)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     roughnessFactor=clamp(mix(roughnessFactor,${wet?'.81':'.96'},dustWeight*.66),${wet?'.67':'.74'},.99);`);
  };
 }
}
