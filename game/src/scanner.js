// scanner.js — a scan that answers: E sweeps a ring out from the Moth;
// when it touches a world the trait is revealed and the route repriced.

import { TRAITS, distance } from "./planets.js";
import { planetReachable } from "./sectors.js";
import { spendScan, routeFuelCost } from "./fuel.js";
import { revealTrait, addLogEntry } from "./log.js";

export function createScanner() {
  return { active: false, ring: 0, targetId: null, pulses: [] };
}

// Three staggered rings roll off a revealed world, each starting a
// beat after the last; updateScanner ages delay first, then life.
export function createRipples(x, y, r, color) {
  return [0, 1, 2].map((i) => ({
    x, y, r: r * (0.55 + i * 0.3), life: 1, delay: i * 0.22, color,
  }));
}

export function startScan(scanner, ship, res, planets, known) {
  const inRange = planets
    .filter((p) => !known.has(p.id) && distance(ship, p) - p.r <= res.scanRange)
    .sort((a, b) => distance(ship, a) - distance(ship, b));
  if (!inRange.length) return { ok: false, why: "no unscanned world in range" };
  if (!spendScan(res)) return { ok: false, why: "scan charge low — wait or find an orchard" };
  scanner.active = true;
  scanner.ring = 0;
  scanner.targetId = inRange[0].id;
  return { ok: true, target: inRange[0] };
}

export function updateScanner(scanner, ship, res, planets, known, log, dt, events) {
  for (const pulse of scanner.pulses) {
    if (pulse.delay > 0) pulse.delay -= dt;
    else pulse.life -= dt * 0.85;
  }
  scanner.pulses = scanner.pulses.filter((p) => p.life > 0);
  if (!scanner.active) return null;
  scanner.ring += 520 * dt;
  const target = planets.find((p) => p.id === scanner.targetId);
  if (!target) { scanner.active = false; return null; }
  if (scanner.ring >= distance(ship, target)) {
    scanner.active = false;
    known.add(target.id);
    const trait = TRAITS[target.trait];
    revealTrait(log, target, trait);
    scanner.pulses.push(...createRipples(target.x, target.y, target.r, trait.color));
    events.push({ type: "scanReveal", planet: target, trait });
    return target;
  }
  if (scanner.ring > res.scanRange + 160) scanner.active = false;
  return null;
}

// After a reveal, suggest the move the discovery just changed.
export function suggestNextRoute(ship, res, planets, charted, known, sectors) {
  const open = planets.filter((p) => !charted.has(p.id) && !p.station
    && (!sectors || planetReachable(sectors, p)));
  if (!open.length) return null;
  const scored = open.map((p) => {
    const cost = routeFuelCost(ship, p, res);
    let score = p.science / Math.max(6, cost);
    if (res.fuel < 34 && known.has(p.id) && (p.trait === "geyser" || p.trait === "cache")) score *= 3.2;
    if (res.hull < 42 && known.has(p.id) && p.trait === "calm") score *= 2.6;
    if (known.has(p.id) && p.trait === "ruins") score *= 1.7;
    if (known.has(p.id) && p.trait === "storm" && res.hull < 55) score *= 0.35;
    if (!known.has(p.id)) score *= 0.82; // unscanned is a gamble, priced as one
    return { planet: p, cost, score };
  }).sort((a, b) => b.score - a.score);
  return scored[0];
}

export function scanHint(ship, res, planets, known) {
  const near = planets.filter((p) => !known.has(p.id) && distance(ship, p) - p.r <= res.scanRange);
  if (near.length) return `E  SCAN ${near[0].name.toUpperCase()}`;
  return `scan range ${Math.round(res.scanRange)} — close on a world`;
}

export function noteScanFailed(log, why) {
  addLogEntry(log, "SCAN", "No answer", why, "#9fd8ff");
}
