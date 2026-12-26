// Direction text is deliberately sparse: the large arrow and route badge still
// read at a normal driving distance. Drawn art is original, not agency signage.
const P={
 yunling:{bg:'#204c45',ink:'#f4f3df',t:'#d6ab5e',dark:'#1a332e',badge:'08',top:'雪河环道  /  YUNLING',land:'云岭峡谷',minor:'YUNLING GORGE'},
 city:{bg:'#214853',ink:'#eeeee0',t:'#edb653',dark:'#2a3132',badge:'09',top:'MERIDIAN  /  DOCK CONTROL',land:'PORT MERIDIAN',minor:'QUAYSIDE — ENTRY'},
 forest:{bg:'#343e2d',ink:'#ebe4c3',t:'#e1bd6e',dark:'#463d31',badge:'17',top:'ALDER RIVER  /  FORESTRY',land:'ALDER MILL',minor:'ACCESS ROAD'},
 alpine:{bg:'#315440',ink:'#eeeccf',t:'#d7bb64',dark:'#293d34',badge:'903',top:'ROUTE DÉPARTEMENTALE',land:'COL DES AIGUILLES',minor:'VERSANT NORD'},
 akina:{bg:'#265489',ink:'#f3f1df',t:'#e7b159',dark:'#183f72',badge:'12',top:'群馬県　/　峠道',land:'秋名峠',minor:'AKINA MOUNTAIN PASS'},
 bayin:{bg:'#36634d',ink:'#f0f0d5',t:'#d8b35c',dark:'#214735',badge:'07',top:'山地环线  /  BAYIN LOOP',land:'巴音布鲁克',minor:'BAYINBULUKE'},
 ginestre:{bg:'#2f5263',ink:'#efead7',t:'#dabb78',dark:'#254550',badge:'24',top:'STRADA PROVINCIALE',land:'COSTA',minor:'DELLE GINESTRE'},
 desert:{bg:'#664830',ink:'#f4e9cd',t:'#e6b95b',dark:'#443327',badge:'66',top:'RED MESA COUNTY',land:'RED MESA',minor:'COUNTY ROUTE'}
};
function outline(g,pts,col){g.beginPath();for(let i=0;i<pts.length;i++)(i?g.lineTo:g.moveTo).call(g,...pts[i]);g.closePath();g.fillStyle=col;g.fill();}
function txt(g,str,x,y,max,sz,col,wt=700){g.fillStyle=col;g.font=wt+' '+sz+'px sans-serif';g.textBaseline='middle';g.fillText(str,x,y,max);}
export function regionalSignArt(g,id,meta,name){const x=P[id]??P.ginestre;if(id==='desert'&&name==='blue')return false;
 if((name==='left'||name==='right')&&['forest','desert','akina','bayin'].includes(id)){const dir=name==='left'?-1:1,bg=id==='akina'?'#d67d38':id==='bayin'?'#e1bd46':'#ecc544';g.fillStyle='#514b39';g.fillRect(0,0,256,128);g.fillStyle=bg;g.fillRect(4,4,248,120);const p=[[40,17],[95,17],[144,64],[95,111],[40,111],[91,64]];const coords=dir<0?p.map(([a,b])=>[256-a,b]):p;outline(g,coords,'#333937');return true;}
 if(name==='danger'&&['akina','bayin','desert','forest','city'].includes(id)){g.clearRect(0,0,256,128);g.save();g.scale(2,1);g.lineJoin='round';const col=id==='bayin'?'#e2ba37':'#e5bd53';const pts=id==='bayin'?[[64,5],[124,116],[5,116]]:[[64,3],[124,64],[64,125],[4,64]];
  outline(g,pts,'#433f31');g.translate(64,64);g.scale(.91,.91);g.translate(-64,-64);outline(g,pts,col);
  g.strokeStyle='#2f3331';g.lineCap='round';g.lineWidth=6.6;
  if(id==='forest'){outline(g,[[43,77],[52,62],[48,55],[66,60],[78,44],[86,42],[83,55],[90,53],[81,62],[71,68],[70,88],[66,88],[64,74],[53,74],[45,85],[42,84],[47,71]],'#36382f');g.lineWidth=2.4;for(const t of [0,5]){g.beginPath();g.moveTo(79+t,47);g.lineTo(74+t,35);g.lineTo(71+t,34);g.moveTo(76+t,40);g.lineTo(79+t,33);g.stroke();}}
  else if(id==='desert'){g.beginPath();g.moveTo(37,78);g.lineTo(49,73);g.quadraticCurveTo(64,42,80,74);g.lineTo(92,78);g.stroke();}
  else if(id==='city'){g.lineWidth=5;g.strokeRect(42,58,27,20);g.beginPath();g.moveTo(69,61);g.lineTo(81,62);g.lineTo(88,71);g.lineTo(88,79);g.lineTo(72,79);g.stroke();for(const z of [48,78]){g.fillStyle='#303535';g.beginPath();g.arc(z,82,5,0,Math.PI*2);g.fill();}g.lineWidth=3;g.beginPath();g.moveTo(39,91);g.lineTo(90,91);g.stroke();}
  else{g.beginPath();g.moveTo(56,92);g.bezierCurveTo(40,78,83,72,71,58);g.bezierCurveTo(65,51,48,53,65,34);g.stroke();outline(g,[[61,31],[75,29],[71,43]],'#2f3331');}
  g.restore();return true;
 }
 if(!['blue','faro','capo','vigneti','start'].includes(name))return false;
 g.fillStyle='#60665d';g.fillRect(0,0,256,128);g.fillStyle=x.ink;g.fillRect(2.5,2.5,251,123);g.fillStyle=x.bg;g.fillRect(5,5,246,118);
 let top=x.top,main=name==='blue'?x.land:name==='start'?(meta?.start??'PARTENZA'):(meta?.boards?.[({faro:0,capo:1,vigneti:2})[name]]??({faro:'IL FARO',capo:'BELVEDERE',vigneti:'VIGNETI'})[name]);
 g.textAlign='left';txt(g,top,13,18,224,12,x.ink,600);g.fillStyle=x.ink;g.globalAlpha=.65;g.fillRect(12,29,230,1);g.globalAlpha=1;
 if(id==='akina'||id==='bayin')outline(g,[[13,41],[27,35],[50,35],[61,41],[55,61],[38,71],[20,62]],x.ink);else{g.fillStyle=x.ink;g.fillRect(12,39,48,28);}
 g.textAlign='center';txt(g,x.badge,37,53,39,20,x.dark,800);
 g.textAlign='left';const cjk=/[\u3000-\u9fff]/.test(main);txt(g,main.toUpperCase(),13,89,176,cjk?34:27,x.ink,750);
 const minor=name==='blue'?x.minor:(meta?.region??'RIVIERA LIGURE');txt(g,minor,14,111,171,10,x.ink,600);
 if(meta?.branches?.length)return true; // Branch instructions are tied to surveyed junctions, not these place-name plaques.
 const dir=name==='vigneti'||name==='capo'?-1:1;g.save();g.translate(216,73);g.scale(dir,1);g.strokeStyle=x.ink;g.lineCap='square';g.lineJoin='round';g.lineWidth=7;g.beginPath();g.moveTo(-9,21);g.lineTo(-9,6);g.lineTo(8,-11);g.stroke();outline(g,[[1,-19],[18,-19],[18,-2]],x.ink);g.restore();
 return true;
}
export const warningShape=id=>id==='bayin'?'triangle':(['akina','desert','forest','city'].includes(id)?'diamond':'triangle');

// Performance-grade sheeting on the front and bare rolled alloy on the back.
// The sign print stays legible at speed. Small streaks and mottling are visible
// on a close approach and stay at the same place on repeated map imagery.
export function finishSignPanels(material,circuit){
 const age=({ginestre:.61,alpine:.40,desert:.68,city:.43,forest:.70,akina:.58,bayin:.76})[circuit]??.5;
 material.customProgramCacheKey=()=>'sign-sheet-age-1';
 material.onBeforeCompile=shader=>{
  shader.uniforms.roadPanelAge={value:age};
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nvarying vec3 roadPanelWorld;')
   .replace('#include <begin_vertex>',`#include <begin_vertex>
    vec4 sheetPosition=vec4(position,1.);
    #ifdef USE_INSTANCING
     sheetPosition=instanceMatrix*sheetPosition;
    #endif
    roadPanelWorld=(modelMatrix*sheetPosition).xyz;`);
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>',`#include <common>
   uniform float roadPanelAge;
   varying vec3 roadPanelWorld;
   float panelFibre(vec2 p){
    vec3 h=fract(vec3(p.xyx)*.1031);
    h+=dot(h,h.yzx+33.33);
    return fract((h.x+h.y)*h.z);
   }`)
   .replace('#include <map_fragment>',`#include <map_fragment>
    float panelDeposit=0.;
    #ifdef USE_MAP
     vec2 sheet=fract(vMapUv*4.);
     vec2 foot=fwidth(vMapUv*4.);
     float visibleGrain=1.-smoothstep(.006,.069,max(foot.x,foot.y));
     float edge=min(min(sheet.x,1.-sheet.x),min(sheet.y,1.-sheet.y));
     float seamGlow=(1.-smoothstep(.003,.027,edge))*visibleGrain;
     float phase=dot(roadPanelWorld.xz,vec2(.163,.078));
     float rainFall=.51+.23*sin(sheet.x*36.+phase)+.20*sin(sheet.x*83.-phase);
     float stain=(1.-smoothstep(.05,.61,sheet.y))*(.11+.32*smoothstep(.47,.85,rainFall));
     float flecks=panelFibre(floor(sheet*vec2(225.,153.))+vec2(floor(phase),4.62));
     panelDeposit=roadPanelAge*(stain+.20*seamGlow)+.09*visibleGrain*smoothstep(.90,.99,flecks);
     diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.72,.70,.61),panelDeposit);
    #endif
    if(!gl_FrontFacing){
     vec2 sheetMarks=roadPanelWorld.xz*vec2(31.79,28.11)+roadPanelWorld.y*.42;
     float grain=panelFibre(floor(sheetMarks));
     diffuseColor.rgb=vec3(.166,.174,.169)*mix(.86,1.13,grain);
    }
   `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=gl_FrontFacing?clamp(roughnessFactor+.16*panelDeposit,.12,.94):.68;`)
   .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
    metalnessFactor=gl_FrontFacing?.015:.68;`);
 };
}
