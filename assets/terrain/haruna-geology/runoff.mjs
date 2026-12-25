// Catchment axes above the existing road drainage, from the lower outlets
// up to the lava spurs. Row coordinates are x, z, half-width and incision.
const courses=[

  [[65.44,231.55,2.9,0],[63.3,237.1,4.9,1.0],[59.0,242.7,6.6,4.1],[56.0,249.8,8.5,5.1],[53.8,259.8,7.5,3.3],[49.1,268.3,5.5,0]],
  [[33.95,232.78,2.9,0],[32.6,238.9,4.8,1.5],[28.9,244.7,6.8,4.2],[26.1,252.8,8.6,5.4],[22.7,261.3,7.3,3.0],[24.1,273.1,5.0,0]],
  [[111.6,7.2,2.8,0],[112.8,15.2,4.2,.45],[114.1,24.1,6.1,3.3],[116.8,32.9,5.3,4.8],[120.3,40.8,5.3,3.2],[126,46,4,0]],
  [[303.48,-49.42,3.1,0],[298.7,-47.0,4.8,1.5],[293.3,-42.2,7.2,4.7],[286.6,-36.9,8.4,5.5],[276.8,-31.8,7.5,4.7],[265.0,-28.8,5.8,2.2],[259,-23,5,0]],
  [[316.40,-2.60,3.6,0],[312.5,.1,4.5,1.4],[306.1,4.2,6.9,4.0],[299.3,9.5,8.7,6.1],[291.8,15.2,8.4,4.9],[281,20.7,6.2,2.5],[270,22.9,5.0,0]],
  [[415.0,104.0,3.6,0],[419.4,109.1,5.2,1.4],[427.2,114.2,7.0,4.0],[437.9,122.1,9.4,6.0],[449.0,126.7,8.5,4.8],[460.2,133.8,6.3,2.7],[470,140.6,5.0,0]],
  [[377.9,169.4,2.9,0],[381.3,172.6,4.0,.75],[387.7,177.1,5.9,2.5],[395.2,184.9,9.1,5.7],[405.3,192.3,9.7,6.4],[416.1,200.3,8.3,4.2],[426.9,208.9,6.6,2.4],[438.0,214.6,5.2,0]],
  [[353.3,146.0,3.1,0],[349.0,149.8,4.4,1.6],[342.7,152.0,6.6,4.3],[337.0,155.9,8.4,6.0],[330.2,162.5,9.1,7.0],[318.0,162.9,7.8,4.8],[307.0,159.0,5.8,2.6],[295.0,156.4,4.7,0]],
  [[-153.4,76.1,3.1,0],[-151.0,82.5,5.4,1.9],[-142.8,91.1,7.8,4.8],[-133.6,100.2,9.3,6.6],[-125.2,110.3,8.2,3.9],[-118.7,119.2,5.1,0]],
  [[-93.4,82.2,3.7,0],[-93.1,89.2,6.1,2.4],[-98.7,98.7,8.8,5.8],[-98.4,109.3,9.6,5.4],[-92.8,118,7.0,2.1],[-88,125.1,4.1,0]],
  [[-51.5,17.0,3.4,0],[-54.0,23.2,5.8,1.5],[-58.8,30.0,8.4,4.1],[-65.3,36.2,9.1,5.0],[-69.3,43.2,6.4,2.1],[-73.0,48.4,4.9,0]],
];

const mix=(a,b,t)=>a+(b-a)*t;
const clamp=t=>Math.min(1,Math.max(0,t));
const smooth=t=>{const s=clamp(t);return s*s*(3-2*s);};
const reaches=courses.map(path=>{
  const x0=Math.min(...path.map(([x,,w])=>x-1.4*w));
  const x1=Math.max(...path.map(([x,,w])=>x+1.4*w));
  const z0=Math.min(...path.map(([,z,w])=>z-1.4*w));
  const z1=Math.max(...path.map(([,z,w])=>z+1.4*w));
  return {x0,x1,z0,z1,path,
    segments:path.slice(0,-1).map(([x,z,width,depth],i)=>{
      const [p,q,nextWidth,nextDepth]=path[i+1];
      return {x,z,dx:p-x,dz:q-z,width,depth,nextWidth,nextDepth,length2:(p-x)**2+(q-z)**2};
    }),
  };
});

export function harunaRunoffDepth(x,z) {
  let cut=0;
  for(const river of reaches) {
    if(x<river.x0||x>river.x1||z<river.z0||z>river.z1)continue;
    for(const a of river.segments) {
      const dx=x-a.x,dz=z-a.z;
      const t=clamp((dx*a.dx+dz*a.dz)/a.length2);
      const w=mix(a.width,a.nextWidth,t);
      const d=Math.hypot(dx-t*a.dx,dz-t*a.dz)/w;
      if(d>=1.39)continue;
      // Recess the channeled bed with broad, graded banks. The weaker
      // apron where it reaches the road blends to the built inlet invert.
      cut=Math.max(cut,mix(a.depth,a.nextDepth,t)*(1-smooth(d/1.39)));
    }
  }
  return cut;
}

export function harunaRunoffSamples() {
  return reaches.flatMap(reach=>reach.segments.flatMap(a=>{
    const samples=Math.ceil(Math.sqrt(a.length2)/2.55);
    return Array.from({length:samples},(_,i)=>{
      const t=i/samples;
      return [a.x+t*a.dx,a.z+t*a.dz,mix(a.width,a.nextWidth,t),
        Math.atan2(a.dz,a.dx),mix(a.depth,a.nextDepth,t)];
    });
  }));
}
