// nebula-backdrop.js — procedural night-blue gas clouds and three
// parallax star layers behind every scene. Seeded, so the chart sky is
// the same sky on every voyage; gold dust and teal wash only.

import { seeded } from "./planet-renderer.js";

const CLOUDS = (() => {
  const rand = seeded(20261207);
  const hues = ["rgba(24,72,110,", "rgba(18,96,104,", "rgba(120,84,32,", "rgba(30,52,120,"];
  return Array.from({ length: 14 }, (_, i) => ({
    x: rand() * 2900, y: rand() * 1900,
    r: 190 + rand() * 340,
    depth: 0.32 + (i % 3) * 0.14,
    hue: hues[i % hues.length],
    puffs: Array.from({ length: 7 }, () => ({
      dx: (rand() - 0.5) * 1.15, dy: (rand() - 0.5) * 0.62,
      s: 0.34 + rand() * 0.5, a: 0.05 + rand() * 0.09,
    })),
  }));
})();

const STAR_LAYERS = [0.22, 0.48, 0.78].map((depth, layer) => {
  const rand = seeded(9100 + layer * 733);
  return {
    depth,
    stars: Array.from({ length: 150 - layer * 34 }, () => ({
      x: rand() * 2700, y: rand() * 1750,
      r: 0.6 + layer * 0.55 + rand() * (0.8 + layer * 0.7),
      warm: rand() > 0.68, teal: rand() > 0.86,
      tw: rand() * Math.PI * 2,
    })),
  };
});

export function drawNebulaBackdrop(ctx, rect, cam, time) {
  const base = ctx.createLinearGradient(rect.x, rect.y, rect.x + rect.w * 0.4, rect.y + rect.h);
  base.addColorStop(0, "#050f22");
  base.addColorStop(0.55, "#071a2e");
  base.addColorStop(1, "#0a2233");
  ctx.fillStyle = base;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const cloud of CLOUDS) {
    const sx = rect.x + rect.w / 2 + (cloud.x - cam.x) * cloud.depth;
    const sy = rect.y + rect.h / 2 + (cloud.y - cam.y) * cloud.depth;
    if (sx < rect.x - cloud.r * 1.6 || sx > rect.x + rect.w + cloud.r * 1.6 ||
        sy < rect.y - cloud.r || sy > rect.y + rect.h + cloud.r) continue;
    for (const puff of cloud.puffs) {
      const px = sx + puff.dx * cloud.r, py = sy + puff.dy * cloud.r;
      const pr = cloud.r * puff.s;
      const g = ctx.createRadialGradient(px, py, 0, px, py, pr);
      g.addColorStop(0, cloud.hue + puff.a + ")");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(px, py, pr, pr * 0.62, -0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  for (const layer of STAR_LAYERS) {
    for (const star of layer.stars) {
      const sx = rect.x + (((star.x - cam.x * layer.depth) % rect.w) + rect.w) % rect.w;
      const sy = rect.y + (((star.y - cam.y * layer.depth) % rect.h) + rect.h) % rect.h;
      const alpha = 0.38 + 0.42 * (0.5 + 0.5 * Math.sin(time * 2 + star.tw));
      ctx.fillStyle = star.teal ? `rgba(122,224,195,${alpha})`
        : star.warm ? `rgba(255,214,150,${alpha})` : `rgba(214,236,248,${alpha})`;
      ctx.beginPath(); ctx.arc(sx, sy, star.r, 0, Math.PI * 2); ctx.fill();
      if (star.r > 2.4) { // gold sparkle cross on the brightest few
        ctx.strokeStyle = `rgba(255,209,102,${alpha * 0.4})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(sx - star.r * 2.6, sy); ctx.lineTo(sx + star.r * 2.6, sy);
        ctx.moveTo(sx, sy - star.r * 2.6); ctx.lineTo(sx, sy + star.r * 2.6);
        ctx.stroke();
      }
    }
  }
}
