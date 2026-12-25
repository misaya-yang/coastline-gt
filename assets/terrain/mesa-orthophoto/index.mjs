export const ORTHOPHOTO_BOUNDS = Object.freeze([-2300, -1200, 1800, 3500]);

// Column zero maps to xmin. Row zero maps to zmin and must upload at v=0.
export async function loadOrthophoto(T, low = false) {
  const source = new URL(low ? './fruita-base-lo.webp' : './fruita-base.webp', import.meta.url);
  const map = await new T.TextureLoader().loadAsync(source.href);
  map.name = 'Fruita NAIP / Red Mesa ground colour';
  map.colorSpace = T.SRGBColorSpace;
  map.flipY = false;
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return { map, bounds: [...ORTHOPHOTO_BOUNDS] };
}
