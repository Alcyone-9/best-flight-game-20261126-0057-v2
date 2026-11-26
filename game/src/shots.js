// Screenshot poses (?shot=cover|cockpit|ring|win): each one plays the real
// rules forward from a fresh world with a simple autopilot, so the frame is
// what a real flight looks like — never a hand-placed diorama. The win pose
// finishes Ring Run for real, so its score, time and fuel come from the
// mission rules themselves.
// First line: screenshot poses staged by flying the real rules with an autopilot.
import { FLIGHT } from './config.js';
import { stepFlight } from './flight.js';
import { stepMission, advanceMissionClock } from './missions.js';
import { heightAt } from './terrain.js';

const STEP = 1 / FLIGHT.stepHz;

// Proportional autopilot: steer toward a target point, manage throttle.
// `prev` is the previous waypoint: until the plane is within 220 m of the
// ring it aims at an approach point 220 m before the ring along the leg, so
// it arrives on the leg line and flies straight through the 9 m ring instead
// of correcting laterally in the last seconds.
export function autopilotInput(p, target, dt, prev) {
  const px = prev ? prev.x : 0, pz = prev ? prev.z : 500;
  const lx = target.x - px, lz = target.z - pz;
  const llen = Math.hypot(lx, lz) || 1;
  const distRing = Math.hypot(target.x - p.x, target.z - p.z);
  const approach = { x: target.x - (lx / llen) * 220, y: target.y, z: target.z - (lz / llen) * 220 };
  const distAppr = Math.hypot(approach.x - p.x, approach.z - p.z);
  const aim = (distRing > 220 && distAppr > 40) ? approach : target;
  const dx = aim.x - p.x, dy = aim.y - p.y, dz = aim.z - p.z;
  const dist = Math.hypot(dx, dz);
  // Terrain clearance: never aim below the highest ground ahead + 45 m, so
  // the straight line to a far ring cannot clip a peak on the way.
  const fx = Math.sin(p.heading), fz = -Math.cos(p.heading);
  let clearY = heightAt(p.x, p.z);
  for (const d of [70, 140, 220]) {
    clearY = Math.max(clearY, heightAt(p.x + fx * d, p.z + fz * d));
  }
  clearY += 45;
  // Aim exactly at the ring only on the final 60 m — any earlier, terrain
  // clearance rules, so a hill beside the ring cannot pull the plane into it.
  const near = distRing < 200;
  const aimY = distRing < 60 ? target.y : Math.max(target.y, clearY);
  const dy2 = aimY - p.y;
  const wantHeading = Math.atan2(dx, -dz);
  let dh = wantHeading - p.heading;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  // Two regimes: far away, bank hard to get on course; close in, bank gently
  // and slow down so the plane flies straight through the 9 m ring instead
  // of orbiting it forever at a wide turn radius.
  // Close in with a small heading error, bank gently and fly straight through;
  // close in but pointing the wrong way, bank hard to come back around.
  const adH = Math.abs(dh);
  const rollCap = near ? (adH > 0.6 ? 1.0 : 0.5) : 1.0;
  const rollGain = near ? (adH > 0.6 ? 3.0 : 2.0) : 3.0;
  const roll = Math.max(-rollCap, Math.min(rollCap, dh * rollGain));
  const wantPitch = Math.max(-0.35, Math.min(0.38, dy2 * 0.02));
  const pitch = Math.max(-1, Math.min(1, (wantPitch - p.pitch) * 2.2));
  let throttleDelta = 0;
  const wantSpeed = near ? 28 : 42;
  if (p.speed < wantSpeed - 2) throttleDelta = 0.9;
  else if (p.speed > wantSpeed + 2) throttleDelta = -0.9;
  if (p.onGround) {
    // Takeoff roll: full throttle, rotate only above takeoff speed.
    return { pitch: p.speed > FLIGHT.takeoffSpeed + 2 ? 0.8 : 0, roll: 0, yaw: 0, throttleDelta: 0.9 };
  }
  return { pitch, roll, yaw: 0, throttleDelta };
}

function flyTo(game, target, maxSeconds, stopFn, prev) {
  const steps = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const input = autopilotInput(game.plane, target, STEP, prev);
    const evs = stepFlight(game.plane, input, STEP);
    game.onFlightEvents(evs);
    const mevs = stepMission(game.mission, game.plane, STEP);
    game.onMissionEvents(mevs);
    game.onMissionEvents(advanceMissionClock(game.mission, game.plane, STEP));
    if (game.plane.crashed) return 'crashed';
    if (game.mission.finished || game.mission.failed) return 'done';
    if (stopFn && stopFn(game)) return 'reached';
  }
  return 'timeout';
}

// Stage one named pose on a live game object (see main.js for the Game API).
// Returns a short label for the log.
export function stageShot(name, game) {
  game.startMission('ring');
  const p = game.plane;
  if (name === 'win') {
    // Fly the whole Ring Run for real.
    for (let i = 0; i < 4000 && !game.mission.finished && !game.mission.failed; i += 1) {
      const ring = game.mission.rings[game.mission.nextRing];
      if (!ring) break;
      const before = game.mission.ringsPassed;
      const prev = game.mission.ringsPassed > 0 ? game.mission.rings[game.mission.ringsPassed - 1] : { x: 0, z: 500 };
      const r = flyTo(game, ring, 45, (g) => g.mission.ringsPassed > before || g.mission.finished, prev);
      if (r === 'crashed' || r === 'done') break;
    }
    game.showResults();
    return 'win: Ring Run completed by autopilot, real score';
  }
  if (name === 'ring') {
    // Pass three rings, then freeze just past the third with its burst live.
    let passed = 0;
    for (let i = 0; i < 4000 && passed < 3; i += 1) {
      const ring = game.mission.rings[game.mission.nextRing];
      if (!ring) break;
      const before = game.mission.ringsPassed;
      const prev = game.mission.ringsPassed > 0 ? game.mission.rings[game.mission.ringsPassed - 1] : { x: 0, z: 500 };
      const r = flyTo(game, ring, 45, (g) => g.mission.ringsPassed > before, prev);
      if (r === 'crashed') break;
      if (game.mission.ringsPassed > before) passed = game.mission.ringsPassed;
      else break;
    }
    // Fly only 0.4 s past the burst so it is still live around the plane.
    const ring = game.mission.rings[game.mission.nextRing];
    if (ring) flyTo(game, { x: ring.x, y: ring.y, z: ring.z }, 0.4, null);
    return 'ring: three rings passed, burst live, next ring ahead';
  }
  // cover + cockpit: take off and fly toward ring 1, freeze ~140 m out with
  // the ring, the island and the runway approach all ahead.
  const ring1 = game.mission.rings[0];
  const r = flyTo(game, { x: ring1.x, y: ring1.y, z: ring1.z }, 60,
    (g) => Math.hypot(g.plane.x - ring1.x, g.plane.z - ring1.z) < 230 && g.plane.airborne);
  if (r === 'crashed') return 'cover: autopilot crashed (see log)';
  return name === 'cockpit'
    ? 'cockpit: airborne toward ring 1, panel in view'
    : 'cover: airborne toward ring 1, island and ring ahead';
}
