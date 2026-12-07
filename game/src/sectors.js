// sectors.js — the chart is three sectors behind Veil walls. Discoveries
// open them: the Survey Chain is the key, so charting without docking is
// how the rich outer worlds become reachable at all.

export const SECTORS = [
  { id: "inner", name: "INNER SECTOR", tag: "SAFE · POOR", x0: 0, x1: 1080, color: "#9fd8ff" },
  { id: "middle", name: "EMBER REACH", tag: "MIDDLE · FAIR PAY", x0: 1080, x1: 1780, color: "#ffd166", unlockChain: 2 },
  { id: "outer", name: "OUTER SECTOR", tag: "RICH · FAR", x0: 1780, x1: 2700, color: "#ffb340", unlockChain: 3, unlockCharts: 5 },
];

export function sectorOf(x) {
  return SECTORS.find((s) => x >= s.x0 && x < s.x1) || SECTORS[SECTORS.length - 1];
}

export function createSectors() {
  return { middle: false, outer: false };
}

// Returns the sectors this discovery just opened (for popup + log).
export function updateSectors(sectors, log, res) {
  const opened = [];
  if (!sectors.middle && log.chainBest >= 2) { sectors.middle = true; opened.push(SECTORS[1]); }
  if (!sectors.outer && (log.chainBest >= 3 || res.charts >= 5)) { sectors.outer = true; opened.push(SECTORS[2]); }
  return opened;
}

export function sectorOpen(sectors, sector) {
  if (sector.id === "inner") return true;
  return Boolean(sectors[sector.id]);
}

export function planetReachable(sectors, planet) {
  return sectorOpen(sectors, sectorOf(planet.x));
}

export function unlockHint(sector) {
  if (sector.id === "middle") return "survey chain x2 opens it";
  if (sector.id === "outer") return "survey chain x3 (or 5 charts) opens it";
  return "";
}

// The Veil wall is physical: a locked sector pushes the ship back west.
export function enforceSectorWalls(sectors, ship) {
  for (const sector of SECTORS) {
    if (sector.id === "inner" || sectorOpen(sectors, sector)) continue;
    if (ship.x > sector.x0 - 26 && ship.x < sector.x0 + 220) {
      ship.x = sector.x0 - 26;
      if (ship.vx > 0) ship.vx = -ship.vx * 0.35;
      return sector;
    }
  }
  return null;
}
