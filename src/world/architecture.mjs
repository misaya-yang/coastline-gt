import {applyRoadScan} from './road-scans.mjs';

// Applied once to the shared villa wall material. Local metre coordinates
// survive instancing. Capillary damp and roof runoff follow
// the wall vertically and remain attached when the chase camera is moving.
function weatherPlaster(material){
 material.customProgramCacheKey=()=> 'coastal-plaster-damp';
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>', `#include <common>
varying vec4 vPlasterPlace;
varying vec2 vPlasterSpan;`)
   .replace('#include <begin_vertex>', `#include <begin_vertex>
float face=abs(normal.x);
vec3 span=vec3(1.), origin=modelMatrix[3].xyz;
#ifdef USE_INSTANCING
 span=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
 origin=instanceMatrix[3].xyz;
#endif
vPlasterSpan=vec2(mix(span.x,span.z,face),span.y);
vPlasterPlace=vec4((vec2(mix(position.x,position.z,face),position.y)+.5)*vPlasterSpan,
                   .071*origin.x+.113*origin.z,1.-abs(normal.y));`);
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>', `#include <common>
varying vec4 vPlasterPlace;
varying vec2 vPlasterSpan;`)
   .replace('#include <color_fragment>', `#include <color_fragment>
vec2 m=vPlasterPlace.xy;
float seed=vPlasterPlace.z;
float broad=.5+.5*sin(m.x*2.2+seed+.45*sin(m.y*.66));
float ragged=.5+.5*sin(m.x*8.3+seed*1.9+.48*sin(m.y*1.2));
float wetFoot=1.-smoothstep(.38,.99+broad*.41,m.y);
float streak=smoothstep(.56,.94,.66*broad+.34*ragged);
float roofDamp=(1.-smoothstep(.05,.86+streak*.66,vPlasterSpan.y-m.y))*streak;
float stains=vPlasterPlace.w*clamp(.62*wetFoot+.36*roofDamp,0.,.75);
diffuseColor.rgb*=mix(vec3(.94+.09*broad),vec3(.61,.65,.63),stains);`);
 };
}
// Original Ligurian masonry kit; façades are built around actual window reveals.
// Each house contributes instances grouped by material/geometry in terrain.mjs.
export function buildFacadeKit(T,batch,standard,random){
 const box=new T.BoxGeometry(1,1,1);
 const mat=(c,extra={})=> new T.MeshStandardMaterial({color:c,roughness:.87,...extra});
 function surface(kind,seed){
  const s=128,a=new Uint8Array(s*s*4),k=new Uint8Array(s*s*4);
  let v=seed;const rnd=()=>((v=Math.imul(v,1664525)+1013904223|0)>>>0)/4294967296;
  for(let y=0;y<s;y++)for(let x=0;x<s;x++){
   const i=(x+y*s)*4,n=rnd(),clay=kind==='clay';
   const tide=.48*Math.sin(x*.28+Math.sin(y*.07)*2)+.22*Math.sin(y*.45+x*.10)+.30*Math.sin(x*.072+y*.035);
   const chip=kind==='wall'&&n>.97?-.11:0;
   const b=Math.round(Math.min(255,Math.max(125,222+n*25+tide*(clay?16:21)+chip*255)));
   a[i]=a[i+1]=a[i+2]=b;a[i+3]=255;
   k[i]=k[i+1]=k[i+2]=Math.round(225+n*25+tide*18);k[i+3]=255;
  }
  const tex=(data,color)=>{const t=new T.DataTexture(data,s,s);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;return t;};
  return {map:tex(a,true),bumpMap:tex(k,false),bumpScale:kind==='clay'?.026:.046};
 }
 const skin=mat(0xffffff,surface('wall',71));
 applyRoadScan(T,skin,{albedo:'limewash.webp',normal:'plaster-normal.webp',repeat:[3.5,2.5],normalWeight:.42});
 weatherPlaster(skin);
 const wallBatch=batch('Lime plaster wall panels',box,skin);
 const masonry=batch('Cut limestone plinths and arch voussoirs',box,mat(0xffffff,surface('wall',1301)));
 const trim=batch('Mortar boxed cornices and reveals',box,mat(0xffffff));
 const iron=batch('Pencilled steel balcony ironwork',box,mat(0xffffff,{roughness:.48,metalness:.61}));
 const wood=batch('Slatted painted shutters and cypress doors',box,mat(0xffffff,surface('wall',19)));
 const dusk=batch('Recessed window glass',box,mat(0xffffff,{roughness:.19,metalness:.25}));
 // One static, sloped louver profile rather than nine complete little boxes per leaf.
 const lv=new T.BufferGeometry(),lp=[],lu=[],li=[];
 for(let row=0;row<9;row++){
   const h=-.48+(row+.5)*.101;const n=lp.length/3;
   lp.push(-.5,h+.038,-.055,-.5,h-.038,.5,.5,h-.038,.5,.5,h+.038,-.055);
   lu.push(0,0,0,1,1,1,1,0);li.push(n,n+1,n+3,n+1,n+2,n+3);
 }
 lv.setAttribute('position',new T.Float32BufferAttribute(lp,3));lv.setAttribute('uv',new T.Float32BufferAttribute(lu,2));lv.setIndex(li);lv.computeVertexNormals();
 const louvres=batch('Venetian shutter bevels and deep shadow lines',lv,mat(0xffffff,{side:T.DoubleSide}));
 const canvasBatch=batch('Retractable canvas awning stripes',box,mat(0xffffff,{roughness:1}));
 // Signs are painted enamel from the fictional route, not cut-outs from an outside asset.
 let innTex=null;
 if(typeof OffscreenCanvas!=='undefined'||(typeof document!=='undefined'&&typeof document.createElement==='function')){
  const c=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(512,150):document.createElement('canvas');c.width=512;c.height=150;
  const g=c.getContext('2d');
  if(g){
   g.fillStyle='#394c54';g.fillRect(0,0,512,150);g.strokeStyle='#a8aa93';g.lineWidth=3;g.strokeRect(11,11,490,128);
   g.textAlign='center';g.fillStyle='#c9cbb2';g.font='bold 43px Georgia, serif';g.fillText('CASA DEI PESCATORI',256,67);
   g.font='20px Georgia, serif';g.fillText('COSTA DELLE GINESTRE  ·  1932',256,115);
   const r=random(1627);for(let i=0;i<1100;i++){g.fillStyle=r()>.5?'rgba(65,45,30,0.10)':'rgba(240,221,193,0.05)';g.fillRect(r()*512,r()*150,1+r()*1.5,1+r()*1.4);}
   innTex=new T.CanvasTexture(c);innTex.colorSpace=T.SRGBColorSpace;innTex.anisotropy=4;
  }
 }
 const inn=batch('Casa dei Pescatori / handmade enamel plaque',new T.PlaneGeometry(),mat(0xffffff,{map:innTex,roughness:.71}));
 const ridge=batch('Rain-rounded terracotta ridges',new T.CylinderGeometry(.095,.095,1,9,1),mat(0xffffff,surface('clay',57)));
 const tileGeo=new T.BufferGeometry(),tv=[],tu=[],ti=[];
 // Seven cross-profile sections; pairs form a pan and a raised seam.
 // Roll tile barrel axes run DOWN the roof pitch (along X), not parallel to the ridge.
 const prof=[];for(let p=0;p<3;p++){for(const [u,y] of [[0,.035],[.12,.05],[.26,.025],[.47,.003],[.80,.003]])prof.push([(p+u)/3,y]);}prof.push([1,.035]);
 for(const x of [-.5,.5])for(const [z,y] of prof){tv.push(x,y,z-.5);tu.push(z,x+.5);}
 for(let i=0;i<prof.length-1;i++){const a=i,b=i+1,c=i+prof.length,d=c+1;ti.push(a,c,b,b,c,d);}
 tileGeo.setAttribute('position',new T.Float32BufferAttribute(tv,3));tileGeo.setAttribute('uv',new T.Float32BufferAttribute(tu,2));tileGeo.setIndex(ti);tileGeo.computeVertexNormals();
 const tile=batch('Terracotta barrel tile seams',tileGeo,mat(0xffffff,{...surface('clay',162),side:T.DoubleSide}));
 const roofForm=new T.BufferGeometry();
 roofForm.setAttribute('position',new T.Float32BufferAttribute([-.5,0,-.5, -.5,0,.5, 0,1,-.5, 0,1,.5, .5,0,-.5, .5,0,.5],3));
 roofForm.setIndex([0,2,4,1,5,3,0,1,2,1,3,2,2,3,4,3,5,4]);roofForm.computeVertexNormals();
 const roofUnder=batch('Rough plaster gables and clay underlay',roofForm,mat(0xffffff,{...surface('wall',740),side:T.DoubleSide}));
 const tiles=['#8f5c48','#9e674f','#885b46','#a87455','#936149','#8c5844','#9c6b53'].map(x=>new T.Color(x));
 // Four pitched faces meet at a short ridge, as on the smaller coastal villas.
 // Each face has tile-height relief and handmade color shifts baked into a single
 // geometry; every hipped roof shares the batch and geometry.
 const hipGeo=new T.BufferGeometry(),hp=[],hc=[],hu=[],hi=[];
 const hColor=new T.Color();function hipVert(x,y,z,u,v,val){
  hp.push(x,y,z);hu.push(u,v);hc.push(hColor.r*val,hColor.g*val,hColor.b*val);return hp.length/3-1;
 }
 const baseColor=(cx,cy,face)=>{const n=Math.sin(cx*713.37+cy*97.813+face*73.7)*43758.545;return tiles[Math.floor((n-Math.floor(n))*tiles.length)];};
 const ts=(side,end,rows,cols)=>{
  // v=0 eave; v=1 ridge. End faces converge at one ridge cap, avoiding gaps.
  function point(u,v,lift){const cross=(u-.5)*2;
   return end?[cross*.5*(1-v),v+lift,side*(.5-.22*v)]:[side*.5*(1-v),v+lift,cross*(.5-.22*v)];}
  for(let j=0;j<rows;j++)for(let c=0;c<cols;c++){
    hColor.copy(baseColor(c,j,(end?2:0)+(side>0?1:0)));const b=hp.length/3;
    for(const v0 of [0,1])for(const [q,lift,occ] of [[0,.012,.84],[.14,.023,1.05],[.36,.004,.93],[.78,.003,.92],[1,.012,.84]]){
      const u=(c+q)/cols,v=(j+v0)/rows,f=(end?(1-v):1),h=(lift+.007*(1-v0))*Math.min(1,f*8);
      const a=point(u,v,h);hipVert(...a,u*5,v*3,occ*(v0?.97:.91));
    }
    for(let f=0;f<4;f++){const a=b+f,c=a+1,d=a+5,e=d+1;
      if(end?side>0:side<0)hi.push(a,c,d,c,e,d);else hi.push(a,d,c,c,d,e);
    }
  }
 };
 for(const sign of [-1,1]){ts(sign,false,5,17);ts(sign,true,4,13);}
 hipGeo.setAttribute('position',new T.Float32BufferAttribute(hp,3));hipGeo.setAttribute('color',new T.Float32BufferAttribute(hc,3));hipGeo.setAttribute('uv',new T.Float32BufferAttribute(hu,2));hipGeo.setIndex(hi);hipGeo.computeVertexNormals();
 const hip=batch('Four-slope Mediterranean ceramic hip roofs',hipGeo,mat(0xffffff,{...surface('clay',238),vertexColors:true,side:T.DoubleSide}));
 function facade({bit,w,d,h,wall,rot,detail,landmark=false}){
  const levels=h>=5.00?2:1,variant=Math.abs(Math.round(w*139+d*79+h*191))%51;
  const skinTint=landmark?0xc6a27e:wall,bodyDry=new T.Color(skinTint),sunSide=bodyDry.clone().multiplyScalar(.96);
  const r=random(6693+Math.round(w*19+h*83+d*108));
  const paintedShutters=landmark?0x3f5860:[0x526052,0x50645c,0x596a50,0x62736a,0x655b4e][variant%5];
  const stone=0x93876f,sill=0xb9a991,shadow=0x403f34,cream=0xb8a78b;
  bit(wallBatch,0,h*.46-.35,0,w-.30,h+.66,d-.31,skinTint);
  bit(masonry,0,.22,0,w+.11,.43,d+.13,stone);
  // The continuous shader supplies the damp foot above the masonry plinth.
  bit(trim,0,.50,0,w+.03,.12,d+.04,cream);
  bit(trim,0,h-.18,0,w+.24,.16,d+.22,sill);
  bit(trim,0,h-.07,0,w+.32,.075,d+.32,0x776452);
  // Recessed windows are darker at their reveal; trim has proper depth and sometimes open shutters.
  for(const side of [-1,1]){
   for(let level=0;level<levels;level++)for(let j=-1;j<=1;j++){
    const px=j*(landmark?.239:(.232+(variant%5)*.014))*w+(landmark?0:(j===0&&level?.14:0)),
     up=1.54+(2.33+(variant%4)*.082)*level,f=side*d*.5,ww=landmark?.89:level?.77+(variant%4)*.085:.76+(variant%3)*.05,wh=landmark?1.49:1.18+(variant%4)*.079;
    if(up+wh/2>h-.46)continue;
    if(side===-1&&level===0&&(j===0||(landmark&&j===1)))continue;
    const closed=(level>0&&variant%3===0&&(j===1||side>0))&&!landmark;
    bit(trim,px,up,f-side*.094,ww+.13,wh+.15,.17,shadow);
    const tone=[0x454f4a,0x637478,0x384143,0x5c635e,0x4f5d5d,0x3d4646][(variant+level*3+j+9+(side>0?2:0))%6];
    bit(dusk,px,up+.025,f-side*.023,ww-.12,wh-.14,.10,tone);
    bit(trim,px,up-wh*.50-.014,f+side*.065,ww+.22,.12,.30,sill);
    bit(trim,px,up+wh*.51,f+side*.013,ww+.22,.096,.20,sill);
    for(const sg of [-1,1])bit(trim,px+sg*(ww*.5+.02),up,f+side*.018,.083,wh,.17,sill);
    bit(wood,px,up,f+side*.043,.032,wh-.09,.036,0x5b5b4d);
    bit(wood,px,up+.18,f+side*.043,ww-.09,.033,.04,0x5b5b4d);
    for(const sg of [-1,1]){
     const sh=px+sg*(closed?ww*.22:ww*.78),color=paintedShutters, tilt=closed?0:sg*side*(j===-1?.58:.12);
     const shutterW=closed?ww*.48:.38;
     bit(wood,sh,up,f+side*.055,shutterW,wh-.09,.095,color,tilt);
     if(detail)bit(louvres,sh,up,f+side*.104,shutterW*.86,wh-.18,.059,new T.Color(color).multiplyScalar(.74),tilt+(side<0?Math.PI:0));
    }
    if(detail&&level===1&&j===(landmark?-1:variant%3-1)){
     bit(masonry,px,up-.68,f+side*.42,1.42,.14,.91,cream);
     for(let q=0;q<7;q++)bit(iron,px-.61+q*.203,up-.29,f+side*.83,.027,.69,.025,0x454841);
     bit(iron,px,up+.045,f+side*.83,1.29,.035,.039,0x454841);
    }
   }
  }
  // Side elevations face the road at many plots. They need real recesses and sills,
  // not featureless cubes glimpsed between the richly articulated front façades.
  for(const side of [-1,1]){
    const xx=side*w*.5,face=side*Math.PI/2;
    const count=d>6.4?2:1;
    for(let j=0;j<count;j++)for(let l=0;l<levels;l++){
      const z=(j-(count-1)*.5)*d*.45+.23,up=1.59+l*2.46;
      if(up+.74>h-.30)continue;
      bit(trim,xx-side*.038,up,z,1.03,1.52,.15,0x756f60,face);
      bit(dusk,xx+side*.045,up,z,.86,1.35,.042,variant%2?0x697877:0x3b4b49,face);
      bit(wood,xx+side*.083,up,z,.042,1.33,.03,0x594e40,face);
      bit(trim,xx+side*.11,up-.725,z,1.18,.10,.23,cream,face);
      if(detail){
        for(const q of [-1,1]){
          bit(wood,xx+side*.084,up,z+q*.67,.42,1.43,.067,paintedShutters,face);
          bit(louvres,xx+side*.128,up,z+q*.67,.35,1.33,.046,new T.Color(paintedShutters).multiplyScalar(.72),face);
        }
      }
    }
  }
  // A few route-facing cafés have faded retracable striped fabric shades, rather
  // than changing every cottage into the same kit. The support arms meet the fold.
  if(detail&&(landmark||variant%4===1)){
    const z=-d*.5-.63, aw=Math.min(w*.64,3.65), n=11, y0=2.66;
    for(let k=0;k<n;k++){
      const x=(k+.5-n/2)*aw/n,col=k%2===0?(landmark?0x485f64:variant%3?0x446d64:0x986e52):0xc0b69b;
      bit(canvasBatch,x,y0,z,aw/n+.003,.028,1.40,col,-0,-.19,0);
      bit(canvasBatch,x,y0-.205,z-.67,aw/n+.003,.15,.03,col);
    }
    for(const q of [-1,1])bit(iron,q*aw*.43,y0-.21,z,.033,.04,1.15,0x574f45,0,-.26,0);
  }
  // Built-up stone doorway and entry steps.
  const f=-d*.50;
  if(landmark){
    // Weathered coursed ashlar and surviving ochre limewash are distinct from
    // road barriers; staggered blocks, fading smaller near the return corners.
    const stoneTints=[0xa29375,0x908675,0xab9c87,0x9f917c,0xa99b77,0x887d6b];
    bit(masonry,0,.53,f+.045,w+.05,.96,.22,0x766e60);
    for(let k=0;k<3;k++){
      for(let x=-w*.5+(k%2)*.25;x<w*.5-.25;){
       const l=Math.min(.46+r()*.38,w*.5-x);
       if(l<=.06)break;
       bit(masonry,x+l*.50,.18+k*.292+(r()-.50)*.016,f-.082-r()*.055,l-.016,.266-r()*.032,.13,stoneTints[~~(r()*stoneTints.length)],0,0,(r()-.5)*.035);
       x+=l;
      }
    }
    bit(inn,0,2.955,f-.108,3.05,.47,0xe1dccb,Math.PI);
    for(const side of [-1,1]){
     const xi=side*(w*.5-.34);
     bit(iron,xi,2.46,f-.19,.036,.046,.32,0x3c3f3e);
     bit(dusk,xi,2.39,f-.31,.133,.21,.118,0xc0b487);
     bit(iron,xi,2.518,f-.31,.175,.07,.167,0x49524e);
     bit(iron,xi,2.265,f-.31,.144,.034,.132,0x494e49);
    }
    // Etched timber service doors on one bay, recessed into a limestone reveal.
    const svcX=w*.301;
    bit(trim,svcX,1.15,f+.012,1.44,2.20,.28,0x786b57);
    bit(wood,svcX,1.12,f-.155,1.29,2.08,.12,0x6b756c);
    const hinges=0x424642;
    for(const off of [-.44,-.11,.11,.44])bit(wood,svcX+off,1.13,f-.219,.029,2.02,.037,0x494f45);
    for(const y of [.62,1.62])bit(iron,svcX,y,f-.229,1.16,.040,.041,hinges);
    bit(iron,svcX+.15,1.09,f-.243,.057,.033,.053,0x847e6a);
  }
  bit(trim,0,1.22,f+.08,1.08,2.43,.21,shadow);
  bit(wood,0,1.08,f-.016,.91,1.98,.13,0x6e5643);
  for(let j=-2;j<=2;j++)bit(wood,j*.16,1.09,f-.091,.018,1.86,.019,0x51402f);
  bit(iron,.32,1.06,f-.13,.043,.072,.056,0x8f7654);
  for(let j=0;j<3;j++){bit(masonry,-.58,.39+j*.53,f-.075,.17,.47,.27,sill);bit(masonry,.58,.39+j*.53,f-.075,.17,.47,.27,sill);}
  if(detail){
   for(let j=0;j<9;j++){const a=(j/8)*Math.PI;bit(masonry,.59*Math.cos(a),1.73+.60*Math.sin(a),f-.09,.155,.17,.25,sill,0,0,Math.PI/2-a);}
   for(let q=0;q<3;q++)bit(masonry,0,.06+q*.09,f-.65+q*.17,1.46-q*.13,.15,.62,0xa7967d);
   for(const side of [-1,1])for(let j=0;j<5;j++)bit(masonry,side*w*.49,.51+j*.45,f-.05,j%2?.46:.28,.18,.11,0x9a8b74);
  }
  const peak=h+Math.min(2.35,w*.272),fall=peak-h,span=w*.5+.32;
  // Roof tiles form separate overlapping corrugated courses as seen from the road.
  const hipped=(landmark||variant%4===0)&&detail;
  if(hipped){bit(hip,0,h-.009,0,w+.59,fall,d+.67,0xffffff);}
  else{
  bit(roofUnder,0,h-.018,0,w+.54,fall,d+.35,sunSide);
  let strips=detail?Math.min(11,Math.max(5,Math.round((d+.68)/.82))):3,rows=detail?6:4;
  const angle=Math.atan2(fall,span);
  for(const side of [-1,1])for(let v=0;v<strips;v++)for(let row=0;row<rows;row++){
   const pos=span*(row+.5)/rows,roofZ=(v+.5)*(d+.68)/strips-(d+.68)*.5;
   const c=tiles[(variant+row*3+v*(variant%2?5:4)+(side>0?1:3))%tiles.length];
   bit(tile,side*pos,peak+.019-fall*pos/span,roofZ,span/(rows*Math.cos(angle))*1.035,1,(d+.68)/strips*1.038,c,0,0,-side*angle);
  }
  }
  bit(ridge,0,peak+.045,0,1,hipped?(d+.67)*.56+.04:d+.71,1,0x925740,0,Math.PI/2,0);
  for(const side of [-1,1]){
   bit(iron,side*span,h-.05,0,.07,.085,d+.65,0x685d4b);
   if(detail)bit(iron,side*(w*.49+.11),h*.49,d*.49,.062,h,.063,0x5b554c);
  }
 }
 return {facade};
}

/**
 * Three original roadside properties with deliberately different silhouettes.
 * Minimum offsets keep new scenery out of the driven ribbon.  The sampled
 * track and terrain collision datum stay untouched.
 */
export const WAYSIDE_SITES=Object.freeze([
 Object.freeze({id:'belvedere',name:'Belvedere del Faro',s:456,lateral:-20.1,bias:.53,range:[-7.15,7.15,-4.55,5.10],target:[0,1.70,.22]}),
 Object.freeze({id:'vineyard',name:'Vigneti della Costa',s:1387,lateral:27.1,bias:.61,range:[-17.2,17.2,-9.55,13.6],target:[1.25,2.40,-6.72]}),
 Object.freeze({id:'chapel',name:'Cappella di San Rocco',s:2057,lateral:-23.1,bias:.82,range:[-6.45,6.45,-5.60,5.75],target:[0,4.47,-1.62]})
]);
export function locateWaysides(track){
 return WAYSIDE_SITES.map(site=>{
  const q=track.sample(site.s),rot=q.yaw+Math.sign(site.lateral)*(Math.PI*.5-site.bias),c=Math.cos(rot),v=Math.sin(rot);
  const x=q.x+Math.cos(q.yaw)*site.lateral,z=q.z-Math.sin(q.yaw)*site.lateral;
  return {...site,x,z,rot,point:(a,b)=>[x+c*a+v*b,z-v*a+c*b],local:(X,Z)=>[c*(X-x)-v*(Z-z),v*(X-x)+c*(Z-z)]};
 });
}
export function buildWaysides(T,group,track,sites,bed,{
  addVine=()=>{},addTree=()=>{}
}={}){
 const prim=new T.BoxGeometry(1,1,1),p0=prim.attributes.position,ij=prim.index.array;
 const cap=new T.CylinderGeometry(.65,1,1,9,1),p1=cap.attributes.position,ik=cap.index.array;
 const walls=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.87,envMapIntensity:.62,side:T.FrontSide});
 applyRoadScan(T,walls,{albedo:'limewash.webp',normal:'plaster-normal.webp',repeat:[3.5,2.5],normalWeight:.34});
 const signs=[];
 const masonry=[0x949081,0xa29a87,0xa9a088,0x877f6e,0x9a8e77,0x99968a,0xb1aa95];
 const pewter=[0x455457,0x485050,0x596261],clay=[0x985d44,0xb17753,0xa4684d,0x8d5d47,0xc08062,0xa87356];
 const chalk=0xbdb29a,wash=0xc1b69b;
 const report={};
 for(let siteIndex=0;siteIndex<sites.length;siteIndex++){
  const site=sites[siteIndex],{point}=site,pos=[],col=[],uv=[],idx=[],cc=new T.Color();
  let seed=0xa0c3e+siteIndex*65403;
  const rng=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  const choose=a=>a[Math.floor(a.length*rng())];
  const ground=(x,z)=>{const [X,Z]=point(x,z);return bed(X,Z)};
  const push=(x,y,z)=>{const [X,Z]=point(x,z);pos.push(X,y,Z);col.push(cc.r,cc.g,cc.b);uv.push(x*.144+y*.065,z*.17+y*.13);};
  const emit=(verts,tris,c)=>{const o=pos.length/3;cc.setHex(c).multiplyScalar(.958+.075*rng());for(const [x,y,z] of verts)push(x,y,z);for(const i of tris)idx.push(o+i);};
  const qu=(a,b,c,d,tint)=>{
   const n=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
   emit([a,b,c,d],n>=0?[0,1,2,0,2,3]:[0,2,1,0,3,2],tint);
  };
  function piece(x,y,z,sx,sy,sz,tint,r=0,bell=false){
   if(!(sx>0&&sy>0&&sz>0))return;
   const o=pos.length/3,base=bell?p1:p0,index=bell?ik:ij,c=Math.cos(r),s=Math.sin(r);
   cc.setHex(tint).multiplyScalar(.942+.105*rng());
   for(let i=0;i<base.count;i++){const a=base.getX(i)*sx,b=base.getZ(i)*sz;push(x+a*c+b*s,y+base.getY(i)*sy,z-a*s+b*c);}
   for(let i=0;i<index.length;i++)idx.push(o+index[i]);
  }
  function beam(x0,y0,z0,x1,y1,z1,wide,depth,tint){
   const nx=x1-x0,ny=y1-y0,nz=z1-z0,yaw=Math.atan2(-nz,nx);
   if(Math.abs(ny)<.025){piece((x0+x1)*.5,(y0+y1)*.5,(z0+z1)*.5,Math.hypot(nx,nz),wide,depth,tint,yaw);return;}
   const end=(x,y,z,k)=>[x+Math.sin(yaw)*depth*k,y,z+Math.cos(yaw)*depth*k];
   const s=[end(x0,y0-wide*.5,z0,-.5),end(x0,y0-wide*.5,z0,.5),end(x0,y0+wide*.5,z0,.5),end(x0,y0+wide*.5,z0,-.5),
     end(x1,y1-wide*.5,z1,-.5),end(x1,y1-wide*.5,z1,.5),end(x1,y1+wide*.5,z1,.5),end(x1,y1+wide*.5,z1,-.5)];
   emit(s,[0,1,2,0,2,3,4,6,5,4,7,6,0,4,5,0,5,1,3,2,6,3,6,7,0,3,7,0,7,4,1,5,6,1,6,2],tint);
  }
  function floor(x0,x1,z0,z1,height,tint,breaks=1.4){
   const rows=Math.ceil((z1-z0)/breaks),cells=Math.ceil((x1-x0)/breaks);
   for(let i=0;i<rows;i++)for(let j=0;j<cells;j++){
    const z=z0+(z1-z0)*i/rows,Z=z0+(z1-z0)*(i+1)/rows,x=x0+(x1-x0)*j/cells,X=x0+(x1-x0)*(j+1)/cells;
    const y=(X,Z)=>typeof height==='function'?height(X,Z):height;
    qu([x,y(x,z),z],[x,y(x,Z),Z],[X,y(X,Z),Z],[X,y(X,z),z],Array.isArray(tint)?choose(tint):tint);
   }
  }
  function stoneLine(x0,z0,x1,z1,courses,w,rowH,datum){
   const len=Math.hypot(x1-x0,z1-z0),dx=(x1-x0)/len,dz=(z1-z0)/len,rot=Math.atan2(-dz,dx);
   const height=(x,z)=>typeof datum==='function'?datum(x,z):datum;
   for(let c=0;c<courses;c++)for(let run=0;run<len-.09;){
    const size=Math.min(len-run,.38+rng()*.69+(c?0:.12)),k=run+size*.5;
    const X=x0+k*dx,Z=z0+k*dz,y=height(X,Z)+c*rowH+rowH*.48;
    piece(X,y+(rng()-.5)*.022,Z,size-.015,rowH*(.94+rng()*.055),w*(.96+.10*rng()),choose(masonry),rot+(rng()-.5)*.036);
    run+=size;
   }
  }
  function roof(x,z,width,depth,y,rise,brown=clay,steps=9){
   const xEdge=width*.5,tip=y+rise;
   for(const side of [-1,1]){
    const sample=(u,v,h=0)=>[x+side*u*xEdge,tip-u*rise+h,z+(v-.5)*depth];
    const rows=3;
    for(let j=0;j<steps;j++)for(let k=0;k<rows;k++){
     const u=k/rows,t=(k+1)/rows,v=j/steps,v2=(j+1)/steps;
     const a=sample(u,v,.027),b=sample(u,v2,.027),c=sample(t,v2,.005),d=sample(t,v,.005);
     qu(a,b,c,d,choose(brown));
     qu(sample(u,v+.016),sample(u,v+.038,.046),sample(t,v+.038,.025),sample(t,v+.016),choose(brown));
    }
   }
   piece(x,tip+.043,z,.16,.11,depth+.04,choose(brown));
   const eave=depth*.50;
   emit([[x-xEdge,y,z-eave],[x+xEdge,y,z-eave],[x,tip,z-eave]],[0,2,1],wash);
   emit([[x-xEdge,y,z+eave],[x+xEdge,y,z+eave],[x,tip,z+eave]],[0,1,2],wash);
  }
  function plaque(x,y,z,w,h,cell){
   const [X,Z]=point(x,z);
   signs.push({x:X,y,z:Z,yaw:site.rot+Math.PI,w,h,cell,id:site.id,name:site.name});
  }
  let elevation;
  if(site.id==='belvedere'){
   elevation=ground(0,-1)+.26;
   const y=elevation,pavement=[0x99927d,0xa69d88,0xa99d83,0x968e7b,0xa39d8a];
   // The existing road turnout remains unobstructed. The first touch of the
   // lookout is a low radial bench; one small arcade frames the ocean instead
   // of filling the entire horizon. Separate stone risers support the terrace.
   const platform=(x,z)=>Math.max(ground(x,z)+.075,y-Math.max(0,z-.7)*.038);
   floor(-6.75,6.83,-4.1,4.22,platform,pavement,1.29);
   for(const [x0,z0,x1,z1] of [[-6.75,-4.1,6.83,-4.1],[6.83,-4.1,6.83,4.22],[6.83,4.22,-6.75,4.22],[-6.75,4.22,-6.75,-4.1]]){
    const dx=x1-x0,dz=z1-z0,len=Math.hypot(dx,dz),n=Math.ceil(len/.69),yaw=Math.atan2(-dz,dx);
    for(let i=0;i<n;i++){
     const x=x0+dx*(i+.5)/n,z=z0+dz*(i+.5)/n,base=ground(x,z)-.15,top=platform(x,z)+.027;
     piece(x,(base+top)*.5,z,len/n+.018,top-base,.22,choose(masonry),yaw);
    }
   }
   for(const side of [-1,1]){
    stoneLine(side*6.77,-1.26,side*6.77,4.27,2,.35,.226,(x,z)=>Math.max(ground(x,z)-.07,y-.115-Math.max(0,z)*.05));
    stoneLine(side*6.78,4.31,side*1.08,4.31,3,.32,.197,(x,z)=>y-.24);
   }
   stoneLine(-1.10,4.31,1.12,4.31,3,.32,.197,()=>y-.24);
   for(const x of [-2.70,-.91,.87,2.64]){
    piece(x,y+.11,.74,.51,.29,.58,0xa19c89);
    piece(x,y+1.44,.74,.31,2.68,.34,0xa6a18d);
    piece(x,y+2.81,.74,.45,.15,.46,chalk);
    piece(x,y+1.40,3.09,.33,2.72,.40,0xaaa48e);
    piece(x,y+2.81,3.09,.47,.15,.51,0xab9e86);
   }
   piece(0,y+2.96,1.95,6.01,.27,3.17,0x675d4e);
   roof(0,1.94,6.79,3.53,y+3.095,.73);
   for(const side of [-1,1]){const x=side*4.35;
    piece(x,y+.37,1.68,2.14,.103,.49,0x6e6252);
    for(const j of [-.81,.81])piece(x+j,y+.16,1.68,.29,.36,.40,0x9b8f7d);
   }
   plaque(0,y+2.934,-.016,2.34,.243,0);
   floor(-1.53,1.48,-4.37,-2.6,(x,z)=>ground(x,z)+.070,[0x938b76,0xa09685,0x9d9582],.64);
   for(let i=0;i<8;i++){const x=-5.8+(i+.51)*1.61;
    piece(x,y-.005,4.29,.047,.79,.048,choose(pewter));
   }
   piece(-.01,y+.37,4.29,12.30,.036,.035,0x596060);
   piece(-.01,y+.12,4.29,12.30,.032,.035,0x555b58);
  }else if(site.id==='vineyard'){
   elevation=ground(0,-7.75)+.105;
   const y=elevation;
   floor(-7.6,7.1,-9.28,-5.72,(x,z)=>ground(x,z)+.055,[0x978a71,0xa2967b,0x8e866e,0x93896f],1.43);
   // An offset agricultural stone shed and wine casks break the long sequences
   // of standardized residential façades. The field gradually climbs behind it.
   const X=1.57,Z=-6.62,w=5.55,d=3.73;
   piece(X,y+.99,Z,w,2.64,d,0xb7a58b);
   stoneLine(X-w*.5,Z-d*.5-.01,X+w*.5,Z-d*.5-.01,3,.21,.24,()=>y-.08);
   roof(X,Z,w+.73,d+.52,y+2.39,1.08,[0xa16b52,0xa56e52,0x90634e,0xb88260],7);
   piece(X-.48,y+1.05,Z-d*.5-.12,1.72,2.10,.14,0x5a5b4c);
   for(const xx of [-.72,-.48,-.24,0,.24,.48,.72])piece(X-.48+xx,y+1.06,Z-d*.5-.20,.027,1.93,.033,0x736a54);
   for(const h of [.51,1.65])piece(X-.48,y+h,Z-d*.5-.23,1.55,.055,.041,0x514d43);
   piece(X+1.62,y+1.63,Z-d*.5-.047,.57,.59,.16,0x434d4b);
   piece(X+1.62,y+1.33,Z-d*.5-.099,.82,.13,.26,chalk);
   for(const [x,z,r] of [[-2.44,-7.77,.35],[-3.23,-7.4,.41],[-2.94,-6.88,.32]]){
    const yy=ground(x,z);
    piece(x,yy+.40,z,r,.80,r,0x88705a,0,true);
    for(const dh of [.16,.40,.65])piece(x,yy+dh,z,r*(dh===.40?1.0:.88),.038,r*(dh===.40?1.0:.88),0x5b5750,0,true);
   }
   plaque(X,y+2.19,Z-d*.5-.19,2.55,.26,1);
   // Slightly different yields, row spacing and course lines to break perfect
   // repetition. Retaining masonry climbs the slope without changing height-field.
   for(let k=0;k<4;k++){
    const ze=-2.15+k*3.66,g=(x,z)=>ground(x,z)-.025;
    const drift=.30*Math.sin(k*1.7);
    stoneLine(-15,ze-.92+drift,15,ze+.96+drift,k===0?2:1,.39,.265,g);
    const up=.74+.08*rng();
    for(let i=0;i<18;i++){
     const x=-15.0+i*1.74,z=ze+(.062*x)+drift+(.11+rng()*.19);
     const [a,b]=point(x,z),h=ground(x,z),scale=.72+rng()*.26;
     addVine(a,h+.117,b,.96*scale,scale*(1.0+.2*rng()),1.59*scale,site.rot+Math.PI*.5,(i+2*k)%5);
    }
    const posts=[-15,-9.0,-3.3,2.6,8.3,14.6];
    posts.forEach((x,i)=>{
      const zz=ze+.062*x+drift,h=ground(x,zz);
      piece(x,h+.68,zz,.117,1.39,.10,0x7c6b57,(rng()-.5)*.12);
      if(i)for(const yy of [up,.47]){
       const p=posts[i-1],zp=ze+.062*p+drift;beam(p,ground(p,zp)+yy,zp,x,h+yy,zz,.013,.014,0x645d50);
      }
    });
   }
  }else{
   elevation=ground(0,-1.0)+.15;
   const y=elevation,w=4.82,d=5.81,h=3.46,f=-d*.5;
   // Modest wayside chapel. The bell hangs in a real open silhouette over the
   // door; cypresses sit behind it and never fill that silhouette.
   floor(-4.66,4.72,-4.17,3.71,(x,z)=>ground(x,z)+.083,[0xaea48e,0xa09883,0xb2a894,0x9c907b],1.28);
   piece(0,y+.29,0,w+.42,.62,d+.33,0x8d8270);
   piece(0,y+h/2,0,w,h,d,0xcabd9e);
   roof(0,0,w+.45,d+.67,y+h,1.03,[0xa86d53,0x94624a,0xac795a,0xbc8267],8);
   for(const side of [-1,1]){
    stoneLine(side*w*.50,-d*.49,side*w*.50,d*.49,2,.29,.225,()=>y+.18);
    for(let j=0;j<4;j++)piece(side*(w*.49-.032),y+.48+j*.46,f-.053,.36+(j&1)*.15,.37,.21,choose(masonry));
   }
   // Stone arch, faded cypress door and plaster ornament.
   piece(0,y+1.071,f-.079,1.44,2.131,.152,0x6a6250);
   piece(0,y+1.031,f-.161,1.27,1.991,.15,0x56594b);
   for(const j of [-.484,-.241,0,.238,.489])piece(j,y+1.025,f-.247,.024,1.91,.022,0x736958);
   for(const j of [.61,1.55])piece(0,y+j,f-.265,1.14,.050,.026,0x514d43);
   for(let j=0;j<9;j++){
    const a=Math.PI*j/8,x=.735*Math.cos(a),b=.62*Math.sin(a);
    piece(x,y+1.92+b,f-.124,.219,.213,.256,choose(masonry),0);
   }
   for(let j=0;j<4;j++){
    const z=f-.32-j*.195,top=y-.02-j*.058,lo=ground(0,z)-.06;
    piece(0,(top+lo)*.5,z,2.12+.13*j,top-lo,.31,choose(masonry));
   }
   const bz=f+.27,base=y+h+.025;
   piece(0,base+.11,bz,1.32,.28,.54,0x9e967e);
   for(const sign of [-1,1])piece(sign*.506,base+.78,bz,.278,1.29,.55,0xbab19b);
   piece(0,base+1.41,bz,1.32,.19,.56,0xaa9f88);
   roof(0,bz,1.66,.78,base+1.51,.31,[0x9a6e5a,0x875f4e],4);
   piece(0,base+1.31,bz,.89,.050,.058,0x554f44);
   piece(0,base+.82,bz,.305,.47,.305,0x66594a,0,true);
   piece(0,base+.526,bz,.079,.20,.079,0x584e42,0,true);
   piece(-.45,y+2.92,f-.052,.34,.44,.115,0xaf9f83);
   plaque(.62,y+2.89,f-.126,1.29,.25,2);
   for(const [x,z,ht] of [[-4.36,.81,7.1],[3.87,1.44,7.6],[1.92,4.40,6.25]]){
    const [a,b]=point(x,z);addTree(a,ground(x,z),b,ht,site.rot);
   }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(col,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(idx);geometry.computeVertexNormals();geometry.computeBoundingSphere();geometry.computeBoundingBox();
  const model=new T.Mesh(geometry,walls);
  model.name='Wayside · '+site.name;model.castShadow=true;model.receiveShadow=true;
  model.userData.wayside=site.id;group.add(model);
  const [a,h,b]=site.target, [px,pz]=point(a,b);
  report[site.id]={mesh:model,name:site.name,s:site.s,lateral:site.lateral,target:[px,elevation+h,pz],tris:idx.length/3};
 }
 cap.dispose();prim.dispose();
 // One small original sign atlas. DOM is optional for Node and the startup
 // image: the whole structure is still a complete ordinary Three mesh.
 const text=['BELVEDERE DEL FARO','VIGNETI DELLA COSTA','S. ROCCO'];
 const can=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(384,384):
  typeof document!=='undefined'&&typeof document.createElement==='function'?document.createElement('canvas'):null;
 if(can){
  can.width=384;can.height=384;const ctx=can.getContext('2d');
  if(ctx){
   for(let i=0;i<3;i++){
    const y=i*128;ctx.fillStyle=['#425959','#526052','#695c4e'][i];ctx.fillRect(0,y,384,128);
    ctx.strokeStyle='#d0bea1';ctx.lineWidth=4;ctx.strokeRect(7,y+7,370,114);
    ctx.fillStyle='#dfcfac';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold 27px Georgia, serif';ctx.fillText(text[i],192,y+56);
    ctx.font='16px Georgia, serif';ctx.fillText(i===1?'TERRE DEL LEVANTE':i===0?'COSTA DELLE GINESTRE':'CAPPELLA DEL 1879',192,y+91);
   }
   const tex=new T.CanvasTexture(can);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
   const signMat=new T.MeshStandardMaterial({color:0xffffff,map:tex,roughness:.74});
   for(const s of signs){
    const geom=new T.PlaneGeometry(s.w,s.h),a=geom.attributes.uv;
    for(let k=0;k<a.count;k++)a.setY(k,1-(s.cell+(1-a.getY(k))*.954+.023)/3);
    const board=new T.Mesh(geom,signMat);board.name=s.name+' / original enamel plaque';board.position.set(s.x,s.y,s.z);board.rotation.y=s.yaw;board.receiveShadow=true;group.add(board);report[s.id].plaque=board;
   }
  }
 }
 return report;
}
