// main.js — Ember Chart boot and voyage logic: title attract mode, sailing,
// scanning, landing, docking refits, win at the Lantern Gate, three ways to
// lose, and deterministic shot presets (?shot=cover|chart|refit|end) that set
// real game states for screenshots.

import { PLANETS, GATE, HOME, TRAITS, nearestPlanet, distance, planetById } from "./planets.js";
import { createResources, tickResources, gradeRun, damageHull, repairHull, addFuel } from "./fuel.js";
import { createShip, updateShip, shipSpeed } from "./ship.js";
import { createLog, chartDiscovery, breakChain, addLogEntry } from "./log.js";
import { createScanner, startScan, updateScanner, suggestNextRoute, scanHint, noteScanFailed } from "./scanner.js";
import { refitChoices, dockAtStation, applyRefit } from "./refit.js";
import { createAudio, playThrust, playScanPing, playDiscovery, playLanding, playScrape, playRefit, playWin, playLose, toggleMute } from "./audio.js";
import { createInput } from "./input.js";
import { VIEW, playRect, drawWorld, createParticles, spawnBurst, updateParticles } from "./renderer.js";
import { drawHud } from "./hud.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("status");
let state = createVoyage();
let input = null;

function createVoyage() {
  return {
    mode: "title",
    res: createResources(),
    ship: createShip(HOME),
    log: createLog(),
    scanner: createScanner(),
    audio: createAudio(),
    known: new Set(), charted: new Set(), takenRefits: new Set(),
    camera: { x: HOME.x + 240, y: HOME.y - 60 },
    particles: createParticles(), callouts: [],
    waypoint: null, suggestion: null,
    hint: "", hintColor: "#7ae0c3", objective: "sail east, scan, land",
    banner: null, refitChoices: [], dockedName: "", dockCount: 0,
    end: null, time: 0, thrustSoundAt: 0, lastDiscovery: "",
  };
}

function announce(text) { if (statusEl) statusEl.textContent = text; }
function banner(text, sub, color) { state.banner = { text, sub, color, life: 2.6 }; }
function callout(x, y, text, sub, color) {
  state.callouts.push({ x, y, text, sub, color, life: 1.6 });
}

function startVoyage() {
  const audio = state.audio;
  state = createVoyage();
  state.audio = audio;
  state.mode = "play";
  addLogEntry(state.log, "DEPARTED", "Port Saffron", "chart 8 worlds, reach the Lantern Gate", "#ffd166");
  banner("CHART 8 WORLDS", "then fly through the Lantern Gate — 240 sols", "#ffd166");
  announce("Voyage started. Chart eight worlds and reach the Lantern Gate.");
}

function endVoyage(won, title, subtitle, diagnostic, fix) {
  const { score, grade } = gradeRun(state.res, won, state.log.chainBest);
  state.mode = "end";
  state.end = { won, title, subtitle, diagnostic, fix, score, grade };
  if (won) playWin(state.audio); else playLose(state.audio);
  announce(`${title}. Grade ${grade}, score ${score}.`);
}

function checkEndings() {
  const res = state.res;
  if (distance(state.ship, GATE) < GATE.r && res.charts >= res.chartsNeeded) {
    endVoyage(true, "THE LANTERN GATE",
      "The Ember Moth sails through with a chart worth framing.",
      state.lastDiscovery || "The outer worlds paid for the whole route.",
      "Sail again for grade S: keep the chain alive past x4 and chart Auric.");
    return true;
  }
  if (res.hull <= 0) {
    endVoyage(false, "HULL BROKEN",
      "The Ember Moth breaks up within sight of the chart's edge.",
      "Storm landings and fast asteroid crossings spent the hull faster than harbours restored it.",
      "Scan first: a GLASS STORM warning means dock, refit Plated Keel, or skip that world.");
    return true;
  }
  if (res.sols <= 0) {
    endVoyage(false, "THE VEIL CLOSED",
      "Time ran out with the Gate still dark.",
      `Only ${res.charts} of ${res.chartsNeeded} worlds were charted when the sols ran out.`,
      "Ride the solar-wind lanes east, boost the long legs, and stop docking once the chain is hot.");
    return true;
  }
  if (res.fuel <= 0 && shipSpeed(state.ship) < 14) {
    const near = nearestPlanet(state.ship, PLANETS);
    if (!near.planet || near.surfaceDistance > 150) {
      endVoyage(false, "ADRIFT, TANKS DRY",
        "No fuel, no drift worth the name, and no harbour in reach.",
        "The last route was priced above the tank and the chart line said so in red.",
        "Scan for FUEL GEYSER worlds before the tank drops under 35, and dock at Kite Station mid-chart.");
      return true;
    }
  }
  return false;
}

function doScan() {
  if (state.mode !== "play") return;
  const result = startScan(state.scanner, state.ship, state.res, PLANETS, state.known);
  if (result.ok) {
    playScanPing(state.audio);
    state.hint = `scanning ${result.target.name}…`;
  } else {
    noteScanFailed(state.log, result.why);
    state.hint = result.why;
    state.hintColor = "#ff7a59";
  }
}

function landOn(planet) {
  const res = state.res;
  res.sols = Math.max(0, res.sols - 4);
  state.ship.vx *= 0.25; state.ship.vy *= 0.25;
  playLanding(state.audio);
  if (planet.station || planet.id === "kite") { dock(planet.name); return; }
  if (state.charted.has(planet.id)) {
    const gained = addFuel(res, 8);
    addLogEntry(state.log, "REVISITED", planet.name, `+${Math.round(gained)} fuel skimmed`, "#9fd8ff");
    callout(planet.x, planet.y - planet.r - 30, planet.name.toUpperCase(), `+${Math.round(gained)} fuel`, "#9fd8ff");
    return;
  }
  const trait = TRAITS[planet.trait];
  if (planet.trait === "vault" && state.log.chain < 3) {
    addLogEntry(state.log, "SEALED", planet.name, "vault needs survey chain x3 — chart elsewhere first", "#ffc46b");
    banner("SEALED VAULT", "build survey chain x3, then return", "#ffc46b");
    state.waypoint = null;
    return;
  }
  let science = planet.science;
  if (planet.trait === "ruins") science *= 2;
  if (planet.trait === "cache") science += 60;
  science = Math.round(science * res.cargoValue * state.log.chain);
  res.science += science;
  res.charts += 1;
  state.charted.add(planet.id);
  state.known.add(planet.id);
  const usedChain = chartDiscovery(state.log, planet, science);
  state.lastDiscovery = `${planet.name} (${trait.label}) paid ${science} science at chain x${usedChain}.`;
  addFuel(res, planet.fuel);
  if (planet.trait === "geyser") addFuel(res, 38);
  if (planet.trait === "cache") addFuel(res, 22);
  if (planet.trait === "calm") repairHull(res, 26);
  if (planet.trait === "orchard") res.scanCharge = res.scanMax;
  if (planet.trait === "relay") { res.scanRange *= 1.45; res.scanRegen *= 1.5; }
  if (planet.trait === "storm") {
    const dealt = damageHull(res, 14);
    addLogEntry(state.log, "STORM", planet.name, `hull -${Math.round(dealt)} landing through glass rain`, "#ff7a59");
    playScrape(state.audio);
  }
  spawnBurst(state.particles, planet.x, planet.y, trait.color, 46, 170);
  callout(planet.x, planet.y - planet.r - 36, `${planet.name.toUpperCase()} CHARTED`,
    `+${science} science · chain x${usedChain} · ${res.charts}/${res.chartsNeeded} worlds`, "#ffd166");
  banner(`${res.charts} / ${res.chartsNeeded} WORLDS CHARTED`,
    res.charts >= res.chartsNeeded ? "the Lantern Gate is open — fly north-east" : trait.hint, "#ffd166");
  playDiscovery(state.audio, usedChain);
  state.waypoint = null;
  announce(`${planet.name} charted. ${res.charts} of ${res.chartsNeeded} worlds.`);
}

function dock(name) {
  state.dockedName = name;
  state.dockCount += 1;
  dockAtStation(state.res, state.log, name);
  state.refitChoices = refitChoices(state.takenRefits, state.dockCount + state.res.charts);
  state.mode = state.refitChoices.length ? "refit" : "play";
  playRefit(state.audio);
  announce(`Docked at ${name}. Pick a refit.`);
}

function doLand() {
  if (state.mode !== "play") return;
  if (distance(state.ship, HOME) < 120) { dock(HOME.name); return; }
  const near = nearestPlanet(state.ship, PLANETS);
  if (near.planet && near.surfaceDistance < 95) {
    if (shipSpeed(state.ship) > 215) {
      state.hint = "too fast to land — brake with SPACE";
      state.hintColor = "#ff7a59";
      return;
    }
    landOn(near.planet);
  } else {
    state.hint = "no world in landing range";
    state.hintColor = "#ff7a59";
  }
}

function pickRefit(index) {
  if (state.mode !== "refit") return;
  const refit = state.refitChoices[index];
  if (!refit) return;
  applyRefit(refit, state.res, state.log, state.takenRefits);
  state.mode = "play";
  banner(refit.name, refit.tag, "#7ae0c3");
  playRefit(state.audio);
}

function onClick(nx, ny) {
  if (state.mode === "title") { startVoyage(); return; }
  if (state.mode === "end") { startVoyage(); return; }
  const px = nx * VIEW.w, py = ny * VIEW.h;
  if (state.mode === "refit") {
    const cx = VIEW.left + (VIEW.w - VIEW.left - VIEW.right) / 2;
    const cardW = 252, gap = 22, totalW = cardW * 3 + gap * 2;
    for (let i = 0; i < state.refitChoices.length; i++) {
      const x = cx - totalW / 2 + i * (cardW + gap);
      if (px >= x && px <= x + cardW && py >= 226 && py <= 526) { pickRefit(i); return; }
    }
    return;
  }
  const rect = playRect();
  if (px < rect.x || px > rect.x + rect.w || py < rect.y || py > rect.y + rect.h) return;
  const worldX = state.camera.x + (px - (rect.x + rect.w / 2));
  const worldY = state.camera.y + (py - (rect.y + rect.h / 2));
  const clicked = PLANETS.find((p) => Math.hypot(p.x - worldX, p.y - worldY) < p.r + 26);
  if (clicked) {
    state.waypoint = clicked;
    if (!state.known.has(clicked.id) && distance(state.ship, clicked) - clicked.r <= state.res.scanRange) doScan();
    else state.hint = `course set: ${clicked.name}`;
  } else {
    state.waypoint = { x: worldX, y: worldY, name: "Waypoint" };
    state.hint = "course set";
  }
  state.hintColor = "#7ae0c3";
}

function update(dt) {
  state.time += dt;
  if (state.banner) state.banner.life -= dt;
  for (const c of state.callouts) c.life -= dt * 0.55;
  state.callouts = state.callouts.filter((c) => c.life > 0);
  state.particles = updateParticles(state.particles, dt);
  if (state.mode === "title") {
    // attract mode: the Moth drifts past Brine behind the title card
    state.ship.x += Math.cos(state.time * 0.22) * 22 * dt;
    state.ship.y += Math.sin(state.time * 0.3) * 16 * dt;
    state.ship.angle = Math.sin(state.time * 0.4) * 0.5;
    state.ship.thrusting = Math.sin(state.time * 2.2) > 0.2;
    state.camera.x += (760 - state.camera.x) * dt * 0.6;
    state.camera.y += (760 - state.camera.y) * dt * 0.6;
    return;
  }
  if (state.mode !== "play") return;
  const events = [];
  updateShip(state.ship, input, state.res, dt, events);
  tickResources(state.res, dt, true);
  for (const event of events) {
    if (event.type === "thrust" && state.time - state.thrustSoundAt > 0.16) {
      playThrust(state.audio, event.boost);
      state.thrustSoundAt = state.time;
      spawnBurst(state.particles,
        state.ship.x - Math.cos(state.ship.angle) * 34,
        state.ship.y - Math.sin(state.ship.angle) * 34,
        event.boost ? "#ffb340" : "#ffd166", 2, 60);
    }
    if (event.type === "scrape") {
      playScrape(state.audio);
      breakChain(state.log, "asteroid scrape");
      callout(state.ship.x, state.ship.y - 60, "HULL SCRAPED", `-${Math.round(event.dealt)} hull · chain lost`, "#ff7a59");
      spawnBurst(state.particles, state.ship.x, state.ship.y, "#ff7a59", 22, 150);
    }
  }
  const revealed = updateScanner(state.scanner, state.ship, state.res, PLANETS, state.known, state.log, dt, events);
  if (revealed) {
    const trait = TRAITS[revealed.trait];
    callout(revealed.x, revealed.y - revealed.r - 40, trait.label, trait.hint, trait.color);
    spawnBurst(state.particles, revealed.x, revealed.y, trait.color, 30, 140);
    playDiscovery(state.audio, 1);
  }
  state.suggestion = suggestNextRoute(state.ship, state.res, PLANETS, state.charted, state.known);
  const near = nearestPlanet(state.ship, PLANETS);
  if (state.res.charts >= state.res.chartsNeeded) {
    state.objective = "fly through the Lantern Gate";
    state.hint = "GATE OPEN — north-east corner";
    state.hintColor = "#ffd166";
  } else if (near.planet && near.surfaceDistance < 95 && !state.charted.has(near.planet.id)) {
    state.objective = `land on ${near.planet.name}`;
    state.hint = `F  LAND ON ${near.planet.name.toUpperCase()}`;
    state.hintColor = "#ffd166";
  } else if (state.suggestion) {
    state.objective = `next: ${state.suggestion.planet.name} (fuel ${state.suggestion.cost})`;
    state.hint = scanHint(state.ship, state.res, PLANETS, state.known);
    state.hintColor = "#7ae0c3";
  }
  // camera follows with a look-ahead along the drift
  const lookX = state.ship.x + state.ship.vx * 0.55;
  const lookY = state.ship.y + state.ship.vy * 0.55;
  state.camera.x += (lookX - state.camera.x) * Math.min(1, dt * 3.2);
  state.camera.y += (lookY - state.camera.y) * Math.min(1, dt * 3.2);
  checkEndings();
}

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener("resize", fitCanvas);
fitCanvas();

function draw() {
  const scale = Math.min(canvas.width / VIEW.w, canvas.height / VIEW.h);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#08161d";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale,
    (canvas.width - VIEW.w * scale) / 2, (canvas.height - VIEW.h * scale) / 2);
  drawWorld(ctx, state, state.time);
  drawHud(ctx, state, state.time);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}

input = createInput(canvas, {
  onScan: doScan,
  onLand: doLand,
  onMute: () => { state.hint = toggleMute(state.audio) ? "sound off" : "sound on"; },
  onConfirm: () => { if (state.mode === "title" || state.mode === "end") startVoyage(); },
  onPick: pickRefit,
  onRestart: () => { if (state.mode === "end") startVoyage(); },
  onClick,
});

// ---- deterministic screenshot presets: real states, set in one place ----
function presetVoyage() {
  startVoyage();
  state.banner = null;
  const chart = (id, science) => {
    const p = planetById(id);
    state.charted.add(id); state.known.add(id);
    state.res.charts += 1; state.res.science += science;
  };
  return chart;
}

function applyShotPreset(name) {
  if (name === "cover") {
    const chart = presetVoyage();
    chart("brine", 60); chart("cinder", 140); chart("verdigris", 390); chart("ostra", 600);
    state.known.add("vesper"); state.known.add("nocturne");
    state.log.chain = 4; state.log.chainBest = 4;
    state.log.entries = [
      { kind: "SCANNED", title: "Nocturne", detail: "OLD RELAY — scan range +45% ever", color: "#7ae0c3" },
      { kind: "CHARTED", title: "Ostra", detail: "+600 science  x3 chain", color: "#ffd166" },
      { kind: "CHARTED", title: "Verdigris", detail: "+390 science  x2 chain", color: "#ffd166" },
      { kind: "SCANNED", title: "Vesper", detail: "GLASS STORM — land: hull -14, rich", color: "#ff7a59" },
      { kind: "CHARTED", title: "Cinder", detail: "+140 science  x1 chain", color: "#ffd166" },
    ];
    state.res.fuel = 73; state.res.hull = 86; state.res.sols = 168; state.res.scanCharge = 64;
    state.ship.x = 1600; state.ship.y = 680;
    state.ship.vx = 190; state.ship.vy = -70; state.ship.angle = -0.35;
    state.ship.thrusting = true; state.ship.boosting = true;
    state.camera.x = 1740; state.camera.y = 620;
    state.waypoint = planetById("nocturne");
    state.scanner.active = true; state.scanner.ring = 150; state.scanner.targetId = "nocturne";
    state.scanner.pulses.push({ x: 1900, y: 400, r: 72, life: 0.85, color: "#7ae0c3" });
    state.objective = "next: Nocturne (fuel 9)";
    state.hint = "E  SCAN · F  LAND";
    callout(1900, 302, "OLD RELAY", "scan range +45% — route rewritten", "#7ae0c3");
    spawnBurst(state.particles, 1900, 400, "#7ae0c3", 36, 150);
    for (let i = 0; i < 26; i++) {
      state.ship.trail.push({ x: 1600 - i * 13, y: 680 + i * 5, life: 1 - i / 30 });
    }
  } else if (name === "chart") {
    const chart = presetVoyage();
    chart("brine", 60); chart("pale", 160);
    state.known.add("verdigris"); state.known.add("ostra");
    state.log.chain = 3; state.log.chainBest = 3;
    state.log.entries = [
      { kind: "SCANNED", title: "Ostra", detail: "CHART RUINS — science x2 here", color: "#f4a7d8" },
      { kind: "CHARTED", title: "Pale Sister", detail: "+160 science  x2 chain", color: "#ffd166" },
      { kind: "SCANNED", title: "Verdigris", detail: "SPORE ORCHARD — scan charge refills", color: "#b8e986" },
    ];
    state.res.fuel = 41; state.res.hull = 92; state.res.sols = 196; state.res.scanCharge = 88;
    state.ship.x = 1080; state.ship.y = 700;
    state.ship.vx = 120; state.ship.vy = 90; state.ship.angle = 0.65;
    state.ship.thrusting = true;
    state.camera.x = 1220; state.camera.y = 800;
    state.waypoint = planetById("verdigris");
    state.objective = "next: Verdigris (fuel 9)";
    state.hint = "route priced: fuel 41 in tank";
    state.hintColor = "#ffd166";
    for (let i = 0; i < 20; i++) state.ship.trail.push({ x: 1080 - i * 11, y: 700 - i * 8, life: 1 - i / 26 });
  } else if (name === "refit") {
    const chart = presetVoyage();
    chart("brine", 60); chart("cinder", 140); chart("pale", 240); chart("verdigris", 520);
    state.log.entries = [
      { kind: "DOCKED", title: "Kite Station", detail: "+46 fuel, hull patched, -6 sols", color: "#7ae0c3" },
      { kind: "CHARTED", title: "Verdigris", detail: "+520 science  x4 chain", color: "#ffd166" },
      { kind: "CHAIN LOST", title: "docked at Kite Station", detail: "multiplier back to x1", color: "#ff7a59" },
    ];
    state.res.fuel = 96; state.res.hull = 100; state.res.sols = 141;
    state.ship.x = 1620; state.ship.y = 800; state.ship.angle = -0.2;
    state.camera.x = 1700; state.camera.y = 860;
    state.dockedName = "Kite Station";
    state.refitChoices = refitChoices(new Set(), 5);
    state.mode = "refit";
    state.objective = "pick a refit, then sail outer";
    state.hint = "keys 1-3 pick";
  } else if (name === "end") {
    const chart = presetVoyage();
    chart("brine", 60); chart("cinder", 140); chart("verdigris", 390); chart("ostra", 600);
    chart("nocturne", 1120); chart("mothlight", 780); chart("emberfall", 960); chart("auric", 1680);
    state.log.chainBest = 5;
    state.log.entries = [
      { kind: "CHARTED", title: "Auric", detail: "+1680 science  x4 chain", color: "#ffd166" },
      { kind: "CHARTED", title: "Emberfall", detail: "+960 science  x3 chain", color: "#ffd166" },
      { kind: "SCANNED", title: "Nocturne", detail: "OLD RELAY — scan range +45% ever", color: "#7ae0c3" },
    ];
    state.res.fuel = 34; state.res.hull = 71; state.res.sols = 52;
    state.ship.x = 2380; state.ship.y = 380; state.ship.angle = -0.5; state.ship.thrusting = true;
    state.camera.x = 2400; state.camera.y = 420;
    state.lastDiscovery = "Auric (CHART RUINS) paid 1680 science at chain x4 — the outer chart funded the Gate run.";
    state.objective = "voyage complete";
    state.hint = "R  sail again";
    endVoyage(true, "THE LANTERN GATE",
      "The Ember Moth sails through with a chart worth framing.",
      state.lastDiscovery,
      "Sail again for grade S: keep the chain alive past x4 and chart Halcyon Deep's vault.");
    spawnBurst(state.particles, GATE.x, GATE.y, "#ffd166", 60, 200);
  }
}

const params = new URLSearchParams(location.search);
const shot = params.get("shot");
if (shot) {
  applyShotPreset(shot);
  // freeze the preset state: keep rendering the same frame (a resize would
  // otherwise clear the canvas bitmap between draw and screenshot)
  state.time = 12.5;
  const frozenFrame = () => { draw(); requestAnimationFrame(frozenFrame); };
  requestAnimationFrame(frozenFrame);
} else {
  requestAnimationFrame(frame);
}
