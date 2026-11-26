// Canvas 2D HUD over the 3D view: speed/altitude tapes, heading strip,
// artificial horizon with pitch ladder, flight path marker, fuel/damage
// gauges, timer, score, mission text, ring counter, G-meter, off-screen
// arrow to the next ring, stall warning and speed lines.
// First line: 2D HUD — tapes, horizon, compass, gauges, timer, ring arrow.
import { bearingToNextRing } from './missions.js';

export function createHud(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 1280, H = 800;

  function resize(w, h) { W = w; H = h; canvas.width = w; canvas.height = h; }

  function fmtTime(s) {
    const t = Math.max(0, Math.ceil(s));
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  }

  function drawTape(x, y, w, h, value, step, unit, label) {
    ctx.save();
    ctx.fillStyle = 'rgba(8,14,22,0.55)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, y + 18);
    ctx.font = '13px monospace';
    const range = step * 4;
    const start = Math.floor((value - range) / step) * step;
    for (let v = start; v <= value + range; v += step) {
      const yy = y + h / 2 - ((v - value) / (range * 2)) * h;
      if (yy < y + 24 || yy > y + h - 6) continue;
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath(); ctx.moveTo(x + w - 12, yy); ctx.lineTo(x + w, yy); ctx.stroke();
      ctx.fillStyle = '#cfe6ff';
      ctx.textAlign = 'right';
      ctx.fillText(String(Math.round(v)), x + w - 16, yy + 4);
    }
    ctx.fillStyle = '#0b1520';
    ctx.fillRect(x - 4, y + h / 2 - 14, w + 8, 28);
    ctx.strokeStyle = '#7fd0ff';
    ctx.strokeRect(x - 4, y + h / 2 - 14, w + 8, 28);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 17px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(value)} ${unit}`, x + w / 2, y + h / 2 + 6);
    ctx.restore();
  }

  function drawCompass(p, cx, y, w) {
    ctx.save();
    ctx.fillStyle = 'rgba(8,14,22,0.55)';
    ctx.fillRect(cx - w / 2, y, w, 34);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.strokeRect(cx - w / 2, y, w, 34);
    let deg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(deg)).padStart(3, '0') + '°', cx, y + 21);
    ctx.font = '12px monospace';
    const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
    for (let d = 0; d < 360; d += 15) {
      let rel = d - deg;
      while (rel > 180) rel -= 360;
      while (rel < -180) rel += 360;
      const xx = cx + (rel / 90) * (w / 2);
      if (xx < cx - w / 2 + 8 || xx > cx + w / 2 - 8) continue;
      if (names[d] !== undefined) {
        ctx.fillStyle = '#ffd75e';
        ctx.fillText(names[d], xx, y + 32 - 12);
      } else if (d % 45 === 0) {
        ctx.fillStyle = '#cfe6ff';
        ctx.fillText(String(d / 10), xx, y + 32 - 12);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.moveTo(xx, y + 26); ctx.lineTo(xx, y + 33); ctx.stroke();
    }
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath(); ctx.moveTo(cx - 6, y); ctx.lineTo(cx + 6, y); ctx.lineTo(cx, y + 8); ctx.fill();
    ctx.restore();
  }

  function drawHorizon(p, cx, cy, size) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, size, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-p.roll);
    const pitchPx = p.pitch * size * 1.6;
    ctx.translate(0, pitchPx);
    ctx.fillStyle = '#3f7fd0';
    ctx.fillRect(-size, -size * 2, size * 2, size * 2);
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(-size, 0, size * 2, size * 2);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-size, 0); ctx.lineTo(size, 0); ctx.stroke();
    ctx.font = '11px monospace';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    for (const deg of [-30, -20, -10, 10, 20, 30]) {
      const yy = -deg * (Math.PI / 180) * size * 1.6;
      const lw = deg % 20 === 0 ? 34 : 20;
      ctx.beginPath(); ctx.moveTo(-lw, yy); ctx.lineTo(lw, yy); ctx.stroke();
      ctx.fillText(String(Math.abs(deg)), -lw - 14, yy + 4);
      ctx.fillText(String(Math.abs(deg)), lw + 14, yy + 4);
    }
    ctx.restore();
    // Fixed wings + flight path marker.
    ctx.save();
    ctx.strokeStyle = '#ffd75e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - size - 6, cy); ctx.lineTo(cx - size + 26, cy);
    ctx.moveTo(cx + size - 26, cy); ctx.lineTo(cx + size + 6, cy);
    ctx.stroke();
    ctx.strokeStyle = '#39ff88';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy); ctx.lineTo(cx - 9, cy);
    ctx.moveTo(cx + 9, cy); ctx.lineTo(cx + 16, cy);
    ctx.moveTo(cx, cy - 16); ctx.lineTo(cx, cy - 9);
    ctx.stroke();
    ctx.restore();
  }

  function bar(x, y, w, h, frac, color, label, text) {
    ctx.save();
    ctx.fillStyle = 'rgba(8,14,22,0.6)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x + 2, y + 2, Math.max(0, (w - 4) * Math.min(1, Math.max(0, frac))), h - 4);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 6, y + h / 2 + 4);
    ctx.textAlign = 'right';
    ctx.fillText(text, x + w - 6, y + h / 2 + 4);
    ctx.restore();
  }

  function draw(p, m, opts) {
    ctx.clearRect(0, 0, W, H);
    if (!opts.playing) return;
    const cx = W / 2, cy = H / 2;

    // Speed lines at high speed (radial streaks from the centre).
    if (p.speed > 52 && !opts.cockpit) {
      ctx.save();
      ctx.strokeStyle = `rgba(255,255,255,${Math.min(0.5, (p.speed - 52) / 60)})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 14; i += 1) {
        const a = (i / 14) * Math.PI * 2 + 0.35;
        const r0 = Math.min(W, H) * 0.42, r1 = r0 + 26 + ((i * 37) % 30);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawTape(16, 90, 92, 260, p.speed * 3.6, 20, 'km/h', 'SPEED');
    drawTape(W - 108, 90, 92, 260, p.y, 20, 'm', 'ALT');
    drawCompass(p, cx, 12, 420);
    drawHorizon(p, cx, cy - 10, 56);

    // Top-centre mission block.
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8,14,22,0.55)';
    const mw = 430;
    ctx.fillRect(cx - mw / 2, 52, mw, 62);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 17px monospace';
    ctx.fillText(`${m.def.name}  •  Skor ${m.score}`, cx, 76);
    ctx.font = '14px monospace';
    ctx.fillStyle = '#cfe6ff';
    const right = m.def.timeLimit > 0 ? `Waktu ${fmtTime(m.timeLeft)}` : 'Tanpa timer';
    ctx.fillText(`${right}   •   Ring ${m.ringsPassed}/${m.rings.length || '—'}`, cx, 98);
    ctx.restore();

    // Fuel / damage / G at bottom-left.
    bar(16, H - 96, 220, 22, p.fuel / 100, p.fuel < 20 ? '#ff5544' : '#39d353', 'FUEL', `${Math.round(p.fuel)}%`);
    bar(16, H - 68, 220, 22, 1 - p.damage / 100, p.damage > 60 ? '#ff5544' : '#ffb020', 'HULL', `${100 - Math.round(p.damage)}%`);
    ctx.save();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`G ${p.g.toFixed(1)}`, 16, H - 24);
    ctx.fillText(`THR ${Math.round(p.throttle * 100)}%`, 90, H - 24);
    if (m.id === 'canyon') {
      ctx.fillStyle = m.violationNow ? '#ff5544' : '#cfe6ff';
      ctx.fillText(`Di atas 90 m: ${m.violationSeconds.toFixed(1)} dtk / 8`, 16, H - 118);
    }
    ctx.restore();

    // Mission message line.
    if (m.message && m.elapsed < m.messageUntil) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = 'bold 18px monospace';
      ctx.fillStyle = '#ffd75e';
      ctx.fillText(m.message, cx, H - 140);
      ctx.restore();
    }
    if (p.offRunwayMessage && p.onGround) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = 'bold 18px monospace';
      ctx.fillStyle = '#ffbb33';
      ctx.fillText(p.offRunwayMessage, cx, H - 168);
      ctx.restore();
    }

    // Stall warning, flashing.
    if (p.stalled && p.airborne && Math.floor(p.time * 4) % 2 === 0) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = 'bold 30px monospace';
      ctx.fillStyle = '#ff3333';
      ctx.fillText('⚠ STALL — TURUNKAN HIDUNG, TAMBAH THROTTLE', cx, 140);
      ctx.restore();
    }
    if (p.fuel <= 0 && p.airborne) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = 'bold 20px monospace';
      ctx.fillStyle = '#ff8844';
      ctx.fillText('FUEL HABIS — GLIDE!', cx, 168);
      ctx.restore();
    }

    // Arrow to the next ring: project to screen, clamp to the edge.
    const b = bearingToNextRing(m, p);
    if (b && opts.project) {
      const sp = opts.project(b.ring.x, b.ring.y, b.ring.z);
      if (sp) {
        const onScreen = sp.x > 40 && sp.x < W - 40 && sp.y > 40 && sp.y < H - 40 && sp.z < 1;
        ctx.save();
        if (onScreen) {
          ctx.strokeStyle = '#ffa62b';
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(sp.x, sp.y, 26, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#ffa62b';
          ctx.font = 'bold 13px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`${Math.round(b.dist)} m`, sp.x, sp.y - 34);
        } else {
          const ax = Math.max(50, Math.min(W - 50, sp.x));
          const ay = Math.max(60, Math.min(H - 60, sp.y));
          const ang = Math.atan2(sp.y - cy, sp.x - cx);
          ctx.translate(ax, ay);
          ctx.rotate(ang);
          ctx.fillStyle = '#ffa62b';
          ctx.beginPath();
          ctx.moveTo(18, 0); ctx.lineTo(-10, -12); ctx.lineTo(-10, 12); ctx.closePath(); ctx.fill();
          ctx.rotate(-ang);
          ctx.font = 'bold 13px monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fff';
          ctx.fillText(`${Math.round(b.dist)} m`, 0, 30);
        }
        ctx.restore();
      }
    }

    // Controls hint, bottom-right.
    ctx.save();
    ctx.fillStyle = 'rgba(8,14,22,0.5)';
    ctx.fillRect(W - 330, H - 46, 314, 34);
    ctx.fillStyle = '#cfe6ff';
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('W/S throttle • Panah pitch/roll • A/D rudder • C kamera • M mute • P pause • R restart', W - 173, H - 24);
    ctx.restore();
  }

  return { draw, resize };
}
