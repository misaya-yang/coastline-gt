// The three single-tier workshops stay fitted to the original stub dimensions.
export const meridianWorksSites=Object.freeze([
 Object.freeze({id:'cold-store',kind:'storage',x:-70.02,z:173.45,width:17.796,depth:25.260,yaw:0}),
 Object.freeze({id:'sheet-shop',kind:'shop',x:21.32,z:260.86,width:22.640,depth:21.520,yaw:Math.PI}),
 Object.freeze({id:'engine-shop',kind:'shop',x:-22.82,z:-251.54,width:22.640,depth:21.520,yaw:0})
]);

// Surveyed parcels either side of the old railway. Decks and door heights are
// the Blender dimensions in metres, decoupled from the generic shed envelope.
// East of the rail yard the two layouts have different streets and lot centres.
const E=Math.PI/2,W=-E,S=Math.PI;
export const railwayParcels=Object.freeze([
 ['press-shop',-158.82,32.20,'inner-open-workshop',W],
 ['silo-screening',-151.31,71.94,'inner-quay-store',W],
 ['hoist-store',-156.98,126.23,'inner-pump-exchange',0],
 ['canal-boilers',-154.69,214.45,'north-hydraulic',E,-4],
 ['coopers',-154.99,257.03,'inner-ropeworks',E,-7],
 ['inbound-flour',-153.58,313.82,'inner-wool-bond',S,-5],
 ['grain-office',-149.32,351.31,'inner-worker-street',E],
 ['goods-end',-112.63,398.99,'belt-scale-recovery',S],
 ['machine-room',-60.65,126.97,'inner-open-workshop',W],
 ['station-house',-63.58,354.58,'west-city-exchange',S],
 ['rail-canteen',-70.48,400.68,'inner-market-hall',E],
 ['tram-workshop',-17.00,260.83,'inner-open-workshop',0],
 ['bond-apron',-22.74,400.33,'inner-ropeworks',W],
 ['coastal-workers',19.65,398.83,'inner-worker-street',S],
 ['station-arcade',64.87,358.31,'quarter-arcade',S],
 ['station-arcade',65.84,358.10,'quarter-arcade',S],
 ['booking-office',68.10,264.55,'inner-market-hall',0],
 ['booking-office',60.17,261.51,'inner-market-hall',0],
 ['city-tramworks',108.66,351.31,'inner-pump-exchange',S],
 ['city-tramworks',113.37,353.69,'inner-pump-exchange',S],
 ['north-customs',108.35,263.32,'inner-wool-bond',0],
 ['north-customs',108.18,256.70,'inner-wool-bond',0],
 ['tram-terminal',153.26,354.56,'inner-market-hall',W],
 ['tram-terminal',158.34,351.97,'inner-market-hall',W],
 ['harbour-ferry',149.97,265.99,'inner-quay-store',0],
 ['passenger-terminal',237.26,303.66,'quarter-customs',W],
 ['passenger-terminal',194.29,309.58,'quarter-customs',W],
 ['motor-repair',196.83,263.46,'inner-open-workshop',0],
 ['motor-repair',194.39,264.19,'inner-open-workshop',W],
 ['tram-lodge',241.45,352.84,'inner-worker-street',W],
 ['post-office',241.95,397.84,'east-basin-canal-house',W],
 ['water-control',283.89,310.74,'inner-pump-exchange',S],
 ['junction-pump',197.16,354.82,'inner-pump-exchange',W],
 ['signal-stores',239.43,267.40,'inner-worker-street',W]
].map(([id,x,z,kind,yaw,shift=0])=>Object.freeze({id,x,z,kind,yaw,shift,tiered:true})));

const addresses=[...meridianWorksSites,...railwayParcels];
export const meridianWorksAt=(x,z)=>addresses.find(site=>Math.abs(site.x-x)<.10&&Math.abs(site.z-z)<.10);
export const meridianWorksFallback=id=>'Meridian provisional '+id+' / ';
