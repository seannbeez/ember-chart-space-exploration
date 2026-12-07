// renderer.js — the chart come alive: ink-teal space, warm nebula wash,
// procedural planet surfaces (bands, craters, continents, lava veins, crystal
// facets, a ring), the Ember Moth silhouette with thrust flame and drift
// trail, priced route lines, scan rings and discovery bursts. Z toggles a
// chart zoom (0.6x) so five whole worlds fit the table at once; a label
// placer reserves banner, footer, popup, ship and planet bodies, then gives
// every label the first candidate slot that overlaps nothing.

import { PLANETS, ASTEROIDS, WINDS, GATE, HOME, TRAITS } from "./planets.js";
import { routeFuelCost, routeSolsCost } from "./fuel.js";
import { SECTORS, sectorOpen, unlockHint } from "./sectors.js";
import { routeOptions } from "./routes.js";

export const VIEW = { w: 1280, h: 800, left: 260, right: 300, top: 118, bottom: 72 };
export const CHART_ZOOM = 0.6;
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

// Label placer: reserved boxes (banner strip, catalogue footer, discovery
// toast, ship, planet bodies) are never overlapped; each label takes the
// first candidate slot that fits inside the play field clear of every box.
function makePlacer(rect, state) {
  const boxes = [
    { x: rect.x, y: rect.y, w: rect.w, h: 58 },
    { x: rect.x, y: rect.y + rect.h - 50, w: 600, h: 50 },
  ];
  if (state.popup && state.mode === "play") {
    boxes.push({ x: rect.x + 8, y: rect.y + rect.h - 168, w: 442, h: 122 });
  }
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
  const grad = ctx.createLinearGradient(rect.x, rect.y, rect.x + rect.w, rect.y + rect.h);
  grad.addColorStop(0, "#0a2230"); grad.addColorStop(0.55, "#0d2b33"); grad.addColorStop(1, "#12262b");
  ctx.fillStyle = grad; ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  drawNebula(ctx, rect, cam);
  drawStars(ctx, rect, cam, time);
  const toScreen = (x, y) => ({
    x: rect.x + rect.w / 2 + (x - cam.x) * zoom,
    y: rect.y + rect.h / 2 + (y - cam.y) * zoom,
  });
  const placer = makePlacer(rect, state);
  const visible = PLANETS.map((planet) => ({ planet, c: toScreen(planet.x, planet.y), r: planet.r * zoom }))
    .filter(({ c }) => c.x > rect.x - 220 && c.x < rect.x + rect.w + 220 &&
      c.y > rect.y - 220 && c.y < rect.y + rect.h + 220);
  for (const { planet, c, r } of visible) {
    const halfW = planet.kind === "ringed" ? r * 1.72 : planet.station ? r * 1.6 : r;
    placer.reserve({ x: c.x - halfW, y: c.y - r, w: halfW * 2, h: r * 2 });
  }
  const shipC = toScreen(state.ship.x, state.ship.y);
  placer.reserve({ x: shipC.x - 66, y: shipC.y - 42, w: 132, h: 84 });
  drawWinds(ctx, toScreen, time);
  drawSectors(ctx, state, toScreen, rect);
  drawAsteroids(ctx, toScreen, zoom);
  drawRoute(ctx, state, toScreen, placer);
  drawGate(ctx, state, toScreen, time, zoom, placer);
  drawHome(ctx, toScreen, time, zoom, placer);
  for (const { planet, c, r } of visible) drawPlanetBody(ctx, state, planet, c, r, time);
  drawScanRing(ctx, state, toScreen, zoom);
  drawParticles(ctx, state, toScreen);
  drawShip(ctx, state, toScreen, time);
  drawPlanetLabels(ctx, state, visible, placer);
  drawFieldLabels(ctx, toScreen, zoom, placer);
  drawShipLabel(ctx, state, toScreen, placer);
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
    ctx.font = "900 20px Georgia, serif";
    const headW = ctx.measureText(open ? `${sector.name} — ${sector.tag}` : `🔒 ${sector.name} LOCKED`).width;
    if (x1 - x0 < headW + 16) continue;
    const lx = Math.max(x0 + headW / 2 + 8, Math.min(x1 - headW / 2 - 8, (x0 + x1) / 2));
    ctx.textAlign = "center";
    ctx.lineWidth = 5; ctx.strokeStyle = "rgba(8,22,29,0.9)";
    if (open) continue;
    const head = `🔒 ${sector.name} LOCKED`;
    ctx.strokeText(head, lx, rect.y + rect.h - 62);
    ctx.fillStyle = open ? sector.color : "#ffb340";
    ctx.fillText(head, lx, rect.y + rect.h - 62);
    if (!open) {
      ctx.font = "800 20px Georgia, serif";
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
  }
  ctx.restore();
}

// Wind and asteroid labels go last among chart labels: planet pills win
// their slots first, field labels take whatever clear space remains.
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
      ctx.lineWidth = 5; ctx.strokeStyle = "rgba(8,22,29,0.9)";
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
      ctx.lineWidth = 5; ctx.strokeStyle = "rgba(8,22,29,0.9)";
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
  const fast = `⚡FAST ${opts.fast.fuel} fuel · ${opts.fast.sols} sols`;
  const drift = `DRIFT ${opts.drift.fuel} fuel · ${opts.drift.sols} sols`;
  ctx.font = "900 20px Georgia, serif";
  const w = Math.max(ctx.measureText(fast).width, ctx.measureText(drift).width) + 30;
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.max(1, Math.hypot(dx, dy));
  const px = -dy / len, py = dx / len;
  const slot = placer.place(w, 56, [
    [mx + px * 92 - w / 2, my + py * 92 - 28],
    [mx - px * 92 - w / 2, my - py * 92 - 28],
    [mx - w / 2 - 185, my + 138],
    [mx - w / 2 + 185, my + 138],
    [mx + px * 140 - w / 2, my + py * 140 - 28],
    [mx - px * 140 - w / 2, my - py * 140 - 28],
    [mx + px * 185 - w / 2, my + py * 185 - 28],
    [mx - px * 185 - w / 2, my - py * 185 - 28],
    [a.x - w / 2, a.y + 64],
    [b.x - w / 2, b.y + 64],
  ]) || { x: mx - w / 2, y: my + 40 };
  placer.reserve({ x: slot.x, y: slot.y, w, h: 56 });
  ctx.fillStyle = "rgba(8,22,29,0.94)";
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
  const pulse = 1 + Math.sin(time * 2.4) * 0.05;
  ctx.strokeStyle = ready ? "#ffd166" : "rgba(255,209,102,0.55)";
  ctx.lineWidth = ready ? 7 : 4;
  ctx.beginPath(); ctx.arc(c.x, c.y, gr * pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "rgba(255,240,200,0.8)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(c.x, c.y, gr * 0.72 * pulse, 0, Math.PI * 2); ctx.stroke();
  const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, gr);
  g.addColorStop(0, ready ? "rgba(255,220,140,0.5)" : "rgba(255,220,140,0.16)");
  g.addColorStop(1, "rgba(255,220,140,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, gr, 0, Math.PI * 2); ctx.fill();
  const sub = ready ? "OPEN — FLY THROUGH"
    : `NEEDS ${state.res.chartsNeeded} CHARTS (${state.res.charts}/${state.res.chartsNeeded})`;
  ctx.font = "800 20px Georgia, serif";
  const lw = Math.max(ctx.measureText("LANTERN GATE").width, ctx.measureText(sub).width) + 16;
  const slot = placer.place(lw, 52, [
    [c.x - lw / 2, c.y - gr - 60],
    [c.x - lw / 2, c.y + gr + 8],
  ]);
  if (slot) {
    ctx.textAlign = "center";
    ctx.lineWidth = 5; ctx.strokeStyle = "rgba(8,22,29,0.9)";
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
    ctx.lineWidth = 5; ctx.strokeStyle = "rgba(8,22,29,0.9)";
    ctx.strokeText("PORT SAFFRON · dock", slot.x + lw / 2, slot.y + 20);
    ctx.fillStyle = "#ffe9a8";
    ctx.fillText("PORT SAFFRON · dock", slot.x + lw / 2, slot.y + 20);
  }
  ctx.restore();
}

function drawPlanetBody(ctx, state, planet, c, r, time) {
  const charted = state.charted.has(planet.id);
  ctx.save();
  // atmosphere
  const glow = ctx.createRadialGradient(c.x, c.y, r * 0.7, c.x, c.y, r * 1.55);
  glow.addColorStop(0, hexA(planet.c1, 0.34)); glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(c.x, c.y, r * 1.55, 0, Math.PI * 2); ctx.fill();
  if (planet.kind === "ringed") drawRing(ctx, c, planet, false, r);
  // body
  const body = ctx.createRadialGradient(c.x - r * 0.4, c.y - r * 0.45, r * 0.15, c.x, c.y, r);
  body.addColorStop(0, planet.c3); body.addColorStop(0.45, planet.c1); body.addColorStop(1, planet.c2);
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.clip();
  drawSurface(ctx, planet, c, time, r);
  // terminator shade
  const shade = ctx.createLinearGradient(c.x - r, c.y, c.x + r, c.y);
  shade.addColorStop(0.55, "rgba(0,0,0,0)"); shade.addColorStop(1, "rgba(4,14,20,0.52)");
  ctx.fillStyle = shade; ctx.fillRect(c.x - r, c.y - r, r * 2, r * 2);
  ctx.restore();
  ctx.strokeStyle = charted ? "#ffd166" : "rgba(255,246,218,0.75)";
  ctx.lineWidth = charted ? 4 : 2.5;
  ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.stroke();
  if (planet.kind === "ringed") drawRing(ctx, c, planet, true, r);
  if (planet.station) drawStationArms(ctx, c, planet, time, r);
  // tier pips ride inside the top limb, clear of every label slot
  for (let i = 0; i < planet.tier; i++) {
    ctx.fillStyle = "rgba(255,179,64,0.9)";
    ctx.beginPath();
    ctx.arc(c.x - (planet.tier - 1) * 8 + i * 16, c.y - r + 11, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Planet name pills, target first, each in the first slot (below, above,
// right, left, then diagonals) that overlaps no reserved box or earlier pill.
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
    ctx.fillStyle = "rgba(8,22,29,0.92)";
    roundRect(ctx, slot.x, slot.y, w, 28, 14); ctx.fill();
    ctx.strokeStyle = charted ? "#ffd166" : known ? trait.color : "rgba(207,232,239,0.55)";
    ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillStyle = charted ? "#ffd166" : "#fff6da";
    ctx.fillText(label, slot.x + w / 2, slot.y + 20);
  }
  ctx.restore();
}

function drawSurface(ctx, planet, c, time, r) {
  const rand = seeded(planet.seed * 331);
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

function drawRing(ctx, c, planet, front, r) {
  ctx.save();
  ctx.translate(c.x, c.y); ctx.rotate(-0.32); ctx.scale(1, 0.34);
  ctx.strokeStyle = front ? "rgba(255,233,168,0.95)" : "rgba(255,233,168,0.45)";
  ctx.lineWidth = r * 0.16;
  ctx.beginPath();
  if (front) ctx.arc(0, 0, r * 1.45, 0.15, Math.PI - 0.15);
  else ctx.arc(0, 0, r * 1.45, Math.PI + 0.15, Math.PI * 2 - 0.15);
  ctx.stroke();
  ctx.strokeStyle = front ? "rgba(122,224,195,0.8)" : "rgba(122,224,195,0.35)";
  ctx.lineWidth = r * 0.07;
  ctx.beginPath();
  if (front) ctx.arc(0, 0, r * 1.68, 0.15, Math.PI - 0.15);
  else ctx.arc(0, 0, r * 1.68, Math.PI + 0.15, Math.PI * 2 - 0.15);
  ctx.stroke();
  ctx.restore();
}

function drawStationArms(ctx, c, planet, time, r) {
  ctx.save();
  ctx.translate(c.x, c.y); ctx.rotate(Math.sin(time * 0.5) * 0.12);
  ctx.strokeStyle = "#f2c14e"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-r * 1.5, 0); ctx.lineTo(r * 1.5, 0); ctx.stroke();
  ctx.fillStyle = "#2e9db8";
  ctx.fillRect(-r * 1.55, -r * 0.3, r * 0.68, r * 0.6);
  ctx.fillRect(r * 1.55 - r * 0.68, -r * 0.3, r * 0.68, r * 0.6);
  ctx.restore();
}

function drawScanRing(ctx, state, toScreen, zoom) {
  const ship = toScreen(state.ship.x, state.ship.y);
  ctx.save();
  if (state.scanner.active) {
    ctx.strokeStyle = "rgba(122,224,195,0.95)"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(ship.x, ship.y, state.scanner.ring * zoom, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(122,224,195,0.4)"; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(ship.x, ship.y, Math.max(0, state.scanner.ring * zoom - 16), 0, Math.PI * 2); ctx.stroke();
  }
  for (const pulse of state.scanner.pulses) {
    const c = toScreen(pulse.x, pulse.y);
    ctx.strokeStyle = pulse.color; ctx.globalAlpha = Math.max(0, pulse.life);
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(c.x, c.y, (pulse.r + (1 - pulse.life) * 90) * zoom, 0, Math.PI * 2); ctx.stroke();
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
}

// Ship name tag, placed after planet labels so the target world wins its
// slot first; diagonals give the tag somewhere to go on a crowded chart.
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
    ctx.fillStyle = "rgba(8,22,29,0.88)";
    roundRect(ctx, slot.x, slot.y, w, 24, 7); ctx.fill();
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
    ctx.lineWidth = 6; ctx.strokeStyle = "rgba(8,22,29,0.9)";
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

export function hexA(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}
