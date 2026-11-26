// Game-wide constants and mission definitions (pure data, no rendering).
// First line: tuning constants and the four mission definitions.
export const WORLD_SEED = 20261126;

export const FLIGHT = {
  stallSpeed: 24,        // m/s — below this the wing stops flying
  takeoffSpeed: 27,      // m/s — liftoff is only possible above this
  maxSpeed: 78,          // m/s at full throttle, level flight
  cruiseSpeed: 46,
  maxThrottleAccel: 14,  // m/s^2 at full throttle
  dragK: 0.0021,         // quadratic drag coefficient
  pitchRateMax: 0.9,     // rad/s at full authority
  rollRateMax: 1.9,      // rad/s
  yawRateMax: 0.35,      // rad/s rudder
  fuelCapacity: 100,
  fuelBurnIdle: 0.10,    // units per second at throttle 0
  fuelBurnFull: 0.47,    // extra units per second at throttle 1
  gravity: 9.81,
  stepHz: 120,
};

export const RUNWAY = {
  x: 0, z: 410,          // centre of the runway, on the main island
  length: 230,           // along Z
  width: 20,
  heading: 0,            // takeoff heading: north, toward -Z
  elevation: 6,
};

export const START = {
  x: 0, y: RUNWAY.elevation, z: 500, heading: 0, pitch: 0, roll: 0, speed: 0,
};

// Ring Run: 8 glowing rings arcing around the main island, finishing on
// final approach over the runway so the last ring sits ahead of home.
export const RING_RUN_RINGS = [
  { x: 70, y: 65, z: 200 },
  { x: 330, y: 95, z: -60 },
  { x: 190, y: 115, z: -330 },
  { x: -300, y: 115, z: -300 },
  { x: -390, y: 85, z: 10 },
  { x: -270, y: 60, z: 310 },
  { x: 80, y: 55, z: 480 },
  { x: -40, y: 60, z: 620 },
];
export const RING_RADIUS = 9;

// Island Hop: one checkpoint ring over each island, then land home.
export const ISLAND_HOP_RINGS = [
  { x: 700, y: 80, z: 330, label: 'Pulau Timur' },
  { x: -650, y: 75, z: 520, label: 'Pulau Barat' },
  { x: 0, y: 70, z: 250, label: 'Kembali ke runway' },
];

// Canyon Run: 5 low gates threaded through the carved valley. Ceiling 90 m.
export const CANYON_GATES = [
  { x: -330, y: 34, z: 240 },
  { x: -180, y: 30, z: 120 },
  { x: -20, y: 28, z: 10 },
  { x: 140, y: 32, z: -90 },
  { x: 300, y: 36, z: -180 },
];
export const CANYON_CEILING = 90;
export const CANYON_MAX_VIOLATION = 8; // seconds above the ceiling: mission fails

export const MISSIONS = [
  {
    id: 'ring',
    name: 'Ring Run',
    short: '8 ring secepat mungkin',
    desc: 'Terbang melewati 8 ring. Tiap ring +100 poin dan +8 detik. Throttle penuh terus akan menghabiskan fuel — kelola tenagamu.',
    timeLimit: 240,
  },
  {
    id: 'hop',
    name: 'Island Hop',
    short: '3 pulau, lalu mendarat',
    desc: 'Kunjungi checkpoint di Pulau Timur dan Pulau Barat, lalu kembali dan mendarat mulus di runway pulau utama.',
    timeLimit: 420,
  },
  {
    id: 'canyon',
    name: 'Canyon Run',
    short: 'Terbang rendah di lembah',
    desc: 'Susuri lembah lewat 5 gate di bawah 90 m. Setiap detik di atas batas memotong skormu; lebih dari 8 detik dan misi gagal.',
    timeLimit: 300,
  },
  {
    id: 'free',
    name: 'Free Flight',
    short: 'Tanpa timer, tanpa skor',
    desc: 'Eksplorasi kepulauan dan latihan lepas landas serta mendarat. Tanpa tekanan — langit milikmu.',
    timeLimit: 0,
  },
];

export function missionById(id) {
  return MISSIONS.find((m) => m.id === id) || MISSIONS[0];
}

// Best score per mission, kept in localStorage under one key.
export function loadBest() {
  try {
    return JSON.parse(localStorage.getItem('skyline-ridge-2-best') || '{}');
  } catch { return {}; }
}
export function saveBest(id, score) {
  try {
    const best = loadBest();
    if (!best[id] || score > best[id]) {
      best[id] = score;
      localStorage.setItem('skyline-ridge-2-best', JSON.stringify(best));
    }
    return best[id] || score;
  } catch { return score; }
}
