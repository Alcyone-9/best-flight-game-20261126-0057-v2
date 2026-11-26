// Mission rules: ring passes, timers, scoring — pure logic, no rendering.
// First line: the four mission rulebooks (Ring Run, Island Hop, Canyon Run, Free Flight).
import {
  RING_RUN_RINGS, ISLAND_HOP_RINGS, CANYON_GATES, RING_RADIUS,
  CANYON_CEILING, CANYON_MAX_VIOLATION, missionById,
} from './config.js';

export function createMission(missionId) {
  const def = missionById(missionId);
  const rings = missionId === 'ring' ? RING_RUN_RINGS.map((r) => ({ ...r, passed: false }))
    : missionId === 'hop' ? ISLAND_HOP_RINGS.map((r) => ({ ...r, passed: false }))
    : missionId === 'canyon' ? CANYON_GATES.map((r) => ({ ...r, passed: false }))
    : [];
  return {
    id: missionId, def, rings,
    nextRing: 0, ringsPassed: 0,
    timeLeft: def.timeLimit, elapsed: 0,
    score: 0, timeBonus: 0, landingBonus: 0,
    violationSeconds: 0, violationNow: false,
    finished: false, failed: false, failReason: '',
    message: '', messageUntil: 0,
  };
}

function ringDistance(p, ring) {
  const dx = p.x - ring.x, dy = p.y - ring.y, dz = p.z - ring.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

// The mission clock runs on REAL time, not on simulation steps: below
// 20 fps the sim is capped (never slow-motion), but the clock keeps going.
export function advanceMissionClock(m, p, dt) {
  const events = [];
  if (m.finished || m.failed) return events;
  m.elapsed += dt;
  if (m.def.timeLimit > 0) {
    m.timeLeft -= dt;
    if (m.timeLeft <= 0) {
      m.timeLeft = 0; m.failed = true; m.failReason = 'Waktu habis';
      events.push('time-up');
      return events;
    }
  }
  // Canyon ceiling: every second above 90 m costs score; 8 s total fails.
  if (m.id === 'canyon' && p.airborne) {
    m.violationNow = p.y > CANYON_CEILING;
    if (m.violationNow) {
      m.violationSeconds += dt;
      if (m.violationSeconds >= CANYON_MAX_VIOLATION) {
        m.failed = true; m.failReason = 'Terlalu lama di atas 90 m — misi gagal';
        events.push('canyon-fail');
      }
    }
  }
  return events;
}

// Advance mission rules by one sim step (rings, gates, landing finish).
// The clock is separate: call advanceMissionClock with real frame time.
export function stepMission(m, p, dt) {
  const events = [];
  if (m.finished || m.failed) return events;

  // Next ring / gate.
  const ring = m.rings[m.nextRing];
  if (ring && ringDistance(p, ring) < RING_RADIUS) {
    ring.passed = true;
    m.ringsPassed += 1; m.nextRing += 1;
    if (m.id === 'ring') {
      m.score += 100;
      m.timeLeft = Math.min(m.def.timeLimit, m.timeLeft + 8);
      events.push('ring');
    } else if (m.id === 'hop') {
      m.score += 150;
      events.push('checkpoint');
    } else if (m.id === 'canyon') {
      m.score += 100;
      events.push('gate');
    }
    if (m.nextRing >= m.rings.length) {
      if (m.id === 'ring' || m.id === 'canyon') finishMission(m, p, events);
      else if (m.id === 'hop') {
        m.message = 'Semua checkpoint dilewati — kembali dan mendarat di runway!';
        m.messageUntil = m.elapsed + 6;
      }
    }
  }

  // Island Hop finishes on a smooth runway landing after all checkpoints.
  if (m.id === 'hop' && m.nextRing >= m.rings.length && p.landed) {
    m.landingBonus = Math.round(200 * p.landingQuality);
    m.score += m.landingBonus;
    finishMission(m, p, events);
  }
  // Landing in Free Flight is just a soft moment, not a finish.
  return events;
}

function finishMission(m, p, events) {
  m.finished = true;
  if (m.id === 'ring') {
    m.timeBonus = Math.round(Math.max(0, m.timeLeft)) * 5;
    m.score += m.timeBonus;
  } else if (m.id === 'canyon') {
    const penalty = Math.round(m.violationSeconds) * 15;
    m.score = Math.max(0, m.score - penalty);
  }
  m.score += Math.round(p.fuel) * 1; // fuel left is worth 1 point per unit
  events.push('mission-complete');
}

export function missionSummary(m, p) {
  return {
    mission: m.def.name,
    ringsPassed: m.ringsPassed,
    ringsTotal: m.rings.length,
    time: Math.round(m.elapsed),
    timeLeft: Math.round(Math.max(0, m.timeLeft)),
    timeBonus: m.timeBonus,
    landingBonus: m.landingBonus,
    fuelLeft: Math.round(p.fuel),
    damage: Math.round(p.damage),
    violationSeconds: Math.round(m.violationSeconds * 10) / 10,
    score: m.score,
  };
}

// Arrow/compass hint: bearing (radians, 0 = north) from the plane to the
// next ring, relative to the plane's heading.
export function bearingToNextRing(m, p) {
  const ring = m.rings[m.nextRing];
  if (!ring) return null;
  const dx = ring.x - p.x, dz = ring.z - p.z;
  const bearing = Math.atan2(dx, -dz);
  let rel = bearing - p.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  return { rel, dist: Math.hypot(dx, dz), dy: ring.y - p.y, ring };
}
