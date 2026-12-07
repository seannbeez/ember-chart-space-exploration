// discovery-popup.js — the discovery toast and its Codex card, gold ink
// on night blue. The toast docks at the top edge of the play field,
// under the best-route banner, so ship, target world and priced route
// stay visible together; the Codex card docks above the footer.

export function popupBox(rect) {
  return { x: rect.x + 12, y: rect.y + 60, w: 430, h: 112 };
}

export function codexBox(rect) {
  return { x: rect.x + 12, y: rect.y + rect.h - 170, w: 430, h: 112 };
}

function panelPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function inkPanel(ctx, box, stroke) {
  ctx.fillStyle = "rgba(4,16,30,0.97)";
  panelPath(ctx, box.x, box.y, box.w, box.h, 12); ctx.fill();
  ctx.strokeStyle = stroke || "#ffd166"; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.strokeStyle = "rgba(255,209,102,0.35)"; ctx.lineWidth = 1.2;
  panelPath(ctx, box.x + 5, box.y + 5, box.w - 10, box.h - 10, 9); ctx.stroke();
}

function wrapLines(ctx, text, maxWidth) {
  const lines = [];
  let line = "";
  for (const word of String(text).split(" ")) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export function drawDiscoveryPopup(ctx, state, rect) {
  ctx.save();
  ctx.textAlign = "left";
  if (state.popup) {
    const box = popupBox(rect);
    ctx.globalAlpha = Math.min(1, state.popup.life);
    inkPanel(ctx, box, state.popup.color || "#ffd166");
    ctx.fillStyle = state.popup.color || "#ffd166";
    ctx.font = "900 25px Georgia, serif";
    ctx.fillText(state.popup.title, box.x + 18, box.y + 32);
    ctx.fillStyle = "#fff6da"; ctx.font = "700 20px Georgia, serif";
    wrapLines(ctx, state.popup.detail, box.w - 36).slice(0, 2)
      .forEach((line, i) => ctx.fillText(line, box.x + 18, box.y + 57 + i * 23));
    ctx.fillStyle = "#9fd8ff"; ctx.font = "800 20px Georgia, serif";
    ctx.fillText(state.popup.sub || "", box.x + 18, box.y + box.h - 8);
    ctx.globalAlpha = 1;
  }
  if (state.codexPanel && state.codexFind) {
    const find = state.codexFind;
    const box = codexBox(rect);
    inkPanel(ctx, box, "#7ae0c3");
    ctx.fillStyle = "#7ae0c3"; ctx.font = "900 21px Georgia, serif";
    ctx.fillText(`CODEX · ${find.name}`, box.x + 18, box.y + 30);
    ctx.fillStyle = "#fff6da"; ctx.font = "italic 700 20px Georgia, serif";
    wrapLines(ctx, find.note, box.w - 36).slice(0, 2)
      .forEach((line, i) => ctx.fillText(line, box.x + 18, box.y + 56 + i * 23));
    ctx.fillStyle = "#ffd166"; ctx.font = "800 20px Georgia, serif";
    ctx.fillText(`+${find.science} science · ${find.worldName} find, now revealed`,
      box.x + 18, box.y + box.h - 8);
  }
  ctx.restore();
}
