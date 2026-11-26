// Main: wires the simulation, the Three.js scene, the HUD, the audio and the
// DOM screens (title, pause, results, crash) together and runs the loop.
// First line: game entry — loop, screens, missions, camera and HUD wiring.
import { WORLD_SEED, RUNWAY, START, missionById, loadBest, saveBest } from './config.js';
import { createPlane, stepFlight, checkObstacleHit, applyObstacleHit } from './flight.js';
import { createMission, stepMission, advanceMissionClock, missionSummary } from './missions.js';
import { buildWorld } from './world.js';
import { buildAircraft } from './aircraft.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createHud } from './hud.js';
import { createCamera } from './camera.js';
import { createParticles } from './particles.js';
import { stageShot } from './shots.js';
import { heightAt } from './terrain.js';

const T = globalThis.THREE;
const STEP = 1 / 120;
const params = new URLSearchParams(globalThis.location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed') || WORLD_SEED);

const canvas3d = document.getElementById('scene');
const hudCanvas = document.getElementById('hud');
const titleEl = document.getElementById('title');
const resultsEl = document.getElementById('results');
const pauseEl = document.getElementById('pause');
const crashEl = document.getElementById('crash');
const statusEl = document.getElementById('status');

const renderer = new T.WebGLRenderer({ canvas: canvas3d, antialias: true });
renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2));
renderer.setSize(globalThis.innerWidth, globalThis.innerHeight);
renderer.outputEncoding = T.sRGBEncoding;

const scene = new T.Scene();
scene.fog = new T.Fog(0xa8c8e8, 500, 2100);
const camera = new T.PerspectiveCamera(62, globalThis.innerWidth / globalThis.innerHeight, 0.1, 5000);

const hemi = new T.HemisphereLight(0xcfe8ff, 0x3d5a3a, 0.95);
scene.add(hemi);
const sunLight = new T.DirectionalLight(0xfff2d0, 1.15);
sunLight.position.set(600, 800, -900);
scene.add(sunLight);

const world = buildWorld(scene, seedParam);
const aircraft = buildAircraft();
scene.add(aircraft.group);
const particles = createParticles(scene);
const hud = createHud(hudCanvas);
const cam = createCamera(camera);
const audio = createAudio();
const input = createInput();

function resize() {
  const w = globalThis.innerWidth, h = globalThis.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  hud.resize(w, h);
}
globalThis.addEventListener('resize', resize);
resize();

// --- game state ---
const game = {
  screen: 'title', // title | playing | paused | results | crashed
  mission: createMission('ring'),
  plane: createPlane(),
  cameraMode: 'chase',
  paused: false,
  hitstop: 0,
  trauma: 0,
  best: loadBest(),
  shotMode: Boolean(shotName),
  audio,
};

function placeAtStart() {
  const p = game.plane;
  p.x = START.x; p.y = START.y; p.z = START.z;
  p.heading = START.heading; p.pitch = 0; p.roll = 0;
  p.speed = 0; p.throttle = 0; p.fuel = 100; p.damage = 0;
  p.vy = 0; p.onGround = true; p.airborne = false; p.stalled = false;
  p.crashed = false; p.crashCause = ''; p.landed = false; p.landingQuality = 0;
  p.offRunwayMessage = ''; p.time = 0;
}

function startMission(id) {
  game.mission = createMission(id);
  placeAtStart();
  world.setRings(game.mission.rings);
  game.screen = 'playing';
  game.paused = false;
  titleEl.classList.add('hidden');
  resultsEl.classList.add('hidden');
  crashEl.classList.add('hidden');
  pauseEl.classList.add('hidden');
  statusEl.textContent = `${missionById(id).name} dimulai.`;
  audio.unlock();
  audio.click();
}

function showResults() {
  const m = game.mission, p = game.plane;
  const s = missionSummary(m, p);
  const best = saveBest(m.id, s.score);
  const title = m.failed ? 'Misi Gagal' : m.finished ? 'Misi Selesai!' : 'Sortie Berakhir';
  document.getElementById('results-title').textContent = title;
  document.getElementById('results-body').innerHTML =
    `<div class="row"><span>Misi</span><b>${s.mission}</b></div>
     <div class="row"><span>Ring / checkpoint</span><b>${s.ringsPassed} / ${s.ringsTotal}</b></div>
     <div class="row"><span>Waktu terbang</span><b>${s.time} dtk</b></div>
     ${m.def.timeLimit > 0 ? `<div class="row"><span>Sisa waktu</span><b>${s.timeLeft} dtk</b></div>` : ''}
     ${s.timeBonus ? `<div class="row"><span>Bonus waktu</span><b>+${s.timeBonus}</b></div>` : ''}
     ${s.landingBonus ? `<div class="row"><span>Bonus pendaratan</span><b>+${s.landingBonus}</b></div>` : ''}
     ${m.id === 'canyon' ? `<div class="row"><span>Pelanggaran langit-langit</span><b>${s.violationSeconds} dtk</b></div>` : ''}
     <div class="row"><span>Fuel tersisa</span><b>${s.fuelLeft}%</b></div>
     <div class="row"><span>Damage</span><b>${s.damage}%</b></div>
     <div class="row total"><span>SKOR</span><b>${s.score}</b></div>
     <div class="row"><span>Best ${s.mission}</span><b>${best}</b></div>
     ${m.failed ? `<div class="fail">${m.failReason}</div>` : ''}`;
  resultsEl.classList.remove('hidden');
  game.screen = 'results';
  statusEl.textContent = `${title} — skor ${s.score}.`;
  audio.fanfare();
}

function showCrash(cause) {
  const p = game.plane;
  document.getElementById('crash-cause').textContent = cause;
  document.getElementById('crash-body').innerHTML =
    `<div class="row"><span>Misi</span><b>${game.mission.def.name}</b></div>
     <div class="row"><span>Ring dilewati</span><b>${game.mission.ringsPassed} / ${game.mission.rings.length || '—'}</b></div>
     <div class="row"><span>Waktu</span><b>${Math.round(game.mission.elapsed)} dtk</b></div>
     <div class="row"><span>Skor saat crash</span><b>${game.mission.score}</b></div>
     <div class="row"><span>Fuel tersisa</span><b>${Math.round(p.fuel)}%</b></div>`;
  crashEl.classList.remove('hidden');
  game.screen = 'crashed';
  statusEl.textContent = `Crash: ${cause}.`;
  cam.addTrauma(1);
  audio.crash();
}

// Events from the simulation layer -> feel, sound, particles.
function onFlightEvents(evs) {
  for (const e of evs) {
    if (e === 'crash') { if (game.screen === 'playing') showCrash(game.plane.crashCause); }
    else if (e === 'hard-landing') { cam.addTrauma(0.5); }
    else if (e === 'landed-smooth') {
      game.mission.message = 'Pendaratan mulus! Kerja bagus.';
      game.mission.messageUntil = game.mission.elapsed + 5;
    } else if (e === 'landed-off-runway') {
      game.mission.message = game.plane.offRunwayMessage;
      game.mission.messageUntil = game.mission.elapsed + 6;
    } else if (e === 'takeoff') {
      game.mission.message = 'Lepas landas! Roda terangkat.';
      game.mission.messageUntil = game.mission.elapsed + 4;
    } else if (e === 'fuel-empty') {
      game.mission.message = 'Fuel habis — glide menuju runway!';
      game.mission.messageUntil = game.mission.elapsed + 6;
    }
  }
}
function onMissionEvents(evs) {
  const p = game.plane;
  for (const e of evs) {
    if (e === 'ring' || e === 'gate') {
      const ring = game.mission.rings[game.mission.nextRing - 1];
      if (ring) particles.burst(ring.x, ring.y, ring.z, 0xffa62b, 90, 22);
      game.hitstop = 0.06;
      audio.ring();
      cam.addTrauma(0.12);
    } else if (e === 'checkpoint') {
      const ring = game.mission.rings[game.mission.nextRing - 1];
      if (ring) particles.burst(ring.x, ring.y, ring.z, 0x39d353, 90, 22);
      game.hitstop = 0.06;
      audio.checkpoint();
    } else if (e === 'mission-complete') {
      particles.burst(p.x, p.y, p.z, 0xffd75e, 160, 30);
      if (game.screen === 'playing') showResults();
    } else if (e === 'time-up' || e === 'canyon-fail') {
      if (game.screen === 'playing') showResults();
    }
  }
}
game.onFlightEvents = onFlightEvents;
game.onMissionEvents = onMissionEvents;
game.startMission = startMission;
game.showResults = showResults;

// --- title screen: one card per mission ---
(function buildTitle() {
  const list = document.getElementById('mission-list');
  game.best = loadBest();
  for (const m of [{ id: 'ring' }, { id: 'hop' }, { id: 'canyon' }, { id: 'free' }]) {
    const def = missionById(m.id);
    const card = document.createElement('button');
    card.className = 'mission-card';
    card.innerHTML = `<b>${def.name}</b><i>${def.short}</i><span>${def.desc}</span>` +
      `<em>Best: ${game.best[def.id] ?? '—'}</em>`;
    card.addEventListener('click', () => startMission(def.id));
    list.appendChild(card);
  }
})();

document.getElementById('results-restart').addEventListener('click', () => startMission(game.mission.id));
document.getElementById('results-menu').addEventListener('click', () => {
  game.screen = 'title';
  resultsEl.classList.add('hidden');
  titleEl.classList.remove('hidden');
  placeAtStart();
  world.setRings([]);
});
document.getElementById('crash-restart').addEventListener('click', () => startMission(game.mission.id));
document.getElementById('crash-menu').addEventListener('click', () => {
  game.screen = 'title';
  crashEl.classList.add('hidden');
  titleEl.classList.remove('hidden');
  placeAtStart();
  world.setRings([]);
});
document.getElementById('pause-resume').addEventListener('click', () => togglePause(false));
document.getElementById('pause-restart').addEventListener('click', () => startMission(game.mission.id));

function togglePause(force) {
  if (game.screen !== 'playing' && game.screen !== 'paused') return;
  game.paused = force !== undefined ? force : !game.paused;
  game.screen = game.paused ? 'paused' : 'playing';
  pauseEl.classList.toggle('hidden', !game.paused);
}

// --- main loop: real-time clock, fixed 120 Hz sim, capped steps per frame ---
let last = performance.now();
let acc = 0;
let elapsed = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = (now - last) / 1000;
  let dt = Math.min(0.25, rawDt);
  last = now;
  if (game.screen === 'title') {
    // Idle orbit behind the title screen: the world lives even before play.
    elapsed += dt;
    const a = elapsed * 0.05;
    camera.position.set(Math.sin(a) * 700, 260, Math.cos(a) * 700);
    camera.lookAt(0, 40, 200);
    world.animateSea(elapsed);
    for (const c of world.clouds) { c.position.x += dt * 1.5; if (c.position.x > 1100) c.position.x = -1100; }
    renderer.render(scene, camera);
    return;
  }

  const paused = game.paused || game.screen === 'paused';
  // Mission clock uses the RAW frame delta (capped at 1 s so a backgrounded
  // tab does not jump the clock by minutes): at ~1 fps under SwiftShader the
  // clamped sim dt would otherwise run the timer at quarter speed.
  const realDt = Math.min(rawDt, 1.0);
  if (game.hitstop > 0) { game.hitstop -= dt; dt *= 0.12; }

  const inp = input.poll();
  // Mute works in every state, before/after camera changes, pause, crash, results.
  if (input.wasPressed('m')) {
    const muted = audio.toggleMute();
    statusEl.textContent = muted ? 'Suara dimatikan (M).' : 'Suara dinyalakan (M).';
  }
  if (input.wasPressed('c') && (game.screen === 'playing' || game.screen === 'paused')) {
    game.cameraMode = game.cameraMode === 'chase' ? 'cockpit' : 'chase';
    audio.unlock();
  }
  if (input.wasPressed('p') && (game.screen === 'playing' || game.screen === 'paused')) togglePause();
  if (input.wasPressed('r') && game.screen !== 'title') startMission(game.mission.id);
  if (input.wasPressed('v')) input.input.toggleMouse = !input.input.toggleMouse;
  if (input.wasPressed('enter') && game.screen === 'results') startMission(game.mission.id);

  if (!paused && (game.screen === 'playing' || game.screen === 'results' || game.screen === 'crashed')) {
    // Game clock runs on real time; sim steps are capped so low fps never
    // slows the mission timer (dropped sim time is dropped, not stretched).
    acc += dt;
    let steps = 0;
    const maxSteps = 12;
    while (acc >= STEP && steps < maxSteps) {
      acc -= STEP;
      steps += 1;
      if (game.screen === 'playing') {
        const evs = stepFlight(game.plane, inp, STEP);
        onFlightEvents(evs);
        if (checkObstacleHit(game.plane, world.obstacles)) {
          const r = applyObstacleHit(game.plane);
          cam.addTrauma(0.6);
          if (r === 'crash') onFlightEvents(['crash']);
          else {
            game.mission.message = 'Menabrak rintangan! Damage +45.';
            game.mission.messageUntil = game.mission.elapsed + 4;
          }
        }
        const mevs = stepMission(game.mission, game.plane, STEP);
        onMissionEvents(mevs);
      }
    }
    if (steps === maxSteps) acc = 0; // drop backlog: never slow-motion
    if (game.screen === 'playing') {
      const cevs = advanceMissionClock(game.mission, game.plane, realDt);
      onMissionEvents(cevs);
    }
    elapsed += dt;
  }

  // --- sync the visible aircraft to the sim state ---
  const p = game.plane;
  aircraft.group.position.set(p.x, p.y, p.z);
  aircraft.group.rotation.order = 'YXZ';
  aircraft.group.rotation.y = -p.heading;
  aircraft.group.rotation.x = p.pitch;
  aircraft.group.rotation.z = p.roll;
  aircraft.update(p, inp);

  if (p.stalled && p.airborne) cam.addTrauma(0.12 * dt * 10);
  cam.update(p, game.cameraMode, dt, elapsed);
  world.animateSea(elapsed);
  world.updateRings();
  particles.update(dt);
  for (const c of world.clouds) { c.position.x += dt * 1.2; if (c.position.x > 1100) c.position.x = -1100; }

  audio.update(p, dt);
  renderer.render(scene, camera);

  // HUD: project a world point to screen space for the ring arrow.
  const project = (x, y, z) => {
    const v = new T.Vector3(x, y, z).project(camera);
    return { x: (v.x + 1) / 2 * globalThis.innerWidth, y: (1 - v.y) / 2 * globalThis.innerHeight, z: v.z };
  };
  hud.draw(p, game.mission, {
    playing: game.screen === 'playing' || game.screen === 'paused',
    cockpit: game.cameraMode === 'cockpit',
    project,
  });
}
requestAnimationFrame(frame);

// --- shot mode: stage the pose, render a few frames, signal readiness ---
if (shotName) {
  titleEl.classList.add('hidden');
  const label = stageShot(shotName, game);
  if (shotName === 'cockpit') game.cameraMode = 'cockpit';
  // Let the camera settle on the staged pose, then render and signal.
  game.mission.message = '';
  game.mission.messageUntil = 0;
  game.plane.offRunwayMessage = '';
  let frames = 0;
  const settle = setInterval(() => {
    frames += 1;
    if (frames >= 45) {
      clearInterval(settle);
      // eslint-disable-next-line no-console
      console.log('[shot]', label);
      globalThis.__shotReady = true;
    }
  }, 16);
}

globalThis.__game = game;
globalThis.__THREE_REVISION__ = T.REVISION;
