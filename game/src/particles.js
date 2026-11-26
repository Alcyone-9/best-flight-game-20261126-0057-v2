// Particle bursts: ring passes and mission completion. One THREE.Points
// pool, positions updated on the CPU — cheap and visible.
// First line: pooled particle bursts for rings and mission completion.
const T = globalThis.THREE;
const MAX = 420;

export function createParticles(scene) {
  const geo = new T.BufferGeometry();
  const positions = new Float32Array(MAX * 3);
  const colors = new Float32Array(MAX * 3);
  geo.setAttribute('position', new T.BufferAttribute(positions, 3));
  geo.setAttribute('color', new T.BufferAttribute(colors, 3));
  const sprite = (() => {
    const c = document.createElement('canvas');
    c.width = 32; c.height = 32;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.6)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
    return new T.CanvasTexture(c);
  })();
  const mat = new T.PointsMaterial({ size: 1.1, map: sprite, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false });
  const points = new T.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);
  const parts = [];
  for (let i = 0; i < MAX; i += 1) parts.push({ life: 0, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0 });
  let cursor = 0;

  function burst(x, y, z, colorHex, count, speed) {
    const c = new T.Color(colorHex);
    for (let n = 0; n < count; n += 1) {
      const pt = parts[cursor];
      cursor = (cursor + 1) % MAX;
      pt.life = 0.7 + Math.random() * 0.7;
      pt.x = x; pt.y = y; pt.z = z;
      const a = Math.random() * Math.PI * 2, b = Math.random() * Math.PI - Math.PI / 2;
      const s = speed * (0.4 + Math.random() * 0.8);
      pt.vx = Math.cos(a) * Math.cos(b) * s;
      pt.vy = Math.sin(b) * s;
      pt.vz = Math.sin(a) * Math.cos(b) * s;
      const idx = parts.indexOf(pt);
      colors[idx * 3] = c.r; colors[idx * 3 + 1] = c.g; colors[idx * 3 + 2] = c.b;
    }
    geo.attributes.color.needsUpdate = true;
  }

  function update(dt) {
    let any = false;
    for (let i = 0; i < MAX; i += 1) {
      const pt = parts[i];
      if (pt.life > 0) {
        any = true;
        pt.life -= dt;
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
        pt.vy -= 4 * dt;
        positions[i * 3] = pt.x; positions[i * 3 + 1] = pt.y; positions[i * 3 + 2] = pt.z;
      } else {
        positions[i * 3 + 1] = -999;
      }
    }
    if (any) geo.attributes.position.needsUpdate = true;
  }

  return { burst, update };
}
