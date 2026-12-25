// Original Fruita-inspired orchard on the final approach to the canyon crossing.
import {canLoadCoastal} from '../coastal-scans.mjs';
import {mountPlantBatches} from '../mesa-flora/index.mjs';
import {riverPlantSites} from '../mesa-flora/riparian.mjs';
import {barnShell,smokehouse} from './buildings.mjs';
import {ranchFinishes} from './finish.mjs';
import {fence,soils} from './yard.mjs';

const origin={x:-296.0,z:-278.4,yaw:-.82,station:2338};
export function ranchPlan(track,field,low=false){
 const site={...origin},c=Math.cos(site.yaw),s=Math.sin(site.yaw);
 site.world=(x,z)=>({x:site.x+c*x+s*z,z:site.z-s*x+c*z});
 site.localGround=(x,z)=>{const p=site.world(x,z);return field.ground(p.x,p.z);};
 const floor=[];
 for(let i=-3;i<=3;i++)for(let j=-4;j<=4;j++)floor.push(site.localGround(i*1.27,j*1.27));
 site.sill=Math.max(...floor)+.065;
 site.relief=Math.max(...floor)-Math.min(...floor);
 site.setback=field.near(site.x,site.z)?.d??0;
 if(!Number.isFinite(site.sill)||site.relief>3||site.setback<21||Math.abs(site.station-field.near(site.x,site.z)?.s)>22)
  return null;
 const ecology={track,ground:field.ground,near:field.near,low};
 const natural=riverPlantSites(ecology);
 const rows=[], colors=[0xbbbf9a,0xc0c29b,0x99a177,0xbbbd92,0xa7b386,0xb3b98f];
 for(let i=0;i<3;i++)for(let j=0;j<7;j++){
  if((i===0&&j===4)||(low&&i===2&&j===1))continue;
  const t=j/6;
  const a=-13.1-i*6.5+2.3*t*t+Math.sin(i*3.9+j*2.46)*.39;
  const b=-15.4+j*6.65+1.3*(i%2)+Math.cos(j*5.4-i*2.01)*.61;
  const {x,z}=site.world(a,b),y=field.ground(x,z);
  const dx=(field.ground(x+.7,z)-field.ground(x-.7,z))/1.4,dz=(field.ground(x,z+.7)-field.ground(x,z-.7))/1.4;
  if(Math.hypot(dx,dz)>.39||natural.some(tree=>Math.hypot(tree.x-x,tree.z-z)<2.75)||field.near(x,z)?.d<17)
   continue;
  rows.push({x,y:y-.07,z,dx,dz,aspect:1.08+.19*Math.cos(j*1.004+i*2.2)**2,yaw:(j*49.14+i*91.12)%6.28,
   species:'river',variant:(j+i*2)%3,height:3.74+.68*Math.sin(i*7.27+j*3.78),color:colors[(j+2*i)%colors.length]});
 }
 return {site,rows};
}

export async function installRanch(T,parent,{track,field,low=false,wet=false}){
 const plan=ranchPlan(track,field,low);
 if(!plan)return {update(){},sites:[],rows:[]};
 const {site,rows}=plan;
 const {mats,soil}=await ranchFinishes(T,low,wet);
 const farm=new T.Group();
 farm.name='Fruita / return valley farmstead';
 farm.position.set(site.x,site.sill,site.z);farm.rotation.y=site.yaw;
 const ground=soils(T,site,low,wet,soil),barn=barnShell(T,mats,site,low),
  store=smokehouse(T,mats,site,low),rails=fence(T,mats,site,low);
 farm.add(ground,barn,store,rails);
 for(const group of [barn,store,rails]){
  group.traverse(mesh=>{
   if(mesh.isMesh&&mesh.material!==mats.dark){
    mesh.castShadow=!low||group!==rails;mesh.receiveShadow=true;
   }
  });
 }
 parent.add(farm);
 const orchard=canLoadCoastal()?await mountPlantBatches(T,parent,rows,{
  file:'geometry-river.json',label:'Fruita / pruning-height orchard rows',
  ranges:{river:154},tiers:{river:41},low
 }):null;
 return {
  sites:[site],rows,group:farm,
  update(camera){
   if(!camera?.position)return;
   const d2=(camera.position.x-site.x)**2+(camera.position.z-site.z)**2;
   farm.visible=d2<(low?152:195)**2;
   if(orchard){orchard.group.visible=farm.visible;if(farm.visible)orchard.update(camera);}
  }
 };
}
