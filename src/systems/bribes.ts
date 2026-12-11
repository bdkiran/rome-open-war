/**
 * Bribes: a diplomat next to another faction's army in the field, led by a
 * general, offers gold. If the general takes it, his army joins the briber
 * where it stands; the diplomat is used up either way, and the gold is paid
 * only if he takes it. A bribe starts no war and breaks no faith.
 */
import type { GameContext } from "@/core/context.js";
import { createRng } from "@/core/rng.js";
import { addLog, cityAt, getFaction, updateFaction, type Army, type ArmyId, type Check, type DiplomatId, type FactionId, type GameState } from "@/core/state.js";
import { BRIBE } from "@/data/diplomacy.js";
import { isRebels } from "@/data/rebels.js";
import { trainingCost } from "@/systems/armies.js";
import { generalCap, generalCount, isGeneral } from "@/systems/generals.js";

/** The generals leading an army: the bodyguard regiments' generals. */
function generalsIn(army: Army) {
  return army.regiments.filter(isGeneral).map((r) => r.general!);
}

/**
 * The chance the army's general takes a bribe: BRIBE.chancePerPoint for each
 * point of Loyalty under BRIBE.loyalAt, so a loyal general always refuses.
 * With more than one general in the army, the most loyal answers for it.
 */
export function bribeChance(army: Army): number {
  const generals = generalsIn(army);
  if (generals.length === 0) return 0;
  const loyalty = Math.max(...generals.map((g) => g.loyalty));
  return Math.max(0, Math.min(1, (BRIBE.loyalAt - loyalty) * BRIBE.chancePerPoint));
}

/**
 * The gold a bribe costs: BRIBE.costShare of what the army would cost to
 * train as it stands, raised by BRIBE.perAuthority for each point of its
 * general's Authority (the highest, with more than one). Whole gold.
 */
export function bribePrice(army: Army): number {
  const value = army.regiments.reduce((n, r) => n + trainingCost(r.unit, r.soldiers, r.tier).gold, 0);
  const authority = Math.max(0, ...generalsIn(army).map((g) => g.authority));
  return Math.ceil(value * BRIBE.costShare * (1 + authority * BRIBE.perAuthority));
}

/** Whether an army is laying siege: it stands next to a city its owner besieges. */
function layingSiege(ctx: GameContext, state: GameState, army: Army): boolean {
  return ctx.topology.neighbors(army.tile).some((t) => cityAt(state, t)?.besiegedBy === army.owner);
}

/**
 * Whether a faction's diplomat can offer a bribe to an army: the army is
 * another faction's (not the Rebels'), led by a general, out in the field
 * (not in a city, not laying siege), and the diplomat stands on or next to
 * its tile. The briber needs the gold, and room for another general.
 */
export function canBribe(ctx: GameContext, state: GameState, factionId: FactionId, diplomatId: DiplomatId, armyId: ArmyId): Check {
  const diplomat = state.diplomats[diplomatId];
  if (!diplomat || diplomat.owner !== factionId) return { ok: false, reason: "That diplomat isn't yours." };
  const army = state.armies[armyId];
  if (!army || army.owner === factionId || isRebels(army.owner)) return { ok: false, reason: "There's no army there to bribe." };
  if (diplomat.tile !== army.tile && !ctx.topology.neighbors(diplomat.tile).includes(army.tile)) {
    return { ok: false, reason: "Your diplomat must stand next to the army." };
  }
  const generals = generalsIn(army);
  if (generals.length === 0) return { ok: false, reason: "Only an army led by a general can be bribed." };
  if (cityAt(state, army.tile)) return { ok: false, reason: "An army in a city can't be bribed." };
  if (layingSiege(ctx, state, army)) return { ok: false, reason: "An army laying siege can't be bribed." };
  if (generalCount(state, factionId) + generals.length > generalCap(state, factionId)) {
    return { ok: false, reason: "You have no room for another general." };
  }
  const price = bribePrice(army);
  if ((getFaction(state, factionId)?.gold ?? 0) < price) return { ok: false, reason: `The bribe costs ${price} gold.` };
  return { ok: true };
}

/**
 * Offers the bribe. Call canBribe first. The diplomat is used up; with
 * bribeChance the general takes the gold and his army changes sides where
 * it stands, its march cancelled and its moves spent for this turn.
 */
export function bribe(state: GameState, factionId: FactionId, diplomatId: DiplomatId, armyId: ArmyId): GameState {
  const army = state.armies[armyId];
  const general = generalsIn(army)[0];
  const victim = army.owner;
  const name = (id: FactionId) => getFaction(state, id)?.shortName ?? "Unknown";
  const rng = createRng(state.rngState);
  const taken = rng.next() < bribeChance(army);
  const { [diplomatId]: _used, ...diplomats } = state.diplomats;
  let next: GameState = { ...state, diplomats, rngState: rng.state };
  if (!taken) {
    return addLog(next, `${general.name} of ${name(victim)} refused ${name(factionId)}'s gold.`, { kind: "war", factions: [factionId, victim], major: true });
  }
  const price = bribePrice(army);
  const turned: Army = {
    ...army,
    owner: factionId,
    destination: null,
    regiments: army.regiments.map((r) => ({ ...r, movementLeft: 0 })),
  };
  next = updateFaction({ ...next, armies: { ...next.armies, [armyId]: turned } }, factionId, (f) => ({ ...f, gold: f.gold - price }));
  const regiments = army.regiments.length;
  return addLog(
    next,
    `${general.name} of ${name(victim)} took ${name(factionId)}'s gold: his army of ${regiments} regiment${regiments === 1 ? "" : "s"} goes over to ${name(factionId)}.`,
    { kind: "war", factions: [factionId, victim], major: true },
  );
}
