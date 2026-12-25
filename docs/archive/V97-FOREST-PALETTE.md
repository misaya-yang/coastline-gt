# Forest color pass
The V96 browser review showed mint-gray grass surfaces, flat blue-gray asphalt, sparse dark needle clumps, and insufficient contrast between open meadow and wooded floor. Target: natural daylight, cool blue atmospheric perspective, warm soil/litter, varied yellow-green grasses, restrained forest greens and warm sunlit wood. No global saturation, contrast filter or route geometry changes.

- Daylight uses warm-white direction, higher elevation, lower hemisphere fill and muted warm ground bounce. The sky gradient is clear blue rather than greenish-gray.
- Forest ground base is olive/brown; ground shader separates warm duff, green moss, sunlit meadow and creek banks, with reduced sky-probe reflection and stronger canopy shade.
- Stem/needle tint variation uses fixed existing random sequence (no spatial resampling). 
- The fixed camera test uses true Three.js scene, same route station and GT-R pose, same renderer, real textures and WebGL. Mac driving remains the final referee; cloud software frame times are not a claim about Mac.

Actual forest A/B at 118, 500, 900 (cloud browser): all six frames compiled and linked with zero GL errors, exact triangle counts. For 118 fixed patches the sky RGB median changed 185/195/193 to 178/192/205; near grass 139/156/133 to 136/153/124. The far hill stayed almost unchanged; that is a remaining atmospheric issue, not evidence that the whole terrain is finished. Additional road-material and atmospheric changes are separately tested in the final candidate.
