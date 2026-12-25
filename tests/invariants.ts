import { armiesOf, armyAt, atWar, citiesOf, currentFaction, everyArmy, trading, type GameState } from "@/core/state.js";
import { BOAT } from "@/data/boats.js";
import { OPINIONS } from "@/data/opinions.js";
import { DIPLOMAT } from "@/data/diplomacy.js";
import { tradeRoutes } from "@/systems/cities.js";
import { CONSTRUCTION_QUEUE_SIZE } from "@/data/buildings.js";
import { STANCES } from "@/data/combat.js";
import { EVENTS } from "@/data/events.js";
import { GENERAL_EVENTS } from "@/data/generalEvents.js";
import { MAX_EXPERIENCE } from "@/data/experience.js";
import { GENERALS } from "@/data/generals.js";
import { ageOf } from "@/systems/generals.js";
import { ORDER } from "@/data/order.js";
import { REBELS, isRebels } from "@/data/rebels.js";
import { SCOUT } from "@/data/scouts.js";
import { SIEGE } from "@/data/siege.js";
import { TERRAIN } from "@/data/terrain.js";
import { LANDS } from "@/data/lands.js";
import { ARMY_RULES, MERCENARIES, UNITS, regimentSize } from "@/data/units.js";

/**
 * Everything that must hold in any game state, whatever has happened.
 * Returns what's wrong, or an empty list.
 */
export function brokenRules(state: GameState): string[] {
  const broken: string[] = [];
  const at = `turn ${state.turn}`;
  const alive = new Set(state.factions.filter((f) => f.alive).map((f) => f.id));
  // The rebels are never alive, but may hold cities and their garrisons.
  const holders = new Set([...alive, REBELS.id]);

  for (const road of state.roads) {
    if (road.tiles.some((t) => !road.cities.includes(state.regions[t]))) broken.push(`${at}: road ${road.cities.join("–")} leaves its cities' regions`);
  }

  const armyOnTile = new Map<string, string>();
  for (const army of Object.values(state.armies)) {
    const other = armyOnTile.get(army.tile);
    if (other) broken.push(`${at}: ${army.id} and ${other} share tile ${army.tile}`);
    armyOnTile.set(army.tile, army.id);

    if (!holders.has(army.owner)) broken.push(`${at}: ${army.id} belongs to fallen ${army.owner}`);
    if (army.owner === REBELS.id && (army as { rebelled?: true }).rebelled) {
      // A general's army that rebelled keeps its regiments and general: one army's limit only.
      if (army.regiments.length > ARMY_RULES.maxRegiments) broken.push(`${at}: rebelled ${army.id} has ${army.regiments.length} regiments`);
    } else if (army.owner === REBELS.id) {
      // A rebel city's own militia, or a rebel army (data/events.ts): in the field, or holding a city it took.
      const most = Math.max(ORDER.rebels.maxRegiments, EVENTS.rebelArmy.regiments.max);
      if (army.regiments.length > most) broken.push(`${at}: rebel ${army.id} has ${army.regiments.length} regiments`);
      if (army.regiments.some((r) => r.tier !== 1 || r.general || r.mercenary || !(r.unit in EVENTS.rebelArmy.units))) {
        broken.push(`${at}: rebel ${army.id} has more than basic units`);
      }
    }
    if (!TERRAIN[state.tiles[army.tile].terrain].passable) broken.push(`${at}: ${army.id} stands on impassable ${army.tile}`);
    if (army.regiments.length === 0) broken.push(`${at}: ${army.id} has no regiments`);
    if (army.regiments.length > ARMY_RULES.maxRegiments) {
      broken.push(`${at}: ${army.id} has ${army.regiments.length} regiments`);
    }
    for (const r of army.regiments) {
      if (![1, 2, 3].includes(r.tier) || (r.unit === "militia" && r.tier !== 1)) {
        broken.push(`${at}: regiment ${r.id} is ${r.unit} of tier ${r.tier}`);
      }
      if (!(r.soldiers > 0 && r.soldiers <= regimentSize(r.unit))) {
        broken.push(`${at}: regiment ${r.id} has ${r.soldiers} ${r.unit}`);
      }
      if (!Number.isInteger(r.experience) || r.experience < 0 || r.experience > MAX_EXPERIENCE) {
        broken.push(`${at}: regiment ${r.id} has ${r.experience} experience`);
      }
      if (r.mercenary && LANDS[r.mercenary]?.troops[r.tier].unit !== r.unit) broken.push(`${at}: mercenary regiment ${r.id} is ${r.unit} of tier ${r.tier} from ${r.mercenary}`);
      if ((r.unit === "bodyguard") !== (r.general !== undefined)) broken.push(`${at}: regiment ${r.id} is ${r.unit} with general ${r.general?.name}`);
      if (r.general && [r.general.command, r.general.authority, r.general.loyalty].some((n) => !Number.isInteger(n) || n < 0 || n > GENERALS.statCap)) {
        broken.push(`${at}: general ${r.general.name} has stats ${r.general.command}/${r.general.authority}/${r.general.loyalty}`);
      }
      if (r.general && (r.general.born > state.turn || r.general.traits.includes("scarred") !== (r.general.wounds ?? 0) > 0)) {
        broken.push(`${at}: general ${r.general.name} born ${r.general.born}, wounds ${r.general.wounds ?? 0}, traits ${r.general.traits.join(",")}`);
      }
      if (r.general && (ageOf(r.general, state.turn) < 18 || (r.general.traits.includes("old") && ageOf(r.general, state.turn) < GENERALS.oldAge))) {
        broken.push(`${at}: general ${r.general.name} is ${ageOf(r.general, state.turn)}, traits ${r.general.traits.join(",")}`);
      }
      if (r.general?.deeds && Object.values(r.general.deeds).some((n) => !Number.isInteger(n) || n < 0)) {
        broken.push(`${at}: general ${r.general.name} has deeds ${JSON.stringify(r.general.deeds)}`);
      }
      if (r.general && (r.general.traits.length === 0 || new Set(r.general.traits).size !== r.general.traits.length)) {
        broken.push(`${at}: general ${r.general.name} has traits ${r.general.traits.join(",")}`);
      }
      // A Swift general's army may move further, up to his cap.
      if (!(r.movementLeft >= 0 && r.movementLeft <= Math.max(UNITS[r.unit].movement, GENERALS.swiftCap))) {
        broken.push(`${at}: regiment ${r.id} has ${r.movementLeft} movement`);
      }
    }
  }

  // Fleets: on the sea, one a tile, at most BOAT.maxBoats boats, one army aboard at most, ashore nowhere.
  const fleetOnTile = new Map<string, string>();
  for (const [id, fleet] of Object.entries(state.fleets)) {
    if (fleet.id !== id) broken.push(`${at}: fleet ${fleet.id} is filed as ${id}`);
    const n = /^fleet(\d+)$/.exec(id);
    if (n && Number(n[1]) >= state.nextFleetNumber) broken.push(`${at}: fleet ${id} is ahead of the counter`);
    if (state.tiles[fleet.tile].terrain !== "water") broken.push(`${at}: ${fleet.id} is on land at ${fleet.tile}`);
    if (armyOnTile.has(fleet.tile)) broken.push(`${at}: an army stands on ${fleet.id}'s sea tile`);
    const other = fleetOnTile.get(fleet.tile);
    if (other) broken.push(`${at}: ${fleet.id} and ${other} share tile ${fleet.tile}`);
    fleetOnTile.set(fleet.tile, fleet.id);
    if (!alive.has(fleet.owner)) broken.push(`${at}: ${fleet.id} belongs to fallen ${fleet.owner}`);
    if (fleet.boats.length === 0 || fleet.boats.length > BOAT.maxBoats) broken.push(`${at}: ${fleet.id} has ${fleet.boats.length} boats`);
    if (!(fleet.movementLeft >= 0 && fleet.movementLeft <= Math.max(...Object.values(BOAT.speed)))) broken.push(`${at}: ${fleet.id} has ${fleet.movementLeft} movement`);
    const cargo = fleet.cargo;
    if (cargo) {
      if (cargo.owner !== fleet.owner || cargo.tile !== fleet.tile) broken.push(`${at}: ${fleet.id} carries ${cargo.id} of ${cargo.owner} at ${cargo.tile}`);
      if (cargo.regiments.length === 0 || cargo.regiments.length > ARMY_RULES.maxRegiments) broken.push(`${at}: ${fleet.id} carries ${cargo.regiments.length} regiments`);
      if (state.armies[cargo.id]) broken.push(`${at}: ${cargo.id} is both ashore and aboard`);
    }
  }
  const boatIds = Object.values(state.fleets).flatMap((f) => f.boats.map((b) => b.id));
  if (new Set(boatIds).size !== boatIds.length) broken.push(`${at}: a boat is in two fleets`);

  const regimentIds = everyArmy(state).flatMap((a) => a.regiments.map((r) => r.id));
  if (new Set(regimentIds).size !== regimentIds.length) broken.push(`${at}: a regiment is in two armies`);
  // Ids come from the counters, so a new regiment or army (an escaped general's included) never takes a future one.
  for (const id of regimentIds) {
    const n = /^reg(\d+)$/.exec(id);
    if (n && Number(n[1]) >= state.nextRegimentNumber) broken.push(`${at}: regiment ${id} is ahead of the counter`);
  }
  for (const id of Object.keys(state.armies)) {
    const n = /^army(\d+)$/.exec(id);
    if (n && Number(n[1]) >= state.nextArmyNumber) broken.push(`${at}: army ${id} is ahead of the counter`);
    if (state.armies[id].id !== id) broken.push(`${at}: army ${state.armies[id].id} is filed as ${id}`);
  }

  for (const city of Object.values(state.cities)) {
    if (!holders.has(city.owner)) broken.push(`${at}: ${city.name} belongs to fallen ${city.owner}`);
    if (city.owner === REBELS.id && (city.unsettled || city.isCapital || city.recruitQueue.length > 0 || city.constructionQueue.length > 0)) {
      broken.push(`${at}: rebel ${city.name} is unsettled, a capital, or has queues`);
    }
    if (!(city.population > 0)) broken.push(`${at}: ${city.name} has ${city.population} people`);
    if (city.recruitQueue.length > ARMY_RULES.recruitQueueSize) broken.push(`${at}: ${city.name}'s recruitment queue overflows`);
    if (city.constructionQueue.length > CONSTRUCTION_QUEUE_SIZE) broken.push(`${at}: ${city.name}'s construction queue overflows`);
    if (!(city.siegeWorks >= 0 && city.siegeWorks <= SIEGE.maxWorks)) broken.push(`${at}: ${city.name} has ${city.siegeWorks} siege works`);
    if (city.siegeWorks > 0 && (!city.besiegedBy || city.buildings.walls === 0)) broken.push(`${at}: ${city.name} has siege works with no siege or walls`);
    if (city.besiegedBy && !isRebels(city.besiegedBy) && !state.factions.find((f) => f.id === city.besiegedBy)?.alive) broken.push(`${at}: ${city.name} is besieged by a fallen faction`);
    if (!(city.land in LANDS)) broken.push(`${at}: ${city.name} is in no land (${city.land})`);
    if (!(Number.isInteger(city.mercenarySupply) && city.mercenarySupply >= 0 && city.mercenarySupply <= MERCENARIES.supply)) {
      broken.push(`${at}: ${city.name} has ${city.mercenarySupply} mercenaries for hire`);
    }
    const level = city.buildings.government;
    if (!(level >= 1 && level <= 3)) broken.push(`${at}: ${city.name} is level ${level}`);
    if (!(Number.isInteger(city.unrestTurns) && city.unrestTurns >= 0 && city.unrestTurns <= ORDER.riotAfter)) {
      broken.push(`${at}: ${city.name} has ${city.unrestTurns} turns of unrest`);
    }
    if (isRebels(city.owner) && city.unrestTurns !== 0) broken.push(`${at}: rebel ${city.name} counts turns of unrest`);
    const harvest = city.eventOrder;
    const card = harvest?.label === undefined ? undefined : GENERAL_EVENTS.cards.find((c) => c.name === harvest.label);
    if (harvest?.label !== undefined && (!card || card.effect.order !== harvest.points)) broken.push(`${at}: ${city.name} has an event order of ${harvest.points} from ${harvest.label}`);
    if (harvest && harvest.label === undefined && (Math.abs(harvest.points) !== EVENTS.harvest.order || !Number.isInteger(harvest.turn) || harvest.turn > state.turn || harvest.turn < EVENTS.startTurn)) {
      broken.push(`${at}: ${city.name} has a harvest of ${harvest.points} on turn ${harvest.turn}`);
    }
    if (city.cowedOn !== null && city.cowedOn > state.turn) broken.push(`${at}: ${city.name} was cowed on turn ${city.cowedOn}`);
    if (city.formerOwner === city.owner) broken.push(`${at}: ${city.name}'s former owner is its owner`);
    if (city.conqueredOn !== null && (city.formerOwner === null || city.conqueredOn > state.turn)) {
      broken.push(`${at}: ${city.name} was conquered on turn ${city.conqueredOn} from ${city.formerOwner}`);
    }
  }

  for (const faction of state.factions) {
    const capitals = citiesOf(state, faction.id).filter((c) => c.isCapital).length;
    if (faction.alive && capitals !== 1) broken.push(`${at}: ${faction.id} has ${capitals} capitals`);
  }

  const scoutSpots = new Set<string>();
  for (const scout of Object.values(state.scouts)) {
    if (!alive.has(scout.owner)) broken.push(`${at}: ${scout.id} belongs to fallen ${scout.owner}`);
    if (!TERRAIN[state.tiles[scout.tile].terrain].passable) broken.push(`${at}: ${scout.id} stands on impassable ${scout.tile}`);
    if (!(scout.movementLeft >= 0 && scout.movementLeft <= SCOUT.movement)) broken.push(`${at}: ${scout.id} has ${scout.movementLeft} movement`);
    const spot = `${scout.owner}@${scout.tile}`;
    if (scoutSpots.has(spot)) broken.push(`${at}: two of ${scout.owner}'s scouts on ${scout.tile}`);
    scoutSpots.add(spot);
  }

  const diplomatSpots = new Set<string>();
  for (const diplomat of Object.values(state.diplomats)) {
    if (!alive.has(diplomat.owner)) broken.push(`${at}: ${diplomat.id} belongs to fallen ${diplomat.owner}`);
    if (!TERRAIN[state.tiles[diplomat.tile].terrain].passable) broken.push(`${at}: ${diplomat.id} stands on impassable ${diplomat.tile}`);
    if (!(diplomat.movementLeft >= 0 && diplomat.movementLeft <= DIPLOMAT.movement)) broken.push(`${at}: ${diplomat.id} has ${diplomat.movementLeft} movement`);
    const spot = `${diplomat.owner}@${diplomat.tile}`;
    if (diplomatSpots.has(spot)) broken.push(`${at}: two of ${diplomat.owner}'s diplomats on ${diplomat.tile}`);
    diplomatSpots.add(spot);
  }

  // Diplomacy: allies and trade partners are at peace; no siege or trade route between factions at peace or without a pact.
  for (const [key, relation] of Object.entries(state.relations)) {
    const [a, b] = key.split("|");
    if (a >= b || isRebels(a) || isRebels(b)) broken.push(`${at}: relation key ${key} isn't a sorted pair of factions`);
    if (relation.war && (relation.alliance || relation.trade)) broken.push(`${at}: ${a} and ${b} are at war with a pact`);
    for (const [viewer, opinion] of Object.entries(relation.opinion)) {
      if ((viewer !== a && viewer !== b) || !(Math.abs(opinion!) <= OPINIONS.limit)) broken.push(`${at}: ${key} has an opinion of ${opinion} held by ${viewer}`);
    }
  }
  for (const [id, reputation] of Object.entries(state.reputation)) {
    if (isRebels(id) || !(Math.abs(reputation) <= OPINIONS.limit)) broken.push(`${at}: ${id} has a reputation of ${reputation}`);
  }
  for (const city of Object.values(state.cities)) {
    if (city.besiegedBy && !atWar(state, city.besiegedBy, city.owner)) {
      broken.push(`${at}: ${city.besiegedBy} besieges ${city.name} of ${city.owner}, at peace`);
    }
    for (const route of tradeRoutes(state, city)) {
      const partner = state.cities[route.partner].owner;
      if (partner !== city.owner && !trading(state, city.owner, partner)) broken.push(`${at}: ${city.name} trades with ${partner} without a pact`);
    }
  }
  for (const offer of state.offers) {
    if (offer.from === offer.to || !alive.has(offer.from) || !alive.has(offer.to)) broken.push(`${at}: offer ${offer.id} between ${offer.from} and ${offer.to}`);
  }
  for (const f of state.factions) if (f.id !== REBELS.id && !atWar(state, f.id, REBELS.id)) broken.push(`${at}: ${f.id} at peace with the rebels`);

  for (const tile of Object.keys(state.watchtowers)) {
    if (!TERRAIN[state.tiles[tile].terrain].passable) broken.push(`${at}: watchtower on impassable ${tile}`);
    if (!state.regions[tile]) broken.push(`${at}: watchtower at ${tile} is in no city's region`);
    if (Object.values(state.cities).some((c) => c.tile === tile)) broken.push(`${at}: watchtower on a city at ${tile}`);
  }

  for (const faction of state.factions) {
    if (!Number.isInteger(faction.gold)) broken.push(`${at}: ${faction.id} has ${faction.gold} gold, not a whole number`);
    if (faction.alive && citiesOf(state, faction.id).length === 0) broken.push(`${at}: ${faction.id} is alive with no cities`);
    if (!faction.alive && faction.id !== REBELS.id && armiesOf(state, faction.id).length > 0) broken.push(`${at}: fallen ${faction.id} still has armies`);
  }
  const { victory } = state;
  for (const id of victory.keyCities) if (!state.cities[id]) broken.push(`${at}: key city ${id} doesn't exist`);
  if (victory.holding) {
    if (!state.factions.some((f) => f.id === victory.holding!.factionId)) broken.push(`${at}: ${victory.holding.factionId} holds the key cities but doesn't exist`);
    if (victory.holding.since > state.turn) broken.push(`${at}: key cities held since turn ${victory.holding.since}, in the future`);
    if (victory.preset !== "long") broken.push(`${at}: key cities counted outside a long campaign`);
  }
  if (victory.rivalsDown.length > 0 && victory.preset !== "short") broken.push(`${at}: rivals counted outside a short campaign`);
  for (const id of victory.rivalsDown) {
    const faction = state.factions.find((f) => f.id === id);
    if (!faction) broken.push(`${at}: ${id}'s rivals have fallen but it doesn't exist`);
    else if (faction.rivals.some((r) => state.factions.find((f) => f.id === r)?.alive)) broken.push(`${at}: ${id}'s rivals are marked fallen but one stands`);
  }
  for (const faction of state.factions) {
    for (const r of faction.rivals) if (r === faction.id || !state.factions.some((f) => f.id === r)) broken.push(`${at}: ${faction.id} has no such rival as ${r}`);
  }
  if (victory.winner && !state.factions.find((f) => f.id === victory.winner!.factionId)?.alive) {
    broken.push(`${at}: ${victory.winner.factionId} won but has fallen`);
  }

  // Withdrawing: the mark lasts only until the owner's own turn; a paused attack names live armies.
  const current = currentFaction(state).id;
  for (const army of armiesOf(state, current)) if (army.withdrew || army.fled) broken.push(`${at}: ${army.id} is still marked withdrawn or fled on its own turn`);
  const pending = state.pendingAttack;
  if (pending) {
    const attacker = state.armies[pending.armyId];
    const defender = armyAt(state, pending.target);
    if (pending.attacker !== current) broken.push(`${at}: an attack by ${pending.attacker} waits during ${current}'s turn`);
    if (!attacker || attacker.owner !== pending.attacker) broken.push(`${at}: the waiting attack's army ${pending.armyId} isn't ${pending.attacker}'s`);
    if (!defender || defender.owner !== pending.defender) broken.push(`${at}: the waiting attack has no ${pending.defender} army at ${pending.target}`);
    if (pending.attackerStance !== undefined && !STANCES.includes(pending.attackerStance)) broken.push(`${at}: the waiting attack has an invalid stance (${pending.attackerStance})`);
    if (pending.defenderStance !== undefined && !STANCES.includes(pending.defenderStance)) broken.push(`${at}: the waiting attack's defender has an invalid stance (${pending.defenderStance})`);
    if (pending.attackerStance !== undefined && pending.defenderStance !== undefined) broken.push(`${at}: an attack with both stances wasn't fought`);
    if (isRebels(pending.defender) && pending.defenderStance === undefined) broken.push(`${at}: an attack waits on the Rebels, who never answer`);
  }

  // Generals: a living general has fewer wounds than hit points (the last blow kills him).
  for (const army of Object.values(state.armies)) {
    for (const r of army.regiments) {
      const wounds = r.general?.wounds ?? 0;
      if (wounds < 0 || wounds >= GENERALS.hitPoints) broken.push(`${at}: general ${r.general?.name} lives with ${wounds} wounds`);
    }
  }

  // Battle stances: every battle fought records a valid stance for each side.
  for (const battle of state.battles) {
    if (!STANCES.includes(battle.attackerStance) || !STANCES.includes(battle.defenderStance)) {
      broken.push(`${at}: battle ${battle.id} has stances ${battle.attackerStance} / ${battle.defenderStance}`);
    }
    // Its account: each moment in a round that was fought.
    for (const e of battle.events) {
      if (e.round < 1 || e.round > battle.rounds) broken.push(`${at}: battle ${battle.id} tells of round ${e.round} of ${battle.rounds}`);
    }
  }
  return broken;
}
