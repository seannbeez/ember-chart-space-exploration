// planets.js — the chart itself: twelve named worlds in three distance tiers.
// Farther worlds pay richer science and fuel, but every trait stays hidden
// until a scan reveals it, so the map is a decision, not a shopping list.

export const WORLD = { w: 2700, h: 1750 };
export const HOME = { x: 300, y: 880, name: "Port Saffron" };
export const GATE = { x: 2480, y: 320, name: "Lantern Gate", r: 74 };

// trait: what a scan reveals and what landing then does to the coupled resources.
export const TRAITS = {
  geyser:  { label: "FUEL GEYSER",  hint: "land: +38 fuel",        color: "#ffd166" },
  storm:   { label: "GLASS STORM",  hint: "land: hull -14, rich",  color: "#ff7a59" },
  relay:   { label: "OLD RELAY",    hint: "scan range +45% ever",  color: "#7ae0c3" },
  ruins:   { label: "CHART RUINS",  hint: "science x2 here",       color: "#f4a7d8" },
  calm:    { label: "CALM HARBOUR", hint: "land: hull +26",        color: "#9fd8ff" },
  cache:   { label: "DRIFT CACHE",  hint: "land: +22 fuel, +science", color: "#ffe9a8" },
  orchard: { label: "SPORE ORCHARD",hint: "scan charge refills",   color: "#b8e986" },
  vault:   { label: "SEALED VAULT", hint: "needs chain x3 to open",color: "#ffc46b" },
};

// kind drives the procedural surface art in renderer.js.
export const PLANETS = [
  { id: "brine",    name: "Brine",       x: 640,  y: 600,  r: 54, tier: 1, kind: "ocean",  trait: "calm",    science: 60,  fuel: 10, seed: 11, c1: "#2e9db8", c2: "#14586e", c3: "#bfeef2" },
  { id: "cinder",   name: "Cinder",      x: 720,  y: 1140, r: 48, tier: 1, kind: "lava",   trait: "geyser",  science: 70,  fuel: 16, seed: 23, c1: "#e2603a", c2: "#6e2418", c3: "#ffb340" },
  { id: "pale",     name: "Pale Sister", x: 1010, y: 430,  r: 50, tier: 1, kind: "ice",    trait: "cache",   science: 80,  fuel: 8,  seed: 37, c1: "#cfe8ef", c2: "#7fa8ba", c3: "#ffffff" },
  { id: "verdigris",name: "Verdigris",   x: 1180, y: 930,  r: 62, tier: 2, kind: "jungle", trait: "orchard", science: 130, fuel: 14, seed: 41, c1: "#3fae6a", c2: "#17573a", c3: "#d8f2a0" },
  { id: "ostra",    name: "Ostra",       x: 1390, y: 560,  r: 56, tier: 2, kind: "crater", trait: "ruins",   science: 150, fuel: 6,  seed: 53, c1: "#d9a05b", c2: "#8a5a2b", c3: "#ffe2b0" },
  { id: "vesper",   name: "Vesper",      x: 1490, y: 1240, r: 68, tier: 2, kind: "banded", trait: "storm",   science: 190, fuel: 20, seed: 67, c1: "#e8b06a", c2: "#9c5a34", c3: "#fff0d0" },
  { id: "kite",     name: "Kite Station",x: 1700, y: 860,  r: 44, tier: 2, kind: "station",trait: "calm",    science: 40,  fuel: 30, seed: 71, c1: "#f2c14e", c2: "#8a6420", c3: "#fff6da", station: true },
  { id: "nocturne", name: "Nocturne",    x: 1900, y: 400,  r: 72, tier: 3, kind: "ringed", trait: "relay",   science: 280, fuel: 12, seed: 83, c1: "#5fb8a6", c2: "#1f5c50", c3: "#d9fff2" },
  { id: "halcyon",  name: "Halcyon Deep",x: 2050, y: 1300, r: 78, tier: 3, kind: "ocean",  trait: "vault",   science: 340, fuel: 18, seed: 97, c1: "#2a7fd4", c2: "#123f73", c3: "#cfeaff" },
  { id: "emberfall",name: "Emberfall",   x: 2290, y: 760,  r: 60, tier: 3, kind: "lava",   trait: "geyser",  science: 320, fuel: 34, seed: 103, c1: "#f0703a", c2: "#701f10", c3: "#ffd166" },
  { id: "auric",    name: "Auric",       x: 2400, y: 1120, r: 58, tier: 3, kind: "crystal",trait: "ruins",   science: 420, fuel: 10, seed: 113, c1: "#f2c14e", c2: "#96700f", c3: "#fff3c4" },
  { id: "mothlight",name: "Mothlight",   x: 2160, y: 560,  r: 46, tier: 3, kind: "jungle", trait: "orchard", science: 260, fuel: 22, seed: 127, c1: "#7ac74f", c2: "#2f6420", c3: "#f2ffd0" },
];

export const ASTEROIDS = [
  { x: 920, y: 760, r: 120, seed: 5 },
  { x: 1620, y: 1080, r: 140, seed: 9 },
  { x: 2050, y: 880, r: 120, seed: 13 },
];

export const WINDS = [
  { x1: 500, y1: 300, x2: 1500, y2: 300, dx: 26, dy: 6, label: "solar wind ->" },
  { x1: 1300, y1: 1500, x2: 2400, y2: 1500, dx: 30, dy: -4, label: "solar wind ->" },
];

export function planetById(id) { return PLANETS.find((p) => p.id === id); }
export function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
export function tierLabel(tier) { return ["", "INNER", "MIDDLE", "OUTER"][tier]; }
export function nearestPlanet(pos, list) {
  let best = null, bestD = Infinity;
  for (const p of list) { const d = distance(pos, p) - p.r; if (d < bestD) { bestD = d; best = p; } }
  return { planet: best, surfaceDistance: bestD };
}
