import {ridgeSettlements,ridgePlots,ridgeBuildingFootprint} from './ginestre-ridge-plan.mjs';
import {makeGinestreFieldHomes} from './ginestre-hamlet.mjs';
import {rubbleFace,stoneBuffer,stoneMaterial,sealMasonry} from '../track/ginestre-masonry.mjs';
import {ginestreVines} from './ginestre-vines.mjs';
import {canLoadCoastal} from './coastal-scans.mjs';

const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
function ease(a,b,x){
 const k=clamp((x-a)/(b-a));
 return k*k*(3-2*k);
}
const seeded=(seed)=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);

const plotBasis=ridgePlots.map(field=>({...field,c:Math.cos(field.az),s:Math.sin(field.az)}));
const pads=ridgeSettlements.flatMap(({homes,tower})=>tower?[...homes,[tower[0],tower[1],5,5,tower[2]]]:homes);
const woods=[
 // Continuous dark pine shoulders above the northern bench and at the exit.
 [284,943,67,50,.38,32],[318,989,55,69,.64,42],[369,1003,75,45,.17,39],
 [425,970,76,48,.21,46],[456,913,60,61,-.37,41],[493,865,55,37,.62,32],
 [524,802,50,56,-.59,35],[535,736,48,54,.32,38],[505,665,65,45,.19,37],
 [439,646,50,44,-.31,33],[397,636,46,44,.58,28],[262,625,41,46,.42,19],
 [134,654,51,39,.69,23],[77,632,49,40,.26,20],[27,601,36,35,.72,17],
];
const world=(plot,u,v)=>[plot.x+plot.c*u-plot.s*v,plot.z+plot.s*u+plot.c*v];
function uv(plot,x,z){
 const dx=x-plot.x,dz=z-plot.z;
 return [dx*plot.c+dz*plot.s,-dx*plot.s+dz*plot.c];
}
const bend=(u)=>1.47*Math.sin(u*.068)+.89*Math.sin(u*.021);
const line=(plot,u,tier)=>tier*plot.step+bend(u)+.29*tier*Math.cos(u*.097);
const elevation=(plot,u,tier)=>plot.base+plot.dy*tier+
 .029*u+2.17*Math.sin(u*.014)+.70*Math.cos(u*.056+.33*tier);

// Two shallow cuts descend through the abandoned hillside courses. The same
// cut controls the bank height and gaps in the dry stone.
function runoff(u,v){
 const west=u+17+4.4*Math.sin(v*.086),east=u-16+3.8*Math.cos(v*.120);
 return Math.max(Math.exp(-((west/3.9)**2)),.83*Math.exp(-((east/4.2)**2)));
}

export function gradeGinestreRidgeReach(x,z,height,distance,width){
 if(distance<=width+10||x<0||x>590||z<485||z>1072)return height;
 const good=ease(width+10,width+28,distance);
 // A single limestone spur carries the coastal houses, and tapers into the
 // existing valley and shelf on both ends. Its base stays outside the road.
 const promontory=9.7*Math.exp(-(((x-77)/57)**2+((z-539)/31)**2));
 let ground=height+promontory*good;
 for(const plot of plotBasis){
  if(Math.abs(x-plot.x)>plot.span*.73+53||Math.abs(z-plot.z)>plot.span*.73+53)continue;
  const [u,v]=uv(plot,x,z);
  const cross=v-bend(u);
  if(Math.abs(u)>plot.span*.59||cross< -5||cross>plot.tiers*plot.step+5)continue;
  const t=clamp(cross/plot.step,0,plot.tiers-.10);
  const tier=Math.min(plot.tiers-1,Math.floor(t)),part=t-tier;
  const gate=(1-ease(plot.span*.40,plot.span*.58,Math.abs(u)))*
   ease(-5,2,cross)*(1-ease(plot.tiers*plot.step-3,plot.tiers*plot.step+4,cross));
  const scour=plot.weathered?1.37*runoff(u,cross):0;
  const target=elevation(plot,u,tier)+plot.dy*.13*part-scour;
  ground+=clamp(target-ground,-7.8,6.7)*gate*good;
 }
 let pad=0,weight=0;
 for(const [a,b,w,d,level] of pads){
  if(Math.abs(x-a)>d+5||Math.abs(z-b)>w+6)continue;
  const r=Math.hypot((x-a)/(d*.56+3.7),(z-b)/(w*.66+4.1));
  const reach=1-ease(.51,1.27,r);
  if(reach>weight){pad=level;weight=reach;}
 }
 return ground+clamp(pad-ground,-7.1,6.9)*weight*good;
}

export function paintGinestreRidgeReach(T){
 const earth=new T.Color(0x998066),olive=new T.Color(0x6c6b49),shale=new T.Color(0x8e8170),needleFloor=new T.Color(0x4f5f43);
 return (colour,x,z)=>{
  if(x<0||x>590||z<485||z>1072)return;
  let cover=0;
  for(const [cx,cz,a,b] of woods){
   if(Math.abs(x-cx)>1.11*a||Math.abs(z-cz)>1.11*b)continue;
   const shape=Math.hypot((x-cx)/a,(z-cz)/b);
   const brush=.13*Math.sin(x*.101+z*.174)+.09*Math.cos(x*.138-z*.051);
   cover=Math.max(cover,(1-ease(.21,1.0,shape+brush))*.64);
  }
  colour.lerp(needleFloor,cover);

  for(const plot of plotBasis){
   if(Math.abs(x-plot.x)>plot.span*.72+49||Math.abs(z-plot.z)>plot.span*.72+49)continue;
   const [u,v]=uv(plot,x,z),t=(v-bend(u))/plot.step;
   if(t<0||t>=plot.tiers||Math.abs(u)>plot.span*.52)continue;
   const grade=(1-ease(plot.span*.32,plot.span*.52,Math.abs(u)))*.62;
   const edge=.50+.50*Math.cos(2*Math.PI*(t-.13)+.13*Math.sin(.113*u));
   colour.lerp(plot.crop==='vines'?earth:olive,grade*(.62+.25*edge));
   colour.lerp(shale,.13*edge*grade);
  }
 };
}

function writer(T){
 const p=[],c=[],uvs=[],i=[],colour=new T.Color();
 function polygon(points,tint,light=1){
  const first=p.length/3;
  colour.setHex(tint).multiplyScalar(light);
  for(const [x,y,z] of points){
   p.push(x,y,z);c.push(colour.r,colour.g,colour.b);
   uvs.push((x+.56*z)*.31,(z-.23*x+y*.35)*.33);
  }
  for(let j=1;j+1<points.length;j++)i.push(first,first+j,first+j+1);
 }
 function seal(name,parent,material){
  if(!i.length)return;
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(c,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geo.setIndex(i);geo.computeVertexNormals();geo.computeBoundingSphere();
  const mesh=new T.Mesh(geo,material);mesh.name=name;mesh.receiveShadow=true;parent.add(mesh);
  return mesh;
 }
 return {polygon,seal};
}

function dressTower(T,parent,bed,site,material){
 const [x,z,,height,az]=site;
 const cs=Math.cos(az),sn=Math.sin(az),h=2.05;
 const y=bed(x,z)+.17;
 const seat=Math.min(bed(x-2,z-2),bed(x+2,z-2),bed(x-2,z+2),bed(x+2,z+2))-.33-y;
 const g=writer(T);
 const pt=(a,b,c)=>[x+cs*a-sn*c,y+b,z+sn*a+cs*c];
 const wall=(a,b,end,from,to,tint,shade)=>g.polygon([a(from,end),a(to,end),a(to,b),a(from,b)],tint,shade);
 for(let side=0;side<4;side++){
  const at=(u,v)=>{const [a,b]=[[u,-h],[h,u],[-u,h],[-h,-u]][side];return pt(a,v,b);};
  const dark=side%2?.79:.91;
  wall(at,height*.65,seat,-h,h,0xa6977c,dark);
  for(const [u,v] of [[-h,-.76],[.76,h]])wall(at,height-.6,height*.65,u,v,0xa9a18a,dark);
  wall(at,height,height-.83,-h,h,0x9b8b75,dark);
  const sill=height*.65,head=height-.77,radius=.765;
  for(let i=0;i<8;i++){
   const r=Math.PI*i/8,t=Math.PI*(i+1)/8,next=angle=>at(Math.cos(angle)*radius,head-.92+.86*Math.sin(angle));
   g.polygon([next(r),next(t),at(Math.cos(t)*radius,head),at(Math.cos(r)*radius,head)],0xaa9b81,dark);
  }
  g.polygon([at(-.84,sill),at(.84,sill),pt(0,sill,0)],0x726450,.73);
 }
 for(const [a,b,c,d] of [[-h,-h,h,-h],[h,-h,h,h],[h,h,-h,h],[-h,h,-h,-h]])
  g.polygon([pt(a*1.15,height,b*1.15),pt(c*1.15,height,d*1.15),pt(0,height+2.1,0)],0x665a51,.93);
 const m=g.seal('Ginestre / stone bell tower and open belfry',parent,material);
 if(m)m.castShadow=true;
}

// Stone-pine crowns seen on the opposing ridge. A trunk and several
// changing, interleaved domes give the belt a solid silhouette and shadow
// sides. Grounded near trees still use Ginestre's high-detail branch fittings.
function pineBeltGeometry(T,low){
 const points=[],colours=[],indices=[];
 const shade=new T.Color(),loam=new T.Color(0x655748);
 const sides=low?7:10;
 function stem(ax,ay,az,bx,by,bz,r0,r1){
  const a=new T.Vector3(ax,ay,az),b=new T.Vector3(bx,by,bz),dir=b.clone().sub(a).normalize();
  const right=new T.Vector3(0,0,1).cross(dir).normalize(),forward=dir.clone().cross(right);
  const first=points.length/3;
  for(let j=0;j<2;j++){
   const p=j?b:a,r=j?r1:r0;
   for(let k=0;k<5;k++){
    const angle=k*2*Math.PI/5;
    const q=p.clone().addScaledVector(right,r*Math.cos(angle)).addScaledVector(forward,r*Math.sin(angle));
    points.push(q.x,q.y,q.z);
    const tone=.73+.24*(.5+.5*Math.cos(angle+1));
    colours.push(loam.r*tone,loam.g*tone,loam.b*tone);
    if(j===0){
     const next=first+(k+1)%5;
     indices.push(first+k,next,first+k+5,next,next+5,first+k+5);
    }
   }
  }
 }
 function bough(cx,cy,cz,rx,ry,rz,seed){
  const first=points.length/3,rootish=seed%2===0;
  const rings=[[-.42,.27],[-.20,.76],[.16,1.0],[.52,.66],[.73,.22]];
  const nearRings=low?[rings[0],rings[2],rings[4]]:rings;
  for(const [j,[level,r]] of nearRings.entries())for(let k=0;k<sides;k++){
   const q=(k+seed*.32)*2*Math.PI/sides;
   const lobe=.91+.13*Math.sin(k*3.21+seed*.61)+.08*Math.sin(k*1.71+j*.81);
   points.push(cx+rx*r*lobe*Math.cos(q)+j*.011,cy+ry*(level+.14*Math.sin(k*1.77+seed*.44)),
               cz+rz*r*lobe*Math.sin(q)-j*.006);
   const tone=(.73+.41*j/(nearRings.length-1))*(.85+.21*Math.sin(k*1.14+seed)**2);
   shade.setHex(rootish?0x405338:0x526442).multiplyScalar(tone);
   colours.push(shade.r,shade.g,shade.b);
   if(j+1<nearRings.length){
    const a=first+j*sides+k,b=first+j*sides+(k+1)%sides;
    indices.push(a,a+sides,b,b,a+sides,b+sides);
   }
  }
  for(let k=1;k<sides-1;k++){
   const top=first+(nearRings.length-1)*sides;
   indices.push(first,first+k,first+k+1,top,top+k+1,top+k);
  }
 }
 stem(0,-.055,0,.036,.88,-.033,.046,.012);
 for(let j=0;j<(low?5:7);j++){
  const a=j*2.39996,height=.76+.116*Math.sin(j*1.92+.33),reach=.23+.14*Math.sin(j*2.18+.75)**2;
  const x=Math.cos(a)*reach+.043,z=Math.sin(a)*reach-.026;
  stem(.017,.44+j*.021,-.019,x,height-.065,z,.021,.006);
  bough(x,height,z,.218+.065*Math.sin(j*1.74)**2,.206+.092*Math.sin(j*2.3)**2,
        .173+.062*Math.cos(j*.84)**2,j+27);
 }
 bough(.05,.94,-.061,.29,.226,.27,841);
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(points,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colours,3));
 g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
 return g;
}

export function buildGinestreRidgeReach(T,root,track,bed,plant,accept,low){
 const group=new T.Group();group.name='Ginestre / Colli tra le Baie';root.add(group);
 const stones=stoneMaterial(T);
 const soil=new T.MeshStandardMaterial({vertexColors:true,roughness:.99,side:T.DoubleSide,envMapIntensity:.23});
 const paved=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,side:T.DoubleSide,envMapIntensity:.29});
 const roadClear=(x,z,d)=>Math.abs(track.project(x,z).lateral)>track.width+d;
 let houses=0,forest=0,wallMetres=0,rows=0;
 for(const cluster of ridgeSettlements){
  const sites=cluster.homes.filter(([x,z,w,d])=>roadClear(x,z,Math.hypot(w,d)*.72+10))
   .map(([x,z,w,d,,floors,az],i)=>({
    x,z,w,d,floors,az,paint:[0xa68f79,0xa27863,0xbca780,0xad9b83,0xa18169,0xa99175][i%6],
    roof:[0x805a47,0x765148,0x73645b,0x7e6252][i%4],
   }));
  if(!sites.length)continue;
  const rebuilt=cluster.name==='Riva del Belvedere'&&canLoadCoastal()&&typeof DecompressionStream==='function';
  if(!rebuilt){
   const buildings=makeGinestreFieldHomes(T,{bed,sites,low,name:cluster.name,middleDistance:true});
   group.add(buildings);houses+=sites.length;
  }
  if(cluster.tower)dressTower(T,group,bed,cluster.tower,paved);
  const lane=writer(T);
  for(const path of cluster.lanes)for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),count=Math.ceil(len/1.4);
   for(let j=0;j<count;j++){
    const points=[];
    for(const [t,side] of [[j/count,-1],[(j+1)/count,-1],[(j+1)/count,1],[j/count,1]]){
     const x=a[0]+dx*t-dz/len*side,z=a[1]+dz*t+dx/len*side;
     points.push([x,bed(x,z)+.051,z]);
    }
    lane.polygon(points,j%3===0?0x827764:0x8d806b,.88);
   }
  }
  lane.seal('Ginestre / stone alley network at '+cluster.name,group,paved);
 }
 const crop=ginestreVines(T,{low}),vines=[];
 for(const plot of plotBasis){
  const data=stoneBuffer(),soilMesh=writer(T),random=seeded(plot.seed);
  for(let tier=0;tier<plot.tiers;tier++){
   const start=-plot.span*.50+tier*4.1+(plot.stagger?5*Math.sin(tier*2.14):0);
   const end=plot.span*.50-tier*3.6+(plot.stagger?6*Math.cos(tier*2.83):0);
   const v=u=>line(plot,u,tier);
   const keep=u=>{
    const [x,z]=world(plot,u,v(u));
    if(plot.weathered&&runoff(u,v(u))>.62)return false;
    if(plot.stagger&&Math.abs(u-(18-6.7*tier))<3.0+1.9*Math.sin(tier+1))return false;
    return Math.abs(u-(-18+tier*3.5))>2.0&&roadClear(x,z,13)&&!ridgeBuildingFootprint(x,z,1.7);
   };
   const high=plot.dy>0?1:-1;
   rubbleFace(T,data,{start,end,pitch:low?1.56:1.23,height:2,rows:low?2:3,seed:plot.seed+tier*19,backed:true,keep,
    point:(u,t,relief)=>{
     const [x,z]=world(plot,u,v(u)-high*relief);
     const a=bed(...world(plot,u,v(u)-2.35*high)),b=bed(...world(plot,u,v(u)+1.15*high));
     const on=bed(x,z),bottom=Math.min(a,on)-.42;
     const previous=bed(...world(plot,u-5,v(u-5)+1.05*high));
     const next=bed(...world(plot,u+5,v(u+5)+1.05*high));
     const smoothCap=.50*b+.25*previous+.25*next+.40;
     const endSettle=Math.min(ease(start,start+8,u),1-ease(end-7,end,u));
     const spread=plot.weathered?(1-.76*runoff(u,v(u)))*endSettle:1;
     const top=clamp(smoothCap,on+.16+.11*spread,on+.24+spread*(plot.stagger?1.40:2.41));
     return [x,bottom+(top-bottom)*t,z];
    }});
   const section=[.64,2.24,4.1,plot.step-.78],step=low?4.2:2.72;
   let prev=null;
   for(let u=start;u<=end+.1;u+=step){
    if(!keep(u)){prev=null;continue;}
    const profile=section.map(side=>{
     const [x,z]=world(plot,u,v(u)+side);
     return [x,bed(x,z)+.065,z];
    });
    if(prev)for(let j=1;j<section.length;j++){
     const shade=.84+.16*random();
     soilMesh.polygon([prev[j-1],profile[j-1],profile[j],prev[j]],plot.crop==='vines'?0x968269:0x817455,shade);
    }
    prev=profile;
    wallMetres+=step;
   }
   const spacing=plot.crop==='vines'?(low?3.9:2.6):(low?11.0:8.1);
   for(let u=start+2.2;u<end-2;u+=spacing){
    if(!keep(u)||random()<.13)continue;
    for(const side of plot.crop==='vines'?[2.7,5.25]:[3.65]){
     const [x,z]=world(plot,u+.53*(random()-.5),v(u)+side);
     if(!accept(x,z,2.3))continue;
     if(plot.crop==='vines')vines.push([x,bed(x,z)+.033,z,plot.az,random()]);
     else plant(x,z,'olive',3.4+2.0*random(),plot.az+random()*6.28,{sx:1.24,sz:1.13,tint:0xaabe94});
    }
   }
   rows++;
  }
  sealMasonry(T,group,'Ginestre / '+plot.name+' / drystone tiers',data,stones);
  soilMesh.seal('Ginestre / '+plot.name+' / worked bench',group,soil);
 }
 if(vines.length){
  const mesh=new T.InstancedMesh(crop.geometry,crop.material,vines.length),thing=new T.Object3D(),tone=new T.Color();
  mesh.name='Ginestre / vineyards on the upper estate';
  for(const [i,[x,y,z,az,t]] of vines.entries()){
   thing.position.set(x,y,z);
   thing.rotation.y=Math.PI/2-az;
   thing.scale.set(.95+.28*t,.82+.38*t,1.65+.29*t);
   thing.updateMatrix();mesh.setMatrixAt(i,thing.matrix);
   mesh.setColorAt(i,tone.setRGB(.88+.14*t,.94+.10*t,.81+.14*t));
  }
  mesh.computeBoundingSphere();mesh.receiveShadow=true;group.add(mesh);
 }
 const random=seeded(480399),planted=[],batches=[];
 const trees=pineBeltGeometry(T,low);
 const treeMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,envMapIntensity:.31,side:T.DoubleSide});
 const transform=new T.Object3D(),tint=new T.Color();
 for(const [x,z,w,h,az,count] of woods){
  const ct=Math.cos(az),st=Math.sin(az),stand=[];
  for(let i=0;i<count;i++){
   const theta=i*2.39996,scale=Math.sqrt((i+.42)/count);
   const a=scale*Math.cos(theta)*w+(random()-.5)*15,b=scale*Math.sin(theta)*h+(random()-.5)*12;
   const X=x+a*ct-b*st,Z=z+a*st+b*ct,age=random(),turn=random()*6.28;
   if(low&&i%3===2||!accept(X,Z,4.4)||!roadClear(X,Z,26)||
      planted.some(q=>(q[0]-X)**2+(q[1]-Z)**2<7.2**2))continue;
   const y=bed(X,Z);
   if(Math.hypot(bed(X+3,Z)-y,bed(X,Z+3)-y)>2.9)continue;
   if(plotBasis.some(p=>{
    const [u,v]=uv(p,X,Z),d=v-bend(u);
    return Math.abs(u)<p.span*.53&&d> -4&&d<p.step*p.tiers+5;
   }))continue;
   const height=4.3+6.9*age;
   if(!roadClear(X,Z,43)){
    if(!plant(X,Z,'pine',height,turn,{sx:1.15,sz:1.09,tint:0x9cae91}))continue;
   }else stand.push([X,y-.13,Z,height,turn,age]);
   forest++;planted.push([X,Z]);
  }
  if(!stand.length)continue;
  const batch=new T.InstancedMesh(trees,treeMaterial,stand.length);
  batch.name='Ginestre / rooted stone pine forest belt';
  batch.receiveShadow=true;
  for(const [i,[x,y,z,h,a,f]] of stand.entries()){
   transform.position.set(x,y,z);transform.rotation.y=a;
   transform.scale.set(h*(.96+.23*f),h,h*(1.12-.18*f));transform.updateMatrix();
   batch.setMatrixAt(i,transform.matrix);
   batch.setColorAt(i,tint.setRGB(.83+.33*f,.89+.26*f,.88+.21*f));
  }
  batch.computeBoundingSphere();batches.push(batch);
 }
 for(const batch of batches)group.add(batch);
 group.userData.reach={houses,forest,wallMetres:Math.round(wallMetres),rows,vines:vines.length};
 return crop.ready;
}
