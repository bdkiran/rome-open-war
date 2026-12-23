/**
 * The scenario with every city bare and at its default size, as if it listed
 * no `people` or `built`. For tests that check a rule from an empty city, so
 * they don't depend on how the real starting cities are balanced.
 */
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import type { Scenario } from "@/data/scenarios/types.js";

export const BARE_WORLD: Scenario = {
  ...ROMAN_WORLD,
  factions: ROMAN_WORLD.factions.map((f) => ({ ...f, cities: f.cities.map(({ people: _people, built: _built, ...city }) => city) })),
};
