// Helpers shared by paved routes. Coordinates and widths are in metres.
// Crack types and widths follow the FHWA LTPP distress identification guide.
export const ASPHALT_DETAIL_GLSL=`
float asphaltHash(vec2 p){
 vec3 q=fract(vec3(p.xyx)*.1031);
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float asphaltNoise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 vec2 a=vec2(asphaltHash(i),asphaltHash(i+vec2(1.,0.)));
 vec2 b=vec2(asphaltHash(i+vec2(0.,1.)),asphaltHash(i+1.));
 return mix(mix(a.x,a.y,f.x),mix(b.x,b.y,f.x),f.y);
}
vec4 asphaltGrains(sampler2D scan,vec2 p,vec2 dx,vec2 dy){
 const mat2 a=mat2(.936,.352,-.352,.936);
 const mat2 b=mat2(.556,-.831,.831,.556);
 vec2 u=a*p/2.2,v=b*p/2.2+vec2(.13,.73);
 // The lateral and longitudinal screen footprints remain separate at grazing
 // angles. Both rotations preserve the scan's measured 2.2 m scale.
 vec4 first=textureGrad(scan,u,a*dx/2.2,a*dy/2.2);
 vec4 second=textureGrad(scan,v,b*dx/2.2,b*dy/2.2);
 first.rg=transpose(a)*(first.rg*2.-1.);
 second.rg=transpose(b)*(second.rg*2.-1.);
 float blend=smoothstep(.30,.70,asphaltNoise(p*.62+vec2(4.2,11.4)));
 return mix(first,second,blend);
}
float asphaltLine(float distanceToLine,float halfWidth,float pixelSize){
 float footprint=max(.0007,pixelSize);
 return (1.-smoothstep(halfWidth*.49,halfWidth+footprint,abs(distanceToLine)))
   *min(1.,halfWidth/footprint);
}
float asphaltCracks(vec2 road,float roughEdge,vec2 pixelSpan){
 float station=road.y,across=road.x;
 float cell=floor((station+across*.32)/24.);
 float seed=asphaltHash(vec2(cell,2.71));
 float side=asphaltHash(vec2(cell,8.15))*2.-1.;
 float seam=cell*24.+3.7+10.1*seed+across*(.051+.25*side);
 seam+=(asphaltNoise(vec2(across*1.91,cell))-.5)*.31;
 seam+=(asphaltNoise(vec2(across*10.6,cell+21.))-.5)*.052;
 float span=(1.-smoothstep(1.05,4.1,abs(across-side*3.3)))*smoothstep(.18,.61,seed);
 float transverse=asphaltLine(station-seam,mix(.003,.021,seed),pixelSpan.y+.27*pixelSpan.x)*span;
 float bay=floor((station+6.4)/19.);
 float baySeed=asphaltHash(vec2(bay,7.13));
 float base=(baySeed-.5)*9.8;
 float drift=.26*(asphaltNoise(vec2(station*.68,bay))-.5)+.056*(roughEdge-.5);
 float run=1.-smoothstep(2.2,7.4,abs(station-(bay*19.+3.7)));
 float joint=asphaltLine(across-base-drift,mix(.003,.014,baySeed),pixelSpan.x+.18*pixelSpan.y)*run*smoothstep(.4,.76,baySeed);
 return max(transverse,joint);
}`;

export function withAsphaltCoordinates(shader,varying,uniform){
 shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
 uniform vec2 ${uniform};
 varying vec4 ${varying};`).replace('#include <begin_vertex>',`#include <begin_vertex>
 ${varying}=vec4((modelMatrix*vec4(position,1.)).xz,uv*${uniform});`);
}
