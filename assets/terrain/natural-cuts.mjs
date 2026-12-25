// Weathered geology follows an existing surface, with its own discontinuous exposure,
// toes and watershed crests. Never used by the road or by vehicle physics.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,n)=>{const t=clamp((n-a)/(b-a));return t*t*(3-2*t)};
const lerp=(a,b,t)=>a+(b-a)*t;
export function seeded95(seed){let s=seed|0;return()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return(s>>>0)/4294967296;}}
function wireNoise(v,seed){const i=Math.floor(v),u=v-i;function h(i){let k=Math.imul((i+seed)|0,1597334673);k=Math.imul(k^(k>>>15),2246822519);return((k^(k>>>13))>>>0)/4294967295;}return lerp(h(i),h(i+1),u*u*(3-2*u));}
export function cutProfile(k,t){
 // Six stretches are NOT one height function shifted along the track. One opens
 // over a flood chute; one has slanting, interleaved steep buttresses; another
 // disintegrates in scrub. Variable spacings and overlapping shoulders are intentional.
 const forms=bankProfiles[k];
 let h=0,shoulder=0;for(const [c,w,pk]of forms){const a=(t-c)/w,sh=clamp(1-Math.abs(a));h=Math.max(h,pk*sh**(a<0?.62:1.48));shoulder+=pk*Math.exp(-a*a*1.15);}
 const low=wireNoise(t*8.1,432+k*73),spur=wireNoise(t*33.4,4238+k*61),edge=smooth(0,.068,t)*smooth(0,.083,1-t);
 return clamp((h*.69+Math.min(1.27,shoulder)*.31)*(.77+.34*low+.16*spur)*edge);
}
const bankProfiles=[
 [[.15,.26,.38],[.38,.15,.62],[.68,.25,1.10],[.87,.07,.49]],
 [[.08,.26,.27],[.24,.17,.47],[.44,.205,.94],[.55,.087,.61],[.74,.16,1.07],[.93,.22,.69]],
 [[.04,.19,.51],[.26,.21,.96],[.445,.10,.57],[.78,.29,1.07],[.91,.10,.84]],
 [[.09,.19,.53],[.39,.22,1.08],[.55,.14,.79],[.86,.21,.82]],
 [[.13,.16,.55],[.47,.29,1.11],[.64,.096,.81],[.84,.17,.51]],
 [[.12,.20,.77],[.395,.18,.49],[.61,.27,1.04],[.92,.13,.40]]];
// Discrete rockfall chutes. Their dip and width shorten upslope; they interrupt the
// crest rather than embossing a perfectly straight crown with a darker texture.
function chuteShape(idx,t,u,bay){
 const base=bay?[[.218,.027,-.069],[.36,.048,.064],[.687,.037,-.088],[.84,.018,.023]]:[[.224,.048,.119],[.545,.079,-.103],[.806,.043,.056]];
 let depth=0,toe=0;
 for(let k=0;k<base.length;k++){
  const [along,w,skew]=base[k],shift=.092*(wireNoise(idx*.91+k*1.07,139)-.52),branch=.032*Math.sin(3.7*u+k+.57*idx);
  const axis=along+shift+skew*(u-.39)+branch,width=w*(1.47-.76*u);
  const a=(t-axis)/width,core=Math.exp(-1.45*a*a);
  depth=Math.max(depth,core*(.71+.29*wireNoise(3.8*u+k,289+idx)));
  toe=Math.max(toe,Math.exp(-.56*a*a)*(1-core*.54));
 }
 return [depth,toe];
}
function ribbon(T,parent,mat,{id,track,groundY,datum,idx,S,side,len,peak,nearbase}) {
 const bay=id==='bayin',fine=bay&&!track.quickArt,N=Math.ceil(len/(bay&&!fine?2.48:1.56));
 const pos=[],uv=[],col=[],overlap=[],faces=[],foot=[],tops=[],cross=[],crossV=[],vx=new T.Color();
 let set=bay?[[0,0],[.14,.03],[.22,.10],[.26,.23],[.34,.35],[.366,.47],[.435,.55],[.465,.69],[.529,.79],[.6,.95],[.70,.82],[.83,.47],[1,0]]:[[0,0],[.15,.07],[.25,.25],[.32,.41],[.45,.75],[.52,.77],[.64,.92],[.81,.43],[1,0]];
 if(fine)set=set.flatMap(([u,h],k)=>{
   const next=set[k+1];
   return next&&u>.13&&u<.75?[[u,h],[.5*(u+next[0]),.5*(h+next[1])]]:[[u,h]];
 });
 const M=set.length;
 for(let i=0;i<=N;i++) {
  const t=i/N,p=track.sample(S+(t-.5)*len),at=S+(t-.5)*len,g=wireNoise(t*3.8,231+idx*83),b=wireNoise(t*11.62,49+idx*71),g2=wireNoise(t*7.1,665+idx*47),roof=cutProfile(idx%6,t),env=smooth(0,.10,t)*smooth(0,.11,1-t);
  const d0=nearbase+(bay?.9:1.9)*g+(bay?3.0:3.4)*g2+(bay?2.2:2.6)*(1-roof);
  const W=(bay?18.4:9.0)+(bay?17.5:6.8)*g+(bay?11:4.2)*roof,height=peak*roof;
  // Real upland (M=12) as backstop; fall all the way inside existing terrain at either seam.
  const toWorld=d=>[p.x+Math.cos(p.yaw)*d*side,p.z-Math.sin(p.yaw)*d*side];
  const front=groundY(...toWorld(d0));const butt=wireNoise(t*9.4-.8*g,515+idx*57),spill=wireNoise(t*21.8,489+idx*91);
  let top=-Infinity,toe;
  for(let j=0;j<M;j++){
   const [t0,h0]=set[j],belt=Math.sin(Math.PI*t0);
   const jNoise=fine?wireNoise(t*17.1+9.8*t0+g*.42,163+idx*41)-.5:
    wireNoise(t*17.1+g*.42,163+idx*41+j*7)-.5;
   const [ravine,fall]=chuteShape(idx,t,t0,bay);
   let u=clamp(t0+belt*((butt-.53)*.084+jNoise*.087+ravine*(bay?.123:.104)));
   let d=d0+u*W,atXZ=toWorld(d);
   // On extremely tight hairpins any outer point can project back near another
   // piece of road. Blend its uplift away, then skip whole intersecting cells.
   const safe=datum.near(...atXZ).d-track.width,valid=safe>2.52;
   const base=groundY(...atXZ);
   const crease=(j>1&&j<M-2?height*belt*(.043*Math.sin(j*2.6+idx)+.090*jNoise+.103*(butt-.49)):0);
   // The outward half has a broken, slanting soil cap, not an open scan with a
   // straight rectangular top. Geometric tabs buried at front, far edge and ends.
   // Never float artificial banks across open canyon floors: clamp both end heights.
   const rockUplift=bay?h0*height+(base-front)*(.26+.54*t0):h0*height;
   let raised=lerp(base,(bay?lerp(front,base,t0):base)+(rockUplift+crease)*smooth(2.50,6.40,safe),env);
   // The south-east bank climbs out of the tributary north of the corkscrew.
   // Separate two major spurs with a wash and keep their toes in the survey.
   if(bay){
    // The continuous hillside has two families of exposed rock. Thick ribs
    // survive between oblique wash grooves, whereas thin beds recede. Pitch
    // varies per exposure and the cap retreats naturally into the pasture.
    const dip=.037*Math.sin(idx*1.77)+.14*(butt-.5);
    const strike=t0+dip*(t-.5);
    const bankMask=env*smooth(2.52,6.4,safe);
    const lamina=Math.exp(-(((strike-.46)/.085)**2))-.56*Math.exp(-(((strike-.64)/.086)**2));
    raised+=height*bankMask*(.13*lamina-.10*ravine*belt+.13*(spill-.5)*belt);
    if(idx===1){
     const wash=Math.exp(-(((t-.53+.11*(t0-.51))/.108)**2));
     const fork=Math.exp(-(((t-.22-.14*(t0-.32))/.045)**2));
     const first=Math.exp(-(((t-.314)/.145)**2));
     const second=Math.exp(-(((t-.77)/.110)**2));
     const shoulder=clamp(h0+belt*(.16*jNoise+.15*(butt-.5)));
     const rise=Math.min(15.3,Math.max(0,p.y-front)*.34+5.1*roof+5.7*first+4.2*second);
     const lowerFace=front+rise*shoulder+crease;
     const ridgeMask=bankMask*smooth(.018,.26,roof);
     raised=lerp(raised,Math.max(raised,lowerFace),ridgeMask);
     raised=lerp(raised,base,clamp((.79*wash+.86*fork+.25*ravine)*env)*smooth(.14,.61,t0));
    }
   }
   const relief=Math.max(0,raised-base),flank=smooth(.13,.40,t0)*(1-smooth(.74,.96,t0)),
    notched=raised-relief*(bay?.36:.32)*ravine*flank
      +env*smooth(3,6.4,safe)*(bay?1.16:.51)*fall*smooth(.035,.18,t0)*(1-smooth(.30,.44,t0));
   const y=j===0||j===M-1?base-(bay?1.07:.56):notched-(bay?.64:.39)-(1-env)*.59;
   pos.push(atXZ[0],y,atXZ[1]);uv.push((at+.27*d+8.1*g)*.137, y*.194+.19*t0+(g-.49)*.29);cross.push(valid);crossV.push(j===0||j===M-1?Math.min(base-y,10):null);top=Math.max(top,y);
   if(id==='akina')overlap.push(y-base);
   if(j===0)toe=y;let shade=.88+.16*spill+.05*jNoise;
   // A persistent dark cleft marks the face, but fallen fans at its toe are lighter.
   let dark=clamp(1.0-.15*(j%4===2)-.23*clamp(-jNoise*1.8)-.13*(1-butt)-.16*ravine*flank+.039*fall*(1-flank));
   // Natural fractures catch shadow even without additional shadow-map draw calls.
   const grass=j>=M-3?smooth(.39,.77,.70*g+.30*b)*smooth(.65,.92,t0):0;
   let rr=(bay?.43:.29),gg=(bay?.371:.30),bb=(bay?.315:.237);
   if(!bay){rr=lerp(rr,.15,.78*butt);gg=lerp(gg,.24,.78*butt);bb=lerp(bb,.135,.78*butt);}
   else{ // A calcareous bench, charcoal shale and ferruginous seam have different
    // mineral tints. Modulate rock only, with lithology following elevation/dip.
    const ledge=wireNoise(t*5.6+u*.7,235+idx*71),shale=smooth(.24,.71,.42*ledge+.34*butt+.24*spill),iron=smooth(.61,.82,.67*spill+.33*b)*(1-.52*shale);
    const shaleBand=smooth(.39,.78,shale+.26*Math.sin(t0*5.8+idx*.49+t*1.28));
    rr=lerp(lerp(.241,.091,shaleBand),.252,iron*.69);
    gg=lerp(lerp(.211,.091,shaleBand),.173,iron*.69);
    bb=lerp(lerp(.174,.081,shaleBand),.103,iron*.69);
   }
   vx.setRGB(lerp(rr,bay?.165:.125,grass)*shade*dark,lerp(gg,bay?.23:.16,grass)*shade*dark,lerp(bb,bay?.088:.105,grass)*shade*dark);
   if(bay&&groundY.vertexAt){
    const v=groundY.vertexAt(...atXZ);
    const turfToe=(1-smooth(.09,1.76,y-base))*Math.max(1-smooth(.10,.41,t0),smooth(.74,.97,t0));
    vx.r=lerp(vx.r,v.r,.86*turfToe);
    vx.g=lerp(vx.g,v.g,.86*turfToe);
    vx.b=lerp(vx.b,v.b,.86*turfToe);
   }
   col.push(vx.r,vx.g,vx.b);
   if(i&&j){const v=i*M+j,a=v-M-1,b=v-M,c=v-1;if(cross[v]&&cross[a]&&cross[b]&&cross[c]){if(side<0)faces.push(a,v,b,a,c,v);else faces.push(a,b,v,a,v,c);}}
  }
  foot.push(toe);tops.push(top);
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setAttribute('color',new T.Float32BufferAttribute(col,3));if(overlap.length)geo.setAttribute('bankOverlap',new T.Float32BufferAttribute(overlap,1));geo.setIndex(faces);geo.computeVertexNormals();geo.computeBoundingSphere();const m=new T.Mesh(geo,mat);m.receiveShadow=true;m.name=id+' terrain-embedded '+(bay?'canyon bed ':'andesite spine ')+idx;
 // At our winding a flat ribbon faces up. Reversed winding creates false sky-lit
 // strata and makes two-sided PBR/stochastic shadows appear like a flat banner.
 const nx=geo.attributes.normal;let down=0;for(let i=0;i<pos.length/3;i++)down+=nx.getY(i);if(down<0){let a=geo.index.array;for(let i=0;i<a.length;i+=3){let k=a[i+1];a[i+1]=a[i+2];a[i+2]=k;}geo.computeVertexNormals();}
 if(id==='akina'){
  // Match both lighting and ground pigmentation as the bedrock emerges.
  // The photographic texture takes over above the weathered soil line.
  const colors=geo.attributes.color,normal=geo.attributes.normal,baseInfo={};
  for(let i=0;i<overlap.length;i++){
   if(overlap[i]>=1.62)continue;
   const x=pos[i*3],z=pos[i*3+2],weight=1-smooth(.22,1.62,overlap[i]);
   const dx=groundY(x+.65,z)-groundY(x-.65,z),dz=groundY(x,z+.65)-groundY(x,z-.65);
   const l=Math.hypot(dx,1.30,dz);
   vx.setRGB(lerp(normal.getX(i),-dx/l,weight),lerp(normal.getY(i),1.30/l,weight),lerp(normal.getZ(i),-dz/l,weight));
   const len=Math.hypot(vx.r,vx.g,vx.b)||1;normal.setXYZ(i,vx.r/len,vx.g/len,vx.b/len);
   if(groundY.vertexAt){
    groundY.vertexAt(x,z,baseInfo);
    colors.setXYZ(i,lerp(colors.getX(i),baseInfo.r,weight),lerp(colors.getY(i),baseInfo.g,weight),lerp(colors.getZ(i),baseInfo.b,weight));
   }
  }
 }
 m.userData.rock96={idx,side,id,N,M,tops,foot,minLip:Math.min(...crossV.filter(v=>v!==null)),laneBuffer:2.52};parent.add(m);return m;
}
export function makeNaturalBank(T,parent,mat,config){return ribbon(T,parent,mat,config);}

// Both surfaces remain lit normally. Coverage tapers only where the raised
// andesite lies close to the base terrain, revealing its grass and soil.
export function featherBankToe(material){
 material.alphaToCoverage=true;
 material.customProgramCacheKey=()=> 'andesite-toe-coverage';
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
  attribute float bankOverlap;
  varying float stoneOverlap;`).replace('#include <begin_vertex>',`#include <begin_vertex>
  stoneOverlap=bankOverlap;`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
  varying float stoneOverlap;`).replace('#include <color_fragment>',`#include <color_fragment>
  // Depth already rejects buried rock. A broader, monotonic ramp
  // keeps overlapping toe triangles out of the visible coverage band.
  float toeCoverage=smoothstep(.20,1.48,stoneOverlap);
  if(toeCoverage<.012)discard;
  diffuseColor.a*=toeCoverage;`);
 };
}
