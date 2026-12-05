// refit.js — station refits, pick 1 of 3. Every card rewrites real math in
// fuel.js / ship.js / scanner.js; docking also refuels, repairs and breaks
// the Survey Chain, so stopping is itself a priced decision.

import { addFuel, repairHull } from "./fuel.js";
import { breakChain, addLogEntry } from "./log.js";

export const REFITS = [
  { id: "scoop", icon: "◐", name: "ION SCOOP", tag: "burn -28%", detail: "Every thrust and brake costs 28% less fuel. Outer worlds come into reach.",
    apply(res) { res.burnRate *= 0.72; } },
  { id: "lens", icon: "◎", name: "WIDE LENS", tag: "scan +45%", detail: "Scan range +45% and charge returns twice as fast. Reveal before you commit.",
    apply(res) { res.scanRange *= 1.45; res.scanRegen *= 2; } },
  { id: "keel", icon: "⬢", name: "PLATED KEEL", tag: "hull +40", detail: "Hull +40 and storm or scrape damage is halved. Glass storms stop being a veto.",
    apply(res) { res.hullMax += 40; res.hull += 40; res.hazardShield *= 0.5; } },
  { id: "racks", icon: "▦", name: "CHART RACKS", tag: "science +50%", detail: "Every charted world pays 50% more science, chain included.",
    apply(res) { res.cargoValue *= 1.5; } },
  { id: "sails", icon: "➤", name: "DRIFT SAILS", tag: "thrust +35%", detail: "Thrust +35% at the same burn. Cross the chart before the Veil closes.",
    apply(res) { res.thrustPower *= 1.35; } },
  { id: "tanks", icon: "⬣", name: "LONG TANKS", tag: "fuel cap +45", detail: "Tank grows by 45 and fills now. One long outer leg without a station.",
    apply(res) { res.fuelMax += 45; res.fuel += 45; } },
];

export function refitChoices(taken, seed) {
  const pool = REFITS.filter((r) => !taken.has(r.id));
  const picks = [];
  let s = seed * 2654435761 % 4294967296;
  while (picks.length < Math.min(3, pool.length)) {
    s = (s * 1664525 + 1013904223) % 4294967296;
    const pick = pool[s % pool.length];
    if (!picks.includes(pick)) picks.push(pick);
  }
  return picks;
}

export function dockAtStation(res, log, stationName) {
  const fuelGained = addFuel(res, 46);
  repairHull(res, 30);
  res.sols = Math.max(0, res.sols - 6);
  breakChain(log, `docked at ${stationName}`);
  addLogEntry(log, "DOCKED", stationName,
    `+${Math.round(fuelGained)} fuel, hull patched, -6 sols`, "#7ae0c3");
  return fuelGained;
}

export function applyRefit(refit, res, log, taken) {
  refit.apply(res);
  taken.add(refit.id);
  addLogEntry(log, "REFIT", refit.name, refit.tag, "#ffd166");
}
