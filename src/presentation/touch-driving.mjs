// Touch values are driver requests. The existing vehicle simulation still owns
// tyre grip, speed-sensitive rack travel and the hydraulic/pedal response.
const unit = n => Math.min(1, Math.max(0, n));
const isSteer = name => name === 'left' || name === 'right';
const isService = name => name === 'throttle' || name === 'brake';

export function railSteer(x, left, width) {
  if (!Number.isFinite(x) || !Number.isFinite(left) || !(width > 0)) return 0;
  const dx = x - left - width / 2;
  // Six CSS px absorb involuntary thumb motion. Full lock is reachable before
  // the glass edge; the middle has enough resolution to trim a fast bend.
  const span = Math.max(1, width / 2 - Math.min(16, width * .12) - 6);
  const u = unit((Math.abs(dx) - 6) / span);
  return u ? Math.sign(dx) * u * (.58 + .42 * u) : 0;
}

// Resting the thumb gives a normal full pedal. Deliberately drawing it upward
// eases off continuously; no pressure sensor or force-touch hardware required.
export function pedalTravel(startY, y, height) {
  if (!Number.isFinite(startY) || !Number.isFinite(y)) return 1;
  return 1 - unit((startY - y - 8) / Math.max(34, Math.min(52, height * .72 || 40)));
}

// Keep the existing pause-menu presets useful for touch without changing
// physical vehicle lock or the gamepad/keyboard response. Endpoints stay exact.
export function touchSteeringResponse(value, preset) {
  const v = unit(Math.abs(value));
  const curve = preset === 'smooth' ? -.38 : preset === 'sharp' ? .30 : 0;
  return Math.sign(value) * (v + curve * v * (1 - v));
}

export function connectTouchDriving(hub, doc, win, canDrive) {
  const buttons = Array.from(hub.querySelectorAll('[data-pedal]'));
  const rail = hub.querySelector('.steering');
  const byName = new Map(buttons.map(b => [b.dataset.pedal, b]));
  const active = new Map();
  const touch = {throttle:0, brake:0, steer:0, steeringTouch:false, touchDriver:false, handbrake:false, nitro:false};
  let steerId = null, lastMarker = null;
  const lastPressure = new Map();

  function publish() {
    touch.throttle = touch.brake = touch.steer = 0;
    touch.handbrake = touch.nitro = false;
    touch.steeringTouch = steerId !== null;
    for (const p of active.values()) {
      if (p.kind === 'steer') touch.steer = p.value;
      else if (isService(p.name)) touch[p.name] = Math.max(touch[p.name], p.value);
      else if (p.name) touch[p.name] = true;
    }
    // A second finger on the brake should never fight a still-held throttle.
    touch.throttle *= 1 - touch.brake;
    const marker = (50 + 42 * touch.steer).toFixed(1) + '%';
    if (rail && marker !== lastMarker) { rail.style.setProperty?.('--steer-position', marker); lastMarker = marker; }
    for (const b of buttons) {
      const n = b.dataset.pedal;
      const down = isSteer(n) ? (n === 'left' ? touch.steer < 0 : touch.steer > 0) : !!touch[n];
      b.classList.toggle('is-down', down);
      if (isService(n) && lastPressure.get(n) !== touch[n]) {
        b.style?.setProperty?.('--pedal-level', String(touch[n])); lastPressure.set(n, touch[n]);
      }
    }
  }
  const rectOf = b => b?.getBoundingClientRect?.();
  function slide(p, e) {
    if (p.kind === 'steer') {
      p.value = p.rect?.width && Number.isFinite(e.clientX)
        ? railSteer(e.clientX, p.rect.left, p.rect.width) : (p.owner.dataset.pedal === 'left' ? -.5 : .5);
      return;
    }
    if (!p.boxes || !Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
    const x = e.clientX, y = e.clientY;
    const horizontallyNear = (b, margin) => x >= b.left - margin && x <= b.right + margin;
    // Allow a deliberate vertical feather above the button, plus a small grip
    // margin below. Between the pedals hold the previous choice for only 6px.
    const inside = (b, margin) => horizontallyNear(b, margin) && y >= b.top - 64 && y <= b.bottom + 16;
    const service = ['brake','throttle'].find(n => p.boxes[n] && inside(p.boxes[n], 0));
    // Secondary actions require entering their actual well (not its edge).
    // A driver with two thumbs can move off the pedal, flick the handbrake,
    // then get back on throttle without lifting the steering thumb.
    const inAux = (b,inset) => b && x>=b.left+inset && x<=b.right-inset && y>=b.top+inset && y<=b.bottom-inset;
    let next = service || ['handbrake','nitro'].find(n => inAux(p.boxes[n], p.name===n ? 0 : 4));
    if (!next && isService(p.name) && inside(p.boxes[p.name], 6)) next = p.name;
    if (isService(next) && !isService(p.name)) p.startY = y;
    p.name = next || null;
    p.value = !next ? 0 : isService(next) ? pedalTravel(p.startY,y,p.boxes[next].height) : 1;
  }
  function move(e) {
    const p = active.get(e.pointerId);
    if (!p) return;
    const name = p.name, value = p.value;
    slide(p, e);
    if (name !== p.name || value !== p.value) publish();
  }
  function release(e, owner) {
    const p = active.get(e.pointerId);
    if (!p || (owner && owner !== p.owner)) return;
    active.delete(e.pointerId);
    if (steerId === e.pointerId) steerId = null;
    publish();
  }
  function clear() {
    const held = [...active];
    active.clear(); steerId = null; touch.touchDriver = false; publish();
    for (const [id, p] of held) {
      try { if (p.owner.hasPointerCapture?.(id)) p.owner.releasePointerCapture(id); } catch {}
    }
  }
  for (const b of buttons) {
    b.addEventListener('pointerdown', e => {
      if (!canDrive() || active.has(e.pointerId) || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      const name = b.dataset.pedal, kind = isSteer(name) ? 'steer' : isService(name) ? 'service' : 'aux';
      if (kind === 'steer' && steerId !== null) return;
      const p = {owner:b, name, kind, value:1, startY:e.clientY, captured:false};
      if (kind === 'steer') { steerId = e.pointerId; p.rect = rectOf(rail); }
      if (kind !== 'steer') {
        const boxes = {};
        for (const n of ['brake','throttle','handbrake','nitro']) {
          const box = rectOf(byName.get(n)); if (box?.width) boxes[n] = box;
        }
        if (boxes.brake && boxes.throttle) p.boxes = boxes;
      }
      touch.touchDriver = true; active.set(e.pointerId, p); slide(p, e);
      try { b.setPointerCapture(e.pointerId); p.captured = !!b.hasPointerCapture?.(e.pointerId); } catch {}
      publish();
    });
    b.addEventListener('pointermove', move);
    for (const event of ['pointerup','pointercancel','lostpointercapture']) b.addEventListener(event, e => release(e, b));
    b.addEventListener('contextmenu', e => e.preventDefault());
  }
  // If pointer capture fails, window still sees movement and release outside
  // the starting button. Never turn an old pre-pause finger into a new press.
  win.addEventListener('keydown', e => {
    if (!active.size && /^(?:Arrow(?:Up|Down|Left|Right)|Key[WASDN]|Space|Shift(?:Left|Right))$/.test(e.code)) touch.touchDriver = false;
  });
  win.addEventListener('pointermove', e => { const p = active.get(e.pointerId); if (p && !p.captured) move(e); });
  for (const event of ['pointerup','pointercancel']) win.addEventListener(event, e => release(e));
  for (const event of ['blur','pagehide','orientationchange']) win.addEventListener(event, clear);
  win.screen?.orientation?.addEventListener?.('change', clear);
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) clear(); });
  return {touch, clear};
}
