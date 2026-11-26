// Pure terrain height field: the same function builds the mesh, colours it,
// places trees, and collides the aircraft — one source of truth, no THREE here.
// First line: analytic height field of the archipelago (islands, peaks, canyon, river).
import { fbm, valueNoise } from './rng.js';
import { RUNWAY, WORLD_SEED } from './config.js';

const SEED = WORLD_SEED;

// Island centres: main island plus two small ones.
export const ISLANDS = [
  { x: 0, z: 0, radius: 620, height: 1.0 },
  { x: 700, z: 330, radius: 190, height: 0.55 },
  { x: -650, z: 520, radius: 160, height: 0.5 },
];

// Smoothstep helper.
export function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function gauss(x, z, cx, cz, sigma, amp) {
  const dx = (x - cx) / sigma, dz = (z - cz) / sigma;
  return amp * Math.exp(-(dx * dx + dz * dz));
}

// Distance from a point to the canyon centre-line segment A(-360,260) -> B(330,-200).
export function canyonDistance(x, z) {
  const ax = -360, az = 260, bx = 330, bz = -200;
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz;
  let t = ((x - ax) * dx + (z - az) * dz) / len2;
  t = Math.min(1, Math.max(0, t));
  const px = ax + dx * t, pz = az + dz * t;
  return Math.hypot(x - px, z - pz);
}

// Distance to the river centre-line: a winding channel from the north peak
// down to the south bay, approximated by a sine curve in x as z varies.
export function riverDistance(x, z) {
  const rx = 90 * Math.sin(z * 0.004) - 40;
  return Math.abs(x - rx);
}

export function heightAt(x, z) {
  // Seabed baseline.
  let h = -14;
  for (const isl of ISLANDS) {
    const d = Math.hypot(x - isl.x, z - isl.z);
    const mask = 1 - smoothstep(isl.radius * 0.55, isl.radius, d);
    if (mask <= 0) continue;
    // Rolling hills from fractal noise, rising toward the island centre.
    let land = 5 + 22 * (0.5 + 0.5 * fbm(x * 0.004 + 7, z * 0.004 + 3, SEED)) + 14 * mask;
    land *= isl.height;
    h = Math.max(h, mask * land + (1 - mask) * -14);
  }
  // Mountain peaks on the main island (kept clear of the ring route).
  h += gauss(x, z, -320, -450, 110, 90) + gauss(x, z, 240, 200, 120, 80);
  h += gauss(x, z, -40, -380, 120, 60);
  // Canyon: carve a valley floor down to ~10 m along the centre-line.
  const cd = canyonDistance(x, z);
  const carve = 1 - smoothstep(45, 130, cd);
  h = h * (1 - carve * 0.85) + 9 * carve * 0.85;
  // River channel: a shallow dip following the winding line.
  const rd = riverDistance(x, z);
  const rcarve = 1 - smoothstep(8, 30, rd);
  h -= rcarve * 4;
  // Departure corridor: keep the climb-out north of the runway low so a
  // fresh takeoff is never walled in by hills.
  const corrX = 1 - smoothstep(60, 140, Math.abs(x));
  const corrZ = 1 - smoothstep(220, 290, Math.abs(z - 320));
  const corr = corrX * corrZ;
  h = h * (1 - corr) + Math.min(h, 14) * corr;
  // Runway plateau: flatten the strip so takeoffs and landings are level.
  const rx = Math.abs(x - RUNWAY.x);
  const rz = Math.abs(z - RUNWAY.z);
  const flat = (1 - smoothstep(RUNWAY.width * 1.6, RUNWAY.width * 3.2, rx))
    * (1 - smoothstep(RUNWAY.length * 0.5, RUNWAY.length * 0.62, rz));
  h = h * (1 - flat) + RUNWAY.elevation * flat;
  return h;
}

// Terrain colour by height / feature, for vertex colours on the mesh.
export function terrainColor(x, z, h) {
  const n = valueNoise(x * 0.02, z * 0.02, SEED + 55);
  const jitter = 1 + n * 0.07;
  let r, g, b;
  if (h < 1.5) { r = 0.87; g = 0.80; b = 0.58; }              // sand beach
  else if (h < 3.5) { r = 0.76; g = 0.72; b = 0.45; }        // dry grass near shore
  else if (h > 120) { r = 0.82; g = 0.84; b = 0.88; }        // snowy peaks
  else if (h > 78) { r = 0.48; g = 0.46; b = 0.44; }         // bare rock
  else if (riverDistance(x, z) < 9 && h < 14) { r = 0.25; g = 0.55; b = 0.75; } // river
  else if (canyonDistance(x, z) < 55) { r = 0.62; g = 0.52; b = 0.38; } // canyon floor
  else { r = 0.23; g = 0.48; b = 0.22; }                     // forest green
  return [r * jitter, g * jitter, b * jitter];
}

export function isOnRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2
    && Math.abs(z - RUNWAY.z) <= RUNWAY.length / 2;
}

export function runwayHeadingError(heading) {
  // Runway axis is north-south; heading 0 flies north along it.
  let e = heading % Math.PI;
  if (e > Math.PI / 2) e -= Math.PI;
  if (e < -Math.PI / 2) e += Math.PI;
  return Math.abs(e);
}
