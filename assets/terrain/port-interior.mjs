// Offices and converted workshops are axis-aligned lots. A ray leaving
// the weather glass enters a room measured in metres. The sill, reveal,
// suspended ceiling and internal corridor move at separate depths.
export const roomSection=`
vec3 harbourInterior(vec2 entry,vec2 cellSize,vec2 slope,float id,float floorId,vec2 filterWidth){
 vec2 size=vec2(cellSize.x*.5,cellSize.y*.47);
 vec2 signRay=mix(vec2(-1.),vec2(1.),step(vec2(0.),slope));
 vec2 distanceToWall=max(vec2(0.),size-signRay*entry)/max(vec2(.001),abs(slope));
 float depth=min(4.9,min(distanceToWall.x,distanceToWall.y));
 vec2 at=entry+depth*slope;
 float lightFromPane=mix(.17,1.,exp(-depth*.7));
 float occupied=step(.61,.54*floorId+.46*id);
 vec3 indirect=mix(vec3(.032,.047,.058),vec3(.086,.077,.062),id);
 vec3 plaster=indirect*(.41+.84*lightFromPane);
 float seamWidth=clamp(filterWidth.x*cellSize.x,.028,.46);
 if(depth>=4.899){
   // Narrow dark corridor door or a partition at the back of the room.
   vec2 back=vec2(abs(at.x-(id-.5)*.77)-.42,at.y-.55);
   plaster*=.27+.73*smoothstep(-seamWidth,seamWidth,max(back.x,back.y));
 }else if(distanceToWall.y<distanceToWall.x){
   if(slope.y<0.)plaster*=.39;
   else{
    vec2 grid=abs(fract(vec2(at.x,depth)/vec2(.6,1.2))-.5);
    float fixture=1.-smoothstep(.18-seamWidth,.18+seamWidth,abs(at.x));
    fixture*=1.-smoothstep(.66-seamWidth,.66+seamWidth,abs(depth-2.65));
    plaster*=.79+.21*smoothstep(.0,seamWidth+.025,.5-max(grid.x,grid.y));
    plaster+=occupied*vec3(.92,.78,.55)*fixture;
   }
 }else{
   float tray=abs(at.y+.57)+.41*max(.0,abs(depth-3.)-1.4);
   plaster*=.56+.44*smoothstep(.04,.12+seamWidth,tray);
 }
 vec3 light=plaster+occupied*vec3(.11,.079,.053)*(.51+floorId);
 return light;
}`;

// The casing stands proud of both the window and its blinds. Derive
// footprints from the uninterrupted facade to avoid sparkle across a bay.
export const weatherGlass=`
 vec2 cellSize=span/bays;
 vec2 entry=(localBay-centre)*cellSize;
 vec3 towardEye=normalize(vViewPosition)*mat3(viewMatrix);
 float viewCos=abs(dot(towardEye,vMeridianFace));
 vec2 slope=-vec2(mix(towardEye.x,towardEye.z,side),towardEye.y)/max(.065,viewCos);
 vec2 throat=entry+slope*mix(.233,.054,curtain);
 vec2 glassEdge=opening*cellSize-abs(throat);
 vec2 pitch=pixel*cellSize;
 vec2 lining=smoothstep(-pitch,pitch,glassEdge);
 float visibleGlass=glass*lining.x*lining.y;
 float floorId=meridianHash(floor(vMeridianOrigin.xz)+vec2(11.,floor(bay.y)));
 float transom=(1.-smoothstep(.029,.04+pitch.y,abs(throat.y-.52)))*(1.-curtain);
 vec2 frameEdge=opening*cellSize-abs(entry);
 float casing=1.-smoothstep(.024,.068+min(pitch.x,pitch.y),min(abs(frameEdge.x),abs(frameEdge.y)));
 casing*=step(-.09,min(frameEdge.x,frameEdge.y))*(1.-vMeridianFace.y)*(1.-spine);
 float facingMetal=max(casing,glass*transom);
 visibleGlass*=1.-transom;
 vec3 behind=vec3(.029,.037,.04);
 if(visibleGlass>.001){
   behind=harbourInterior(throat,cellSize,slope,id,floorId,pixel);
 }
 float drop=mix(.07,.94,meridianHash(vec2(floorId,id+.4)));
 float folded=step(.69,id+.12*floorId)*smoothstep(.96-drop-pixel.y,1.02-drop+pixel.y,localBay.y+slope.y*.09);
 float slat=.79+.21*cos(73.*(throat.y+slope.y*.061))*(1.-smoothstep(.016,.059,pitch.y));
 vec3 shade=mix(vec3(.077,.090,.087),vec3(.165,.152,.133),floorId)*slat;
 shade*=.69+.31*clamp(.5+throat.y,0.,1.);
 float seal=1.-.44*(1.-smoothstep(.0,.13+pitch.y,min(glassEdge.x,glassEdge.y)));
 vec3 roomLight=mix(behind,shade,folded*.82)*seal;
 float skyGuard=1.-smoothstep(.08,.89,1.-viewCos);
 roomLight*=visibleGlass*(.19+.66*skyGuard);
 // Deep unlit returns, weather seals and brighter heads distinguish each
 // opening even when the interior has been filtered to a single pixel.
 vec3 metal=mix(vec3(.047,.062,.058),vec3(.237,.249,.235),step(.0,entry.y)*.72+.21*curtain);
 masonry=mix(masonry,metal,facingMetal*.86);
 glassColor=mix(masonry*.26,vec3(.009,.013,.016),visibleGlass);
 glassColor=mix(glassColor,metal,transom);
`;

export function installRoomDepth(shader){
 shader.fragmentShader=shader.fragmentShader
  .replace('float meridianHash(vec2 p)',roomSection+'\nfloat meridianHash(vec2 p)')
  .replace('diffuseColor.rgb=mix(masonry,glassColor,glass);',weatherGlass+'\ndiffuseColor.rgb=mix(masonry,glassColor,glass);')
  .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
roughnessFactor=mix(roughnessFactor,.132+.038*id+.063*folded,visibleGlass);`)
  .replace('#include <opaque_fragment>','outgoingLight+=roomLight;\n#include <opaque_fragment>');
}

// Ground plans in a two-metre lattice. The skyline in reflected glazing
// must shift with the driving camera, including frontage outside the frame.
// Store roof elevation in half metres and a pigment for the opposite facade.
export function harbourBlocks(T){
 const n=512,data=new Uint8Array(n*n*4);
 const map=new T.DataTexture(data,n,n,T.RGBAFormat);
 map.name='Port Meridian / opposite elevations';map.needsUpdate=true;
 const toCell=x=>Math.max(0,Math.min(n,Math.floor(x*.5+n/2)));
 const ink=new T.Color();
 function add(x,y,z,w,d,colour){
  const roof=Math.min(255,Math.round(2*y)),x1=toCell(x+w*.5),z1=toCell(z+d*.5);
  ink.setHex(colour);
  for(let i=toCell(z-d*.5);i<z1;i++)for(let j=toCell(x-w*.5);j<x1;j++){
   const k=(i*n+j)*4;
   if(roof<=data[k+3])continue;
   data[k]=ink.r*255;data[k+1]=ink.g*255;data[k+2]=ink.b*255;data[k+3]=roof;
  }
 }
 return {map,add};
}
const oppositeElevation=`
 uniform sampler2D portRoofs;
 vec4 reflectBlocks(vec3 position,vec3 direction){
   // Ray samples are bounded by the visibility of the glass. Rays leaving
   // the district and rays above the rooftops see the integrated real sky.
   float t=4.;
   for(int i=0;i<19;i++){
    vec3 hit=position+t*direction;
    vec2 lookup=hit.xz/1024.+.5;
    if(hit.y>128.||max(abs(lookup.x-.5),abs(lookup.y-.5))>.495)break;
    vec4 elevation=textureLod(portRoofs,lookup,0.);
    float roof=elevation.a*127.5;
    if(hit.y<roof&&roof>.5){
     float fenestration=.47+.36*smoothstep(.24,.37,abs(fract((roof-hit.y)/3.63)-.5));
     float brightness=.32+.48*clamp(hit.y/roof,.0,1.);
     return vec4(elevation.rgb*brightness*fenestration,1.-smoothstep(111.,154.,t));
    }
    if(hit.y<0.)break;
    t+=min(10.,2.7+.15*t);
   }
   return vec4(0.);
 }
`;
export function installGlazedReflection(shader,map){
 shader.uniforms.portRoofs={value:map};
 shader.fragmentShader=oppositeElevation+shader.fragmentShader.replace('outgoingLight+=roomLight;',`
    outgoingLight+=roomLight;
    if(visibleGlass>.06){
     vec3 here=vMeridianOrigin+(vMeridianPosition-.5)*vMeridianSpan;
     vec3 reflection=reflect(-towardEye,vMeridianFace);
     reflection.y+=(id-.5)*.024;
     vec4 otherSide=reflectBlocks(here,reflection);
     float paneFresnel=.044+.956*pow(1.-clamp(viewCos,.0,1.),5.);
     outgoingLight+=visibleGlass*otherSide.a*(paneFresnel*otherSide.rgb-.91*reflectedLight.indirectSpecular);
     outgoingLight=max(vec3(0.),outgoingLight);
    }`);
}
