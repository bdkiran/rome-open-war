import { nextAction } from "@/ai/ai.js";
import type { Action } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { createGame, randomFaction } from "@/core/setup.js";
import {
  armyAt,
  atWar,
  awaitingAttack,
  cityAt,
  type BattleReport,
  type Scout,
  type Diplomat,
  type TreatyKind,
  type Fleet,
  citiesOf,
  currentFaction,
  getFaction,
  type Army,
  type ArmyId,
  type GameState,
  type RegimentId,
} from "@/core/state.js";
import { COMBAT, type Stance } from "@/data/combat.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import type { Scenario } from "@/data/scenarios/types.js";
import type { TaxRate } from "@/data/economy.js";
import type { BuildingType } from "@/data/buildings.js";
import { ARMY_RULES, type Tier, type UnitType, regimentSize } from "@/data/units.js";
import { GameController, type AiStep } from "@/game/controller.js";
import type { Point, TileId } from "@/map/topology.js";
import { attachInput } from "@/render/input.js";
import type { ViewState } from "@/render/mapView.js";
import { MapView3D } from "@/render/three/mapView3d.js";
import { SIEGE } from "@/data/siege.js";
import { armyHolding, attackOptions, marchRoute, marchSchedule, reachableTiles, siegeWorksPerTurn, stormBlocked as wallsBlocking } from "@/systems/armies.js";
import { reachableScoutTiles, scoutAt } from "@/systems/scouts.js";
import { diplomatAt, reachableDiplomatTiles } from "@/systems/diplomats.js";
import { warWith } from "@/systems/diplomacy.js";
import { boardableFleets, canBoard, fleetAt, landingTiles, reachableSeaTiles } from "@/systems/boats.js";
import { fogged, visibleTiles } from "@/systems/vision.js";
import { renderCityScreen, type CityTab } from "@/ui/infoPanel.js";
import { renderDock, renderDockPopup, type DockPopup, type DockTab } from "@/ui/dock.js";
import { patchHtml } from "@/ui/patchHtml.js";
import { hideBattlePanel, showBattlePanel, showDefencePanel, warWarningText } from "@/ui/battlePanel.js";
import { agentOf, travelRoute, type AgentKind } from "@/systems/travel.js";
import { hideDetailPanel, showDetailPanel } from "@/ui/detailPanel.js";
import { hideTreatyPanel, showTreatyPanel } from "@/ui/treatyPanel.js";
import { hideSiegePanel, showSiegePanel } from "@/ui/siegePanel.js";
import { hideBattleResult, showBattleResult } from "@/ui/battleResult.js";
import { describeStep } from "@/ui/playbackBanner.js";
import { hideSettlement, showSettlement } from "@/ui/settlementPanel.js";
import { unsettledCities } from "@/systems/conquest.js";
import type { SettlementChoice } from "@/data/conquest.js";
import { showGameOver, showGameOverTab, type GameOverTab } from "@/ui/gameOver.js";
import { previewBattle, type BattlePreview } from "@/systems/combat.js";
import { concerns, groupReports, renderReportScreen, renderReportStack, type Report } from "@/ui/reports.js";
import { outcomeFor } from "@/systems/victory.js";
import { renderOverview, type OverviewTab } from "@/ui/overview.js";
import { DEFAULT_CITY_SORT, nextCitySort, type CityColumn } from "@/ui/citiesTable.js";
import { renderTurnBar } from "@/ui/turnBar.js";
import { updateTurnPanel } from "@/ui/turnPanel.js";
import { chooseVictoryPreset, RANDOM_FACTION, showDifficultyPicker, showFactionPicker } from "@/ui/startScreen.js";
import { randomSeed } from "@/core/rng.js";
import { playerFaction } from "@/game/save.js";
import { downloadSave, offerSavedGames, readSlot, renderGameMenu, uploadSave, writeSlot, type SaveSlot } from "@/ui/saveMenu.js";

// ---- Scenario -------------------------------------------------------------

// The map, factions and starting cities. A scenario can use any MapEngine.
const scenario: Scenario = ROMAN_WORLD;

const map = scenario.mapEngine.createMap();
const { topology } = map;
const ctx: GameContext = { topology };

// AI actions the player can see are played one at a time (see "Watching the enemy's turns"),
// so the pause before each AI turn can be short.
// The start screen: the player picks a faction (the scenario's own player
// first) and a difficulty, then how the game is won, which starts it; or carries on with a
// saved game (Continue, Load).
const factionChoice = showFactionPicker(
  byId<HTMLElement>("start-factions"),
  [...scenario.factions]
    .sort((a, b) => Number(b.controller === "human") - Number(a.controller === "human"))
    .map((f) => ({
      id: f.id,
      name: f.name,
      color: f.color,
      culture: f.culture,
      cities: f.cities.length,
      rivals: f.rivals.map((id) => scenario.factions.find((r) => r.id === id)?.shortName ?? id),
    })),
);
const difficultyChoice = showDifficultyPicker(byId<HTMLElement>("start-difficulty"));
const saveFile = byId<HTMLInputElement>("save-file");
const startRoot = byId<HTMLElement>("start");
const start = await Promise.race([
  chooseVictoryPreset({ root: startRoot, options: byId<HTMLElement>("start-options") }, scenario.keyCities ?? []).then(
    (victory) => ({ victory, saved: null }),
  ),
  offerSavedGames({ root: startRoot, saves: byId<HTMLElement>("start-saves"), file: saveFile }, scenario.name).then(
    (save) => ({ victory: null, saved: save.state }),
  ),
]);
/** The faction picked on the start screen, with Random rolled here. */
function chosenFaction(): string {
  const picked = factionChoice();
  return picked === RANDOM_FACTION ? randomFaction(scenario, randomSeed()) : picked;
}
// A saved game is for this scenario (save.ts checks), so the context built above is the one it needs.
const initialState =
  start.saved ?? createGame(ctx, map, scenario, { victory: start.victory ?? undefined, playerFaction: chosenFaction(), difficulty: difficultyChoice() });
const controller = new GameController(ctx, initialState, {
  aiTurnDelayMs: 40,
  showAiAction: (step) => showAiStep(step),
});
/** The faction the person at the keyboard controls, if any. Changes only when a game is loaded. */
let humanId = playerFaction(controller.getState())?.id ?? null;

// ---- DOM ----------------------------------------------------------------

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id} in index.html`);
  return el as T;
}

const canvas = byId<HTMLCanvasElement>("map");
const dockMain = byId<HTMLElement>("dock-main");
const dockPopup = byId<HTMLElement>("dock-popup");
const cityScreen = byId<HTMLElement>("city-screen");
const overview = byId<HTMLElement>("overview");
const overviewButton = byId<HTMLButtonElement>("overview-button");
const turnBar = byId<HTMLElement>("turn-bar");
const reportStack = byId<HTMLElement>("report-stack");
const reportScreen = byId<HTMLElement>("report-screen");
const turnElements = {
  turnStatus: byId<HTMLElement>("turn-status"),
  treasury: byId<HTMLElement>("treasury"),
  endTurnButton: byId<HTMLButtonElement>("end-turn"),
  endTurnLabel: byId<HTMLElement>("end-turn-label"),
  endTurnNumber: byId<HTMLElement>("end-turn-number"),
  prevCityButton: byId<HTMLButtonElement>("prev-city"),
  nextCityButton: byId<HTMLButtonElement>("next-city"),
};
const notice = byId<HTMLElement>("notice");
const gameOver = {
  root: byId<HTMLElement>("game-over"),
  title: byId<HTMLElement>("game-over-title"),
  text: byId<HTMLElement>("game-over-text"),
  chronicle: byId<HTMLElement>("game-over-chronicle"),
  playAgain: byId<HTMLButtonElement>("play-again"),
};
const viewMapButton = byId<HTMLButtonElement>("view-map");
const battlePanel = {
  root: byId<HTMLElement>("battle"),
  title: byId<HTMLElement>("battle-title"),
  body: byId<HTMLElement>("battle-body"),
  fight: byId<HTMLButtonElement>("battle-fight"),
};
const treatyPanel = {
  root: byId<HTMLElement>("treaty"),
  title: byId<HTMLElement>("treaty-title"),
  body: byId<HTMLElement>("treaty-body"),
};
const detailPanel = {
  root: byId<HTMLElement>("detail"),
  title: byId<HTMLElement>("detail-title"),
  body: byId<HTMLElement>("detail-body"),
};
const detailClose = byId<HTMLButtonElement>("detail-close");
const siegePanel = {
  root: byId<HTMLElement>("siege"),
  title: byId<HTMLElement>("siege-title"),
  body: byId<HTMLElement>("siege-body"),
  continueSiege: byId<HTMLButtonElement>("siege-continue"),
  storm: byId<HTMLButtonElement>("siege-storm"),
  withdraw: byId<HTMLButtonElement>("siege-withdraw"),
};
const settlement = {
  root: byId<HTMLElement>("settle"),
  title: byId<HTMLElement>("settle-title"),
  body: byId<HTMLElement>("settle-body"),
};
const battleResult = {
  root: byId<HTMLElement>("battle-result"),
  title: byId<HTMLElement>("battle-result-title"),
  body: byId<HTMLElement>("battle-result-body"),
  close: byId<HTMLButtonElement>("battle-result-close"),
};
const withdrawButton = byId<HTMLButtonElement>("battle-withdraw");

// ---- View state ---------------------------------------------------------

const view: ViewState = {
  selected: null,
  hovered: null,
  reachable: new Set(),
  attackable: new Set(),
  atPeace: new Set(),
  activeFaction: humanId,
  visible: null,
  route: [],
  routeTurns: [],
  player: humanId,
};
/** The city panel tab the player last chose. */
let cityTab: CityTab = "construction";
/** Whether the city screen is open over the map, for the selected city. */
let cityScreenOpen = false;
/** Whether the Overview window (every faction, the treasury) is open, and on which tab. */
let overviewOpen = false;
let overviewTab: OverviewTab = "factions";
/** What the Overview's Cities tab is sorted by. */
let citySort = DEFAULT_CITY_SORT;
/** The bottom bar's tab, and the tile it was chosen for: a new selection starts on Army. */
let barTab: DockTab = "army";
/** The panel an order button opened over the bottom bar (mercenaries, or which city to besiege). */
let popup: DockPopup = null;
/** Whether the player's agent on the selected tile is ticked to take orders (its card in the Agents tab). */
let agentPicked = true;
/** Which of the player's agents on the selected tile is picked: the scout, or the diplomat. */
let agentKind: "scout" | "diplomat" = "scout";
/** Dismiss was clicked once for the selected scout or diplomat: the bar asks to confirm it. */
let confirmDismiss = false;
let barTabFor: TileId | null = null;
/** Regiments queued for retraining, and the city they're queued in. */
let retrainQueue = new Set<RegimentId>();
let retrainCity: string | null = null;

/** Keep the retraining queue to damaged regiments still in the selected city's army. */
function syncRetrainQueue(state: GameState): void {
  const city = view.selected ? cityAt(state, view.selected) : undefined;
  if (!city || city.id !== retrainCity) {
    retrainQueue = new Set();
    retrainCity = city?.id ?? null;
    return;
  }
  const army = armyAt(state, city.tile);
  const queued = new Set(city.recruitQueue.flatMap((o) => (o.kind === "retrain" ? [o.regimentId] : [])));
  const choosable = new Set(
    army?.regiments.filter((r) => r.soldiers < regimentSize(r.unit) && !queued.has(r.id)).map((r) => r.id) ?? [],
  );
  retrainQueue = new Set([...retrainQueue].filter((id) => choosable.has(id)));
}

/** Regiments of the selected army that will move or attack together, and which army they belong to. */
let chosen = new Set<RegimentId>();
let chosenFor: ArmyId | null = null;
/** For each red tile, where the chosen regiments would attack it from. */
let attackVia = new Map<TileId, TileId>();

/**
 * The game as the player sees it: enemy armies out of sight are left out.
 * Used for everything shown and every highlight, so nothing leaks through
 * the fog. Once the player has fallen, the whole map is revealed.
 */
function playerView(state: GameState): GameState {
  if (!humanId || !view.visible) return state;
  return fogged(state, humanId, view.visible);
}

function refreshVision(state: GameState): void {
  const alive = humanId !== null && state.factions.some((f) => f.id === humanId && f.alive);
  view.visible = alive ? visibleTiles(ctx, state, humanId!) : null;
}

/** Once the game is won or lost, the player can look at the map but not give orders. */
function isGameOver(): boolean {
  return humanId !== null && outcomeFor(controller.getState(), humanId) !== null;
}

function isPlayerTurn(): boolean {
  return humanId !== null && !isGameOver() && currentFaction(controller.getState()).id === humanId;
}

/** The player's army on the selected tile, if any. */
function selectedArmy(state: GameState): Army | undefined {
  if (!view.selected) return undefined;
  const army = armyAt(state, view.selected);
  return army && army.owner === humanId ? army : undefined;
}

/**
 * The player's scout on the selected tile, if orders go to it: while its card
 * is ticked, and it's alone there or the bar's Agents tab is open. Inside an
 * army or a town, the army or town comes first otherwise.
 */
function selectedScout(state: GameState): Scout | undefined {
  if (!humanId || !view.selected || !agentPicked || agentKind !== "scout") return undefined;
  const scout = scoutAt(state, view.selected, humanId);
  if (!scout) return undefined;
  return barTab === "agents" || (!armyAt(state, view.selected) && !cityAt(state, view.selected)) ? scout : undefined;
}

/** The player's diplomat on the selected tile, if orders go to him: as for scouts (selectedScout). */
function selectedDiplomat(state: GameState): Diplomat | undefined {
  if (!humanId || !view.selected || !agentPicked || agentKind !== "diplomat") return undefined;
  const diplomat = diplomatAt(state, view.selected, humanId);
  if (!diplomat) return undefined;
  return barTab === "agents" || (!armyAt(state, view.selected) && !cityAt(state, view.selected)) ? diplomat : undefined;
}

/** The agent the Agents tab picks first on a tile: the player's scout if one stands there, else the diplomat. */
function firstAgentKind(state: GameState, tile: TileId | null): "scout" | "diplomat" {
  return tile && humanId && !scoutAt(state, tile, humanId) && diplomatAt(state, tile, humanId) ? "diplomat" : "scout";
}

/** The player's fleet on the selected sea tile, if any: it takes the orders there. */
function selectedFleet(state: GameState): Fleet | undefined {
  if (!humanId || !view.selected) return undefined;
  const fleet = fleetAt(state, view.selected);
  return fleet?.owner === humanId ? fleet : undefined;
}

/**
 * Keep the ticked regiments in step with the selected army. Selecting an army
 * ticks every regiment in it except those trained this turn, so the stack
 * moves at its own pace: once any ticked regiment is out of moves, the stack
 * can't go further. To move faster regiments on their own, the player
 * unticks the others. New recruits are never ticked: they can't move yet,
 * and shouldn't hold the rest of the army back.
 */
function syncChosen(state: GameState): void {
  const army = selectedArmy(state);
  if (!army) {
    chosen = new Set();
    chosenFor = null;
    return;
  }
  const orderable = army.regiments.map((r) => r.id);
  if (chosenFor === army.id) {
    chosen = new Set(orderable.filter((id) => chosen.has(id)));
  } else {
    // A field army is chosen whole; a city's garrison isn't: pick which regiments march out.
    const garrison = cityAt(state, army.tile)?.owner === army.owner;
    chosen = new Set(garrison ? [] : orderable);
  }
  chosenFor = army.id;
}

/** Closes the city screen, back to the map with the city still selected. */
function closeCityScreen(): void {
  cityScreenOpen = false;
  renderInfo(controller.getState());
}

/** Clears the selected tile and ticked regiments. */
function deselect(): void {
  view.selected = null;
  chosen = new Set();
  chosenFor = null;
}

/** Factions the player has been warned about attacking this turn ("turn:faction"): a second order goes ahead. */
const warWarned = new Set<string>();

/**
 * Whether an order against `target` may go ahead: always if you're already
 * at war with it; otherwise the first such order this turn only says what it
 * would start (the war, its allies joining, broken faith), and the next one goes.
 */
function confirmWar(state: GameState, target: string): boolean {
  if (!humanId || warWith(state, humanId, target).length === 0) return true;
  const key = `${state.turn}:${target}`;
  if (warWarned.has(key)) return true;
  warWarned.add(key);
  const text = warWarningText(state, humanId, target);
  showNotice(`${text} Give the order again to go to war.`);
  return false;
}

/** Recompute move and attack highlights for the chosen regiments, and the selected army's march route. */
function refreshHighlights(state: GameState): void {
  syncBarTab();
  const seen = playerView(state);
  const scout = selectedScout(state);
  const diplomat = selectedDiplomat(state);
  if (scout || diplomat) {
    const travel = travelRoute(ctx, state, scout ? "scout" : "diplomat", scout ?? diplomat!);
    view.route = travel.route;
    view.routeTurns = travel.turns;
    attackVia = new Map();
    const reach = scout ? reachableScoutTiles(ctx, state, scout) : reachableDiplomatTiles(ctx, state, diplomat!);
    view.reachable = isPlayerTurn() ? new Set(reach.keys()) : new Set();
    view.attackable = new Set();
    view.atPeace = new Set();
    return;
  }
  const fleet = selectedFleet(state);
  if (fleet) {
    // Sea it can sail to (an own fleet there merges), and shore the army aboard can land on.
    view.route = [];
    view.routeTurns = [];
    attackVia = new Map();
    view.reachable = isPlayerTurn() ? new Set([...reachableSeaTiles(ctx, state, fleet).keys(), ...landingTiles(ctx, state, fleet)]) : new Set();
    view.attackable = new Set();
    return;
  }
  const army = selectedArmy(seen);
  view.route = army?.destination ? marchRoute(ctx, seen, army, army.destination) : [];
  view.routeTurns = army ? marchSchedule(seen, army, view.route) : [];
  if (army && isPlayerTurn() && chosen.size > 0) {
    const ids = [...chosen];
    attackVia = attackOptions(ctx, seen, army, ids);
    const reachable = new Set(reachableTiles(ctx, seen, army, ids).keys());
    view.reachable = reachable;
    const attackable = new Set(attackVia.keys());
    // A walled city that can't be stormed yet can still be besieged, so it stays a red tile.
    for (const city of Object.values(seen.cities)) {
      if (!wallsBlocking(ctx, seen, army.owner, city.tile)) continue;
      if (topology.neighbors(city.tile).some((t) => t === army.tile || view.reachable.has(t))) attackable.add(city.tile);
    }
    view.attackable = attackable;
    // Targets of factions at peace: attacking one starts a war.
    const owner = (t: TileId) => armyAt(seen, t)?.owner ?? cityAt(seen, t)?.owner;
    view.atPeace = new Set([...attackable].filter((t) => {
      const o = owner(t);
      return o !== undefined && !atWar(seen, army.owner, o);
    }));
    // Its own empty fleets next to it, to board.
    for (const f of boardableFleets(ctx, state, army)) {
      if (canBoard(ctx, state, army.owner, army.id, ids, f.id).ok) reachable.add(f.tile);
    }
  } else {
    attackVia = new Map();
    view.reachable = new Set();
    view.attackable = new Set();
    view.atPeace = new Set();
  }
}

// ---- Rendering ----------------------------------------------------------

/** The 3D map. It needs WebGL; without it, the player is told why the map is missing. */
function createMapView(): MapView3D {
  try {
    return new MapView3D(canvas, topology, map.tiles, byId<HTMLElement>("map-labels"));
  } catch (error) {
    document.body.insertAdjacentHTML(
      "beforeend",
      `<div class="notice">The map needs WebGL, which this browser has turned off or doesn't support. Try another browser or enable hardware acceleration.</div>`,
    );
    throw error;
  }
}

const mapView = createMapView();
const camera = mapView.camera;
mapView.resize();
camera.fitToBounds();

// Start looking at the player's capital.
const capital = humanId ? citiesOf(controller.getState(), humanId).find((c) => c.isCapital) : undefined;
if (capital) camera.centerOn(topology.tileCenter(capital.tile), 1);

let needsRedraw = true;
const requestRedraw = () => {
  needsRedraw = true;
};

const input = attachInput(canvas, camera, (p) => mapView.pick(p), {
  onSelect: handleTileClick,
  onHover(tile) {
    if (tile === view.hovered) return;
    view.hovered = tile;
    requestRedraw();
  },
  onViewChange: requestRedraw,
  onCommand: handleRightClick,
});

window.addEventListener("resize", () => {
  mapView.resize();
  requestRedraw();
});

/** Checks run once per frame, after drawing: playback waits on the map through these. */
const frameWaiters: (() => void)[] = [];
let lastTime = performance.now();
/** While the map is moving (banners always wave; armies march), it's redrawn this often (ms). */
const ANIMATION_INTERVAL = 1000 / 30;
let animating = false;
let lastAnimationDraw = 0;

function frame(now: number): void {
  const dt = Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;
  if (input.update(dt)) needsRedraw = true;
  if (camera.update(dt)) needsRedraw = true;
  if (animating && now - lastAnimationDraw >= ANIMATION_INTERVAL) needsRedraw = true;
  if (needsRedraw) {
    animating = mapView.draw(controller.getState(), view, now / 1000);
    lastAnimationDraw = now;
    needsRedraw = false;
  }
  for (const check of frameWaiters.splice(0)) check();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---- Player actions -----------------------------------------------------

function dispatch(action: Action): boolean {
  if (!humanId) return false;
  const result = controller.dispatch(humanId, action);
  if (!result.ok) showNotice(explainFailure(action, result.reason));
  return result.ok;
}

/**
 * Orders are planned on what the player can see, so one can fail against an
 * enemy army hidden in the fog. Say so, rather than giving a puzzling reason.
 */
function explainFailure(action: Action, reason: string): string {
  if (action.type === "moveArmy" || action.type === "attack") {
    return "An enemy army you couldn't see is in the way. Your troops hold their ground.";
  }
  return reason;
}

let noticeTimer: number | undefined;
function showNotice(text: string): void {
  notice.textContent = text;
  notice.hidden = false;
  window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => (notice.hidden = true), 4000);
}

/** A left click only ever selects: a tile, city or army. Orders are given with a right click. */
function handleTileClick(tile: TileId | null): void {
  view.selected = tile;
  refreshAll(controller.getState());
}

/**
 * The player clicked a red tile. An enemy army gets the battle panel. An
 * enemy city is put under siege straight away (the army marches up first if
 * needed) and the siege screen opens; a city already under the player's
 * siege just reopens it. A city in sight with no garrison is simply taken.
 */
function openAttack(state: GameState, army: Army, regimentIds: RegimentId[], tile: TileId): void {
  const seen = playerView(state);
  const via = attackVia.get(tile);
  // A city of a faction at peace: asked once before going to war (an army's battle panel says it instead).
  const peaceful = cityAt(seen, tile);
  if (peaceful && !armyAt(seen, tile) && !confirmWar(state, peaceful.owner)) return;

  // Out of reach from here: march up first, and decide on what can be seen from there.
  // An army or an empty city in sight is attacked from `via`; any other enemy city is
  // besieged from beside it, unless it's already under siege (then the siege screen opens).
  let staging = via;
  const target = cityAt(seen, tile);
  if (target && target.owner !== humanId) {
    const emptyInSight = (!view.visible || view.visible.has(tile)) && !armyAt(seen, tile);
    if (!emptyInSight) staging = target.besiegedBy === null ? siegeStaging(seen, army, regimentIds, tile) ?? undefined : undefined;
  }
  if (staging && staging !== army.tile) {
    const holder = moveFirst(army, regimentIds, staging);
    if (!holder) return;
    const after = controller.getState();
    // Marching into one of their own armies brings its regiments that can still move.
    const ids = holder.regiments.filter((r) => regimentIds.includes(r.id) || r.movementLeft > 0).map((r) => r.id);
    chosen = new Set(ids);
    refreshHighlights(after);
    if (!view.attackable.has(tile)) {
      showNotice("Your army can't attack from there.");
      return;
    }
    openAttack(after, holder, ids, tile);
    return;
  }
  const attack: Action = { type: "attack", armyId: army.id, regimentIds, target: tile, via };
  const city = cityAt(seen, tile);

  if (city && city.owner !== humanId) {
    const inSight = !view.visible || view.visible.has(tile);
    if (inSight && !armyAt(seen, tile)) {
      order(attack, army.tile, regimentIds);
      return;
    }
    if (city.besiegedBy === null) {
      const siegeVia = siegeStaging(seen, army, regimentIds, tile);
      if (!siegeVia) {
        showNotice(`Your army can't reach ${city.name} this turn.`);
        return;
      }
      order({ type: "besiege", armyId: army.id, target: tile, regimentIds, via: siegeVia }, army.tile, regimentIds);
      if (controller.getState().cities[city.id]?.besiegedBy !== humanId) return; // blocked; a notice says why
    }
    openSiegePanel(city.id, regimentIds);
    return;
  }

  const preview = previewBattle(ctx, seen, army.id, regimentIds, tile, via);
  if (!preview) {
    order(attack, army.tile, regimentIds);
    return;
  }
  // At peace, the panel comes first: the attack starts a war. Otherwise they answer at once.
  if (humanId && warWarningText(seen, humanId, preview.defender.owner)) {
    pendingAttack = { action: attack, from: army.tile, regimentIds };
    openBattlePanel(state, preview);
    return;
  }
  launchAttack(attack, army.tile, regimentIds);
}

/** Orders an attack with no stance: the defender answers first, and the player picks a stance only if it stands. */
function launchAttack(action: Action, from: TileId, regimentIds: RegimentId[]): void {
  const before = controller.getState();
  order(action, from, regimentIds);
  const after = controller.getState();
  if (!after.pendingAttack && after.nextBattleNumber === before.nextBattleNumber && action.type === "attack") {
    const foe = armyAt(before, action.target)?.owner;
    showNotice(`${foe ? getFaction(before, foe)?.shortName ?? "They" : "They"} fell back before your attack.`);
  }
  showAttackPrompt();
}

/**
 * Moves the chosen regiments to `to` before an attack. Returns the army now
 * holding them, or null if they didn't get there: a hidden enemy army
 * stopped them on the way (now in sight), or the order failed.
 */
function moveFirst(army: Army, regimentIds: RegimentId[], to: TileId): Army | null {
  if (!order({ type: "moveArmy", armyId: army.id, regimentIds, to }, army.tile, regimentIds)) return null;
  const holder = armyHolding(controller.getState(), regimentIds[0]);
  if (holder?.tile === to) return holder;
  showNotice(HALTED);
  return null;
}

/** Shown when a move runs into an enemy army that was out of sight. */
const HALTED = "Halted: an enemy army blocks the way.";

/**
 * Where the regiments would stand to besiege a city: where they are if it's
 * next to them, otherwise the reachable tile next to it that leaves the most
 * movement (so they may still be able to storm this turn).
 */
function siegeStaging(seen: GameState, army: Army, regimentIds: RegimentId[], cityTile: TileId): TileId | null {
  const next = new Set(topology.neighbors(cityTile));
  if (next.has(army.tile)) return army.tile;
  let best: TileId | null = null;
  let bestLeft = -1;
  for (const [tile, left] of reachableTiles(ctx, seen, army, regimentIds)) {
    if (next.has(tile) && left > bestLeft) {
      best = tile;
      bestLeft = left;
    }
  }
  return best;
}

// ---- Siege screen -------------------------------------------------------

/** The storm the siege screen would launch, if the player chooses it. */
let pendingStorm: { action: Action; preview: BattlePreview | null; from: TileId; regimentIds: RegimentId[] } | null = null;
/** The city the siege screen is showing. */
let siegeCityId: string | null = null;

/**
 * Opens the siege screen for a city, from the point of view of the regiments
 * the player ordered, and whether they can storm it now.
 */
function openSiegePanel(cityId: string, regimentIds: RegimentId[]): void {
  const state = controller.getState();
  const seen = playerView(state);
  const city = seen.cities[cityId];
  if (!city || !humanId) return;

  const around = new Set(topology.neighbors(city.tile));
  const besiegers = Object.values(seen.armies)
    .filter((a) => a.owner === humanId && around.has(a.tile))
    .flatMap((a) => a.regiments);

  // Storming uses the ordered regiments that are now next to the city and can still move.
  const holder = armyHolding(state, regimentIds[0]);
  const ready = holder && around.has(holder.tile)
    ? holder.regiments.filter((r) => regimentIds.includes(r.id) && r.movementLeft > 0).map((r) => r.id)
    : [];
  const garrisonKnown = !view.visible || view.visible.has(city.tile);
  const preview = holder && ready.length > 0 ? previewBattle(ctx, seen, holder.id, ready, city.tile) : null;

  let stormBlocked: string | null = null;
  if (!holder || !around.has(holder.tile)) stormBlocked = `Your army isn't next to ${city.name}.`;
  else if (ready.length === 0) stormBlocked = "Your troops have no movement left to storm the walls this turn. You can storm next turn, or let the siege work.";
  stormBlocked ??= humanId ? wallsBlocking(ctx, seen, humanId, city.tile) : null;

  const worksPerTurn = humanId ? siegeWorksPerTurn(ctx, seen, humanId, city) : 0;

  pendingStorm = holder && ready.length > 0
    ? { action: { type: "attack", armyId: holder.id, regimentIds: ready, target: city.tile }, preview, from: holder.tile, regimentIds: ready }
    : null;

  siegeCityId = city.id;
  showSiegePanel(siegePanel, { state: seen, city, besiegers, garrisonKnown, stormBlocked, worksPerTurn });
}

function closeSiegePanel(): void {
  hideSiegePanel(siegePanel);
  releaseFocus();
}

siegePanel.storm.addEventListener("click", () => {
  const storm = pendingStorm;
  pendingStorm = null;
  closeSiegePanel();
  if (!storm) return;
  if (!storm.preview) {
    // Nothing visible inside the walls: march in (a hidden garrison will fight).
    order(storm.action, storm.from, storm.regimentIds);
    return;
  }
  launchAttack(storm.action, storm.from, storm.regimentIds);
});
siegePanel.continueSiege.addEventListener("click", () => {
  pendingStorm = null;
  closeSiegePanel();
});
siegePanel.withdraw.addEventListener("click", () => {
  const cityId = siegeCityId;
  pendingStorm = null;
  closeSiegePanel();
  if (cityId && controller.getState().cities[cityId]?.besiegedBy === humanId) {
    dispatch({ type: "liftSiege", cityId });
  }
});

/**
 * Sends a move or attack, then keeps following the regiments that were
 * ordered: select the army they're now in, with its whole stack ticked.
 * Returns whether the order went through.
 */
function order(action: Action, from: TileId, regimentIds: RegimentId[]): boolean {
  const ok = dispatch(action);
  const after = controller.getState();
  const holder = Object.values(after.armies).find((a) => a.regiments.some((r) => regimentIds.includes(r.id)));
  view.selected = holder?.tile ?? from;
  chosen = new Set(holder?.regiments.map((r) => r.id) ?? []);
  chosenFor = holder?.id ?? null;
  refreshAll(after);
  return ok;
}

/**
 * A right click sends the selected scout or diplomat there, however far, and gives the selected army its orders: move there if it's in
 * reach this turn, attack if it's a red tile (an enemy city is besieged),
 * otherwise march there over the coming turns.
 */
function handleRightClick(tile: TileId | null): void {
  const state = controller.getState();
  const scout = selectedScout(state);
  const diplomat = selectedDiplomat(state);
  if (scout || diplomat) {
    const kind = scout ? "scout" : "diplomat";
    const { id, tile: from } = scout ?? diplomat!;
    if (tile && tile !== from && isPlayerTurn() && dispatch({ type: "sendAgent", agent: kind, id, destination: tile })) {
      const at = agentOf(controller.getState(), kind, id)!.tile;
      view.selected = at;
      barTab = "agents";
      barTabFor = at;
      refreshAll(controller.getState());
    }
    return;
  }
  const fleet = selectedFleet(state);
  if (fleet) {
    if (!tile || !isPlayerTurn() || !view.reachable.has(tile)) return;
    const sail = state.tiles[tile].terrain === "water";
    const action: Action = sail
      ? { type: "moveFleet", fleetId: fleet.id, boatIds: fleet.boats.map((b) => b.id), to: tile }
      : { type: "land", fleetId: fleet.id, to: tile };
    if (dispatch(action)) {
      view.selected = tile;
      chosenFor = null;
      refreshAll(controller.getState());
    }
    return;
  }
  const army = selectedArmy(state);
  if (!tile || !army || !isPlayerTurn() || chosen.size === 0 || tile === army.tile) return;
  const regimentIds = [...chosen];
  const boarding = fleetAt(state, tile);
  if (boarding && view.reachable.has(tile)) {
    if (dispatch({ type: "board", armyId: army.id, regimentIds, fleetId: boarding.id })) {
      view.selected = tile;
      refreshAll(controller.getState());
    }
    return;
  }
  if (view.reachable.has(tile)) {
    const moved = order({ type: "moveArmy", armyId: army.id, regimentIds, to: tile }, army.tile, regimentIds);
    if (moved && armyHolding(controller.getState(), regimentIds[0])?.tile !== tile) showNotice(HALTED);
  } else if (view.attackable.has(tile)) {
    openAttack(state, army, regimentIds, tile);
  } else {
    order({ type: "march", armyId: army.id, regimentIds, destination: tile }, army.tile, regimentIds);
  }
}

/**
 * Steps through the player's cities (capital first), selecting each and
 * bringing it into view: +1 for the next, -1 for the previous.
 */
function selectCity(step: 1 | -1): void {
  if (!humanId) return;
  const state = controller.getState();
  const cities = citiesOf(state, humanId).sort((a, b) => Number(b.isCapital) - Number(a.isCapital));
  if (cities.length === 0) return;
  const current = cities.findIndex((c) => c.tile === view.selected);
  const next = cities[current === -1 ? (step === 1 ? 0 : cities.length - 1) : (current + step + cities.length) % cities.length];
  showCity(next.tile);
}

/** Selects a city and brings it into view. */
function showCity(tile: TileId): void {
  view.selected = tile;
  chosenFor = null;
  camera.centerOn(topology.tileCenter(tile));
  refreshAll(controller.getState());
}

/** Goes from a row of the Overview's Cities tab to that city, its screen open on Construction. */
function openCity(cityId: string): void {
  const city = controller.getState().cities[cityId];
  if (!city) return;
  setOverview(false);
  cityTab = "construction";
  cityScreenOpen = true;
  showCity(city.tile);
}

turnElements.prevCityButton.addEventListener("click", () => selectCity(-1));
turnElements.nextCityButton.addEventListener("click", () => selectCity(1));
window.addEventListener("keydown", (e) => {
  // Tab steps through the cities on the map, and in the city screen.
  if (e.key !== "Tab" || e.target instanceof HTMLInputElement || modalOpen()) return;
  e.preventDefault();
  selectCity(e.shiftKey ? -1 : 1);
});

// ---- Turn bar ---------------------------------------------------------------

/** Shows whose turn it is across the top while the others play (the real state: turn order is public); hidden on the player's turn or once the game is over. */
function drawTurnBar(state: GameState): void {
  const html = isGameOver() ? "" : renderTurnBar(state, humanId);
  if (html !== turnBar.dataset.html) {
    patchHtml(turnBar, html);
    turnBar.dataset.html = html;
  }
  turnBar.hidden = html === "";
}

// ---- Overview window ------------------------------------------------------

/** Saved in the browser: the AI rule answers enemy attacks for the player, so the game never stops for them. */
const AUTO_ANSWER_KEY = "openWarRome.autoAnswerAttacks";
let autoAnswer = localStorage.getItem(AUTO_ANSWER_KEY) === "1";

/** The Game tab's saved games as last drawn, and whether they offered Save (on the player's turn, or once the game is over). */
let gameTabHtml = "";
let gameTabCanSave: boolean | null = null;

/**
 * Redraws the Game tab's saved games, if it's showing. On a state change only
 * when Save comes or goes: reading the slots parses every save, too slow for each AI step.
 */
function refreshGameTab(force = false): void {
  const canSave = isPlayerTurn() || isGameOver() || attackAwaitsPlayer();
  if (!overviewOpen || overviewTab !== "game" || (!force && canSave === gameTabCanSave)) return;
  gameTabCanSave = canSave;
  gameTabHtml = renderGameMenu(scenario.name, canSave, controller.getState().difficulty, autoAnswer);
}

/** Draws the Overview window if it's open (on the real state: the scoreboard is public), or hides it. */
function drawOverview(state: GameState): void {
  refreshGameTab();
  const html = overviewOpen ? renderOverview(ctx, state, humanId, overviewTab, gameTabHtml, citySort) : "";
  if (html !== overview.dataset.html) {
    patchHtml(overview, html);
    overview.dataset.html = html;
  }
  overview.hidden = !overviewOpen;
  overviewButton.setAttribute("aria-expanded", String(overviewOpen));
  overviewButton.setAttribute("aria-pressed", String(overviewOpen));
}

/** Opens the Overview window on a tab, or closes it; the Overview button toggles it. */
function setOverview(open: boolean, tab?: OverviewTab): void {
  overviewOpen = open;
  if (tab) overviewTab = tab;
  if (open && openReport !== null) showReport(null);
  refreshGameTab(true);
  drawOverview(controller.getState());
}

// The Overview button opens it on Factions (or closes it); the treasury in the bar opens it on Treasury.
byId<HTMLElement>("dock-turn").addEventListener("click", (e) => {
  const opener = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-open-overview]") : null;
  if (!opener) return;
  const tab = opener.dataset.openOverview as OverviewTab;
  setOverview(!(overviewOpen && (opener === overviewButton || overviewTab === tab)), tab);
});
overview.addEventListener("click", (e) => {
  const target = e.target instanceof Element ? e.target : null;
  if (target?.closest("[data-close-overview]")) return setOverview(false);
  const tab = target?.closest<HTMLElement>("[data-overview-tab]");
  if (tab) return setOverview(true, tab.dataset.overviewTab as OverviewTab);
  const pact = target?.closest<HTMLElement>("[data-end-pact]");
  if (pact) return void dispatch({ type: "endPact", with: pact.dataset.endPact! });
  const column = target?.closest<HTMLElement>("[data-sort-cities]");
  if (column) {
    citySort = nextCitySort(citySort, column.dataset.sortCities as CityColumn);
    return drawOverview(controller.getState());
  }
  const row = target?.closest<HTMLElement>("[data-open-city]");
  if (row) return openCity(row.dataset.openCity!);
  void handleGameTabClick(target?.closest<HTMLButtonElement>("button") ?? null);
});
overview.addEventListener("change", (e) => {
  if (!(e.target instanceof HTMLInputElement) || e.target.dataset.autoAnswer === undefined) return;
  autoAnswer = e.target.checked;
  localStorage.setItem(AUTO_ANSWER_KEY, autoAnswer ? "1" : "0");
  refreshGameTab(true);
  drawOverview(controller.getState());
});
// O opens and closes the Overview window, unless a battle or other dialog is up.
window.addEventListener("keydown", (e) => {
  if (e.code !== "KeyO" || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement || modalOpen()) return;
  setOverview(!overviewOpen);
});

// ---- Reports ------------------------------------------------------------

/** This turn's notifications not yet dismissed, oldest first; which have been opened; which is open in the report screen. */
let unreadReports: Report[] = [];
const readReports = new Set<number>();
let openReport: number | null = null;
/** Log entries from this id on arrive as notifications at the start of the player's next turn. */
let reportsFrom = controller.getState().nextLogNumber;
let wasPlayerTurn = isPlayerTurn();

/**
 * When the player's turn begins, what happened since they ended their last
 * one (the end of their turn, and every other faction's turn) that concerns
 * them arrives as notifications. They last only this turn: ending the turn
 * clears them.
 */
function collectReports(state: GameState): void {
  const playerTurn = isPlayerTurn();
  if (playerTurn && !wasPlayerTurn && humanId) {
    unreadReports = groupReports(state.log.filter((e) => e.id >= reportsFrom && concerns(e, humanId!)));
    readReports.clear();
    openReport = null;
    reportsFrom = state.nextLogNumber;
  }
  wasPlayerTurn = playerTurn;
}

/** Forgets this turn's notifications (the turn ended, or a game was loaded). */
function clearReports(): void {
  unreadReports = [];
  readReports.clear();
  promptedOffers.clear();
  openReport = null;
}

/** Offers to the player already opened by promptOffer: each opens by itself once. */
const promptedOffers = new Set<number>();

/**
 * Opens the report of an offer made to the player, with its Accept and
 * Decline, as soon as it's their turn and no other dialog is in the way.
 */
function promptOffer(): void {
  if (!humanId || !isPlayerTurn() || openReport !== null || modalOpen() || resultQueue.length > 0) return;
  const state = controller.getState();
  for (const offer of state.offers) {
    if (offer.to !== humanId || promptedOffers.has(offer.id)) continue;
    const report = unreadReports.find((r) => r.entries[0].id === offer.logId);
    if (!report) continue;
    promptedOffers.add(offer.id);
    showReport(report.id);
    return;
  }
}

/** Draws the stack of report tokens and, if one is open, the report screen. */
function drawReports(): void {
  if (openReport !== null && !unreadReports.some((e) => e.id === openReport)) openReport = null;
  reportStack.innerHTML = renderReportStack(unreadReports, readReports, openReport);
  reportScreen.innerHTML = openReport === null ? "" : renderReportScreen(controller.getState(), unreadReports, openReport, humanId);
  reportScreen.hidden = openReport === null;
}

/** Opens a report in the report screen (the Overview and city screen make way), or closes it with null. */
function showReport(id: number | null): void {
  openReport = id;
  if (id !== null) {
    readReports.add(id);
    if (overviewOpen) setOverview(false);
    if (cityScreenOpen) closeCityScreen();
  }
  drawReports();
}

/** Dismisses a report and opens the one after it (or before it, if it was the last). */
function dismissReport(id: number): void {
  const at = unreadReports.findIndex((e) => e.id === id);
  unreadReports = unreadReports.filter((e) => e.id !== id);
  const next = unreadReports[Math.min(at, unreadReports.length - 1)];
  showReport(next ? next.id : null);
}

reportStack.addEventListener("click", (e) => {
  const target = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-report]") : null;
  if (!target) return;
  const id = Number(target.dataset.report);
  showReport(openReport === id ? null : id);
});
reportScreen.addEventListener("click", (e) => {
  const target = e.target instanceof Element ? e.target.closest<HTMLElement>("button") : null;
  if (!target) return;
  if (target.dataset.answerOffer) {
    if (dispatch({ type: "answerOffer", offerId: Number(target.dataset.answerOffer), accept: target.dataset.accept === "true" })) {
      dismissReport(Number(target.dataset.thenDismiss));
    }
  } else if (target.dataset.reportDismiss) dismissReport(Number(target.dataset.reportDismiss));
  else if (target.dataset.reportClose !== undefined) showReport(null);
  else if (target.dataset.report) showReport(Number(target.dataset.report));
});

// ---- Treaty panel -------------------------------------------------------

function closeTreatyPanel(): void {
  hideTreatyPanel(treatyPanel);
  releaseFocus();
}

treatyPanel.root.addEventListener("click", (e) => {
  const target = e.target instanceof Element ? e.target.closest<HTMLElement>("button") : null;
  if (!target) return;
  if (target.id === "treaty-cancel") return closeTreatyPanel();
  const { propose, diplomat, to } = target.dataset;
  if (!propose || !diplomat || !to) return;
  closeTreatyPanel();
  dispatch({ type: "proposeTreaty", diplomatId: diplomat, to, kind: propose as TreatyKind });
});

// ---- Unit and general details --------------------------------------------

function closeDetailPanel(): void {
  hideDetailPanel(detailPanel);
  releaseFocus();
  promptOffer();
}

/** Shows a card's details, asking to confirm a disbanding if `confirming`. */
function drawDetail(detail: string, confirming = false): boolean {
  const seen = playerView(controller.getState());
  return showDetailPanel(detailPanel, seen, detail, humanId ? getFaction(seen, humanId) : undefined, { canOrder: isPlayerTurn(), confirming });
}

/** Opens the details of the unit or general whose card is under the event, if any. */
function openDetail(e: MouseEvent): boolean {
  const card = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-detail]") : null;
  if (!card) return false;
  if (!drawDetail(card.dataset.detail!)) return false;
  detailClose.focus({ preventScroll: true });
  return true;
}

for (const panel of [dockMain, dockPopup, cityScreen]) {
  // Right-click any card for its details; a card that takes no orders opens them on a click too.
  panel.addEventListener("contextmenu", (e) => {
    if (openDetail(e)) e.preventDefault();
  });
  panel.addEventListener("click", (e) => {
    if (e.target instanceof Element && !e.target.closest("button")) openDetail(e);
  });
}

detailClose.addEventListener("click", closeDetailPanel);
detailPanel.root.addEventListener("click", (e) => {
  if (e.target === detailPanel.root) return closeDetailPanel();
  const button = e.target instanceof Element ? e.target.closest<HTMLElement>("button") : null;
  if (button?.dataset.askDisband) drawDetail(button.dataset.askDisband, true);
  else if (button?.dataset.keepRegiment) drawDetail(button.dataset.keepRegiment);
  else if (button?.dataset.disband && button.dataset.army) {
    const { disband, army } = button.dataset;
    closeDetailPanel();
    dispatch({ type: "disbandRegiments", armyId: army, regimentIds: [disband] });
  }
});

// ---- Battle panel -------------------------------------------------------

/** The attack waiting on the player's choice in the battle panel. */
let pendingAttack: { action: Action; from: TileId; regimentIds: RegimentId[] } | null = null;
/** The battle panel is asking the player to answer an enemy's attack (Fight or Withdraw), not proposing one of theirs. */
let defending = false;
/** The battle panel is asking for the player's stance: the defender of their attack stands. Cancel calls the attack off. */
let pressing = false;
/** What the battle panel shows, to redraw it when the player picks another stance. */
let panelShown: { state: GameState; preview: BattlePreview } | null = null;
/** The stance picked in the battle panel. Steady each time it opens. */
let panelStance: Stance = "steady";

function closeBattlePanel(): void {
  pendingAttack = null;
  defending = false;
  pressing = false;
  panelShown = null;
  hideBattlePanel(battlePanel);
  releaseFocus();
}

/** Opens the battle panel on an attack that starts a war: a stance, Attack or Cancel. */
function openBattlePanel(state: GameState, preview: BattlePreview): void {
  panelStance = "steady";
  panelShown = { state, preview };
  setPanelButtons("Attack", "Cancel");
  showBattlePanel(battlePanel, state, preview, { stance: panelStance, stood: false });
}

/** The battle panel's two buttons: their labels, the second hidden when null, and its tooltip. */
function setPanelButtons(fight: string, other: string | null, otherTitle = ""): void {
  battlePanel.fight.textContent = fight;
  withdrawButton.textContent = other ?? "";
  withdrawButton.title = otherTitle;
  withdrawButton.hidden = other === null;
}

/** Redraws the open battle panel with the stance now picked. */
function redrawBattlePanel(): void {
  if (!panelShown) return;
  const { state, preview } = panelShown;
  if (defending) showDefencePanel(battlePanel, state, preview, { stance: panelStance });
  else showBattlePanel(battlePanel, state, preview, { stance: panelStance, stood: pressing });
}

battlePanel.body.addEventListener("click", (e) => {
  const button = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-stance]") : null;
  if (!button) return;
  panelStance = button.dataset.stance as Stance;
  redrawBattlePanel();
});

/** Whether a paused attack waits on the player: to answer an enemy's attack, or to pick a stance for their own. */
function attackAwaitsPlayer(): boolean {
  return humanId !== null && awaitingAttack(controller.getState()) === humanId;
}

/**
 * Asks the player what a paused attack waits on, once the enemy's march has
 * played and no other dialog is open: their answer to an enemy's attack on
 * one of their armies, or their stance once the defender of their own attack
 * stands. It can't be dismissed: the game waits for it.
 */
function showAttackPrompt(): void {
  if (!attackAwaitsPlayer() || stepPlaying || defending || pressing) return;
  if (resultQueue.length > 0 || !battleResult.root.hidden || !battlePanel.root.hidden || !siegePanel.root.hidden) return;
  const state = controller.getState();
  const pending = state.pendingAttack!;
  if (pending.attacker === humanId) return showStancePrompt(state, pending);
  // Answered without asking, by the AI rule, if the player chose that in the Game tab.
  if (autoAnswer && humanId) {
    controller.dispatch(humanId, nextAction(ctx, state, humanId));
    return;
  }
  const preview = previewBattle(ctx, state, pending.armyId, pending.regimentIds, pending.target);
  if (!preview) return;
  const home = preview.withdrawTo ? cityAt(state, preview.withdrawTo) : undefined;
  const fallBack = preview.defendersMayWithdraw ? (home ? `to ${home.name}` : `${COMBAT.withdrawTiles} tiles`) : null;
  pendingAttack = null;
  defending = true;
  panelStance = "steady";
  panelShown = { state, preview };
  setPanelButtons("Fight", fallBack === null ? null : `Withdraw ${fallBack}`, `Falls back without a fight, once until your next turn. Starts that turn with ${Math.round(COMBAT.withdrawMovement * 100)}% of its movement. With movement left, they can follow.`);
  camera.glideTo(topology.tileCenter(pending.target));
  showDefencePanel(battlePanel, state, preview, { stance: panelStance });
}

/** The defender of the player's attack stands: the player picks a stance, Steady to start, and fights or calls it off. */
function showStancePrompt(state: GameState, pending: NonNullable<GameState["pendingAttack"]>): void {
  const preview = previewBattle(ctx, playerView(state), pending.armyId, pending.regimentIds, pending.target);
  if (!preview) {
    if (humanId) controller.dispatch(humanId, { type: "pressAttack", stance: "steady" });
    return;
  }
  pendingAttack = null;
  pressing = true;
  panelStance = "steady";
  panelShown = { state, preview };
  setPanelButtons("Fight", "Cancel");
  showBattlePanel(battlePanel, state, preview, { stance: panelStance, stood: true });
}

/** The player's answer to an enemy's attack: the enemy's turn carries on from it. */
function answerAttack(choice: "fight" | "withdraw"): void {
  const stance = panelStance;
  closeBattlePanel();
  if (humanId) controller.dispatch(humanId, choice === "fight" ? { type: "answerAttack", choice, stance } : { type: "answerAttack", choice });
}

/** Takes keyboard focus off a dialog button that's just been hidden, so shortcuts like Enter work again. */
function releaseFocus(): void {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

battlePanel.fight.addEventListener("click", () => {
  if (defending) return answerAttack("fight");
  if (pressing) {
    const stance = panelStance;
    closeBattlePanel();
    if (humanId) controller.dispatch(humanId, { type: "pressAttack", stance });
    return;
  }
  const attack = pendingAttack;
  const stance = panelStance;
  closeBattlePanel();
  if (!attack) return;
  launchAttack(attack.action.type === "attack" ? { ...attack.action, stance } : attack.action, attack.from, attack.regimentIds);
});
withdrawButton.addEventListener("click", () => {
  if (defending) return answerAttack("withdraw");
  if (pressing) callOffAttack();
  else closeBattlePanel();
});

/** Calls off the player's attack once its defender stands: no battle. */
function callOffAttack(): void {
  closeBattlePanel();
  if (humanId) controller.dispatch(humanId, { type: "callOffAttack" });
  refreshAll(controller.getState());
}

// Escape withdraws from whichever panel is open, before it reaches the map's own Escape (deselect).
window.addEventListener(
  "keydown",
  (e) => {
    if (e.key !== "Escape") return;
    // Answering an attack can't be put off: Escape does nothing there.
    if (defending) e.stopImmediatePropagation();
    else if (pressing) callOffAttack();
    else if (overviewOpen) setOverview(false);
    else if (openReport !== null) showReport(null);
    else if (!battlePanel.root.hidden) closeBattlePanel();
    else if (!siegePanel.root.hidden) closeSiegePanel();
    else if (!treatyPanel.root.hidden) closeTreatyPanel();
    else if (!battleResult.root.hidden) closeBattleResult();
    else if (!detailPanel.root.hidden) closeDetailPanel();
    else if (cityScreenOpen) closeCityScreen();
    else if (popup) {
      popup = null;
      renderInfo(controller.getState());
    } else return;
    e.stopImmediatePropagation();
  },
  { capture: true },
);

/** Whether a dialog or the city screen is open, so map shortcuts like Enter should wait. */
function dialogOpen(): boolean {
  return cityScreenOpen || modalOpen();
}

/** Whether a dialog is open over everything: a battle, siege, result, settlement or game over. */
function modalOpen(): boolean {
  return (
    !battlePanel.root.hidden ||
    !siegePanel.root.hidden ||
    !treatyPanel.root.hidden ||
    !detailPanel.root.hidden ||
    !battleResult.root.hidden ||
    !settlement.root.hidden ||
    !gameOver.root.hidden
  );
}

function endPlayerTurn(): void {
  if (!isPlayerTurn() || dialogOpen()) return;
  deselect();
  // What happens from here on (the end of this turn and the others' turns) is reported next turn;
  // this turn's notifications go.
  reportsFrom = controller.getState().nextLogNumber;
  clearReports();
  drawReports();
  dispatch({ type: "endTurn" });
}

turnElements.endTurnButton.addEventListener("click", endPlayerTurn);

window.addEventListener("keydown", (e) => {
  // A focused button already handles Enter itself, and Enter in a field shouldn't end the turn.
  if (e.key !== "Enter" || e.repeat) return;
  if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement) return;
  // With a report open, Enter dismisses it and opens the next.
  if (openReport !== null) dismissReport(openReport);
  else endPlayerTurn();
});

/** Clicks in the bottom bar, its popup and the city screen: tabs, orders, construction and recruitment. */
function handlePanelClick(e: MouseEvent): void {
  const target = e.target instanceof Element ? e.target.closest("button") : null;
  if (!target) return;
  const state = controller.getState();
  const city = view.selected ? cityAt(state, view.selected) : undefined;

  if (target.dataset.dockPopup) {
    const next = target.dataset.dockPopup as Exclude<DockPopup, null>;
    popup = popup === next ? null : next;
    renderInfo(state);
  } else if (target.dataset.closePopup !== undefined) {
    popup = null;
    renderInfo(state);
  } else if (target.dataset.barTab) {
    barTab = target.dataset.barTab as DockTab;
    // Opening the Agents tab picks an agent up for orders, as selecting an army ticks its regiments.
    if (barTab === "agents") agentPicked = true;
    confirmDismiss = false;
    refreshHighlights(state);
    renderInfo(state);
    requestRedraw();
  } else if (target.dataset.makeCapital) {
    dispatch({ type: "moveCapital", cityId: target.dataset.makeCapital });
  } else if (target.dataset.trainBoat) {
    dispatch({ type: "trainBoat", cityId: target.dataset.trainBoat, tier: Number(target.dataset.tier) as Tier });
  } else if (target.dataset.trainScout) {
    dispatch({ type: "trainScout", cityId: target.dataset.trainScout });
  } else if (target.dataset.trainDiplomat) {
    dispatch({ type: "trainDiplomat", cityId: target.dataset.trainDiplomat });
  } else if (target.dataset.pickScout || target.dataset.pickDiplomat) {
    const kind = target.dataset.pickScout ? "scout" : "diplomat";
    agentPicked = agentKind === kind ? !agentPicked : true;
    agentKind = kind;
    confirmDismiss = false;
    refreshHighlights(state);
    renderInfo(state);
    requestRedraw();
  } else if (target.dataset.askDismiss !== undefined) {
    confirmDismiss = true;
    renderInfo(state);
  } else if (target.dataset.keepScout !== undefined) {
    confirmDismiss = false;
    renderInfo(state);
  } else if (target.dataset.dismissScout) {
    confirmDismiss = false;
    dispatch({ type: "dismissScout", scoutId: target.dataset.dismissScout });
  } else if (target.dataset.dismissDiplomat) {
    confirmDismiss = false;
    dispatch({ type: "dismissDiplomat", diplomatId: target.dataset.dismissDiplomat });
  } else if (target.dataset.openTreaty) {
    const diplomat = state.diplomats[target.dataset.openTreaty];
    if (diplomat) showTreatyPanel(treatyPanel, state, diplomat);
  } else if (target.dataset.bribe && target.dataset.diplomat) {
    popup = null;
    dispatch({ type: "bribe", diplomatId: target.dataset.diplomat, armyId: target.dataset.bribe });
  } else if (target.dataset.answerOffer) {
    dispatch({ type: "answerOffer", offerId: Number(target.dataset.answerOffer), accept: target.dataset.accept === "true" });
  } else if (target.dataset.cityTab) {
    const tab = target.dataset.cityTab as CityTab;
    const switched = tab !== cityTab;
    cityTab = tab;
    cityScreenOpen = true;
    if (openReport !== null) showReport(null);
    renderInfo(state);
    // A different tab starts at its top; the same tab keeps its place.
    if (switched) cityScreen.querySelector(".city-screen-main")?.scrollTo(0, 0);
  } else if (target.dataset.closeCityScreen !== undefined) {
    closeCityScreen();
  } else if (target.dataset.cityStep) {
    selectCity(Number(target.dataset.cityStep) as 1 | -1);
  } else if (target.dataset.build && city) {
    dispatch({ type: "build", cityId: city.id, building: target.dataset.build as BuildingType });
  } else if (target.dataset.cancelConstruction !== undefined && city) {
    dispatch({ type: "cancelConstruction", cityId: city.id, index: Number(target.dataset.cancelConstruction) });
  } else if (target.dataset.cancelRecruit !== undefined && city) {
    dispatch({ type: "cancelRecruit", cityId: city.id, index: Number(target.dataset.cancelRecruit) });
  } else if (target.dataset.hire && view.selected) {
    dispatch({ type: "hireMercenaries", tile: view.selected, unit: target.dataset.hire as UnitType });
  } else if (target.dataset.topUp) {
    dispatch({ type: "topUpMercenaries", armyId: target.dataset.topUp });
  } else if (target.dataset.train && city) {
    const tier = Number(target.dataset.tier ?? 1) as Tier;
    dispatch({ type: "trainRegiment", cityId: city.id, unit: target.dataset.train as UnitType, tier });
  } else if (target.dataset.tax && city) {
    dispatch({ type: "setTaxRate", cityId: city.id, rate: target.dataset.tax as TaxRate });
  } else if (target.dataset.merge) {
    dispatch({ type: "mergeRegiments", armyId: target.dataset.merge });
  } else if (target.dataset.regiment) {
    // A regiment box in the army panel: tick or untick it.
    const id = target.dataset.regiment;
    if (chosen.has(id)) chosen.delete(id);
    else chosen.add(id);
    refreshHighlights(state);
    renderInfo(state);
    requestRedraw();
  } else if (target.dataset.retrain) {
    const id = target.dataset.retrain;
    if (retrainQueue.has(id)) retrainQueue.delete(id);
    else retrainQueue.add(id);
    renderInfo(state);
  } else if (target.dataset.queueAll && city) {
    const army = armyAt(state, city.tile);
    const queued = new Set(city.recruitQueue.flatMap((o) => (o.kind === "retrain" ? [o.regimentId] : [])));
    for (const r of army?.regiments ?? []) {
      if (r.soldiers < regimentSize(r.unit) && !queued.has(r.id) && !r.mercenary) retrainQueue.add(r.id);
    }
    renderInfo(state);
  } else if (target.dataset.replenish) {
    // Clear the choice before dispatching: the panel redraws as the order goes in.
    const picked = [...retrainQueue];
    retrainQueue = new Set();
    if (!dispatch({ type: "replenish", cityId: target.dataset.replenish, regimentIds: picked })) {
      retrainQueue = new Set(picked);
      renderInfo(controller.getState());
    }
  } else if (target.dataset.watchtower) {
    dispatch({ type: "buildWatchtower", tile: target.dataset.watchtower });
  } else if (target.dataset.haltAgent) {
    if (dispatch({ type: "haltAgent", agent: target.dataset.agent as AgentKind, id: target.dataset.haltAgent })) refreshAll(controller.getState());
  } else if (target.dataset.cancelMarch) {
    dispatch({ type: "cancelMarch", armyId: target.dataset.cancelMarch });
  } else if (target.dataset.besiege) {
    const army = selectedArmy(state);
    const besieged = cityAt(state, target.dataset.besiege);
    popup = null;
    if (army && besieged && confirmWar(state, besieged.owner) && dispatch({ type: "besiege", armyId: army.id, target: besieged.tile })) {
      refreshAll(controller.getState());
      openSiegePanel(besieged.id, army.regiments.filter((r) => chosen.has(r.id)).map((r) => r.id));
    }
  }
}
dockMain.addEventListener("click", handlePanelClick);
dockPopup.addEventListener("click", handlePanelClick);
// No backdrop: a click on the map around it goes to the map (another of your cities switches the screen to it; anywhere else closes it).
cityScreen.addEventListener("click", handlePanelClick);

// ---- UI updates ---------------------------------------------------------

function infoInput(state: GameState) {
  return {
    ctx,
    state: playerView(state),
    visible: view.visible,
    tile: view.selected,
    humanId,
    playerTurn: isPlayerTurn(),
    cityTab,
    retrainQueue,
    chosenRegiments: chosen,
    agentPicked,
    agentKind,
    orderedScout: selectedScout(state)?.id ?? null,
    orderedDiplomat: selectedDiplomat(state)?.id ?? null,
    confirmDismiss,
  };
}

/** A newly selected tile opens the bar on its first tab. */
function syncBarTab(): void {
  if (view.selected !== barTabFor) {
    barTab = "army";
    barTabFor = view.selected;
    agentPicked = true;
    agentKind = firstAgentKind(controller.getState(), view.selected);
    confirmDismiss = false;
    popup = null;
  }
}

function renderInfo(state: GameState): void {
  syncBarTab();
  const input = infoInput(state);
  // Patched rather than rebuilt, so a click doesn't replay a box's animation or lose a list's scroll.
  patchHtml(dockMain, renderDock(input, barTab));
  const popupHtml = renderDockPopup(input, popup);
  if (!popupHtml) popup = null;
  patchHtml(dockPopup, popupHtml);
  dockPopup.hidden = popupHtml === "";
  // The city screen stays open only while there's one of the player's cities to show.
  const screen = cityScreenOpen ? renderCityScreen(input) : "";
  if (!screen) cityScreenOpen = false;
  if (screen !== cityScreen.dataset.html) {
    patchHtml(cityScreen, screen);
    cityScreen.dataset.html = screen;
  }
  cityScreen.hidden = !cityScreenOpen;
}

function refreshAll(state: GameState): void {
  refreshVision(state);
  syncRetrainQueue(state);
  syncChosen(state);
  refreshHighlights(state);
  updateTurnPanel(turnElements, ctx, state, humanId);
  drawTurnBar(state);
  drawOverview(state);
  collectReports(state);
  drawReports();
  renderInfo(state);
  requestRedraw();
}

// ---- Victory and defeat -------------------------------------------------

/** Whether the player has closed the game-over screen to look at the map. */
let gameOverDismissed = false;

function checkGameOver(state: GameState): void {
  if (!humanId || gameOverDismissed || !gameOver.root.hidden) return;
  if (resultQueue.length > 0 || !battleResult.root.hidden) return; // results first
  const outcome = outcomeFor(state, humanId);
  if (!outcome) return;
  deselect();
  showGameOver(gameOver, state, outcome);
}

gameOver.playAgain.addEventListener("click", () => window.location.reload());
gameOver.root.addEventListener("click", (event) => {
  const tab = (event.target as HTMLElement).closest<HTMLElement>("[data-game-over-tab]");
  if (tab) showGameOverTab(gameOver, tab.dataset.gameOverTab as GameOverTab);
});
viewMapButton.addEventListener("click", () => {
  gameOverDismissed = true;
  gameOver.root.hidden = true;
  releaseFocus();
  refreshAll(controller.getState());
});

// ---- Battle results -----------------------------------------------------

/** Battles the player fought in that haven't been shown yet, oldest first. */
const resultQueue: BattleReport[] = [];
/** The id of the newest battle already considered. */
let lastBattleSeen = controller.getState().nextBattleNumber - 1;

function queueNewBattles(state: GameState): void {
  for (const report of state.battles) {
    if (report.id <= lastBattleSeen) continue;
    if (report.attacker === humanId || report.defender === humanId) resultQueue.push(report);
    if (report.attacker === humanId) {
      playBattle(state, report, false);
      holdResultsForBlow();
    } else if (report.defender === humanId && !skipPlayback) {
      resultsHeld = true; // Until the enemy's step has played: see showAiStep.
    }
  }
  lastBattleSeen = state.nextBattleNumber - 1;
}

/** Whether a battle is still playing on the map: its result opens after it. */
let resultsHeld = false;

/** Keeps the result shut until the player's army has walked up and struck, so the blow can be seen. */
function holdResultsForBlow(): void {
  if (resultsHeld) return;
  resultsHeld = true;
  requestRedraw();
  void waitForFrames(() => mapView.animationLeft() <= 0)
    .then(() => pause(RESULT_AFTER_BLOW))
    .then(() => {
      resultsHeld = false;
      showNextResult();
    });
}

/** Shows the next queued result, unless another dialog is in the way. */
function showNextResult(): void {
  if (!humanId || resultQueue.length === 0 || resultsHeld) return;
  if (!battleResult.root.hidden || !battlePanel.root.hidden || !siegePanel.root.hidden) return;
  showBattleResult(battleResult, controller.getState(), resultQueue.shift()!, humanId);
}

function closeBattleResult(): void {
  hideBattleResult(battleResult);
  releaseFocus();
  if (resultQueue.length > 0) showNextResult();
  else {
    showNextSettlement();
    showAttackPrompt();
    promptOffer();
    checkGameOver(controller.getState());
  }
}

// ---- A captured city's fate ----------------------------------------------

/**
 * When it's the player's turn and a city they've taken is waiting for its
 * fate to be decided, ask (after any battle results have been shown).
 */
function showNextSettlement(): void {
  if (!humanId || !isPlayerTurn() || !settlement.root.hidden) return;
  if (resultQueue.length > 0 || !battleResult.root.hidden || !battlePanel.root.hidden || !siegePanel.root.hidden) return;
  const state = controller.getState();
  const city = unsettledCities(state, humanId)[0];
  if (city) showSettlement(settlement, ctx, state, city);
}

settlement.body.addEventListener("click", (e) => {
  const target = e.target instanceof Element ? e.target.closest("button") : null;
  const choice = target?.dataset.settle as SettlementChoice | undefined;
  if (!choice || !humanId) return;
  const city = unsettledCities(controller.getState(), humanId)[0];
  if (!city) return;
  hideSettlement(settlement);
  releaseFocus();
  dispatch({ type: "settleCity", cityId: city.id, choice });
  showNextSettlement();
});

battleResult.close.addEventListener("click", closeBattleResult);

// ---- Watching the enemy's turns -----------------------------------------------

/** How long the map holds once a step has played (ms): after a move, and after a battle, siege or city taken. */
const HOLD_AFTER_MOVE = 80;
const HOLD_AFTER_BATTLE = 450;
/** How long the player's own battle result waits after their army's lunge, so the blow lands (ms). */
const RESULT_AFTER_BLOW = 500;
/** How long a battle's banner says who attacks whom before it gives the outcome (ms). */
const BANNER_SWITCH = 500;
/** A plain move lets the next step start while this much of its walk is left (s), so moves overlap. */
const OVERLAP_SECONDS = 0.3;
/** A step this far from the screen's edge (a share of its size) is on screen, so the camera stays put. */
const FOLLOW_MARGIN = 0.2;
/** Playback never waits on the map longer than this (ms), e.g. while the tab is hidden and frames stop. */
const MAX_WAIT = 3000;

/** The player pressed Space or Esc: show nothing more until their turn. */
let skipPlayback = false;
/** Where the camera looked when the player ended their turn, if playback has moved it since. */
let cameraHome: Point | null = null;
let playbackWasPlayerTurn = isPlayerTurn();

const playbackHint = document.createElement("div");
playbackHint.className = "playback-hint";
playbackHint.textContent = "Space to skip";
playbackHint.hidden = true;
document.body.append(playbackHint);

/** What an AI action did that the player could see: the tiles involved, the one to look at, and whether it was a fight. */
interface StepFocus {
  tile: TileId;
  dramatic: boolean;
}

/**
 * What changed in an AI step, read from the states before and after rather
 * than the action, so marches that move at the end of a turn count too:
 * the faction's regiments that changed tiles, new battles, and cities that
 * changed hands or came under siege. Only tiles the player could see before
 * or can see now count. Null if there's nothing for the player to watch.
 */
function stepFocus(step: AiStep): StepFocus | null {
  if (!humanId) return null;
  const { before, after, factionId } = step;
  const seen = seenDuring(step);

  let focus: StepFocus | null = null;
  const look = (tile: TileId, dramatic: boolean) => {
    if (!seen(tile)) return;
    if (!focus || dramatic || !focus.dramatic) focus = { tile, dramatic: dramatic || Boolean(focus?.dramatic) };
  };

  const wasAt = new Map<string, TileId>();
  for (const army of Object.values(before.armies)) {
    if (army.owner === factionId) for (const r of army.regiments) wasAt.set(r.id, army.tile);
  }
  for (const army of Object.values(after.armies)) {
    if (army.owner !== factionId) continue;
    const moved = army.regiments.map((r) => wasAt.get(r.id)).find((from) => from && from !== army.tile);
    if (moved) {
      look(moved, false);
      look(army.tile, false);
    }
  }
  for (const scout of Object.values(after.scouts)) {
    const was = before.scouts[scout.id];
    if (scout.owner === factionId && was && was.tile !== scout.tile) {
      look(was.tile, false);
      look(scout.tile, false);
    }
  }
  for (const battle of after.battles) if (battle.id >= before.nextBattleNumber) look(battle.tile, true);
  // An attack paused for an answer: the army it falls on.
  if (after.pendingAttack && !before.pendingAttack) look(after.pendingAttack.target, true);
  for (const city of Object.values(after.cities)) {
    const old = before.cities[city.id];
    if (old && (old.owner !== city.owner || (!old.besiegedBy && city.besiegedBy))) look(city.tile, true);
  }
  return focus;
}

/** Whether the player could see a tile before an AI step or can see it after. */
function seenDuring(step: AiStep): (tile: TileId) => boolean {
  if (!humanId) return () => true;
  const before = visibleTiles(ctx, step.before, humanId);
  const after = visibleTiles(ctx, step.after, humanId);
  return (tile) => before.has(tile) || after.has(tile);
}

/** Whether a tile is well inside the screen, so following it needs no camera move. */
function onScreen(tile: TileId): boolean {
  const p = mapView.screenOf(tile);
  if (!p) return false;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  return p.x > w * FOLLOW_MARGIN && p.x < w * (1 - FOLLOW_MARGIN) && p.y > h * FOLLOW_MARGIN && p.y < h * (1 - FOLLOW_MARGIN);
}

/** Resolves once `ready` holds on a frame drawn after this call, or after MAX_WAIT. */
function waitForFrames(ready: () => boolean, timeout = MAX_WAIT): Promise<void> {
  return new Promise((done) => {
    const started = performance.now();
    let frames = 0;
    const check = () => {
      frames++;
      // Two frames first, so the step's new state has been drawn and its walks have started.
      if (skipPlayback || performance.now() - started > timeout || (frames > 2 && ready())) done();
      else frameWaiters.push(check);
    };
    frameWaiters.push(check);
  });
}

const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/**
 * Plays one AI step for the player, if they could see it: the camera glides
 * there unless it's already on screen, the armies walk (enemies at a faster
 * pace), and the map holds a moment, longer for a fight. Only then does a
 * battle the player fought open its result, and the AI waits until it's closed.
 */
async function showAiStep(step: AiStep): Promise<void> {
  stepPlaying = true;
  try {
    // Set up before the step's state is first drawn, so the attackers stop beside the battlefield.
    if (!skipPlayback) queueClashes(step);
    await playAiStep(step);
  } finally {
    mapView.releaseBattles();
    resultsHeld = false;
    stepPlaying = false;
  }
  showNextResult();
  const resultsDone = () => resultQueue.length === 0 && Boolean(battleResult.root.hidden);
  // A step with nothing to watch or read goes straight on: waiting for frames
  // on every unseen step made a round seconds longer. A zero pause still lets
  // the map draw between steps.
  if (resultsDone()) await pause(0);
  else await waitForFrames(resultsDone, Infinity);
}

/** The camera, the walks, the clash and the banner of one AI step. */
let stepPlaying = false;

async function playAiStep(step: AiStep): Promise<void> {
  if (skipPlayback) return;
  const focus = stepFocus(step);
  if (!focus) return;
  playbackHint.hidden = false;
  if (!onScreen(focus.tile)) {
    cameraHome ??= savedCamera;
    camera.glideTo(topology.tileCenter(focus.tile));
    requestRedraw();
  }
  const walkLeft = focus.dramatic ? 0 : OVERLAP_SECONDS;
  await waitForFrames(() => !camera.gliding && mapView.animationLeft() <= walkLeft);
  if (skipPlayback) return;

  const banner = focus.dramatic ? describeStep(step.before, step.after) : null;
  if (banner?.during) {
    mapView.releaseBattles();
    requestRedraw();
    showBanner(banner.during);
    await pause(BANNER_SWITCH);
    if (!skipPlayback) showBanner(banner.outcome);
    await waitForFrames(() => mapView.animationLeft() <= 0);
  } else if (banner) {
    showBanner(banner.outcome);
  }
  await pause(focus.dramatic ? HOLD_AFTER_BATTLE : HOLD_AFTER_MOVE);
  hideBanner();
}

/**
 * The step's new battles the player can see, held on the map until the
 * camera is there: then the attackers strike and the clash plays.
 */
function queueClashes(step: AiStep): void {
  const seen = seenDuring(step);
  for (const battle of step.after.battles) {
    if (battle.id >= step.before.nextBattleNumber && seen(battle.tile)) playBattle(step.after, battle, true);
  }
}

/**
 * Plays a battle on the map: the attacker's armies beside it, or just moved
 * onto it, walk up, strike, and the clash plays; held until released.
 */
function playBattle(state: GameState, battle: BattleReport, held: boolean): void {
  const attackers = Object.values(state.armies)
    .filter((army) => army.owner === battle.attacker && topology.distance(army.tile, battle.tile) <= 1)
    .map((army) => army.id);
  mapView.battle(battle.tile, getFaction(state, battle.attacker)?.color ?? "#888888", attackers, held);
  requestRedraw();
}

const playbackBanner = document.createElement("div");
playbackBanner.className = "playback-banner";
playbackBanner.hidden = true;
document.body.append(playbackBanner);

function showBanner(text: string): void {
  playbackBanner.textContent = text;
  playbackBanner.hidden = false;
}

function hideBanner(): void {
  playbackBanner.hidden = true;
}

/** Where the camera looked when the turn was ended: playback returns there afterwards. */
let savedCamera: Point = camera.lookingAt;

/** At the start of the player's turn: playback is over, and the camera goes back to where they left it. */
function endPlayback(): void {
  const playerTurn = isPlayerTurn();
  if (playerTurn && !playbackWasPlayerTurn) {
    skipPlayback = false;
    playbackHint.hidden = true;
    hideBanner();
    if (cameraHome) camera.glideTo(cameraHome);
    cameraHome = null;
  } else if (!playerTurn && playbackWasPlayerTurn) {
    savedCamera = camera.lookingAt;
  }
  playbackWasPlayerTurn = playerTurn;
}

window.addEventListener("keydown", (e) => {
  if (playbackHint.hidden || isPlayerTurn()) return;
  if (e.code !== "Space" && e.code !== "Escape") return;
  skipPlayback = true;
  playbackHint.hidden = true;
  hideBanner();
  e.preventDefault();
});

// ---- Saved games ---------------------------------------------------------

/** The Overview's Game tab: Save to a slot, Load one, Download or Upload a file. */
async function handleGameTabClick(button: HTMLButtonElement | null): Promise<void> {
  if (!button) return;
  const scenarioName = scenario.name;
  if (button.dataset.saveSlot) {
    const error = writeSlot(button.dataset.saveSlot as SaveSlot, controller.getState(), scenarioName);
    showNotice(error ?? "Game saved.");
    refreshGameTab(true);
    drawOverview(controller.getState());
  } else if (button.dataset.downloadSave !== undefined) {
    downloadSave(controller.getState(), scenarioName);
  } else {
    const read = button.dataset.loadSlot
      ? readSlot(button.dataset.loadSlot as SaveSlot, scenarioName)
      : button.dataset.uploadSave !== undefined
        ? await uploadSave(saveFile, scenarioName)
        : null;
    if (read?.ok) loadGame(read.save.state);
    else if (read) showNotice(read.reason);
  }
}

/** The turn last autosaved, so each of the player's turns is saved once, as it begins. */
let autosavedTurn: number | null = null;

/** At the start of each of the player's turns, once the AI turns are done, the game goes in the autosave. */
function autosave(state: GameState): void {
  if (attackAwaitsPlayer()) {
    // The enemy's turn waits on the player's answer: a save made now reopens on the question.
    const error = writeSlot("auto", state, scenario.name);
    if (error) showNotice(error);
    return;
  }
  if (!isPlayerTurn() || state.turn === autosavedTurn) return;
  autosavedTurn = state.turn;
  const error = writeSlot("auto", state, scenario.name);
  if (error) showNotice(error);
  // The Game tab, if it's showing, lists the new autosave.
  refreshGameTab(true);
  drawOverview(state);
}

/**
 * Plays on from a loaded game (checked by save.ts, for this scenario, so the
 * map and context stay as they are). Every dialog closes, what was selected,
 * queued for playback or waiting to be reported is dropped, and the view
 * starts fresh on the player's capital. The controller then takes the state,
 * leaving behind any AI turn still playing in the old game.
 */
function loadGame(state: GameState): void {
  setOverview(false);
  closeBattlePanel();
  pendingStorm = null;
  hideSiegePanel(siegePanel);
  hideBattleResult(battleResult);
  hideDetailPanel(detailPanel);
  hideSettlement(settlement);
  gameOver.root.hidden = true;
  gameOverDismissed = false;
  cityScreenOpen = false;
  popup = null;
  releaseFocus();

  resultQueue.length = 0;
  resultsHeld = false;
  lastBattleSeen = state.nextBattleNumber - 1;
  clearReports();
  reportsFrom = state.nextLogNumber;
  skipPlayback = false;
  playbackHint.hidden = true;
  hideBanner();
  cameraHome = null;
  autosavedTurn = null;

  humanId = playerFaction(state)?.id ?? null;
  view.player = humanId;
  view.activeFaction = humanId;
  view.hovered = null;
  deselect();
  retrainQueue = new Set();
  retrainCity = null;
  barTabFor = null;

  mapView.clearPieces();
  const home = humanId ? citiesOf(state, humanId).find((c) => c.isCapital) : undefined;
  if (home) camera.centerOn(topology.tileCenter(home.tile), 1);
  savedCamera = camera.lookingAt;
  controller.load(state);
}

controller.subscribe((state) => {
  endPlayback();
  refreshAll(state);
  queueNewBattles(state);
  showNextResult();
  showNextSettlement();
  showAttackPrompt();
  promptOffer();
  checkGameOver(state);
  autosave(state);
});
controller.start();

// Handy while developing: inspect state from the browser console,
// e.g. game.state.armies or game.state.log.
Object.assign(window, {
  game: {
    controller,
    scenario,
    topology,
    mapView,
    camera,
    view,
    get state() {
      return controller.getState();
    },
  },
});
