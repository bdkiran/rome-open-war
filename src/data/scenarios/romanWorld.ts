import type { Scenario } from "@/data/scenarios/types.js";
import { europeMapEngine } from "@/map/europe/europeMapEngine.js";

/**
 * 218 BC, the outbreak of the Second Punic War. Rome holds central Italy,
 * the Samnite League the south and Messana, and
 * Carthage the coasts of Africa and Spain and the western islands; the
 * Greek leagues, Macedon, the Seleucids and Egypt divide the east; the
 * Gauls, Germans, Britons and Iberians hold the west and north; Numidia,
 * Thrace, Dacia, Scythia and Pontus the lands between. Factions hold
 * different numbers of cities. Seleucia, beyond the map's eastern edge,
 * sits on the edge instead. A few crowded cities are moved from their real
 * sites, so every city has land enough to grow into a level-3 city.
 */
export const ROMAN_WORLD: Scenario = {
  name: "The Roman World, 218 BC",
  mapEngine: europeMapEngine,
  seed: 218,
  // The six great capitals of the Mediterranean: hold 4 of them to win.
  keyCities: ["Roma", "Carthago", "Pella", "Corinthus", "Antiochia", "Alexandria"],
  // Historical generals' ages in 218 BC, from their birth years: Hannibal 247 BC, Philip V 238,
  // Antiochus III c. 241, Aratus 271, Ptolemy IV 244. Syphax (c. 250, a modern estimate) and
  // the consul Scipio (no known birth year; his son was born in 236) are estimates.
  // Their families are kin from history (sons, brothers, a nephew, cousins): they come of age
  // as generals at 18–25 whenever they do in the game, not at their historical dates.
  factions: [
    {
      id: "rome", name: "Roman Republic", shortName: "Rome", color: "#c0392b", culture: "roman", controller: "human",
      rivals: ["carthage", "samnites"],
      general: { name: "Publius Cornelius Scipio", age: 50, command: 5, authority: 6, loyalty: 9, trait: "wary" },
      family: { kin: "of the Cornelii Scipiones", members: ["Publius Cornelius Scipio the Younger", "Lucius Cornelius Scipio", "Publius Cornelius Scipio Nasica", "Gnaeus Cornelius Scipio Hispallus"] },
      cities: [
        { name: "Roma", lon: 12.5, lat: 41.9, land: "italy", capital: true, built: { barracks: 1, farms: 1, market: 1 } },
        { name: "Arretium", lon: 11.88, lat: 43.46, land: "italy", people: 3500, built: { mine: 1 } },
        { name: "Ariminum", lon: 13.32, lat: 44.56, land: "italy", people: 2000, built: { barracks: 1 } }, // moved from its real site to give it room
        // Pinned 0.9° from its real site (14.25, 41.08): farther south it crowds
        // Tarentum and Croton, which since the split are placed first and win
        // the land between them.
        { name: "Capua", lon: 15.09, lat: 41.8, land: "italy", keepSite: true, people: 3500, built: { stables: 1, farms: 1 } },
      ],
    },
    {
      // Split from Rome, which started with all seven Italian cities and far
      // outgrew every rival. Its cities, Syracusae and Bylazora are pinned
      // where spacing put them before the split: a faction more changes the
      // order cities are placed in, and the shifted sites crowded Capua out
      // of room to reach level 3.
      id: "samnites", name: "Samnite League", shortName: "Samnites", color: "#a3b83a", culture: "roman", controller: "ai",
      rivals: ["rome", "greeks"],
      cities: [
        { name: "Tarentum", lon: 18.37, lat: 40.15, land: "italy", capital: true, keepSite: true, built: { barracks: 1, walls: 1, market: 1, port: 1 } },
        { name: "Croton", lon: 16.73, lat: 38.91, land: "italy", keepSite: true, people: 2500, built: { stables: 1 } },
        { name: "Messana", lon: 14.1, lat: 38.91, land: "italy", keepSite: true, people: 3500, built: { archeryRange: 1, port: 1 } },
      ],
    },
    {
      id: "carthage", name: "Carthage", shortName: "Carthage", color: "#7d4fb3", culture: "punic", controller: "ai",
      rivals: ["rome", "numidia"],
      general: { name: "Hannibal Barca", age: 29, command: 8, authority: 7, loyalty: 9, trait: "swift" },
      family: { kin: "of the Barcid house", members: ["Hasdrubal Barca", "Mago Barca", "Hanno son of Bomilcar"] },
      cities: [
        { name: "Carthago", lon: 10.32, lat: 36.85, land: "africa", capital: true, built: { barracks: 1, walls: 1, market: 1, port: 1 } },
        // Carthago is 4 tiles away across the strait: spacing pushed Lilybaeum to
        // the east of Sicily, and Messana, placed later, to the west.
        { name: "Lilybaeum", lon: 12.44, lat: 37.8, land: "italy", keepSite: true, people: 3500, built: { walls: 1 } },
        { name: "Thapsus", lon: 11.05, lat: 35.62, land: "africa", people: 3000, built: { stables: 1 } },
        { name: "Carales", lon: 9.11, lat: 39.22, land: "italy", people: 2000 },
        { name: "Corduba", lon: -4.78, lat: 37.88, land: "iberia", people: 3500, built: { stables: 1 } },
      ],
    },
    {
      id: "macedon", name: "Kingdom of Macedon", shortName: "Macedon", color: "#2e6fd1", culture: "hellenistic", controller: "ai",
      rivals: ["greeks", "thrace"],
      general: { name: "Philip V", age: 20, command: 5, authority: 6, loyalty: 10, trait: "swift" },
      family: { kin: "of the Antigonid house", members: ["Perseus", "Demetrius", "Antigonus son of Echecrates"] },
      cities: [
        { name: "Pella", lon: 22.52, lat: 40.76, land: "greece", capital: true, built: { barracks: 2, stables: 1, farms: 1 } },
        { name: "Bylazora", lon: 19.35, lat: 42.22, land: "greece", keepSite: true, people: 3500, built: { archeryRange: 1, walls: 1 } }, // pinned: see the Samnites
      ],
    },
    {
      id: "greeks", name: "Greek Leagues", shortName: "Greeks", color: "#6fc8e8", culture: "hellenistic", controller: "ai",
      rivals: ["macedon", "samnites"],
      general: { name: "Aratus of Sicyon", age: 53, command: 3, authority: 7, loyalty: 8, trait: "wary" },
      family: { kin: "son of Aratus", members: ["Aratus the Younger"] },
      cities: [
        { name: "Corinthus", lon: 22.88, lat: 37.91, land: "greece", capital: true, built: { barracks: 1, temple: 1, market: 1, port: 1 } },
        { name: "Syracusae", lon: 15.41, lat: 37.26, land: "italy", keepSite: true, people: 4000, built: { archeryRange: 1, walls: 1, port: 1 } }, // pinned: see the Samnites
        { name: "Pergamum", lon: 27.18, lat: 39.12, land: "greece", people: 3000, built: { barracks: 1 } },
      ],
    },
    {
      id: "seleucid", name: "Seleucid Empire", shortName: "Seleucids", color: "#e08a2c", culture: "hellenistic", controller: "ai",
      rivals: ["ptolemaic", "pontus"],
      general: { name: "Antiochus III", age: 23, command: 5, authority: 6, loyalty: 10, trait: "besieger" },
      family: { kin: "of the Seleucid house", members: ["Antiochus the Younger", "Seleucus", "Mithridates"] },
      cities: [
        { name: "Antiochia", lon: 36.16, lat: 36.2, land: "east", capital: true, built: { barracks: 1, market: 1 } },
        { name: "Seleucia", lon: 40.6, lat: 35.1, land: "east", people: 3500, built: { archeryRange: 1 } }, // moved from its real site to give it room
        { name: "Damascus", lon: 36.29, lat: 33.51, land: "east", people: 3000, built: { barracks: 1 } },
        { name: "Sardis", lon: 28.04, lat: 38.49, land: "east", people: 3500, built: { stables: 1 } },
        { name: "Tarsus", lon: 34.9, lat: 36.92, land: "east", people: 2000, built: { barracks: 1 } },
        { name: "Sidon", lon: 35.12, lat: 33.31, land: "east", people: 3500, built: { walls: 1 } }, // moved from its real site to give it room
      ],
    },
    {
      id: "ptolemaic", name: "Ptolemaic Egypt", shortName: "Egypt", color: "#f0ead8", culture: "hellenistic", controller: "ai",
      rivals: ["seleucid", "greeks"],
      general: { name: "Ptolemy IV", age: 26, command: 3, authority: 5, loyalty: 10, trait: "wary" },
      family: { kin: "of the Ptolemaic house", members: ["Ptolemy the Younger"] },
      cities: [
        { name: "Alexandria", lon: 29.92, lat: 31.2, land: "africa", capital: true, built: { barracks: 1, walls: 1, temple: 1, market: 1, port: 1 } },
        { name: "Memphis", lon: 30.75, lat: 30.85, land: "africa", people: 4000, built: { archeryRange: 1, farms: 1 } }, // moved from its real site to give it room
        { name: "Cyrene", lon: 21.86, lat: 32.82, land: "africa", people: 2000, built: { barracks: 1 } },
      ],
    },
    {
      id: "arverni", name: "Gallic Tribes", shortName: "Gauls", color: "#d6479b", culture: "celtic", controller: "ai",
      rivals: ["rome", "germani"],
      cities: [
        { name: "Alesia", lon: 4.5, lat: 47.54, land: "north", capital: true, built: { barracks: 1, walls: 1, farms: 1 } },
        { name: "Lemonum", lon: 0.34, lat: 46.58, land: "north", people: 2000, built: { barracks: 1 } },
        { name: "Mediolanum", lon: 8.69, lat: 45.21, land: "north", people: 3500, built: { barracks: 1 } }, // moved from its real site to give it room
        { name: "Patavium", lon: 11.88, lat: 45.41, land: "north", people: 2000 },
        { name: "Narbo Martius", lon: 3.0, lat: 43.18, land: "north", people: 3500, built: { port: 1 } },
        { name: "Numantia", lon: -2.44, lat: 41.8, land: "iberia", people: 3000, built: { stables: 1 } },
      ],
    },
    {
      id: "numidia", name: "Kingdom of Numidia", shortName: "Numidia", color: "#e8c547", culture: "punic", controller: "ai",
      rivals: ["carthage", "celtiberians"],
      general: { name: "Syphax", age: 32, command: 5, authority: 5, loyalty: 10, trait: "swift" },
      family: { kin: "son of Syphax", members: ["Vermina"] },
      cities: [
        { name: "Cirta", lon: 6.61, lat: 36.37, land: "africa", capital: true, built: { barracks: 1, stables: 1, walls: 1, farms: 1 } },
        { name: "Tingis", lon: -5.81, lat: 35.78, land: "africa", people: 3000, built: { stables: 1, port: 1 } },
        // The Gaetuli of the high plateaus, south of the Atlas: fills Numidia's
        // empty south (the coast between Tingis and Cirta is left to them).
        { name: "Gaetulia", lon: 3.0, lat: 34.4, land: "africa", people: 2000, built: { archeryRange: 1 } },
      ],
    },
    {
      id: "germani", name: "Germanic Tribes", shortName: "Germania", color: "#43b35a", culture: "celtic", controller: "ai",
      rivals: ["arverni", "dacians"],
      cities: [
        { name: "Batavodurum", lon: 5.86, lat: 51.84, land: "north", capital: true, built: { barracks: 1, walls: 1, farms: 1 } },
        // At the mouth of the Vistula, so the Germans reach east along the Baltic.
        { name: "Gutones", lon: 18.7, lat: 54.1, land: "north", people: 3000, built: { archeryRange: 1, port: 1 } },
        { name: "Marcomannia", lon: 14.4, lat: 50.0, land: "north", people: 3500, built: { barracks: 1, archeryRange: 1 } },
      ],
    },
    {
      id: "scythians", name: "Scythian Kingdom", shortName: "Scythia", color: "#1fb5a8", culture: "thracian", controller: "ai",
      rivals: ["dacians", "pontus"],
      cities: [
        { name: "Tanais", lon: 39.33, lat: 47.27, land: "danube", capital: true, built: { archeryRange: 1, stables: 1, port: 1 } },
        { name: "Alania", lon: 40.3, lat: 45.3, land: "danube", people: 3500, built: { stables: 1, walls: 1, farms: 1 } },
        // North into the forest-steppe, toward the empty east, rather than on
        // the steppe between Tanais and Dacia.
        { name: "Sarmatia", lon: 34.0, lat: 50.0, land: "danube", people: 2000, built: { stables: 1 } },
      ],
    },
    {
      id: "thrace", name: "Odrysian Thrace", shortName: "Thrace", color: "#b89be6", culture: "thracian", controller: "ai",
      rivals: ["macedon", "dacians"],
      cities: [
        { name: "Tylis", lon: 27.0, lat: 42.7, land: "danube", capital: true, built: { barracks: 1, stables: 1, farms: 1 } },
        { name: "Getae", lon: 27.5, lat: 44.6, land: "danube", people: 2500, built: { archeryRange: 1 } },
        // On the European shore of the Propontis, west of its real site: spacing
        // from Tylis had pushed it across the strait into Asia.
        { name: "Byzantion", lon: 27.55, lat: 40.98, land: "danube", keepSite: true, people: 4000, built: { barracks: 1, walls: 1, port: 1 } },
      ],
    },
    {
      id: "celtiberians", name: "Iberian Tribes", shortName: "Spain", color: "#f0907c", culture: "celtic", controller: "ai",
      rivals: ["carthage", "arverni"],
      cities: [
        { name: "Asturica", lon: -6.05, lat: 42.46, land: "iberia", capital: true, built: { barracks: 1, walls: 1, mine: 1 } },
        { name: "Carthago Nova", lon: -0.98, lat: 37.6, land: "iberia", people: 4000, built: { barracks: 1, market: 1, port: 1 } },
        { name: "Osca", lon: -0.41, lat: 42.14, land: "iberia", people: 2500, built: { archeryRange: 1 } },
      ],
    },
    {
      id: "britons", name: "Britons", shortName: "Britannia", color: "#3a35b8", culture: "celtic", controller: "ai",
      rivals: ["arverni", "germani"],
      cities: [
        { name: "Londinium", lon: -0.13, lat: 51.51, land: "north", capital: true, built: { barracks: 1, stables: 1, farms: 1, port: 1 } },
        { name: "Eburacum", lon: -1.08, lat: 53.96, land: "north", people: 3000, built: { barracks: 1 } },
        { name: "Deva", lon: -2.89, lat: 53.19, land: "north", people: 2500, built: { mine: 1 } },
        { name: "Samarobriva", lon: 2.3, lat: 49.9, land: "north", people: 3500, built: { archeryRange: 1 } },
      ],
    },
    {
      id: "dacians", name: "Dacian Kingdom", shortName: "Dacia", color: "#7d1f4e", culture: "thracian", controller: "ai",
      rivals: ["thrace", "scythians"],
      cities: [
        { name: "Porolissum", lon: 23.16, lat: 47.17, land: "danube", capital: true, built: { barracks: 1, walls: 1, farms: 1, mine: 1 } },
        { name: "Iazyges", lon: 20.2, lat: 46.6, land: "danube", people: 3500, built: { barracks: 1, stables: 1 } },
        // North-east of the Carpathians, toward the steppe.
        { name: "Bastarnia", lon: 27.8, lat: 48.6, land: "danube", people: 2500, built: { archeryRange: 1 } },
      ],
    },
    {
      id: "pontus", name: "Kingdom of Pontus", shortName: "Pontus", color: "#8d5a3b", culture: "hellenistic", controller: "ai",
      rivals: ["seleucid", "scythians"],
      cities: [
        { name: "Amaseia", lon: 35.83, lat: 40.65, land: "east", capital: true, built: { barracks: 1, stables: 1, walls: 1 } },
        { name: "Sinope", lon: 35.15, lat: 42.03, land: "east", people: 4000, built: { barracks: 1, port: 1 } },
        { name: "Trapezus", lon: 39.72, lat: 41.0, land: "east", people: 3000, built: { archeryRange: 1, port: 1 } },
      ],
    },
  ],
};
