// Separate packed detail tiers. Only the selected Akina route asks for these
// Blender meshes and reuses the same CC0 texture URLs as its lower shrubs.
import { decodeCoastalGeometry, coastalTexture } from '../coastal-scans.mjs';
import { alderFirSprays } from '../alder-conifers.mjs';

export async function loadHarunaNeedles(T) {
  return await alderFirSprays(T) ?? coastalTexture(T, 'woodland-v98/alder-needles.webp');
}

// The main woodland and the smaller coppices are created independently.
// Both share one diffuse atlas. Only the high tier requests the leaf normals.
const leaves = new WeakMap();
export function loadHarunaBroadleaf(T,low) {
  const tiers = leaves.get(T) ?? new Map();
  leaves.set(T,tiers);
  if (!tiers.has(low)) {
    const pair = Promise.all([
      coastalTexture(T,'haruna-flora/hardwood-shoots.webp'),
      low ? null : coastalTexture(T,'haruna-flora/hardwood-normal.webp',false).catch(()=>null),
    ]).then(([map,relief])=>{
      map.harunaRelief=relief;
      function clear(){
        tiers.delete(low);
        map.removeEventListener('dispose',clear);
        relief?.dispose();
      }
      map.addEventListener('dispose',clear);
      return map;
    }).catch(error=>{tiers.delete(low);throw error;});
    tiers.set(low,pair);
  }
  return tiers.get(low);
}

// The spare byte of the 14-byte CLDG vertex stores the fraction of sky
// visible above each leaf cluster. Occluded parts still transmit indirect
// light through gaps in the actual photographed needles.
export function tintHarunaShoots(T,shape,view,offset,cedar){
  const count=shape.attributes.position.count;
  const color=shape.attributes.color??new T.BufferAttribute(new Float32Array(count*3).fill(1),3);
  for(let p=0;p<count;p++){
    const raw=view.getUint8(offset+12+p*14+9);
    if(!raw)continue;
    const light=Math.sqrt((raw-1)/254);
    const scale=(cedar?.66:.61)+.85*light;
    const flush=light*light;
    color.setXYZ(p,color.getX(p)*scale*(.97+.19*flush),color.getY(p)*scale,
      color.getZ(p)*scale*(1.10-.35*flush));
  }
  shape.setAttribute('color',color);
}

export function decodeHarunaWoods(T, buffer) {
  const view = new DataView(buffer), stems = [];
  let offset = 0;
  for (let kind = 0; kind < 5; kind++) {
    const parts = [];
    for (let i = 0; i < 2; i++) {
      if (offset + 4 > view.byteLength) throw new Error('Incomplete Haruna canopy package');
      const size = view.getUint32(offset, true);
      offset += 4;
      if (size < 12 || offset + size > view.byteLength) throw new Error('Invalid Haruna canopy mesh size');
      const shape = decodeCoastalGeometry(T, buffer.slice(offset, offset + size));
      offset += size;
      const points = shape.getAttribute('position');
      const colors = new Float32Array(3 * points.count);
      for (let p = 0; p < points.count; p++) {
        const y = points.getY(p);
        const radius = Math.hypot(points.getX(p), points.getZ(p));
        const open = Math.max(0, Math.min(1, radius * 1.81 + y * .63));
        const shade = (i ? .56 : .67) + .42 * open;
        // The scanned fresh fir tips are brighter than mature sugi.
        // Only the living exterior of the crown carries the spring flush.
        const cedar = kind >= 3 && i === 1;
        colors.set(cedar ? [shade * .83, shade * (.62 + open * .15), shade * .89] :
          [shade, shade * (i ? 1.00 : .97), shade * .91], p * 3);
      }
      shape.setAttribute('color', new T.BufferAttribute(colors, 3));
      if(i)tintHarunaShoots(T,shape,view,offset-size,kind>=3);
      parts.push(shape);
    }
    stems.push(parts);
  }
  if (offset !== view.byteLength) throw new Error('Unexpected Haruna canopy package suffix');
  return stems;
}

async function unpack(T, href) {
  const reply = await fetch(href, { signal: AbortSignal.timeout(18000) });
  if (!reply.ok) throw new Error('Haruna canopy HTTP ' + reply.status);
  const raw = await reply.arrayBuffer();
  const signature = new Uint8Array(raw, 0, Math.min(2, raw.byteLength));
  const buffer = signature[0] === 31 && signature[1] === 139
    ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    : raw;
  return decodeHarunaWoods(T, buffer);
}

export async function loadHarunaWoods(T, { low = false } = {}) {
  const far = unpack(T, new URL('./woods-light.bin.gz', import.meta.url));
  const [upper, reduced, leafMap, barkTexture, needleMap] = await Promise.all([
    low ? far : unpack(T, new URL('./woods.bin.gz', import.meta.url)),
    far,
    loadHarunaBroadleaf(T,low),
    coastalTexture(T, 'port-industrial/street-tree-bark.webp'),
    loadHarunaNeedles(T),
  ]);
  return { high: upper, far: reduced, leafMap, barkTexture, needleMap };
}
