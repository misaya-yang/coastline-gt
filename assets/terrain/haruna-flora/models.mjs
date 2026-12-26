// Separate packed detail tiers. Only the selected Akina route asks for these
// Blender meshes and reuses the same CC0 texture URLs as its lower shrubs.
import { decodeCoastalGeometry, coastalTexture } from '../coastal-scans.mjs';
import { alderFirSprays } from '../alder-conifers.mjs';

export async function loadHarunaNeedles(T) {
  return await alderFirSprays(T) ?? coastalTexture(T, 'woodland-v98/alder-needles.webp');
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
    coastalTexture(T, 'haruna-flora/hardwood-shoots.webp'),
    coastalTexture(T, 'port-industrial/street-tree-bark.webp'),
    loadHarunaNeedles(T),
  ]);
  return { high: upper, far: reduced, leafMap, barkTexture, needleMap };
}
