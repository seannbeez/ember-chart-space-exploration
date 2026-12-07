// renderer.js — the chart in gold ink on night blue: nebula, painted
// planets, thrust plume, priced lanes, scan ripples, bloom, shake. A
// label placer gives every label the first slot that overlaps nothing.

import { PLANETS, ASTEROIDS, WINDS, GATE, HOME, TRAITS } from "./planets.js";
import { SECTORS, sectorOpen, unlockHint } from "./sectors.js";
import { drawPaintedPlanet, drawBloom, hexA, seeded } from "./planet-renderer.js";
import { drawNebulaBackdrop } from "./nebula-backdrop.js";
import { drawShipPlume } from "./ship-plume.js";
import { planLeg, planNetwork } from "./route-planner.js";
import { popupBox, codexBox } from "./discovery-popup.js";

export { hexA };
export const VIEW = { w: 1280, h: 800, left: 260, right: 300, top: 118, bottom: 72 };
export const CHART_ZOOM = 0.56;
export function playRect() {
  return { x: VIEW.left, y: VIEW.top, w: VIEW.w - VIEW.left - VIEW.right, h: VIEW.h - VIEW.top - VIEW.bottom };
}

export function createParticles() { return []; }
export function spawnBurst(particles, x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.3 + Math.random() * 0.7) * (speed || 130);
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, color, r: 2 + Math.random() * 3 });
  }
}
export function updateParticles(particles, dt) {
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy *= 0.94; p.life -= dt * 1.1; }
  return particles.filter((p) => p.life > 0);
}

function makePlacer(rect, state) {
  const boxes = [
    { x: rect.x, y: rect.y, w: rect.w, h: 58 },
    { x: rect.x, y: rect.y + rect.h - 50, w: 520, h: 50 },
  ];
  if (state.popup && (state.mode === "play" || state.mode === "surface")) {
    boxes.push(popupBox(rect));
  }
  if (state.codexPanel && state.codexFind) boxes.push(codexBox(rect));
  const hits = (b) => boxes.some((o) =>
    b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y);
  return {
    reserve(b) { boxes.push(b); },
    place(w, h, candidates) {
      for (const [x, y] of candidates) {
        const b = { x, y, w, h };
        const inside = x >= rect.x + 4 && x + w <= rect.x + rect.w - 4 &&
          y >= rect.y + 4 && y + h <= rect.y + rect.h - 4;
        if (inside && !hits(b)) { boxes.push(b); return b; }
      }
      return null;
    },
  };
}

export function drawWorld(ctx, state, time) {
  const rect = playRect();
  const cam = state.camera;
  const zoom = cam.zoom || 1;
  ctx.save();
  ctx.beginPath(); ctx.rect(rect.x, rect.y, rect.w, rect.h); ctx.clip();
  if (state.shake && state.shake.life > 0) {
    const mag = state.shake.mag * Math.min(1, state.shake.life);
    ctx.translate((Math.random() * 2 - 1) * mag, (Math.random() * 2 - 1) * mag);
  }
  drawNebulaBackdrop(ctx, rect, cam, time);
  const toScreen = (x, y) => ({
    x: rect.x + rect.w / 2 + (x - cam.x) * zoom,
    y: rect.y + rect.h / 2 + (y - cam.y) * zoom,
  });
  const placer = makePlacer(rect, state);
  const visible = PLANETS.map((planet) => ({ planet, c: toScreen(planet.x, planet.y), r: planet.r * zoom }))
    .filter(({ c, r }) => c.x + r * 1.8 > rect.x && c.x - r * 1.8 < rect.x + rect.w &&
      c.y + r > rect.y && c.y - r < rect.y + rect.h);
  for (const { planet, c, r } of visible) {
    const halfW = planet.kind === "ringed" ? r * 1.72 : planet.station ? r * 1.6 : r;
    placer.reserve({ x: c.x - halfW, y: c.y - r, w: halfW * 2, h: r * 2 });
  }
  const shipC = toScreen(state.ship.x, state.ship.y);
  placer.reserve({ x: shipC.x - 66, y: shipC.y - 42, w: 132, h: 84 });
  drawWinds(ctx, toScreen, time);
  drawSectors(ctx, state, toScreen, rect, placer, zoom);
  drawAsteroids(ctx, toScreen, zoom);
  const legs = zoom < 0.85 ? drawNetwork(ctx, state, toScreen, rect) : [];
  drawRoute(ctx, state, toScreen, placer);
  drawGate(ctx, state, toScreen, time, zoom, placer);
  drawHome(ctx, toScreen, time, zoom, placer);
  for (const { planet, c, r } of visible) {
    drawPaintedPlanet(ctx, planet, c, r, {
      time, charted: state.charted.has(planet.id),
      bloom: state.bloom && state.bloom.planetId === planet.id,
    });
  }
  if (state.bloom && state.bloom.life > 0) {
    const c = toScreen(state.bloom.x, state.bloom.y);
    drawBloom(ctx, c, state.bloom.r * zoom, state.bloom.color, Math.min(1, state.bloom.life) * 0.8);
  }
  drawScanRipples(ctx, state, toScreen, zoom);
  drawParticles(ctx, state, toScreen);
  drawShip(ctx, state, toScreen, time);
  drawPlanetLabels(ctx, state, visible, placer);
  drawLegLabels(ctx, legs, toScreen, placer);
  drawFieldLabels(ctx, toScreen, zoom, placer);
  drawShipLabel(ctx, state, toScreen, placer);
  drawCallouts(ctx, state, toScreen);
  ctx.restore();
  ctx.strokeStyle = "rgba(255,209,102,0.4)"; ctx.lineWidth = 2;
  ctx.strokeRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2);
}

function drawSectors(ctx, state, toScreen, rect, placer, zoom) {
  ctx.save();
  for (const sector of SECTORS) {
    const a = toScreen(sector.x0, 0), b = toScreen(sector.x1, 0);
    const x0 = Math.max(rect.x, a.x), x1 = Math.min(rect.x + rect.w, b.x);
    if (x1 <= x0) continue;
    const open = sectorOpen(state.sectors, sector);
    if (!open) {
      ctx.fillStyle = "rgba(10,10,24,0.5)";
      ctx.fillRect(x0, rect.y, x1 - x0, rect.h);
      ctx.strokeStyle = "rgba(255,179,64,0.26)"; ctx.lineWidth = 2;
      for (let hx = x0 - rect.h; hx < x1; hx += 74) {
        ctx.beginPath(); ctx.moveTo(hx, rect.y + rect.h); ctx.lineTo(hx + rect.h, rect.y); ctx.stroke();
      }
    }
    if (sector.id !== "inner" && a.x > rect.x && a.x < rect.x + rect.w && (zoom < 0.85 || !open)) {
      ctx.strokeStyle = open ? "rgba(255,209,102,0.55)" : "#ffb340";
      ctx.lineWidth = open ? 2.5 : 4; ctx.setLineDash([12, 8]);
      ctx.beginPath(); ctx.moveTo(a.x, rect.y); ctx.lineTo(a.x, rect.y + rect.h); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.font = "900 20px Georgia, serif";
    ctx.textAlign = "center";
    if (zoom < 0.85) { // sector name chip pinned under the banner at chart zoom
      const head = open ? sector.name : `🔒 ${sector.name} LOCKED`;
      const w = ctx.measureText(head).width + 26;
      if (x1 - x0 >= w + 10) {
        const lx = Math.max(x0 + w / 2 + 5, Math.min(x1 - w / 2 - 5, (x0 + x1) / 2));
        const chip = { x: lx - w / 2, y: rect.y + 60, w, h: 34 };
        placer.reserve(chip);
        ctx.fillStyle = "rgba(4,16,30,0.92)";
        roundRect(ctx, chip.x, chip.y, w, 34, 9); ctx.fill();
        ctx.strokeStyle = open ? sector.color : "#ffb340"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = open ? sector.color : "#ffb340";
        ctx.fillText(head, lx, chip.y + 24);
      }
    } else if (!open) {
      const head = `🔒 ${sector.name} LOCKED`;
      const headW = ctx.measureText(head).width;
      if (x1 - x0 >= headW + 16) {
        const lx = Math.max(x0 + headW / 2 + 8, Math.min(x1 - headW / 2 - 8, (x0 + x1) / 2));
        ctx.lineWidth = 5; ctx.strokeStyle = "rgba(4,16,30,0.9)";
        ctx.strokeText(head, lx, rect.y + rect.h - 62);
        ctx.fillStyle = "#ffb340";
        ctx.fillText(head, lx, rect.y + rect.h - 62);
        ctx.font = "800 20px Georgia, serif";
        ctx.strokeText(unlockHint(sector), lx, rect.y + rect.h - 13);
        ctx.fillStyle = "#fff6da";
        ctx.fillText(unlockHint(sector), lx, rect.y + rect.h - 13);
      }
    }
  }
  ctx.restore();
}

function drawWinds(ctx, toScreen, time) {
  ctx.save();
  ctx.strokeStyle = "rgba(159,216,255,0.28)"; ctx.lineWidth = 2; ctx.setLineDash([14, 18]);
  ctx.lineDashOffset = -time * 60;
  for (const w of WINDS) {
    const a = toScreen(w.x1, w.y1), b = toScreen(w.x2, w.y2);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  ctx.restore();
}

// The priced lane network, drawn at chart zoom: dashed gold lanes
// between great worlds, each labelled with its fuel price for the
// current sail mode (route-planner math, same as the HUD charges).
function drawNetwork(ctx, state, toScreen, rect) {
  const legs = planNetwork(state.res, state.res.sailMode).filter((leg) => {
    const a = toScreen(leg.from.x, leg.from.y), b = toScreen(leg.to.x, leg.to.y);
    const inside = (p) => p.x > rect.x + 6 && p.x < rect.x + rect.w - 6 &&
      p.y > rect.y + 6 && p.y < rect.y + rect.h - 6;
    return inside(a) && inside(b);
  });
  ctx.save();
  for (const leg of legs) {
    const a = toScreen(leg.from.x, leg.from.y), b = toScreen(leg.to.x, leg.to.y);
    ctx.strokeStyle = "rgba(255,209,102,0.5)";
    ctx.lineWidth = 2.5; ctx.setLineDash([9, 8]);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(255,209,102,0.8)";
    ctx.beginPath(); ctx.arc((a.x + b.x) / 2, (a.y + b.y) / 2, 3.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  return legs;
}

function drawLegLabels(ctx, legs, toScreen, placer) {
  ctx.save();
  ctx.font = "900 20px Georgia, serif"; ctx.textAlign = "center";
  for (const leg of legs) {
    const a = toScreen(leg.from.x, leg.from.y), b = toScreen(leg.to.x, leg.to.y);
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.max(1, Math.hypot(dx, dy));
    const px = -dy / len, py = dx / len;
    const w = ctx.measureText(leg.label).width + 22;
    const candidates = [];
    for (const off of [26, -26, 48, -48, 72, -72]) {
      candidates.push([mx + px * off - w / 2, my + py * off - 14]);
    }
    candidates.push([mx - w / 2, my - 44], [mx - w / 2, my + 16]);
    const slot = placer.place(w, 28, candidates);
    if (!slot) continue;
    ctx.fillStyle = "rgba(4,16,30,0.92)";
    roundRect(ctx, slot.x, slot.y, w, 28, 14); ctx.fill();
    ctx.strokeStyle = "rgba(255,209,102,0.85)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#ffe9a8";
    ctx.fillText(leg.label, slot.x + w / 2, slot.y + 20);
  }
  ctx.restore();
}

function drawFieldLabels(ctx, toScreen, zoom, placer) {
  ctx.save();
  ctx.font = "700 20px Georgia, serif"; ctx.textAlign = "center";
  for (const w of WINDS) {
    const a = toScreen(w.x1, w.y1), b = toScreen(w.x2, w.y2);
    const lw = ctx.measureText(w.label).width + 12;
    const slot = placer.place(lw, 26, [
      [(a.x + b.x) / 2 - lw / 2, a.y - 34],
      [(a.x + b.x) / 2 - lw / 2, a.y + 8],
    ]);
    if (slot) {
      ctx.lineWidth = 5; ctx.strokeStyle = "rgba(4,16,30,0.9)";
      ctx.strokeText(w.label, slot.x + lw / 2, slot.y + 20);
      ctx.fillStyle = "rgba(159,216,255,0.9)";
      ctx.fillText(w.label, slot.x + lw / 2, slot.y + 20);
    }
  }
  for (const field of ASTEROIDS) {
    const c = toScreen(field.x, field.y);
    const fr = field.r * zoom;
    const lw = ctx.measureText("ASTEROID FIELD").width + 12;
    const slot = placer.place(lw, 26, [
      [c.x - lw / 2, c.y - fr - 34],
      [c.x - lw / 2, c.y + fr + 8],
      [c.x - lw / 2, c.y - 13],
      [c.x - lw / 2, c.y - fr / 2 - 13],
      [c.x - lw / 2, c.y + fr / 2 - 13],
    ]);
    if (slot) {
      ctx.lineWidth = 5; ctx.strokeStyle = "rgba(4,16,30,0.9)";
      ctx.strokeText("ASTEROID FIELD", slot.x + lw / 2, slot.y + 20);
      ctx.fillStyle = "rgba(255,160,120,0.95)";
      ctx.fillText("ASTEROID FIELD", slot.x + lw / 2, slot.y + 20);
    }
  }
  ctx.restore();
}

function drawAsteroids(ctx, toScreen, zoom) {
  for (const field of ASTEROIDS) {
    const c = toScreen(field.x, field.y);
    const fr = field.r * zoom;
    ctx.save();
    ctx.strokeStyle = "rgba(255,122,89,0.35)"; ctx.setLineDash([6, 8]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(c.x, c.y, fr, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    const rand = seeded(field.seed * 977);
    for (let i = 0; i < 26; i++) {
      const a = rand() * Math.PI * 2, d = rand() * fr * 0.92;
      const x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d;
      const r = (4 + rand() * 10) * zoom;
      ctx.fillStyle = i % 3 ? "#8a7a63" : "#a8916d";
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ka = (k / 6) * Math.PI * 2 + rand() * 0.5;
        const kr = r * (0.7 + rand() * 0.5);
        if (k === 0) ctx.moveTo(x + Math.cos(ka) * kr, y + Math.sin(ka) * kr);
        else ctx.lineTo(x + Math.cos(ka) * kr, y + Math.sin(ka) * kr);
      }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(30,20,10,0.55)"; ctx.lineWidth = 1.5; ctx.stroke();
    }
    ctx.restore();
  }
}

function drawRoute(ctx, state, toScreen, placer) {
  const target = state.waypoint || (state.suggestion && state.suggestion.planet);
  if (!target || state.mode !== "play") return;
  const a = toScreen(state.ship.x, state.ship.y);
  const b = toScreen(target.x, target.y);
  const leg = planLeg(state.ship, target, state.res, state.res.sailMode);
  const afford = leg[state.res.sailMode].afford;
  ctx.save();
  ctx.strokeStyle = "rgba(159,216,255,0.75)";
  ctx.lineWidth = 3; ctx.setLineDash([3, 9]);
  ctx.beginPath(); ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + 64, b.x, b.y); ctx.stroke();
  ctx.strokeStyle = afford ? "rgba(255,209,102,0.95)" : "rgba(255,90,70,0.95)";
  ctx.lineWidth = 4; ctx.setLineDash([12, 8]);
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath(); ctx.arc(b.x, b.y, 16, 0, Math.PI * 2);
  ctx.strokeStyle = afford ? "#ffd166" : "#ff5a46"; ctx.lineWidth = 4; ctx.stroke();
  const fast = `⚡FAST ${leg.fast.fuel} fuel · ${leg.fast.sols} sols`;
  const drift = `DRIFT ${leg.drift.fuel} fuel · ${leg.drift.sols} sols`;
  ctx.font = "900 20px Georgia, serif";
  const w = Math.max(ctx.measureText(fast).width, ctx.measureText(drift).width) + 30;
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.max(1, Math.hypot(dx, dy));
  const px = -dy / len, py = dx / len;
  const slot = placer.place(w, 56, [
    [mx + px * 92 - w / 2, my + py * 92 - 28],
    [mx - px * 92 - w / 2, my - py * 92 - 28],
    [b.x + 16, b.y + 96],
    [b.x + 20, b.y + 150],
    [mx + px * 140 - w / 2, my + py * 140 - 28],
    [mx - px * 140 - w / 2, my - py * 140 - 28],
    [mx - w / 2 - 185, my + 138],
    [mx - w / 2 + 185, my + 138],
    [mx + px * 185 - w / 2, my + py * 185 - 28],
    [mx - px * 185 - w / 2, my - py * 185 - 28],
    [a.x - w / 2, a.y + 64],
    [b.x - w / 2, b.y + 64],
    [a.x - w - 30, a.y - 120],
    [b.x + 30, b.y - 120],
  ]) || { x: mx - w / 2, y: my + 40 };
  placer.reserve({ x: slot.x, y: slot.y, w, h: 56 });
  ctx.fillStyle = "rgba(4,16,30,0.95)";
  roundRect(ctx, slot.x, slot.y, w, 56, 10); ctx.fill();
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = state.res.sailMode === "fast" ? "#ffb340" : "#8fb6c4";
  ctx.fillText(fast, slot.x + w / 2, slot.y + 24);
  ctx.fillStyle = state.res.sailMode === "drift" ? "#9fd8ff" : "#8fb6c4";
  ctx.fillText(drift, slot.x + w / 2, slot.y + 48);
  ctx.restore();
}

function drawGate(ctx, state, toScreen, time, zoom, placer) {
  const c = toScreen(GATE.x, GATE.y);
  const rect = playRect();
  if (c.x < rect.x || c.x > rect.x + rect.w - 4 || c.y < rect.y || c.y > rect.y + rect.h) return;
  const gr = GATE.r * zoom;
  const ready = state.res.charts >= state.res.chartsNeeded;
  ctx.save();
  drawBloom(ctx, c, gr, "#ffd166", ready ? 1.1 : 0.55);
  const pulse = 1 + Math.sin(time * 2.4) * 0.05;
  ctx.strokeStyle = ready ? "#ffd166" : "rgba(255,209,102,0.55)";
  ctx.lineWidth = ready ? 7 : 4;
  ctx.beginPath(); ctx.arc(c.x, c.y, gr * pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "rgba(255,240,200,0.8)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(c.x, c.y, gr * 0.72 * pulse, 0, Math.PI * 2); ctx.stroke();
  const sub = ready ? "OPEN — FLY THROUGH"
    : `NEEDS ${state.res.chartsNeeded} CHARTS (${state.res.charts}/${state.res.chartsNeeded})`;
  ctx.font = "800 20px Georgia, serif";
  const lw = Math.max(ctx.measureText("LANTERN GATE").width, ctx.measureText(sub).width) + 16;
  const slot = placer.place(lw, 52, [
    [c.x - lw / 2, c.y - gr - 60],
    [c.x - lw / 2, c.y + gr + 8],
    [c.x - lw - 12, c.y - 26],
    [rect.x + rect.w - lw - 8, c.y + gr + 8],
    [c.x - lw - 12, c.y + 18],
  ]);
  if (slot) {
    ctx.textAlign = "center";
    ctx.lineWidth = 5; ctx.strokeStyle = "rgba(4,16,30,0.9)";
    ctx.strokeText("LANTERN GATE", slot.x + lw / 2, slot.y + 20);
    ctx.fillStyle = "#ffe9a8";
    ctx.fillText("LANTERN GATE", slot.x + lw / 2, slot.y + 20);
    ctx.font = "700 20px Georgia, serif";
    ctx.strokeText(sub, slot.x + lw / 2, slot.y + 46);
    ctx.fillStyle = ready ? "#ffd166" : "#cfe8ef";
    ctx.fillText(sub, slot.x + lw / 2, slot.y + 46);
  }
  ctx.restore();
}

function drawHome(ctx, toScreen, time, zoom, placer) {
  const c = toScreen(HOME.x, HOME.y);
  const hr = 40 * zoom;
  ctx.save();
  drawBloom(ctx, c, hr, "#f2c14e", 0.6);
  ctx.strokeStyle = "#f2c14e"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(c.x, c.y, hr, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = "#8a6420"; ctx.beginPath(); ctx.arc(c.x, c.y, hr * 0.85, 0, Math.PI * 2); ctx.fill();
  ctx.font = "800 20px Georgia, serif";
  const lw = ctx.measureText("PORT SAFFRON · dock").width + 16;
  const slot = placer.place(lw, 28, [
    [c.x - lw / 2, c.y + hr + 8],
    [c.x - lw / 2, c.y - hr - 36],
  ]);
  if (slot) {
    ctx.textAlign = "center";
    ctx.lineWidth = 5; ctx.strokeStyle = "rgba(4,16,30,0.9)";
    ctx.strokeText("PORT SAFFRON · dock", slot.x + lw / 2, slot.y + 20);
    ctx.fillStyle = "#ffe9a8";
    ctx.fillText("PORT SAFFRON · dock", slot.x + lw / 2, slot.y + 20);
  }
  ctx.restore();
}

function drawPlanetLabels(ctx, state, visible, placer) {
  const targetId = state.waypoint && state.waypoint.id;
  const ordered = [...visible].sort((a, b) => {
    const rank = ({ planet }) => planet.id === targetId ? 0
      : state.charted.has(planet.id) ? 1 : state.known.has(planet.id) ? 2 : 3;
    return rank(a) - rank(b) || b.planet.science - a.planet.science;
  });
  ctx.save();
  for (const { planet, c, r } of ordered) {
    const charted = state.charted.has(planet.id);
    const known = state.known.has(planet.id);
    const trait = TRAITS[planet.trait];
    const label = charted ? `${planet.name.toUpperCase()} ✓`
      : known ? `${planet.name.toUpperCase()} · ${trait.label}`
      : `${planet.name.toUpperCase()} · ${planet.science} sci · ?`;
    ctx.font = "900 20px Georgia, serif";
    const w = ctx.measureText(label).width + 24;
    const halfW = planet.kind === "ringed" ? r * 1.72 : planet.station ? r * 1.6 : r;
    const slot = placer.place(w, 28, [
      [c.x - w / 2, c.y + r + 10],
      [c.x - w / 2, c.y - r - 38],
      [c.x + halfW + 10, c.y - 14],
      [c.x - halfW - 10 - w, c.y - 14],
      [c.x + halfW - w / 2, c.y + r + 10],
      [c.x - halfW - w / 2, c.y + r + 10],
      [c.x + halfW - w / 2, c.y - r - 38],
      [c.x - halfW - w / 2, c.y - r - 38],
      [c.x - halfW - 10 - w, c.y - r - 38],
      [c.x - halfW - 10 - w, c.y + r + 10],
      [c.x + halfW + 10, c.y - r - 38],
      [c.x + halfW + 10, c.y + r + 10],
    ]);
    if (!slot) continue;
    ctx.fillStyle = "rgba(4,16,30,0.92)";
    roundRect(ctx, slot.x, slot.y, w, 28, 14); ctx.fill();
    ctx.strokeStyle = charted ? "#ffd166" : known ? trait.color : "rgba(207,232,239,0.55)";
    ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillStyle = charted ? "#ffd166" : "#fff6da";
    ctx.fillText(label, slot.x + w / 2, slot.y + 20);
  }
  ctx.restore();
}

// Expanding scan ripples: the active sweep leaves trailing rings, and a
// reveal answers with three staggered rings rolling off the world.
function drawScanRipples(ctx, state, toScreen, zoom) {
  const ship = toScreen(state.ship.x, state.ship.y);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  if (state.scanner.active) {
    for (let i = 0; i < 3; i++) {
      const rr = (state.scanner.ring - i * 52) * zoom;
      if (rr <= 4) continue;
      ctx.strokeStyle = `rgba(122,224,195,${0.95 - i * 0.3})`;
      ctx.lineWidth = 4.5 - i * 1.2;
      ctx.beginPath(); ctx.arc(ship.x, ship.y, rr, 0, Math.PI * 2); ctx.stroke();
    }
  }
  for (const pulse of state.scanner.pulses) {
    if (pulse.delay > 0) continue;
    const c = toScreen(pulse.x, pulse.y);
    const rr = (pulse.r + (1 - pulse.life) * 70) * zoom;
    ctx.strokeStyle = pulse.color;
    ctx.globalAlpha = Math.max(0, pulse.life) * 0.8;
    ctx.lineWidth = 2 + pulse.life * 2.2;
    ctx.beginPath(); ctx.arc(c.x, c.y, rr, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = Math.max(0, pulse.life) * 0.22;
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(c.x, c.y, Math.max(0, rr - 14), 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawParticles(ctx, state, toScreen) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const p of state.particles) {
    const s = toScreen(p.x, p.y);
    ctx.globalAlpha = Math.max(0, p.life) * 0.12;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(s.x, s.y, p.r * 2.1, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.beginPath(); ctx.arc(s.x, s.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawShip(ctx, state, toScreen, time) {
  const ship = state.ship;
  ctx.save();
  for (const t of ship.trail) {
    const s = toScreen(t.x, t.y);
    ctx.globalAlpha = Math.max(0, t.life) * 0.4;
    ctx.fillStyle = "#9fd8ff";
    ctx.beginPath(); ctx.arc(s.x, s.y, 5 * t.life + 1, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const c = toScreen(ship.x, ship.y);
  drawBloom(ctx, c, 26, "#ffd166", 0.55);
  ctx.strokeStyle = "rgba(255,209,102,0.9)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(c.x, c.y + 24, 34, 10, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.translate(c.x, c.y);
  ctx.rotate(ship.angle);
  ctx.scale(2.05, 2.05);
  drawShipPlume(ctx, ship, time);
  if (ship.braking) {
    ctx.strokeStyle = "rgba(159,216,255,0.9)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(4, 0, 26, -0.9, 0.9); ctx.stroke();
  }
  // hull: a moth-winged survey brig, gold sail over a teal keel
  const hull = ctx.createLinearGradient(0, -22, 0, 22);
  hull.addColorStop(0, "#ffe9a8");
  hull.addColorStop(0.5, "#f2c14e");
  hull.addColorStop(1, "#b57f1e");
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(26, 0); ctx.lineTo(6, -8); ctx.lineTo(-14, -22); ctx.lineTo(-10, -6);
  ctx.lineTo(-18, 0); ctx.lineTo(-10, 6); ctx.lineTo(-14, 22); ctx.lineTo(6, 8);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#3a2804"; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.strokeStyle = "rgba(122,224,195,0.75)"; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(4, -6); ctx.lineTo(-12, -18);
  ctx.moveTo(4, 6); ctx.lineTo(-12, 18);
  ctx.stroke();
  ctx.fillStyle = "#17586e";
  ctx.beginPath();
  ctx.moveTo(26, 0); ctx.lineTo(4, -6); ctx.lineTo(-16, 0); ctx.lineTo(4, 6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#d9fff2";
  ctx.beginPath(); ctx.arc(10, 0, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#3a2804"; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = "#ff7a59";
  ctx.beginPath(); ctx.arc(-13, -17, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(-13, 17, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawShipLabel(ctx, state, toScreen, placer) {
  const c = toScreen(state.ship.x, state.ship.y);
  ctx.save();
  ctx.font = "800 20px Georgia, serif"; ctx.textAlign = "center";
  const label = "EMBER MOTH";
  const w = ctx.measureText(label).width + 18;
  const slot = placer.place(w, 24, [
    [c.x - w / 2, c.y - 82],
    [c.x - w / 2, c.y + 56],
    [c.x + 78, c.y - 12],
    [c.x - 78 - w, c.y - 12],
    [c.x - 78 - w, c.y - 70],
    [c.x + 78, c.y - 70],
    [c.x - 78 - w, c.y + 46],
    [c.x + 78, c.y + 46],
    [c.x - w / 2, c.y - 116],
    [c.x - w / 2, c.y + 90],
  ]);
  if (slot) {
    ctx.fillStyle = "rgba(4,16,30,0.9)";
    roundRect(ctx, slot.x, slot.y, w, 24, 7); ctx.fill();
    ctx.strokeStyle = "rgba(255,209,102,0.6)"; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = "#ffe9a8"; ctx.fillText(label, slot.x + w / 2, slot.y + 17);
  }
  ctx.restore();
}

function drawCallouts(ctx, state, toScreen) {
  ctx.save();
  ctx.textAlign = "center";
  for (const call of state.callouts) {
    const s = toScreen(call.x, call.y - (1 - call.life) * 46);
    ctx.globalAlpha = Math.min(1, call.life * 1.6);
    ctx.font = "900 30px Georgia, serif";
    ctx.lineWidth = 6; ctx.strokeStyle = "rgba(4,16,30,0.92)";
    ctx.strokeText(call.text, s.x, s.y);
    ctx.fillStyle = call.color || "#ffd166";
    ctx.fillText(call.text, s.x, s.y);
    if (call.sub) {
      ctx.font = "800 20px Georgia, serif";
      ctx.lineWidth = 5; ctx.strokeText(call.sub, s.x, s.y + 26);
      ctx.fillStyle = "#fff6da"; ctx.fillText(call.sub, s.x, s.y + 26);
    }
  }
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
