// Keyboard + mouse input. Mouse steering only while the button is held or
// the toggle (V) is on, with a dead zone at the centre — a parked cursor
// never banks the plane. Ctrl is never used for anything.
// First line: keyboard and mouse input with hold-to-steer mouse control.
export function createInput() {
  const keys = new Set();
  const input = {
    pitch: 0, roll: 0, yaw: 0, throttleDelta: 0,
    mouseSteer: false, mouseDown: false, mouseX: 0, mouseY: 0,
    toggleMouse: false,
  };
  const pressed = new Set(); // edge-triggered keys, consumed by main
  let onKey = null;

  function keyDown(e) {
    if (e.ctrlKey || e.metaKey) return; // Ctrl is never a game key
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!e.repeat) pressed.add(k);
    keys.add(k);
    if (onKey) onKey(k, e);
  }
  function keyUp(e) { keys.delete(e.key.toLowerCase()); }
  function mouseDown(e) { input.mouseDown = true; input.mouseX = e.clientX; input.mouseY = e.clientY; }
  function mouseUp() { input.mouseDown = false; }
  function mouseMove(e) { input.mouseX = e.clientX; input.mouseY = e.clientY; }

  globalThis.addEventListener('keydown', keyDown);
  globalThis.addEventListener('keyup', keyUp);
  globalThis.addEventListener('mousedown', mouseDown);
  globalThis.addEventListener('mouseup', mouseUp);
  globalThis.addEventListener('mousemove', mouseMove);

  function poll() {
    const k = keys;
    // Pitch: ArrowUp = nose down (stick forward), ArrowDown = nose up.
    let pitch = 0;
    if (k.has('arrowup')) pitch -= 1;
    if (k.has('arrowdown')) pitch += 1;
    let roll = 0;
    if (k.has('arrowleft')) roll -= 1;
    if (k.has('arrowright')) roll += 1;
    let yaw = 0;
    if (k.has('a')) yaw -= 1;
    if (k.has('q')) yaw -= 1;
    if (k.has('d')) yaw += 1;
    if (k.has('e')) yaw += 1;
    let throttleDelta = 0;
    if (k.has('w')) throttleDelta += 0.9;
    if (k.has('s')) throttleDelta -= 0.9;

    // Mouse steering: active while held or toggled; dead zone in the middle.
    const steering = input.mouseDown || input.toggleMouse;
    if (steering) {
      const cx = globalThis.innerWidth / 2, cy = globalThis.innerHeight / 2;
      const nx = (input.mouseX - cx) / cx, ny = (input.mouseY - cy) / cy;
      const dz = 0.12;
      const ax = Math.abs(nx) < dz ? 0 : (nx - Math.sign(nx) * dz) / (1 - dz);
      const ay = Math.abs(ny) < dz ? 0 : (ny - Math.sign(ny) * dz) / (1 - dz);
      roll = Math.max(-1, Math.min(1, roll + ax));
      pitch = Math.max(-1, Math.min(1, pitch - ay));
    }
    input.pitch = pitch; input.roll = roll; input.yaw = yaw;
    input.throttleDelta = throttleDelta;
    input.mouseSteer = steering;
    return input;
  }

  return {
    input, keys,
    poll,
    wasPressed(k) { const hit = pressed.has(k); if (hit) pressed.delete(k); return hit; },
    clearPressed() { pressed.clear(); },
    setKeyHandler(fn) { onKey = fn; },
  };
}
