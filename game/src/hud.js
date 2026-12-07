// hud.js — the chart-table HUD: framed zones around the sailing view.
// Top: mission + Veil deadline. Left: giant fuel figure, hull, scan, charts,
// chain. Right: the discovery log. Bottom: keys and the next suggested move.
// Title, refit draft and the diagnostic end screen live here too.

import { VIEW, roundRect } from "./renderer.js";
import { PLANETS, GATE, HOME, WORLD, TRAITS } from "./planets.js";
import { routeOptions, SAIL_MODES } from "./routes.js";
import { SECTORS, sectorOpen, unlockHint } from "./sectors.js";
import { fuelState } from "./fuel.js";
import { chainLabel, nextChainHint } from "./log.js";
import { shipSpeed, driftHeading } from "./ship.js";

const INK = "#0a1e28", PAPER = "#fff6da", AMBER = "#ffb340", GOLD = "#ffd166";
const TEAL = "#7ae0c3", CORAL = "#ff7a59", SKY = "#9fd8ff";

export function drawHud(ctx, state, time) {
  drawTopBar(ctx, state);
  drawLeftRail(ctx, state);
  drawLogRail(ctx, state);
  drawBottomBar(ctx, state);
  if (state.mode === "title") drawTitle(ctx, state, time);
  if (state.mode === "refit") drawRefitDraft(ctx, state);
  if (state.mode === "end") drawEndScreen(ctx, state);
  if (state.banner && state.banner.life > 0) drawBanner(ctx, state.banner);
  if (state.popup && state.mode === "play") drawPopup(ctx, state.popup);
}

function drawPopup(ctx, popup) {
  const cx = VIEW.left + (VIEW.w - VIEW.left - VIEW.right) / 2;
  const w = 620, x = cx - w / 2, y = VIEW.top + 14;
  ctx.save();
  ctx.globalAlpha = Math.min(1, popup.life);
  panel(ctx, x, y, w, 86, popup.color || GOLD);
  ctx.textAlign = "center";
  ctx.fillStyle = popup.color || GOLD; ctx.font = "900 26px Georgia, serif";
  ctx.fillText(popup.title, cx, y + 34);
  ctx.fillStyle = PAPER; ctx.font = "700 17px Georgia, serif";
  ctx.fillText(popup.detail, cx, y + 59);
  ctx.fillStyle = SKY; ctx.font = "800 14px Georgia, serif";
  ctx.fillText(popup.sub || "", cx, y + 79);
  ctx.restore();
}

function panel(ctx, x, y, w, h, stroke) {
  ctx.fillStyle = "rgba(10,30,40,0.94)";
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = stroke || "rgba(255,209,102,0.55)"; ctx.lineWidth = 2; ctx.stroke();
}

function drawTopBar(ctx, state) {
  const res = state.res;
  panel(ctx, 8, 8, VIEW.w - 16, 90, GOLD);
  ctx.textAlign = "left";
  ctx.fillStyle = GOLD; ctx.font = "900 30px Georgia, serif";
  ctx.fillText("EMBER CHART", 22, 44);
  ctx.fillStyle = PAPER; ctx.font = "700 15.5px Georgia, serif";
  ctx.fillText(`Chart ${res.chartsNeeded} worlds · chain opens sectors · reach the Lantern Gate`, 22, 72);
  // giant resource strip: every number the route hangs on, thumbnail-legible
  const stats = [
    ["FUEL", `${Math.floor(res.fuel)}`, res.fuel < 18 ? CORAL : AMBER, res.fuel / res.fuelMax],
    ["HULL", `${Math.round(res.hull)}`, res.hull < 35 ? CORAL : TEAL, res.hull / res.hullMax],
    ["SOLS", `${Math.ceil(res.sols)}`, res.sols < 45 ? CORAL : GOLD, res.sols / res.solsMax],
    ["WORLDS", `${res.charts}/${res.chartsNeeded}`, GOLD, res.charts / res.chartsNeeded],
    ["SCIENCE", `${res.science}`, TEAL, Math.min(1, res.science / 2000)],
    ["CHAIN", `x${state.log.chain}`, AMBER, state.log.chain / 5],
  ];
  let x = 470;
  for (const [label, value, color, frac] of stats) {
    ctx.fillStyle = PAPER; ctx.font = "800 13px Georgia, serif"; ctx.textAlign = "left";
    ctx.fillText(label, x, 32);
    ctx.fillStyle = color; ctx.font = "900 38px Georgia, serif";
    ctx.fillText(value, x, 72);
    ctx.fillStyle = "rgba(255,246,218,0.16)";
    roundRect(ctx, x, 80, 96, 8, 4); ctx.fill();
    ctx.fillStyle = color;
    const fw = Math.max(0, Math.min(1, frac)) * 96;
    if (fw > 4) { roundRect(ctx, x, 80, fw, 8, 4); ctx.fill(); }
    x += 130;
  }
  ctx.textAlign = "left";
}

function gauge(ctx, x, y, w, label, value, max, color, big) {
  ctx.fillStyle = PAPER; ctx.font = "800 14px Georgia, serif"; ctx.textAlign = "left";
  ctx.fillText(label, x, y);
  ctx.textAlign = "right";
  ctx.fillStyle = color; ctx.font = big ? "900 30px Georgia, serif" : "800 17px Georgia, serif";
  ctx.fillText(`${Math.round(value)}`, x + w, y + (big ? 6 : 0));
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(255,246,218,0.16)";
  roundRect(ctx, x, y + 8, w, big ? 16 : 11, 5); ctx.fill();
  ctx.fillStyle = color;
  const fill = Math.max(0, Math.min(1, value / max)) * w;
  if (fill > 4) { roundRect(ctx, x, y + 8, fill, big ? 16 : 11, 5); ctx.fill(); }
}

function drawLeftRail(ctx, state) {
  const res = state.res;
  panel(ctx, 8, VIEW.top + 6, VIEW.left - 16, VIEW.h - VIEW.top - VIEW.bottom - 12);
  const x = 22, w = VIEW.left - 44;
  let y = VIEW.top + 36;
  ctx.textAlign = "left";
  ctx.fillStyle = GOLD; ctx.font = "900 17px Georgia, serif";
  ctx.fillText("CONTRACT", x, y); y += 28;
  const contract = [
    [`Chart worlds`, `${res.charts} / ${res.chartsNeeded}`, res.charts >= res.chartsNeeded],
    [`Chain x2 → Reach`, `x${state.log.chainBest}`, state.sectors.middle],
    [`Chain x3 → Outer`, `x${state.log.chainBest}`, state.sectors.outer],
    [`Lantern Gate`, res.charts >= res.chartsNeeded ? "OPEN" : "locked", res.charts >= res.chartsNeeded],
  ];
  for (const [label, value, done] of contract) {
    ctx.fillStyle = done ? TEAL : PAPER; ctx.font = "800 15px Georgia, serif";
    ctx.fillText(done ? "✓" : "○", x, y);
    ctx.fillStyle = PAPER; ctx.font = "700 13.5px Georgia, serif";
    ctx.fillText(label, x + 22, y);
    ctx.fillStyle = done ? TEAL : GOLD; ctx.font = "900 14.5px Georgia, serif"; ctx.textAlign = "right";
    ctx.fillText(value, x + w, y); ctx.textAlign = "left";
    y += 24;
  }
  y += 6;
  ctx.fillStyle = GOLD; ctx.font = "900 17px Georgia, serif";
  ctx.fillText("SECTORS", x, y); y += 28;
  for (const sector of SECTORS) {
    const open = sectorOpen(state.sectors, sector);
    ctx.fillStyle = open ? "rgba(122,224,195,0.16)" : "rgba(255,179,64,0.14)";
    roundRect(ctx, x, y - 18, w, 40, 8); ctx.fill();
    ctx.fillStyle = open ? TEAL : AMBER; ctx.font = "900 14.5px Georgia, serif";
    ctx.fillText(open ? `OPEN · ${sector.name}` : `🔒 ${sector.name}`, x + 9, y);
    ctx.fillStyle = PAPER; ctx.font = "700 12.5px Georgia, serif";
    ctx.fillText(open ? sector.tag : (sector.id === "outer" ? "chain x3 opens it" : "chain x2 opens it"), x + 9, y + 18);
    y += 47;
  }
  y += 2;
  ctx.fillStyle = GOLD; ctx.font = "900 17px Georgia, serif";
  ctx.fillText("SAIL MODE  (Q)", x, y); y += 28;
  for (const mode of [SAIL_MODES.fast, SAIL_MODES.drift]) {
    const active = res.sailMode === mode.id;
    ctx.fillStyle = active ? "rgba(255,179,64,0.9)" : "rgba(255,246,218,0.10)";
    roundRect(ctx, x, y - 18, w, 40, 8); ctx.fill();
    ctx.fillStyle = active ? INK : mode.color; ctx.font = "900 15.5px Georgia, serif";
    ctx.fillText(`${active ? "▶ " : ""}${mode.label}`, x + 9, y);
    ctx.fillStyle = active ? INK : PAPER; ctx.font = "700 12.5px Georgia, serif";
    ctx.fillText(mode.id === "fast" ? "fuel for sols · thrust +35%" : "sols for fuel · burn halved", x + 9, y + 18);
    y += 47;
  }
  ctx.fillStyle = state.log.chain >= 3 ? "rgba(255,179,64,0.92)" : "rgba(255,246,218,0.13)";
  roundRect(ctx, x, y, w, 50, 10); ctx.fill();
  ctx.fillStyle = state.log.chain >= 3 ? INK : GOLD;
  ctx.font = "900 18px Georgia, serif"; ctx.textAlign = "center";
  ctx.fillText(chainLabel(state.log), x + w / 2, y + 23);
  ctx.font = "700 13px Georgia, serif";
  ctx.fillText(nextChainHint(state.log), x + w / 2, y + 42);
  ctx.textAlign = "left"; y += 62;
  ctx.fillStyle = SKY; ctx.font = "700 14px Georgia, serif";
  ctx.fillText(`drift ${Math.round(shipSpeed(state.ship))} kn · heading ${driftHeading(state.ship)}°`, x, y);
  drawMinimap(ctx, state, x, y + 10, w, 88);
}

function drawMinimap(ctx, state, x, y, w, h) {
  ctx.fillStyle = "rgba(6,18,24,0.95)";
  roundRect(ctx, x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = "rgba(159,216,255,0.6)"; ctx.lineWidth = 1.6; ctx.stroke();
  const px = (wx) => x + 8 + (wx / WORLD.w) * (w - 16);
  const py = (wy) => y + 8 + (wy / WORLD.h) * (h - 16);
  ctx.fillStyle = PAPER; ctx.font = "800 11.5px Georgia, serif";
  ctx.fillText("THE CHART", x + 9, y + 17);
  for (const p of PLANETS) {
    ctx.fillStyle = state.charted.has(p.id) ? GOLD : state.known.has(p.id) ? TEAL : "#cfe8ef";
    ctx.beginPath(); ctx.arc(px(p.x), py(p.y), p.tier + 2.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(px(GATE.x), py(GATE.y), 8, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.arc(px(HOME.x), py(HOME.y), 5, 0, Math.PI * 2); ctx.fill();
  // ship marker with heading tick
  const sx = px(state.ship.x), sy = py(state.ship.y);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(sx, sy, 4.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(sx, sy);
  ctx.lineTo(sx + Math.cos(state.ship.angle) * 13, sy + Math.sin(state.ship.angle) * 13); ctx.stroke();
  if (state.suggestion) {
    ctx.strokeStyle = "rgba(255,209,102,0.8)"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(sx, sy);
    ctx.lineTo(px(state.suggestion.planet.x), py(state.suggestion.planet.y)); ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawLogRail(ctx, state) {
  const x0 = VIEW.w - VIEW.right + 8;
  panel(ctx, x0, VIEW.top + 6, VIEW.right - 16, VIEW.h - VIEW.top - VIEW.bottom - 12);
  // target / decision panel: both route prices before departure
  const target = state.waypoint && state.waypoint.science !== undefined
    ? state.waypoint : (state.suggestion && state.suggestion.planet);
  let y = VIEW.top + 34;
  ctx.textAlign = "left";
  ctx.fillStyle = GOLD; ctx.font = "900 15px Georgia, serif";
  ctx.fillText("TARGET", x0 + 14, y); y += 30;
  if (target) {
    const opts = routeOptions(state.ship, target, state.res);
    const trait = TRAITS[target.trait];
    ctx.fillStyle = PAPER; ctx.font = "900 27px Georgia, serif";
    ctx.fillText(target.name.toUpperCase(), x0 + 14, y); y += 24;
    ctx.fillStyle = state.known.has(target.id) ? trait.color : SKY;
    ctx.font = "800 13px Georgia, serif";
    ctx.fillText(state.known.has(target.id) ? `${trait.label} · ${trait.hint}` : `unscanned · ${target.science} science if charted`, x0 + 14, y); y += 28;
    for (const opt of [opts.fast, opts.drift]) {
      const active = state.res.sailMode === opt.mode;
      ctx.fillStyle = active ? "rgba(255,179,64,0.9)" : "rgba(255,246,218,0.10)";
      roundRect(ctx, x0 + 12, y - 18, VIEW.right - 40, 34, 8); ctx.fill();
      ctx.fillStyle = active ? INK : PAPER; ctx.font = "900 15px Georgia, serif";
      ctx.fillText(`${opt.mode === "fast" ? "⚡FAST" : "DRIFT"}  FUEL ${opt.fuel} · ${opt.sols} SOLS`, x0 + 22, y + 4);
      y += 42;
    }
    ctx.fillStyle = SKY; ctx.font = "700 13.5px Georgia, serif";
    ctx.fillText(`arrival fuel ${opts[state.res.sailMode].arrivalFuel} · Q switches sail`, x0 + 14, y); y += 26;
  } else {
    ctx.fillStyle = PAPER; ctx.font = "700 15px Georgia, serif";
    ctx.fillText("Gate run — no target left", x0 + 14, y); y += 30;
  }
  ctx.fillStyle = GOLD; ctx.font = "900 20px Georgia, serif";
  ctx.fillText("DISCOVERY LOG", x0 + 14, y + 8);
  ctx.strokeStyle = "rgba(255,209,102,0.5)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x0 + 14, y + 18); ctx.lineTo(x0 + VIEW.right - 30, y + 18); ctx.stroke();
  y += 48;
  if (!state.log.entries.length) {
    ctx.fillStyle = PAPER; ctx.font = "700 15px Georgia, serif";
    wrapText(ctx, "Nothing charted yet. Scan a world, then land to write the first line.", x0 + 14, y, VIEW.right - 44, 21);
  }
  for (const entry of state.log.entries.slice(0, 4)) {
    if (y > VIEW.h - VIEW.bottom - 320) break;
    ctx.fillStyle = entry.color; ctx.font = "900 12.5px Georgia, serif";
    ctx.fillText(entry.kind, x0 + 14, y);
    ctx.fillStyle = PAPER; ctx.font = "800 16.5px Georgia, serif";
    ctx.fillText(entry.title, x0 + 14, y + 19);
    ctx.fillStyle = "#cfe8ef"; ctx.font = "700 13px Georgia, serif";
    const used = wrapText(ctx, entry.detail, x0 + 14, y + 37, VIEW.right - 44, 16);
    y += 44 + used * 16;
  }
  // chart checklist: every world, its state, at a glance
  const cy0 = VIEW.h - VIEW.bottom - 252;
  ctx.fillStyle = GOLD; ctx.font = "900 15px Georgia, serif"; ctx.textAlign = "left";
  ctx.fillText("THE TWELVE WORLDS", x0 + 14, cy0);
  PLANETS.forEach((p, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const px = x0 + 14 + col * 118, py = cy0 + 22 + row * 24;
    ctx.fillStyle = state.charted.has(p.id) ? GOLD : state.known.has(p.id) ? TEAL : "#8fb6c4";
    ctx.beginPath(); ctx.arc(px + 5, py - 5, 5, 0, Math.PI * 2); ctx.fill();
    ctx.font = "700 13.5px Georgia, serif";
    ctx.fillText(p.name, px + 16, py);
  });
  // objective footer inside the rail
  const oy = VIEW.h - VIEW.bottom - 62;
  ctx.fillStyle = "rgba(255,179,64,0.16)";
  roundRect(ctx, x0 + 10, oy, VIEW.right - 36, 48, 9); ctx.fill();
  ctx.fillStyle = GOLD; ctx.font = "900 14px Georgia, serif";
  ctx.fillText("NEXT MOVE", x0 + 20, oy + 20);
  ctx.fillStyle = PAPER; ctx.font = "700 14.5px Georgia, serif";
  wrapText(ctx, state.objective || "sail east, scan, land", x0 + 20, oy + 38, VIEW.right - 56, 16);
}

function drawBottomBar(ctx, state) {
  panel(ctx, 8, VIEW.h - VIEW.bottom + 6, VIEW.w - 16, VIEW.bottom - 12);
  ctx.textAlign = "left";
  const keys = [
    ["W A S D", "thrust"], ["SHIFT", "boost"], ["SPACE", "brake"],
    ["E", "scan"], ["F", "land"], ["Q", "fast/drift"], ["CLICK", "course"], ["M", state.audio.muted ? "unmute" : "mute"],
  ];
  let x = 22;
  for (const [key, label] of keys) {
    ctx.font = "900 15px Georgia, serif";
    const kw = ctx.measureText(key).width + 16;
    ctx.fillStyle = "rgba(255,246,218,0.14)";
    roundRect(ctx, x, VIEW.h - VIEW.bottom + 14, kw, 26, 6); ctx.fill();
    ctx.strokeStyle = "rgba(255,209,102,0.6)"; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = GOLD; ctx.textAlign = "center";
    ctx.fillText(key, x + kw / 2, VIEW.h - VIEW.bottom + 32);
    ctx.textAlign = "left"; ctx.fillStyle = PAPER; ctx.font = "700 15px Georgia, serif";
    ctx.fillText(label, x + kw + 7, VIEW.h - VIEW.bottom + 32);
    x += kw + ctx.measureText(label).width + 30;
  }
  ctx.textAlign = "right";
  ctx.fillStyle = state.hintColor || TEAL; ctx.font = "900 17px Georgia, serif";
  ctx.fillText(state.hint || "", VIEW.w - 22, VIEW.h - VIEW.bottom + 33);
  ctx.textAlign = "left";
}

function drawBanner(ctx, banner) {
  const alpha = Math.min(1, banner.life);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.font = "900 54px Georgia, serif";
  ctx.lineWidth = 9; ctx.strokeStyle = "rgba(8,22,29,0.92)";
  const cx = VIEW.left + (VIEW.w - VIEW.left - VIEW.right) / 2;
  ctx.strokeText(banner.text, cx, 252);
  ctx.fillStyle = banner.color || GOLD;
  ctx.fillText(banner.text, cx, 252);
  if (banner.sub) {
    ctx.font = "800 21px Georgia, serif";
    ctx.lineWidth = 6; ctx.strokeText(banner.sub, cx, 286);
    ctx.fillStyle = PAPER; ctx.fillText(banner.sub, cx, 286);
  }
  ctx.restore();
}

function drawTitle(ctx, state, time) {
  const cx = VIEW.left + (VIEW.w - VIEW.left - VIEW.right) / 2;
  ctx.save();
  ctx.fillStyle = "rgba(6,18,24,0.72)";
  ctx.fillRect(VIEW.left, VIEW.top, VIEW.w - VIEW.left - VIEW.right, VIEW.h - VIEW.top - VIEW.bottom);
  panel(ctx, cx - 330, 128, 660, 470, GOLD);
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD; ctx.font = "900 66px Georgia, serif";
  ctx.fillText("EMBER CHART", cx, 212);
  ctx.fillStyle = PAPER; ctx.font = "italic 700 20px Georgia, serif";
  ctx.fillText("Chart 8 worlds. Reach the Lantern Gate before the Veil closes.", cx, 248);
  const steps = [
    ["1  SAIL", "WASD thrust, drift is real — brake costs fuel"],
    ["2  SCAN", "E reveals a world's trait before you commit"],
    ["3  LAND", "F charts it; farther worlds pay far richer"],
  ];
  let y = 292;
  for (const [head, body] of steps) {
    ctx.fillStyle = "rgba(255,246,218,0.10)";
    roundRect(ctx, cx - 290, y, 580, 52, 10); ctx.fill();
    ctx.textAlign = "left";
    ctx.fillStyle = AMBER; ctx.font = "900 24px Georgia, serif";
    ctx.fillText(head, cx - 268, y + 35);
    ctx.fillStyle = PAPER; ctx.font = "700 18.5px Georgia, serif";
    ctx.fillText(body, cx - 128, y + 35);
    ctx.textAlign = "center";
    y += 64;
  }
  ctx.fillStyle = CORAL; ctx.font = "800 18px Georgia, serif";
  ctx.fillText("Fuel, hull and sols are one budget. Docking refills — and breaks your chain.", cx, y + 16);
  const pulse = 0.75 + Math.sin(time * 4) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = GOLD; ctx.font = "900 30px Georgia, serif";
  ctx.fillText("PRESS ENTER OR CLICK TO SAIL", cx, y + 66);
  ctx.restore();
}

function drawRefitDraft(ctx, state) {
  const cx = VIEW.left + (VIEW.w - VIEW.left - VIEW.right) / 2;
  ctx.save();
  ctx.fillStyle = "rgba(6,18,24,0.78)";
  ctx.fillRect(VIEW.left, VIEW.top, VIEW.w - VIEW.left - VIEW.right, VIEW.h - VIEW.top - VIEW.bottom);
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD; ctx.font = "900 44px Georgia, serif";
  ctx.fillText(`DOCKED — ${state.dockedName.toUpperCase()}`, cx, 196);
  ctx.fillStyle = PAPER; ctx.font = "700 20px Georgia, serif";
  ctx.fillText("Fuel and hull restored. Pick 1 refit (keys 1-3 or click):", cx, 228);
  const cardW = 252, gap = 22;
  const totalW = cardW * 3 + gap * 2;
  state.refitChoices.forEach((refit, i) => {
    const x = cx - totalW / 2 + i * (cardW + gap);
    const y = 248;
    panel(ctx, x, y, cardW, 284, i === 1 ? GOLD : "rgba(159,216,255,0.65)");
    ctx.fillStyle = AMBER; ctx.font = "900 30px Georgia, serif"; ctx.textAlign = "center";
    ctx.fillText(`${i + 1}`, x + cardW / 2, y + 48);
    ctx.fillStyle = PAPER; ctx.font = "900 25px Georgia, serif";
    wrapTextCentered(ctx, refit.name, x + cardW / 2, y + 92, cardW - 30, 30);
    ctx.fillStyle = TEAL; ctx.font = "900 21px Georgia, serif";
    ctx.fillText(refit.tag, x + cardW / 2, y + 152);
    ctx.fillStyle = "#cfe8ef"; ctx.font = "700 16.5px Georgia, serif";
    wrapTextCentered(ctx, refit.detail, x + cardW / 2, y + 190, cardW - 36, 23);
    ctx.fillStyle = AMBER; ctx.font = "900 44px Georgia, serif";
    ctx.fillText(refit.icon || "✦", x + cardW / 2, y + 272);
  });
  ctx.fillStyle = SKY; ctx.font = "700 17px Georgia, serif";
  ctx.fillText(`fuel ${Math.floor(state.res.fuel)}/${Math.round(state.res.fuelMax)} · hull ${Math.round(state.res.hull)} · ${Math.ceil(state.res.sols)} sols left`, cx, 566);
  ctx.restore();
}

function drawEndScreen(ctx, state) {
  const end = state.end;
  const cx = VIEW.left + (VIEW.w - VIEW.left - VIEW.right) / 2;
  ctx.save();
  ctx.fillStyle = "rgba(6,18,24,0.82)";
  ctx.fillRect(VIEW.left, VIEW.top, VIEW.w - VIEW.left - VIEW.right, VIEW.h - VIEW.top - VIEW.bottom);
  panel(ctx, cx - 360, 96, 720, 576, end.won ? GOLD : CORAL);
  ctx.textAlign = "center";
  ctx.fillStyle = end.won ? GOLD : CORAL; ctx.font = "900 52px Georgia, serif";
  ctx.fillText(end.title, cx, 176);
  ctx.fillStyle = PAPER; ctx.font = "italic 700 20px Georgia, serif";
  ctx.fillText(end.subtitle, cx, 212);
  // grade badge
  ctx.fillStyle = end.won ? AMBER : "rgba(255,246,218,0.2)";
  ctx.beginPath(); ctx.arc(cx - 250, 318, 62, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = INK; ctx.font = "900 74px Georgia, serif";
  ctx.fillText(end.grade, cx - 250, 344);
  ctx.fillStyle = PAPER; ctx.font = "800 16px Georgia, serif";
  ctx.fillText("GRADE", cx - 250, 404);
  const rows = [
    ["Science charted", `${state.res.science}`],
    ["Worlds charted", `${state.res.charts} / ${state.res.chartsNeeded}`],
    ["Best survey chain", `x${state.log.chainBest}`],
    ["Hull remaining", `${Math.round(state.res.hull)}`],
    ["Sols remaining", `${Math.ceil(state.res.sols)}`],
    ["Final score", `${end.score}`],
  ];
  let y = 262;
  ctx.textAlign = "left";
  for (const [label, value] of rows) {
    ctx.fillStyle = "#cfe8ef"; ctx.font = "700 19px Georgia, serif";
    ctx.fillText(label, cx - 140, y);
    ctx.fillStyle = GOLD; ctx.font = "900 24px Georgia, serif"; ctx.textAlign = "right";
    ctx.fillText(value, cx + 320, y);
    ctx.textAlign = "left";
    y += 38;
  }
  // diagnostic feedback loop: why it ended, and the fix for next run
  ctx.fillStyle = "rgba(255,122,89,0.16)";
  roundRect(ctx, cx - 330, y + 2, 660, 88, 10); ctx.fill();
  ctx.fillStyle = CORAL; ctx.font = "900 17px Georgia, serif";
  ctx.fillText(end.won ? "TURNING POINT" : "WHY THE VOYAGE ENDED", cx - 312, y + 30);
  ctx.fillStyle = PAPER; ctx.font = "700 17.5px Georgia, serif";
  wrapText(ctx, end.diagnostic, cx - 312, y + 56, 624, 23);
  ctx.fillStyle = TEAL; ctx.font = "900 17px Georgia, serif";
  ctx.fillText("NEXT VOYAGE", cx - 312, y + 122);
  ctx.fillStyle = PAPER; ctx.font = "700 17.5px Georgia, serif";
  wrapText(ctx, end.fix, cx - 312, y + 146, 624, 23);
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD; ctx.font = "900 24px Georgia, serif";
  ctx.fillText("PRESS R TO SAIL AGAIN", cx, 652);
  ctx.restore();
}

export function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "", lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      line = word; lines++;
    } else line = test;
  }
  if (line) { ctx.fillText(line, x, y + lines * lineHeight); lines++; }
  return lines;
}

function wrapTextCentered(ctx, text, cx, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "", lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, cx, y + lines * lineHeight);
      line = word; lines++;
    } else line = test;
  }
  if (line) ctx.fillText(line, cx, y + lines * lineHeight);
}
