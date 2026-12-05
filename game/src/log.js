// log.js — the discovery log and the Survey Chain. Each new world charted
// without docking raises the chain multiplier on science; docking or a hull
// scrape breaks it. The log is the player's memory and the HUD's right rail.

export function createLog() {
  return { entries: [], chain: 1, chainBest: 1, discoveries: 0 };
}

export function addLogEntry(log, kind, title, detail, color) {
  log.entries.unshift({ kind, title, detail, color: color || "#ffe9a8", at: log.entries.length });
  if (log.entries.length > 9) log.entries.pop();
}

export function chartDiscovery(log, planet, scienceGained) {
  log.discoveries += 1;
  const usedChain = log.chain;
  log.chain = Math.min(5, log.chain + 1);
  log.chainBest = Math.max(log.chainBest, log.chain);
  addLogEntry(log, "CHARTED", planet.name,
    `+${scienceGained} science  x${usedChain} chain`, "#ffd166");
  return usedChain;
}

export function revealTrait(log, planet, trait) {
  addLogEntry(log, "SCANNED", planet.name, `${trait.label} — ${trait.hint}`, trait.color);
}

export function breakChain(log, why) {
  if (log.chain > 1) addLogEntry(log, "CHAIN LOST", why, "multiplier back to x1", "#ff7a59");
  log.chain = 1;
}

export function chainLabel(log) { return `SURVEY CHAIN x${log.chain}`; }
export function nextChainHint(log) {
  return log.chain >= 5 ? "chain at maximum" : `next chart pays x${log.chain}`;
}
