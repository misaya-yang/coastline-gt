# Regional photographic skies

Poly Haven publishes the Radiance panoramas under [CC0 1.0](https://polyhaven.com/license).

| Route | Capture | Original and processing | Shipped hemisphere |
| --- | --- | --- | --- |
| Alder Mill, fallback | [Kloppenheim 05 (Pure Sky)](https://polyhaven.com/a/kloppenheim_05_puresky) | Greg Zaal, sky edits by Jarod Guest | 3072 × 768 |
| Alpine and Bayanbulak clear daylight | [Kloofendal 48d Partly Cloudy (Pure Sky)](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) | Greg Zaal, sky edits by Jarod Guest | 3072 × 768 |
| Red Mesa | [Syferfontein 18d Clear (Pure Sky)](https://polyhaven.com/a/syferfontein_18d_clear_puresky) | Greg Zaal, sky edits by Jarod Guest | 3072 × 768 |
| Bayin | [Sunflowers (Pure Sky)](https://polyhaven.com/a/sunflowers_puresky) | Sergej Majboroda, sky edits by Jarod Guest | 2048 × 512 |

The [source manifest](SOURCES.json) records the exact downloads, checksums, measured sun positions and exposure. The Coastline GT derivative crops each upper hemisphere, meters radiance over roughly 4–37 degrees elevation, resamples and stores relative radiance as a logarithmic WebP. WebGL samples that data without sRGB conversion and undoes the logarithm before tone mapping. The sun azimuth and elevation align with the scene's directional light, and the bottom seven degrees blend into the route's horizon colour. Each visible daytime route requests only the selected image. Rain and fog use their existing skies and do not request these images. On floating-point devices Bayanbulak reuses Kloofendal 48d for its summer sky, oriented to a bearing of 210 degrees in game coordinates. Coastline GT contributors registered the sun, metered the ground return and projected the measured cloud field across the basin. The fallback uses the original Bayin image. The two routes retain separate illumination profiles. With floating-point render targets, Alder Mill uses the morning capture below and both Red Mesa layouts reuse the Rustig Koppie source documented below. The visible sky, prefiltered illumination and projected cloud cover share the measured solar coordinates. The Red Mesa shoulder also uses the existing [public-domain NPS talus sample](../../terrain/mesa-beds/README.md) and [survey orthophoto](../../terrain/mesa-orthophoto/SOURCES.md) across the boundary with the floodplain.

### Alder Mill morning

The registered daylight path uses [Kloofendal 28d Misty (Pure Sky)](https://polyhaven.com/a/kloofendal_28d_misty_puresky). Jenelle van Heerden photographed the panorama and Greg Zaal processed it. [Poly Haven CC0](https://polyhaven.com/license) applies to this source. Coastline GT crops the upper hemisphere, measures the solar disc and mid-sky luminance, rotates the panorama into the forest's morning bearing and encodes logarithmic RGB in lossless WebP. The 4096 × 1024 and 2048 × 512 variants use the same measured elevation for lighting, reflections and canopy shadows. The lower tier is integrated in scene-linear light.

The [manifest](alder.sky.json) records the unmodified source hash, coordinates, exposure and derivative hashes. Save the original as `kloofendal_28d_misty_puresky.hdr` and run `python3 tools/bake-regional-sky.py --alder /path/to/hdr-originals`.

### Daylight cloud transfer

Coastline GT's [cloud projection](cloud-sheet.mjs) uses the CC0 cloud donors described here. Forest and Ginestre read the Kloofendal 48d cloud structure. Red Mesa uses Kloofendal 38d. Port Meridian and daytime Haruna use Sunflowers. At load time the renderer removes the donor solar disc, estimates opacity from chromaticity and stores linear-light luminance with square-root encoding. A finite layer projects these values into each route's sky and reflection probe. Direct shading uses the same layer on high quality except at the port's grazing sunset. The layer heights and scattering parameters are artistic approximations. Low quality limits the two-channel field to 1024 × 256. The original photographs and their hashes are unchanged.

Rebuild offline with the exact HDR downloads saved as the asset identifier plus the .hdr extension. Run `python3 tools/bake-regional-sky.py /path/to/hdr-originals` from the repository root. The HDR originals do not ship.


## Fruita driving sample

Fruita daylight uses [Rustig Koppie (Pure Sky)](https://polyhaven.com/a/rustig_koppie_puresky), photographed by Greg Zaal with sky edits by Jarod Guest. Poly Haven distributes the original under [CC0 1.0](https://polyhaven.com/license). Coastline GT registered the measured 28.26° solar altitude to the 35.5° course light with the horizon and zenith held fixed, rotated the hemisphere by whole source columns and packed linear radiance into 4096 × 1024 and 2048 × 512 logarithmic WebP variants. The recorded [source, exposure and checksums](canyon.sky.json) correspond to `python3 tools/bake-regional-sky.py /path/to/hdr-originals --fruita`. WebGL derives the sun vector, diffuse probe and estimated cloud transmittance from that registration.

The mist sample takes its ambient radiance from [Kloofendal 28d Misty (Pure Sky)](https://polyhaven.com/a/kloofendal_28d_misty_puresky), photographed by Jenelle van Heerden and processed by Greg Zaal, under [CC0 1.0](https://polyhaven.com/license). The weather layer supplies the visible overcast. The [sample manifest](fruita.sky.json) gives the source and derivative hashes, solar position and exposure. Use the same `bake` function in `tools/bake-regional-sky.py` with the 4096 pixel source and target luminance 0.335. Coastline GT prefilters this upper hemisphere with desert ground bounce for material lighting.


Rain uses [Cedar Bridge](https://polyhaven.com/a/cedar_bridge) by Greg Zaal, [CC0 1.0](https://polyhaven.com/license). Coastline GT excludes buildings, trees and cranes from the lower hemisphere, balances and packs scene-linear upper-hemisphere radiance, then aligns the cloud opening and prefilters the sky for reflections. The [storm manifest](storm.sky.json) records source, processing, orientation and checksums. The world-space rain column matches the horizon at low elevation.

## Registered daylight, sunset and moonlight

The driving renderer derives the illumination and visible hemisphere from the same capture on these clear routes. All three HDRIs are [Poly Haven CC0](https://polyhaven.com/license).

| Circuit | Radiance original | Photography | Processing and sky edit |
| --- | --- | --- | --- |
| Costa delle Ginestre | [Qwantani Afternoon (Pure Sky)](https://polyhaven.com/a/qwantani_afternoon_puresky) | Greg Zaal | Jarod Guest |
| Port Meridian | [Industrial Sunset 02 (Pure Sky)](https://polyhaven.com/a/industrial_sunset_02_puresky) | Sergej Majboroda | Jarod Guest |
| Haruna | [Kloppenheim 02 (Pure Sky)](https://polyhaven.com/a/kloppenheim_02_puresky) | Greg Zaal | Jarod Guest |

Coastline GT crops the 4K upper hemisphere, registers the measured solar or lunar maximum by an integer column shift, meters the horizon and applies a logarithmic encoding. Low quality uses an area integral of the same exposure in scene-linear light at 2048 × 512. The renderer filters a separate roughness pyramid from the same sky after limiting the direct disc and adding local ground bounce. The old Kloppenheim 06 backdrop remains the direct-render fallback.

The new Ginestre crop records the 40.83° sun. The dome, sea and downsized reflection probe share its registered bearing. Both Ginestre and Port Meridian derivatives retain all three logarithmic colour channels with lossless WebP. This prevents chroma blocks from the transport codec appearing in the low-contrast sunset when radiance is expanded. The original radiance capture, solar direction and exposure are unchanged.

See [CELESTIAL.json](CELESTIAL.json) for original URLs, azimuths, exposure, SHA-256 digests and derivatives. Recreate with `python3 tools/bake-regional-sky.py --celestial /path/to/hdr-originals` and the source filenames listed as asset identifiers with the .hdr extension.

## Regional storm exposures

Coastline GT adapted four 2K Radiance panoramas from [Poly Haven](https://polyhaven.com/license) under CC0 1.0. They are lighting references from different locations. They do not identify the real-world source of a track's terrain.

| Region | Original | Credit | Adaptation |
| --- | --- | --- | --- |
| Ginestre | [Quarry Cloudy](https://polyhaven.com/a/quarry_cloudy) | Dimitrios Savva, photography · Jarod Guest, processing | Sky above 17°, directional marine overcast |
| Bayin | [Farmland Overcast](https://polyhaven.com/a/farmland_overcast) | Grzegorz Wronkowski | Sky above 9°, broad cloud band |
| Alpine | [Overcast Soil (Pure Sky)](https://polyhaven.com/a/overcast_soil_puresky) | Sergej Majboroda, photography · Jarod Guest, sky edit | Hemisphere, cool skylight between ridges |
| City | [Snow Field 2 (Pure Sky)](https://polyhaven.com/a/snow_field_2_puresky) | Sergej Majboroda, photography · Jarod Guest, sky edit | Hemisphere, clearing above the water |

The [conversion](../../../tools/bake-storm-skies.py) excludes the ground, meters in linear RGB and encodes 2048 × 512 sky data in the game's logarithmic radiance format. Run `python3 tools/bake-storm-skies.py /path/to/hdr-originals`. The [source inventory](../../../tools/asset-sources.json) records the authors, URLs and checksums for both source and runtime files. Only the selected rainy region loads its derivative. The forest and Akina use the existing Cedar Bridge storm exposure, with a canopy-specific or night-time light field.

## Haruna daylight

Greg Zaal's [Kloofendal 43d Clear (Pure Sky)](https://polyhaven.com/a/kloofendal_43d_clear_puresky), distributed by Poly Haven under [CC0](https://polyhaven.com/license), is the light source for clear daytime driving at Haruna. It supplies illumination and sky radiance only. The terrain is from the separate Haruna survey.

Coastline GT metered and rotated the upper hemisphere, encoded log radiance as 4096 × 1024 and 2048 × 512 WebP, and derived the light vector from the brightest pixel. See [haruna.sky.json](haruna.sky.json) for the source and encoded checksums. Rebuild with `python3 tools/bake-regional-sky.py --haruna /path/to/hdr-originals` and the source named `kloofendal_43d_clear_puresky.hdr`. Rain uses the existing Cedar Bridge capture at separate day and night exposures.

Coastline GT measured the existing five wet-weather hemispheres with
`python3 tools/measure-overcast.py` (NumPy and Pillow). The cosine-weighted
irradiance and angular moments drive diffuse fill, the broad opening in the
clouds and light scattered by tyre spray. No new source images were used.

## Galibier saddle

The clear mountain pass uses [Pizzo Pernice (Pure Sky)](https://polyhaven.com/a/pizzo_pernice_puresky) by Andreas Mischok with sky edits by Jarod Guest, [CC0](https://polyhaven.com/license). The conventional unregistered sky and probe remain the compatibility fallback. The new 4K and 2K lossless log-radiance hemispheres have a measured elevation of 53.13°. The runtime projects the azimuth in [the bake manifest](galibier.sky.json) onto a 68° game bearing for both the visible dome and the filtered reflection probe. The high-pass sky estimates the extra blue return away from the solar disc. A finite secondary layer projects cloud structure from the original Kloofendal 48d sky credited above. These are game lighting approximations.

Rebuild with `python3 tools/bake-regional-sky.py --galibier /path/to/hdr-originals` using `pizzo_pernice_puresky.hdr`. The manifest identifies the Radiance original and the SHA-256 digest of each derivative.

## Red Mesa cloud layer

The regional Red Mesa drive combines the registered Rustig Koppie sun with cloud structure extracted from [Kloofendal 38d Partly Cloudy](https://polyhaven.com/a/kloofendal_38d_partly_cloudy_puresky), photographed by Greg Zaal with sky edits by Jarod Guest, [Poly Haven CC0](https://polyhaven.com/license). Coastline GT integrated the 4K Radiance hemisphere down to 2048 × 512 in linear light and stored a lossless log RGB image. The renderer removes the donor sun before deriving cloud opacity, and registers the projection to the local directional key. The opt-in Fruita scene retains its own lighting. See [capture hashes](squall.sky.json). Rebuild with `python3 tools/bake-regional-sky.py --squall /path/to/hdr-originals`.
