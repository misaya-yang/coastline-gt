export const WEATHER=Object.freeze([
 Object.freeze({id:'clear',label:'晴 / 干地',note:'原始天空与抓地力；秋名山仍为夜间。'}),
 Object.freeze({id:'rain',label:'雨天 / 湿地',note:'更长的刹车距离、较低轮胎抓地力，提前收油。'}),
 Object.freeze({id:'fog',label:'雾天 / 低能见度',note:'视距缩短，提前阅读弯道；路面保持干燥。'})
]);
export const weatherId=id=>WEATHER.some(w=>w.id===id)?id:'clear';
export const weatherProfile=id=>WEATHER.find(w=>w.id===weatherId(id));
