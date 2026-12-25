// Gate only driving, never the paddock. Observe the shape of the usable page,
// not the device's reported rotation: a browser or split view may disagree.
export function createPhoneLandscape({window:win,document:doc,coarse,driving,onPortrait}){
  const dialog=doc.getElementById('phoneGrid');
  if(!coarse||!dialog)return {gate:()=>false,close(){},leave(){}};
  const title=doc.getElementById('phoneGridTitle'),hint=doc.getElementById('phoneGridHint');
  const proceed=doc.getElementById('phoneGridGo'),back=doc.getElementById('phoneGridBack');
  const automatic=doc.getElementById('phoneGridAuto'),hud=doc.getElementById('hud');
  const root=doc.documentElement,orientation=win.screen?.orientation;
  const nativeLock=!!(doc.fullscreenEnabled&&root?.requestFullscreen&&orientation?.lock);
  const landscape=()=>win.innerWidth>win.innerHeight;
  let task=null,ownsLock=false,ownsFullscreen=false,serial=0,trying=false,manualOnly=false;
  function releaseNative(){
    if(ownsLock){ownsLock=false;try{orientation.unlock()}catch{}}
    if(ownsFullscreen){ownsFullscreen=false;if(doc.fullscreenElement===root)doc.exitFullscreen()?.catch(()=>{});}
  }
  function close(){
    const last=task;serial++;task=null;
    if(dialog.open||dialog.hasAttribute('open')){if(dialog.close)dialog.close();else {dialog.removeAttribute('open');hud.inert=false;}}
    return last;
  }
  function leave(){close();releaseNative();}
  function paint(){
    if(!task)return;
    const ready=landscape(),resume=task.resume;
    dialog.dataset.ready=ready?'yes':'no';
    title.textContent=ready?(resume?'准备好继续了吗？':'准备就位'):(resume?'比赛已暂停':'横过手机，准备发车');
    hint.textContent=ready?(resume?'进度还在原处。准备好后再继续。':'横屏视野已就绪，点下方按钮发车。'):
      (resume?'横过手机再继续，计时和车辆都已暂停。':'竖屏也能选车和赛道，驾驶时请把手机横过来。');
    proceed.textContent=resume?'继续驾驶':'发车';
    proceed.hidden=!ready;automatic.hidden=ready||!nativeLock||manualOnly;automatic.disabled=trying;
    back.textContent=resume?'返回暂停菜单':'返回设置';
    // A focused button that becomes hidden must not strand a keyboard user.
    if(ready&&(doc.activeElement===automatic||doc.activeElement===title))proceed.focus({preventScroll:true});
  }
  function gate(action,resume=false){
    if(landscape())return false;
    if(!task){
      task={action,resume};manualOnly=false;
      if(dialog.showModal)dialog.showModal();else {dialog.setAttribute('open','');hud.inert=true;}
      title.focus({preventScroll:true});
    }
    paint();return true;
  }
  function sync(){
    if(!landscape()&&driving())onPortrait(); // synchronously pauses the simulation and clears inputs
    paint(); // never starts or resumes a race on a resize event
  }
  proceed.addEventListener('click',()=>{if(task&&landscape())close().action();});
  back.addEventListener('click',leave);
  dialog.addEventListener('cancel',ev=>{ev.preventDefault();leave();});
  dialog.addEventListener('keydown',ev=>ev.stopPropagation());
  automatic.addEventListener('click',async()=>{
    if(!nativeLock||!task||trying)return;
    const attempt=serial;trying=true;paint();
    try{
      if(!doc.fullscreenElement){await root.requestFullscreen();ownsFullscreen=true;}
      if(attempt!==serial){releaseNative();return;}
      await orientation.lock('landscape');ownsLock=true;
      if(attempt!==serial)releaseNative();
    }catch{manualOnly=true;releaseNative();} // ordinary iOS tabs use physical rotation only
    finally{trying=false;paint();}
  });
  win.addEventListener('resize',sync);
  win.addEventListener('pageshow',sync);
  orientation?.addEventListener?.('change',sync);
  return {gate,close,leave};
}
