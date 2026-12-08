// Free orbit for the spacecraft views (Spacecraft, Build, Deployment).
// OrbitControls keeps what it does well: zoom (wheel, trackpad pinch, two-finger pinch), pan (right-drag, Shift-drag, two fingers),
// damping and the distance limits. Its own rotation holds the camera between the poles, so a drag stops at the top and at the bottom
// of the model. That rotation is switched off here and replaced by a turn about the camera's own axes: a drag turns the model a full
// 360 degrees in any direction, over the top and underneath, and the camera's up vector turns with it. With controls.enableDamping
// the turn eases in like OrbitControls' damping (dampingFactor per 60 Hz frame): it lags the pointer a little and ends exactly where
// the drag says, never past it. Grabbing the model (any button, any finger, the wheel) stops auto-rotation and an upright tween.
// upright(ms) brings the camera's up back to world +y (the views call it with their preset and reset framings).
// The optional "Reset view" button calls api.onReset, which each view sets to its own starting framing.
// No em dash anywhere (project rule).

export function freeOrbit(THREE, camera, controls, { speed = 0.55, mount = null } = {}) {
  const dom = controls.domElement;
  controls.enableRotate = false;
  const UP = new THREE.Vector3(0, 1, 0);
  const _q = new THREE.Quaternion(), _off = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _ax = new THREE.Vector3();
  const pend = new THREE.Vector3(), _s = new THREE.Vector3();  // turn still to apply: world axis x angle [rad] (damping)
  const tween = { on: false, u0: new THREE.Vector3(), q: new THREE.Quaternion(), start: 0, ms: 700 };
  const touches = new Map();                                  // touch pointers down on the canvas: id -> [x, y]
  let drag = null;                                            // the pointer turning the model: { id, x, y }

  // the camera's right and up in world space, from its position, target and up vector (not from its quaternion, which a view's
  // own camera animation may have left a frame behind)
  function basis() {
    _f.copy(controls.target).sub(camera.position).normalize();
    _r.crossVectors(_f, camera.up);
    if (_r.lengthSq() < 1e-12) _r.set(1, 0, 0).applyQuaternion(camera.quaternion);
    _r.normalize();
    _u.crossVectors(_r, _f).normalize();
  }
  // turn the camera about the target by ang [rad] about a world axis; its up vector turns with it
  function turn(axis, ang) {
    basis();
    _q.setFromAxisAngle(axis, ang);
    _off.copy(camera.position).sub(controls.target).applyQuaternion(_q);
    camera.position.copy(controls.target).add(_off);
    camera.up.copy(_u).applyQuaternion(_q);
    camera.lookAt(controls.target);
  }
  // a drag of (dx, dy) pixels: the model turns about the screen axis at right angles to the drag, so the point under the pointer
  // follows it; one viewport height of drag is speed x 360 degrees (the same scale as OrbitControls.rotateSpeed)
  function dragBy(dx, dy) {
    const len = Math.hypot(dx, dy);
    if (!len) return;
    basis();
    _ax.copy(_u).multiplyScalar(dx).addScaledVector(_r, dy).normalize();
    const ang = -2 * Math.PI * speed * len / Math.max(1, dom.clientHeight);
    if (controls.enableDamping) pend.addScaledVector(_ax, ang); else turn(_ax, ang);
  }

  function grab() { tween.on = false; controls.autoRotate = false; }
  function beginDrag(id, x, y) {
    grab();
    drag = { id, x, y };
    try { dom.setPointerCapture(id); } catch (e) { /* pointer already gone */ }
    controls.dispatchEvent({ type: 'start' });
  }
  function endDrag() {
    if (!drag) return;
    drag = null;
    controls.dispatchEvent({ type: 'end' });
  }

  function onDown(ev) {
    if (controls.enabled === false) return;
    grab();
    if (ev.pointerType === 'touch') {
      touches.set(ev.pointerId, [ev.clientX, ev.clientY]);
      if (touches.size === 1) beginDrag(ev.pointerId, ev.clientX, ev.clientY);
      else endDrag();                                         // two fingers: OrbitControls zooms and pans
      return;
    }
    if (ev.button === 0 && !(ev.ctrlKey || ev.metaKey || ev.shiftKey)) beginDrag(ev.pointerId, ev.clientX, ev.clientY);
  }
  function onMove(ev) {
    if (ev.pointerType === 'touch' && touches.has(ev.pointerId)) touches.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (!drag || ev.pointerId !== drag.id) return;
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    drag.x = ev.clientX; drag.y = ev.clientY;
    dragBy(dx, dy);
  }
  function onUp(ev) {
    if (ev.pointerType === 'touch') {
      touches.delete(ev.pointerId);
      if (drag && ev.pointerId === drag.id) endDrag();
      // back to one finger after a pinch: that finger turns the model again, from where it is now
      if (!drag && touches.size === 1) { const [[id, [x, y]]] = touches; beginDrag(id, x, y); }
      return;
    }
    if (drag && ev.pointerId === drag.id) endDrag();
  }
  const onStart = () => { tween.on = false; controls.autoRotate = false; };   // OrbitControls' own pan and zoom, and this drag
  dom.addEventListener('pointerdown', onDown);
  dom.addEventListener('pointermove', onMove);
  dom.addEventListener('pointerup', onUp);
  dom.addEventListener('pointercancel', onUp);
  dom.addEventListener('wheel', grab, { passive: true });
  controls.addEventListener('start', onStart);

  // bring the camera's up vector back to world +y over ms (call it with a framing that has a fixed direction, never straight up or down)
  function upright(ms = 700) {
    pend.set(0, 0, 0);
    tween.u0.copy(camera.up).normalize();
    if (tween.u0.dot(UP) > 0.999999 || ms <= 0) { camera.up.copy(UP); tween.on = false; return; }
    tween.q.setFromUnitVectors(tween.u0, UP);
    tween.start = performance.now(); tween.ms = ms; tween.on = true;
  }

  // once a frame, before controls.update(): the damped part of the turn, and the upright tween
  function update(dt) {
    dt = Math.max(0, Math.min(0.1, dt || 0));
    const a = pend.length();
    if (a > 0) {
      const f = a < 1e-5 ? 1 : 1 - Math.pow(1 - controls.dampingFactor, dt * 60);   // OrbitControls' factor per 60 Hz frame
      _s.copy(pend).multiplyScalar(f);
      turn(_ax.copy(_s).normalize(), _s.length());
      pend.sub(_s);
    }
    if (tween.on) {
      const f = Math.min(1, (performance.now() - tween.start) / tween.ms), e = f * f * (3 - 2 * f);
      _q.identity().slerp(tween.q, e);
      camera.up.copy(tween.u0).applyQuaternion(_q);
      if (f >= 1) { camera.up.copy(UP); tween.on = false; }
    }
  }

  const api = {
    update, upright,
    onReset: null,
    reset() { grab(); if (api.onReset) api.onReset(); else upright(0); },
    get dragging() { return !!drag; },
    get settling() { return pend.lengthSq() > 0; },
    dispose() {
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerup', onUp);
      dom.removeEventListener('pointercancel', onUp);
      dom.removeEventListener('wheel', grab);
      controls.removeEventListener('start', onStart);
      if (btn) btn.remove();
    },
  };

  // "Reset view": bottom right of the viewport the canvas sits in
  let btn = null;
  if (mount) {
    btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'btn fo-reset'; btn.textContent = 'Reset view';
    btn.title = 'Back to the starting view, upright';
    Object.assign(btn.style, { position: 'absolute', right: '10px', bottom: '10px', zIndex: '3', padding: '4px 10px', fontSize: '12px', opacity: '0.92' });
    btn.addEventListener('click', () => api.reset());
    mount.appendChild(btn);
  }
  return api;
}
