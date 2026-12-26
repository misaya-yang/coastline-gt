import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {alpineCuts,alpineHeadwall,decodeAlpineSurvey} from '../../../assets/terrain/alpine-survey.mjs';
import {decodeGalibierGrade} from '../../../assets/terrain/alpine-schist/loader.mjs';
import {alpineCirqueSurface,cirqueMaterial,decodeAlpineCirques} from '../../../assets/terrain/alpine-cirques/loader.mjs';
import {buildAlpineStrata,decodeAlpineStrata} from '../../../assets/terrain/alpine-strata/loader.mjs';
import {planAlpineTreeline} from '../../../assets/terrain/alpine-treeline.mjs';
import {crownFits,planAlpineForestBelts} from '../../../assets/terrain/alpine-reach.mjs';

const bytes=file=>Uint8Array.from(gunzipSync(readFileSync(new URL('../../../assets/terrain/'+file,import.meta.url)))).buffer;
const survey=decodeAlpineSurvey(bytes('alpine-galibier.elev.gz'));
for(const layout of ['grand','classic'])for(const low of [false,true]){
  const track=createTrack(T,null,{circuitId:'alpine',layout,quickArt:low});
  const base=createTerrain(T,new T.Scene(),track,{low,quickArt:low}).groundY;
  const grade=decodeGalibierGrade(bytes('alpine-schist/galibier-grading-'+(low?'compact':'full')+'.bin.gz'));
  base.setAlpineSurvey(survey,alpineCuts,alpineHeadwall,grade.elevation);
  const name=layout==='grand'?'cirques':'classic';
  const packed=bytes('alpine-cirques/'+name+'-'+(low?'low':'high')+'.geo.gz');
  assert.equal(new DataView(packed).getUint32(0),0x41435236,'The ACR6 field includes terrain sky access');
  const tiles=decodeAlpineCirques(T,packed,base.rendered),surface=alpineCirqueSurface(tiles,base.rendered,low?8:4);
  const at=(s,d)=>{
    const p=track.sample(s);
    return [p.x+Math.cos(p.yaw)*d,p.z-Math.sin(p.yaw)*d];
  };
  let sheltered=0,open=0;
  const boundary=new Map();
  for(const {attributes:{alpineSkyAccess:sky,position,alpineMantleDepth:rise}} of tiles){
    assert(sky.normalized&&sky.count===position.count);
    for(let i=0;i<sky.count;i++){
      const key=position.getX(i)+','+position.getZ(i);
      if(boundary.has(key))assert.equal(boundary.get(key),sky.getX(i),'Occlusion is continuous at tile joins');
      boundary.set(key,sky.getX(i));
      if(rise.getX(i)<.35)continue;
      if(sky.getX(i)<.72)sheltered++;
      if(sky.getX(i)>.92)open++;
    }
  }
  assert(sheltered>140&&open>140,'Both the shaded cuts and open ridge survive each tier');
  for(let s=0;s<track.length;s+=13)for(const d of [-track.width-2.5,0,track.width+2.5]){
    const q=at(s,d);
    assert.equal(surface(...q),base.rendered(...q),'Raised terrain must not reach either drivable shoulder');
  }
  if(layout==='grand'){
    // The eastern divide and its transverse spur have different strikes.
    // A top-down colour change or the old 4 m soil sheet cannot supply
    // either silhouette in the downhill view.
    for(const [x,z] of [[352,192],[376,168],[424,144],[448,144],[472,96],[496,72],[544,144]]){
      assert(surface(x,z)-base.rendered(x,z)>13,'Keep the broken divide above the old eastern slope in both tiers');
    }
    const shelves=new Set();
    for(const tile of tiles){
      const {position:p,alpineMantleDepth:depth,alpineSediment:soil}=tile.attributes;
      for(let k=0;k<p.count;k++){
        const x=p.getX(k),z=p.getZ(k);
        if(p.getY(k)>110&&depth.getX(k)>12){
          assert(tile.userData.highCrest,'A high skyline tile must be visible from across the basin');
        }
        if(x< -300||x> -110||z<613||z>715||soil.getY(k)<.4||depth.getX(k)<.43)continue;
        const road=track.project(x,z),d=Math.hypot(road.x-x,road.z-z);
        if(d>16&&d<26)shelves.add(Math.floor(x/16));
      }
    }
    assert(shelves.size>=6,'The northern snow front reaches the apron in separate raised lobes');
    // Recomputed 1 m / 2 m escarpments share their 4 m / 8 m
    // surroundings. Sample actual fine and coarser transition triangles
    // away from the vertices. Sampling the old cell chord floats roots.
    const pitch=low?2:1,regions=new Set();
    let stitched=0;
    for(const {attributes:{position:p,alpineMantleDepth:depth},index} of tiles){
      const indices=index.array;
      for(let k=0;k<indices.length;k+=3){
        const a=indices[k],b=indices[k+1],c=indices[k+2];
        const ax=p.getX(a),az=p.getZ(a),bx=p.getX(b),bz=p.getZ(b),cx=p.getX(c),cz=p.getZ(c);
        const twiceArea=(bz-az)*(cx-ax)-(bx-ax)*(cz-az);
        assert(twiceArea>0,'Every transition to a coarse cell must keep its winding');
        if(twiceArea>=16*pitch*pitch||Math.min(depth.getX(a),depth.getX(b),depth.getX(c))<.5)continue;
        const x=(ax+bx+cx)/3,z=(az+bz+cz)/3,y=(p.getY(a)+p.getY(b)+p.getY(c))/3;
        if(y<=base.rendered(x,z))continue;
        assert(Math.abs(y-surface(x,z))<.002,'Root heights use the refined visible triangle');
        if(twiceArea>pitch*pitch)stitched++;
        if(z>440&&z<595&&x< -100)regions.add('ascent');
        if(z>650&&z<728&&x> -300&&x< -90)regions.add('snow');
        if(z< -650&&x>0&&x<240)regions.add('return');
      }
    }
    assert(stitched>0&&regions.size===3,'Resolved bedrock and stitched boundaries in all three traverses');
    if(!low){
      // Chiron chase view at 1110.947 m. The last two rays hit a second
      // window whose diagonal was overstretched after refining the wall.
      const pack=decodeAlpineStrata(bytes('alpine-strata/limestone-high.bin.gz'));
      const datum={near(x,z){const p=track.project(x,z);return {d:Math.hypot(p.x-x,p.z-z)};}};
      const beds=buildAlpineStrata(T,pack,track,surface,datum,{},false);
      const lenses=beds.filter(b=>b.lens&&b.s>980&&b.s<1335).map(b=>new T.Mesh(b.geometry));
      assert(lenses.length>=3,'Preserve the neighbouring scan windows');
      const origin=new T.Vector3(-247.23935,101.39187,475.91357);
      for(const p of [[-189.97,130.89,559.25],[-194.84,124.04,559.61],[-199.97,118.69,557.97],
                      [-194.82,116.94,546.53],[-200.39,112.38,545.66]]){
        const delta=new T.Vector3(...p).sub(origin),far=delta.length()+.15;
        const ray=new T.Raycaster(origin,delta.normalize(),0,far);
        assert.equal(ray.intersectObjects(lenses,false).length,0,'Do not pull a narrow scan over the uphill fold');
      }
    }
    // The original woodland used only the base DEM. Before the final
    // deposit pass a spruce on the return was buried by about eight metres.
    const datum={near(x,z){const p=track.project(x,z);return {d:Math.hypot(p.x-x,p.z-z)};}};
    const trees=planAlpineTreeline(track,base.rendered,datum,{},{low,surface});
    let replanted=0;
    for(const [x,y,z,height,width] of trees){
      const root=surface(x,z);
      assert(root>=y&&root-y<.22,'A buried trunk must be reseated on the final rock or soil surface');
      if(root-base.rendered(x,z)>1)replanted++;
      assert(crownFits(surface,x,z,height,.5*width*height,height<4.5));
    }
    assert(replanted>10,'Keep viable trees growing on the new moraine');
    assert(!crownFits((x,z)=>Math.max(0,x),0,0,2,.7,true),'An uphill wall reaches the low branches');
    // The mountain side used to fall 26m below the road between the rail
    // and a second, disconnected cliff. The opposite valley must stay open.
    for(const station of [7400,7490,7530,7570,7600,7640]){
      const y=track.sample(station).y;
      assert(surface(...at(station,-52))>y-10,'Connect the return moraine to the near side');
      assert(surface(...at(station,52))<y-18,'Keep the opposite valley free of artificial fill');
    }
  }else{
    for(const [fraction,d] of [[.338,37],[.407,65],[.768,-20],[.764,22],[.853,20]]){
      const q=at(track.length*fraction,d);
      assert.equal(surface(...q),base.rendered(...q),'Lift, station and village foundations stay on their surveyed pads');
    }
    const datum={near(x,z){const p=track.project(x,z);return {d:Math.hypot(p.x-x,p.z-z)};}};
    const sites=planAlpineForestBelts(track,surface,datum,{},low);
    assert(sites.length>150&&new Set(sites.map(q=>Math.floor(q.station/450))).size>=5);
    for(const site of sites){
      assert(surface(site.x,site.z)>site.y&&datum.near(site.x,site.z).d>track.width+12.49);
    }
  }
}
const rock={map:new T.Texture(),normalMap:new T.Texture()},schist={map:new T.Texture(),relief:new T.Texture()};
for(const low of [false,true]){
  const material=cirqueMaterial(T,low,rock,schist);
  assert.equal(material.map,schist.map);
  assert.equal(material.normalMap,low?null:schist.relief);
  const shader={...T.ShaderLib.standard,uniforms:{}};
  material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.cirqueGrain?.value,low?undefined:rock.map);
  assert(shader.fragmentShader.includes('reflectedLight.indirectDiffuse*=valleyOcclusion'));
}
console.log('Alpine ACR6: independent classic and grand surfaces, shelter continuity, surveyed footing heights and shared PBR');
