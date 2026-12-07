// catalog.js — the whole chart in data: 9 systems, 52 named worlds and
// 125 named discoveries. The 12 great worlds are sailed to and charted;
// every world carries named finds that scanning and landing reveal in the
// Codex, locked until their world is known. Footer, Atlas, Codex and the
// Expedition Report all count from this one catalogue.

import { PLANETS } from "./planets.js";

export const SYSTEMS = [
  { id: "saffron", name: "Saffron Reach", sector: "inner" },
  { id: "brine", name: "Brine Shoals", sector: "inner" },
  { id: "cinder", name: "Cinder Belt", sector: "inner" },
  { id: "verdigris", name: "Verdigris Deep", sector: "middle" },
  { id: "ostra", name: "Ostra Marches", sector: "middle" },
  { id: "vesper", name: "Vesper Drift", sector: "middle" },
  { id: "nocturne", name: "Nocturne Veil", sector: "outer" },
  { id: "emberfall", name: "Emberfall Rim", sector: "outer" },
  { id: "auric", name: "Auric Crown", sector: "outer" },
];

const MINOR_A = ["Ash", "Beryl", "Cobalt", "Dune", "Ember", "Flint", "Garnet", "Harbour", "Ion", "Jasper",
  "Kelp", "Lumen", "Mica", "Nacre", "Onyx", "Pumice", "Quartz", "Rime", "Sable", "Tide",
  "Umber", "Vetch", "Wick", "Xenon", "Yarrow", "Zephyr", "Alder", "Basalt", "Copper", "Drift",
  "Estuary", "Fable", "Gale", "Hollow", "Indigo", "Juniper", "Kestrel", "Lagoon", "Marl", "North"];
const MINOR_B = ["Minor", "Reach", "Shoal", "Watch", "Garden", "Vault", "Steppe", "Harbour", "Crown", "Drift"];

function minorWorlds() {
  const worlds = [];
  for (let i = 0; i < 40; i++) {
    const system = SYSTEMS[i % SYSTEMS.length];
    const tier = system.sector === "inner" ? 1 : system.sector === "middle" ? 2 : 3;
    worlds.push({
      id: `minor-${i}`,
      name: `${MINOR_A[i]} ${MINOR_B[i % MINOR_B.length]}`,
      system: system.id, sector: system.sector, tier,
      science: 25 + tier * 35 + ((i * 37) % 60),
      main: false,
    });
  }
  return worlds;
}

export const WORLDS = [
  ...PLANETS.map((p) => ({
    id: p.id, name: p.name, main: true, tier: p.tier, science: p.science,
    sector: p.x < 1080 ? "inner" : p.x < 1780 ? "middle" : "outer",
    system: SYSTEMS[Math.min(8, Math.floor(p.x / 320))].id,
  })),
  ...minorWorlds(),
];

const FIND_KINDS = [
  ["Singing Reef", "a reef that hums in the ship's hull"],
  ["Glass Orchard", "fruit of frozen light, still ripening"],
  ["Old Beacon", "a beacon older than the chart itself"],
  ["Salt Cathedral", "arches of salt over a silent sea"],
  ["Ember Well", "a well of slow fire, warm for a hundred sols"],
  ["Tide Engine", "machines that breathe with the moons"],
  ["Paper Forest", "trees that shed maps instead of leaves"],
  ["Mirror Lake", "water that shows last night's sky"],
  ["Bone Arch", "the rib of something that swam between stars"],
  ["Lantern Field", "a thousand small lights, none of them lit by hands"],
  ["Echo Canyon", "every shout returns as a different word"],
  ["Velvet Storm", "a storm you can sail through, slowly"],
];

// 125 finds: the 12 great worlds carry 5 each (60), minor worlds share 65.
export const DISCOVERIES = (() => {
  const finds = [];
  let n = 0;
  const add = (world, count, wi = 0) => {
    for (let k = 0; k < count; k++) {
      const [kind, note] = FIND_KINDS[(wi * 7 + k * 5) % FIND_KINDS.length];
      finds.push({
        id: `find-${n}`, worldId: world.id, worldName: world.name,
        name: `${world.name} ${kind}`, note,
        science: 15 + world.tier * 20 + ((n * 29) % 70),
        sector: world.sector,
      });
      n++;
    }
  };
  WORLDS.filter((w) => w.main).forEach((world, wi) => add(world, 5, wi));
  const minors = WORLDS.filter((w) => !w.main);
  minors.forEach((world, i) => add(world, i < 25 ? 2 : 1, i + 3));
  return finds;
})();

export function catalogueStats() {
  return {
    systems: SYSTEMS.length,
    worlds: WORLDS.length,
    discoveries: DISCOVERIES.length,
    sectors: 3,
    greatWorlds: WORLDS.filter((w) => w.main).length,
  };
}

export function footerLine() {
  const s = catalogueStats();
  return `${s.systems} systems · ${s.worlds} worlds · ${s.discoveries} discoveries · ${s.sectors} sectors`;
}

// A find is revealed once its great world is scanned; minor-world finds
// reveal with their sector's great worlds charted. Locked finds stay named
// only as ??? in the Codex.
export function discoveryState(find, known, charted, sectors) {
  if (known.has(find.worldId) || charted.has(find.worldId)) return "revealed";
  if (find.sector === "inner") return "rumoured";
  if (find.sector === "middle" && sectors.middle) return "rumoured";
  if (find.sector === "outer" && sectors.outer) return "rumoured";
  return "locked";
}

export function codexCounts(known, charted, sectors) {
  let revealed = 0, rumoured = 0, locked = 0;
  for (const find of DISCOVERIES) {
    const state = discoveryState(find, known, charted, sectors);
    if (state === "revealed") revealed++;
    else if (state === "rumoured") rumoured++;
    else locked++;
  }
  return { revealed, rumoured, locked, total: DISCOVERIES.length };
}
