# Offline Red Mesa plant preparation

Requires Node.js and Python with Pillow. The game has neither dependency. Source files and the simplifier stay in temporary directories.

```sh
python3 tools/mesa-flora/fetch.py /tmp/mesa-originals
npm install --prefix /tmp/mesa-optimizer --no-audit --ignore-scripts meshoptimizer@0.25.0
node tools/mesa-flora/repack.mjs /tmp/mesa-originals /tmp/mesa-optimizer
python3 tools/mesa-flora/textures.py /tmp/mesa-originals
node tools/mesa-flora/repack.mjs /tmp/mesa-originals /tmp/mesa-optimizer river
python3 tools/mesa-flora/textures.py /tmp/mesa-originals river
python3 tools/mesa-low-textures.py
node tools/mesa-flora/verify.mjs
```

The packer retains the separate opaque branch and cutout surfaces, recenters each complete source mesh at its soil contact and makes two tiers by simplifying positions with UV and normal attribute constraints. It writes gzip-compressed CLDG files. The texture packer combines the original color and alpha channels and retains the actual normal maps. WebP encoding bytes can vary between libwebp versions. Review artifact and source changes before updating the derivative digests.
