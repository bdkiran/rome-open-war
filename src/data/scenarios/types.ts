import type { BuildingType } from "@/data/buildings.js";
import type { Culture } from "@/data/cultures.js";
import type { FactionFamily, GeneralTrait } from "@/data/generals.js";
import type { Land } from "@/data/lands.js";
import type { MapEngine } from "@/map/mapEngine.js";

/** A starting city, placed at its real-world location. */
export interface ScenarioCity {
  name: string;
  lon: number;
  lat: number;
  /** The land it's in, which decides who is for hire around it (data/lands.ts). */
  land: Land;
  capital?: boolean;
  /**
   * Stays at its real site instead of being moved away from cities placed
   * before it (see placeCities in core/setup.ts). For a city whose only
   * close neighbour is across the sea, so their land can't overlap anyway.
   */
  keepSite?: boolean;
  /** People living there. Defaults to GAME_SETUP.capitalPopulation or cityPopulation. */
  people?: number;
  /** What's already built there, by level. A capital has a Forum (level 2) besides; anything not listed isn't built. */
  built?: Partial<Record<BuildingType, number>>;
}

export interface ScenarioFaction {
  id: string;
  name: string;
  /** Used in battle reports and other tight spaces. */
  shortName: string;
  color: string;
  /** How its soldiers look on the map. */
  culture: Culture;
  controller: "human" | "ai";
  /** The factions it must see fall to win a short campaign (data/gameSetup.ts, VICTORY): its neighbours and old enemies. */
  rivals: readonly string[];
  /** Where this faction's cities start. They're the only cities it will ever found. */
  cities: readonly ScenarioCity[];
  /** The man who leads its first army, as history has him; none: a random general. */
  general?: ScenarioGeneral;
  /** Its ruling family: the names its young men take as they come of age as generals. */
  family?: FactionFamily;
}

/** A historical general a faction starts with, in place of a random one. */
export interface ScenarioGeneral {
  name: string;
  /** His age when the game starts. */
  age: number;
  command: number;
  authority: number;
  /** A king is the faction: Loyalty 10, so no bribe takes him. */
  loyalty: number;
  trait: GeneralTrait;
}

/** Everything that defines a game before it starts: the map, the factions, and where they begin. */
export interface Scenario {
  name: string;
  mapEngine: MapEngine;
  /** Seeds the game's random numbers. */
  seed: number;
  /** In turn order. */
  factions: readonly ScenarioFaction[];
  /** Cities (by name) whose holder can win the game (see VICTORY in data/gameSetup.ts). None: no key-city victory. */
  keyCities?: readonly string[];
}
