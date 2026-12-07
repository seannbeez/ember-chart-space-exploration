// routes.js — every leg is priced two ways before you sail it. FAST BURN
// spends fuel to save sols; DRIFT SAIL spends sols to save fuel. Q toggles
// the sail mode and the ship, burn and clock all obey the choice.

export const SAIL_MODES = {
  fast: { id: "fast", label: "FAST BURN", fuelPerPx: 1 / 30, solsPerPx: 1 / 150, burnFactor: 1.6, thrustFactor: 1.35, solsTick: 0.35, color: "#ffb340" },
  drift: { id: "drift", label: "DRIFT SAIL", fuelPerPx: 1 / 72, solsPerPx: 1 / 52, burnFactor: 0.5, thrustFactor: 0.78, solsTick: 0.95, color: "#9fd8ff" },
};

export function routeOptions(from, to, res) {
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const price = (mode) => ({
    mode: mode.id,
    label: mode.label,
    fuel: Math.max(1, Math.round(dist * mode.fuelPerPx * res.burnRate)),
    sols: Math.max(1, Math.round(dist * mode.solsPerPx)),
    arrivalFuel: Math.round(res.fuel - dist * mode.fuelPerPx * res.burnRate),
    afford: dist * mode.fuelPerPx * res.burnRate <= res.fuel,
  });
  return { dist: Math.round(dist), fast: price(SAIL_MODES.fast), drift: price(SAIL_MODES.drift) };
}

export function applySailMode(res, modeId) {
  const mode = SAIL_MODES[modeId] || SAIL_MODES.drift;
  res.sailMode = mode.id;
  res.sailBurn = mode.burnFactor;
  res.sailThrust = mode.thrustFactor;
  res.solsTick = mode.solsTick;
  return mode;
}

export function otherMode(modeId) { return modeId === "fast" ? "drift" : "fast"; }
