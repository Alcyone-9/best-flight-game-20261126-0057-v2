// Chase + cockpit cameras: smooth follow, trauma-based shake, FOV with speed.
// First line: chase and cockpit cameras with trauma shake and speed FOV.
const T = globalThis.THREE;

export function createCamera(camera) {
  const pos = new T.Vector3(0, 20, 530);
  const look = new T.Vector3(0, 10, 480);
  let trauma = 0;
  let fov = 62;

  function addTrauma(amount) { trauma = Math.min(1, trauma + amount); }

  function update(p, mode, dt, time) {
    trauma = Math.max(0, trauma - dt * 1.1);
    const shake = trauma * trauma;
    const sx = (Math.sin(time * 61.7) + Math.sin(time * 38.3) * 0.6) * 0.35 * shake;
    const sy = (Math.cos(time * 53.1) + Math.sin(time * 44.9) * 0.6) * 0.35 * shake;

    const fx = Math.sin(p.heading), fz = -Math.cos(p.heading);
    const targetFov = mode === 'cockpit' ? 68 : Math.min(85, 60 + p.speed * 0.32);
    fov += (targetFov - fov) * Math.min(1, dt * 3);
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    if (mode === 'cockpit') {
      // Camera sits just above the canopy, ahead of the pilot's seat, looking
      // slightly down so the modelled dashboard fills the lower frame.
      const cx = p.x - fx * 0.1, cy = p.y + 1.35, cz = p.z - fz * 0.1;
      pos.set(cx, cy, cz);
      look.set(p.x + fx * 60, p.y + Math.sin(p.pitch) * 40 + 1, p.z + fz * 60);
      camera.position.set(pos.x + sx * 0.3, pos.y + sy * 0.3, pos.z);
      camera.lookAt(look);
      camera.rotation.z += p.roll * 0.55; // the horizon banks with the plane
    } else {
      // Chase: behind and above, easing toward its slot so it never fights the pilot.
      const back = 12.5 + p.speed * 0.04;
      const up = 4.0 + p.speed * 0.01;
      const tx = p.x - fx * back, ty = p.y + up, tz = p.z - fz * back;
      const k = Math.min(1, dt * 4.5);
      pos.x += (tx - pos.x) * k; pos.y += (ty - pos.y) * k; pos.z += (tz - pos.z) * k;
      look.set(p.x + fx * 22, p.y + 1.2, p.z + fz * 22);
      camera.position.set(pos.x + sx, pos.y + sy, pos.z);
      camera.lookAt(look);
      camera.rotation.z += p.roll * 0.12;
    }
  }

  return { update, addTrauma, get trauma() { return trauma; } };
}
