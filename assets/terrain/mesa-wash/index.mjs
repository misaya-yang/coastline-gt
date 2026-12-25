const textures = [
  { id: 'gravel', name: 'Sandy Gravel 02', metres: 2.5, meanLuma: 0.200155, lowMeanLuma: 0.199406 },
  { id: 'wash', name: 'Dirt Aerial 03', metres: 25, meanLuma: 0.138401, lowMeanLuma: 0.138486 },
];

async function loadMap(T, loader, file, colorSpace, low) {
  const map = await loader.loadAsync(new URL(file, import.meta.url).href);
  map.name = `Red Mesa / ${file}`;
  map.colorSpace = colorSpace;
  map.flipY = true;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = low ? 2 : 4;
  map.needsUpdate = true;
  return map;
}

// Detail precedes macro. Packed relief contains GL tangent normal XY and roughness.
export async function loadWash(T, low = false) {
  const loader = new T.TextureLoader();
  const suffix = low ? '-low' : '';
  return Promise.all(textures.map(async ({ id, name, metres, meanLuma, lowMeanLuma }) => {
    const [map, relief] = await Promise.all([
      loadMap(T, loader, `${id}-albedo${suffix}.webp`, T.SRGBColorSpace, low),
      loadMap(T, loader, `${id}-relief${suffix}.webp`, T.NoColorSpace, low),
    ]);
    return { map, relief, metres, name, meanLuma: low ? lowMeanLuma : meanLuma };
  }));
}
