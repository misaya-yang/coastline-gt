// The static module graph can fail before main.mjs can construct its own
// recovery surface. Keep this entry independent of the renderer and catalogue.
try{
 await import('./main.mjs');
}catch(error){
 if(!document.querySelector('.renderer-failure')){
  console.error('Race entry unavailable',error);
  const panel=document.getElementById('startup-retry').content.cloneNode(true);
  const retry=panel.querySelector('button');
  retry.addEventListener('click',()=>location.reload());
  document.getElementById('hud').inert=true;
  document.body.appendChild(panel);
  retry.focus();
 }
}
