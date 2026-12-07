// ship-plume.js — the Ember Moth's thrust plume, scaled by real thrust.
// plumeScale is pure: idle is dark, cruise is a gold tongue, boost is a
// long bright spear with shock diamonds. Drawn in ship-local space.

// level: 0 idle .. 1 full burn. Returns plume geometry in ship units.
export function plumeScale(level, boosting, time = 0) {
  const lv = Math.max(0, Math.min(1, level || 0));
  if (lv <= 0.01) return { length: 0, width: 0, coreLength: 0, alpha: 0, diamonds: 0 };
  const flicker = 1 + Math.sin(time * 38) * 0.09 * lv + Math.sin(time * 61) * 0.04 * lv;
  const length = (14 + 42 * lv * (boosting ? 1.3 : 1)) * flicker;
  return {
    length,
    width: 4 + 10 * lv * (boosting ? 1.2 : 1),
    coreLength: length * 0.56,
    alpha: 0.35 + 0.65 * lv,
    diamonds: boosting ? 4 : 2,
  };
}

// Assumes ctx is translated to the ship, rotated to its heading and scaled.
export function drawShipPlume(ctx, ship, time) {
  const level = ship.thrustLevel !== undefined ? ship.thrustLevel
    : ship.thrusting ? (ship.boosting ? 1 : 0.62) : 0;
  const p = plumeScale(level, ship.boosting, time);
  if (!p.length) return p;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const cone = (len, wid, stops) => {
    const g = ctx.createLinearGradient(-14, 0, -14 - len, 0);
    for (const [at, col] of stops) g.addColorStop(at, col);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-14, -wid / 2);
    ctx.quadraticCurveTo(-14 - len * 0.55, -wid * 0.30, -14 - len, 0);
    ctx.quadraticCurveTo(-14 - len * 0.55, wid * 0.30, -14, wid / 2);
    ctx.closePath(); ctx.fill();
  };
  cone(p.length * 1.18, p.width * 1.7, [
    [0, `rgba(255,140,60,${0.34 * p.alpha})`], [1, "rgba(255,90,40,0)"],
  ]);
  cone(p.length, p.width, [
    [0, `rgba(255,243,196,${0.95 * p.alpha})`],
    [0.38, `rgba(255,179,64,${0.88 * p.alpha})`],
    [1, "rgba(255,90,40,0)"],
  ]);
  cone(p.coreLength, p.width * 0.52, [
    [0, `rgba(255,255,240,${p.alpha})`],
    [0.6, `rgba(122,224,195,${0.55 * p.alpha})`],
    [1, "rgba(122,224,195,0)"],
  ]);
  // shock diamonds riding the core, brighter under boost
  ctx.fillStyle = `rgba(255,246,218,${0.75 * p.alpha})`;
  for (let i = 0; i < p.diamonds; i++) {
    const dx = -20 - i * (p.coreLength / Math.max(2, p.diamonds)) * 0.92;
    const dw = p.width * (0.20 - i * 0.028);
    ctx.beginPath();
    ctx.moveTo(dx - dw * 1.7, 0); ctx.lineTo(dx, -dw);
    ctx.lineTo(dx + dw * 1.7, 0); ctx.lineTo(dx, dw);
    ctx.closePath(); ctx.fill();
  }
  // engine glow at the nozzle
  const glow = ctx.createRadialGradient(-15, 0, 0, -15, 0, p.width * 1.5);
  glow.addColorStop(0, `rgba(255,233,168,${0.8 * p.alpha})`);
  glow.addColorStop(1, "rgba(255,150,50,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(-15, 0, p.width * 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  return p;
}
