// Crankshaft torque anchors in N·m. Published rated points are included in
// the profiles, which interpolate design estimates between those points.
// The legacy running weights, shifter and rev cut remain in vehicle-specs.
export const ENGINES=Object.freeze({
 '930':{
  architecture:'水平对置六缸',name:'3.0 Turbo flat-six',packMass:192,induction:'turbo',boostShare:.34,boostRpm:[2450,4620],rise:2.15,fall:6.7,
  launchRpm:3100,wheelRadius:.319,shift:'manual',
  torque:[[850,110],[1500,135],[2350,176],[3100,229],[3500,303],[4000,350],
   [4900,344],[5500,331.63],[6000,286],[6650,238]],
  source:'https://newsroom.porsche.com/pdf/c4af878d-e4ed-42d9-b70f-cb07201f26be?print=#page=4',
 },
 svj:{
  architecture:'V12',name:'6.5 V12',packMass:246,induction:'na',launchRpm:4750,wheelRadius:.354,shift:'single-clutch',
  torque:[[950,225],[1600,295],[2700,400],[3900,517],[5100,609],[6100,690],
   [6750,720],[7600,692],[8100,661],[8500,636],[8600,626]],
  source:'https://www.lamborghini.com/en-en/models/aventador/aventador-svj%2C',
 },
 f40:{
  architecture:'V8',name:'2.9 Twin-turbo V8',packMass:199,induction:'turbo',boostShare:.43,boostRpm:[2350,4650],rise:2.45,fall:6.1,
  launchRpm:4250,wheelRadius:.336,shift:'manual',
  torque:[[990,123],[1550,167],[2400,216],[3000,284],[3450,438],[4000,577],
   [5000,564],[6000,539],[7000,479.53],[7350,437],[7750,397]],
  source:'https://www.quattroruote.it/auto/ferrari/f40/f40-005993198707',
 },
 gt3:{
  architecture:'水平对置六缸',name:'3.8 GT3 flat-six',packMass:209,induction:'na',launchRpm:4100,wheelRadius:.342,shift:'dual-clutch',
  torque:[[900,125],[1600,173],[2600,232],[3800,286],[5100,366],[5800,416],
   [6250,440],[7350,422],[8250,405.13],[8600,382],[9000,345]],
  source:'https://files.porsche.com/filestore/download/pap/none/12bbd665-9157-4c8c-9b77-caed3afc0b5f/default/83d5014f-9275-4db6-8b81-7e1764feb7db/Porsche-News-01-2013.pdf#page=3',
 },
 chiron:{
  architecture:'W16',name:'8.0 Four-turbo W16',packMass:455,induction:'turbo',boostShare:.46,boostRpm:[1250,3850],staged:true,rise:3.55,fall:6.1,
  launchRpm:2850,wheelRadius:.365,shift:'dual-clutch',
  torque:[[780,375],[1100,505],[1500,865],[2000,1600],[3000,1600],[3800,1600],
   [5000,1600],[6000,1600],[6500,1590],[6700,1572]],
  source:'https://newsroom.bugatti.com/press-releases/geneva-international-motor-show-2016',
 },
 r8:{
  architecture:'V10',name:'5.2 V10 FSI',packMass:227,induction:'na',launchRpm:4350,wheelRadius:.343,shift:'dual-clutch',
  torque:[[890,148],[1500,222],[2400,303],[3300,391],[4500,475],[5500,529],
   [6600,580],[7400,570],[8000,544.31],[8450,504],[8700,470]],
  source:'https://uploads.audi-mediacenter.com/system/production/car_motorizations/841/file_en/f63f9f26d582242b813de001a7b6f9d2971edbfb/eTD_Audi_R8_Coupe_V10performance_quattro_456_kW_230113.pdf#page=1',
 },
 amggt:{
  architecture:'V8',name:'4.0 M178 Biturbo V8',packMass:226,induction:'turbo',boostShare:.29,boostRpm:[1250,2980],rise:4.7,fall:8.2,
  launchRpm:2800,wheelRadius:.341,shift:'dual-clutch',
  torque:[[760,165],[1100,293],[1500,471],[1900,700],[3500,700],[4800,700],
   [5500,700],[6250,656.96],[6600,614],[7100,541]],
  source:'https://media.mbusa.com/news/the-new-mercedes-amg-gt-r-1',
 },
 gtr:{
  architecture:'V6',name:'3.8 VR38DETT Twin-turbo V6',packMass:263,induction:'turbo',boostShare:.33,boostRpm:[1780,3570],rise:4.2,fall:7.7,
  launchRpm:3520,wheelRadius:.350,shift:'dual-clutch',
  torque:[[810,143],[1450,240],[2050,369],[2810,523],[3600,633],[4500,633],
   [5600,633],[6100,618],[6800,591.66],[7100,546]],
  source:'https://usa.nissannews.com/en-US/releases/2021-nissan-gt-r-press-kit',
 },
});

// Supported game packages assume fabricated mounts, cooling and an adapter.
// Keep rear boxer bays flat-six, mid-engined transaxles longitudinal, and
// front longitudinal bays separate. The W16 stays in its dedicated cradle.
export const DONORS=Object.freeze(Object.fromEntries(Object.entries({
 '930':['gt3'],gt3:['930'],
 f40:['r8'],r8:['f40','svj'],svj:['r8','f40'],chiron:['svj','r8'],
 amggt:['gtr'],gtr:['amggt'],
}).map(([id,donors])=>[id,Object.freeze(donors)])));
