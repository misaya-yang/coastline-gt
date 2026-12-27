# 1975 Porsche 911 (930) Turbo

3D vehicle by **Lionsharp Studios (Karol Miklas)**, licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Please give Lionsharp Studios credit. The original creator notes that the rights to the vehicle design belong to Porsche AG. This is fan art, not an official Porsche product. Porsche, Fuchs and Pirelli names and marks belong to their respective owners. No endorsement is implied, and no independent trademark/design rights are granted by this notice.

- [Artist's portfolio and Blender production details](https://lionsharpstudios.com/portfolio/1975-porsche-911-930-turbo/)
- [Original 2017 model and creator's license notice](https://sketchfab.com/3d-models/free-1975-porsche-911-930-turbo-8568d9d14a994b9cae59499f0dbed21e)
- [Credited public redistribution by Faraz-Portfolio](https://github.com/Faraz-Portfolio/demo-2025-car-paint/tree/0310c7d602c53c3b6e74eb9a618e4320a265c92f): input `public/car.glb`, SHA-256 `f6b3bc2d2272fed870c8aa3529ab36c6317e3e7401b2e426de35c8aba3179f8e`. Only the licensed mesh/images were used, not the demo's shaders, environment or program code.

Coastline GT adaptation: decoded and quantized mesh (sub-millimetre position resolution); preserved all 188,959 triangles and artist UV layouts. Straightened the originally posed front wheels, split four local wheel axes, re-centered at axle midpoint, and split tail optics for brake/reverse lighting. Resized the selected donor textures and adjusted real-time paint, glass and rubber materials. The current loader still requests 19 WebP atlases. The neutral hood insert described below replaces one donor atlas; the remaining 18 retain the donor attribution. This playable adaptation and attribution are independent of the historical SVJ-style car, which remains available in the garage.

The gameplay transfer pack losslessly byte-planes and delta-encodes the existing quantized geometry. All 3,274,172 decoded bytes, including every UV, normal and index, match the credited previous adaptation. The original transfer file remains for reproducible comparison and compatible cached clients.


## Public-release hood art

The donor GLB's decal sheet included Porsche and other marks, not all used by the mesh. **None of that sheet's pixels ship in `crest.webp`.** The current 512 × 512 RGBA atlas is an original, plain circular metal insert with two grooves. It occupies the existing hood UV island; every pixel outside the insert is transparent. The historical filename is part of the loader contract, not a description of a brand grant. All other vehicle geometry and texture licensing above remains unchanged. This replacement does not clear or relicense other vehicle markings.

The editable input is `rebuild/neutral-hood-insert.svg` in the source checkout. Render it on a transparent 512 × 512 canvas; do not copy that channel back from the original GLB. The release used macOS ImageIO and libwebp:

```sh
sips -s format png assets/cars/930/rebuild/neutral-hood-insert.svg --out /tmp/cgt-930-neutral.png
cwebp -quiet -lossless -m 6 -exact /tmp/cgt-930-neutral.png -o /tmp/cgt-930-neutral.webp
```

The resulting runtime image is 3,894 bytes (SHA-256 `e4824d8ed1f9b8a1d83d507c5fefed6b91f512ef81d480af53f76e771bf81aaa`). `garage-front.webp` was reshot from the actual car, not retouched: Chrome WebGL 2, fixed 720 × 428 garage camera, `cwebp -q 88 -m 6`. A before/after capture under the same camera changed 28 uncompressed front-view pixels, all within an 8 × 6 rectangle; the rear view was pixel-identical and its published card was retained. The old camera/encoder settings reproduced both original card hashes before the substitution. Front WebP SHA-256: `a3c022262dfe604f2a5b47697b81fba865b4f6360cb203bd2b2a78d19290d85d`.

Coastline GT replaces the opaque centre of each round front headlamp in `headlamps.mjs`. The original model supplies the raked glass shape and aperture. The fitted reflector cup, optical flutes, bulb and hardware are new game geometry under the project terms. The historical photographs and parts diagram informed the form and placement. [1975 Turbo front photographs](https://collectingcars.com/for-sale/1975-porsche-911-930-turbo-3-0) · [1975–77 Turbo headlamp parts](https://www.design911.co.uk/diagrams/d/40305/91163111600)

The original transfer stream remains intact. Runtime assembly omits 1,232 opaque source triangles at the two apertures, retaining 832 original cover triangles. Coastline GT authored 5,116 optical triangles, with profile-seam UVs for the turned hardware and front-plane UVs on the flutes.

Coastline GT also removes the extended right-front radio aerial and its socket from the driving, workshop and garage meshes. [The assembly step](aerial.mjs) removes 912 chrome triangles and 108 rubber-tip triangles before GPU upload, preserving the continuous painted wing below the fitting. The credited Lionsharp Studios source and both transfer files remain unchanged. The adapted body retains the CC BY 4.0 attribution above.

Coastline GT rendered the two 720 × 428 WebP preview cards from this same adapted CC BY 4.0 vehicle in the [local showroom](../../lighting/studio/SOURCES.md). From the source checkout with the game served on localhost, run `python tools/fleet/render-930-cards.py --url http://127.0.0.1:8090 --output assets/cars/930` using Playwright and Chrome.

The Coastline GT team added an original passenger cell under the project
terms. The exterior and cockpit share seat profiles from
[`porsche-trim.mjs`](../cabins/porsche-trim.mjs). The fitted floor pan, door
trim, front bulkhead and rear parcel shelf close the sightlines through the
source glazing. The credited model and its glass retain their existing terms.
