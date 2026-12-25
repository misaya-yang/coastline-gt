export const sections=[
 ['exterior','外观','外观改件','body'],['paint','喷漆','分区喷漆','paint'],
 ['decals','贴花','贴花图层','layers'],['power','动力','动力总成','engine'],
 ['chassis','底盘','底盘与轮胎','wheel'],['tune','精调','机械精调','tune'],
 ['compare','对比','性能对比','chart'],['saves','方案','本地方案','save']
];

export const presets=[['stock','原厂'],['street','街道'],['track','赛道'],['drift','漂移'],['rally','拉力']];
export const levels=[['stock','原厂'],['sport','运动'],['race','竞赛']];
export const paintZones=[['body','车身'],['hood','引擎盖'],['mirrors','后视镜'],['rims','轮圈'],['calipers','卡钳'],['wing','尾翼']];
export const decalZones=[['hood','引擎盖'],['roof','车顶'],['left','左侧'],['right','右侧']];
export const finishes=[['gloss','亮光'],['metallic','金属'],['pearl','珠光'],['satin','缎面'],['matte','哑光']];
export const shapes=[['stripe','条纹'],['number','号码'],['bolt','闪电'],['roundel','圆徽']];
export const zoneCameras={body:'orbit',hood:'hood',mirrors:'side',rims:'rim',calipers:'rim',wing:'rear',roof:'hood',left:'side',right:'sideRight'};
export const swatches=[['#eeeeeb','冰川白'],['#c1c8cc','钛银'],['#23262d','石墨黑'],['#d53a38','赛道红'],['#db8896','樱粉'],['#d68b3e','蓬金'],['#23695b','松柏绿'],['#315da6','群青']];
export const hexColor=/^#[0-9a-f]{6}$/i;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));

export function hsvFor(hex){
 const [r,g,b]=hex.slice(1).match(/../g).map(part=>parseInt(part,16)/255);
 const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;
 let hue=0;
 if(d){
  if(max===r)hue=(g-b)/d;
  else if(max===g)hue=2+(b-r)/d;
  else hue=4+(r-g)/d;
 }
 return {h:(hue*60+360)%360,s:max?d/max*100:0,v:max*100};
}

export function hexFor({h,s,v}){
 const hue=((h%360)+360)%360,sat=clamp(s,0,100)/100,value=clamp(v,0,100)/100;
 const c=sat*value,x=c*(1-Math.abs(hue/60%2-1)),off=value-c;
 const rgb=[[c,x,0],[x,c,0],[0,c,x],[0,x,c],[x,0,c],[c,0,x]][Math.floor(hue/60)];
 return '#'+rgb.map(channel=>Math.round((channel+off)*255).toString(16).padStart(2,'0')).join('');
}

export function atRpm(curve,rpm){
 const end=curve.findIndex(point=>point.rpm>=rpm);
 if(end===0)return curve[0];
 if(end<0)return curve.at(-1);
 const a=curve[end-1],b=curve[end],t=(rpm-a.rpm)/(b.rpm-a.rpm||1);
 return {rpm,nm:a.nm+(b.nm-a.nm)*t,hp:a.hp+(b.hp-a.hp)*t};
}
