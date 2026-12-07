// surface-rover.js — landing is a place, not a button. F sets the Moth
// down and rolls the rover out: WASD/click drives it over painted
// terrain, samples pay science, F lifts off. One rich run per world.

import { drawNebulaBackdrop } from "./nebula-backdrop.js";
import { drawPaintedPlanet, drawBloom, hexA, seeded } from "./planet-renderer.js";

export const SURFACE_W = 720;
const SAMPLE_KINDS = ["EMBER CORE", "GLASS SHARD", "SPORE POD", "TIDE PEARL", "SALT BLOOM"];

export function surfaceGroundY(planet, x) {
  const p = planet.seed * 0.37;
  return 468 + Math.sin(x * 0.011 + p) * 16 + Math.sin(x * 0.027 + p * 2.1) * 8
    + Math.sin(x * 0.005 + p * 0.6) * 12;
}

export function createSurface(planet, opts = {}) {
  const rand = seeded(planet.seed * 613);
  const xs = [210, 340, 530, 655];
  const samples = xs.map((x, i) => ({
    x, kind: SAMPLE_KINDS[(planet.seed + i * 2) % SAMPLE_KINDS.length],
    science: 20 + planet.tier * 12 + Math.floor(rand() * 18),
    taken: Boolean(opts.spent),
  }));
  return {
    planetId: planet.id, planet,
    rover: { x: 168, vx: 0, dir: 1, lane: 0, wheel: 0, targetX: null, speed: 0 },
    landerX: 104, samples,
    collected: 0, scienceGained: 0, scanPulse: 0, particles: [],
    spent: Boolean(opts.spent),
  };
}

export function updateRover(surface, input, dt) {
  const rover = surface.rover;
  let drive = 0;
  if (input.left) drive -= 1;
  if (input.right) drive += 1;
  if (drive === 0 && rover.targetX !== null) {
    const dx = rover.targetX - rover.x;
    if (Math.abs(dx) > 8) drive = Math.sign(dx);
    else rover.targetX = null;
  }
  if (drive !== 0) {
    rover.vx += drive * 260 * dt;
    rover.dir = drive;
    if (input.left || input.right) rover.targetX = null;
  }
  rover.vx *= Math.pow(0.12, dt);
  rover.vx = Math.max(-150, Math.min(150, rover.vx));
  rover.x = Math.max(52, Math.min(SURFACE_W - 44, rover.x + rover.vx * dt));
  if (input.up) rover.lane = Math.max(-20, rover.lane - 46 * dt);
  if (input.down) rover.lane = Math.min(16, rover.lane + 46 * dt);
  rover.wheel += (rover.vx * dt) / 13;
  rover.speed = Math.abs(rover.vx);
  surface.scanPulse = Math.max(0, surface.scanPulse - dt * 0.7);
  for (const p of surface.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 130 * dt; p.life -= dt * 1.2;
  }
  surface.particles = surface.particles.filter((p) => p.life > 0);
  return rover;
}

export function sampleScience(sample, res) {
  return Math.round(sample.science * (res ? res.cargoValue : 1));
}

// Collect every untaken sample the rover is standing on; returns them.
export function collectSamples(surface) {
  const got = [];
  for (const sample of surface.samples) {
    if (!sample.taken && Math.abs(sample.x - surface.rover.x) < 50) {
      sample.taken = true;
      surface.collected += 1;
      got.push(sample);
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2;
        surface.particles.push({
          x: sample.x, y: surfaceGroundY(surface.planet, sample.x) - 26,
          vx: Math.cos(a) * (36 + (i % 5) * 16), vy: Math.sin(a) * 60 - 46,
          life: 1, color: i % 3 ? "#ffd166" : "#7ae0c3", r: 2.4 + (i % 3),
        });
      }
    }
  }
  return got;
}

export function nearestSample(surface) {
  const open = surface.samples.filter((s) => !s.taken);
  if (!open.length) return null;
  return open.sort((a, b) =>
    Math.abs(a.x - surface.rover.x) - Math.abs(b.x - surface.rover.x))[0];
}

// Lift off: back to orbit above the world, sols spent, summary returned.
export function liftOffSurface(surface, ship, res) {
  const planet = surface.planet;
  res.sols = Math.max(0, res.sols - 2);
  ship.x = planet.x - planet.r - 74;
  ship.y = planet.y - planet.r * 0.4;
  ship.vx = -46; ship.vy = -58;
  ship.angle = Math.atan2(ship.vy, ship.vx);
  ship.thrustLevel = 0.62;
  return {
    collected: surface.collected,
    total: surface.samples.length,
    science: surface.scienceGained,
  };
}


function rrPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function pill(ctx, cx, y, text, stroke, fill) {
  ctx.font = "900 20px Georgia, serif";
  const w = ctx.measureText(text).width + 24;
  ctx.fillStyle = "rgba(4,16,30,0.92)";
  ctx.beginPath();
  rrPath(ctx, cx - w / 2, y - 21, w, 28, 14);
  ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = fill;
  ctx.fillText(text, cx, y);
  return w;
}

export function drawSurfaceScene(ctx, state, rect, time) {
  const surface = state.surface;
  const planet = surface.planet;
  ctx.save();
  ctx.beginPath(); ctx.rect(rect.x, rect.y, rect.w, rect.h); ctx.clip();
  drawNebulaBackdrop(ctx, rect, { x: planet.x + 900, y: planet.y + 500 }, time);
  // a painted sister world hanging over the landing field
  const sky = {
    kind: planet.kind === "lava" ? "banded" : "ocean", seed: planet.seed + 40,
    c1: "#2e7f9e", c2: "#123c5e", c3: "#cfeef2", tier: 0,
  };
  drawPaintedPlanet(ctx, sky, { x: rect.x + 592, y: rect.y + 172 }, 56, { time });
  // mountain silhouettes in night blue with gold ridgelines
  const rand = seeded(planet.seed * 911);
  for (const [base, col] of [[452, "#0d2c44"], [486, "#081f33"]]) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(rect.x, rect.y + base);
    let mx = 0;
    while (mx < SURFACE_W) {
      const peak = base - 34 - rand() * 92;
      ctx.lineTo(rect.x + mx + 44, rect.y + peak);
      ctx.lineTo(rect.x + mx + 92, rect.y + base - rand() * 18);
      mx += 92;
    }
    ctx.lineTo(rect.x + SURFACE_W, rect.y + base);
    ctx.lineTo(rect.x + SURFACE_W, rect.y + rect.h);
    ctx.lineTo(rect.x, rect.y + rect.h);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(255,209,102,0.4)"; ctx.lineWidth = 2; ctx.stroke();
  }
  // flat-topped mesas in the middle distance, inked in gold
  ctx.fillStyle = "#0a2a42";
  for (const [mx, mw, mh] of [[36, 150, 66], [252, 118, 44], [468, 168, 58], [640, 110, 40]]) {
    ctx.beginPath();
    ctx.moveTo(rect.x + mx, rect.y + 478);
    ctx.lineTo(rect.x + mx + 22, rect.y + 478 - mh);
    ctx.lineTo(rect.x + mx + mw - 22, rect.y + 478 - mh);
    ctx.lineTo(rect.x + mx + mw, rect.y + 478);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(255,209,102,0.45)"; ctx.lineWidth = 2; ctx.stroke();
  }
  // painted ground: planet colours deepening to night, gold ink crest
  const ground = ctx.createLinearGradient(0, rect.y + 420, 0, rect.y + rect.h);
  ground.addColorStop(0, planet.c1);
  ground.addColorStop(0.35, planet.c2);
  ground.addColorStop(1, "#04101f");
  ctx.fillStyle = ground;
  ctx.beginPath();
  ctx.moveTo(rect.x, rect.y + rect.h);
  for (let x = 0; x <= SURFACE_W; x += 18) {
    ctx.lineTo(rect.x + x, rect.y + surfaceGroundY(planet, x));
  }
  ctx.lineTo(rect.x + SURFACE_W, rect.y + rect.h);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3.5;
  ctx.beginPath();
  for (let x = 0; x <= SURFACE_W; x += 18) {
    const y = rect.y + surfaceGroundY(planet, x);
    if (x === 0) ctx.moveTo(rect.x + x, y); else ctx.lineTo(rect.x + x, y);
  }
  ctx.stroke();
  drawGroundDetail(ctx, planet, rect);
  drawSamples(ctx, surface, rect, time);
  drawLander(ctx, surface, rect, time);
  drawRover(ctx, surface, rect, time);
  // scan pulse rings rolling out from the rover mast
  if (surface.scanPulse > 0) {
    const rover = surface.rover;
    const cx = rect.x + rover.x;
    const cy = rect.y + surfaceGroundY(planet, rover.x) + rover.lane - 34;
    for (let i = 0; i < 3; i++) {
      const rr = (1 - surface.scanPulse) * 155 - i * 38;
      if (rr <= 6) continue;
      ctx.strokeStyle = `rgba(122,224,195,${surface.scanPulse * (0.85 - i * 0.22)})`;
      ctx.lineWidth = 4 - i;
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const p of surface.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(rect.x + p.x, rect.y + p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // sample counter chip, top right under the banner
  const chip = `SAMPLES ${surface.collected}/${surface.samples.length} · +${surface.scienceGained} sci`;
  ctx.font = "900 20px Georgia, serif";
  const cw = ctx.measureText(chip).width + 28;
  ctx.fillStyle = "rgba(4,16,30,0.94)";
  ctx.beginPath();
  rrPath(ctx, rect.x + rect.w - cw - 12, rect.y + 60, cw, 38, 10);
  ctx.fill();
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.textAlign = "center"; ctx.fillStyle = "#ffd166";
  ctx.fillText(chip, rect.x + rect.w - cw / 2 - 12, rect.y + 86);
  ctx.restore();
  ctx.strokeStyle = "rgba(255,209,102,0.4)"; ctx.lineWidth = 2;
  ctx.strokeRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2);
}

function drawGroundDetail(ctx, planet, rect) {
  const rand = seeded(planet.seed * 3571);
  for (let i = 0; i < 4; i++) { // strata following the crest
    ctx.strokeStyle = i % 2 ? "rgba(255,209,102,0.20)" : "rgba(2,8,20,0.35)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let x = 0; x <= SURFACE_W; x += 24) {
      const y = rect.y + surfaceGroundY(planet, x) + 30 + i * 30;
      if (x === 0) ctx.moveTo(rect.x + x, y); else ctx.lineTo(rect.x + x, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 15; i++) { // craters and strata pools
    const x = rand() * SURFACE_W;
    const y = surfaceGroundY(planet, x) + 26 + rand() * 96;
    ctx.fillStyle = "rgba(2,8,20,0.4)";
    ctx.beginPath();
    ctx.ellipse(rect.x + x, rect.y + y, 20 + rand() * 42, 6 + rand() * 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = hexA(planet.c3, 0.4); ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(rect.x + x, rect.y + y, 20 + rand() * 42, 7, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  }
  for (let i = 0; i < 22; i++) { // inked rocks
    const x = rand() * SURFACE_W;
    const y = surfaceGroundY(planet, x) + 4 + rand() * 60;
    const r = 5 + rand() * 13;
    ctx.fillStyle = i % 3 ? hexA(planet.c2, 0.95) : "#8a7a63";
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + rand() * 0.5;
      const px = rect.x + x + Math.cos(a) * r, py = rect.y + y + Math.sin(a) * r * 0.62;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(255,209,102,0.55)"; ctx.lineWidth = 1.8; ctx.stroke();
  }
  if (planet.kind === "lava" || planet.kind === "crystal") {
    ctx.strokeStyle = planet.kind === "lava" ? "rgba(255,190,80,0.95)" : "rgba(255,233,168,0.9)";
    ctx.lineWidth = 3; ctx.lineCap = "round";
    ctx.shadowColor = "rgba(255,150,50,0.9)"; ctx.shadowBlur = 8;
    for (let i = 0; i < 6; i++) {
      let x = rand() * SURFACE_W;
      let y = surfaceGroundY(planet, x) + 18 + rand() * 70;
      ctx.beginPath(); ctx.moveTo(rect.x + x, rect.y + y);
      for (let k = 0; k < 4; k++) {
        x += (rand() - 0.5) * 90; y += (rand() - 0.5) * 26;
        ctx.lineTo(rect.x + x, rect.y + y);
      }
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }
}

function drawSamples(ctx, surface, rect, time) {
  for (const sample of surface.samples) {
    const gx = rect.x + sample.x;
    const gy = rect.y + surfaceGroundY(surface.planet, sample.x);
    if (sample.taken) {
      ctx.fillStyle = "rgba(255,246,218,0.35)";
      ctx.beginPath();
      ctx.moveTo(gx - 9, gy); ctx.lineTo(gx, gy - 16); ctx.lineTo(gx + 9, gy);
      ctx.closePath(); ctx.fill();
      pill(ctx, gx, gy + 40, "✓ taken", "rgba(207,232,239,0.5)", "#cfe8ef");
      continue;
    }
    const pulse = 0.75 + Math.sin(time * 3.4 + sample.x) * 0.25;
    drawBloom(ctx, { x: gx, y: gy - 26 }, 20, "#ffd166", pulse);
    for (const [dx, h, col] of [[-14, 34, "#7ae0c3"], [0, 52, "#ffd166"], [14, 40, "#ffb340"]]) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(gx + dx, gy - h);
      ctx.lineTo(gx + dx + 10, gy);
      ctx.lineTo(gx + dx - 10, gy);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(4,16,30,0.8)"; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.beginPath();
      ctx.moveTo(gx + dx, gy - h); ctx.lineTo(gx + dx + 10, gy); ctx.lineTo(gx + dx, gy);
      ctx.closePath(); ctx.fill();
    }
    pill(ctx, gx, gy - 80, `${sample.kind.split(" ")[0]} +${sample.science}`, "#ffd166", "#ffe9a8");
  }
}

function drawLander(ctx, surface, rect, time) {
  const planet = surface.planet;
  const x = rect.x + surface.landerX;
  const gy = rect.y + surfaceGroundY(planet, surface.landerX);
  ctx.save();
  ctx.strokeStyle = "#f2c14e"; ctx.lineWidth = 5; ctx.lineCap = "round";
  for (const dx of [-34, 34]) {
    ctx.beginPath();
    ctx.moveTo(x + dx * 0.4, gy - 34);
    ctx.lineTo(x + dx, gy - 2);
    ctx.moveTo(x + dx - 13, gy - 2); ctx.lineTo(x + dx + 13, gy - 2);
    ctx.stroke();
  }
  const hull = ctx.createLinearGradient(x, gy - 92, x, gy - 30);
  hull.addColorStop(0, "#ffe9a8"); hull.addColorStop(0.55, "#f2c14e"); hull.addColorStop(1, "#96700f");
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(x + 52, gy - 58);
  ctx.lineTo(x + 12, gy - 86); ctx.lineTo(x - 30, gy - 96);
  ctx.lineTo(x - 24, gy - 66); ctx.lineTo(x - 44, gy - 58);
  ctx.lineTo(x - 24, gy - 48); ctx.lineTo(x - 30, gy - 24);
  ctx.lineTo(x + 12, gy - 32);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#3a2804"; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = "#17586e";
  ctx.beginPath();
  ctx.moveTo(x + 52, gy - 58); ctx.lineTo(x + 8, gy - 66);
  ctx.lineTo(x - 34, gy - 58); ctx.lineTo(x + 8, gy - 48);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#c99327";
  ctx.beginPath();
  ctx.moveTo(x - 30, gy - 96); ctx.lineTo(x - 52, gy - 78); ctx.lineTo(x - 26, gy - 70);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#3a2804"; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = "#17586e";
  ctx.beginPath(); ctx.arc(x + 16, gy - 60, 13, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = "rgba(255,246,218,0.9)";
  ctx.beginPath(); ctx.arc(x + 11, gy - 65, 4.5, 0, Math.PI * 2); ctx.fill();
  const blink = Math.sin(time * 4) > 0 ? "#ff7a59" : "rgba(255,122,89,0.3)";
  ctx.fillStyle = blink;
  ctx.beginPath(); ctx.arc(x - 28, gy - 92, 5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  pill(ctx, x, gy - 122, "EMBER MOTH", "#ffd166", "#ffe9a8");
}

function drawRover(ctx, surface, rect, time) {
  const planet = surface.planet;
  const rover = surface.rover;
  const x = rect.x + rover.x;
  const gy = rect.y + surfaceGroundY(planet, rover.x) + rover.lane;
  ctx.save();
  // headlamp cone in the drive direction
  ctx.globalCompositeOperation = "lighter";
  const lamp = ctx.createLinearGradient(x, gy - 40, x + rover.dir * 150, gy - 18);
  lamp.addColorStop(0, "rgba(255,233,168,0.4)");
  lamp.addColorStop(1, "rgba(255,233,168,0)");
  ctx.fillStyle = lamp;
  ctx.beginPath();
  ctx.moveTo(x + rover.dir * 30, gy - 46);
  ctx.lineTo(x + rover.dir * 158, gy - 30);
  ctx.lineTo(x + rover.dir * 158, gy + 2);
  ctx.closePath(); ctx.fill();
  ctx.globalCompositeOperation = "source-over";
  // rocker arms and three inked wheels with turning spokes
  ctx.strokeStyle = "#cfe8ef"; ctx.lineWidth = 5; ctx.lineCap = "round";
  for (const dx of [-36, 0, 36]) {
    ctx.beginPath();
    ctx.moveTo(x + dx * 0.4, gy - 34);
    ctx.lineTo(x + dx, gy - 13);
    ctx.stroke();
    ctx.fillStyle = "#0a2233";
    ctx.beginPath(); ctx.arc(x + dx, gy - 13, 14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(x + dx, gy - 13, 14, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#7ae0c3"; ctx.lineWidth = 2.5;
    for (let s = 0; s < 3; s++) {
      const a = rover.wheel + (s / 3) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x + dx, gy - 13);
      ctx.lineTo(x + dx + Math.cos(a) * 12, gy - 13 + Math.sin(a) * 12);
      ctx.stroke();
    }
    ctx.strokeStyle = "#cfe8ef"; ctx.lineWidth = 5;
  }
  // gold deck, teal sample bin, mast camera eye
  const deck = ctx.createLinearGradient(x, gy - 66, x, gy - 30);
  deck.addColorStop(0, "#ffe9a8"); deck.addColorStop(1, "#c99327");
  ctx.fillStyle = deck;
  ctx.beginPath();
  rrPath(ctx, x - 44, gy - 62, 88, 30, 9);
  ctx.fill();
  ctx.strokeStyle = "#3a2804"; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = "#17586e";
  ctx.beginPath();
  rrPath(ctx, x - 38, gy - 56, 34, 18, 5);
  ctx.fill();
  ctx.fillStyle = "#7ae0c3";
  for (let i = 0; i < surface.collected; i++) {
    ctx.beginPath(); ctx.arc(x - 30 + i * 10, gy - 47, 3.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = "#f2c14e"; ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x + rover.dir * 26, gy - 60);
  ctx.lineTo(x + rover.dir * 34, gy - 94);
  ctx.stroke();
  ctx.fillStyle = "#0a2233";
  ctx.beginPath();
  rrPath(ctx, x + rover.dir * 34 - 13, gy - 108, 26, 18, 5);
  ctx.fill();
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = "#7ae0c3";
  ctx.beginPath(); ctx.arc(x + rover.dir * 38, gy - 99, 5, 0, Math.PI * 2); ctx.fill();
  // sample arm reaching toward the ground ahead
  ctx.strokeStyle = "#cfe8ef"; ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(x + rover.dir * 40, gy - 44);
  ctx.lineTo(x + rover.dir * 62, gy - 30);
  ctx.lineTo(x + rover.dir * 74, gy - 8);
  ctx.stroke();
  ctx.fillStyle = "#ffd166";
  ctx.beginPath(); ctx.arc(x + rover.dir * 74, gy - 8, 5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  pill(ctx, x, gy - 132, "ROVER", "#7ae0c3", "#d9fff2");
}
