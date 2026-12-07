// fuel.js — coupled resources. Fuel, sols (time), hull, scan charge and cargo
// all trade against each other: thrust burns fuel, braking burns more, a scan
// spends charge and sols, landing spends sols and may cost hull. No stat is
// decorative; every number here is read by ship, scanner, refit and the HUD.

export function createResources() {
  return {
    fuel: 100, fuelMax: 100,
    hull: 100, hullMax: 100,
    sols: 240, solsMax: 240,          // the Veil closes at 0
    scanCharge: 100, scanMax: 100,
    science: 0, charts: 0, chartsNeeded: 8,
    cargoValue: 1,                     // refit multiplier on science
    burnRate: 1,                       // refit multiplier on thrust fuel
    scanRange: 340, scanRegen: 9,      // px, charge per second
    hazardShield: 1,                   // refit multiplier on hull damage
    thrustPower: 1,
    sailMode: "drift", sailBurn: 0.5, sailThrust: 0.78, solsTick: 0.95,
  };
}

// Route preview: what a straight burn to a target would cost, shown on the
// chart line so choosing a farther, richer world is a priced decision.
export function routeFuelCost(from, to, res) {
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  return Math.max(1, Math.round((dist / 46) * res.burnRate));
}
export function routeSolsCost(from, to) {
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  return Math.max(1, Math.round(dist / 95));
}
export function canAffordRoute(from, to, res) {
  return routeFuelCost(from, to, res) <= res.fuel;
}

export function burnThrust(res, dt, boosting) {
  const rate = (boosting ? 7.5 : 4.2) * res.burnRate * (res.sailBurn || 1);
  res.fuel = Math.max(0, res.fuel - rate * dt);
  return res.fuel > 0;
}
export function burnBrake(res, dt) {
  res.fuel = Math.max(0, res.fuel - 5.5 * res.burnRate * dt);
}
export function spendScan(res) {
  if (res.scanCharge < 34) return false;
  res.scanCharge -= 34;
  res.sols = Math.max(0, res.sols - 2);
  res.fuel = Math.max(0, res.fuel - 1.5);
  return true;
}
export function tickResources(res, dt, sailing) {
  if (sailing) res.sols = Math.max(0, res.sols - dt * (res.solsTick || 0.55));
  res.scanCharge = Math.min(res.scanMax, res.scanCharge + res.scanRegen * dt);
}
export function damageHull(res, amount) {
  const dealt = amount * res.hazardShield;
  res.hull = Math.max(0, res.hull - dealt);
  return dealt;
}
export function repairHull(res, amount) {
  res.hull = Math.min(res.hullMax, res.hull + amount);
}
export function addFuel(res, amount) {
  const before = res.fuel;
  res.fuel = Math.min(res.fuelMax, res.fuel + amount);
  return res.fuel - before;
}
export function fuelState(res) {
  if (res.fuel <= 0) return "EMPTY";
  if (res.fuel < 18) return "CRITICAL";
  if (res.fuel < 38) return "LOW";
  return "STEADY";
}
export function gradeRun(res, won, chainBest) {
  const score = res.science + res.charts * 120 + Math.round(res.hull) * 2
    + Math.round(res.sols) * 2 + chainBest * 60 + (won ? 600 : 0);
  const grade = !won ? (res.charts >= 6 ? "C" : "D")
    : score >= 3400 ? "S" : score >= 2700 ? "A" : score >= 2100 ? "B" : "C";
  return { score, grade };
}
