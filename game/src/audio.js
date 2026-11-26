// Synthesised WebAudio: engine drone, wind rush, stall alarm, ring chime.
// No audio files. All guarded so a headless browser without audio never throws.
// First line: procedural WebAudio sounds (engine, wind, alarms, chimes).
export function createAudio() {
  const state = { muted: false, ctx: null, master: null, engineOsc: null, engineGain: null, windGain: null, windFilter: null, alarmOn: false, alarmTimer: 0 };
  let started = false;

  function ensure() {
    if (state.ctx || started) return;
    started = true;
    try {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      state.ctx = ctx;
      state.master = ctx.createGain();
      state.master.gain.value = state.muted ? 0 : 0.55;
      state.master.connect(ctx.destination);
      // Engine: sawtooth through a lowpass, pitch follows throttle.
      state.engineOsc = ctx.createOscillator();
      state.engineOsc.type = 'sawtooth';
      state.engineOsc.frequency.value = 55;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 420;
      state.engineGain = ctx.createGain();
      state.engineGain.gain.value = 0.0;
      state.engineOsc.connect(lp).connect(state.engineGain).connect(state.master);
      state.engineOsc.start();
      // Wind: looped noise through a bandpass, gain follows airspeed.
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buf; noise.loop = true;
      state.windFilter = ctx.createBiquadFilter();
      state.windFilter.type = 'bandpass'; state.windFilter.frequency.value = 700; state.windFilter.Q.value = 0.6;
      state.windGain = ctx.createGain();
      state.windGain.gain.value = 0;
      noise.connect(state.windFilter).connect(state.windGain).connect(state.master);
      noise.start();
    } catch { state.ctx = null; }
  }

  function beep(freq, dur, type, gainValue, when = 0) {
    if (!state.ctx) return;
    try {
      const t = state.ctx.currentTime + when;
      const o = state.ctx.createOscillator();
      o.type = type; o.frequency.value = freq;
      const g = state.ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gainValue, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(state.master);
      o.start(t); o.stop(t + dur + 0.05);
    } catch { /* audio is cosmetic */ }
  }

  return {
    get muted() { return state.muted; },
    unlock() { ensure(); if (state.ctx && state.ctx.state === 'suspended') state.ctx.resume().catch(() => {}); },
    toggleMute() {
      state.muted = !state.muted;
      if (state.master) state.master.gain.value = state.muted ? 0 : 0.55;
      return state.muted;
    },
    update(p, dt) {
      if (!state.ctx) return;
      try {
        const t = state.ctx.currentTime;
        state.engineOsc.frequency.setTargetAtTime(52 + p.throttle * 95 + p.speed * 0.35, t, 0.1);
        state.engineGain.gain.setTargetAtTime(p.onGround && p.throttle < 0.03 ? 0 : 0.05 + p.throttle * 0.11, t, 0.1);
        state.windGain.gain.setTargetAtTime(Math.min(0.22, Math.max(0, (p.speed - 18) / 60) * 0.22), t, 0.15);
        state.windFilter.frequency.setTargetAtTime(500 + p.speed * 12, t, 0.2);
        // Stall alarm: two-tone beep while stalled.
        if (p.stalled && p.airborne) {
          state.alarmTimer -= dt;
          if (state.alarmTimer <= 0) { beep(880, 0.16, 'square', 0.12); state.alarmTimer = 0.32; }
        }
      } catch { /* audio is cosmetic */ }
    },
    ring() { beep(660, 0.14, 'sine', 0.25); beep(990, 0.22, 'sine', 0.22, 0.1); },
    checkpoint() { beep(520, 0.14, 'sine', 0.25); beep(780, 0.14, 'sine', 0.22, 0.1); beep(1040, 0.24, 'sine', 0.22, 0.2); },
    crash() {
      if (!state.ctx) return;
      try {
        const t = state.ctx.currentTime;
        const len = state.ctx.sampleRate * 0.5;
        const buf = state.ctx.createBuffer(1, len, state.ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = state.ctx.createBufferSource();
        src.buffer = buf;
        const g = state.ctx.createGain();
        g.gain.value = 0.5;
        src.connect(g).connect(state.master);
        src.start(t);
        beep(90, 0.5, 'sine', 0.4);
      } catch { /* audio is cosmetic */ }
    },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => beep(f, 0.3, 'triangle', 0.22, i * 0.13)); },
    click() { beep(1200, 0.05, 'square', 0.08); },
  };
}
