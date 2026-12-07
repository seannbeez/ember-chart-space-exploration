// route-planner.js — the priced lane network between great worlds.
// Every leg label on the system map and the best-route banner come from
// the same routeOptions math the HUD and Atlas charge, so a printed
// price is always the price the tank actually pays.

import { planetById, TRAITS } from "./planets.js";
import { routeOptions } from "./routes.js";

export const NETWORK_LEGS = [
  ["brine", "verdigris"], ["pale", "ostra"], ["verdigris", "ostra"],
  ["ostra", "kite"], ["vesper", "kite"], ["kite", "nocturne"],
  ["nocturne", "mothlight"], ["mothlight", "emberfall"],
  ["emberfall", "auric"],
  ["vesper", "halcyon"], ["halcyon", "auric"],
];

export function planLeg(from, to, res, mode) {
  const opts = routeOptions(from, to, res);
  const priced = opts[mode] || opts.drift;
  return {
    from, to, dist: opts.dist, fast: opts.fast, drift: opts.drift,
    fuel: priced.fuel, sols: priced.sols,
    label: `${priced.fuel} fuel`,
  };
}

export function planNetwork(res, mode) {
  return NETWORK_LEGS
    .map(([a, b]) => planLeg(planetById(a), planetById(b), res, mode))
    .filter((leg) => leg.from && leg.to);
}

// The computed banner: waypoint if set, else the scanner's suggestion,
// priced both ways with the cheaper-in-context mode named first.
export function bestRoute(state) {
  const target = state.waypoint && state.waypoint.science !== undefined
    ? state.waypoint : (state.suggestion && state.suggestion.planet);
  if (!target) return null;
  const leg = planLeg(state.ship, target, state.res, state.res.sailMode);
  const pickFast = state.res.sols < 70 || leg.fast.arrivalFuel >= 20;
  return { target, leg, pickFast, priced: pickFast ? leg.fast : leg.drift };
}

export function bestRouteLine(state) {
  const best = bestRoute(state);
  if (!best) return "BEST ROUTE TODAY: Lantern Gate — the chart is complete";
  const trait = state.known.has(best.target.id)
    ? TRAITS[best.target.trait].label : `${best.target.science} science`;
  const mode = best.pickFast ? "⚡FAST" : "DRIFT";
  return `BEST ROUTE TODAY: ${best.target.name} ${mode} ${best.priced.fuel} fuel · ${best.priced.sols} sols — ${trait}`;
}
