// Road-local dimensions in metres. The surface binder and drainage field
// share the positions and footprints of the visible wearing-course repairs.
const patch=(lateral,station,halfWidth,halfLength,skew,blend,depth)=>({
 lateral,station,halfWidth,halfLength,skew,blend,depth
});

export const mesaRepairs=[
 patch(-2.47,29.7,1.17,3.46,.032,.91,.031),
 patch(2.58,62.8,1.24,5.70,-.026,.79,.024),
 patch(-3.68,123.6,.84,3.20,.043,.78,.029),
 patch(2.40,207.1,1.63,6.28,.028,.68,.041),
 patch(-2.98,360.6,1.21,3.85,-.025,.84,.027),
 patch(4.07,511.2,.72,5.12,.035,.75,.021),
 // Washout fixes and intermittent cold-mix patches beyond the bridge.
 patch(2.78,620.7,1.18,3.72,-.051,.72,.023),
 patch(-4.34,699.4,.92,7.43,.037,.65,.028),
 patch(3.41,782.1,1.71,8.05,-.027,.86,.025),
 patch(-2.94,867.2,1.93,6.31,-.067,.70,.029),
 patch(-1.52,935.8,.69,4.20,.028,.92,.016),
 patch(3.76,998.2,1.02,10.13,-.044,.78,.021),
 // A narrow replacement swath and older patched tar on the basin approach.
 patch(-3.17,1104.3,2.07,14.20,.036,.71,.018),
 patch(3.49,1227.9,1.08,2.57,.021,.67,.028),
 patch(-4.63,1322.8,.69,5.23,-.043,.90,.021),
 patch(1.93,1414.6,1.61,7.18,.034,.52,.017),
 patch(-2.75,1496.2,2.13,11.51,.016,.67,.018),
 patch(3.18,1608.6,1.63,6.80,-.054,.82,.027),
 patch(-3.91,1682.4,.87,3.18,.030,.76,.019),
 // Longer paving joints and erosion damage on the shaded return.
 patch(2.32,1749.0,1.81,11.44,.029,.66,.022),
 patch(-3.74,1845.4,1.42,4.48,-.062,.77,.021),
 patch(4.26,1944.1,.81,5.91,.052,.90,.023),
 patch(-1.89,1995.2,.95,8.63,.032,.68,.018),
 patch(-3.22,2075.6,1.40,5.87,-.031,.74,.021),
 patch(2.56,2166.0,2.29,10.97,.009,.67,.019),
 patch(4.31,2251.2,.80,3.65,.033,.83,.020),
 patch(-3.02,2334.1,1.37,6.20,-.044,.74,.024),
 patch(2.91,2393.4,1.59,5.71,.038,.68,.023),
];
