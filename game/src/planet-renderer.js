// planet-renderer.js — painted worlds in gold ink on night blue: one
// shared light, soft terminator, atmosphere bloom, seeded texture by kind.

export function hexA(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

export function seeded(seed) {
  let s = (seed * 1103515245 + 12345) % 4294967296;
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
}

// Layered additive glow: the bloom behind a discovery or a bright limb.
export function drawBloom(ctx, c, r, color, alpha) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const [scale, a] of [[2.6, 0.035], [1.9, 0.06], [1.35, 0.09], [1.02, 0.12]]) {
    const g = ctx.createRadialGradient(c.x, c.y, r * 0.4, c.x, c.y, r * scale);
    g.addColorStop(0, hexA(color, a * alpha));
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(c.x, c.y, r * scale, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawPaintedPlanet(ctx, planet, c, r, opts = {}) {
  const time = opts.time || 0;
  ctx.save();
  // atmosphere: two bloom layers, teal-gold against the night
  drawBloom(ctx, c, r, planet.c1, opts.bloom ? 0.8 : 0.45);
  const atmo = ctx.createRadialGradient(c.x, c.y, r * 0.82, c.x, c.y, r * 1.22);
  atmo.addColorStop(0, hexA(planet.c3, 0.20));
  atmo.addColorStop(0.7, hexA(planet.c1, 0.10));
  atmo.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = atmo;
  ctx.beginPath(); ctx.arc(c.x, c.y, r * 1.22, 0, Math.PI * 2); ctx.fill();
  if (planet.kind === "ringed") drawRing(ctx, c, false, r);
  // body lit from the upper left, same sun for every world on the chart
  const body = ctx.createRadialGradient(
    c.x - r * 0.52, c.y - r * 0.58, r * 0.08, c.x + r * 0.18, c.y + r * 0.22, r * 1.28);
  body.addColorStop(0, planet.c3);
  body.addColorStop(0.34, planet.c1);
  body.addColorStop(0.78, planet.c2);
  body.addColorStop(1, shadeOf(planet.c2));
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.clip();
  paintBrushwork(ctx, planet, c, r);
  drawSurfaceTexture(ctx, planet, c, r, time);
  // soft terminator sweeping to the lower right
  const term = ctx.createLinearGradient(c.x - r * 0.72, c.y - r * 0.72, c.x + r * 0.92, c.y + r * 0.92);
  term.addColorStop(0.42, "rgba(2,8,20,0)");
  term.addColorStop(0.72, "rgba(2,8,20,0.30)");
  term.addColorStop(1, "rgba(2,8,20,0.62)");
  ctx.fillStyle = term;
  ctx.fillRect(c.x - r, c.y - r, r * 2, r * 2);
  // specular kiss on the lit limb
  ctx.fillStyle = "rgba(255,246,218,0.18)";
  ctx.beginPath();
  ctx.ellipse(c.x - r * 0.46, c.y - r * 0.52, r * 0.24, r * 0.12, -0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // gold rim light on the sun side, ink outline all round
  ctx.strokeStyle = "rgba(255,209,102,0.85)";
  ctx.lineWidth = Math.max(2, r * 0.045);
  ctx.beginPath(); ctx.arc(c.x, c.y, r - 1, -3.35, -1.15); ctx.stroke();
  ctx.strokeStyle = opts.charted ? "#ffd166" : "rgba(255,246,218,0.72)";
  ctx.lineWidth = opts.charted ? 4 : 2.5;
  ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.stroke();
  if (planet.kind === "ringed") drawRing(ctx, c, true, r);
  if (planet.station) drawStationArms(ctx, c, time, r);
  if (planet.tier) {
    for (let i = 0; i < planet.tier; i++) {
      ctx.fillStyle = "rgba(255,179,64,0.95)";
      ctx.beginPath();
      ctx.arc(c.x - (planet.tier - 1) * 8 + i * 16, c.y - r + 11, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function shadeOf(hex) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.round(v * 0.45);
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

// Seeded painterly blotches under the kind texture, so no limb is flat.
function paintBrushwork(ctx, planet, c, r) {
  const rand = seeded(planet.seed * 7717);
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * r * 0.92;
    const x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d;
    const w = r * (0.12 + rand() * 0.26), h = w * (0.28 + rand() * 0.26);
    ctx.fillStyle = i % 3 === 0 ? hexA(planet.c3, 0.07)
      : i % 3 === 1 ? hexA(planet.c2, 0.09) : hexA(planet.c1, 0.08);
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSurfaceTexture(ctx, planet, c, r, time) {
  const rand = seeded(planet.seed * 331);
  if (planet.kind === "banded" || planet.kind === "ringed") {
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = i % 2 ? hexA(planet.c2, 0.42) : hexA(planet.c3, 0.30);
      const y = c.y - r + (i / 9) * r * 2 + Math.sin(time * 0.4 + i * 1.7) * 2;
      ctx.beginPath();
      ctx.ellipse(c.x, y + r * 0.1, r * 1.02, r * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(255,110,70,0.8)";
    ctx.beginPath(); ctx.ellipse(c.x + r * 0.3, c.y + r * 0.25, r * 0.3, r * 0.16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(255,209,102,0.7)"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(c.x + r * 0.3, c.y + r * 0.25, r * 0.38, r * 0.21, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (planet.kind === "crater" || planet.kind === "ice") {
    for (let i = 0; i < 14; i++) {
      const x = c.x + (rand() - 0.5) * r * 1.7, y = c.y + (rand() - 0.5) * r * 1.7;
      const cr = 4 + rand() * r * 0.24;
      ctx.fillStyle = hexA(planet.c2, 0.35);
      ctx.beginPath(); ctx.arc(x, y, cr, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = hexA(planet.c2, 0.85); ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x, y, cr, Math.PI * 0.15, Math.PI * 1.25); ctx.stroke();
      ctx.strokeStyle = "rgba(255,246,218,0.75)";
      ctx.beginPath(); ctx.arc(x, y, cr, Math.PI * 1.15, Math.PI * 2.05); ctx.stroke();
      ctx.fillStyle = hexA(planet.c3, 0.22);
      ctx.beginPath(); ctx.arc(x - cr * 0.25, y - cr * 0.25, cr * 0.55, 0, Math.PI * 2); ctx.fill();
    }
  } else if (planet.kind === "lava") {
    ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3.5; ctx.lineCap = "round";
    ctx.shadowColor = "rgba(255,150,50,0.9)"; ctx.shadowBlur = 9;
    for (let i = 0; i < 9; i++) {
      let x = c.x + (rand() - 0.5) * r * 1.6, y = c.y + (rand() - 0.5) * r * 1.6;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (rand() - 0.5) * r * 0.7; y += (rand() - 0.5) * r * 0.7; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = "rgba(255,190,80,0.95)";
      ctx.beginPath(); ctx.arc(c.x + (rand() - 0.5) * r * 1.7, c.y + (rand() - 0.5) * r * 1.7, 2.5 + rand() * 4, 0, Math.PI * 2); ctx.fill();
    }
  } else if (planet.kind === "crystal") {
    for (let i = 0; i < 16; i++) {
      const x = c.x + (rand() - 0.5) * r * 1.6, y = c.y + (rand() - 0.5) * r * 1.6;
      const h = 12 + rand() * r * 0.5;
      ctx.fillStyle = i % 2 ? hexA(planet.c3, 0.9) : hexA(planet.c1, 0.92);
      ctx.beginPath();
      ctx.moveTo(x, y - h); ctx.lineTo(x + h * 0.32, y); ctx.lineTo(x - h * 0.32, y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      ctx.beginPath();
      ctx.moveTo(x, y - h); ctx.lineTo(x + h * 0.32, y); ctx.lineTo(x, y);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = hexA(planet.c2, 0.8); ctx.lineWidth = 1.5; ctx.stroke();
    }
  } else if (planet.kind === "station") {
    ctx.fillStyle = hexA(planet.c2, 0.9);
    ctx.fillRect(c.x - r * 0.7, c.y - 8, r * 1.4, 16);
    ctx.fillStyle = "#fff6da";
    for (let i = 0; i < 6; i++) ctx.fillRect(c.x - r * 0.6 + i * r * 0.22, c.y - 4, 7, 8);
    ctx.strokeStyle = "rgba(255,209,102,0.8)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(c.x, c.y, r * 0.62, 0, Math.PI * 2); ctx.stroke();
  } else { // ocean / jungle continents with painted coasts and cloud swirls
    for (let i = 0; i < 9; i++) {
      const x = c.x + (rand() - 0.5) * r * 1.55, y = c.y + (rand() - 0.5) * r * 1.55;
      ctx.fillStyle = hexA(planet.kind === "jungle" ? planet.c3 : "#7ac74f", 0.78);
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const rr = r * (0.14 + rand() * 0.2);
        const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.75;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(255,209,102,0.45)"; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255,255,255,0.6)"; ctx.lineWidth = 3.5; ctx.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      const y = c.y + (rand() - 0.5) * r * 1.6;
      ctx.beginPath(); ctx.moveTo(c.x - r * 0.8, y);
      ctx.quadraticCurveTo(c.x, y - 12 - rand() * 14, c.x + r * 0.8, y); ctx.stroke();
    }
  }
}

function drawRing(ctx, c, front, r) {
  ctx.save();
  ctx.translate(c.x, c.y); ctx.rotate(-0.32); ctx.scale(1, 0.34);
  const bands = [
    [1.30, 0.10, "rgba(255,233,168,"],
    [1.45, 0.17, "rgba(255,209,102,"],
    [1.66, 0.08, "rgba(122,224,195,"],
  ];
  for (const [rad, w, col] of bands) {
    ctx.strokeStyle = col + (front ? "0.95)" : "0.42)");
    ctx.lineWidth = r * w;
    ctx.beginPath();
    if (front) ctx.arc(0, 0, r * rad, 0.12, Math.PI - 0.12);
    else ctx.arc(0, 0, r * rad, Math.PI + 0.12, Math.PI * 2 - 0.12);
    ctx.stroke();
  }
  ctx.restore();
}

function drawStationArms(ctx, c, time, r) {
  ctx.save();
  ctx.translate(c.x, c.y); ctx.rotate(Math.sin(time * 0.5) * 0.12);
  ctx.strokeStyle = "#f2c14e"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-r * 1.5, 0); ctx.lineTo(r * 1.5, 0); ctx.stroke();
  for (const side of [-1, 1]) {
    const x = side < 0 ? -r * 1.55 : r * 0.87;
    ctx.fillStyle = "#17586e";
    ctx.fillRect(x, -r * 0.3, r * 0.68, r * 0.6);
    ctx.strokeStyle = "rgba(255,209,102,0.9)"; ctx.lineWidth = 2;
    ctx.strokeRect(x, -r * 0.3, r * 0.68, r * 0.6);
    ctx.strokeStyle = "rgba(122,224,195,0.7)";
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(x + (r * 0.68 * i) / 4, -r * 0.3);
      ctx.lineTo(x + (r * 0.68 * i) / 4, r * 0.3);
      ctx.stroke();
    }
  }
  ctx.restore();
}
