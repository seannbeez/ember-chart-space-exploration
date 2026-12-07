// main.js — boot and voyage logic: title, sailing, scanning, landing
// into a drivable surface, refits, win/lose, and shot presets that set
// real game states (?shot=cover|system-map|surface|discovery).

import { PLANETS, GATE, HOME, TRAITS, nearestPlanet, distance, planetById } from "./planets.js";
import { createResources, tickResources, gradeRun, damageHull, repairHull, addFuel } from "./fuel.js";
import { createShip, updateShip, shipSpeed } from "./ship.js";
import { createLog, chartDiscovery, breakChain, addLogEntry } from "./log.js";
import { createScanner, startScan, updateScanner, suggestNextRoute, scanHint, noteScanFailed } from "./scanner.js";
import { refitChoices, dockAtStation, applyRefit } from "./refit.js";
import { createAudio, playThrust, playScanPing, playDiscovery, playLanding, playScrape, playRefit, playWin, playLose, toggleMute } from "./audio.js";
import { createInput } from "./input.js";
import { VIEW, CHART_ZOOM, playRect, drawWorld, createParticles, spawnBurst, updateParticles } from "./renderer.js";
import { drawHud } from "./hud.js";
import { drawPage } from "./pages.js";
import { createSectors, updateSectors, enforceSectorWalls, planetReachable, sectorOf, unlockHint } from "./sectors.js";
import { applySailMode, otherMode, SAIL_MODES } from "./routes.js";
import { createSurface, updateRover, collectSamples, sampleScience, nearestSample, liftOffSurface, drawSurfaceScene } from "./surface-rover.js";
import { DISCOVERIES } from "./catalog.js";
import { createRipples } from "./scanner.js";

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
    camera: { x: HOME.x + 240, y: HOME.y - 60, zoom: 1 },
    particles: createParticles(), callouts: [],
    waypoint: null, suggestion: null,
    hint: "", hintColor: "#7ae0c3", objective: "sail east, scan, land",
    banner: null, popup: null, page: null, sectors: createSectors(), refitChoices: [], dockedName: "", dockCount: 0,
    surface: null, sampledPlanets: new Set(), bloom: null, shake: { mag: 0, life: 0 },
    codexFind: null, codexPanel: false,
    end: null, time: 0, thrustSoundAt: 0, lastDiscovery: "",
  };
}

function announce(text) { if (statusEl) statusEl.textContent = text; }
function banner(text, sub, color) { state.banner = { text, sub, color, life: 2.6 }; }
function popup(title, detail, sub, color) { state.popup = { title, detail, sub, color, life: 4.2 }; }
function addShake(mag) { state.shake = { mag, life: 1 }; }
function discoveryMoment(planet, color, big) {
  state.bloom = { x: planet.x, y: planet.y, r: planet.r, color, life: 1.6, planetId: planet.id };
  const finds = DISCOVERIES.filter((f) => f.worldId === planet.id)
    .sort((a, b) => b.science - a.science);
  state.codexFind = finds[0] || null;
  state.codexPanel = Boolean(state.codexFind);
  if (big) addShake(6);
}
function checkSectorUnlocks() {
  for (const sector of updateSectors(state.sectors, state.log, state.res)) {
    popup(`✦ ${sector.name} OPEN`, `The Veil wall falls — ${sector.tag.toLowerCase()} worlds are reachable.`,
      "discovery chain paid for this gate", sector.color);
    addLogEntry(state.log, "SECTOR OPEN", sector.name, sector.tag, sector.color);
    banner(`${sector.name} OPEN`, "new worlds on the chart — sail east", sector.color);
  }
}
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
  if (state.mode === "surface" && state.surface) {
    state.surface.scanPulse = 1;
    playScanPing(state.audio);
    const near = nearestSample(state.surface);
    state.hint = near
      ? `pulse: ${near.kind} ${Math.round(Math.abs(near.x - state.surface.rover.x))} ${near.x > state.surface.rover.x ? "east" : "west"}`
      : "pulse: no samples left — F lifts off";
    state.hintColor = "#7ae0c3";
    return;
  }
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
  if (!planetReachable(state.sectors, planet)) {
    const sector = sectorOf(planet.x);
    banner(`${sector.name} LOCKED`, unlockHint(sector), "#ffb340");
    state.hint = `${sector.name} locked — ${unlockHint(sector)}`;
    state.hintColor = "#ffb340";
    return "locked";
  }
  res.sols = Math.max(0, res.sols - 4);
  state.ship.vx *= 0.25; state.ship.vy *= 0.25;
  playLanding(state.audio);
  if (planet.station || planet.id === "kite") { dock(planet.name); return "dock"; }
  if (state.charted.has(planet.id)) {
    const gained = addFuel(res, 8);
    addLogEntry(state.log, "REVISITED", planet.name, `+${Math.round(gained)} fuel skimmed`, "#9fd8ff");
    callout(planet.x, planet.y - planet.r - 30, planet.name.toUpperCase(), `+${Math.round(gained)} fuel`, "#9fd8ff");
    return "revisit";
  }
  const trait = TRAITS[planet.trait];
  if (planet.trait === "vault" && state.log.chain < 3) {
    addLogEntry(state.log, "SEALED", planet.name, "vault needs survey chain x3 — chart elsewhere first", "#ffc46b");
    banner("SEALED VAULT", "build survey chain x3, then return", "#ffc46b");
    state.waypoint = null;
    return "sealed";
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
    addShake(8);
  }
  spawnBurst(state.particles, planet.x, planet.y, trait.color, 46, 170);
  callout(planet.x, planet.y - planet.r - 36, `${planet.name.toUpperCase()} CHARTED`,
    `+${science} science · chain x${usedChain} · ${res.charts}/${res.chartsNeeded} worlds`, "#ffd166");
  banner(`${res.charts} / ${res.chartsNeeded} WORLDS CHARTED`,
    res.charts >= res.chartsNeeded ? "the Lantern Gate is open — fly north-east" : trait.hint, "#ffd166");
  popup(`✦ DISCOVERY — ${planet.name.toUpperCase()}`,
    `${trait.label}: +${science} science at chain x${usedChain}. ${trait.hint}.`,
    `${res.charts}/${res.chartsNeeded} worlds · next route repriced`, trait.color);
  discoveryMoment(planet, trait.color, science >= 600);
  checkSectorUnlocks();
  playDiscovery(state.audio, usedChain);
  announce(`${planet.name} charted. ${res.charts} of ${res.chartsNeeded} worlds.`);
  return "charted";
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

function enterSurface(planet) {
  const spent = state.sampledPlanets.has(planet.id);
  state.surface = createSurface(planet, { spent });
  state.mode = "surface";
  state.waypoint = planet;
  state.objective = spent ? "field spent · F lift off" : `samples 0/${state.surface.samples.length} · F lift off`;
  state.hint = spent ? "samples spent — WASD drive · F lift off" : "WASD drive rover · gather samples · F lift off";
  state.hintColor = "#7ae0c3";
  announce(`Landed on ${planet.name}. Drive the rover with W A S D, gather samples, press F to lift off.`);
}

function liftOff() {
  if (state.mode !== "surface" || !state.surface) return;
  const planet = state.surface.planet;
  const summary = liftOffSurface(state.surface, state.ship, state.res);
  state.sampledPlanets.add(planet.id);
  state.surface = null;
  state.mode = "play";
  state.waypoint = null;
  state.camera.x = state.ship.x; state.camera.y = state.ship.y;
  addLogEntry(state.log, "LIFT-OFF", planet.name,
    `${summary.collected}/${summary.total} samples · +${summary.science} science`, "#7ae0c3");
  banner("BACK IN ORBIT", summary.collected
    ? `${summary.collected} samples aboard — +${summary.science} science`
    : "no samples gathered — the field waits", "#7ae0c3");
  playLanding(state.audio);
  addShake(3);
  announce(`Lifted off ${planet.name} with ${summary.collected} samples.`);
}

function doLand() {
  if (state.mode === "surface") { liftOff(); return; }
  if (state.mode !== "play") return;
  if (distance(state.ship, HOME) < 120) { dock(HOME.name); return; }
  const near = nearestPlanet(state.ship, PLANETS);
  if (near.planet && near.surfaceDistance < 95) {
    const speed = shipSpeed(state.ship);
    if (speed > 215) {
      state.hint = "too fast to land — brake with SPACE";
      state.hintColor = "#ff7a59";
      return;
    }
    if (speed > 165) { // hard landing: hull pays, screen shakes
      const dealt = damageHull(state.res, 5);
      addShake(7);
      playScrape(state.audio);
      callout(state.ship.x, state.ship.y - 60, "HARD LANDING", `-${Math.round(dealt)} hull · brake earlier`, "#ff7a59");
    }
    const result = landOn(near.planet);
    if (result === "charted" || result === "revisit") enterSurface(near.planet);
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
  if (state.page) { state.page = null; return; }
  if (state.mode === "title") { startVoyage(); return; }
  if (state.mode === "end") { startVoyage(); return; }
  const px = nx * VIEW.w, py = ny * VIEW.h;
  if (state.mode === "refit") {
    const cx = VIEW.w / 2;
    const cardW = 330, gap = 28, totalW = cardW * 3 + gap * 2;
    for (let i = 0; i < state.refitChoices.length; i++) {
      const x = cx - totalW / 2 + i * (cardW + gap);
      if (px >= x && px <= x + cardW && py >= 190 && py <= 590) { pickRefit(i); return; }
    }
    return;
  }
  const rect = playRect();
  if (px < rect.x || px > rect.x + rect.w || py < rect.y || py > rect.y + rect.h) return;
  if (state.mode === "surface" && state.surface) {
    state.surface.rover.targetX = Math.max(52, Math.min(676, px - rect.x));
    state.hint = "rover rolling to mark";
    state.hintColor = "#7ae0c3";
    return;
  }
  const zoom = state.camera.zoom || 1;
  const worldX = state.camera.x + (px - (rect.x + rect.w / 2)) / zoom;
  const worldY = state.camera.y + (py - (rect.y + rect.h / 2)) / zoom;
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
  if (state.popup) {
    state.popup.life -= dt;
    if (state.popup.life <= 0) { state.popup = null; state.codexPanel = false; }
  }
  if (state.bloom) { state.bloom.life -= dt * 0.55; if (state.bloom.life <= 0) state.bloom = null; }
  if (state.shake.life > 0) state.shake.life -= dt * 1.9;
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
  if (state.mode === "surface" && state.surface && !state.page) {
    updateRover(state.surface, input, dt);
    for (const sample of collectSamples(state.surface)) {
      const gained = sampleScience(sample, state.res);
      state.res.science += gained;
      state.res.samples += 1;
      state.surface.scienceGained += gained;
      addLogEntry(state.log, "SAMPLE", state.surface.planet.name,
        `${sample.kind} +${gained} science`, "#ffd166");
      popup(`✦ SAMPLE — ${sample.kind}`,
        `+${gained} science aboard. ${state.surface.collected} of ${state.surface.samples.length} samples gathered.`,
        "WASD drive · F lifts off when ready", "#ffd166");
      state.codexPanel = false;
      playDiscovery(state.audio, 2);
      addShake(2.5);
      announce(`${sample.kind} collected, plus ${gained} science.`);
    }
    const left = state.surface.samples.filter((sm) => !sm.taken).length;
    state.objective = left ? `samples ${state.surface.collected}/${state.surface.samples.length} · F lift off`
      : "field clear · F lift off";
    state.res.sols = Math.max(0, state.res.sols - dt * 0.35);
    state.res.scanCharge = Math.min(state.res.scanMax, state.res.scanCharge + state.res.scanRegen * dt);
    if (state.res.sols <= 0) checkEndings();
    return;
  }
  if (state.mode !== "play" || state.page) return;
  const events = [];
  updateShip(state.ship, input, state.res, dt, events);
  const wall = enforceSectorWalls(state.sectors, state.ship);
  if (wall && state.time - (state.wallWarnAt || -9) > 3) {
    state.wallWarnAt = state.time;
    banner(`${wall.name} LOCKED`, unlockHint(wall), "#ffb340");
    state.hint = `Veil wall — ${unlockHint(wall)}`;
    state.hintColor = "#ffb340";
  }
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
      addShake(6);
      breakChain(state.log, "asteroid scrape");
      callout(state.ship.x, state.ship.y - 60, "HULL SCRAPED", `-${Math.round(event.dealt)} hull · chain lost`, "#ff7a59");
      spawnBurst(state.particles, state.ship.x, state.ship.y, "#ff7a59", 22, 150);
    }
  }
  const revealed = updateScanner(state.scanner, state.ship, state.res, PLANETS, state.known, state.log, dt, events);
  if (revealed) {
    const trait = TRAITS[revealed.trait];
    callout(revealed.x, revealed.y - revealed.r - 40, trait.label, trait.hint, trait.color);
    popup(`✦ DISCOVERY — ${revealed.name.toUpperCase()}`,
      `${trait.label} revealed. ${trait.hint} — the next route just changed.`,
      "scan answered · route rewritten", trait.color);
    spawnBurst(state.particles, revealed.x, revealed.y, trait.color, 30, 140);
    discoveryMoment(revealed, trait.color, false);
    playDiscovery(state.audio, 1);
  }
  state.suggestion = suggestNextRoute(state.ship, state.res, PLANETS, state.charted, state.known, state.sectors);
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
  ctx.fillStyle = "#04101f";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale,
    (canvas.width - VIEW.w * scale) / 2, (canvas.height - VIEW.h * scale) / 2);
  if (state.mode === "surface" && state.surface) drawSurfaceScene(ctx, state, playRect(), state.time);
  else drawWorld(ctx, state, state.time);
  drawHud(ctx, state, state.time);
  if (state.page) drawPage(ctx, state);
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
  onZoom: () => {
    if (state.mode === "surface") { state.hint = "zoom waits for orbit — F lifts off"; return; }
    state.camera.zoom = state.camera.zoom < 1 ? 1 : CHART_ZOOM;
    state.hint = state.camera.zoom < 1 ? "chart zoom — five worlds in frame (Z)" : "sailing view (Z)";
    state.hintColor = "#9fd8ff";
    announce(state.hint);
  },
  onSailMode: () => {
    if (state.mode === "surface") { state.hint = "sail mode waits for orbit — F lifts off"; return; }
    const mode = applySailMode(state.res, otherMode(state.res.sailMode));
    state.hint = `${mode.label} — ${mode.id === "fast" ? "fuel for sols" : "sols for fuel"} (Q)`;
    state.hintColor = mode.color;
    banner(mode.label, mode.id === "fast" ? "burns fuel, saves sols" : "burns sols, saves fuel", mode.color);
  },
  onConfirm: () => { if (state.mode === "title" || state.mode === "end") startVoyage(); },
  onPick: pickRefit,
  onRestart: () => {
    if (state.mode === "end") startVoyage();
    else if (state.mode === "play" || state.mode === "surface") state.page = state.page === "report" ? null : "report";
  },
  onPage: (page) => {
    if (state.mode !== "play" && state.mode !== "surface") return;
    state.page = state.page === page ? null : page;
  },
  onClosePage: () => { state.page = null; },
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

function presetBurst(cx, cy, colors, count, radius) {
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996;
    const d = radius * (0.35 + ((i * 37) % 65) / 100);
    state.particles.push({
      x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * 0.82,
      vx: Math.cos(a) * 40, vy: Math.sin(a) * 40,
      life: 0.55 + ((i * 29) % 45) / 100, color: colors[i % colors.length],
      r: 1.6 + (i % 3),
    });
  }
}

function applyShotPreset(name) {
  if (name === "cover") {
    const chart = presetVoyage();
    chart("brine", 60); chart("cinder", 140); chart("verdigris", 390); chart("ostra", 600);
    state.known.add("vesper"); state.known.add("nocturne");
    state.log.chain = 4; state.log.chainBest = 4;
    state.sectors.middle = true; state.sectors.outer = true;
    state.log.entries = [
      { kind: "SCANNED", title: "Nocturne", detail: "OLD RELAY · scan +45%", color: "#7ae0c3" },
      { kind: "CHARTED", title: "Ostra", detail: "+600 science x3 chain", color: "#ffd166" },
      { kind: "SECTOR OPEN", title: "Outer", detail: "RICH · FAR worlds open", color: "#ffb340" },
    ];
    state.res.fuel = 73; state.res.hull = 86; state.res.sols = 168; state.res.scanCharge = 64;
    applySailMode(state.res, "fast");
    // orbit shot: ringed Nocturne whole and painted, the Moth in front
    // of it on the priced lane, plume at full boost
    state.ship.x = 1737; state.ship.y = 500;
    state.ship.vx = 190; state.ship.vy = -118; state.ship.angle = -0.55;
    state.ship.thrusting = true; state.ship.boosting = true; state.ship.thrustLevel = 1;
    state.camera.x = 1848; state.camera.y = 380; state.camera.zoom = 1.35;
    state.waypoint = planetById("nocturne");
    state.scanner.pulses.push(...createRipples(1900, 400, 72, "#7ae0c3")
      .map((pulse, i) => ({ ...pulse, life: 0.85 - i * 0.15, delay: 0 })));
    state.bloom = { x: 1900, y: 400, r: 72, color: "#5fb8a6", life: 0.45, planetId: "nocturne" };
    state.objective = "next: Nocturne (relay)";
    state.hint = "E scan · F land";
    popup("✦ DISCOVERY — NOCTURNE", "OLD RELAY revealed. Scan range +45% forever — route rewritten.",
      "scan answered · outer sector open", "#7ae0c3");
    state.codexPanel = false;
    presetBurst(1900, 400, ["#7ae0c3", "#ffd166", "#fff6da"], 34, 128);
    for (let i = 0; i < 26; i++) state.ship.trail.push({ x: 1737 - i * 8, y: 500 + i * 5, life: 1 - i / 30 });
  } else if (name === "system-map") {
    const chart = presetVoyage();
    chart("brine", 60); chart("cinder", 140); chart("verdigris", 390); chart("ostra", 600);
    state.known.add("nocturne"); state.known.add("mothlight");
    state.known.add("emberfall"); state.known.add("kite");
    state.log.chain = 4; state.log.chainBest = 4;
    state.sectors.middle = true; state.sectors.outer = true;
    state.log.entries = [
      { kind: "SCANNED", title: "Emberfall", detail: "FUEL GEYSER · +38 fuel", color: "#ffd166" },
      { kind: "SCANNED", title: "Nocturne", detail: "OLD RELAY · scan +45%", color: "#7ae0c3" },
      { kind: "CHARTED", title: "Ostra", detail: "+600 science x3 chain", color: "#ffd166" },
    ];
    state.res.fuel = 64; state.res.hull = 88; state.res.sols = 142; state.res.scanCharge = 78;
    applySailMode(state.res, "fast");
    // chart zoom: six whole worlds, the priced leg network between them,
    // sector boundary and name chips across the table
    state.ship.x = 1580; state.ship.y = 720;
    state.ship.vx = 150; state.ship.vy = -150; state.ship.angle = -0.79;
    state.ship.thrusting = true; state.ship.thrustLevel = 0.62;
    state.camera.x = 1940; state.camera.y = 655; state.camera.zoom = CHART_ZOOM;
    state.waypoint = planetById("nocturne");
    state.objective = "sail the priced lanes";
    state.hint = "legs priced FAST";
    state.hintColor = "#9fd8ff";
    for (let i = 0; i < 22; i++) state.ship.trail.push({ x: 1580 - i * 7, y: 720 + i * 7, life: 1 - i / 26 });
  } else if (name === "surface") {
    const chart = presetVoyage();
    chart("brine", 60); chart("cinder", 140); chart("verdigris", 390);
    chart("ostra", 600); chart("nocturne", 1120);
    state.known.add("emberfall"); state.known.add("auric");
    state.log.chain = 5; state.log.chainBest = 5;
    state.sectors.middle = true; state.sectors.outer = true;
    state.res.fuel = 18; state.res.hull = 83; state.res.sols = 108; state.res.scanCharge = 77;
    applySailMode(state.res, "fast");
    state.ship.x = 2200; state.ship.y = 700; state.ship.vx = 30; state.ship.vy = 20;
    // the real landing path: chart Emberfall, roll the rover out, gather
    const result = landOn(planetById("emberfall"));
    if (result === "charted") enterSurface(planetById("emberfall"));
    state.banner = null;
    const surf = state.surface;
    surf.rover.x = 210;
    for (const sample of collectSamples(surf)) {
      const gained = sampleScience(sample, state.res);
      state.res.science += gained; state.res.samples += 1; surf.scienceGained += gained;
    }
    surf.rover.x = 340;
    for (const sample of collectSamples(surf)) {
      const gained = sampleScience(sample, state.res);
      state.res.science += gained; state.res.samples += 1; surf.scienceGained += gained;
      addLogEntry(state.log, "SAMPLE", "Emberfall", `${sample.kind} +${gained} science`, "#ffd166");
      popup(`✦ SAMPLE — ${sample.kind}`,
        `+${gained} science aboard — ${surf.collected} of ${surf.samples.length} samples gathered on Emberfall.`,
        "WASD drive · F lifts off when ready", "#ffd166");
    }
    addLogEntry(state.log, "SCANNED", "Auric", "CHART RUINS · science x2", "#f4a7d8");
    state.codexPanel = false;
    surf.rover.x = 422; surf.rover.dir = 1; surf.rover.wheel = 2.4;
    surf.rover.targetX = 530;
    surf.scanPulse = 0.4;
    state.objective = `samples ${surf.collected}/${surf.samples.length} · F lift off`;
    state.hint = "F lift off";
    state.hintColor = "#7ae0c3";
  } else if (name === "discovery") {
    const chart = presetVoyage();
    chart("brine", 60); chart("pale", 160);
    state.known.add("verdigris"); state.known.add("ostra");
    state.log.chain = 3; state.log.chainBest = 3;
    state.sectors.middle = true; state.sectors.outer = true;
    state.log.entries = [
      { kind: "SCANNED", title: "Ostra", detail: "CHART RUINS · science x2", color: "#f4a7d8" },
      { kind: "SECTOR OPEN", title: "Outer", detail: "chain x3 paid the gate", color: "#ffb340" },
      { kind: "CHARTED", title: "Pale Sister", detail: "+160 science x2 chain", color: "#ffd166" },
    ];
    state.res.fuel = 64; state.res.hull = 92; state.res.sols = 196; state.res.scanCharge = 41;
    applySailMode(state.res, "drift");
    // the scan answers on Ostra: bloom, ripples and a particle burst on
    // the world, toast at the top edge, its Codex find card below
    state.ship.x = 1216; state.ship.y = 586;
    state.ship.vx = 130; state.ship.vy = -20; state.ship.angle = -0.15;
    state.ship.thrusting = true; state.ship.thrustLevel = 0.62;
    state.camera.x = 1343; state.camera.y = 555; state.camera.zoom = 1.5;
    state.waypoint = planetById("ostra");
    state.scanner.active = true; state.scanner.ring = 176; state.scanner.targetId = "ostra";
    state.scanner.pulses.push(...createRipples(1390, 560, 56, "#f4a7d8")
      .map((pulse, i) => ({ ...pulse, life: 0.85 - i * 0.15, delay: 0 })));
    discoveryMoment(planetById("ostra"), "#f4a7d8", false);
    state.bloom.life = 1.0;
    state.objective = "land Ostra · chain x3";
    state.hint = "F land Ostra";
    state.hintColor = "#f4a7d8";
    popup("✦ DISCOVERY — OSTRA", "CHART RUINS revealed. Science x2 here — land before docking.",
      "scan answered · chain x3 pays double", "#f4a7d8");
    presetBurst(1390, 560, ["#f4a7d8", "#ffd166", "#7ae0c3", "#fff6da"], 52, 118);
    for (let i = 0; i < 22; i++) state.ship.trail.push({ x: 1216 - i * 9, y: 586 + i * 1.4, life: 1 - i / 26 });
  } else if (name === "atlas") {
    applyShotPreset("cover");
    state.popup = null; state.codexPanel = false;
    state.page = name;
  } else if (name === "codex") {
    applyShotPreset("discovery");
    state.popup = null; state.codexPanel = false;
    state.page = name;
  } else if (name === "report") {
    applyShotPreset("end");
    state.mode = "play";
    state.end = null;
    state.popup = null; state.codexPanel = false;
    state.objective = "Gate open — fly north-east";
    state.page = name;
  } else if (name === "refit") {
    const chart = presetVoyage();
    chart("brine", 60); chart("cinder", 140); chart("pale", 240); chart("verdigris", 520);
    state.sectors.middle = true;
    state.log.entries = [
      { kind: "DOCKED", title: "Kite Station", detail: "+46 fuel, hull patched, -6 sols", color: "#7ae0c3" },
      { kind: "CHARTED", title: "Verdigris", detail: "+520 science  x4 chain", color: "#ffd166" },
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
    state.sectors.middle = true; state.sectors.outer = true;
    state.log.entries = [
      { kind: "CHARTED", title: "Auric", detail: "+1680 science  x4 chain", color: "#ffd166" },
      { kind: "CHARTED", title: "Emberfall", detail: "+960 science  x3 chain", color: "#ffd166" },
    ];
    state.res.fuel = 34; state.res.hull = 71; state.res.sols = 52;
    state.ship.x = 2380; state.ship.y = 380; state.ship.angle = -0.5; state.ship.thrusting = true; state.ship.thrustLevel = 0.62;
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
