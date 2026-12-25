import {loadOutcrops} from '../mesa-outcrops/loader.mjs';
import {coastalSections} from './catalog.mjs';

const group={
 id:'coastal-cliff-01',
 kind:'cliff',
 maps:['coastal-albedo.webp','coastal-normal.webp','coastal-arm.webp'],
};
const entries=new Map(coastalSections.map(part=>[part.id,[{...group,parts:[part]}]]));
const metreGeometry=new WeakSet();

/**
 * Load one embedded scan section. The geometry is in metres, Y up, with the
 * surveyed face toward +Z and its lowest point at zero. The cut sides and back
 * should be buried into an existing bank. Consumers share geometry and material.
 */
export async function loadScannedOutcrop(T,id,{low=false}={}){
 const catalog=entries.get(id);
 if(!catalog)throw new RangeError('Unknown coastal scan section: '+id);
 const [loaded]=await loadOutcrops(T,{low,far:false,root:import.meta.url,catalog});
 const {geometry,sourceSize}=loaded;
 if(!metreGeometry.has(geometry)){
  const width=Math.max(sourceSize[0],sourceSize[2]);
  geometry.scale(width,width,width);
  geometry.name='Coastal Cliff 01 / '+id+(low?' low':' high');
  metreGeometry.add(geometry);
 }
 return {id,geometry,material:loaded.material,size:sourceSize,triangles:loaded.triangles};
}
