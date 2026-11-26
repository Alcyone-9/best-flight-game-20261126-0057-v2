// Arcade flight model: fixed-step simulation, pure math, no rendering.
// First line: arcade flight model with stall, fuel, damage and landing rules.
import { FLIGHT } from './config.js';
import { heightAt, isOnRunway, runwayHeadingError } from './terrain.js';

export function createPlane() {
  return {
    x: 0, y: 6, z: 500, heading: 0, pitch: 0, roll: 0,
    speed: 0, throttle: 0, fuel: FLIGHT.fuelCapacity, damage: 0,
    vy: 0, onGround: true, airborne: false, stalled: false, buffet: 0,
    g: 1, crashed: false, crashCause: '', landed: false, landingQuality: 0,
    offRunwayMessage: '', time: 0, propAngle: 0,
  };
}

// One fixed step (dt = 1/120 s). `input` = { pitch:-1..1, roll:-1..1, yaw:-1..1,
// throttleDelta } plus terrain queries. Returns event strings for the frame.
export function stepFlight(p, input, dt) {
  const events = [];
  if (p.crashed) return events;
  p.time += dt;

  // --- throttle & fuel ---
  if (p.fuel > 0) {
    p.throttle = Math.min(1, Math.max(0, p.throttle + (input.throttleDelta || 0) * dt));
  } else {
    p.throttle = 0;
  }
  const burn = (FLIGHT.fuelBurnIdle + FLIGHT.fuelBurnFull * p.throttle) * dt;
  p.fuel = Math.max(0, p.fuel - burn);
  if (p.fuel <= 0 && !p.outOfFuel) { p.outOfFuel = true; events.push('fuel-empty'); }

  // --- speed: thrust vs drag, plus a gravity component along the flight path ---
  const thrust = p.throttle * FLIGHT.maxThrottleAccel;
  const drag = FLIGHT.dragK * p.speed * p.speed;
  const slope = -FLIGHT.gravity * Math.sin(p.pitch) * 0.55;
  let accel = thrust - drag + slope;
  if (p.onGround) accel -= 1.2; // rolling resistance
  p.speed = Math.max(0, p.speed + accel * dt);

  // --- control authority grows with speed ---
  const authority = Math.min(1, Math.max(0.12, p.speed / 55));
  const stalled = p.airborne && p.speed < FLIGHT.stallSpeed;
  p.stalled = stalled;
  p.buffet = stalled ? Math.min(1, p.buffet + dt * 3) : Math.max(0, p.buffet - dt * 2);

  // Roll follows input; bank drives the turn.
  const rollTarget = (input.roll || 0) * 1.1;
  p.roll += (rollTarget - p.roll) * Math.min(1, dt * (2.2 + authority * 2));
  p.roll = Math.max(-1.25, Math.min(1.25, p.roll));
  const turnRate = Math.tan(p.roll) * FLIGHT.gravity / Math.max(18, p.speed) * 0.9;
  p.heading += turnRate * dt;
  p.heading += (input.yaw || 0) * FLIGHT.yawRateMax * authority * dt;

  // Pitch: full up-elevator CANNOT hold the nose up in a stall — the nose
  // is forced down hard and the aircraft sinks.
  let pitchRate = (input.pitch || 0) * FLIGHT.pitchRateMax * authority;
  if (stalled) pitchRate -= 0.85;
  if (p.onGround && p.speed < FLIGHT.takeoffSpeed) {
    // No liftoff below takeoff speed: the nose stays on the runway.
    pitchRate = Math.min(pitchRate, 0);
    p.pitch = Math.max(-0.02, Math.min(0.02, p.pitch));
  }
  p.pitch += pitchRate * dt;
  p.pitch = Math.max(-0.6, Math.min(0.55, p.pitch));

  // --- position ---
  const fx = Math.sin(p.heading) * Math.cos(p.pitch);
  const fz = -Math.cos(p.heading) * Math.cos(p.pitch);
  const fy = Math.sin(p.pitch);
  let vy = p.speed * fy;
  if (stalled) vy -= (FLIGHT.stallSpeed - p.speed) * 0.85 + 2.5;
  if (p.onGround) vy = Math.max(0, vy);
  p.vy = vy;
  p.x += fx * p.speed * dt;
  p.z += fz * p.speed * dt;
  p.y += vy * dt;

  // G-meter: level 1, more in a banked turn, spikes on buffet.
  p.g = Math.max(0.2, 1 / Math.max(0.45, Math.cos(p.roll)) + (stalled ? 0.4 : 0));
  p.propAngle += (2 + p.throttle * 28) * dt * (p.speed > 0.5 || p.throttle > 0.05 ? 1 : 0.15);

  // --- ground / terrain / water ---
  const ground = heightAt(p.x, p.z);
  if (p.onGround) {
    p.y = Math.max(p.y, ground + 0.4);
    if (p.speed > FLIGHT.takeoffSpeed && p.pitch > 0.06) {
      p.onGround = false; p.airborne = true; events.push('takeoff');
    }
  } else if (p.y <= ground + 0.4) {
    // Touchdown.
    const vs = -vy;
    const onRwy = isOnRunway(p.x, p.z);
    const align = runwayHeadingError(p.heading);
    if (ground <= 0.5) {
      p.crashed = true; p.crashCause = 'Jatuh ke laut';
      events.push('crash');
    } else if (ground > 22 && !onRwy) {
      // Touching down on high ground means flying into a hillside, not landing.
      p.crashed = true; p.crashCause = 'Menabrak terrain';
      events.push('crash');
    } else if (p.speed > 55 || vs > 9) {
      p.crashed = true;
      p.crashCause = vs > 9 ? 'Hard landing — benturan keras' : 'Mendarat terlalu cepat';
      events.push('crash');
    } else {
      p.onGround = true; p.airborne = false;
      p.y = ground + 0.4; p.pitch = 0;
      if (vs > 5.5) { p.damage = Math.min(100, p.damage + 25); events.push('hard-landing'); }
      if (onRwy && vs <= 5.5 && align < 0.35) {
        const q = Math.max(0, 1 - vs / 5.5) * 0.6 + Math.max(0, 1 - align / 0.35) * 0.4;
        p.landed = true; p.landingQuality = q;
        events.push('landed-smooth');
      } else if (!onRwy) {
        p.offRunwayMessage = 'Bukan runway — lepas landas lagi / misi belum selesai';
        events.push('landed-off-runway');
      } else {
        events.push('landed-rough');
      }
    }
    if (p.damage >= 100 && !p.crashed) {
      p.crashed = true; p.crashCause = 'Pesawat hancur — damage 100%';
      events.push('crash');
    }
  }

  // Terrain strike while flying low through a hill (not a landing).
  if (!p.onGround && !p.crashed && p.y < ground + 0.4 && p.speed > 12) {
    p.crashed = true; p.crashCause = 'Menabrak terrain';
    events.push('crash');
  }
  if (p.y < -2 && !p.crashed) {
    p.crashed = true; p.crashCause = 'Jatuh ke laut';
    events.push('crash');
  }
  return events;
}

// Simple sphere-vs-obstacle collision (trees, rocks, buildings): called by
// the world layer with the obstacle list; returns true on a hit.
export function checkObstacleHit(p, obstacles) {
  if (p.crashed || p.onGround) return false;
  for (const o of obstacles) {
    const dx = p.x - o.x, dz = p.z - o.z;
    if (dx * dx + dz * dz < o.r * o.r && p.y < o.top) return true;
  }
  return false;
}

export function applyObstacleHit(p) {
  p.damage = Math.min(100, p.damage + 45);
  if (p.damage >= 100) {
    p.crashed = true; p.crashCause = 'Menabrak rintangan';
    return 'crash';
  }
  return 'hit-obstacle';
}
