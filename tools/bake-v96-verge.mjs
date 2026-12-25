// Build-time only. Run from the game source root, never imported by the game.
import fs from 'node:fs';import {gzipSync}from'node:zlib';import{pathToFileURL}from'node:url';import{resolve}from'node:path';
const base=pathToFileURL(resolve(process.argv[2]||'.')+'/'),imp=x=>import(new URL(x,base));
const [T,{createTrack},{createTerrain},{bayinRiverFrame}]=await Promise.all(['vendor/three/build/three.module.js','src/world/track.mjs','src/world/terrain.mjs','assets/track/routes.mjs'].map(imp));
const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x));
function hash(a,b,c){let h=Math.imul(a|0,1597334677)^Math.imul(b|0,3812015801)^Math.imul(c|0,2798796415);h=Math.imul(h^(h>>>16),2246822507);h=Math.imul(h^(h>>>13),3266489909);return((h^(h>>>16))>>>0)/4294967296;}
for(const id of process.argv.slice(3).length?process.argv.slice(3):['bayin','akina']){
const bay=id==='bayin',sc=new T.Scene(),track=createTrack(T,sc,{circuitId:id,quickArt:true}),world=createTerrain(T,sc,track,{quickArt:true}),groundY=world.renderedGroundY,river=bay?bayinRiverFrame(track):null,stencil=15;
 // Hash route and ecology sector once per 4m. Avoid per-grass track.project (~thousands
 // of line tests) or rereading distant ground when the viewpoint moves one metre.
 const steps=Math.ceil(track.length/3.5),stage=[];for(let i=0;i<steps;i++){const s=i/steps*track.length,p=track.sample(s);stage.push([p.x,p.z,p.y,s]);}
 const bins=new Map();for(let i=0;i<stage.length;i++){const a=stage[i],b=stage[(i+1)%stage.length],lx=Math.floor((Math.min(a[0],b[0])-48)/stencil),hx=Math.floor((Math.max(a[0],b[0])+48)/stencil),lz=Math.floor((Math.min(a[1],b[1])-48)/stencil),hz=Math.floor((Math.max(a[1],b[1])+48)/stencil);
  for(let cx=lx;cx<=hx;cx++)for(let cz=lz;cz<=hz;cz++){const key=cx+cz*65536;let vv=bins.get(key);if(!vv)bins.set(key,vv=[]);vv.push(i);}
 }
 function measure(x,z,ls){let dd=1e10,S=0;for(let j=0;j<ls.length;j++){const i=ls[j],a=stage[i],b=stage[(i+1)%stage.length],dx=b[0]-a[0],dz=b[1]-a[1],u=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz+1e-8)),d=(x-a[0]-dx*u)**2+(z-a[1]-dz*u)**2;if(d<dd){dd=d;S=a[3]+u*(track.length/steps);}}return [Math.sqrt(dd),S/track.length];}
 const turfTint=bay?[0x9fae79,0xacb185,0xa1ad7d,0x98a879,0xbac092,0xb4b584]:[0x849981,0x889a82,0x90a58b,0x799074];
 const bushTint=bay?[0x697e55,0x718b65,0x9b9663,0x87915c,0x788766]:[0x567053,0x6d805f,0x8a946c,0x728262,0x546c56];
 function patch(x,z){return .47+.23*Math.sin(.112*x+.072*z+1.8*Math.sin(.037*z))+.19*Math.cos(.115*z-.042*x+.7*Math.cos(.119*x))+.11*Math.sin(.24*z-.18*x);}
 function rootGround(x,z,r){const y=groundY(x,z),slope=Math.max(Math.abs(groundY(x+r,z)-y),Math.abs(groundY(x-r,z)-y),Math.abs(groundY(x,z+r)-y),Math.abs(groundY(x,z-r)-y))/r;return [y,slope];}
 function tile(cx,cz,grassOnly){const cell=cx+cz*65536,k=cell*2+(grassOnly?1:0);const p={sod:[],shrub:[]},ls=bins.get(cell);if(!ls)return p;
  const put=(key,x,y,z,w,h,l,a,col)=>{p[key].push([x,y,z,w,h,l,a,col]);};
  if(grassOnly)for(let j=0;j<90;j++){const x=(cx+(j%9+hash(cx,cz,j*7+1))/9)*stencil,z=(cz+(Math.floor(j/9)+hash(cx,cz,j*7+2))/10)*stencil,t=measure(x,z,ls),dist=t[0],s=t[1],cover=patch(x,z),water=river?.at(x,z);if(dist<track.width+2.6||dist>36||water&&Math.abs(water.d)<water.width+.85)continue;
   // Groups are densest behind the roadside gravel verge, not an even grid or 2-D strip.
   const season=bay&&s>.36&&s<.73,moist=water&&Math.abs(water.d)<water.width+25;let prob=(bay?.79:.41)*clamp(.51+cover*.74)*(dist<22?1:.56)*(season?.45:1)*(moist?1.20:1);if(hash(cx,cz,j*7+3)>prob)continue;const [Y,sl]=rootGround(x,z,.50);if(sl>(bay?1.05:1.40))continue;
   const h=(bay?.59:.50)+(bay?.45:.36)*hash(cx,cz,j*7+4),w=(bay?1.22:1.04)*(.80+.64*hash(cx,cz,j*7+5));put('sod',x,Y-.055,z,w,h,w*(.94+.20*hash(cx,cz,j*7+6)),hash(cx,cz,j*7)*6.28,turfTint[Math.floor(hash(cx,cz,j+98)*turfTint.length)]);}
  else {
  // Ecotones form elliptical, overlapping colonies, not independent 1 m shrubs
  // regularly scattered over every shoulder tile. Seed cells are in world space
  // and are independent of culling tiles. Sparse seed dispersion leaves open space.
  const pitch=bay?22:17,lc=Math.floor((cx+.5)*stencil/pitch),lz=Math.floor((cz+.5)*stencil/pitch);
  for(let a=lc-1;a<=lc+1;a++)for(let b=lz-1;b<=lz+1;b++){
   const bx=(a+.15+.71*hash(a,b,57))*pitch,bz=(b+.1+.78*hash(a,b,65))*pitch,tol=river?.at(bx,bz),nearWater=tol&&Math.abs(tol.d)<tol.width+43;
   const shape=hash(a,b,2938),pop=hash(a,b,7701),spread=hash(a,b,6647);
   if(pop>(bay?(nearWater?.79:.56):.77))continue;
   const pattern=hash(a,b,1726),angle=bay?(-.49+.9*shape):6.28*shape,
    nx=Math.cos(angle),nz=Math.sin(angle),rad=3.4+7.8*spread,wide=1.9+4.7*hash(a,b,6648);
   const n=Math.round((bay?4:7)+10*pattern+9*Number(nearWater||false));
   for(let j=0;j<n;j++){const u=hash(a,b,580+j*7)*6.28,dr=Math.sqrt(hash(a,b,589+j*7)),du=Math.cos(u)*dr*rad,dv=Math.sin(u)*dr*wide,x=bx+du*nx-dv*nz,z=bz+du*nz+dv*nx;
    if(Math.floor(x/stencil)!==cx||Math.floor(z/stencil)!==cz)continue;const [d,s]=measure(x,z,ls),ww=river?.at(x,z);
    if(d<track.width+4.85||d>48||ww&&Math.abs(ww.d)<ww.width+1.7||bay&&s>.53&&s<.72&&dr>.61)continue;
    const [Y,sl]=rootGround(x,z,.78);if(sl>(bay?1.19:1.47))continue;
    const cohort=clamp(.33+.66*(1-dr)+.37*hash(a,b,591+j*7)),se=hash(a,b,j*7+868);let w=(.55+1.76*cohort)*(nearWater?1.16:1),h=bay?(nearWater?.34+.68*cohort:.15+.58*cohort):.31+.91*cohort;
    if(se>.79){w*=.63;h*=1.48;}else if(se<.23){w*=1.26;h*=.71;}put('shrub',x,Y-.085-.10*sl,z,w,h,w*(.68+.42*hash(a,b,595+j*7)),6.28*hash(a,b,596+j*7),bushTint[Math.floor(hash(a,b,597+j*7)*bushTint.length)]);
   }
  }}
  return p;
 }

 const hist=[0,0],tiles=[];for(const key of bins.keys()){const cz=Math.round(key/65536),cx=key-cz*65536,grass=tile(cx,cz,true).sod,bush=tile(cx,cz,false).shrub;if(!grass.length&&!bush.length)continue;tiles.push([cx,cz,grass,bush]);hist[0]+=grass.length;hist[1]+=bush.length;}
const file=Buffer.alloc(8+tiles.length*8+hist.reduce((a,b)=>a+b,0)*9);file.write('ECO1',0);file.writeUInt32LE(tiles.length,4);let off=8;
for(const [cx,cz,G,B]of tiles){file.writeInt16LE(cx,off);file.writeInt16LE(cz,off+2);file.writeUInt16LE(G.length,off+4);file.writeUInt16LE(B.length,off+6);off+=8;
for(const [seq,palette]of[[G,turfTint],[B,bushTint]])for(const [x,y,z,sx,sy,sz,a,col]of seq){file[off]=Math.round((x/stencil-cx)*255);file[off+1]=Math.round((z/stencil-cz)*255);file.writeInt16LE(Math.round(y*110),off+2);file[off+4]=Math.round(sx*64);file[off+5]=Math.round(sy*64);file[off+6]=Math.round(sz*64);file[off+7]=Math.round(a/6.28318531*255);file[off+8]=palette.indexOf(col);off+=9;}}
const data=gzipSync(file,{level:9});fs.writeFileSync(new URL('assets/terrain/regions/'+id+'-ecology.bin.gz',base),data);console.log({id,tiles:tiles.length,grass:hist[0],shrubs:hist[1],bytes:data.length});}
