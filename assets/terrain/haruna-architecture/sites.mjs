export function harunaRoadsideSites(track, datum, ground) {
  const sample = (key,s,d,radius,halfLength,halfWidth) => {
    const p=track.sample(s),co=Math.cos(p.yaw),si=Math.sin(p.yaw);
    const x=p.x+co*d,z=p.z-si*d,groundAt=(u,v)=>ground(x+co*u+si*v,z-si*u+co*v);
    const support = [];
    for (const u of [-halfWidth,0,halfWidth]) for (const v of [-halfLength,0,halfLength])
      support.push(groundAt(u,v));
    const minSetback = Math.min(...[-halfWidth,halfWidth].flatMap(u=>[-halfLength,halfLength].map(v=>
      datum.near(x+co*u+si*v,z-si*u+co*v).d)));
    return {key,s,d,x,z,y:Math.max(...support)+.12,yaw:p.yaw,radius,minSetback};
  };
  return [
    sample('yaseoneWaterTower',73,-15.6,4.9,4.48,1.83),
    sample('ridgeLookout',3867,17.2,6.75,5.99,2.84),
  ];
}
