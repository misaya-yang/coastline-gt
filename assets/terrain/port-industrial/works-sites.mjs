// Three exact cadastral parcels, measured on the existing race layout.
export const meridianWorksSites=Object.freeze([
 Object.freeze({id:'cold-store',kind:'storage',x:-70.02,z:173.45,width:17.796,depth:25.260,yaw:0}),
 Object.freeze({id:'sheet-shop',kind:'shop',x:21.32,z:260.86,width:22.640,depth:21.520,yaw:Math.PI}),
 Object.freeze({id:'engine-shop',kind:'shop',x:-22.82,z:-251.54,width:22.640,depth:21.520,yaw:0})
]);
export const meridianWorksAt=(x,z)=>meridianWorksSites.find(site=>Math.abs(site.x-x)<.10&&Math.abs(site.z-z)<.10);
export const meridianWorksFallback=id=>'Meridian provisional '+id+' / ';
