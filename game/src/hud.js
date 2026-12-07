// hud.js — chart-table HUD in gold ink on night blue, every label at
// least 20px so screenshots stay legible shrunk. Top: giant fuel/sols
// strip. Left: contract, sectors, sail. Right: target prices, discovery
// log, landing window. The discovery toast docks at the top edge of the
// play field (discovery-popup.js) so the route stays visible.

import { VIEW, roundRect, playRect } from "./renderer.js";
import { TRAITS } from "./planets.js";
import { routeOptions, SAIL_MODES } from "./routes.js";
import { SECTORS, sectorOpen } from "./sectors.js";
import { footerLine, catalogueStats } from "./catalog.js";
import { bestRouteLine } from "./route-planner.js";
import { drawDiscoveryPopup } from "./discovery-popup.js";
import { chainLabel } from "./log.js";

const INK = "#0a1e28", PAPER = "#fff6da", AMBER = "#ffb340", GOLD = "#ffd166";
const TEAL = "#7ae0c3", CORAL = "#ff7a59", SKY = "#9fd8ff";

export function drawHud(ctx, state, time) {
  drawTopBar(ctx, state);
  drawLeftRail(ctx, state);
  drawLogRail(ctx, state);
  drawBottomBar(ctx, state);
  if (state.mode === "play" || state.mode === "surface") {
    drawSuggestionBanner(ctx, state);
    drawFooterLine(ctx, state);
  }
  if (state.mode === "title") drawTitle(ctx, state, time);
  if (state.mode === "refit") drawRefitDraft(ctx, state);
  if (state.mode === "end") drawEndScreen(ctx, state);
  if (state.banner && state.banner.life > 0 && state.mode === "play") drawBanner(ctx, state.banner);
  if (state.mode === "play" || state.mode === "surface") drawDiscoveryPopup(ctx, state, playRect());
}

export { bestRouteLine };

function drawSuggestionBanner(ctx, state) {
  const cx = VIEW.left + (VIEW.w - VIEW.left - VIEW.right) / 2;
  const w = Math.min(700, VIEW.w - VIEW.left - VIEW.right - 16);
  ctx.save();
  panel(ctx, cx - w / 2, VIEW.top + 8, w, 44, AMBER);
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD; ctx.font = "900 21px Georgia, serif";
  const line = state.mode === "surface" && state.surface
    ? `SURFACE · ${state.surface.planet.name.toUpperCase()} — drive the rover, gather samples, F lifts off`
    : bestRouteLine(state);
  ctx.fillText(line, cx, VIEW.top + 37);
  ctx.restore();
}

function drawFooterLine(ctx, state) {
  const y = VIEW.h - VIEW.bottom - 14;
  ctx.save();
  ctx.font = "900 21px Georgia, serif";
  const cat = catalogueStats();
  const text = `${cat.systems} systems · ${cat.worlds} worlds · ${cat.discoveries} discoveries`;
  const w = ctx.measureText(text).width + 36;
  panel(ctx, VIEW.left + 12, y - 28, w, 40, "rgba(255,209,102,0.55)");
  ctx.textAlign = "left"; ctx.fillStyle = PAPER;
  ctx.fillText(text, VIEW.left + 30, y);
  ctx.restore();
}


function panel(ctx, x, y, w, h, stroke) {
  ctx.fillStyle = "rgba(4,16,30,0.97)";
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = stroke || "rgba(255,209,102,0.55)"; ctx.lineWidth = 2; ctx.stroke();
}

function drawTopBar(ctx, state) {
  const res = state.res;
  panel(ctx, 8, 8, VIEW.w - 16, 102, GOLD);
  ctx.textAlign = "left";
  ctx.fillStyle = GOLD; ctx.font = "900 36px Georgia, serif";
  ctx.fillText("EMBER CHART", 22, 50);
  ctx.fillStyle = PAPER; ctx.font = "700 20px Georgia, serif";
  ctx.fillText(`Chart ${res.chartsNeeded} worlds · reach the Gate`, 22, 84);
  const stats = [
    ["FUEL", `${Math.floor(res.fuel)}`, res.fuel < 18 ? CORAL : AMBER, res.fuel / res.fuelMax],
    ["HULL", `${Math.round(res.hull)}`, res.hull < 35 ? CORAL : TEAL, res.hull / res.hullMax],
    ["SOLS", `${Math.ceil(res.sols)}`, res.sols < 45 ? CORAL : GOLD, res.sols / res.solsMax],
    ["WORLDS", `${res.charts}/${res.chartsNeeded}`, GOLD, res.charts / res.chartsNeeded],
    ["SCIENCE", `${res.science}`, TEAL, Math.min(1, res.science / 2000)],
    ["CHAIN", `x${state.log.chain}`, AMBER, state.log.chain / 5],
  ];
  let x = 452;
  for (const [label, value, color, frac] of stats) {
    ctx.fillStyle = PAPER; ctx.font = "800 20px Georgia, serif";
    ctx.fillText(label, x, 38);
    ctx.fillStyle = color;
    ctx.font = (label === "FUEL" || label === "SOLS") ? "900 48px Georgia, serif" : "900 42px Georgia, serif";
    ctx.fillText(value, x, 86);
    ctx.fillStyle = "rgba(255,246,218,0.16)";
    roundRect(ctx, x, 92, 104, 8, 4); ctx.fill();
    ctx.fillStyle = color;
    const fw = Math.max(0, Math.min(1, frac)) * 104;
    if (fw > 4) { roundRect(ctx, x, 92, fw, 8, 4); ctx.fill(); }
    x += 136;
  }
}

function drawLeftRail(ctx, state) {
  const res = state.res;
  panel(ctx, 8, VIEW.top + 6, VIEW.left - 16, VIEW.h - VIEW.top - VIEW.bottom - 12);
  const x = 24, w = VIEW.left - 48;
  let y = VIEW.top + 40;
  ctx.textAlign = "left";
  ctx.fillStyle = GOLD; ctx.font = "900 23px Georgia, serif";
  ctx.fillText("CONTRACT", x, y); y += 36;
  const contract = [
    [`Chart worlds`, `${res.charts}/${res.chartsNeeded}`, res.charts >= res.chartsNeeded],
    [`Chain x2 → Reach`, `x${state.log.chainBest}`, state.sectors.middle],
    [`Chain x3 → Outer`, `x${state.log.chainBest}`, state.sectors.outer],
    [`Lantern Gate`, res.charts >= res.chartsNeeded ? "OPEN" : "locked", res.charts >= res.chartsNeeded],
  ];
  for (const [label, value, done] of contract) {
    ctx.fillStyle = done ? TEAL : PAPER; ctx.font = "800 20px Georgia, serif";
    ctx.fillText(done ? "✓" : "○", x, y);
    ctx.fillStyle = PAPER; ctx.fillText(label, x + 28, y);
    ctx.fillStyle = done ? TEAL : GOLD; ctx.font = "900 20px Georgia, serif"; ctx.textAlign = "right";
    ctx.fillText(value, x + w, y); ctx.textAlign = "left";
    y += 30;
  }
  y += 6;
  ctx.fillStyle = GOLD; ctx.font = "900 23px Georgia, serif";
  ctx.fillText("SECTORS", x, y); y += 34;
  for (const sector of SECTORS) {
    const open = sectorOpen(state.sectors, sector);
    ctx.fillStyle = open ? "rgba(122,224,195,0.16)" : "rgba(255,179,64,0.14)";
    roundRect(ctx, x, y - 24, w, 52, 9); ctx.fill();
    ctx.fillStyle = open ? TEAL : AMBER; ctx.font = "900 21px Georgia, serif";
    ctx.fillText(open ? `OPEN · ${sector.name.replace(" SECTOR", "").replace("EMBER REACH", "REACH")}` : `🔒 ${sector.name.replace(" SECTOR", "").replace("EMBER REACH", "REACH")}`, x + 10, y);
    ctx.fillStyle = PAPER; ctx.font = "700 20px Georgia, serif";
    ctx.fillText(open ? sector.tag : (sector.id === "outer" ? "chain x3 opens it" : "chain x2 opens it"), x + 10, y + 24);
    y += 57;
  }
  y += 2;
  ctx.fillStyle = GOLD; ctx.font = "900 23px Georgia, serif";
  ctx.fillText("SAIL MODE (Q)", x, y); y += 34;
  for (const mode of [SAIL_MODES.fast, SAIL_MODES.drift]) {
    const active = res.sailMode === mode.id;
    ctx.fillStyle = active ? "rgba(255,179,64,0.92)" : "rgba(255,246,218,0.10)";
    roundRect(ctx, x, y - 24, w, 52, 9); ctx.fill();
    ctx.fillStyle = active ? INK : mode.color; ctx.font = "900 22px Georgia, serif";
    ctx.fillText(`${active ? "▶ " : ""}${mode.label}`, x + 10, y);
    ctx.fillStyle = active ? INK : PAPER; ctx.font = "700 20px Georgia, serif";
    ctx.fillText(mode.id === "fast" ? "fuel for sols" : "sols for fuel", x + 10, y + 24);
    y += 57;
  }
  ctx.fillStyle = state.log.chain >= 3 ? "rgba(255,179,64,0.92)" : "rgba(255,246,218,0.13)";
  roundRect(ctx, x, y - 6, w, 46, 10); ctx.fill();
  ctx.fillStyle = state.log.chain >= 3 ? INK : GOLD;
  ctx.font = "900 23px Georgia, serif"; ctx.textAlign = "center";
  ctx.fillText(chainLabel(state.log), x + w / 2, y + 24);
  ctx.textAlign = "left";
}

function drawLogRail(ctx, state) {
  const x0 = VIEW.w - VIEW.right + 8;
  panel(ctx, x0, VIEW.top + 6, VIEW.right - 16, VIEW.h - VIEW.top - VIEW.bottom - 12);
  const target = state.waypoint && state.waypoint.science !== undefined
    ? state.waypoint : (state.suggestion && state.suggestion.planet);
  let y = VIEW.top + 32;
  ctx.textAlign = "left";
  ctx.fillStyle = GOLD; ctx.font = "900 21px Georgia, serif";
  if (state.mode === "surface" && state.surface) {
    const surf = state.surface;
    ctx.fillText("ON THE SURFACE", x0 + 16, y); y += 34;
    ctx.fillStyle = PAPER; ctx.font = "900 34px Georgia, serif";
    ctx.fillText(surf.planet.name.toUpperCase(), x0 + 16, y); y += 28;
    ctx.fillStyle = TRAITS[surf.planet.trait].color; ctx.font = "800 20px Georgia, serif";
    ctx.fillText(TRAITS[surf.planet.trait].label, x0 + 16, y); y += 28;
    ctx.fillStyle = "rgba(255,179,64,0.92)";
    roundRect(ctx, x0 + 14, y - 26, VIEW.right - 44, 42, 9); ctx.fill();
    ctx.fillStyle = INK; ctx.font = "900 21px Georgia, serif";
    ctx.fillText(`SAMPLES ${surf.collected}/${surf.samples.length} · +${surf.scienceGained} sci`, x0 + 26, y + 2);
    y += 44;
    ctx.fillStyle = SKY; ctx.font = "700 20px Georgia, serif";
    ctx.fillText(surf.spent ? "field spent — F lifts off" : "drive onto a sample · F lifts off", x0 + 16, y); y += 30;
  } else if (target) {
    ctx.fillText("TARGET", x0 + 16, y); y += 34;
    const opts = routeOptions(state.ship, target, state.res);
    const trait = TRAITS[target.trait];
    ctx.fillStyle = PAPER; ctx.font = "900 34px Georgia, serif";
    ctx.fillText(target.name.toUpperCase(), x0 + 16, y); y += 28;
    ctx.fillStyle = state.known.has(target.id) ? trait.color : SKY;
    ctx.font = "800 20px Georgia, serif";
    ctx.fillText(state.known.has(target.id) ? trait.label : `unscanned · ${target.science} science`, x0 + 16, y); y += 28;
    for (const opt of [opts.fast, opts.drift]) {
      const active = state.res.sailMode === opt.mode;
      ctx.fillStyle = active ? "rgba(255,179,64,0.92)" : "rgba(255,246,218,0.10)";
      roundRect(ctx, x0 + 14, y - 26, VIEW.right - 44, 42, 9); ctx.fill();
      ctx.fillStyle = active ? INK : PAPER; ctx.font = "900 21px Georgia, serif";
      ctx.fillText(`${opt.mode === "fast" ? "⚡FAST" : "DRIFT"} ${opt.fuel} fuel · ${opt.sols} sols`, x0 + 26, y + 2);
      y += 44;
    }
    ctx.fillStyle = SKY; ctx.font = "700 20px Georgia, serif";
    ctx.fillText(`arrival fuel ${opts[state.res.sailMode].arrivalFuel}`, x0 + 16, y); y += 30;
  }
  ctx.fillStyle = GOLD; ctx.font = "900 24px Georgia, serif";
  ctx.fillText("DISCOVERY LOG", x0 + 16, y);
  ctx.strokeStyle = "rgba(255,209,102,0.5)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x0 + 16, y + 10); ctx.lineTo(x0 + VIEW.right - 32, y + 10); ctx.stroke();
  y += 34;
  for (const entry of state.log.entries.slice(0, 3)) {
    if (y > VIEW.h - VIEW.bottom - 196) break;
    ctx.fillStyle = entry.color; ctx.font = "900 20px Georgia, serif";
    let head = `${entry.kind} · ${entry.title}`;
    while (ctx.measureText(head).width > VIEW.right - 52 && head.length > 8) {
      head = head.slice(0, -2).trimEnd() + "…";
    }
    ctx.fillText(head, x0 + 16, y);
    ctx.fillStyle = "#cfe8ef"; ctx.font = "700 20px Georgia, serif";
    const used = wrapText(ctx, entry.detail, x0 + 16, y + 26, VIEW.right - 52, 24);
    y += 34 + used * 24;
  }
  // landing window: live distance, brake limit and survey state, filling
  // the rail between the log and the next-move card with real numbers
  const oy = VIEW.h - VIEW.bottom - 84;
  const ly = oy - 70;
  ctx.strokeStyle = "rgba(255,209,102,0.5)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x0 + 16, ly - 24); ctx.lineTo(x0 + VIEW.right - 32, ly - 24); ctx.stroke();
  ctx.fillStyle = GOLD; ctx.font = "900 20px Georgia, serif";
  ctx.fillText(state.mode === "surface" ? "SURFACE WINDOW" : "LANDING WINDOW", x0 + 16, ly);
  ctx.fillStyle = PAPER; ctx.font = "700 20px Georgia, serif";
  if (state.mode === "surface" && state.surface) {
    const left = state.surface.samples.filter((sm) => !sm.taken).length;
    ctx.fillText(`${left} samples left · sols tick slow`, x0 + 16, ly + 26);
  } else if (target) {
    const dist = Math.round(Math.hypot(target.x - state.ship.x, target.y - state.ship.y));
    ctx.fillText(`${dist} to ${target.name} · F under 215`, x0 + 16, ly + 26);
  }
  ctx.fillStyle = SKY;
  ctx.fillText(`scan charge ${Math.round(state.res.scanCharge)} · known ${state.known.size}/12`, x0 + 16, ly + 52);
  ctx.fillStyle = "rgba(255,179,64,0.16)";
  roundRect(ctx, x0 + 12, oy, VIEW.right - 40, 70, 10); ctx.fill();
  ctx.fillStyle = GOLD; ctx.font = "900 20px Georgia, serif";
  ctx.fillText("NEXT MOVE", x0 + 24, oy + 28);
  ctx.fillStyle = PAPER; ctx.font = "700 20px Georgia, serif";
  ctx.fillText(state.objective || "sail east, scan, land", x0 + 24, oy + 56);
}

function drawBottomBar(ctx, state) {
  panel(ctx, 8, VIEW.h - VIEW.bottom + 6, VIEW.w - 16, VIEW.bottom - 12);
  ctx.textAlign = "left";
  const onSurface = state.mode === "surface";
  const keys = [
    ["WASD", onSurface ? "drive" : "thrust"], ["Q", "sail"],
    ["E", onSurface ? "pulse" : "scan"], ["F", onSurface ? "lift off" : "land"],
    ["T", "atlas"], ["C", "codex"], ["R", "report"], ["Z", "zoom"], ["M", state.audio.muted ? "unmute" : "mute"],
  ];
  let x = 22;
  const by = VIEW.h - VIEW.bottom + 42;
  for (const [key, label] of keys) {
    ctx.font = "900 21px Georgia, serif";
    const kw = ctx.measureText(key).width + 14;
    ctx.fillStyle = "rgba(255,246,218,0.14)";
    roundRect(ctx, x, by - 27, kw, 36, 7); ctx.fill();
    ctx.strokeStyle = "rgba(255,209,102,0.6)"; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = GOLD; ctx.textAlign = "center";
    ctx.fillText(key, x + kw / 2, by);
    ctx.textAlign = "left"; ctx.fillStyle = PAPER; ctx.font = "700 21px Georgia, serif";
    ctx.fillText(label, x + kw + 8, by);
    x += kw + ctx.measureText(label).width + 22;
  }
  ctx.textAlign = "right";
  ctx.fillStyle = state.hintColor || TEAL; ctx.font = "900 21px Georgia, serif";
  if (ctx.measureText(state.hint || "").width < VIEW.w - 22 - x) ctx.fillText(state.hint || "", VIEW.w - 22, by);
  ctx.textAlign = "left";
}

function drawBanner(ctx, banner) {
  ctx.save();
  ctx.globalAlpha = Math.min(1, banner.life);
  ctx.textAlign = "center";
  ctx.font = "900 52px Georgia, serif";
  ctx.lineWidth = 9; ctx.strokeStyle = "rgba(4,16,30,0.92)";
  const cx = VIEW.left + (VIEW.w - VIEW.left - VIEW.right) / 2;
  ctx.strokeText(banner.text, cx, 242);
  ctx.fillStyle = banner.color || GOLD;
  ctx.fillText(banner.text, cx, 242);
  if (banner.sub) {
    ctx.font = "800 22px Georgia, serif";
    ctx.lineWidth = 6; ctx.strokeText(banner.sub, cx, 278);
    ctx.fillStyle = PAPER; ctx.fillText(banner.sub, cx, 278);
  }
  ctx.restore();
}

function drawTitle(ctx, state, time) {
  const cx = VIEW.left + (VIEW.w - VIEW.left - VIEW.right) / 2;
  ctx.save();
  ctx.fillStyle = "rgba(3,10,22,0.72)";
  ctx.fillRect(VIEW.left, VIEW.top, VIEW.w - VIEW.left - VIEW.right, VIEW.h - VIEW.top - VIEW.bottom);
  panel(ctx, cx - 350, 140, 700, 470, GOLD);
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD; ctx.font = "900 62px Georgia, serif";
  ctx.fillText("EMBER CHART", cx, 226);
  ctx.fillStyle = PAPER; ctx.font = "italic 700 21px Georgia, serif";
  ctx.fillText("Chart 8 worlds. Reach the Lantern Gate before the Veil closes.", cx, 264);
  const steps = [
    ["1 SAIL", "WASD thrust — drift is real"],
    ["2 SCAN", "E reveals a trait first"],
    ["3 LAND", "F charts — drive the rover, gather samples"],
  ];
  let y = 296;
  for (const [head, body] of steps) {
    ctx.fillStyle = "rgba(255,246,218,0.10)";
    roundRect(ctx, cx - 310, y, 620, 54, 10); ctx.fill();
    ctx.textAlign = "left";
    ctx.fillStyle = AMBER; ctx.font = "900 25px Georgia, serif";
    ctx.fillText(head, cx - 288, y + 37);
    ctx.fillStyle = PAPER; ctx.font = "700 22px Georgia, serif";
    ctx.fillText(body, cx - 150, y + 37);
    ctx.textAlign = "center";
    y += 66;
  }
  ctx.fillStyle = SKY; ctx.font = "800 21px Georgia, serif";
  ctx.fillText(footerLine(), cx, y + 24);
  ctx.globalAlpha = 0.75 + Math.sin(time * 4) * 0.25;
  ctx.fillStyle = GOLD; ctx.font = "900 30px Georgia, serif";
  ctx.fillText("PRESS ENTER OR CLICK TO SAIL", cx, y + 72);
  ctx.restore();
}

function drawRefitDraft(ctx, state) {
  const cx = VIEW.w / 2;
  ctx.save();
  ctx.fillStyle = "rgba(3,10,22,0.82)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD; ctx.font = "900 46px Georgia, serif";
  ctx.fillText(`DOCKED — ${state.dockedName.toUpperCase()}`, cx, 120);
  ctx.fillStyle = PAPER; ctx.font = "700 23px Georgia, serif";
  ctx.fillText("Fuel and hull restored. Pick 1 refit (keys 1-3 or click):", cx, 158);
  const cardW = 330, gap = 28, totalW = cardW * 3 + gap * 2;
  state.refitChoices.forEach((refit, i) => {
    const x = cx - totalW / 2 + i * (cardW + gap);
    const y = 190;
    panel(ctx, x, y, cardW, 400, i === 1 ? GOLD : "rgba(159,216,255,0.65)");
    ctx.fillStyle = AMBER; ctx.font = "900 34px Georgia, serif"; ctx.textAlign = "center";
    ctx.fillText(`${i + 1}`, x + cardW / 2, y + 54);
    ctx.fillStyle = PAPER; ctx.font = "900 30px Georgia, serif";
    wrapTextCentered(ctx, refit.name, x + cardW / 2, y + 104, cardW - 36, 34);
    ctx.fillStyle = TEAL; ctx.font = "900 24px Georgia, serif";
    ctx.fillText(refit.tag, x + cardW / 2, y + 182);
    ctx.fillStyle = "#cfe8ef"; ctx.font = "700 21px Georgia, serif";
    wrapTextCentered(ctx, refit.detail, x + cardW / 2, y + 226, cardW - 44, 27);
    ctx.fillStyle = AMBER; ctx.font = "900 54px Georgia, serif";
    ctx.fillText(refit.icon || "✦", x + cardW / 2, y + 368);
  });
  ctx.fillStyle = SKY; ctx.font = "700 22px Georgia, serif";
  ctx.fillText(`fuel ${Math.floor(state.res.fuel)} · hull ${Math.round(state.res.hull)} · ${Math.ceil(state.res.sols)} sols left`, cx, 650);
  ctx.restore();
}

function drawEndScreen(ctx, state) {
  const end = state.end;
  const cx = VIEW.w / 2;
  ctx.save();
  ctx.fillStyle = "rgba(3,10,22,0.85)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, cx - 430, 50, 860, 700, end.won ? GOLD : CORAL);
  ctx.textAlign = "center";
  ctx.fillStyle = end.won ? GOLD : CORAL; ctx.font = "900 54px Georgia, serif";
  ctx.fillText(end.title, cx, 132);
  ctx.fillStyle = PAPER; ctx.font = "italic 700 22px Georgia, serif";
  ctx.fillText(end.subtitle, cx, 170);
  ctx.fillStyle = end.won ? AMBER : "rgba(255,246,218,0.2)";
  ctx.beginPath(); ctx.arc(cx - 300, 300, 66, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = INK; ctx.font = "900 78px Georgia, serif";
  ctx.fillText(end.grade, cx - 300, 328);
  ctx.fillStyle = PAPER; ctx.font = "800 20px Georgia, serif";
  ctx.fillText("GRADE", cx - 300, 396);
  const rows = [
    ["Science charted", `${state.res.science}`],
    ["Worlds charted", `${state.res.charts} / ${state.res.chartsNeeded}`],
    ["Best survey chain", `x${state.log.chainBest}`],
    ["Hull remaining", `${Math.round(state.res.hull)}`],
    ["Sols remaining", `${Math.ceil(state.res.sols)}`],
    ["Final score", `${end.score}`],
  ];
  let y = 238;
  ctx.textAlign = "left";
  for (const [label, value] of rows) {
    ctx.fillStyle = "#cfe8ef"; ctx.font = "700 23px Georgia, serif";
    ctx.fillText(label, cx - 180, y);
    ctx.fillStyle = GOLD; ctx.font = "900 27px Georgia, serif"; ctx.textAlign = "right";
    ctx.fillText(value, cx + 380, y);
    ctx.textAlign = "left";
    y += 44;
  }
  ctx.fillStyle = "rgba(255,122,89,0.16)";
  roundRect(ctx, cx - 390, y + 6, 780, 96, 10); ctx.fill();
  ctx.fillStyle = CORAL; ctx.font = "900 21px Georgia, serif";
  ctx.fillText(end.won ? "TURNING POINT" : "WHY THE VOYAGE ENDED", cx - 368, y + 38);
  ctx.fillStyle = PAPER; ctx.font = "700 21px Georgia, serif";
  wrapText(ctx, end.diagnostic, cx - 368, y + 68, 736, 26);
  ctx.fillStyle = TEAL; ctx.font = "900 21px Georgia, serif";
  ctx.fillText("NEXT VOYAGE", cx - 368, y + 142);
  ctx.fillStyle = PAPER; ctx.font = "700 21px Georgia, serif";
  wrapText(ctx, end.fix, cx - 368, y + 172, 736, 26);
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD; ctx.font = "900 27px Georgia, serif";
  ctx.fillText("PRESS R TO SAIL AGAIN", cx, 722);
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
