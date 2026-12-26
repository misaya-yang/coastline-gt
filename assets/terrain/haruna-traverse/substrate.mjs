// GLO-30 curvature, ash, lava joints and the same photographed rock at
// both sides of the grade. Keep a second projection at canopy scale so
// distant spurs retain features after local aggregate has mipmapped out.
import {parentRock} from '../haruna-geology/andesite.mjs';

export function paintTraverse(soil,wet){
 const previous=soil.onBeforeCompile;
 soil.customProgramCacheKey=()=>'Haruna twin ridges / basal contact / '+wet;
 soil.onBeforeCompile=function(s,r){
  previous.call(this,s,r);
  s.fragmentShader=s.fragmentShader
   .replace('#include <common>','#include <common>\n'+parentRock)
   .replace('diffuseColor.rgb=terrainBase*',`
    float volcanoRange=length(vViewPosition);
    float outcropMask=smoothstep(.065,.29,angleProxy+.078*(stone-.52)+.065*(fall-.4)+.062*(.5-hollow));
    vec2 ashUV=vec2(.030*wp.x+.016*wp.z,.026*wp.z-.017*wp.x)+.008*wp.y+.28*vec2(duff,moss);
    float crowns=dot(texture2D(gA,ashUV).rgb,vec3(.23,.68,.09));
    float bosque=smoothstep(.19,.67,.46*fineN+.31*canopy+.24*hollow+.28*(broadN-.5));
    float humus=smoothstep(.11,.36,.48*da+.23*db+.29*crowns);
    humus=mix(humus,clamp(.20+.53*duff+.37*moss+.19*stone-.15*fall,.0,1.),smoothstep(16.,66.,volcanoRange));
    vec3 herb=mix(vec3(.050,.044,.022),vec3(.037,.070,.021),bosque);
    vec3 leafDrift=mix(herb,vec3(.129,.067,.030),smoothstep(.41,.83,.51*fall+.41*duff+.22*moss-.29*hollow));
    vec3 litter=leafDrift*(.37+1.35*humus)*clamp(.55+1.37*crowns+.52*(fineN-.3),.39,1.49);
    vec3 fissure=harunaParent(clA,wp,terrainAxis);
    vec3 nose=vec3(.090,.086,.072)*(.29+.84*stone+.61*fall);
    vec3 lava=mix(fissure,nose,.30+.25*rockPocket);
    vec3 bankSkin=mix(litter,lava,outcropMask);
    float sunnyRidge=dot(terrainAxis,vec3(-.31,.68,-.66));
    vec3 thicket=mix(vec3(.032,.061,.025),vec3(.054,.072,.031),hollow);
    float redOak=smoothstep(.54,.79,.52*broadN+.33*fineN+.26*sunnyRidge-.12*canopy);
    thicket=mix(thicket,vec3(.149,.065,.019),redOak);
    thicket*=clamp(.18+1.2*crowns+.71*moss+.28*stone,.36,1.68);
    float shoulder=smoothstep(123.,298.,volcanoRange);
    vec3 field=mix(bankSkin,mix(thicket,lava,outcropMask),shoulder);
    terrainBase=mix(terrainBase,field,.88)*${wet?'.81':'1.'};
    float shore=smoothstep(26.3,29.8,wp.y+.42*duff);
    terrainBase=mix(vec3(.075,.059,.037)*(.32+1.2*humus),terrainBase,shore);
    diffuseColor.rgb=terrainBase*`);
 };
 soil.needsUpdate=true;
}
