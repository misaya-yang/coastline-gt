import {ginestreSeaMaterial} from '../../assets/terrain/ginestre-sea.mjs';
import {bakeGroundCover} from '../render/ground-cover.mjs';
import {makeGinestreCape,paintGinestreCapes,colourCoastGround,dressGinestre,isCoastalPlantingParcel} from '../../assets/terrain/ginestre-districts.mjs';
import {regionalTerrain} from '../../assets/terrain/regional-landscape.mjs';
import {createFoliage} from './foliage.mjs';
import {buildFacadeKit,buildWaysides,locateWaysides} from './architecture.mjs';
import {applyScannedGround,placeCoastMeshes,canLoadCoastal} from '../../assets/terrain/coastal-scans.mjs';
import {refineCoastalCrowns,placeTornantiMaquis,placeGinestrePineGroves} from '../../assets/terrain/ginestre-verge.mjs';
/* Costa di Levante • an original, deterministic Ligurian coastal landscape.
   Uses the actual circuit datum; no billboards for hills/buildings/vegetation.
   World units = metres. Sea coast faces west. Scanned materials use local, optional derivatives. */
const clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const sm=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const TAU=2*Math.PI, SEA=-17;
function random(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
const rndTable=new Float32Array(16384),seeded=random(3827);for(let i=0;i<rndTable.length;i++)rndTable[i]=seeded();
function n2(x,y){const ix=Math.floor(x),iy=Math.floor(y);let a=x-ix,b=y-iy;a=a*a*(3-2*a);b=b*b*(3-2*b);const k=((ix&127)+((iy&127)<<7));const t=rndTable;return lerp(lerp(t[k],t[((ix+1)&127)+((iy&127)<<7)],a),lerp(t[(ix&127)+(((iy+1)&127)<<7)],t[((ix+1)&127)+(((iy+1)&127)<<7)],a),b);}
function fb(x,z){return .54*n2(x,z)+.27*n2(x*1.92+z*.38+15,z*1.94-x*.33-6)+.13*n2(x*4.12-z*.32-27,z*4.02+x*.36+9)+.06*n2(x*8.04+39,z*8.08-81);}
const sol=[-.797,.119,-.592];
function skyMap(T){
  const w=768,h=384,buf=new Uint16Array(w*h*4);const hf=T.DataUtils.toHalfFloat;
  const a=new Float64Array(w),b=new Float64Array(w);for(let i=0;i<w;i++){const theta=((i+.5)/w-.5)*TAU;a[i]=Math.cos(theta);b[i]=Math.sin(theta);}
  for(let j=0;j<h;j++){
    const lat=((j+.5)/h-.5)*Math.PI,dy=Math.sin(lat),d=Math.cos(lat),ey=Math.max(0,dy);
    for(let i=0;i<w;i++){
      const dx=a[i]*d,dz=b[i]*d,dot=Math.min(1,dx*sol[0]+dy*sol[1]+dz*sol[2]);const face=Math.max(0,dot),warm=Math.pow(face,6),haze=Math.exp(-ey*4.5),up=sm(-.025,.88,dy);
      let r=lerp(.68,.095,up),g=lerp(.67,.198,up),bl=lerp(.70,.38,up);
      r+=warm*haze*.55;g+=warm*haze*.095;bl-=warm*haze*.32;
      if(dy>=.002){
        const coverage=sm(.002,.051,dy),ux=dx/(dy+.115),uz=dz/(dy+.115);
        const nx=ux*1.4-2.1,nz=uz*1.5+10.5;
        const field=fb(nx,nz)*.69+fb(nx*2.0+1.2,nz*2.6-7.1)*.31;
        const cloud=sm(.485,.67,field)*coverage*(1-.34*sm(.45,1,dy));
        const rim=(1-sm(.5,.62,field))*warm;
        r=lerp(r,.52+.31*warm+.40*rim,cloud*.75);g=lerp(g,.57+.15*warm+.24*rim,cloud*.75);bl=lerp(bl,.62+.1*rim,cloud*.75);
        // Very high striated cirrus above the layered marine cloud bank.
        const cir=sm(.51,.70,fb(dx/(dy+.24)*2.4+21,dz/(dy+.24)*10.8+2.1))*sm(.12,.65,dy)*.17;
        r+=cir*.52;g+=cir*.45;bl+=cir*.40;
        const aureole=Math.pow(face,91),bloom=Math.pow(face,1100),disk=sm(.999914,.999979,dot);
        r+=.66*aureole+1.08*bloom+13*disk;g+=.31*aureole+.68*bloom+9*disk;bl+=.11*aureole+.23*bloom+4*disk;
      }else{const ground=sm(.002,-.45,dy);r=lerp(r,.105,ground);g=lerp(g,.12,ground);bl=lerp(bl,.115,ground);}
      const k=(j*w+i)*4;buf[k]=hf(Math.max(0,r));buf[k+1]=hf(Math.max(0,g));buf[k+2]=hf(Math.max(0,bl));buf[k+3]=0x3c00;
    }
  }
  const tex=new T.DataTexture(buf,w,h,T.RGBAFormat,T.HalfFloatType);tex.name='Marine light • original floating-point cloud panorama';tex.mapping=T.EquirectangularReflectionMapping;tex.colorSpace=T.LinearSRGBColorSpace;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearFilter;tex.needsUpdate=true;return tex;
}
function roadDatum(track){
  const N=Math.max(180,Math.ceil(track.length/5)),pts=Array.from({length:N+1},(_,i)=>track.sample(track.length*i/N));
  const cells=new Map(),cs=32;const key=(i,j)=>i+j*65536;
  for(let i=0;i<N;i++){const a=pts[i],b=pts[i+1],cx=Math.floor((a.x+b.x)/2/cs),cz=Math.floor((a.z+b.z)/2/cs);for(let h=-3;h<=3;h++)for(let k=-3;k<=3;k++){const id=key(cx+h,cz+k);if(!cells.has(id))cells.set(id,[]);cells.get(id).push(i);}}
  function near(x,z){let dist=Infinity,y=0;let set=cells.get(key(Math.floor(x/cs),Math.floor(z/cs)));if(!set)return {d:140,y:0};
    for(const i of set){const a=pts[i],b=pts[i+1],dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)),v=x-a.x-dx*t,u=z-a.z-dz*t,r=u*u+v*v;if(r<dist){dist=r;y=lerp(a.y,b.y,t);}}return {d:Math.sqrt(dist),y};}
  function gradeGrand(x,z,base,nearest,width) {
    const innermost=width+7,outermost=77;
    if(nearest.d>=outermost)return base;
    const candidates=cells.get(key(Math.floor(x/cs),Math.floor(z/cs)));
    if(!candidates)return base;
    let cut=0,fill=0;
    for(const i of candidates){
      const a=pts[i],b=pts[i+1],dx=b.x-a.x,dz=b.z-a.z;
      const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1));
      const xx=x-a.x-dx*t,zz=z-a.z-dz*t,d2=xx*xx+zz*zz;
      if(d2>=outermost*outermost)continue;
      const influence=1-sm(innermost,outermost,Math.sqrt(d2));
      const bank=(lerp(a.y,b.y,t)-.745-base)*influence;
      cut=Math.min(cut,bank);
      fill=Math.max(fill,bank);
    }
    const closest=lerp(nearest.y-.745,base,sm(innermost,outermost,nearest.d));
    // Smoothly join the cut from each overlapping road segment. Selecting
    // only one elevation on a Voronoi boundary makes an artificial sawtooth
    // ridge where Grand climbs past a lower hairpin.
    return lerp(closest,base+cut+fill,sm(innermost,innermost+11,nearest.d));
  }
  return {near,pts,gradeGrand};
}
export function createTerrain(T,scene,track,{photographicSky=false,quickArt=!!track.quickArt,low=false,weather='clear',coastArt=null,sunDirection=null}={}){
  if(track.circuitId&&track.circuitId!=='ginestre')return regionalTerrain(T,scene,track,roadDatum(track),{low,weather,sunDirection});
  const sunlight=sunDirection??(photographicSky?[-.797,.081,-.592]:sol);
  const group=new T.Group();group.name='Costa di Levante • landscape';scene.add(group);
  const grand=track.layout==='grand';
  const northFieldCover=grand?coastArt?.paintGinestreNorthFields?.(T):null;
  const random01=random(0xCEDAB),rr=(lo,hi)=>lerp(lo,hi,random01());
  const datum=roadDatum(track),roadWidth=track.width||6.2;
  const roadcuts=coastArt?.ginestreRoadcuts?.(track);
  const flyschShape=coastArt?.ginestreFlysch,rockProfile={};
  const shapeInland=grand?coastArt?.ginestreInlandRelief?.(track):null;
  const valley=coastArt?.serraValley?.(track);
  const bounds=datum.pts.reduce((o,p)=>[Math.min(o[0],p.x),Math.max(o[1],p.x),Math.min(o[2],p.z),Math.max(o[3],p.z)],[1e6,-1e6,1e6,-1e6]);
  const westXs=[],westYs=[],minZ=-1350,shoreStep=4;let last=-220,lastY=11;
  // The northern peninsula and the start of the coast follow the western road arm.
  for(let k=0;k<=750;k++){const z=minZ+shoreStep*k;let west=Infinity,westY=lastY;
    for(let i=1;i<datum.pts.length;i++){const a=datum.pts[i-1],b=datum.pts[i];if((a.z<=z&&b.z>z)||(b.z<=z&&a.z>z)){const f=(z-a.z)/(b.z-a.z),xx=lerp(a.x,b.x,f);if(xx<west){west=xx;westY=lerp(a.y,b.y,f);}}}
    if(Number.isFinite(west))last=Math.min(west,-183);else if(z<bounds[2])last=-219;lastY=westY;westXs.push(last);westYs.push(lastY);}
  const smoothX=[];for(let i=0;i<westXs.length;i++){let avg=0,w=0;for(let j=-5;j<=5;j++){const v=6-Math.abs(j);w+=v;avg+=v*westXs[clamp(i+j,0,westXs.length-1)];}smoothX.push(avg/w);}
  function shoreDatum(z){const k=clamp((z-minZ)/shoreStep,0,smoothX.length-1.001),idx=Math.floor(k);return {x:lerp(smoothX[idx],smoothX[idx+1],k-idx),y:lerp(westYs[idx],westYs[idx+1],k-idx)};}
  const bell=(v,w)=>Math.exp(-v*v/(w*w));
  function coast(z){const k=clamp((z-minZ)/shoreStep,0,smoothX.length-1.001),idx=Math.floor(k);
    const p=lerp(smoothX[idx],smoothX[idx+1],k-idx);
    const prom=12+10*Math.cos((z+132)*.015)+37*bell(z-85,56)+60*bell(z-357,43)+46*bell(z+260,41);
    const distant=z>454?114*sm(454,970,z)*(.30+.70*Math.sin(z*.009+1.4)):z<-427?79*sm(-427,-1030,z)*Math.sin(z*.006):0;
    return p-17-prom+distant+4*Math.sin(z*.0763)+1.6*Math.sin(z*.165);}
  function raw(x,z,c){const edge=x-c,swirl=fb(x*.017+36,z*.017-41),noise=swirl-.5;
    // Layered rock shelf; the waterline is roughly 16–23m west of the lip.
    let bank=9.0+14*fb(x*.006,z*.006)+4*Math.sin(z*.017+swirl*1.9);
    const foothill=sm(-140,430,x)*(18+69*fb(x*.0042+9,z*.0042-8));
    const ridges=sm(140,880,x)*(.45+.55*Math.pow(1-Math.abs(2*fb(x*.0048,z*.0048)-1),1.6))*110;
    const reach=sm(430,1250,Math.abs(z-30));
    bank+=foothill+ridges+reach*(15+57*swirl)+2.8*noise;
    if(x<-115&&z>bounds[2]-85&&z<bounds[3]+80){const wx=shoreDatum(z),west=wx.x-x;
      // The cliff crest must not be a wall between the camera and the ocean on the coastal straight.
      const coastGrad=wx.y-.56-.064*Math.max(0,west)+.72*noise;
      const weight=sm(-10,7,west)*sm(bounds[2]-80,bounds[2]+20,z)*(1-sm(bounds[3]-22,bounds[3]+75,z));bank=lerp(bank,Math.min(bank,coastGrad),weight);}

    if(edge>9)return bank+noise*(1+sm(-120,455,x)*7);
    const top=sm(-23,3,edge+noise*4.3);
    return lerp(-22.7-12*sm(-23,-75,edge),bank,top)+noise*2.25;
  }
  function ground(x,z,info,rockMask,index){
    const hit=info||datum.near(x,z),d=hit.d;
    // The longer loop's steeper shoulders need room for interpolated ground
    // triangles. Taper the extra clearance away before grading the banks.
    const clearance=grand ? .09*(1-sm(roadWidth+.65,roadWidth+6.95,d)) : 0;
    const berm=hit.y-.36-.055*clamp(d-roadWidth,0,7)-clearance;
    if(d<=roadWidth+7)return berm;
    const rough=raw(x,z,coast(z));
    const local=roadcuts?.shape(x,z,rough,d)??rough;
    const base=(coastArt?.surveyedGinestreUplands?.(x,z,local,d)??local)+(coastArt?.ginestreErosion?.(x,z,d,roadWidth)??0);
    const rock=flyschShape?.(x,z,base,d,roadWidth,rockProfile);
    const surface=base+(rock?.height??0);
    if(rockMask&&rock){
      rockMask[index]=rock.exposure;
      rockMask[index+1]=rock.scree;
      rockMask[index+2]=rock.sandstone;
    }
    // Grade the valley first, then cut the exposed divide. Applying this
    // before the road's fill envelope smooths away entire upland gullies.
    let bank;
    if(grand){
      const graded=datum.gradeGrand(x,z,surface,hit,roadWidth);
      const shaped=shapeInland?.(x,z,graded,d)??graded;
      bank=coastArt?.shapeGinestreNorthFields?.(x,z,shaped,d)??shaped;
    }else bank=d>72?surface:lerp(berm,surface,sm(roadWidth+7,67,d));
    const exposed=coastArt?.weatherGinestreDivide?.(x,z,bank,d,valley)??bank;
    return coastArt?.shapePonente?.(x,z,exposed,d,roadWidth)??exposed;
  }
  const sky=photographicSky?null:skyMap(T);scene.background=sky??new T.Color(0xa9bcc2);scene.environment=sky;scene.environmentIntensity=.68;scene.backgroundIntensity=.97;
  scene.fog=new T.FogExp2(0xd2c6b3,.00048);
  const hemi=new T.HemisphereLight(0xf1f3ff,0x77634e,.79);hemi.name='Open sky and ground bounce';group.add(hemi);
  const light=new T.DirectionalLight(0xffdeb1,2.46);light.name='Late sun • camera-relative shadow';light.castShadow=true;
  light.shadow.mapSize.set(1536,1536);Object.assign(light.shadow.camera,{left:-55,right:55,top:55,bottom:-55,near:.5,far:285});light.shadow.camera.updateProjectionMatrix();light.shadow.bias=-.00035;light.shadow.normalBias=.025;light.shadow.radius=2;group.add(light,light.target);
  function mesh(name,geo,mat,cast=false){const o=new T.Mesh(geo,mat);o.name=name;o.castShadow=cast;o.receiveShadow=true;group.add(o);return o;}
  function standard(c,r=1){return new T.MeshStandardMaterial({color:c,roughness:r,metalness:0});}
  function texGrain(){const w=128,buf=new Uint8Array(w*w*4);for(let j=0;j<w;j++)for(let i=0;i<w;i++){const q=(i+j*w)*4,n=random01(),strata=n2(i*.095,j*.39),v=clamp(221+(n-.5)*25+(strata-.5)*30,160,251);buf[q]=v;buf[q+1]=v;buf[q+2]=v-1;buf[q+3]=255;}
    const t=new T.DataTexture(buf,w,w,T.RGBAFormat);t.name='Sub-metre limestone & scrub grain';t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.needsUpdate=true;return t;}
  function axes(lo,hi,farLo,farHi,xAxis){const a=[];for(let p=farLo;p<farHi;){a.push(p);const d=Math.max(lo-p,p-hi,0);
    const base=quickArt?(d<12?6.8:d<72?8.3:d<160?11.5:d<380?19:32):(d<12?3.4:d<72?4.7:d<160?7.5:d<380?13:23);
    p+=!low&&roadcuts?.denseAxis(p,xAxis)?Math.min(4.55,base):base;
  }a.push(farHi);return a;}
  const xs=axes(bounds[0]-32,bounds[1]+18,-510,1350,true),zs=axes(bounds[2]-18,bounds[3]+18,-1350,1650,false);
  coastArt?.extendGinestreRange?.(xs,zs,low);
  const nx=xs.length,nz=zs.length,pos=new Float32Array(nx*nz*3),cols=new Float32Array(pos.length),
    habitat=new Float32Array(nx*nz*2),uv=new Float32Array(nx*nz*2),
    roadDistances=coastArt?new Float32Array(nx*nz):null,rockMask=flyschShape?new Float32Array(nx*nz*3):null,index=[];
  function findCell(axis,v){let lo=0,hi=axis.length-1;while(hi-lo>1){const mid=(lo+hi)>>1;if(axis[mid]<=v)lo=mid;else hi=mid;}return lo;}
  function renderedGroundY(x,z){const i=findCell(xs,x),j=findCell(zs,z),k=j*nx+i,u=clamp((x-xs[i])/(xs[i+1]-xs[i])),v=clamp((z-zs[j])/(zs[j+1]-zs[j])),a=pos[k*3+1],b=pos[(k+1)*3+1],c=pos[(k+nx)*3+1],d=pos[(k+nx+1)*3+1];if((i+j)&1)return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);return u<=v?a+(d-c)*u+(c-a)*v:a+(b-a)*u+(d-b)*v;}
  // Match GPU face windings (coast alternates its diagonal) in one local query.
  function groundVertexAt(x,z,out={}){const i=findCell(xs,x),j=findCell(zs,z),k=j*nx+i,u=clamp((x-xs[i])/(xs[i+1]-xs[i])),v=clamp((z-zs[j])/(zs[j+1]-zs[j]));let a,b,c,p,q,r;if((i+j)&1){if(u+v<=1){a=k;b=k+1;c=k+nx;p=1-u-v;q=u;r=v;}else{a=k+nx+1;b=k+nx;c=k+1;p=u+v-1;q=1-u;r=1-v;}}else if(u<=v){a=k;b=k+nx;c=k+nx+1;p=1-v;q=v-u;r=u;}else{a=k;b=k+1;c=k+nx+1;p=1-u;q=u-v;r=v;}out.hab=habitat[2*a+1]*p+habitat[2*b+1]*q+habitat[2*c+1]*r;a*=3;b*=3;c*=3;out.y=pos[a+1]*p+pos[b+1]*q+pos[c+1]*r;out.r=cols[a]*p+cols[b]*q+cols[c]*r;out.g=cols[a+1]*p+cols[b+1]*q+cols[c+1]*r;out.b=cols[a+2]*p+cols[b+2]*q+cols[c+2]*r;return out;}
  for(let j=0;j<nz;j++){const z=zs[j];for(let i=0;i<nx;i++){const x=xs[i],k=j*nx+i,q=k*3;const info=datum.near(x,z);
    if(roadDistances)roadDistances[k]=info.d;
    pos[q]=x;pos[q+1]=ground(x,z,info,rockMask,q);pos[q+2]=z;uv[k*2]=x*.17+z*.014;uv[k*2+1]=z*.17+pos[q+1]*.14;
    if(i+1<nx&&j+1<nz){if((i+j)&1)index.push(k,k+nx,k+1,k+1,k+nx,k+nx+1);else index.push(k,k+nx,k+nx+1,k,k+nx+1,k+1);}}}
  const waysideSites=locateWaysides(track).map(p=>({...p,bio:p.id==='vineyard'?{a:0,b:5.1,ax:1/42,bx:1/26}:p.id==='belvedere'?{a:0,b:3.5,ax:1/25,bx:1/28}:{a:0,b:3.7,ax:1/28,bx:1/23}}));
  const uplandCover=coastArt?.paintUplandCover?.(T);
  const returnCover=coastArt?.paintGinestreReturnGroves?.(T,grand), flyschCover=coastArt?.paintGinestreFlysch?.(T);
  const capeCover=grand?coastArt?.paintGinestreGrandCape?.(T):null;
  const inlandCover=grand?coastArt?.paintGinestreInland?.(T):null;
  const waySoils={coast:new T.Color(0x999283),vineEarth:new T.Color(0x947c62),vineGrass:new T.Color(0x70765d),chapel:new T.Color(0x8e8d6c)};
  const dry=new T.Color(0xa18e5b),grass=new T.Color(0x536d40),stone=new T.Color(0x9d8a71),shale=new T.Color(0x535c63),shore=new T.Color(0x77736c),pineDark=new T.Color(0x314d3e),flysch=new T.Color(0x8e826c),pelite=new T.Color(0x605c50),cutColor=new T.Color(),col=new T.Color();
  for(let j=0;j<nz;j++){const z=zs[j],c=coast(z);for(let i=0;i<nx;i++){const k=j*nx+i,q=k*3,x=xs[i],y=pos[q+1];let ix=Math.max(i-1,0),ax=Math.min(i+1,nx-1),jz=Math.max(j-1,0),az=Math.min(j+1,nz-1);
    const dyx=(pos[(j*nx+ax)*3+1]-pos[(j*nx+ix)*3+1])/(xs[ax]-xs[ix]);const dyz=(pos[(az*nx+i)*3+1]-pos[(jz*nx+i)*3+1])/(zs[az]-zs[jz]);const slope=Math.hypot(dyx,dyz),n=fb(x*.026,z*.026),moist=sm(.34,.7,fb(x*.0105+15,z*.0105+27));
    col.copy(dry).lerp(grass,moist).lerp(pineDark,sm(40,122,y)*(.13+.41*sm(.34,.64,n)));
    const cliff=Math.max(sm(.32,.85,slope),1-sm(-1,7,x-c));
    const exposed=roadcuts?.exposure(x,z,y,roadDistances[k])??0;
    habitat[2*k]=Math.max(cliff,.93*exposed);
    habitat[2*k+1]=fb(x*.012+8,z*.012-7);
    col.lerp(stone,cliff).lerp(shale,cliff*(.07+.30*sm(.3,.68,n)+.23*sm(.0,-13,y))).lerp(shore,.4*(1-sm(-11,-2,y)));
    if(exposed>.001){
      const tint=.36+.40*Math.sin(.61*y+.064*x-.078*z+n*2.4)**2;
      cutColor.copy(flysch).lerp(pelite,tint);
      col.lerp(cutColor,exposed*.92);
    }
    // Distinct soil and plant palettes around the three authored properties.
    // Classification only changes colors and source texture influence, not
    // height, interpolation, drivability or the roadbed material.
    for(const site of waysideSites){
      const reach=site.id==='vineyard'?70:44;
      if(Math.abs(x-site.x)>reach||Math.abs(z-site.z)>reach)continue;
      const [a,b]=site.local(x,z),dd=Math.hypot((a-site.bio.a)*site.bio.ax,(b-site.bio.b)*site.bio.bx);
      if(dd>=1)continue;
      const blend=(1-sm(.29,1,dd))*(.58+.42*n);
      if(site.id==='vineyard'){
        const lines=.5+.5*Math.sin((b-.05*a+.52*n)*1.73);
        col.lerp(waySoils.vineEarth,blend*(.21+.26*lines));
        col.lerp(waySoils.vineGrass,blend*(1-lines)*.43);
        habitat[2*k+1]=lerp(habitat[2*k+1],.41+lines*.44,blend*.76);
      }else if(site.id==='belvedere'){
        col.lerp(waySoils.coast,blend*(.36+.32*cliff));
        habitat[2*k]=Math.max(habitat[2*k],blend*(.38+.24*n));
      }else {
        col.lerp(waySoils.chapel,blend*.31);
        habitat[2*k+1]=lerp(habitat[2*k+1],.42+n*.36,blend*.56);
      }
    }
    habitat[2*k+1]=colourCoastGround(col,x,z,y,cliff,habitat[2*k+1],x-c);
    coastArt?.ginestreGullySoils?.(col,x,z);
    if(uplandCover&&x>245)uplandCover(col,x,z,slope,n,roadDistances[k]);
    returnCover?.(col,x,z,roadDistances[k],roadWidth,slope);
    northFieldCover?.(col,x,z,roadDistances[k],slope);
    capeCover?.(col,x,z,roadDistances[k],slope);
    if(flyschCover)habitat[2*k]=Math.max(habitat[2*k],flyschCover(col,rockMask[q],rockMask[q+1],rockMask[q+2],n));
    if(inlandCover)habitat[2*k]=inlandCover(col,x,z,y,roadDistances[k],slope,habitat[2*k]);
    col.multiplyScalar(.88+.27*n+.07*Math.sin(y*.87+z*.047+8*n)*cliff);cols[q]=col.r;cols[q+1]=col.g;cols[q+2]=col.b;}}
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.BufferAttribute(pos,3));geom.setAttribute('color',new T.BufferAttribute(cols,3));geom.setAttribute('uv',new T.BufferAttribute(uv,2));geom.setAttribute('coastalHabitat',new T.BufferAttribute(habitat,2));geom.setIndex(index);geom.computeVertexNormals();geom.computeBoundingSphere();
  const flow=coastArt?.cornicheRunoff?.(xs,zs,pos,roadDistances);
  const pocket=flow?new T.BufferAttribute(flow,2,true):null;
  const groundMat=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.98,map:texGrain()});
  const terrainScans={ground:'local scan loading',rockShelves:0,grassTufts:0};group.userData.scans=terrainScans;
  const surfaceReady=applyScannedGround(T,groundMat,terrainScans).then(ok=>{
    if(ok)coastArt?.finishGinestreInlandMaterial?.(groundMat,low);
    return ok;
  });
  // Shared vertex buffers with separate visibility bounds. Near turns do not render the whole 3km height field.
  for(let iz=0;iz<nz-1;iz+=48)for(let ix=0;ix<nx-1;ix+=48){const endx=Math.min(nx-1,ix+48),endz=Math.min(nz-1,iz+48),idx=[],tile=new T.BufferGeometry();let ymin=1e5,ymax=-1e5;
    for(let j=iz;j<=endz;j++)for(let i=ix;i<=endx;i++){const k=j*nx+i,y=pos[k*3+1];ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);if(j<endz&&i<endx){if((i+j)&1)idx.push(k,k+nx,k+1,k+1,k+nx,k+nx+1);else idx.push(k,k+nx,k+nx+1,k,k+nx+1,k+1);}}
    if(pocket)tile.setAttribute('hillsideWater',pocket);
    tile.setAttribute('position',geom.attributes.position);tile.setAttribute('color',geom.attributes.color);tile.setAttribute('normal',geom.attributes.normal);tile.setAttribute('uv',geom.attributes.uv);tile.setAttribute('coastalHabitat',geom.attributes.coastalHabitat);tile.setIndex(idx);tile.boundingBox=new T.Box3(new T.Vector3(xs[ix],ymin,zs[iz]),new T.Vector3(xs[endx],ymax,zs[endz]));tile.boundingSphere=tile.boundingBox.getBoundingSphere(new T.Sphere());mesh('Stratified coastal escarpment / green terraces',tile,groundMat);}

  coastArt?.buildGinestreCutFaces?.(T,group,groundVertexAt,groundMat,(x,z)=>datum.near(x,z).d,{low,grand,width:roadWidth});

  // This broad canopy can be deferred. It shares the exact same visible ground as
  // the track-adjacent vegetation and has no influence on loading the road.
  const uplandTask=coastArt?.buildGinestreDistantWoods?new Promise(resolve=>{
    const build=()=>{group.userData.ginestreUplandWoods=coastArt.buildGinestreDistantWoods(T,group,
      renderedGroundY,(x,z)=>datum.near(x,z).d,{low});
      resolve(Promise.all([group.userData.ginestreUplandWoods.ready,coastArt.buildGinestreReturnGroves?.(T,group,
        renderedGroundY,(x,z)=>datum.near(x,z).d,{low,grand,width:roadWidth,accept:usable,groundMat,groundVertexAt})]));};
    if(typeof requestIdleCallback==='function')requestIdleCallback(build,{timeout:1700});
    else queueMicrotask(build);
  }):Promise.resolve();
  // Surveyed promontories rejoin inland above the mouths of their coves.
  const capeMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.95,envMapIntensity:.68});
  surfaceReady.then(ok=>{
    if(ok&&groundMat.userData.shoreTile)paintGinestreCapes(capeMaterial,groundMat.userData.shoreTile,groundMat.userData.shoreSurface);
  });
  const capeWindows=[];
  for(const [cx,cz,w,d,height,id] of [[-410,724,169,180,69,2],[-669,1058,346,278,105,16],[-832,1410,467,352,112,4],[-584,-744,235,202,74,5],[-866,-1162,394,294,99,11]]){
   capeWindows.push(makeGinestreCape(T,{cx,cz,w,d,height,id,material:capeMaterial}));
  }
  const shoreMaterial=surfaceReady.then(ok=>ok?groundMat:null);
  coastArt?.weatherGinestreCapes(T,capeWindows,SEA);
  const capes=coastArt?.composeGinestreCoast(T,capeWindows,{material:capeMaterial,level:SEA,low,grand,sunlight,weather})??capeWindows;
  for(const cape of capes)group.add(cape);
  if(capes!==capeWindows)for(const cape of capeWindows)cape.geometry.dispose();
  const earlyCliffTask=grand&&canLoadCoastal()
   ?import('../../assets/terrain/ginestre-early-cliff.mjs').then(m=>
     m.mountGinestreEarlyCliff(T,group,{track,capes,groundVertexAt,low,weather}))
     .catch(e=>console.warn('Coastal headland detail unavailable',e))
   :null;
  const reefs=coastArt?.makeGinestreReefs(T,{bed,coast,track,level:SEA,shoreMaterial,low})||[];
  for(const reef of reefs)group.add(reef);
  // Sample the actual point at which the land tile reaches sea level. The
  // geological cliff lip can lie tens of metres up the slope from this point.
  const coastBuf=new Uint8Array(1024*4);
  for(let i=0;i<1024;i++){
   const z=clamp(-1500+3600*(i+.5)/1024,zs[0],zs.at(-1)),edge=coast(z);
   let lo=edge-50,hi=edge+13;
   for(let j=0;j<10;j++){const m=(lo+hi)*.5;if(bed(m,z)<SEA)lo=m;else hi=m;}
   const v=Math.round(clamp(((lo+hi)*.5+540)/620)*65535);
   coastBuf[4*i]=v>>8;coastBuf[4*i+1]=v&255;coastBuf[4*i+3]=255;
  }
  const ct=new T.DataTexture(coastBuf,1024,1);ct.needsUpdate=true;ct.minFilter=ct.magFilter=T.LinearFilter;
  const oceanMat=ginestreSeaMaterial(T,{
    coastT:ct,shores:[...capes,...reefs],seaLevel:SEA,sunlight,weather,shoreMaterial,low
  });
  const seaGeo=new T.PlaneGeometry(8500,8500);seaGeo.rotateX(-Math.PI/2);const seaMesh=mesh('Open water / west facing coast',seaGeo,oceanMat);seaMesh.position.set(0,SEA,0);seaMesh.receiveShadow=false;
  // Roofs, stone and small foliage props are grouped into shared material batches.
  const batches=new Map(),object=new T.Object3D();function batch(name,geo,mat){const b={name,geo,mat,list:[]};batches.set(name,b);return b;}
  function inst(b,x,y,z,sx=1,sy=1,sz=1,yaw=0,c=null,rx=0,rz=0){object.position.set(x,y,z);object.rotation.set(rx,yaw,rz,'YXZ');object.scale.set(sx,sy,sz);object.updateMatrix();b.list.push([object.matrix.clone(),c?new T.Color(c):null]);}
  const treeMat=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:1,flatShading:false});
  function treeGeometry(kind,seed){const r=random(seed),v=[],clr=[],ind=[];
    function addRingShape(points,N,shade,shape,dx=0,dz=0,twist=0){const base=v.length/3;
      for(let k=0;k<points.length;k++){const [y,rad,rz=rad]=points[k];for(let j=0;j<N;j++){const a=j/N*TAU+twist;const co=Math.cos(a),si=Math.sin(a);const wobble=1+.15*Math.cos(3*a+seed)+.11*Math.cos(5*a-y)+shape*(r()-.5);v.push(dx+co*rad*wobble,y+(rad===0?0:(r()-.5)*.075),dz+si*rz*wobble);const color=new T.Color(shade);color.multiplyScalar(.71+.31*k/points.length+.21*r()+.06*co);clr.push(color.r,color.g,color.b);}}
      for(let k=0;k<points.length-1;k++)for(let i=0;i<N;i++){const a=base+k*N+i,b=base+k*N+(i+1)%N;ind.push(a,a+N,b,b,a+N,b+N);}}
    function branch(p0,p1,r0,r1){const d=new T.Vector3().subVectors(p1,p0).normalize(),u=new T.Vector3(0,0,1);if(Math.abs(d.z)>.95)u.set(1,0,0);u.cross(d).normalize();const w=new T.Vector3().crossVectors(d,u),k=v.length/3;const c=new T.Color(0x675746);
      for(let q=0;q<2;q++)for(let j=0;j<6;j++){const a=j*TAU/6,rad=q?r1:r0,p=q?p1:p0;v.push(p.x+rad*(u.x*Math.cos(a)+w.x*Math.sin(a)),p.y+rad*(u.y*Math.cos(a)+w.y*Math.sin(a)),p.z+rad*(u.z*Math.cos(a)+w.z*Math.sin(a)));const m=.78+.10*Math.sin(a)+.15*r();clr.push(c.r*m,c.g*m,c.b*m);}
      for(let i=0;i<6;i++){const a=k+i,b=k+(i+1)%6;ind.push(a,b,a+6,b,b+6,a+6);}}
    const V=(x,y,z)=>new T.Vector3(x,y,z);
    if(kind==='cypress'){branch(V(0,0,0),V(.012,.47,.015),.033,.012);
      addRingShape([[.11,0],[.16,.067],[.22,.089],[.35,.095],[.48,.097],[.61,.086],[.75,.066],[.87,.04],[.95,.02],[1,0]],8,0x384e3f,.22,.013,.005,seed*.16);}
    if(kind==='pine'){branch(V(0,0,0),V(.02,.49,.008),.039,.022);
      for(let j=0;j<4;j++){const a=j*TAU/4+r()*.6,h=.77+.1*r(),rx=Math.cos(a)*(.10+.1*r()),rz=Math.sin(a)*(.13+.1*r());branch(V(.008,.39+.04*r(),.001),V(rx,h,rz),.022,.009);const w=.14+.065*r();addRingShape([[h-.073,0],[h-.009,w*.91],[h+.058,w],[h+.128,w*.58],[h+.16,.035]],7,j%3?0x465a45:0x526348,.19,rx,rz,a);}
      addRingShape([[.82,.03],[.89,.18],[.96,.15],[1,.055],[1.002,0]],8,0x506345,.16);}
    if(kind==='vine'){addRingShape([[0,.22,.59],[.29,.44,.79],[.73,.45,.78],[1,.29,.53],[1.05,.05,.16]],6,0x61734b,.26);}
    if(kind==='shrub'){for(let j=0;j<2;j++){const dx=(r()-.5)*.5,dz=(r()-.5)*.48,h=.53+r()*.36,w=.35+r()*.14;addRingShape([[0,w*.48],[h*.39,w],[h*.80,w*.76],[h,.05]],6,j%2?0x73774d:0x60704b,.30,dx,dz);}}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('color',new T.Float32BufferAttribute(clr,3));g.setIndex(ind);g.computeVertexNormals();g.computeBoundingSphere();return g;}
  // The physics/camera query, terrain silhouette and road furniture are already complete.
  // Queue lightweight plant descriptions; spend detailed geometry/atlas time only
  // after drivers have had a painted frame (in Node/offline QA, keep it synchronous).
  let realFlora=null,floraQueue=[];const deferFlora=quickArt&&typeof window!=='undefined'&&typeof requestAnimationFrame==='function';
  const flora=deferFlora?{
   plant(...args){floraQueue.push(args);},update(camera){realFlora?.update(camera);},photoReady:Promise.resolve(false),
   seal(){this.photoReady=new Promise(resolve=>{requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const build=()=>{realFlora=createFoliage(T,group,{quickArt,coastal:true});for(const args of floraQueue)realFlora.plant(...args);floraQueue=null;realFlora.seal();finishCrowns();resolve(realFlora.photoReady);};
      if(typeof requestIdleCallback==='function')requestIdleCallback(build,{timeout:1800});else setTimeout(build,0);
    }));});}}:createFoliage(T,group,{quickArt,coastal:true});
  function finishCrowns(){
    coastArt?.dressGinestreCrowns?.(T,group,{low});
    refineCoastalCrowns(T,group);
  }
  const floraRand=random(0x541F),fr=(lo,hi)=>lerp(lo,hi,floraRand()),planted=new Map(),plantMax={size:0};
  const pKey=(x,z)=>x*8192+z;
  function overlaps(x,z,size){const range=Math.max(2.3,.34*(plantMax.size+size)),step=12;
   for(let j=Math.floor((z-range)/step);j<=Math.floor((z+range)/step);j++)for(let i=Math.floor((x-range)/step);i<=Math.floor((x+range)/step);i++){const b=planted.get(pKey(i,j));if(!b)continue;
    for(const [a,c,t] of b){const lim=Math.max(2.3,.34*(t+size));if((a-x)**2+(c-z)**2<lim*lim)return true;}}
   const key=pKey(Math.floor(x/step),Math.floor(z/step)),b=planted.get(key);if(b)b.push([x,z,size]);else planted.set(key,[[x,z,size]]);plantMax.size=Math.max(plantMax.size,size);return false;}
  const tint=(a,b)=>new T.Color().setRGB(a,a*(1+b),a*(1-b*.7));
  // Preserve an irregular clearing for the roadside bus shelter. Use a small world
  // bound first: most mountain tree positions never need a second nearest-road lookup.
  const stopPoint=track.sample(43.5),stopX=stopPoint.x+Math.cos(stopPoint.yaw)*11,stopZ=stopPoint.z-Math.sin(stopPoint.yaw)*11;
  function atStop(x,z,pad=0){if(Math.abs(x-stopX)>14+pad||Math.abs(z-stopZ)>14+pad)return false;const a=track.project(x,z);return a.s>=35.7-pad&&a.s<=51.3+pad&&a.lateral>=7.7-pad&&a.lateral<=14.2+pad;}
  const at=(s,d)=>{const p=track.sample(s);return [p.x+Math.cos(p.yaw)*d,p.z-Math.sin(p.yaw)*d];};
  const [villaX,villaZ]=at(96,19.35),villaRot=track.sample(96).yaw+Math.PI/2-.415,vC=Math.cos(villaRot),vS=Math.sin(villaRot);
  const localVilla=(a,b)=>[villaX+vC*a+vS*b,villaZ-vS*a+vC*b];
  const villaWay=[[68.5,8.13],[69.3,9.75],[71.7,11.70],[75.3,13.89],[79.1,15.44],[82.7,16.67],[85.9,17.72],[88.0,17.85]]
    .map(([s,d])=>at(s,d)).concat([localVilla(5.30,-3.91)]);
  function atVilla(x,z,pad=0,tall=false){
    const u=x-villaX,v=z-villaZ;
    if(u< -17-pad||u>13+pad||v< -37-pad||v>12+pad)return false;
    const a=vC*u-vS*v,b=vS*u+vC*v;
    if(Math.abs(a)<5.65+pad&&b> -5.76-pad&&b<3.85+pad)return true;
    for(let i=0;i+1<villaWay.length;i++){const [x0,z0]=villaWay[i],[x1,z1]=villaWay[i+1],dx=x1-x0,dz=z1-z0;
      const t=clamp(((x-x0)*dx+(z-z0)*dz)/(dx*dx+dz*dz));
      if((x-x0-t*dx)**2+(z-z0-t*dz)**2<(1.35+pad)**2)return true;
    }
    // Reserve the low scrub-filled approach sightline; tall trunks and crowns
    // frame the building from behind, not between the chase camera and the porch.
    if(tall&&v<2){const p=track.project(x,z);return p.s>64&&p.s<98&&p.lateral>7.95&&p.lateral<22.3;}
    return false;
  }
  function atWayside(x,z,pad=0,tall=false){
    for(const site of waysideSites){
      const reach=site.id==='vineyard'?37:22;
      if(Math.abs(x-site.x)>reach+pad||Math.abs(z-site.z)>reach+pad+7)continue;
      const [a,b]=site.local(x,z),[min,max,front,back]=site.range;
      if(a>min-pad&&a<max+pad&&b>front-pad&&b<back+pad)return true;
      // Tight roadside approach gaps: sculpt a framed view, not a wholesale
      // bare clear-cut. Short grasses remain in the unbuilt margins.
      if(tall){
        const pr=track.project(x,z),sign=Math.sign(site.lateral),d=pr.lateral*sign;
        if(pr.s>site.s-(site.id==='chapel'?59:46)&&pr.s<site.s+2&&d>roadWidth+2&&d<Math.abs(site.lateral)+4)return true;
      }
    }
    return false;
  }
  const places=[];function usable(x,z,sep=4,respectWayside=true){if(coastArt?.isGinestreHamletFootprint(x,z,sep)||x<coast(z)+4||atStop(x,z,.5)||atVilla(x,z,Math.min(1.3,sep*.35),sep>=4.25)||(respectWayside&&atWayside(x,z,Math.min(1.1,sep*.32),sep>=4.25)))return false;const p=datum.near(x,z);if(p.d<roadWidth+sep)return false;for(const q of places)if(Math.abs(x-q.x)<q.wx+sep&&Math.abs(z-q.z)<q.wz+sep)return false;return true;}
  function treeAt(x,z,k,size,rot=fr(0,TAU),hero=false){
    if(coastArt?.isGinestreHamletFootprint(x,z,size*.4)||x<coast(z)+4.4||atStop(x,z,k==='shrub'?size*.32:size*.36)||atVilla(x,z,k==='shrub'?size*.39:size*.36,k!=='shrub')) return false;
    if(k!=='shrub'){
      if(datum.near(x,z).d<57){const p=track.project(x,z),s=p.s;
       if(!hero&&isCoastalPlantingParcel(s,p.lateral,track.length))return false;
       if(p.lateral<0&&((s>24&&s<107&&p.lateral> -12.8)||(s>433&&s<475&&p.lateral> -17)))return false;}
      if(overlaps(x,z,size))return false;
    }
    const c=tint(fr(.86,1.16),fr(-.025,.035)),y=coastArt?bed(x,z):ground(x,z);
    if(k==='olive'){c.r*=.93;c.g*=1.04;c.b*=1.045;}
    else if(k==='cypress'||k==='pine'){c.r*=.85;c.g*=1.015;c.b*=.92;}
    else {c.r*=.99;c.g*=1.03;c.b*=.82;}
    const sx=size*fr(.90,1.1),sz=size*fr(.93,1.09),variant=fr(0,2)|0;
    if(!atWayside(x,z,k==='shrub'?size*.30:size*.38,k!=='shrub'))flora.plant(x,y,z,k==='shrub'?'scrub':k,sx,size,sz,rot,c,variant,hero);
    return true;
  }
  const box=new T.BoxGeometry(1,1,1),stucco=batch('Plaster / fieldstone dwellings',box,standard(0xffffff)),wood=batch('Pine shutters, tile ridges, window reveals',box,standard(0xffffff));
  const pane=batch('Green-black window glass',box,new T.MeshStandardMaterial({color:0x354245,roughness:.31,metalness:.18}));
  const facadeKit=buildFacadeKit(T,batch,standard,random);
  const stuccos=coastArt?[0xbfae94,0xccb28a,0xd0c4ae,0xbe8f7a,0xb5aa96,0xb8a996]:
    [0xc8b89d,0xd5bc9d,0xc8bcaa,0xcca58d,0xd4c9b3,0xc9b99c];
  function villa(x,z,w,d,h,rot,{landmark=false,y=ground(x,z)}={}){if(!landmark)places.push({x,z,wx:w*.7,wz:d*.67});
    // Keep the established random placement sequence exactly: scenery fills
    // reserved spaces visually, rather than resampling houses across the map.
    const wall=landmark?0xc6a27e:stuccos[~~rr(0,stuccos.length)];
    if(!landmark&&atWayside(x,z,Math.hypot(w,d)*.52,true))return;
    const cr=Math.cos(rot),sr=Math.sin(rot),pt=(a,b)=>[x+cr*a+sr*b,z-sr*a+cr*b];
    function bit(batch,a,up,off,sx,sy,sz,c,yr=0,rx=0,rz=0){const [xx,zz]=pt(a,off);inst(batch,xx,y+up,zz,sx,sy,sz,rot+yr,c,rx,rz);}
    const detailed=datum.near(x,z).d<68;
    facadeKit.facade({bit,w,d,h,wall,rot,detail:detailed,landmark});
    const peak=Math.min(2.35,w*.272),chimneyCenter=landmark?h+peak+.025:h+w*.095;
    bit(stucco,landmark?-w*.12:w*.27,chimneyCenter,d*.2,.62,1.58,.68,0xbcad97);
    bit(wood,landmark?-w*.12:w*.27,chimneyCenter+.85,d*.2,.80,.17,.83,0x75625a);}
  // Casa dei Pescatori: one composed property, not another randomized house.
  // Turn the shutters/porch toward the approach and start its footpath in the
  // earlier opening in the rail. Treat the slab and path as scenery only.
  // Visual construction uses the actual triangulated surface, not the smooth
  // analytical height used by vehicle collision. No floating paths or foundations.
  function bracket(a,x){let lo=0,hi=a.length-1;while(hi-lo>1){const j=(lo+hi)>>1;if(a[j]>x)hi=j;else lo=j;}return lo;}
  function bed(x,z){const i=bracket(xs,x),j=bracket(zs,z),u=clamp((x-xs[i])/(xs[i+1]-xs[i])),v=clamp((z-zs[j])/(zs[j+1]-zs[j])),k=3*(i+j*nx);
    const a=pos[k+1],b=pos[k+4],c=pos[k+1+3*nx],d=pos[k+4+3*nx];
    if((i+j)&1)return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
    return v>=u?a+(d-c)*u+(c-a)*v:a+(b-a)*u+(d-b)*v;
  }
  const villaY=ground(villaX,villaZ)+.27;
  villa(villaX,villaZ,8.4,6,5.6,villaRot,{landmark:true,y:villaY});
  function terrace(){
    const rng=random(67931),v=[],uvs=[],colors=[],idx=[],shade=new T.Color(),
      limestone=[0xa09580,0xa9a18e,0x8d8978,0xaaa48e,0x9e927b,0x8f8a78];
    function vertex(x,y,z,color){v.push(x,y,z);uvs.push(x*.36+y*.14,z*.36);colors.push(color.r,color.g,color.b);}
    function p2(a,b,y,c){const [x,z]=localVilla(a,b);vertex(x,y,z,c);}
    function tile(x,z,w,l,y,c){const q=v.length/3;p2(x,z,y,c);p2(x+w,z,y,c);p2(x,z+l,y,c);p2(x+w,z+l,y,c);idx.push(q,q+2,q+1,q+1,q+2,q+3);}
    const floor=villaY-.033;
    shade.setHex(0x625c4e);
    tile(-5.16,-5.06,10.35,2.38,floor-.023,shade);
    tile(-5.16,-2.68,1.03,5.60,floor-.023,shade);
    tile(4.15,-2.68,1.04,4.87,floor-.023,shade);
    // Irregular flagstones. Recessed dark joints are an actual lower surface.
    for(const [left,front,width,depth,rows] of [[-5.16,-5.06,10.35,2.38,5],[-5.16,-2.68,1.03,5.6,11],[4.15,-2.68,1.04,4.87,10]])
      for(let row=0;row<rows;row++){const l=depth/rows,z=front+l*row;for(let x=left;x<left+width-.04;){
        const w=Math.min(.34+.58*rng(),left+width-x),dy=(rng()-.5)*.012;shade.setHex(limestone[~~(rng()*limestone.length)]).multiplyScalar(.91+.09*rng());
        if(w>.044)tile(x+.011,z+.011,w-.022,l-.024,floor+dy,shade);x+=w;
      }}
    // Close the retaining wall down into the rendered terrain, leaving the foot
    // of the approach open on the uphill side at the first stone tread.
    const edge=[[-5.16,3.03],[-5.16,-4.62],[-4.69,-5.06],[4.67,-5.06],[5.19,-4.62],[5.19,-3.07],[5.19,2.21]];
    for(let j=1;j<edge.length;j++){if(j===5)continue;const [a,b]=edge[j-1],[c,d]=edge[j],dx=c-a,dz=d-b,l=Math.hypot(dx,dz),yaw=villaRot+Math.atan2(-dz,dx),count=Math.ceil(l/.68);
      for(let m=0;m<count;m++){
        const k=l/count,t=(m+.5)/count,[x,z]=localVilla(a+dx*t,b+dz*t),h=bed(x,z)-.07;
        if(floor+.078<h)continue;
        inst(stucco,x,floor+.067,z,k-.012,.145,.27,yaw,limestone[~~(rng()*limestone.length)]);
        const under=floor-.014-h;
        if(under>.05)inst(stucco,x,h+under/2,z,k+.012,under,.22,yaw,limestone[~~(rng()*limestone.length)]);
      }
    }
    // A few wide treads at the path/terrace junction, not an abrupt step at grade.
    for(let j=0;j<3;j++){const [x,z]=localVilla(5.28+j*.23,-3.87),top=floor-j*.105,low=bed(x,z)-.06;
      if(top>low+.02)inst(stucco,x,(top+low)*.5,z,.31,top-low,1.46,villaRot,limestone[(j+2)%limestone.length]);}
    const path=villaWay.flatMap(([x,z],i)=>{const [X,Z]=villaWay[i+1]??[x,z],n=Math.max(1,Math.ceil(Math.hypot(X-x,Z-z)/1.23));return Array.from({length:n},(_,j)=>[lerp(x,X,j/n),lerp(z,Z,j/n)]);});
    const last=path.length-1,cross=[-1,-.74,0,.67,1],pathStart=v.length/3;
    for(let k=0;k<path.length;k++){
      const [x,z]=path[k],[x0,z0]=path[Math.max(0,k-1)],[x1,z1]=path[Math.min(last,k+1)];
      const ex=z1-z0,ez=x0-x1,len=Math.hypot(ex,ez)||1,width=1.03+.10*Math.sin(k*.44)+.14*(1-k/last);
      for(let i=0;i<cross.length;i++){const edge=cross[i],X=x+edge*width*ex/len,Z=z+edge*width*ez/len,h=bed(X,Z);
        const target=k===0?track.surfaceY(68.5,8.13)+.012:k>=last-2?lerp(h+.055,floor-.075,(k-last+3)/3):h+.055;
        shade.setHex(Math.abs(edge)===1?0x817e63:0xa39b86).multiplyScalar(.87+.14*rng());
        vertex(X,lerp(target,h+.009,Math.abs(edge)*.89),Z,shade);
        if(i>0&&k>0){const b=pathStart+k*cross.length+i,a=b-cross.length;idx.push(a-1,b-1,a,a,b-1,b);}
      }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();
    const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.96,envMapIntensity:.43});
    mesh('Casa dei Pescatori / limestone flagstones and turnout footpath',g,mat);
    surfaceReady.then(ok=>{if(ok&&groundMat.userData.shoreTile){mat.map=groundMat.userData.shoreTile;mat.color.setScalar(1.20);mat.needsUpdate=true;}});
    const terra=batch('Turned terracotta herb pots',new T.CylinderGeometry(.50,.34,1,12),standard(0xffffff,.91));
    for(const [a,b,size] of [[-3.68,-4.16,.51],[3.44,-4.04,.46],[3.67,-4.37,.33]]){
      const [x,z]=localVilla(a,b);
      inst(terra,x,floor+.47*size,z,size,size*.91,size,villaRot,0xa56c4c);
      inst(terra,x,floor+.88*size,z,size*1.12,.075,size*1.12,villaRot,0xb28160);
      flora.plant(x,floor+.88*size,z,'scrub',size*.75,size*.64,size*.77,1.4,tint(.98,.008),1);
    }
  }
  terrace();
  // Casa's old service yard ties the house to the harvested terraces. The
  // lean-to footings, rough cellar door, stacked picking boxes and worn ramp
  // sit behind the road restraint and share the villa's existing material set.
  {
    const [x,z]=localVilla(-7.9,1.1);
    const support=[-1.48,1.48].flatMap(a=>[-1.80,1.80].map(b=>bed(...localVilla(-7.9+a,1.1+b))));
    const floor=Math.max(...support)+.12,base=Math.min(...support)-.13;
    places.push({x,z,wx:2.75,wz:2.65});
    function yard(batch,a,b,y,sx,sy,sz,color,rx=0){
      const [wx,wz]=localVilla(a,b);inst(batch,wx,y,wz,sx,sy,sz,villaRot,color,rx);
    }
    yard(stucco,-7.9,1.1,(base+floor)*.5,2.96,floor-base,3.60,0x837c6d);
    yard(stucco,-7.9,1.1,floor+.96,2.85,2.0,3.55,0xa79d84);
    yard(wood,-7.9,1.1,floor+2.01,3.15,.165,4.04,0x805743,-.105);
    yard(wood,-7.9,-.69,floor+.79,.97,1.57,.048,0x685a48);
    for(let k=0;k<5;k++)yard(wood,-8.29+k*.191,-.72,floor+.78,.17,1.50,.09,k%2?0x6d604c:0x72654d);
    yard(wood,-7.9,-.765,floor+1.53,1.10,.16,.18,0x7d6c58);
    yard(wood,-7.9,-.77,floor+.54,1.02,.085,.10,0x7e6e51);
    for(const [a,b,w,h] of [[-6.28,-.06,.49,.32],[-6.29,.48,.56,.36],[-6.36,.59,.39,.25],[-6.35,1.00,.44,.28]]){
      const [wx,wz]=localVilla(a,b),y=bed(wx,wz),lift=b===.59?.33:0;
      yard(wood,a,b,y+lift+h*.5,w,h,.44,0x8b775a);
      for(const k of [-1,1])yard(wood,a,b+k*.236,y+lift+h*.4,w+.025,.075,.06,0xa18b62);
    }
    const apron=[],color=[],uv=[],idx=[],mortar=[0x8f826d,0x9b8e76,0x7d735e,0xa3957e].map(c=>new T.Color(c));
    for(let j=0;j<21;j++){
      const t=j/20,a=lerp(-5.13,-7.92,t),b=lerp(-3.66,-.80,t)-.26*Math.sin(t*Math.PI);
      for(let i=0;i<5;i++){
        const f=i/4*2-1,[wx,wz]=localVilla(a+f*.56,b+f*.30),y=bed(wx,wz);
        const v=mortar[(i+j)%4];apron.push(wx,y+.027+.035*(1-Math.abs(f)),wz);
        uv.push(wx*.4,wz*.4);color.push(v.r,v.g,v.b);
        if(i&&j){const n=j*5+i;idx.push(n-6,n-1,n-5,n-5,n-1,n);}
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(apron,3));
    g.setAttribute('color',new T.Float32BufferAttribute(color,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
    const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.95,side:T.DoubleSide,envMapIntensity:.44});
    mesh('Casa dei Pescatori / worn service apron',g,m);
    surfaceReady.then(ok=>{if(ok&&groundMat.userData.shoreTile){m.map=groundMat.userData.shoreTile;m.color.setScalar(1.31);m.needsUpdate=true;}});
  }
  const seeds=[[-148,-213,4,38],[84,-52,14,77],[33,347,7,47],[326,155,11,70],[-142,178,4,35],[170,-337,6,50]];
  const fieldHomes=[];
  for(const [cx,cz,n,spread] of seeds){
   // The authored Vallone farms own this tract on the long loop. Reserve the
   // original plots on their pre-cut datum, so regrading the hillside cannot
   // reshuffle the random stream for other settlements or the coastal rocks.
   const valleyRise=grand&&cx===326&&coastArt?.ginestreValleyRise;
   const parcelY=valleyRise?(x,z)=>{
     const hit=datum.near(x,z);
     return ground(x,z,hit)-valleyRise(x,z,hit.d,roadWidth);
   }:ground;
   let placed=0;for(let i=0;i<160&&placed<n;i++){
    const x=cx+rr(-spread,spread),z=cz+rr(-spread,spread);
    if(!usable(x,z,13,false))continue;
    const y=parcelY(x,z);
    if(Math.abs(parcelY(x+4,z)-y)>1.35||Math.abs(parcelY(x,z+5)-y)>1.7)continue;
    const w=rr(5.4,9.5),d=rr(5.2,11.1),h=rr(4.5,7.25),rotation=rr(-.33,.33)+(random01()<.38?Math.PI/2:0);
    if(cx===33&&coastArt?.makeGinestreFieldHomes){
      places.push({x,z,wx:w*.7,wz:d*.67});
      rr(0,stuccos.length); // Reserve the original colour draw before later scenery placement.
      if(!atWayside(x,z,Math.hypot(w,d)*.52,true)){
        const near=track.project(x,z);
        fieldHomes.push({x,z,w,d,az:Math.atan2(near.z-z,x-near.x)});
      }
    }else {
      // Ground a hillside cottage on its visible triangular parcel. Reserve
      // steep cuts as vegetation and drainage rather than exposed footings.
      const visible=bed(x,z),half=.42*Math.hypot(w,d);
      const drop=visible-Math.min(bed(x-half,z),bed(x+half,z),bed(x,z-half),bed(x,z+half));
      if(valleyRise||(drop>2.1&&coastArt)){
        places.push({x,z,wx:w*.7,wz:d*.67});
        rr(0,stuccos.length);
      }else villa(x,z,w,d,h,rotation,{y:Math.min(visible,y)-.45*drop});
    }
    placed++;
  }}
  if(fieldHomes.length)group.add(coastArt.makeGinestreFieldHomes(T,{bed,sites:fieldHomes,low}));
  // A landmark visible ahead along the first coast: Capo delle Vele lighthouse.
  const lz=354,lx=coast(lz)+9,ly=ground(lx,lz);places.push({x:lx,z:lz,wx:8,wz:8});
  if(coastArt?.buildGinestreLighthouse)
    group.add(coastArt.buildGinestreLighthouse(T,{x:lx,y:ly,z:lz,bed,low,weather,shoreMaterial}));
  else {
    function tower(label,rt,rb,h,y,c,segments=16,mat=null){const o=mesh(label,new T.CylinderGeometry(rt,rb,h,segments),mat||standard(c),true);o.position.set(lx,ly+y,lz);return o;}
    tower('Lighthouse foundation',3.9,4.65,2,.2,0x8a8273);tower('Limewashed stone tower',1.54,2.58,12,6.65,0xd5ccb4);tower('Weathered red identification band',1.69,1.80,1.25,10.17,0x9e5142);
    tower('Light gallery ledge',2.17,1.75,.52,12.75,0x6b665b);tower('Lantern enclosure',1.35,1.35,2.2,14.04,0,12,new T.MeshStandardMaterial({color:0x35454a,roughness:.2,metalness:.48,emissive:0x6b4a22,emissiveIntensity:.70}));tower('Lantern copper dome',.17,1.66,1.3,15.80,0x5a6056,12);tower('Finial',.04,.11,.76,16.67,0x464a41,8);
    for(let j=0;j<12;j++){const a=j*TAU/12;inst(wood,lx+2*Math.cos(a),ly+13.36,lz+2*Math.sin(a),.07,.76,.07,0,0x494841);}
    const bal=mesh('Lantern gallery rail',new T.TorusGeometry(2,.055,5,24),standard(0x48483f));bal.rotation.x=Math.PI/2;bal.position.set(lx,ly+13.74,lz);
  }
  if(usable(lx+12,lz-7,8,false))villa(lx+12,lz-7,6,7,3.8,-.37);
  // Village skyline: original ochre campanile and a few garden avenues, readable at 150m.
  let bellSite=null;for(let i=0;i<72;i++){const bx=70+rr(-43,98),bz=-131+rr(-65,55);if(usable(bx,bz,7,false)){bellSite=[bx,bz];break;}}
  if(bellSite){const [bx,bz]=bellSite,by=ground(bx,bz);places.push({x:bx,z:bz,wx:4,wz:4});
    inst(stucco,bx,by+7,bz,4.0,14.6,4.0,0,0xcbb99a);inst(wood,bx,by+11.2,bz,4.28,.30,4.28,0,0xaa967b);inst(wood,bx,by+14.25,bz,4.37,.38,4.37,0,0x9a8770);
    for(const side of [-1,1])for(const offset of [-.75,.75]){inst(pane,bx+offset,by+12.88,bz+side*2.025,.79,1.83,.05);inst(pane,bx+side*2.025,by+12.88,bz+offset,.05,1.83,.79);}
    const cap=mesh('Campanile / glazed hipped spire',new T.ConeGeometry(3.15,5.5,4),standard(0x938c77),true);cap.position.set(bx,by+17.1,bz);cap.rotation.y=Math.PI/4;
  }
  const pineZone=(x,z)=>.60*fb(x*.010,z*.010)+.40*fb(x*.023+19,z*.023);
  // Framing trees are planted asymmetrically on the inland bank. This keeps the
  // first coastal view open and gives the chase camera a tangible sense of scale.
  for(const [s,d,k,h,yaw] of [[0,23,'pine',9.7,.5],[22,13.8,'olive',6.25,2.1],[46,19,'pine',9.65,1.3],[82,25.3,'olive',5.5,.1],[105,24.3,'pine',9.2,2.9],[101,28.2,'cypress',7.4,1.4],[130,13.2,'olive',6.8,2.4],[179,14,'pine',10.5,1.22],[208,25,'cypress',9.1,1.9],[271,22,'olive',7.1,.7]]){
    const q=track.sample(s),x=q.x+Math.cos(q.yaw)*d,z=q.z-Math.sin(q.yaw)*d;if(usable(x,z,3.8,false))treeAt(x,z,k,h,yaw,true);
  }
  for(let i=0;i<1050;i++){const x=fr(-325,630),z=fr(-664,742),edge=x-coast(z);if(!usable(x,z,4.25,false))continue;const n=pineZone(x,z);if(n<.41||(edge<16&&floraRand()<.80)||(x<shoreDatum(z).x&&floraRand()<.85))continue;
    const r=floraRand(),kind=r<.21?'cypress':r<.37?'olive':'pine';treeAt(x,z,kind,kind==='pine'?fr(5.5,12.1):kind==='olive'?fr(5.0,8.5):fr(5.2,10.6));}
  for(let j=0;j<340;j++){const x=fr(340,903),z=fr(-845,966);if(pineZone(x,z)<.55||!usable(x,z,7,false))continue;treeAt(x,z,floraRand()<.28?'cypress':'pine',fr(6.2,12));}
  for(const s of seeds){const [a,b,n]=s;for(let j=0;j<n+4;j++){const x=a-23+j*4.65,z=b-18+j*1.21;if(usable(x,z,2,false)&&x-coast(z)>12)treeAt(x,z,'cypress',fr(7.35,10.7));}}
  for(let i=0;i<1600;i++){const x=fr(-346,460),z=fr(-520,545);if(!usable(x,z,2.1,false)||pineZone(x,z)<.395)continue;const r=fr(.55,2.2);treeAt(x,z,'shrub',r);}
  for(let j=0;j<235;j++){const p=datum.pts[fr(0,datum.pts.length-1)|0],dev=fr(roadWidth+2.3,roadWidth+23)*(floraRand()<.28?-1:1),x=p.x+Math.cos(p.yaw)*dev,z=p.z-Math.sin(p.yaw)*dev;if(!usable(x,z,2,false)||floraRand()<.19)continue;
    const a=track.project(x,z);if(a.lateral<0&&((a.s>24&&a.s<107&&a.lateral> -12.8)||(a.s>433&&a.s<475&&a.lateral> -17)))continue;
    treeAt(x,z,'shrub',fr(.47,1.55));}

  // Small, curved ribbons for roadside seed heads, woven into exposed ground.
  // The two variants cover straw from the open bluff and cooler inland clumps.
  function vergeGeometry(dry){const vertices=[],colors=[],indices=[],R=random(dry?0x5221C:0x102F),r=(a,b)=>lerp(a,b,R()),light=new T.Color(dry?0x9b9073:0x868e60),dark=new T.Color(dry?0x6d684d:0x506040);
    function blade(x,z,w,h,yaw,bend){const u=Math.cos(yaw)*w,v=Math.sin(yaw)*w,offX=Math.cos(yaw+.9)*bend,offZ=Math.sin(yaw+.9)*bend,ix=vertices.length/3;
      for(let i=0;i<4;i++){const a=i/3,wd=(1-a)**.76,edge=offX*a*a,tip=offZ*a*a,c=dark.clone().lerp(light,.18+.61*a+R()*.21);vertices.push(x-u*wd+edge,a*h,z-v*wd+tip,x+u*wd+edge,a*h,z+v*wd+tip);colors.push(c.r,c.g,c.b,c.r*.97,c.g*.97,c.b*.96);if(i<3)indices.push(ix+2*i,ix+2*i+1,ix+2*i+2,ix+2*i+1,ix+2*i+3,ix+2*i+2);}
      if(h>.43&&R()>.80){const k=vertices.length/3,px=x+offX,pz=z+offZ,l=r(.035,.065),m=r(.004,.009),C=new T.Color(dry?0x9b8e70:0x999065);vertices.push(px-m,h*.94,pz,px+m,h*.95,pz,px+.8*m,h+l*.55,pz+.7*m,px-.4*m,h+l,pz-.4*m);for(let i=0;i<4;i++)colors.push(C.r,C.g,C.b);indices.push(k,k+1,k+2,k,k+2,k+3);}}
    for(let i=0;i<11;i++){const a=r(0,TAU),radius=r(.02,.38),x=Math.cos(a)*radius,z=Math.sin(a)*radius,h=r(.15,.54)*(1-.46*radius);blade(x,z,r(.007,.018),h,a+r(-.75,.75),r(.075,.22));}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();return g;}
  const vergeMat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:1,envMapIntensity:.42}),verges=[batch('Green fine-grass field edges',vergeGeometry(0),vergeMat),batch('Sun-dried verge grass and seed heads',vergeGeometry(1),vergeMat)];
  for(let j=0;j<2600;j++){const p=datum.pts[(fr(0,datum.pts.length-1))|0],sign=floraRand()<.42?-1:1,dev=fr(roadWidth+2.03,roadWidth+14)*sign,x=p.x+Math.cos(p.yaw)*dev,z=p.z-Math.sin(p.yaw)*dev;if(!usable(x,z,1.3,false)||fb(x*.13,z*.13)<.245)continue;
    const a=track.project(x,z);if(a.lateral<0&&((a.s>24&&a.s<107&&a.lateral> -11.1)||(a.s>433&&a.s<475&&a.lateral> -15.1)))continue;
    const q=fr(.38,1.13),ys=q*fr(.76,1.16),yaw=fr(0,TAU);if(!atWayside(x,z,.30))inst(verges[fb(x*.04,z*.042)<.53?1:0],x,ground(x,z)-.061,z,q,ys,q,yaw);}
  // Olive and vineyard rows give the interior land a cultivated scale and rhythm.
  const crop=coastArt?.ginestreVines?.(T,{low});
  const vineGeo=crop?.geometry??treeGeometry('vine',111);
  const vineMaterial=crop?.material??treeMat;
  const vines=batch('Low terraced grapevines',vineGeo,vineMaterial), post=batch('Trellis posts',box,standard(0x71644e));
  const roadVines=batch('Costa della Vigna / low productive grapevines',vineGeo,vineMaterial);
  const artisanVines=batch('Vigneti della Costa / tiered cultivated vines',vineGeo,vineMaterial);
  // The distant view only needs the thin dark cypress silhouette; equivalent
  // full near foliage is ~4.6k triangles/tree. Tapered geometry carries actual
  // trunk and foliage and uses the same local rendering group.
  const chapelCypresses=batch('San Rocco / slender cypresses',treeGeometry('cypress',541),treeMat);
  const waysides=buildWaysides(T,group,track,waysideSites,bed,{
   addVine:(x,y,z,sx,sy,sz,yaw,variant)=>inst(artisanVines,x,y,z,sx,sy,sz,yaw,tint(.86+.04*variant,.025-.005*variant)),
   addTree:(x,y,z,size,yaw)=>inst(chapelCypresses,x,y-.03,z,size*.86,size,size*.91,yaw,tint(.93,.01))
  });
  function plantCoast(x,z,k,size,az,sty={},garden=false){
    if((!garden&&!usable(x,z,k==='olive'?3.6:1.4))||atWayside(x,z,size*.36,k==='olive')||k==='olive'&&overlaps(x,z,size))return false;
    const tone=new T.Color(sty.tint??0xb9bec0);tone.lerp(new T.Color(0xffffff),k==='olive'?.61:.52);
    const variant=((Math.round(x*7)^Math.round(z*9))&1);
    flora.plant(x,bed(x,z)-.015,z,k,size*(sty.sx||1),size,size*(sty.sz||1),az,tone,variant,false);
    return true;
  }
  const plantVine=(x,y,z,sx,sy,sz,az,shade)=>inst(roadVines,x,y,z,sx,sy,sz,az,tint(shade,.027));
  group.userData.coastDistricts=dressGinestre(T,group,{track,bed,coast,shoreMaterial,
   accept:(x,z,pad)=>usable(x,z,pad),plant:plantCoast,outerReefs:reefs.length===3,terraceSafe:coastArt?.ginestreTerraceSafe,
   vine:plantVine});
  const inlandTrees=grand?coastArt?.dressGinestreInland?.(T,group,track,bed,(x,z)=>datum.near(x,z).d,plantCoast,usable,low):null;
  if(coastArt){
   if(grand)coastArt.plantGinestreGrandCape?.(plantCoast,bed,usable,{low});
   coastArt.buildGinestreContourFarms?.(T,group,{bed,accept:usable,plant:plantCoast,vine:plantVine,shoreMaterial,low,grand});
   group.add(coastArt.makeGinestreHamlet(T,{bed,plant:(...args)=>plantCoast(...args,true)}));
   placeTornantiMaquis(track,plantCoast,{low});
   placeGinestrePineGroves(track,plantCoast,{low});
   group.userData.ginestreBankPlants=coastArt.recoverGinestreBanks?.(track,plantCoast,{low})??0;
  }
  const northFieldTask=grand&&coastArt?.mountGinestreNorthFields&&canLoadCoastal()
   ?coastArt.mountGinestreNorthFields(T,group,coastArt.planGinestreNorthFields(bed,usable,(x,z,size)=>!overlaps(x,z,size)),{low})
     .catch(e=>console.warn('Coastal field groves unavailable',e))
   :null;
  flora.seal();
  if(!deferFlora)finishCrowns();

  for(const [cx,cz,theta,rows,cols] of [[45,121,-.26,7,14],[83,-227,.11,7,15],[-92,-38,-.58,9,15],[185,125,.21,8,13]]){const cr=Math.cos(theta),sr=Math.sin(theta);for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){const a=(i-rows/2)*3.7,b=(j-cols/2)*2.1,x=cx+cr*a+sr*b,z=cz-sr*a+cr*b;if(!usable(x,z,5,false)||x<coast(z)+18)continue;const y=ground(x,z),ys=rr(.89,1.34),t=tint(rr(.83,1.04),.015);if(atWayside(x,z,.80))continue;inst(vines,x,y+.16,z,1.13,ys,1.77,theta,t);if(j%5===0)inst(post,x+.22,y+.75,z,.10,1.55,.11,theta);}}
  const rockBase=new T.IcosahedronGeometry(1,1);const rp=rockBase.getAttribute('position'),rockUV=rockBase.getAttribute('uv'),rc=[];for(let i=0;i<rp.count;i++){const x=rp.getX(i),y=rp.getY(i),z=rp.getZ(i),r=.79+.35*n2(4*x+6*z,2.8*y);const relief=(n2(6*x+3*z,11*y)-.5)*.072;const bed=Math.min(.68+.19*x-.105*z,y*r+relief);rp.setXYZ(i,x*r,bed,z*r);rockUV.setXY(i,x*.34+z*.11+bed*.16,z*.37+bed*.38);const c=lerp(.70,1,clamp(bed*.64+.5))*(.96+.065*n2(x*7+z*4,bed*18));rc.push(c,c*.985,c*.954);}rockBase.setAttribute('color',new T.Float32BufferAttribute(rc,3));rockBase.computeVertexNormals();const chipMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.94});const rocks=batch('Weathered limestone outcrops',rockBase,chipMaterial);
  surfaceReady.then(ok=>{if(ok&&groundMat.userData.shoreTile){chipMaterial.map=groundMat.userData.shoreTile;chipMaterial.color.setRGB(1.27,1.26,1.24);chipMaterial.needsUpdate=true;}});
  for(let j=0;j<490;j++){const z=rr(-847,1008),x=coast(z)+rr(-35,18),y=ground(x,z),r=rr(.5,3.4);if(y<-23||datum.near(x,z).d<roadWidth+2.7||atVilla(x,z,.7*r))continue;const color=[0x969286,0x858077,0xa39b8a,0x726f69][~~rr(0,4)],sx=r*rr(1.02,1.8),sy=r*rr(.5,1),sz=r*rr(.93,1.35),yaw=rr(-3,3),rx=rr(-.21,.19),rz=rr(-.12,.12);
    const adjoining=!!flyschShape&&((z>87&&z<187)||(z>236&&z<445)||grand&&z>610);
    if(!atWayside(x,z,.65*r))inst(rocks,x,adjoining?bed(x,z)-r*.26:y-.16*r,z,sx,adjoining?sy*.56:sy,sz,yaw,color,rx,rz);}
  for(let j=0;j<315;j++){const p=datum.pts[~~(rr(0,datum.pts.length-1))],dev=rr(10.2,37)*(random01()<.5?-1:1),x=p.x+Math.cos(p.yaw)*dev,z=p.z-Math.sin(p.yaw)*dev;if(!usable(x,z,2.6,false))continue;const r=rr(.15,1.16),sx=r*rr(1.1,1.72),sy=r*rr(.4,.69),sz=r*rr(.91,1.29),yaw=rr(0,TAU),c=random01()<.5?0x959082:0x8d8a7b;if(!atWayside(x,z,.65*r))inst(rocks,x,(grand?bed(x,z):ground(x,z))-r*.16,z,sx,sy,sz,yaw,c);}
  // Real photo-mapped, gently tilted ledges follow the coast line and rideable
  // roadside slope. Do not sprinkle isolated boulders across the playable ribbon.
  const mediumRand=random(0x198cb739),mr=(a,b)=>lerp(a,b,mediumRand()),rockSites=[],grassSites=[[],[],[]],motionBasis=new T.Matrix4();
  const normal=new T.Vector3(),orient=new T.Quaternion(),localYaw=new T.Quaternion(),up=new T.Vector3(0,1,0),point=new T.Vector3(),scale=new T.Vector3();
  function surfaceMatrix(x,z,az,sx,sy,sz,embed=.03,seat=ground){const dx=(seat(x+.52,z)-seat(x-.52,z))/1.04,dz=(seat(x,z+.52)-seat(x,z-.52))/1.04;
    normal.set(-dx,1,-dz).normalize();orient.setFromUnitVectors(up,normal).multiply(localYaw.setFromAxisAngle(up,az));point.set(x,seat(x,z)-embed,z);scale.set(sx,sy,sz);return motionBasis.compose(point,orient,scale).clone();}
  for(let i=0;i<104;i++){const z=mr(-670,830),edge=mr(-20,12),x=coast(z)+edge,y=ground(x,z),q=datum.near(x,z);if(y<SEA-.7||q.d<roadWidth+9||atStop(x,z,7)||atVilla(x,z,5)||atWayside(x,z,2.2))continue;
    const az=Math.atan((coast(z+2)-coast(z-2))/4)+mr(-.39,.39),s=mr(.7,1.6);const recessed=grand&&z>610;
    rockSites.push([surfaceMatrix(x,z,az,s*mr(.77,1.12),s*mr(.68,1.19)*(recessed?.61:1),s,
      mr(.10,.34)+(recessed?.31:0),recessed?bed:ground),new T.Color().setRGB(mr(.88,1.08),mr(.88,1.05),mr(.89,1.04))]);}
  for(let i=0;i<43;i++){const s=mr(0,track.length),p=track.sample(s),side=mediumRand()<.61?1:-1,d=side*mr(roadWidth+6.5,roadWidth+16),x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
    if(!usable(x,z,4)||atStop(x,z,6)||atVilla(x,z,2.2))continue;const unit=mr(.48,.91);rockSites.push([surfaceMatrix(x,z,p.yaw+mr(-.19,.34),unit*mr(.70,1.1),unit*.83,unit,mr(.10,.32)),new T.Color().setScalar(mr(.90,1.06))]);}
  // At driving speed patches and gaps read more naturally than uniformly scattered
  // cards. A local compact range makes these dense clumps free beyond two bends.
  for(let i=0;i<290;i++){const s=mr(0,track.length),p=track.sample(s),side=mediumRand()<.67?1:-1,dev=side*mr(roadWidth+1.8,roadWidth+8.2),n=mediumRand()<.3?7:3;
    for(let j=0;j<n;j++){const off=mr(-3,3),d=dev+mr(-.92,.92),x=p.x+Math.cos(p.yaw)*d+Math.sin(p.yaw)*off,z=p.z-Math.sin(p.yaw)*d+Math.cos(p.yaw)*off;
      if(!usable(x,z,.95)||atStop(x,z,.7))continue;const type=mediumRand()<.59?(i%2===0?2:0):1,sz=(type===1?mr(1.5,2.85):mr(.90,2.28)),c=mr(.83,1.13);
      grassSites[type].push([surfaceMatrix(x,z,mr(0,TAU),sz*mr(.85,1.13),sz*mr(.50,.72),sz*mr(.87,1.13),.010),new T.Color().setRGB(c*mr(.82,.96),c*mr(.87,1.02),c*mr(.76,.91))]);}}
  if(grand)coastArt?.seatGinestreInlandVerge?.(track,bed,(x,z,pad)=>usable(x,z,pad),
    (x,y,z,size,yaw,shade)=>inst(rocks,x,y,z,size*1.31,size*.61,size*.97,yaw,shade>.46?0x8a8376:0x776f64),
    (x,z,size,yaw)=>grassSites[2].push([surfaceMatrix(x,z,yaw,size,size*.73,size,.015,bed),new T.Color(0xaaa185)]),{low});
  coastArt?.seatGinestreScarp?.(track,(x,z,az,sx,sy,sz,embed,tone)=>{
    if(usable(x,z,Math.max(4,sx*.72)))rockSites.push([surfaceMatrix(x,z,az,sx,sy,sz,embed,bed),new T.Color().setRGB(tone,tone*.97,tone*.91)]);
  },{low});
  coastArt?.seatGinestreRoadLedges?.(track,bed,usable,(x,z,az,sx,sy,sz,embed,tone)=>{
    rockSites.push([surfaceMatrix(x,z,az,sx,sy,sz,embed,bed),new T.Color().setRGB(tone,tone*.97,tone*.92)]);
  },{low,grand});
  coastArt?.seatGinestreCapeLedges?.(T,capes,track,bed,(site,litNormal,az,sx,sy,sz,embed,tone)=>{
    orient.setFromUnitVectors(up,litNormal.normalize()).multiply(localYaw.setFromAxisAngle(up,az));
    point.copy(site).addScaledVector(litNormal,-embed);
    scale.set(sx,sy,sz);
    rockSites.push([motionBasis.compose(point,orient,scale).clone(),new T.Color().setRGB(tone,tone*.97,tone*.92)]);
  },{low,level:SEA});
  const coastal=placeCoastMeshes(T,group,rockSites,grassSites,terrainScans);const landmarks={lighthouse:{x:lx,y:ly,z:lz},campanile:bellSite,villa:{x:villaX,y:villaY,z:villaZ,rot:villaRot},waysides};let coastPOI=null;
  const extra=()=>Promise.all([import('../../assets/terrain/port-coast98.mjs').then(m=>m.installRimessa(T,group,track,bed)),import('../../assets/terrain/region-poi.mjs').then(mod=>{const a=mod.installPOI(T,group,{id:'ginestre',track,datum,landmarks,groundY:ground});coastPOI=a.update;group.userData.v9Poi=a.stats;}),...(canLoadCoastal()?[import('../../assets/terrain/region-light.mjs').then(a=>a.limewash(T,stucco.mat))]:[])]);
  const defer=typeof window!=='undefined'&&typeof requestAnimationFrame==='function';const moreTask=defer?new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{const f=()=>resolve(extra().catch(e=>console.warn('Optional coastal landmark',e)));if(typeof requestIdleCallback==='function')requestIdleCallback(f,{timeout:1900});else setTimeout(f,0);}))) :extra();
  let understory;
  const understoryTask=canLoadCoastal()?import('../../assets/terrain/coast-understory/index.mjs').then(m=>{
   understory=m.mountCoastalUnderstory(T,group,track,bed,usable,{low,weather});
   return understory.ready;
  }).catch(e=>console.warn('Coastal understory unavailable',e)):null;
  const textureTasks=[surfaceReady,coastal.ready,flora.photoReady,moreTask,uplandTask,inlandTrees,crop?.ready,understoryTask,earlyCliffTask,northFieldTask];
  // Moored sailboats, not repeated giant ocean props: about 7 to 11m LOA.
  const sailMat=new T.MeshStandardMaterial({color:0xd9d7bc,roughness:.96,side:T.DoubleSide});
  for(const [bx,bz,len,rot] of [[-434,2,9,.20],[-546,215,10.8,-.64],[-397,-275,6.3,-.4],[-625,398,8.1,.54],[-788,-36,7.7,-.9]]){const boat=new T.Group();boat.position.set(bx,SEA+.29,bz);boat.rotation.y=rot;group.add(boat);
    const hull=[0,.10,-1, -.15,.04,-.59,.15,.04,-.59, -.16,.04,.35,.16,.04,.35, 0,.15,1, 0,-.05,-.52,0,-.08,.39];const hg=new T.BufferGeometry();hg.setAttribute('position',new T.Float32BufferAttribute(hull,3));hg.setIndex([0,2,6,0,6,1,1,6,3,3,6,7,2,4,6,4,7,6,3,7,5,4,5,7,0,1,2,1,3,2,3,4,2,3,5,4]);hg.computeVertexNormals();const hullMesh=new T.Mesh(hg,new T.MeshStandardMaterial({color:0xc9d0c3,roughness:.6,side:T.DoubleSide}));hullMesh.scale.set(len*.86,len*.76,len*.50);boat.add(hullMesh);
    const ag=new T.BufferGeometry();ag.setAttribute('position',new T.Float32BufferAttribute([0,0,0,.08,.04,.39,0,.93,0,0,.80,-.025,0,.035,-.03,.04,.04,-.40],3));ag.computeVertexNormals();const sails=new T.Mesh(ag,sailMat);sails.position.y=.4;sails.scale.setScalar(len);boat.add(sails);}
  // Split large vegetation batches spatially so bends and horizon culling are inexpensive.
  const lateCells=[],sp=track.sample(24),deferCells=quickArt&&typeof window!=='undefined'&&typeof requestAnimationFrame==='function';
  function placeCells(b,items){
    const o=new T.InstancedMesh(b.geo,b.mat,items.length);o.name=b.name;o.receiveShadow=true;
      o.castShadow=!/window|shutter|ironwork|cornice|reveal/i.test(b.name)&&!b.name.includes('grass')&&!b.name.includes('shr')&&!b.name.includes('grape')&&!b.name.includes('limestone')&&!b.name.includes('Trellis');
      for(let i=0;i<items.length;i++){const [m,c]=items[i];o.setMatrixAt(i,m);if(c)o.setColorAt(i,c);}o.instanceMatrix.needsUpdate=true;if(o.instanceColor)o.instanceColor.needsUpdate=true;o.computeBoundingBox();o.computeBoundingSphere();group.add(o);}

  for(const b of batches.values()){
    const cells=new Map();for(const item of b.list){const p=item[0].elements,cellX=Math.floor((p[12]+460)/320),cellZ=Math.floor((p[14]+730)/320),key=b.list.length>100?cellX+':'+cellZ:'all';if(!cells.has(key))cells.set(key,[]);cells.get(key).push(item);}

   for(const items of cells.values()){
    // Only postpone entire batches of distant *small* objects. Silhouettes, roofs,
    // lighthouse, roadside barriers and the spawning sector are always present.
    if(deferCells&&items.length>=8&&/shutter|window|ironwork|cornice|reveal|grape|trellis|grasses|verge|shale chips|weathered limestone/i.test(b.name)&&items.every(([m])=>{const e=m.elements;return (e[12]-sp.x)**2+(e[14]-sp.z)**2>127**2;}))lateCells.push([b,items]);else placeCells(b,items);
   }
  }
  let pendingCells=lateCells.length;group.userData.deferredCoastalCells=pendingCells;
  const lateTask=lateCells.length?new Promise(resolve=>{requestAnimationFrame(()=>requestAnimationFrame(()=>{
    const pump=()=>{const a=performance.now();let done=0;while(lateCells.length&&done<18){const pair=lateCells.shift();placeCells(...pair);done++;if(performance.now()-a>7)break;}
      group.userData.pendingCoastalCells=lateCells.length;if(!lateCells.length)resolve();else later();};
    const later=()=>{if(typeof requestIdleCallback==='function')requestIdleCallback(pump,{timeout:1200});else setTimeout(pump,9);};later();
  }));}):Promise.resolve();
  const tgt=new T.Vector3(Infinity,Infinity,Infinity),camForward=new T.Vector3(),sunVec=new T.Vector3(...sunlight).normalize();
  const shadowRight=new T.Vector3(0,1,0).cross(sunVec).normalize(),shadowUp=new T.Vector3().crossVectors(sunVec,shadowRight).normalize(),focus=new T.Vector3();
  const waysideVineMeshes=group.children.filter(o=>o.name===artisanVines.name),waysideChapelTrees=group.children.filter(o=>o.name===chapelCypresses.name);
  function update(time,camera){oceanMat.uniforms.clock.value=Number.isFinite(time)?time:0;if(!camera?.position)return;flora.update(camera);coastal.setWind?.(time);coastal.update(camera);coastPOI?.(time,camera);understory?.update(time,camera);
    for(const site of waysideSites){
      const q=waysides[site.id],dx=camera.position.x-site.x,dz=camera.position.z-site.z,near=dx*dx+dz*dz<170*170;
      q.mesh.visible=near;if(q.plaque)q.plaque.visible=near;if(site.id==='vineyard')for(const o of waysideVineMeshes)o.visible=near;if(site.id==='chapel')for(const o of waysideChapelTrees)o.visible=near;
    }
    if(camera.getWorldDirection)camera.getWorldDirection(camForward);else camForward.set(0,0,0);
    focus.copy(camera.position).addScaledVector(camForward,15);focus.y-=3+camForward.y*15;
    // Snap orthographic shadow camera in the light's screen plane (not world X/Z
    // blocks). Moving the map by whole texels keeps static shadows locked to the
    // same world-space samples when the camera follows the car around a bend.
    const cam=light.shadow.camera,gridX=(cam.right-cam.left)/Math.max(1,light.shadow.mapSize.x),gridY=(cam.top-cam.bottom)/Math.max(1,light.shadow.mapSize.y);
    const x=Math.round(focus.dot(shadowRight)/gridX)*gridX,y=Math.round(focus.dot(shadowUp)/gridY)*gridY,z=Math.round(focus.dot(sunVec)/4)*4;
    if(tgt.x!==x||tgt.y!==y||tgt.z!==z){tgt.set(x,y,z);light.target.position.copy(shadowRight).multiplyScalar(x).addScaledVector(shadowUp,y).addScaledVector(sunVec,z);light.position.copy(light.target.position).addScaledVector(sunVec,144);light.target.updateMatrixWorld();light.updateMatrixWorld();}}
  update(0,{position:new T.Vector3(datum.pts[0].x,datum.pts[0].y+4,datum.pts[0].z)});
  const scansReady=Promise.all([...textureTasks,lateTask]).then(result=>{
   bakeGroundCover(T,group,groundMat,renderedGroundY,track);
   return result;
  });
  return {group,sky,flora,scansReady,sun:light,sea:seaMesh,groundY:(x,z)=>ground(x,z),renderedGroundY,groundVertexAt,landmarks,update};
}
