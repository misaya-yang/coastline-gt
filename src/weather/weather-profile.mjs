// The three fixed conditions retain their original lap and ghost identities.
export const WEATHER=Object.freeze([
 Object.freeze({id:'clear',label:'晴 / 干地',note:'干燥路面，视野清晰。秋名山可选白天或夜间。'}),
 Object.freeze({id:'rain',label:'雨天 / 湿地',note:'更长的刹车距离、较低轮胎抓地力，提前收油。'}),
 Object.freeze({id:'fog',label:'雾天 / 低能见度',note:'视距缩短，提前阅读弯道；路面保持干燥。'})
]);
export const WEATHER_CHOICES=Object.freeze([...WEATHER,
 Object.freeze({id:'dynamic',label:'动态',note:'阵雨过后路面逐渐干燥。同编号可重跑，成绩单独记录。'})
]);
export const weatherId=id=>WEATHER_CHOICES.some(w=>w.id===id)?id:'clear';
export const weatherProfile=id=>WEATHER_CHOICES.find(w=>w.id===weatherId(id));
// A bounded set avoids an unbounded number of ghost files. A direct link
// without a forecast number always means #1, including after a garage visit.
export const forecastSeed=value=>(typeof value==='string'||typeof value==='number')&&/^[1-9]$/.test(value)?Number(value):1;
export const weatherSlot=(weather,seed)=>weather==='dynamic'?'dynamic-v1-'+forecastSeed(seed):weatherId(weather);
export const weatherLabel=(weather,seed)=>weather==='dynamic'?'动态 · '+forecastSeed(seed)+' 号':weatherProfile(weather).label;
