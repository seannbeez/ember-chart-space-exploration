// pages.js — three dense chart-table pages the captain can open any time:
// Star Atlas (route costs), Codex (every named discovery, locked or found)
// and Expedition Report (score breakdown). T / C / R open, Esc or click
// closes. Every number is counted live from catalog.js and the run state.

import { VIEW, roundRect } from "./renderer.js";
import { PLANETS, TRAITS } from "./planets.js";
import { routeOptions } from "./routes.js";
import { DISCOVERIES, catalogueStats, footerLine, discoveryState, codexCounts } from "./catalog.js";
import { gradeRun } from "./fuel.js";

const INK = "#0a1e28", PAPER = "#fff6da", AMBER = "#ffb340", GOLD = "#ffd166";
const TEAL = "#7ae0c3", CORAL = "#ff7a59", SKY = "#9fd8ff";

function pageFrame(ctx, title, subtitle) {
  ctx.save();
  ctx.fillStyle = "rgba(2,8,12,0.95)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = "rgba(5,17,24,0.99)";
  roundRect(ctx, 36, 30, VIEW.w - 72, VIEW.h - 60, 16); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.stroke();
  ctx.textAlign = "left";
  ctx.fillStyle = GOLD; ctx.font = "900 40px Georgia, serif";
  ctx.fillText(title, 64, 84);
  ctx.fillStyle = PAPER; ctx.font = "700 21px Georgia, serif";
  ctx.fillText(subtitle, 64, 118);
  ctx.fillStyle = SKY; ctx.font = "800 20px Georgia, serif"; ctx.textAlign = "right";
  ctx.fillText("Esc / click closes", VIEW.w - 64, 84);
  ctx.textAlign = "left";
  // footer scale line, counted from the catalogue
  ctx.fillStyle = AMBER; ctx.font = "900 22px Georgia, serif"; ctx.textAlign = "center";
  ctx.fillText(footerLine(), VIEW.w / 2, VIEW.h - 58);
  ctx.textAlign = "left";
  return { x: 64, y: 150, w: VIEW.w - 128 };
}

function rowBand(ctx, x, y, w, i) {
  if (i % 2 === 0) {
    ctx.fillStyle = "rgba(255,246,218,0.05)";
    roundRect(ctx, x - 10, y - 26, w + 20, 38, 8); ctx.fill();
  }
}

export function drawAtlas(ctx, state) {
  const { x, y, w } = pageFrame(ctx, "STAR ATLAS",
    "Every great world priced both ways from where you float now. Q picks the sail.");
  const rows = PLANETS.map((p) => ({ p, opts: routeOptions(state.ship, p, state.res) }))
    .sort((a, b) => b.p.science / Math.max(4, b.opts.drift.fuel) - a.p.science / Math.max(4, a.opts.drift.fuel));
  const cols = [x, x + 300, x + 520, x + 720, x + 920];
  ctx.fillStyle = SKY; ctx.font = "900 21px Georgia, serif";
  ["WORLD", "⚡ FAST", "DRIFT", "SCIENCE", "STATE"].forEach((h, i) => ctx.fillText(h, cols[i], y));
  let ry = y + 42;
  rows.forEach(({ p, opts }, i) => {
    rowBand(ctx, x, ry, w, i);
    const stateText = state.charted.has(p.id) ? "CHARTED ✓"
      : state.known.has(p.id) ? TRAITS[p.trait].label : "unscanned ?";
    ctx.font = "800 22px Georgia, serif";
    ctx.fillStyle = PAPER; ctx.fillText(p.name, cols[0], ry);
    ctx.fillStyle = AMBER; ctx.fillText(`${opts.fast.fuel} fuel · ${opts.fast.sols} sols`, cols[1], ry);
    ctx.fillStyle = SKY; ctx.fillText(`${opts.drift.fuel} fuel · ${opts.drift.sols} sols`, cols[2], ry);
    ctx.fillStyle = TEAL; ctx.fillText(`${p.science}`, cols[3], ry);
    ctx.fillStyle = state.charted.has(p.id) ? GOLD : PAPER;
    ctx.font = "800 20px Georgia, serif";
    ctx.fillText(stateText, cols[4], ry);
    ry += 40;
  });
  // summary strip, computed from the same priced rows above
  const open = rows.filter(({ p }) => !state.charted.has(p.id));
  const bestValue = open[0];
  const cheapest = [...open].sort((a, b) => a.opts.drift.fuel - b.opts.drift.fuel)[0];
  const richest = [...open].sort((a, b) => b.p.science - a.p.science)[0];
  const cards = [
    ["BEST VALUE", bestValue ? `${bestValue.p.name} · ${bestValue.p.science} sci / ${bestValue.opts.drift.fuel} drift fuel` : "chart complete"],
    ["CHEAPEST DRIFT", cheapest ? `${cheapest.p.name} · ${cheapest.opts.drift.fuel} fuel · ${cheapest.opts.drift.sols} sols` : "chart complete"],
    ["RICHEST LEFT", richest ? `${richest.p.name} · ${richest.p.science} science` : "chart complete"],
  ];
  const cardW = (w - 24) / 3;
  cards.forEach(([head, body], i) => {
    const cx0 = x + i * (cardW + 12);
    ctx.fillStyle = "rgba(255,179,64,0.13)";
    roundRect(ctx, cx0, ry, cardW, 46, 10); ctx.fill();
    ctx.fillStyle = AMBER; ctx.font = "900 20px Georgia, serif";
    ctx.fillText(head, cx0 + 14, ry + 21);
    ctx.fillStyle = PAPER; ctx.font = "700 20px Georgia, serif";
    ctx.fillText(body, cx0 + 14, ry + 42);
  });
  ctx.restore();
}

export function drawCodex(ctx, state) {
  const counts = codexCounts(state.known, state.charted, state.sectors);
  const { x, y, w } = pageFrame(ctx, "CODEX OF FINDS",
    `${counts.revealed} revealed · ${counts.rumoured} rumoured · ${counts.locked} locked of ${counts.total} named discoveries.`);
  const ordered = [...DISCOVERIES].sort((a, b) => {
    const rank = (f) => ({ revealed: 0, rumoured: 1, locked: 2 })[discoveryState(f, state.known, state.charted, state.sectors)];
    return rank(a) - rank(b) || b.science - a.science;
  });
  let ry = y + 6;
  const shown = [...ordered.filter((f) => discoveryState(f, state.known, state.charted, state.sectors) !== "locked").slice(0, 9),
    ...ordered.filter((f) => discoveryState(f, state.known, state.charted, state.sectors) === "locked").slice(0, 4)];
  shown.forEach((find, i) => {
    rowBand(ctx, x, ry, w, i);
    const st = discoveryState(find, state.known, state.charted, state.sectors);
    ctx.font = "800 22px Georgia, serif";
    if (st === "locked") {
      ctx.fillStyle = "#8fb6c4";
      ctx.fillText("🔒 ??? — sector still veiled", x, ry);
      ctx.fillStyle = AMBER; ctx.textAlign = "right";
      ctx.fillText(`${find.science} sci`, x + w, ry); ctx.textAlign = "left";
    } else {
      ctx.fillStyle = st === "revealed" ? GOLD : PAPER;
      ctx.fillText(find.name, x, ry);
      ctx.fillStyle = SKY; ctx.font = "700 20px Georgia, serif";
      ctx.fillText(find.note, x + 380, ry);
      ctx.fillStyle = TEAL; ctx.font = "900 22px Georgia, serif"; ctx.textAlign = "right";
      ctx.fillText(`${find.science}`, x + w, ry); ctx.textAlign = "left";
    }
    ry += 40;
  });
  ctx.fillStyle = PAPER; ctx.font = "700 21px Georgia, serif";
  ctx.fillText(`Scan a great world to reveal its five finds. ${counts.total - counts.revealed} still wait in the dark.`, x, ry + 14);
  // reveal progress: teal revealed, amber rumoured, dark still locked
  const barY = ry + 30;
  ctx.fillStyle = "rgba(255,246,218,0.14)";
  roundRect(ctx, x, barY, w, 16, 8); ctx.fill();
  ctx.fillStyle = TEAL;
  roundRect(ctx, x, barY, Math.max(16, w * counts.revealed / counts.total), 16, 8); ctx.fill();
  ctx.fillStyle = AMBER;
  const rumX = x + w * counts.revealed / counts.total;
  roundRect(ctx, rumX, barY, Math.max(0, w * counts.rumoured / counts.total), 16, 8); ctx.fill();
  ctx.restore();
}

export function drawReport(ctx, state) {
  const res = state.res;
  const counts = codexCounts(state.known, state.charted, state.sectors);
  const stats = catalogueStats();
  const won = res.charts >= res.chartsNeeded;
  const { score, grade } = gradeRun(res, won, state.log.chainBest);
  const { x, y, w } = pageFrame(ctx, "EXPEDITION REPORT",
    `Captain of the Ember Moth — ${res.charts}/${res.chartsNeeded} worlds charted, ${stats.systems} systems on the chart.`);
  const rows = [
    ["Science charted", `${res.science}`],
    ["Worlds charted", `${res.charts} / ${res.chartsNeeded} great · ${stats.worlds} in catalogue`],
    ["Discoveries revealed", `${counts.revealed} / ${counts.total} named finds`],
    ["Best survey chain", `x${state.log.chainBest} (sectors: ${state.sectors.outer ? "all open" : state.sectors.middle ? "Reach open" : "inner only"})`],
    ["Fuel / hull / sols", `${Math.floor(res.fuel)} · ${Math.round(res.hull)} · ${Math.ceil(res.sols)}`],
    ["Sail mode", res.sailMode === "fast" ? "FAST BURN — fuel for sols" : "DRIFT SAIL — sols for fuel"],
    ["Score so far", `${score}`],
    ["Gate progress", `${res.charts} of ${res.chartsNeeded} — ${res.chartsNeeded - res.charts} worlds to the Lantern Gate`],
  ];
  let ry = y + 16;
  rows.forEach(([label, value], i) => {
    rowBand(ctx, x, ry, w, i);
    ctx.fillStyle = "#cfe8ef"; ctx.font = "700 23px Georgia, serif";
    ctx.fillText(label, x, ry);
    ctx.fillStyle = GOLD; ctx.font = "900 25px Georgia, serif"; ctx.textAlign = "right";
    ctx.fillText(value, x + w, ry); ctx.textAlign = "left";
    ry += 48;
  });
  ctx.fillStyle = TEAL; ctx.font = "800 22px Georgia, serif";
  ctx.fillText(won ? "The Lantern Gate is open — fly north-east to finish the voyage."
    : `Next: ${state.objective || "sail east, scan, land"}`, x, ry + 22);
  // lower half: recent log beside live catalogue counts, no dead panel
  const colY = ry + 64;
  ctx.fillStyle = GOLD; ctx.font = "900 21px Georgia, serif";
  ctx.fillText("RECENT LOG", x, colY);
  ctx.fillText("CATALOGUE", x + 600, colY);
  ctx.font = "700 20px Georgia, serif";
  state.log.entries.slice(0, 3).forEach((entry, i) => {
    ctx.fillStyle = entry.color;
    ctx.fillText(`${entry.kind} · ${entry.title}`, x, colY + 32 + i * 30);
  });
  const catLines = [
    `${stats.systems} systems · ${stats.worlds} worlds · ${stats.discoveries} finds`,
    `${counts.revealed} revealed · ${counts.rumoured} rumoured · ${counts.locked} locked`,
    `${state.known.size} of ${stats.greatWorlds} great worlds scanned`,
  ];
  ctx.fillStyle = PAPER;
  catLines.forEach((line, i) => ctx.fillText(line, x + 600, colY + 32 + i * 30));
  ctx.restore();
}

export function drawPage(ctx, state) {
  if (state.page === "atlas") drawAtlas(ctx, state);
  else if (state.page === "codex") drawCodex(ctx, state);
  else if (state.page === "report") drawReport(ctx, state);
}
