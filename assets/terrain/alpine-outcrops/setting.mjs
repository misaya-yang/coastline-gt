import {loadOutcrops} from '../mesa-outcrops/loader.mjs';
import {outcropCatalog} from './catalog.mjs';

const placements = [
  // Station, side, slope offset, width, uprights, orientation offset.
  [84,-1,18.3,9.7,.58,-.58], [129,-1,47,17.1,.88,.36], [163,-1,44,11.8,.74,.73],
  [64,1,28,10.8,.79,-.12], [99,1,31,13.5,.92,.35], [126,1,38,11.1,.84,-.31],
  [362,-1,38,12.4,.73,.28], [467,1,35,11.4,.84,-.33],
  [489,-1,58,23.1,1.02,-.58], [517,-1,52,25.3,.86,.29], [539,-1,59,20.4,.93,.47],
  [851,1,49,19.2,.91,-.63], [893,-1,42,13.2,.63,.41],
  [986,-1,56,11.8,.86,-.25], [1025,-1,58,13.6,.81,.20], [1103,-1,47,15.8,.86,-.32],
  [1216,1,48,12.4,.78,.12], [1443,1,35,14.1,.76,.92],
  [1656,-1,22,8.8,.70,.18], [1706,-1,30,12.3,.83,-.27],
];
const traversePlacements=[
  [1042,1,31,16.1,.81,.42], [1096,1,46,23.6,1.02,-.41], [1142,-1,32,19.4,.74,.17],
  [1513,-1,30,15.3,.67,-.93], [1587,1,38,16.2,.57,.81],
  [1952,1,29,12.9,.48,.12], [2013,-1,29,12.5,.68,-.61], [2055,1,47,14.6,.63,.39],
  [2421,-1,44,22.8,.84,.54], [2454,1,49,17.3,.82,-.37], [2498,-1,55,23.4,.87,-.27],
  [2866,1,38,16.3,.69,-.40], [3368,1,33,17.3,.88,-.49],
  [3558,1,32,16.8,.74,.42], [3826,1,37,17.6,.64,.32],
  [4468,-1,34,16.8,.64,-.29], [4527,-1,44,20.7,.79,.16], [4568,1,32,15.3,.67,.74],
  [4610,1,36,19.5,.82,.62], [4693,1,41,19.6,.88,-.44], [4778,1,42,16.1,.78,.61],
  [4960,1,44,19.4,.77,-.43], [5189,-1,36,15.4,.54,-.31], [5248,1,44,18.4,.58,.18],
  [5534,-1,35,14.3,.75,.43], [5654,-1,34,19.8,.71,-.74], [5686,1,42,22.3,.85,.37],
  [6030,1,41,16.2,.88,-.42], [6122,1,36,17.2,.72,-.31], [6174,-1,42,16.4,.76,.26],
  [6473,-1,28,13.9,.88,-.32], [6529,-1,42,19.3,.81,.44],
  [6801,-1,36,11.6,.67,.81], [7101,-1,39,21.2,.62,.61], [7178,1,41,14.6,.82,.19],
  [7487,1,29,12.7,.44,-.57], [7543,1,43,18.1,.50,.27], [7678,-1,35,14.2,.52,-.33],
  [8170,1,24,9.5,.58,.42], [8395,1,33,15.0,.59,-.17],
  [5163,1,22,7.8,.38,.73], [5204,-1,27,9.2,.43,.34],
];

export async function installAlpineOutcrops(T, group, {track, groundY, datum, low, banks}) {
  const [rock] = await loadOutcrops(T, {
    low, root: new URL('./', import.meta.url), catalog: outcropCatalog,
  });
  const ground = groundY.rendered || groundY;
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0,-1,0),0,90);
  const children = [], footprint = new T.Vector3();
  const surfaceMaterial = rock.material.clone();
  surfaceMaterial.name = 'Surveyed alpine / lichen-coated fracture';
  surfaceMaterial.aoMapIntensity = .59;
  surfaceMaterial.envMapIntensity = .38;
  surfaceMaterial.normalScale.set(.75,.75);
  surfaceMaterial.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
     #include <color_fragment>
     float schistLum=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
     float seam=smoothstep(.027,.266,schistLum);
     vec3 limestone=mix(vec3(.119,.127,.124),vec3(.384,.351,.303),seam);
     diffuseColor.rgb=limestone*mix(vec3(1.),clamp(diffuseColor.rgb/max(.045,schistLum),.66,1.33),.21);
    `);
  };

  function floor(x,z) {
    const y=ground(x,z);
    ray.ray.origin.set(x,y+48,z);
    // A cross-section can fall over parts of the older authored bank. Seating
    // on its actual displaced face prevents two independent exposed rims.
    return ray.intersectObjects(banks,false)[0]?.point.y ?? y;
  }

  let index=0;
  const sites=track.layout==='grand'?[...placements.filter(([s])=>s<950),...traversePlacements]:placements;
  for (const [station,side,offset,width,height,heading] of sites) {
    const i=index++;
    if(low&&i%3===2)continue;
    const p=track.sample(station);
    let x=p.x+side*offset*Math.cos(p.yaw),z=p.z-side*offset*Math.sin(p.yaw);
    const saddleSite=track.layout==='grand'&&station===5248;
    if(saddleSite){
      // The scan's overhanging lip cannot carry a stand-alone boulder.
      // Key the exposed face into the uphill bed and bury its underside.
      const dx=ground(x+3,z)-ground(x-3,z),dz=ground(x,z+3)-ground(x,z-3);
      const grade=Math.hypot(dx,dz);
      if(grade>.04){x+=3.7*dx/grade;z+=3.7*dz/grade;}
    }
    if(datum.near(x,z).d<track.width+5.6+.60*width)continue;
    const obj=new T.Mesh(rock.farGeometry,surfaceMaterial);
    obj.name='Mountainside / embedded photogrammetry';
    obj.scale.set(width,width*height,width*(.89+.11*Math.cos(i)));
    obj.rotation.set(saddleSite?-.18:-.38-.15*Math.sin(i*.72),p.yaw-side*Math.PI*.5+heading,
      saddleSite?.06:.21*Math.sin(i*1.64),'YXZ');
    obj.updateMatrix();
    const axes=[[-.44,-.15],[.44,-.15],[-.34,.19],[.34,.19]];
    let toe=Infinity;
    for(const [qx,qz] of axes){
      footprint.set(qx,.02,qz).applyMatrix4(obj.matrix);
      toe=Math.min(toe,floor(x+footprint.x,z+footprint.z)-footprint.y);
    }
    const seat=saddleSite?Math.min(ground(x,z)+.38,toe)-.42*width:Math.min(toe+.62,floor(x,z))-.32*width;
    obj.position.set(x,seat,z);
    if(saddleSite)obj.userData.alpineSaddleSeat={station,ground:ground(x,z),seat};
    obj.receiveShadow=true;
    group.add(obj);
    children.push(obj);
  }
  return camera => {
    for(const obj of children){
      const d=obj.position.distanceToSquared(camera.position);
      obj.visible=d<(low?262:370)**2;
    const cut=track.layout==='grand'?(obj.geometry===rock.geometry?116:102):(obj.geometry===rock.geometry?140:121);
      obj.geometry=low||d>cut**2?rock.farGeometry:rock.geometry;
    }
  };
}
