// renderer.js — the chart come alive: ink-teal space, warm nebula wash,
// procedural planet surfaces (bands, craters, continents, lava veins, crystal
// facets, a ring), the Ember Moth silhouette with thrust flame and drift
// trail, priced route lines, scan rings and discovery bursts.

import { PLANETS, ASTEROIDS, WINDS, GATE, HOME, TRAITS, tierLabel } from "./planets.js";
import { routeFuelCost, routeSolsCost } from "./fuel.js";
import { SECTORS, sectorOpen, unlockHint } from "./sectors.js";
import { routeOptions } from "./routes.js";

export const VIEW = { w: 1280, h: 800, left: 216, right: 256, top: 106, bottom: 54 };
export function playRect() {
  return { x: VIEW.left, y: VIEW.top, w: VIEW.w - VIEW.left - VIEW.right, h: VIEW.h - VIEW.top - VIEW.bottom };
}

function seeded(seed) {
  let s = seed * 1103515245 + 12345;
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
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

const STARS = (() => {
  const rand = seeded(20261204);
  return Array.from({ length: 340 }, () => ({
    x: rand() * 2700, y: rand() * 1750, r: 0.7 + rand() * 1.9,
    warm: rand() > 0.72, tw: rand() * Math.PI * 2,
  }));
})();

export function drawWorld(ctx, state, time) {
  const rect = playRect();
  const cam = state.camera;
  ctx.save();
  ctx.beginPath(); ctx.rect(rect.x, rect.y, rect.w, rect.h); ctx.clip();
  const grad = ctx.createLinearGradient(rect.x, rect.y, rect.x + rect.w, rect.y + rect.h);
  grad.addColorStop(0, "#0a2230"); grad.addColorStop(0.55, "#0d2b33"); grad.addColorStop(1, "#12262b");
  ctx.fillStyle = grad; ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  drawNebula(ctx, rect, cam);
  drawStars(ctx, rect, cam, time);
  const toScreen = (x, y) => ({ x: rect.x + rect.w / 2 + (x - cam.x), y: rect.y + rect.h / 2 + (y - cam.y) });
  drawWinds(ctx, toScreen, time);
  drawSectors(ctx, state, toScreen, rect);
  drawAsteroids(ctx, toScreen);
  drawRoute(ctx, state, toScreen);
  drawGate(ctx, state, toScreen, time);
  drawHome(ctx, toScreen, time);
  for (const planet of PLANETS) drawPlanet(ctx, state, planet, toScreen, time);
  drawScanRing(ctx, state, toScreen);
  drawParticles(ctx, state, toScreen);
  drawShip(ctx, state, toScreen, time);
  drawCallouts(ctx, state, toScreen);
  ctx.restore();
  ctx.strokeStyle = "rgba(255,209,102,0.35)"; ctx.lineWidth = 2;
  ctx.strokeRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2);
}

function drawNebula(ctx, rect, cam) {
  const blobs = [
    { x: 700, y: 500, r: 420, c: "rgba(38,120,110,0.20)" },
    { x: 1700, y: 1100, r: 520, c: "rgba(190,110,50,0.13)" },
    { x: 2300, y: 450, r: 460, c: "rgba(46,140,150,0.16)" },
    { x: 1100, y: 1400, r: 380, c: "rgba(150,80,60,0.10)" },
  ];
  for (const b of blobs) {
    const sx = rect.x + rect.w / 2 + (b.x - cam.x) * 0.55;
    const sy = rect.y + rect.h / 2 + (b.y - cam.y) * 0.55;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, b.r);
    g.addColorStop(0, b.c); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(sx - b.r, sy - b.r, b.r * 2, b.r * 2);
  }
}

function drawStars(ctx, rect, cam, time) {
  for (const star of STARS) {
    const sx = rect.x + ((star.x - cam.x * 0.7) % rect.w + rect.w) % rect.w;
    const sy = rect.y + ((star.y - cam.y * 0.7) % rect.h + rect.h) % rect.h;
    const alpha = 0.45 + 0.4 * Math.sin(time * 2 + star.tw);
    ctx.fillStyle = star.warm ? `rgba(255,214,150,${alpha})` : `rgba(210,240,245,${alpha})`;
    ctx.beginPath(); ctx.arc(sx, sy, star.r, 0, Math.PI * 2); ctx.fill();
  }
}

function drawSectors(ctx, state, toScreen, rect) {
  ctx.save();
  for (const sector of SECTORS) {
    const a = toScreen(sector.x0, 0), b = toScreen(sector.x1, 0);
    const x0 = Math.max(rect.x, a.x), x1 = Math.min(rect.x + rect.w, b.x);
    if (x1 <= x0) continue;
    const open = sectorOpen(state.sectors, sector);
    if (!open) {
      ctx.fillStyle = "rgba(20,16,8,0.42)";
      ctx.fillRect(x0, rect.y, x1 - x0, rect.h);
      ctx.strokeStyle = "rgba(255,179,64,0.28)"; ctx.lineWidth = 2;
      for (let hx = x0 - rect.h; hx < x1; hx += 74) {
        ctx.beginPath(); ctx.moveTo(hx, rect.y + rect.h); ctx.lineTo(hx + rect.h, rect.y); ctx.stroke();
      }
      ctx.strokeStyle = "#ffb340"; ctx.lineWidth = 4; ctx.setLineDash([12, 8]);
      ctx.beginPath(); ctx.moveTo(a.x, rect.y); ctx.lineTo(a.x, rect.y + rect.h); ctx.stroke();
      ctx.setLineDash([]);
    }
    // sector economics label, pinned inside the visible slice
    ctx.font = "900 15px Georgia, serif";
    const headW = ctx.measureText(open ? `${sector.name} — ${sector.tag}` : `🔒 ${sector.name} LOCKED`).width;
    if (x1 - x0 < headW + 16) continue;
    const lx = Math.max(x0 + headW / 2 + 8, Math.min(x1 - headW / 2 - 8, (x0 + x1) / 2));
    ctx.textAlign = "center";
    ctx.lineWidth = 5; ctx.strokeStyle = "rgba(8,22,29,0.9)";
    const head = open ? `${sector.name} — ${sector.tag}` : `🔒 ${sector.name} LOCKED`;
    ctx.strokeText(head, lx, rect.y + rect.h - 30);
    ctx.fillStyle = open ? sector.color : "#ffb340";
    ctx.fillText(head, lx, rect.y + rect.h - 30);
    if (!open) {
      ctx.font = "800 14.5px Georgia, serif";
      ctx.strokeText(unlockHint(sector), lx, rect.y + rect.h - 13);
      ctx.fillStyle = "#fff6da";
      ctx.fillText(unlockHint(sector), lx, rect.y + rect.h - 13);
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
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(159,216,255,0.75)";
    ctx.font = "700 13px Georgia, serif"; ctx.textAlign = "center";
    ctx.fillText(w.label, (a.x + b.x) / 2, a.y - 10);
    ctx.setLineDash([14, 18]);
  }
  ctx.restore();
}

function drawAsteroids(ctx, toScreen) {
  for (const field of ASTEROIDS) {
    const c = toScreen(field.x, field.y);
    ctx.save();
    ctx.strokeStyle = "rgba(255,122,89,0.35)"; ctx.setLineDash([6, 8]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(c.x, c.y, field.r, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    const rand = seeded(field.seed * 977);
    for (let i = 0; i < 26; i++) {
      const a = rand() * Math.PI * 2, d = rand() * field.r * 0.92;
      const x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d;
      const r = 4 + rand() * 10;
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
    ctx.fillStyle = "rgba(255,160,120,0.9)";
    ctx.font = "700 12px Georgia, serif"; ctx.textAlign = "center";
    ctx.fillText("ASTEROID FIELD — SLOW OR SCRAPE", c.x, c.y - field.r - 8);
    ctx.restore();
  }
}

function drawRoute(ctx, state, toScreen) {
  const target = state.waypoint || (state.suggestion && state.suggestion.planet);
  if (!target || state.mode !== "play") return;
  const a = toScreen(state.ship.x, state.ship.y);
  const b = toScreen(target.x, target.y);
  const opts = routeOptions(state.ship, target, state.res);
  const afford = opts[state.res.sailMode].afford;
  ctx.save();
  // drift lane: a slow sky curve under the fast straight burn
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
  const mx = a.x + (b.x - a.x) * 0.34 - 56, my = a.y + (b.y - a.y) * 0.34;
  const fast = `⚡FAST  FUEL ${opts.fast.fuel} · ${opts.fast.sols} SOLS`;
  const drift = `DRIFT  FUEL ${opts.drift.fuel} · ${opts.drift.sols} SOLS`;
  ctx.font = "900 16.5px Georgia, serif";
  const w = Math.max(ctx.measureText(fast).width, ctx.measureText(drift).width) + 30;
  ctx.fillStyle = "rgba(8,22,29,0.94)";
  roundRect(ctx, mx - w / 2, my - 62, w, 56, 10); ctx.fill();
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = state.res.sailMode === "fast" ? "#ffb340" : "#8fb6c4";
  ctx.fillText(fast, mx, my - 36);
  ctx.fillStyle = state.res.sailMode === "drift" ? "#9fd8ff" : "#8fb6c4";
  ctx.fillText(drift, mx, my - 13);
  ctx.restore();
}

function drawGate(ctx, state, toScreen, time) {
  const c = toScreen(GATE.x, GATE.y);
  const ready = state.res.charts >= state.res.chartsNeeded;
  ctx.save();
  const pulse = 1 + Math.sin(time * 2.4) * 0.05;
  ctx.strokeStyle = ready ? "#ffd166" : "rgba(255,209,102,0.55)";
  ctx.lineWidth = ready ? 7 : 4;
  ctx.beginPath(); ctx.arc(c.x, c.y, GATE.r * pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "rgba(255,240,200,0.8)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(c.x, c.y, GATE.r * 0.72 * pulse, 0, Math.PI * 2); ctx.stroke();
  const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, GATE.r);
  g.addColorStop(0, ready ? "rgba(255,220,140,0.5)" : "rgba(255,220,140,0.16)");
  g.addColorStop(1, "rgba(255,220,140,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, GATE.r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffe9a8"; ctx.font = "800 19px Georgia, serif"; ctx.textAlign = "center";
  ctx.fillText("LANTERN GATE", c.x, c.y - GATE.r - 16);
  ctx.font = "700 14px Georgia, serif";
  ctx.fillStyle = ready ? "#ffd166" : "#cfe8ef";
  ctx.fillText(ready ? "OPEN — FLY THROUGH" : `NEEDS ${state.res.chartsNeeded} CHARTS (${state.res.charts}/${state.res.chartsNeeded})`, c.x, c.y + GATE.r + 24);
  ctx.restore();
}

function drawHome(ctx, toScreen, time) {
  const c = toScreen(HOME.x, HOME.y);
  ctx.save();
  ctx.strokeStyle = "#f2c14e"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(c.x, c.y, 40, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = "#8a6420"; ctx.beginPath(); ctx.arc(c.x, c.y, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff6da"; ctx.font = "800 15px Georgia, serif"; ctx.textAlign = "center";
  ctx.fillText("PORT", c.x, c.y - 2); ctx.fillText("SAFFRON", c.x, c.y + 16);
  ctx.fillStyle = "#ffe9a8"; ctx.font = "700 13px Georgia, serif";
  ctx.fillText("dock: fuel + refit", c.x, c.y + 62);
  ctx.restore();
}

export function drawPlanet(ctx, state, planet, toScreen, time) {
  const c = toScreen(planet.x, planet.y);
  const rect = playRect();
  if (c.x < rect.x - 180 || c.x > rect.x + rect.w + 180 || c.y < rect.y - 180 || c.y > rect.y + rect.h + 180) return;
  const charted = state.charted.has(planet.id);
  const known = state.known.has(planet.id);
  ctx.save();
  // atmosphere
  const glow = ctx.createRadialGradient(c.x, c.y, planet.r * 0.7, c.x, c.y, planet.r * 1.55);
  glow.addColorStop(0, hexA(planet.c1, 0.34)); glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(c.x, c.y, planet.r * 1.55, 0, Math.PI * 2); ctx.fill();
  if (planet.kind === "ringed") drawRing(ctx, c, planet, false);
  // body
  const body = ctx.createRadialGradient(c.x - planet.r * 0.4, c.y - planet.r * 0.45, planet.r * 0.15, c.x, c.y, planet.r);
  body.addColorStop(0, planet.c3); body.addColorStop(0.45, planet.c1); body.addColorStop(1, planet.c2);
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(c.x, c.y, planet.r, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(c.x, c.y, planet.r, 0, Math.PI * 2); ctx.clip();
  drawSurface(ctx, planet, c, time);
  // terminator shade
  const shade = ctx.createLinearGradient(c.x - planet.r, c.y, c.x + planet.r, c.y);
  shade.addColorStop(0.55, "rgba(0,0,0,0)"); shade.addColorStop(1, "rgba(4,14,20,0.52)");
  ctx.fillStyle = shade; ctx.fillRect(c.x - planet.r, c.y - planet.r, planet.r * 2, planet.r * 2);
  ctx.restore();
  ctx.strokeStyle = charted ? "#ffd166" : "rgba(255,246,218,0.75)";
  ctx.lineWidth = charted ? 4 : 2.5;
  ctx.beginPath(); ctx.arc(c.x, c.y, planet.r, 0, Math.PI * 2); ctx.stroke();
  if (planet.kind === "ringed") drawRing(ctx, c, planet, true);
  if (planet.station) drawStationArms(ctx, c, planet, time);
  // compact one-line pill: name + state, never an empty plate
  const trait = TRAITS[planet.trait];
  const stateLine = charted ? "CHARTED ✓" : known ? trait.label : `${tierLabel(planet.tier)} · ${planet.science} sci · ?`;
  const label = `${planet.name.toUpperCase()} · ${stateLine}`;
  ctx.font = "900 15.5px Georgia, serif";
  const w = ctx.measureText(label).width + 24;
  const lx = Math.max(rect.x + 6, Math.min(rect.x + rect.w - w - 6, c.x - w / 2));
  const ly = Math.min(rect.y + rect.h - 36, c.y + planet.r + 12);
  ctx.fillStyle = "rgba(8,22,29,0.9)";
  roundRect(ctx, lx, ly, w, 28, 14); ctx.fill();
  ctx.strokeStyle = charted ? "#ffd166" : known ? trait.color : "rgba(207,232,239,0.55)";
  ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = charted ? "#ffd166" : "#fff6da";
  ctx.fillText(label, lx + w / 2, ly + 20);
  // tier pips
  for (let i = 0; i < planet.tier; i++) {
    ctx.fillStyle = "#ffb340";
    ctx.beginPath(); ctx.arc(c.x - (planet.tier - 1) * 9 + i * 18, c.y - planet.r - 14, 5.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawSurface(ctx, planet, c, time) {
  const rand = seeded(planet.seed * 331);
  const r = planet.r;
  if (planet.kind === "banded" || planet.kind === "ringed") {
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i % 2 ? hexA(planet.c2, 0.55) : hexA(planet.c3, 0.4);
      const y = c.y - r + (i / 7) * r * 2 + Math.sin(time * 0.4 + i) * 2;
      ctx.fillRect(c.x - r, y, r * 2, r * 0.2);
    }
    ctx.fillStyle = "rgba(255,110,70,0.75)";
    ctx.beginPath(); ctx.ellipse(c.x + r * 0.3, c.y + r * 0.25, r * 0.3, r * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  } else if (planet.kind === "crater" || planet.kind === "ice") {
    for (let i = 0; i < 16; i++) {
      const x = c.x + (rand() - 0.5) * r * 1.7, y = c.y + (rand() - 0.5) * r * 1.7;
      const cr = 4 + rand() * r * 0.24;
      ctx.strokeStyle = hexA(planet.c2, 0.8); ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x, y, cr, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = hexA(planet.c3, 0.35);
      ctx.beginPath(); ctx.arc(x - cr * 0.25, y - cr * 0.25, cr * 0.6, 0, Math.PI * 2); ctx.fill();
    }
  } else if (planet.kind === "lava") {
    ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3.5; ctx.lineCap = "round";
    for (let i = 0; i < 9; i++) {
      let x = c.x + (rand() - 0.5) * r * 1.6, y = c.y + (rand() - 0.5) * r * 1.6;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (rand() - 0.5) * r * 0.7; y += (rand() - 0.5) * r * 0.7; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = "rgba(255,190,80,0.9)";
      ctx.beginPath(); ctx.arc(c.x + (rand() - 0.5) * r * 1.7, c.y + (rand() - 0.5) * r * 1.7, 2.5 + rand() * 4, 0, Math.PI * 2); ctx.fill();
    }
  } else if (planet.kind === "crystal") {
    for (let i = 0; i < 14; i++) {
      const x = c.x + (rand() - 0.5) * r * 1.6, y = c.y + (rand() - 0.5) * r * 1.6;
      const h = 12 + rand() * r * 0.5;
      ctx.fillStyle = i % 2 ? hexA(planet.c3, 0.85) : hexA(planet.c1, 0.9);
      ctx.beginPath();
      ctx.moveTo(x, y - h); ctx.lineTo(x + h * 0.32, y); ctx.lineTo(x - h * 0.32, y);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = hexA(planet.c2, 0.7); ctx.lineWidth = 1.5; ctx.stroke();
    }
  } else if (planet.kind === "station") {
    ctx.fillStyle = hexA(planet.c2, 0.85);
    ctx.fillRect(c.x - r * 0.7, c.y - 8, r * 1.4, 16);
    ctx.fillStyle = "#fff6da";
    for (let i = 0; i < 6; i++) ctx.fillRect(c.x - r * 0.6 + i * r * 0.22, c.y - 4, 7, 8);
  } else { // ocean / jungle continents
    for (let i = 0; i < 8; i++) {
      const x = c.x + (rand() - 0.5) * r * 1.55, y = c.y + (rand() - 0.5) * r * 1.55;
      ctx.fillStyle = hexA(planet.kind === "jungle" ? planet.c3 : "#7ac74f", 0.75);
      ctx.beginPath();
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        const rr = r * (0.14 + rand() * 0.2);
        const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.75;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = 3; ctx.lineCap = "round";
    for (let i = 0; i < 5; i++) {
      const y = c.y + (rand() - 0.5) * r * 1.6;
      ctx.beginPath(); ctx.moveTo(c.x - r * 0.8, y);
      ctx.quadraticCurveTo(c.x, y - 10 - rand() * 12, c.x + r * 0.8, y); ctx.stroke();
    }
  }
}

function drawRing(ctx, c, planet, front) {
  ctx.save();
  ctx.translate(c.x, c.y); ctx.rotate(-0.32); ctx.scale(1, 0.34);
  ctx.strokeStyle = front ? "rgba(255,233,168,0.95)" : "rgba(255,233,168,0.45)";
  ctx.lineWidth = planet.r * 0.16;
  ctx.beginPath();
  if (front) ctx.arc(0, 0, planet.r * 1.45, 0.15, Math.PI - 0.15);
  else ctx.arc(0, 0, planet.r * 1.45, Math.PI + 0.15, Math.PI * 2 - 0.15);
  ctx.stroke();
  ctx.strokeStyle = front ? "rgba(122,224,195,0.8)" : "rgba(122,224,195,0.35)";
  ctx.lineWidth = planet.r * 0.07;
  ctx.beginPath();
  if (front) ctx.arc(0, 0, planet.r * 1.68, 0.15, Math.PI - 0.15);
  else ctx.arc(0, 0, planet.r * 1.68, Math.PI + 0.15, Math.PI * 2 - 0.15);
  ctx.stroke();
  ctx.restore();
}

function drawStationArms(ctx, c, planet, time) {
  ctx.save();
  ctx.translate(c.x, c.y); ctx.rotate(Math.sin(time * 0.5) * 0.12);
  ctx.strokeStyle = "#f2c14e"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-planet.r * 1.5, 0); ctx.lineTo(planet.r * 1.5, 0); ctx.stroke();
  ctx.fillStyle = "#2e9db8";
  ctx.fillRect(-planet.r * 1.55, -13, 30, 26);
  ctx.fillRect(planet.r * 1.55 - 30, -13, 30, 26);
  ctx.restore();
}

function drawScanRing(ctx, state, toScreen) {
  const ship = toScreen(state.ship.x, state.ship.y);
  ctx.save();
  if (state.scanner.active) {
    ctx.strokeStyle = "rgba(122,224,195,0.95)"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(ship.x, ship.y, state.scanner.ring, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(122,224,195,0.4)"; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(ship.x, ship.y, Math.max(0, state.scanner.ring - 16), 0, Math.PI * 2); ctx.stroke();
  }
  for (const pulse of state.scanner.pulses) {
    const c = toScreen(pulse.x, pulse.y);
    ctx.strokeStyle = pulse.color; ctx.globalAlpha = Math.max(0, pulse.life);
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(c.x, c.y, pulse.r + (1 - pulse.life) * 90, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawParticles(ctx, state, toScreen) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const p of state.particles) {
    const s = toScreen(p.x, p.y);
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(s.x, s.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawShip(ctx, state, toScreen, time) {
  const ship = state.ship;
  // drift trail
  ctx.save();
  for (const t of ship.trail) {
    const s = toScreen(t.x, t.y);
    ctx.globalAlpha = Math.max(0, t.life) * 0.4;
    ctx.fillStyle = "#9fd8ff";
    ctx.beginPath(); ctx.arc(s.x, s.y, 5 * t.life + 1, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const c = toScreen(ship.x, ship.y);
  // ground ring so the ship reads at thumbnail size
  ctx.strokeStyle = "rgba(255,209,102,0.9)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(c.x, c.y + 24, 34, 10, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.translate(c.x, c.y);
  ctx.rotate(ship.angle);
  const S = 2.05; // chunky silhouette, readable shrunk
  ctx.scale(S, S);
  if (ship.thrusting) {
    const flame = (ship.boosting ? 46 : 32) + Math.sin(time * 42) * 7;
    const fg = ctx.createLinearGradient(-16, 0, -16 - flame, 0);
    fg.addColorStop(0, "#fff3c4"); fg.addColorStop(0.4, "#ffb340"); fg.addColorStop(1, "rgba(255,90,40,0)");
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-15, -7); ctx.lineTo(-16 - flame, 0); ctx.lineTo(-15, 7);
    ctx.closePath(); ctx.fill();
  }
  if (ship.braking) {
    ctx.strokeStyle = "rgba(159,216,255,0.9)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(4, 0, 26, -0.9, 0.9); ctx.stroke();
  }
  // hull: a moth-winged survey brig, amber sail, teal keel
  ctx.fillStyle = "#f2c14e";
  ctx.beginPath();
  ctx.moveTo(26, 0); ctx.lineTo(6, -8); ctx.lineTo(-14, -22); ctx.lineTo(-10, -6);
  ctx.lineTo(-18, 0); ctx.lineTo(-10, 6); ctx.lineTo(-14, 22); ctx.lineTo(6, 8);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#5c3d08"; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.fillStyle = "#17586e";
  ctx.beginPath();
  ctx.moveTo(26, 0); ctx.lineTo(4, -6); ctx.lineTo(-16, 0); ctx.lineTo(4, 6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#fff6da";
  ctx.beginPath(); ctx.arc(10, 0, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#5c3d08"; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = "#ff7a59";
  ctx.beginPath(); ctx.arc(-13, -17, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(-13, 17, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // name tag
  ctx.save();
  ctx.font = "800 14px Georgia, serif"; ctx.textAlign = "center";
  ctx.fillStyle = "rgba(8,22,29,0.85)";
  const label = "EMBER MOTH";
  const w = ctx.measureText(label).width + 18;
  roundRect(ctx, c.x - w / 2, c.y - 58, w, 24, 7); ctx.fill();
  ctx.fillStyle = "#ffe9a8"; ctx.fillText(label, c.x, c.y - 41);
  ctx.restore();
}

function drawCallouts(ctx, state, toScreen) {
  ctx.save();
  ctx.textAlign = "center";
  for (const call of state.callouts) {
    const s = toScreen(call.x, call.y - (1 - call.life) * 46);
    ctx.globalAlpha = Math.min(1, call.life * 1.6);
    ctx.font = "900 30px Georgia, serif";
    ctx.lineWidth = 6; ctx.strokeStyle = "rgba(8,22,29,0.9)";
    ctx.strokeText(call.text, s.x, s.y);
    ctx.fillStyle = call.color || "#ffd166";
    ctx.fillText(call.text, s.x, s.y);
    if (call.sub) {
      ctx.font = "800 17px Georgia, serif";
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

export function hexA(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}
