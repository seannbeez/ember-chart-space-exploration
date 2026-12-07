// ship.js — the Ember Moth: thrust you can see, drift you must respect.
// Braking costs fuel, giants pull, wind pushes, asteroids scrape.

import { ASTEROIDS, WINDS, PLANETS } from "./planets.js";
import { burnThrust, burnBrake, damageHull } from "./fuel.js";

export function createShip(home) {
  return {
    x: home.x + 90, y: home.y - 40, vx: 0, vy: 0,
    angle: -0.4, thrusting: false, braking: false, boosting: false, thrustLevel: 0,
    trail: [], scrapeCooldown: 0, landedAt: null,
  };
}

export function updateShip(ship, input, res, dt, events) {
  const accel = 150 * res.thrustPower * (res.sailThrust || 1);
  let ax = 0, ay = 0;
  if (input.left) ax -= 1;
  if (input.right) ax += 1;
  if (input.up) ay -= 1;
  if (input.down) ay += 1;
  ship.thrusting = (ax !== 0 || ay !== 0) && res.fuel > 0;
  ship.boosting = ship.thrusting && input.boost;
  const plumeTarget = ship.thrusting ? (ship.boosting ? 1 : 0.62) : 0;
  ship.thrustLevel += (plumeTarget - (ship.thrustLevel || 0)) * Math.min(1, dt * 7);
  if (ship.thrusting) {
    const len = Math.hypot(ax, ay) || 1;
    const power = accel * (ship.boosting ? 1.8 : 1);
    ship.vx += (ax / len) * power * dt;
    ship.vy += (ay / len) * power * dt;
    ship.angle = Math.atan2(ay, ax);
    burnThrust(res, dt, ship.boosting);
    events.push({ type: "thrust", x: ship.x, y: ship.y, angle: ship.angle, boost: ship.boosting });
  }
  ship.braking = input.brake && Math.hypot(ship.vx, ship.vy) > 12 && res.fuel > 0;
  if (ship.braking) {
    const damp = Math.pow(0.12, dt);
    ship.vx *= damp; ship.vy *= damp;
    burnBrake(res, dt);
    events.push({ type: "brake", x: ship.x, y: ship.y });
  }
  // Gravity wells: the two giants bend a careless drift.
  for (const p of PLANETS) {
    if (p.r < 66) continue;
    const dx = p.x - ship.x, dy = p.y - ship.y;
    const d = Math.hypot(dx, dy);
    if (d > p.r + 26 && d < p.r + 230) {
      const pull = 2600 / Math.max(60, d);
      ship.vx += (dx / d) * pull * dt;
      ship.vy += (dy / d) * pull * dt;
    }
  }
  // Solar wind lanes: free speed east, if you plan the route through them.
  for (const w of WINDS) {
    if (ship.x > w.x1 && ship.x < w.x2 && Math.abs(ship.y - w.y1) < 90) {
      ship.vx += w.dx * dt; ship.vy += w.dy * dt;
    }
  }
  // Asteroid fields scrape fast hulls; slow drift threads them safely.
  ship.scrapeCooldown = Math.max(0, ship.scrapeCooldown - dt);
  const speed = Math.hypot(ship.vx, ship.vy);
  for (const field of ASTEROIDS) {
    const d = Math.hypot(ship.x - field.x, ship.y - field.y);
    if (d < field.r && speed > 150 && ship.scrapeCooldown <= 0) {
      const dealt = damageHull(res, 7);
      ship.scrapeCooldown = 1.1;
      ship.vx *= 0.72; ship.vy *= 0.72;
      events.push({ type: "scrape", x: ship.x, y: ship.y, dealt });
    }
  }
  // Drift: almost no friction. The chart punishes a burn you cannot undo.
  ship.vx *= Math.pow(0.985, dt * 60 * 0.016);
  ship.vy *= Math.pow(0.985, dt * 60 * 0.016);
  const cap = ship.boosting ? 340 : 265;
  const sp = Math.hypot(ship.vx, ship.vy);
  if (sp > cap) { ship.vx = ship.vx / sp * cap; ship.vy = ship.vy / sp * cap; }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = Math.max(40, Math.min(2660, ship.x));
  ship.y = Math.max(40, Math.min(1710, ship.y));
  if (!ship.thrusting && sp > 30) ship.angle = Math.atan2(ship.vy, ship.vx);
  ship.trail.push({ x: ship.x, y: ship.y, life: 1 });
  if (ship.trail.length > 42) ship.trail.shift();
  for (const t of ship.trail) t.life -= dt * 0.9;
  ship.trail = ship.trail.filter((t) => t.life > 0);
  return speed;
}

export function shipSpeed(ship) { return Math.hypot(ship.vx, ship.vy); }
export function driftHeading(ship) {
  return Math.round(((Math.atan2(ship.vy, ship.vx) * 180 / Math.PI) + 360) % 360);
}
