import {loadOutcrops} from '../mesa-outcrops/loader.mjs';
import {outcropCatalog} from './catalog.mjs';

const placements = [
  // Station, side, slope offset, width, uprights, orientation offset.
  [84,-1,18.3,9.7,.58,-.58], [129,-1,47,17.1,.88,.36], [163,-1,44,11.8,.74,.73],
  [64,1,28,10.8,.79,-.12], [99,1,31,13.5,.92,.35], [126,1,38,11.1,.84,-.31],
  [362,-1,38,12.4,.73,.28], [467,1,35,11.4,.84,-.33],
  [986,-1,56,11.8,.86,-.25], [1025,-1,58,13.6,.81,.20], [1103,-1,47,15.8,.86,-.32],
  [1216,1,48,12.4,.78,.12], [1656,-1,22,8.8,.70,.18], [1706,-1,30,12.3,.83,-.27],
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
  for (const [station,side,offset,width,height,heading] of placements) {
    const i=index++;
    if(low&&i%3===2)continue;
    const p=track.sample(station);
    const x=p.x+side*offset*Math.cos(p.yaw),z=p.z-side*offset*Math.sin(p.yaw);
    if(datum.near(x,z).d<track.width+5.6+.60*width)continue;
    const obj=new T.Mesh(rock.farGeometry,surfaceMaterial);
    obj.name='Mountainside / embedded photogrammetry';
    obj.scale.set(width,width*height,width*(.89+.11*Math.cos(i)));
    obj.rotation.set(-.38-.15*Math.sin(i*.72),p.yaw-side*Math.PI*.5+heading,.21*Math.sin(i*1.64),'YXZ');
    obj.updateMatrix();
    const axes=[[-.44,-.15],[.44,-.15],[-.34,.19],[.34,.19]];
    let toe=Infinity;
    for(const [qx,qz] of axes){
      footprint.set(qx,.02,qz).applyMatrix4(obj.matrix);
      toe=Math.min(toe,floor(x+footprint.x,z+footprint.z)-footprint.y);
    }
    obj.position.set(x,Math.min(toe+.62, floor(x,z))-.32*width,z);
    obj.receiveShadow=true;
    group.add(obj);
    children.push(obj);
  }
  return camera => {
    for(const obj of children){
      const d=obj.position.distanceToSquared(camera.position);
      obj.visible=d<(low?262:370)**2;
      const cut=obj.geometry===rock.geometry?140:121;
      obj.geometry=low||d>cut**2?rock.farGeometry:rock.geometry;
    }
  };
}
