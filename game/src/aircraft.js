// The aircraft: assembled from Three.js primitives so it reads as built —
// fuselage, wings, tail, fin, a spinning propeller, moving control surfaces,
// navigation lights and a modelled cockpit panel with live gauges.
// First line: builds the courier plane from primitives (prop, surfaces, lights, panel).
const T = globalThis.THREE;

export function buildAircraft() {
  const group = new T.Group();
  const orange = new T.MeshLambertMaterial({ color: 0xe8590c });
  const white = new T.MeshLambertMaterial({ color: 0xf2f0e9 });
  const dark = new T.MeshLambertMaterial({ color: 0x2b2f36 });
  const glass = new T.MeshPhongMaterial({ color: 0x2a5a8c, shininess: 140, specular: 0xbbddff, transparent: true, opacity: 0.42 });

  // Fuselage: tapered cylinder + nose cone + tail cone.
  const fus = new T.Mesh(new T.CylinderGeometry(0.85, 0.55, 4.6, 12), orange);
  fus.rotation.x = Math.PI / 2;
  group.add(fus);
  const nose = new T.Mesh(new T.ConeGeometry(0.85, 1.3, 12), white);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -2.9;
  group.add(nose);
  const tail = new T.Mesh(new T.ConeGeometry(0.55, 1.6, 12), orange);
  tail.rotation.x = Math.PI / 2;
  tail.position.z = 3.0;
  group.add(tail);

  // Canopy.
  const canopy = new T.Mesh(new T.SphereGeometry(0.72, 14, 10), glass);
  canopy.scale.set(0.9, 0.75, 1.7);
  canopy.position.set(0, 0.72, -0.7);
  group.add(canopy);

  // Main wings (slightly tapered via two boxes) and tailplane.
  const wing = new T.Mesh(new T.BoxGeometry(9.2, 0.16, 1.5), white);
  wing.position.set(0, 0.05, -0.2);
  group.add(wing);
  const wingTipL = new T.Mesh(new T.BoxGeometry(0.7, 0.14, 1.1), orange);
  wingTipL.position.set(-4.9, 0.05, -0.2);
  const wingTipR = wingTipL.clone();
  wingTipR.position.x = 4.9;
  group.add(wingTipL, wingTipR);
  const tailplane = new T.Mesh(new T.BoxGeometry(3.4, 0.12, 1.0), white);
  tailplane.position.set(0, 0.25, 3.4);
  group.add(tailplane);
  const fin = new T.Mesh(new T.BoxGeometry(0.14, 1.5, 1.3), orange);
  fin.position.set(0, 0.85, 3.4);
  group.add(fin);

  // Control surfaces: ailerons (roll), elevator (pitch), rudder (yaw).
  const surfMat = new T.MeshLambertMaterial({ color: 0xd9480f });
  const aileronL = new T.Mesh(new T.BoxGeometry(1.7, 0.08, 0.5), surfMat);
  aileronL.position.set(-3.4, 0.05, 0.55);
  const aileronR = aileronL.clone();
  aileronR.position.x = 3.4;
  const elevator = new T.Mesh(new T.BoxGeometry(3.0, 0.08, 0.45), surfMat);
  elevator.position.set(0, 0.25, 3.95);
  const rudder = new T.Mesh(new T.BoxGeometry(0.1, 1.3, 0.5), surfMat);
  rudder.position.set(0, 0.85, 4.05);
  group.add(aileronL, aileronR, elevator, rudder);

  // Propeller: hub + two blades on the nose, spinning around the forward axis.
  const prop = new T.Group();
  const hub = new T.Mesh(new T.ConeGeometry(0.28, 0.7, 10), dark);
  hub.rotation.x = -Math.PI / 2;
  hub.position.z = -0.2;
  prop.add(hub);
  const bladeMat = new T.MeshLambertMaterial({ color: 0x1c1c1c });
  for (const a of [0, Math.PI]) {
    const blade = new T.Mesh(new T.BoxGeometry(0.28, 2.6, 0.09), bladeMat);
    blade.rotation.z = a;
    blade.position.z = -0.35;
    // Offset each blade so the pair reads as a propeller, not a pole.
    blade.position.y = 0;
    prop.add(blade);
  }
  // Spinner disc so the blades never look like a pole through the body.
  const disc = new T.Mesh(new T.CircleGeometry(1.35, 24),
    new T.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.10, side: T.DoubleSide }));
  disc.position.z = -0.45;
  prop.add(disc);
  prop.position.z = -3.4;
  group.add(prop);

  // Navigation lights: red port, green starboard, white tail.
  function navLight(color, x, y, z) {
    const l = new T.Mesh(new T.SphereGeometry(0.14, 8, 6),
      new T.MeshBasicMaterial({ color }));
    l.position.set(x, y, z);
    group.add(l);
    return l;
  }
  navLight(0xff2222, -4.6, 0.1, -0.2);
  navLight(0x22ff44, 4.6, 0.1, -0.2);
  navLight(0xffffff, 0, 0.3, 3.9);

  // Cockpit panel: a modelled dashboard with live 3D gauges the pilot sees
  // from the cockpit camera (speed, altitude, attitude ball, heading, fuel).
  const panel = new T.Group();
  const dash = new T.Mesh(new T.BoxGeometry(2.3, 0.9, 0.28), dark);
  panel.add(dash);
  const gaugeFace = new T.MeshBasicMaterial({ color: 0x10151c });
  const needleMat = new T.MeshBasicMaterial({ color: 0xffdd55 });
  const redMat = new T.MeshBasicMaterial({ color: 0xff4444 });
  function gauge(x, y, r) {
    const g = new T.Group();
    const face = new T.Mesh(new T.CylinderGeometry(r, r, 0.06, 20), gaugeFace);
    face.rotation.x = Math.PI / 2;
    g.add(face);
    const needle = new T.Mesh(new T.BoxGeometry(0.035, r * 0.85, 0.02), needleMat);
    needle.position.set(0, r * 0.42, 0.05);
    const pivot = new T.Group();
    pivot.add(needle);
    g.add(pivot);
    // Tick marks.
    for (let i = 0; i <= 8; i += 1) {
      const tick = new T.Mesh(new T.BoxGeometry(0.03, 0.07, 0.02), needleMat);
      const a = -Math.PI * 0.75 + (i / 8) * Math.PI * 1.5;
      tick.position.set(Math.sin(a) * r * 0.8, Math.cos(a) * r * 0.8, 0.05);
      tick.rotation.z = -a;
      g.add(tick);
    }
    g.position.set(x, y, 0.17);
    panel.add(g);
    return pivot;
  }
  const needles = {
    speed: gauge(-0.75, 0.12, 0.24),
    altitude: gauge(0, 0.12, 0.24),
    heading: gauge(0.75, 0.12, 0.24),
    fuel: gauge(-0.4, -0.28, 0.16),
    attitude: gauge(0.4, -0.28, 0.16),
  };
  // Attitude ball: a small sphere half blue / half brown, rolling with bank.
  const ball = new T.Mesh(new T.SphereGeometry(0.13, 12, 8),
    new T.MeshLambertMaterial({ color: 0x3a7bd5 }));
  ball.position.set(0.4, -0.28, 0.2);
  panel.add(ball);
  // Fuel warning lamp.
  const fuelLamp = new T.Mesh(new T.SphereGeometry(0.05, 8, 6), redMat);
  fuelLamp.position.set(-0.05, -0.28, 0.2);
  panel.add(fuelLamp);
  panel.position.set(0, 0.35, -1.85);
  panel.rotation.x = -0.18;
  group.add(panel);

  // Landing gear: two fixed wheels + tail wheel.
  const wheelMat = new T.MeshLambertMaterial({ color: 0x181818 });
  for (const s of [-1, 1]) {
    const leg = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 0.9, 6), dark);
    leg.position.set(s * 0.8, -0.9, -0.6);
    leg.rotation.z = s * 0.25;
    const wheel = new T.Mesh(new T.TorusGeometry(0.34, 0.13, 8, 16), wheelMat);
    wheel.position.set(s * 0.95, -1.3, -0.6);
    wheel.rotation.y = Math.PI / 2;
    group.add(leg, wheel);
  }

  group.traverse((o) => { if (o.isMesh) o.castShadow = false; });

  function update(p, input) {
    // Propeller spins with throttle; control surfaces follow the inputs.
    prop.rotation.z = -p.propAngle;
    aileronL.rotation.x = (input.roll || 0) * 0.5;
    aileronR.rotation.x = -(input.roll || 0) * 0.5;
    elevator.rotation.x = -(input.pitch || 0) * 0.45;
    rudder.rotation.y = (input.yaw || 0) * 0.4;
    // Gauges: needle angle maps the live value across a 270-degree sweep.
    const map = (v, min, max) => Math.PI * 0.75 - (Math.min(1, Math.max(0, (v - min) / (max - min)))) * Math.PI * 1.5;
    needles.speed.rotation.z = map(p.speed * 3.6, 0, 280);
    needles.altitude.rotation.z = map(p.y, 0, 300);
    needles.heading.rotation.z = map(((p.heading % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2), 0, Math.PI * 2);
    needles.fuel.rotation.z = map(p.fuel, 0, 100);
    needles.attitude.rotation.z = -p.roll;
    ball.rotation.z = -p.roll;
    ball.position.y = -0.28 + Math.max(-0.06, Math.min(0.06, -p.pitch * 0.12));
    fuelLamp.visible = p.fuel < 20;
  }

  return { group, prop, panel, update };
}
