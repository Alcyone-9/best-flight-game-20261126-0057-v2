// Three.js world: terrain mesh, sea, sky, clouds, runway, trees, rocks,
// buildings and mission rings — all procedural from the seeded height field.
// First line: builds the visible archipelago (terrain, sea, sky, runway, rings).
import { mulberry32 } from './rng.js';
import { heightAt, terrainColor, canyonDistance, riverDistance } from './terrain.js';
import { RUNWAY, WORLD_SEED, RING_RADIUS } from './config.js';

const T = globalThis.THREE;

export function buildWorld(scene, seed) {
  const rnd = mulberry32(seed);
  const group = new T.Group();
  const obstacles = []; // {x, z, r, top} — solid things the plane cannot pass through

  // --- terrain: 180x180 segments over a 2000 m square, vertex-coloured ---
  const SIZE = 2000, SEG = 170;
  const geo = new T.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const c = terrainColor(x, z, h);
    colors[i * 3] = c[0]; colors[i * 3 + 1] = c[1]; colors[i * 3 + 2] = c[2];
  }
  geo.setAttribute('color', new T.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const terrain = new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true }));
  terrain.receiveShadow = false;
  group.add(terrain);

  // --- sea: a gently undulating blue plane at y = 0 ---
  const seaGeo = new T.PlaneGeometry(2600, 2600, 48, 48);
  seaGeo.rotateX(-Math.PI / 2);
  const sea = new T.Mesh(seaGeo, new T.MeshPhongMaterial({
    color: 0x1e6f9e, transparent: true, opacity: 0.92, shininess: 90,
  }));
  sea.position.y = 0;
  group.add(sea);
  const seaBase = seaGeo.attributes.position.array.slice();

  // --- sky: gradient dome, sun disc, and puffy multi-sphere clouds ---
  const skyGeo = new T.SphereGeometry(2400, 24, 12);
  const skyMat = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new T.Color(0x2f6fd0) },
      mid: { value: new T.Color(0x8ec4ec) },
      bot: { value: new T.Color(0xdfeefb) },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot; void main(){ float h = normalize(vP).y; vec3 c = h > 0.12 ? mix(mid, top, smoothstep(0.12, 0.75, h)) : mix(bot, mid, smoothstep(-0.08, 0.12, h)); gl_FragColor = vec4(c, 1.0); }',
  });
  group.add(new T.Mesh(skyGeo, skyMat));

  const sun = new T.Mesh(
    new T.CircleGeometry(60, 32),
    new T.MeshBasicMaterial({ color: 0xfff3c4, fog: false }),
  );
  sun.position.set(900, 620, -1500);
  sun.lookAt(0, 0, 0);
  group.add(sun);
  const sunGlow = new T.Mesh(
    new T.CircleGeometry(110, 32),
    new T.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.35, fog: false }),
  );
  sunGlow.position.copy(sun.position).multiplyScalar(1.001);
  sunGlow.lookAt(0, 0, 0);
  group.add(sunGlow);

  const cloudMat = new T.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 });
  const clouds = [];
  for (let i = 0; i < 16; i += 1) {
    const cloud = new T.Group();
    const puffs = 3 + Math.floor(rnd() * 3);
    for (let j = 0; j < puffs; j += 1) {
      const r = 14 + rnd() * 22;
      const puff = new T.Mesh(new T.SphereGeometry(r, 12, 10), cloudMat);
      puff.position.set((j - puffs / 2) * r * 1.1 + (rnd() - 0.5) * 10, (rnd() - 0.5) * 6, (rnd() - 0.5) * 18);
      puff.scale.y = 0.45;
      cloud.add(puff);
    }
    const ang = rnd() * Math.PI * 2, dist = 300 + rnd() * 800;
    cloud.position.set(Math.cos(ang) * dist, 150 + rnd() * 110, Math.sin(ang) * dist);
    clouds.push(cloud);
    group.add(cloud);
  }

  // --- runway: asphalt strip, centreline dashes, threshold bars, edge lights ---
  const rwy = new T.Group();
  const strip = new T.Mesh(
    new T.PlaneGeometry(RUNWAY.width, RUNWAY.length),
    new T.MeshLambertMaterial({ color: 0x2c2f36 }),
  );
  strip.rotation.x = -Math.PI / 2;
  strip.position.y = RUNWAY.elevation + 0.15;
  rwy.add(strip);
  const dashMat = new T.MeshBasicMaterial({ color: 0xf5f5f0 });
  for (let z = -RUNWAY.length / 2 + 12; z < RUNWAY.length / 2 - 8; z += 18) {
    const dash = new T.Mesh(new T.PlaneGeometry(1.2, 8), dashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, RUNWAY.elevation + 0.3, z);
    rwy.add(dash);
  }
  for (const s of [-1, 1]) {
    for (let i = -2; i <= 2; i += 1) {
      const bar = new T.Mesh(new T.PlaneGeometry(3.4, 1.6), dashMat);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(i * 4, RUNWAY.elevation + 0.3, s * (RUNWAY.length / 2 - 6));
      rwy.add(bar);
    }
    for (let z = -RUNWAY.length / 2; z <= RUNWAY.length / 2; z += 16) {
      const lamp = new T.Mesh(
        new T.SphereGeometry(0.7, 8, 6),
        new T.MeshBasicMaterial({ color: 0x7dff9a }),
      );
      lamp.position.set(s * (RUNWAY.width / 2 + 1.5), RUNWAY.elevation + 0.8, z);
      rwy.add(lamp);
    }
  }
  rwy.position.set(RUNWAY.x, 0, RUNWAY.z);
  group.add(rwy);

  // --- trees: varied trunks + canopies (instanced, two shapes mixed by scale) ---
  const treeSpots = [];
  let guard = 0;
  while (treeSpots.length < 300 && guard < 6000) {
    guard += 1;
    const x = (rnd() - 0.5) * 1500, z = (rnd() - 0.5) * 1500;
    const h = heightAt(x, z);
    if (h < 4 || h > 72) continue;
    if (canyonDistance(x, z) < 60) continue;
    if (Math.abs(x - RUNWAY.x) < 45 && Math.abs(z - RUNWAY.z) < RUNWAY.length / 2 + 40) continue;
    if (riverDistance(x, z) < 14) continue;
    treeSpots.push({ x, z, h, s: 0.7 + rnd() * 0.9, tall: rnd() > 0.55 });
  }
  const trunkGeo = new T.CylinderGeometry(0.35, 0.55, 3.4, 6);
  const coneGeo = new T.ConeGeometry(2.6, 7.5, 8);
  const ballGeo = new T.SphereGeometry(2.8, 8, 6);
  const trunkMat = new T.MeshLambertMaterial({ color: 0x6b4a2f });
  const leafMat = new T.MeshLambertMaterial({ color: 0x2c6b2a });
  const leafMat2 = new T.MeshLambertMaterial({ color: 0x3f7d33 });
  const trunks = new T.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
  const canopies = new T.InstancedMesh(coneGeo, leafMat, treeSpots.length);
  const balls = new T.InstancedMesh(ballGeo, leafMat2, treeSpots.length);
  const m4 = new T.Matrix4(), q = new T.Quaternion(), sc = new T.Vector3(), pv = new T.Vector3();
  treeSpots.forEach((t, i) => {
    const s = t.s;
    q.setFromAxisAngle(new T.Vector3(0, 1, 0), rnd() * Math.PI * 2);
    m4.compose(pv.set(t.x, t.h + 1.7 * s, t.z), q, sc.set(s, s, s));
    trunks.setMatrixAt(i, m4);
    if (t.tall) {
      m4.compose(pv.set(t.x, t.h + (3.4 + 3.4) * s, t.z), q, sc.set(s, s * 1.15, s));
      canopies.setMatrixAt(i, m4);
      m4.compose(pv.set(t.x, t.h - 50, t.z), q, sc.set(0.001, 0.001, 0.001));
      balls.setMatrixAt(i, m4);
    } else {
      m4.compose(pv.set(t.x, t.h + (3.4 + 2.2) * s, t.z), q, sc.set(s * 1.1, s * 0.9, s * 1.1));
      balls.setMatrixAt(i, m4);
      m4.compose(pv.set(t.x, t.h - 50, t.z), q, sc.set(0.001, 0.001, 0.001));
      canopies.setMatrixAt(i, m4);
    }
    obstacles.push({ x: t.x, z: t.z, r: 2.2 * s, top: t.h + 9 * s });
  });
  group.add(trunks, canopies, balls);

  // --- rocks: grey boulders on the hills ---
  const rockGeo = new T.DodecahedronGeometry(2.2, 0);
  const rockMat = new T.MeshLambertMaterial({ color: 0x7a7a78 });
  const rocks = new T.InstancedMesh(rockGeo, rockMat, 70);
  for (let i = 0; i < 70; i += 1) {
    const x = (rnd() - 0.5) * 1400, z = (rnd() - 0.5) * 1400;
    const h = heightAt(x, z);
    if (h < 3) { m4.compose(pv.set(0, -100, 0), q.identity(), sc.set(0.001, 0.001, 0.001)); rocks.setMatrixAt(i, m4); continue; }
    const s = 0.6 + rnd() * 1.6;
    q.setFromEuler(new T.Euler(rnd() * 3, rnd() * 3, rnd() * 3));
    m4.compose(pv.set(x, h + 0.8 * s, z), q, sc.set(s, s * 0.75, s));
    rocks.setMatrixAt(i, m4);
    obstacles.push({ x, z, r: 2.4 * s, top: h + 3.4 * s });
  }
  group.add(rocks);

  // --- a few hangars and houses near the runway ---
  const buildingMat = new T.MeshLambertMaterial({ color: 0xd8cfc0 });
  const roofMat = new T.MeshLambertMaterial({ color: 0xa34a3a });
  const buildingSpots = [
    { x: 34, z: 350, w: 14, d: 10, h: 7 }, { x: -36, z: 380, w: 10, d: 12, h: 6 },
    { x: 40, z: 470, w: 12, d: 9, h: 6 }, { x: -40, z: 470, w: 9, d: 9, h: 5 },
    { x: 60, z: 300, w: 18, d: 12, h: 9 },
  ];
  for (const b of buildingSpots) {
    const gh = heightAt(b.x, b.z);
    const box = new T.Mesh(new T.BoxGeometry(b.w, b.h, b.d), buildingMat);
    box.position.set(b.x, gh + b.h / 2, b.z);
    const roof = new T.Mesh(new T.ConeGeometry(Math.max(b.w, b.d) * 0.75, 3.2, 4), roofMat);
    roof.position.set(b.x, gh + b.h + 1.6, b.z);
    roof.rotation.y = Math.PI / 4;
    group.add(box, roof);
    obstacles.push({ x: b.x, z: b.z, r: Math.max(b.w, b.d) * 0.62, top: gh + b.h + 3 });
  }

  scene.add(group);

  // Sea animation: slow travelling waves on the stored base positions.
  function animateSea(t) {
    const attr = seaGeo.attributes.position;
    for (let i = 0; i < attr.count; i += 1) {
      const bx = seaBase[i * 3], bz = seaBase[i * 3 + 2];
      // After rotateX(-PI/2) the plane's height is its Y component.
      attr.setY(i, Math.sin(bx * 0.02 + t * 0.9) * 0.7 + Math.cos(bz * 0.017 + t * 0.6) * 0.7);
    }
    attr.needsUpdate = true;
    seaGeo.computeVertexNormals();
  }

  // Rings: one glowing torus per mission target, rebuilt when the mission changes.
  let ringGroup = null;
  function setRings(rings) {
    if (ringGroup) { scene.remove(ringGroup); ringGroup = null; }
    ringGroup = new T.Group();
    for (const r of rings) {
      const torus = new T.Mesh(
        new T.TorusGeometry(RING_RADIUS, 0.8, 12, 40),
        new T.MeshBasicMaterial({ color: r.passed ? 0x39d353 : 0xffa62b }),
      );
      torus.position.set(r.x, r.y, r.z);
      torus.userData.ring = r;
      ringGroup.add(torus);
    }
    scene.add(ringGroup);
  }
  function updateRings() {
    if (!ringGroup) return;
    for (const torus of ringGroup.children) {
      const r = torus.userData.ring;
      torus.material.color.setHex(r.passed ? 0x39d353 : 0xffa62b);
      torus.visible = !r.passed;
      if (!r.passed) torus.rotation.y += 0.004;
    }
  }

  return {
    group, obstacles, clouds, animateSea, setRings, updateRings,
    seaMesh: sea,
  };
}
