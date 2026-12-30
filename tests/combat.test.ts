/**
 * Battles fought in rounds from each unit's stats. Most checks fight with no
 * dice, so they test the stats, not luck.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createRng, type Rng } from "@/core/rng.js";
import { GENERALS } from "@/data/generals.js";
import { generalMorale } from "@/systems/generals.js";
import { COMBAT, STANCE_RULES, STANCES, type Stance } from "@/data/combat.js";
import { LINE_UNITS, morale, regimentSize, UNITS, unitStats, type Tier, type UnitType } from "@/data/units.js";
import { battleStrength, breakingLosses, estimateBattle, meleeBlow, missileBlow, pickStance, resolveBattle, stanceShares, type Battlefield, type Troops } from "@/systems/combat.js";

const OPEN: Battlefield = { defenseBonus: 0, openGround: true };
const ROUGH: Battlefield = { defenseBonus: 0, openGround: false };

const regiment = (unit: UnitType, tier: Tier = 1): Troops[] => [{ unit, soldiers: regimentSize(unit), tier }];
const wins = (attackers: Troops[], defenders: Troops[], field = OPEN) => resolveBattle(attackers, defenders, field, null).attackerWins;

/** Soldiers of a unit in full regiments and one smaller one for the rest. */
function regiments(unit: UnitType, soldiers: number, tier: Tier = 1): Troops[] {
  const out: Troops[] = [];
  for (let left = soldiers; left > 0; left -= regimentSize(unit)) out.push({ unit, soldiers: Math.min(regimentSize(unit), left), tier });
  return out;
}

/** How many soldiers of `unit` it takes to beat `defenders`, attacking: found by halving. */
function soldiersToBeat(unit: UnitType, defenders: Troops[], field = OPEN, tier: Tier = 1): number {
  let lo = 1;
  let hi = 5000;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (wins(regiments(unit, mid, tier), defenders, field)) hi = mid;
    else lo = mid;
  }
  return hi;
}

describe("the counters, regiment against regiment", () => {
  // Three power units counter each other and the cheap lines; each cheap counter stops one power unit.
  const counters: [UnitType, UnitType][] = [
    ["swordsmen", "spearmen"],
    ["swordsmen", "skirmishers"],
    ["archers", "swordsmen"],
    ["archers", "spearmen"],
    ["cavalry", "archers"],
    ["cavalry", "skirmishers"],
    ["spearmen", "cavalry"],
    ["skirmishers", "archers"],
  ];
  for (const [counter, victim] of counters) {
    it(`${counter} beat ${victim}, attacking or defending, on open or rough ground`, () => {
      for (const field of [OPEN, ROUGH]) {
        assert.equal(wins(regiment(counter), regiment(victim), field), true, "attacking");
        assert.equal(wins(regiment(victim), regiment(counter), field), false, "defending");
      }
    });
  }

  it("lets spearmen and archers beat a militia regiment, which beats neither", () => {
    for (const unit of ["spearmen", "archers"] as const) {
      assert.equal(wins(regiment(unit), regiment("militia")), true, `${unit} attacking`);
      assert.equal(wins(regiment("militia"), regiment(unit)), false, `militia attacking ${unit}`);
    }
  });
});

describe("skirmishers", () => {
  it("beat a militia regiment on open ground, attacking or defending", () => {
    assert.equal(wins(regiment("skirmishers"), regiment("militia")), true, "attacking");
    assert.equal(wins(regiment("militia"), regiment("skirmishers")), false, "defending");
  });

  it("throw their javelins for their range only (one round)", () => {
    // Against a crowd that breaks them in the first melee round, all they deal is
    // one round of javelins and at most one round of melee: a second round
    // would double the javelins.
    const s = regimentSize("skirmishers");
    const javelins = s * COMBAT.killRate * (UNITS.skirmishers.missiles / COMBAT.piercingArmor);
    const melee = s * COMBAT.killRate * (UNITS.skirmishers.attack / UNITS.militia.armor);
    const r = resolveBattle(regiment("skirmishers"), regiments("militia", 100000), ROUGH, null);
    assert.ok(r.defenderLosses >= javelins * 0.99, `${r.defenderLosses} against ${javelins}`);
    assert.ok(r.defenderLosses <= javelins + melee, `${r.defenderLosses} against ${javelins + melee}`);
  });

  it("carry shields that block their share of arrows", () => {
    const archers = unitStats("archers", 1);
    const arrows = (target: UnitType) => missileBlow(archers, unitStats(target, 1), 0);
    assert.ok(Math.abs(arrows("skirmishers") / arrows("swordsmen") - (1 - UNITS.skirmishers.shield)) < 1e-9);
  });
});

describe("stats", () => {
  it("makes an advanced or elite regiment fight like at least 1.3 or 1.6 times as many basic soldiers (more, for its morale and as extra men strike less)", () => {
    for (const [tier, times] of [[2, 1.3], [3, 1.6]] as const) {
      for (const unit of ["spearmen", "cavalry"] as const) {
        const vsDrilled = soldiersToBeat(unit, regiment(unit, tier));
        const vsMore = soldiersToBeat(unit, regiments(unit, Math.round(regimentSize(unit) * times)));
        assert.ok(vsDrilled / vsMore > 0.97 && vsDrilled / vsMore < 1.5, `${unit} tier ${tier}: ${vsDrilled} against ${vsMore}`);
      }
    }
  });

  it("makes a +50% defense bonus worth nearly twice the defenders", () => {
    const needed = soldiersToBeat("spearmen", regiment("spearmen"), { defenseBonus: 0.5, openGround: false });
    assert.ok(needed / 180 > 1.7 && needed / 180 < 2, `${needed}`);
  });

  it("makes a bigger army pay for its win, as men beyond the enemy's number strike less", () => {
    // Half as many again: it would lose about 23% if every man struck.
    const won = resolveBattle(regiments("spearmen", 1500), regiments("spearmen", 1000), ROUGH, null);
    assert.equal(won.attackerWins, true);
    assert.ok(won.attackerLosses / 1500 > 0.27, `${won.attackerLosses}`);
  });

  it("lets cavalry charge only when attacking on open ground", () => {
    // Against spearmen: militia break so early that the charge makes no difference to the cavalry needed.
    const open = soldiersToBeat("cavalry", regiment("spearmen"), OPEN);
    const rough = soldiersToBeat("cavalry", regiment("spearmen"), ROUGH);
    assert.ok(open < rough, `${open} on open ground, ${rough} on rough`);
    // Defending cavalry never charge: the ground doesn't matter to them.
    assert.equal(soldiersToBeat("militia", regiment("cavalry"), OPEN), soldiersToBeat("militia", regiment("cavalry"), ROUGH));
  });

  it("makes armor-piercing worth more against heavier armor", () => {
    const swordsmen = unitStats("swordsmen", 1);
    const gain = (armor: number) => meleeBlow(swordsmen, { ...unitStats("militia", 1), armor }) / (swordsmen.attack / armor);
    assert.ok(Math.abs(gain(10) - 1) < 1e-9, "nothing to pierce at COMBAT.piercingArmor");
    assert.ok(gain(30) > gain(20) && gain(20) > 1, `${gain(20)} at 20, ${gain(30)} at 30`);
  });

  it("gives a bonus against mounted units or units on foot, never both", () => {
    const spearmen = unitStats("spearmen", 1);
    const cavalry = unitStats("cavalry", 1);
    const foot = unitStats("militia", 1);
    assert.equal(meleeBlow(spearmen, cavalry), (spearmen.attack + spearmen.bonusVsMounted) / cavalry.armor);
    assert.equal(meleeBlow(spearmen, foot), spearmen.attack / foot.armor);
    assert.equal(meleeBlow(cavalry, foot), (cavalry.attack + cavalry.bonusVsInfantry) / foot.armor);
    assert.equal(meleeBlow(cavalry, cavalry), cavalry.attack / cavalry.armor);
  });

  it("lasts as many rounds of missiles as the longest range, and none without missile troops", () => {
    // Against a crowd that breaks them as soon as it strikes: the crowd strikes once the missiles are done.
    const crowd = regiments("militia", 100000);
    const roundsAgainstCrowd = (unit: UnitType) => resolveBattle(regiment(unit), crowd, ROUGH, null).rounds;
    assert.equal(roundsAgainstCrowd("spearmen"), 1, "no missiles: melee from the first round");
    assert.equal(roundsAgainstCrowd("skirmishers"), 1 + UNITS.skirmishers.range);
    assert.equal(roundsAgainstCrowd("archers"), 1 + UNITS.archers.range);
  });

  it("gives spearmen their anti-cavalry only against horsemen", () => {
    // Against militia, spearmen do better than militia would; against cavalry, far better.
    const vsMilitia = soldiersToBeat("spearmen", regiment("militia")) / soldiersToBeat("militia", regiment("militia"));
    const vsCavalry = soldiersToBeat("spearmen", regiment("cavalry")) / soldiersToBeat("militia", regiment("cavalry"));
    assert.ok(vsCavalry < vsMilitia * 0.7, `${vsCavalry.toFixed(2)} against cavalry, ${vsMilitia.toFixed(2)} against militia`);
  });
});

describe("regiments in battle", () => {
  it("breaks a side by its regiments' morale: militia quickly, elites slowly", () => {
    assert.ok(morale("militia") < morale("spearmen") && morale("spearmen") < morale("spearmen", 3));
    const mixed = [...regiment("militia"), ...regiment("spearmen", 3)];
    assert.equal(breakingLosses(mixed), regimentSize("militia") * morale("militia") + regimentSize("spearmen") * morale("spearmen", 3));
    // The beaten side's losses stop at its breaking point.
    const lostBy = (unit: UnitType, tier: Tier = 1) => {
      const defenders = regiment(unit, tier);
      const r = resolveBattle(regiments("swordsmen", 8 * regimentSize("swordsmen"), 3), defenders, ROUGH, null);
      assert.equal(r.attackerWins, true);
      return r.defenderLosses / defenders[0].soldiers;
    };
    assert.ok(Math.abs(lostBy("militia") - morale("militia")) < 0.01, `militia lost ${lostBy("militia")}`);
    assert.ok(Math.abs(lostBy("spearmen") - morale("spearmen")) < 0.01);
    assert.ok(Math.abs(lostBy("spearmen", 3) - morale("spearmen", 3)) < 0.01);
  });

  it("spreads arrows over everyone, by soldiers", () => {
    // Enough archers to break the defenders in the first volley, before any
    // melee. Both units take the same share until the militia run at their
    // morale; the rest of the volley falls on the swordsmen alone.
    const attackers = regiments("archers", 10 * regimentSize("archers"));
    const defenders: Troops[] = [...regiments("militia", 3 * regimentSize("militia")), regiment("swordsmen")[0]];
    const r = resolveBattle(attackers, defenders, ROUGH, null);
    assert.equal(r.rounds, 1);
    const lost = (i: number) => 1 - r.defenderSoldiers[i] / defenders[i].soldiers;
    assert.ok(Math.abs(lost(0) - morale("militia")) < 0.01, `militia lost ${lost(0).toFixed(2)}`);
    assert.ok(lost(3) >= lost(0) - 0.01, `militia lost ${lost(0).toFixed(2)}, swordsmen ${lost(3).toFixed(2)}`);
  });

  it("makes spearmen beat militia bought with the same gold", () => {
    const gold = 1000;
    const bought = (unit: UnitType) => regiments(unit, Math.round(gold / UNITS[unit].goldPerSoldier));
    assert.equal(wins(bought("spearmen"), bought("militia")), true, "spearmen attacking");
    assert.equal(wins(bought("militia"), bought("spearmen")), false, "militia attacking");
  });
});

describe("a battle", () => {
  const armyA: Troops[] = [
    { unit: "spearmen", soldiers: 180, tier: 1 },
    { unit: "spearmen", soldiers: 90, tier: 1 },
    { unit: "archers", soldiers: 160, tier: 2 },
    { unit: "cavalry", soldiers: 120, tier: 1 },
  ];
  const armyB: Troops[] = [
    { unit: "militia", soldiers: 220, tier: 1 },
    { unit: "spearmen", soldiers: 180, tier: 3 },
    { unit: "archers", soldiers: 160, tier: 1 },
  ];

  it("breaks the loser no later than its morale, and leaves both sides whole soldiers, the winner at least one", () => {
    const rng = createRng(7);
    const total = (side: Troops[]) => side.reduce((sum, t) => sum + t.soldiers, 0);
    for (let i = 0; i < 300; i++) {
      const r = resolveBattle(armyA, armyB, { defenseBonus: (i % 4) * 0.2, openGround: i % 2 === 0 }, rng);
      for (const [left, start] of [[r.attackerSoldiers, armyA], [r.defenderSoldiers, armyB]] as const) {
        assert.ok(left.every((n, j) => Number.isInteger(n) && n >= 0 && n <= start[j].soldiers));
      }
      const [winner, loserLosses, loserStart] = r.attackerWins
        ? [r.attackerSoldiers, r.defenderLosses, armyB]
        : [r.defenderSoldiers, r.attackerLosses, armyA];
      assert.ok(winner.some((n) => n > 0));
      // Each unit runs at its morale, or sooner if shaken by another's breaking.
      assert.ok(loserLosses > 0 && loserLosses <= breakingLosses(loserStart) + 0.02 * total(loserStart), `the loser lost ${loserLosses} of ${total(loserStart)}`);
      assert.ok(r.rounds >= 1);
    }
  });

  it("plays out the same way from the same seed", () => {
    const once = resolveBattle(armyA, armyB, OPEN, createRng(42));
    const again = resolveBattle(armyA, armyB, OPEN, createRng(42));
    assert.deepEqual(again, once);
  });

  it("has a quick strength that names the winner of a battle fought without luck", () => {
    const units: UnitType[] = ["militia", ...LINE_UNITS];
    for (const a of units) {
      for (const d of units) {
        for (const field of [OPEN, ROUGH, { defenseBonus: 0.35, openGround: false }]) {
          const s = battleStrength(regiment(a), regiment(d), field);
          // Too close to call either way is fine.
          if (Math.abs(Math.log(s.attacker / s.defender)) < 0.1) continue;
          assert.equal(wins(regiment(a), regiment(d), field), s.attacker > s.defender, `${a} attacking ${d}`);
        }
      }
    }
  });

  it("estimates the same odds every time, close to the real ones", () => {
    const field = { defenseBonus: 0.1, openGround: false };
    const odds = estimateBattle(armyA, armyB, field, 1234);
    assert.equal(estimateBattle(armyA, armyB, field, 1234), odds);
    const rng = createRng(99);
    let won = 0;
    for (let i = 0; i < 1000; i++) if (resolveBattle(armyA, armyB, field, rng).attackerWins) won++;
    assert.ok(Math.abs(odds - won / 1000) < 0.07, `${odds} estimated, ${won / 1000} fought`);
  });
});

describe("morale", () => {
  const lost = (left: readonly number[], side: readonly Troops[], i: number) => 1 - left[i] / side[i].soldiers;
  const bodyguard = (wounds = 0): Troops => ({ unit: "bodyguard", soldiers: GENERALS.bodyguardSize, general: { name: "Testus", traits: [], command: 0, authority: 0, loyalty: 6, born: 0, age: 30, wounds } });
  const spears = (n: number) => regiments("spearmen", n * regimentSize("spearmen"));
  const swords = (n: number) => regiments("swordsmen", n * regimentSize("swordsmen"));
  /** Dice that roll `first` once, then 0.5 (no luck either way) for ever. */
  const rolls = (first: number): Rng => {
    let n = 0;
    return { next: () => (n++ === 0 ? first : 0.5), state: 0 };
  };

  it("stops a lone regiment at its morale", () => {
    const defenders = regiment("spearmen");
    const r = resolveBattle(swords(6), defenders, ROUGH, null);
    assert.equal(r.attackerWins, true);
    assert.ok(Math.abs(lost(r.defenderSoldiers, defenders, 0) - morale("spearmen")) < 0.01);
  });

  it("breaks each unit on its own: the militia run first, and their break shakes the rest", () => {
    const defenders: Troops[] = [...regiment("militia"), ...spears(3)];
    const r = resolveBattle(swords(8), defenders, ROUGH, null);
    assert.equal(r.attackerWins, true);
    assert.ok(Math.abs(lost(r.defenderSoldiers, defenders, 0) - morale("militia")) < 0.01, "the militia run at their morale");
    const share = defenders[0].soldiers / defenders.reduce((sum, t) => sum + t.soldiers, 0);
    const shaken = morale("spearmen") - COMBAT.breakShock * share;
    for (const i of [1, 2, 3]) {
      assert.ok(Math.abs(lost(r.defenderSoldiers, defenders, i) - shaken) < 0.01, `spearmen lost ${lost(r.defenderSoldiers, defenders, i).toFixed(3)}, expected ${shaken.toFixed(3)}`);
    }
  });

  it("lets a big unit's break take the rest with it", () => {
    // Militia most of the side: their break shakes the few spearmen, who run far short of their own morale.
    const defenders: Troops[] = [...regiments("militia", 6 * regimentSize("militia")), ...spears(1)];
    const r = resolveBattle(swords(8), defenders, ROUGH, null);
    assert.equal(r.attackerWins, true);
    const spearmen = lost(r.defenderSoldiers, defenders, defenders.length - 1);
    const share = 1 - defenders[defenders.length - 1].soldiers / defenders.reduce((sum, t) => sum + t.soldiers, 0);
    const shaken = morale("spearmen") - COMBAT.breakShock * share;
    assert.ok(spearmen <= shaken + 0.01, `spearmen fought on to ${spearmen.toFixed(3)} lost; shaken, they should run by ${shaken.toFixed(3)}`);
  });

  it("steadies a general's side while he's on the line", () => {
    const defenders: Troops[] = [bodyguard(), ...spears(3)];
    const r = resolveBattle(swords(10), defenders, ROUGH, null);
    assert.equal(r.attackerWins, true);
    assert.ok(Math.abs(lost(r.defenderSoldiers, defenders, 1) - (morale("spearmen") + generalMorale(0))) < 0.01);
  });

  it("shakes his side hard when a general falls, and his bodyguard goes with him", () => {
    const defenders: Troops[] = [bodyguard(GENERALS.hitPoints - 1), ...spears(3)];
    const fell = resolveBattle(swords(10), defenders, ROUGH, rolls(0));
    const stood = resolveBattle(swords(10), defenders, ROUGH, rolls(0.5));
    assert.equal(fell.defenderSoldiers[0], 0);
    assert.ok(stood.defenderSoldiers[0] > 0);
    assert.deepEqual(fell.defenderWounded, [false, false, false, false]);
    const shaken = morale("spearmen") - GENERALS.deathShock;
    assert.ok(Math.abs(lost(fell.defenderSoldiers, defenders, 1) - shaken) < 0.01, `spearmen lost ${lost(fell.defenderSoldiers, defenders, 1).toFixed(3)}`);
  });

  it("wounds a general struck down the first time: carried off with his riders, his side shaken the same", () => {
    const defenders: Troops[] = [bodyguard(), ...spears(3)];
    const hit = resolveBattle(swords(10), defenders, ROUGH, rolls(0));
    assert.equal(hit.defenderSoldiers[0], GENERALS.bodyguardSize, "his bodyguard rode off with him, riders kept");
    assert.deepEqual(hit.defenderWounded, [true, false, false, false]);
    const shaken = morale("spearmen") - GENERALS.deathShock;
    assert.ok(Math.abs(lost(hit.defenderSoldiers, defenders, 1) - shaken) < 0.01, `spearmen lost ${lost(hit.defenderSoldiers, defenders, 1).toFixed(3)}`);
  });

  it("can lose a battle by a general's fall", () => {
    const defenders: Troops[] = [bodyguard(GENERALS.hitPoints - 1), ...spears(3)];
    const turned = [2, 3, 4, 5, 6, 7, 8].some((n) =>
      !resolveBattle(swords(n), defenders, ROUGH, rolls(0.5)).attackerWins && resolveBattle(swords(n), defenders, ROUGH, rolls(0)).attackerWins);
    assert.ok(turned);
  });

  it("never kills a general in a battle fought without dice", () => {
    const defenders: Troops[] = [bodyguard(), ...spears(3)];
    const r = resolveBattle(regiment("militia"), defenders, OPEN, null);
    assert.equal(r.attackerWins, false);
    assert.ok(r.defenderSoldiers[0] > 0);
  });

  it("makes troops with nowhere to flee fight to the last, at a higher price", () => {
    const defenders = spears(2);
    const trapped: Battlefield = { ...ROUGH, escapes: { attackers: [true], defenders: defenders.map(() => false) } };
    const free = resolveBattle(swords(8), defenders, ROUGH, null);
    const last = resolveBattle(swords(8), defenders, trapped, null);
    assert.equal(last.attackerWins, true);
    assert.deepEqual(last.defenderSoldiers, [0, 0]);
    assert.ok(last.attackerLosses > free.attackerLosses, `${last.attackerLosses} against ${free.attackerLosses}`);
    // And the odds the AI uses price it in.
    assert.ok(estimateBattle(swords(1.25), defenders, trapped, 1) < estimateBattle(swords(1.25), defenders, ROUGH, 1));
  });
  describe("the battle's account", () => {
    const told = (r: ReturnType<typeof resolveBattle>) => r.events.map((e) => `${e.side} ${e.unit} ${e.what}`);

    it("tells which units broke, and which ran early, shaken", () => {
      const defenders: Troops[] = [...regiments("militia", 6 * regimentSize("militia")), ...spears(1)];
      const r = resolveBattle(swords(8), defenders, ROUGH, null);
      assert.deepEqual(told(r), ["defender militia broke", "defender spearmen shaken"]);
      assert.ok(r.events[0].round <= r.events[1].round);
      assert.ok(r.events.every((e) => e.round >= 1 && e.round <= r.rounds));
    });

    it("tells troops with nowhere to flee were cut down", () => {
      const defenders = spears(2);
      const trapped: Battlefield = { ...ROUGH, escapes: { attackers: [true], defenders: defenders.map(() => false) } };
      assert.deepEqual(told(resolveBattle(swords(8), defenders, trapped, null)), ["defender spearmen cut down"]);
    });

    it("tells a general was wounded the first time he's struck down", () => {
      const r = resolveBattle(swords(10), [bodyguard(), ...spears(3)], ROUGH, rolls(0));
      assert.deepEqual(r.events[0], { round: 1, side: "defender", what: "wounded", unit: "bodyguard", general: "Testus" });
      assert.ok(!told(r).includes("defender bodyguard broke") && !told(r).includes("defender bodyguard cut down"), "his bodyguard isn't told again");
    });

    it("tells a general fell, by name, before his side broke", () => {
      const r = resolveBattle(swords(10), [bodyguard(GENERALS.hitPoints - 1), ...spears(3)], ROUGH, rolls(0));
      assert.deepEqual(r.events[0], { round: 1, side: "defender", what: "fell", unit: "bodyguard", general: "Testus" });
      assert.ok(!told(r).includes("defender bodyguard broke"), "his bodyguard isn't told again");
      assert.equal(told(r).at(-1), "defender spearmen shaken", "shaken by his fall, they ran early");
    });
  });
});

describe("battle stances", () => {
  const all: UnitType[] = ["militia", ...LINE_UNITS];
  const field = (attacker: Stance, defender: Stance, base = OPEN): Battlefield => ({ ...base, attackerStance: attacker, defenderStance: defender });

  it("leaves a battle with both sides Steady exactly as it was", () => {
    const attackers = [...regiment("swordsmen"), ...regiment("archers"), ...regiment("cavalry", 2)];
    const defenders = [...regiment("spearmen"), ...regiment("militia"), ...regiment("skirmishers")];
    for (const base of [OPEN, ROUGH, { defenseBonus: 0.4, openGround: false }]) {
      const plain = resolveBattle(attackers, defenders, base, createRng(7));
      const steady = resolveBattle(attackers, defenders, field("steady", "steady", base), createRng(7));
      assert.deepEqual(steady, plain);
    }
  });

  /** The odds over a thousand battles, so one seed's luck doesn't decide a test. */
  const odds = (a: Troops[], d: Troops[], f: Battlefield) =>
    [11, 23, 37, 51, 77].reduce((sum, seed) => sum + estimateBattle(a, d, f, seed), 0) / 5;

  it("gives each stance the better of one other, between equal armies", () => {
    const army = [...regiment("spearmen"), ...regiment("swordsmen"), ...regiment("cavalry")];
    const even = odds(army, army, field("steady", "steady", ROUGH));
    for (const own of STANCES) {
      const beaten = STANCE_RULES.beats[own];
      assert.ok(odds(army, army, field(own, beaten, ROUGH)) > even + 0.05, `${own} against ${beaten}`);
      assert.ok(odds(army, army, field(beaten, own, ROUGH)) < even - 0.05, `${beaten} against ${own}`);
    }
  });

  it("lets more of an Aggressive side's extra men strike, unless the enemy is Steady", () => {
    const [many, few] = [regiments("spearmen", 1500), regiments("spearmen", 1000)];
    // The bigger side's losses: the fewer of its men strike, the longer it takes and the more it loses.
    const lost = (a: Stance, d: Stance) => resolveBattle(many, few, field(a, d, ROUGH), null).attackerLosses;
    assert.ok(lost("aggressive", "aggressive") < lost("steady", "steady"));
    assert.ok(lost("aggressive", "steady") >= lost("steady", "steady"));
  });

  it("keeps every regiment matchup's winner when both sides pick their best stance", () => {
    // The odds for each pair of stances, with the dice (1,000 battles over five seeds, so no one
    // seed's luck hides a close cell); each side picks the stance with the best worst case.
    const grid = (u: UnitType, v: UnitType, base: Battlefield) => STANCES.map((a) => STANCES.map((d) => odds(regiment(u), regiment(v), field(a, d, base))));
    for (const base of [OPEN, { defenseBonus: 0.075, openGround: false }]) {
      for (const u of all) for (const v of all) {
        if (u === v) continue;
        const g = grid(u, v, base);
        const before = g[0][0];
        if (before > 0.4 && before < 0.6) continue;
        const worstA = g.map((row) => Math.min(...row));
        const a = worstA.indexOf(Math.max(...worstA));
        const worstD = STANCES.map((_, j) => Math.max(...g.map((row) => row[j])));
        const d = worstD.indexOf(Math.min(...worstD));
        assert.equal(g[a][d] > 0.5, before > 0.5, `${u} against ${v}: ${Math.round(before * 100)}% Steady, ${Math.round(g[a][d] * 100)}% as ${STANCES[a]} against ${STANCES[d]}`);
      }
    }
  });

  it("makes every stance the best answer to another, for every unit", () => {
    // Four regiments of each unit against four of every unit, attacking in the open and in rough
    // ground, the other side sized so that Steady against Steady is even. Against each stance the
    // enemy may take, which of ours does best? Each must be the answer in at least 4 of the 36.
    const FOREST: Battlefield = { defenseBonus: 0.075, openGround: false };
    const four = (unit: UnitType, k = 1): Troops[] =>
      Array.from({ length: 4 }, () => ({ unit, soldiers: Math.max(1, Math.round(regimentSize(unit) * k)), tier: 1 as Tier }));
    for (const unit of LINE_UNITS) {
      const answers: Record<Stance, number> = { steady: 0, aggressive: 0, skirmish: 0 };
      const mine = four(unit);
      for (const enemy of all) for (const base of [OPEN, FOREST]) {
        let lo = 0.1, hi = 10;
        for (let i = 0; i < 16; i++) {
          const m = Math.sqrt(lo * hi);
          const s = battleStrength(mine, four(enemy, m), base);
          if (s.attacker > s.defender) lo = m; else hi = m;
        }
        const defenders = four(enemy, Math.sqrt(lo * hi));
        for (const theirs of STANCES) {
          const edges = STANCES.map((own) => {
            const s = battleStrength(mine, defenders, field(own, theirs, base));
            return s.attacker / s.defender;
          });
          answers[STANCES[edges.indexOf(Math.max(...edges))]]++;
        }
      }
      for (const stance of STANCES) assert.ok(answers[stance] >= 4, `${unit}: ${JSON.stringify(answers)}`);
    }
  });

  it("has cavalry often charge shooters screened by spearmen, and never hang back", () => {
    const cavalry = [...regiment("cavalry"), ...regiment("cavalry"), ...regiment("cavalry"), ...regiment("cavalry"), ...regiment("spearmen")];
    const archers = [...regiment("archers"), ...regiment("archers"), ...regiment("archers"), ...regiment("spearmen")];
    const shares = stanceShares(cavalry, archers, OPEN, "attacker");
    assert.ok(shares.aggressive > 0.25 && shares.skirmish < 0.05, JSON.stringify(shares));
  });

  it("lets archers gain by keeping their distance from a Steady line, and spearmen hold the line against cavalry", () => {
    const archers = [...regiment("archers"), ...regiment("archers"), ...regiment("archers"), ...regiment("spearmen")];
    const swords = [...regiment("swordsmen"), ...regiment("swordsmen"), ...regiment("swordsmen"), ...regiment("swordsmen"), ...regiment("swordsmen"), ...regiment("spearmen")];
    assert.ok(odds(archers, swords, field("skirmish", "steady")) > odds(archers, swords, field("steady", "steady")) + 0.1);
    const cavalry = [...regiment("cavalry"), ...regiment("cavalry"), ...regiment("cavalry"), ...regiment("spearmen")];
    const spears = [...regiment("spearmen"), ...regiment("spearmen"), ...regiment("spearmen"), ...regiment("archers")];
    const shares = stanceShares(cavalry, spears, OPEN, "defender");
    assert.ok(shares.steady >= Math.max(shares.aggressive, shares.skirmish), JSON.stringify(shares));
  });

  it("mixes the AI's stances, by the roll, so none can always be countered", () => {
    const army = [...regiment("spearmen"), ...regiment("spearmen"), ...regiment("swordsmen"), ...regiment("archers")];
    const shares = stanceShares(army, army, ROUGH, "defender");
    assert.ok(Math.abs(shares.steady + shares.aggressive + shares.skirmish - 1) < 1e-6);
    for (const stance of STANCES) assert.ok(shares[stance] > 0.05 && shares[stance] < 0.8, JSON.stringify(shares));
    const picked = new Set([0, 0.25, 0.5, 0.75, 0.999].map((roll) => pickStance(army, army, ROUGH, "defender", roll)));
    assert.ok(picked.size > 1);
    assert.equal(pickStance(army, army, ROUGH, "defender", 0.4), pickStance(army, army, ROUGH, "defender", 0.4));
  });

  it("gives shooters a round more when a side Skirmishes, and one fewer when a side is Aggressive", () => {
    // A few archers against a crowd: nearly all they deal is their arrows.
    const rounds = (a: Stance, d: Stance) => {
      const r = resolveBattle(regiments("archers", 10), regiments("spearmen", 100000), field(a, d, ROUGH), null);
      return r.defenderLosses;
    };
    assert.ok(rounds("skirmish", "steady") > rounds("steady", "steady"));
    assert.ok(rounds("aggressive", "aggressive") < rounds("steady", "steady"));
    assert.ok(rounds("aggressive", "skirmish") < rounds("steady", "steady"), "Aggressive closes on a side that Skirmishes");
    assert.ok(rounds("skirmish", "aggressive") < rounds("steady", "steady"));
    assert.ok(Math.abs(rounds("aggressive", "steady") / rounds("steady", "steady") - 1) < 0.05, "a Steady line isn't rushed");
  });
});
