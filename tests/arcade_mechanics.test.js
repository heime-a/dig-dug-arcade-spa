import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CELL_SIZE,
  DIR,
  DEFAULT_DIPS,
  GAME_STATE,
  ROCK_WOBBLE_TICKS,
  ENEMY_DEFLATE_TICKS,
  cellToPx,
} from '../src/core/constants.js';
import { PlayerWorld } from '../src/core/world.js';
import { GameMachine } from '../src/core/gameMachine.js';
import { getPopScore, getRockCrushScore } from '../src/core/scoring.js';
import { getBonusVegetableForRound } from '../src/data/tables.js';
import { getStageLayout } from '../src/data/stages.js';

const NO_INPUT = { dir: DIR.NONE, pumpPressed: false, pumpHeld: false };

test('Exact arcade scoring tables: stratum pops, horizontal 2x Fygar, rock combos, vegetables', () => {
  assert.equal(getPopScore('pooka', 0, true), 200);
  assert.equal(getPopScore('pooka', 3, false), 500);
  assert.equal(getPopScore('fygar', 0, false), 200);
  assert.equal(getPopScore('fygar', 0, true), 400);
  assert.equal(getPopScore('fygar', 3, false), 500);
  assert.equal(getPopScore('fygar', 3, true), 1000);

  assert.equal(getRockCrushScore(1), 1000);
  assert.equal(getRockCrushScore(2), 2500);
  assert.equal(getRockCrushScore(4), 6000);
  assert.equal(getRockCrushScore(8), 15000);

  assert.equal(getBonusVegetableForRound(1).id, 'carrot');
  assert.equal(getBonusVegetableForRound(1).points, 400);
  assert.equal(getBonusVegetableForRound(16).id, 'galaxian');
  assert.equal(getBonusVegetableForRound(16).points, 7000);
  assert.equal(getBonusVegetableForRound(18).id, 'pineapple');
  assert.equal(getBonusVegetableForRound(25).points, 8000);
});

test('15 unique rounds + Rounds 16+ cycling + optional Round 256 kill screen', () => {
  const r1 = getStageLayout(1, false);
  const r5 = getStageLayout(5, false);
  const r9 = getStageLayout(9, false);
  assert.equal(r1.paletteIndex, 0);
  assert.equal(r5.paletteIndex, 1);
  assert.equal(r9.paletteIndex, 2);

  // Round 16 repeats layout 12
  const r12 = getStageLayout(12, false);
  const r16 = getStageLayout(16, false);
  assert.equal(r16.id, r12.id);

  // Authentic Round 256 bug places Pooka directly on Taizo (6, 9)
  const r256Bug = getStageLayout(256, true);
  assert.equal(r256Bug.enemies[0].col, 6);
  assert.equal(r256Bug.enemies[0].row, 9);
});

test('Excavation awards +10 pts per newly dug cell and builds connected tunnels', () => {
  const world = new PlayerWorld(0, { ...DEFAULT_DIPS }, null);
  world.loadRound(1, false);
  const startScore = world.score;

  // Move right from (6,9) -> (7,9) (already dug) -> (8,9) (fresh dirt!)
  for (let i = 0; i < 45; i++) {
    world.tickPlaying({ dir: DIR.RIGHT, pumpPressed: false, pumpHeld: false });
  }
  assert.ok(world.terrain.isCellDug(8, 9), 'Cell (8,9) should be dug');
  assert.ok(world.score >= startScore + 10, 'Digging fresh cell awards +10 points');
  assert.ok(world.terrain.canTraverseTunnel(7, 9, DIR.RIGHT), 'Adjacent dug cells connect');
});

test('Air pump 4-stage inflation, horizontal Fygar 2x bonus, and deflation', () => {
  const world = new PlayerWorld(0, { ...DEFAULT_DIPS }, null);
  world.loadRound(1, false);
  // Isolate a single Fygar directly to the right of Taizo in Layer 2 (row 9 -> 600 pts horizontal!)
  const fygar = world.enemies.find((e) => e.type === 'fygar');
  world.enemies = [fygar];
  const fPos = cellToPx(7, 9);
  fygar.x = fPos.x;
  fygar.y = fPos.y;
  fygar.state = 'NORMAL';
  world.player.facing = DIR.RIGHT;

  // Cast & latch (Stage 1)
  for (let i = 0; i < 6; i++) {
    world.tickPlaying({ dir: DIR.NONE, pumpPressed: i === 0, pumpHeld: true });
  }
  assert.equal(fygar.inflateStage, 1, 'Fygar should latch and reach inflateStage 1');

  // Verify deflation if left alone
  for (let i = 0; i < ENEMY_DEFLATE_TICKS + 2; i++) {
    world.tickPlaying(NO_INPUT);
  }
  assert.equal(fygar.inflateStage, 0, 'Enemy deflates back to 0 when not pumped');

  // Re-cast and pump 4 times to pop!
  fygar.x = fPos.x;
  fygar.y = fPos.y;
  const beforePop = world.score;
  for (let p = 0; p < 4; p++) {
    world.tickPlaying({ dir: DIR.NONE, pumpPressed: true, pumpHeld: false });
    for (let wait = 0; wait < 7; wait++) {
      world.tickPlaying(NO_INPUT);
    }
  }
  assert.equal(fygar.state, 'POPPING', 'Fygar bursts on 4th pump');
  assert.equal(world.score - beforePop, 600, 'Layer 2 horizontal Fygar awards 600 pts (2x 300)');
});

test('Rock propping rule, falling multi-crush bonus, and 2-rock bonus vegetable spawn', () => {
  const world = new PlayerWorld(0, { ...DEFAULT_DIPS }, null);
  world.loadRound(1, false);
  const rock = world.rocks[0]; // at col 4, row 2
  const belowPos = cellToPx(rock.col, rock.row + 1);

  // Carve cell under rock AND place Taizo directly beneath it -> must PROP, not wobble!
  world.terrain.carveCell(rock.col, rock.row + 1, true);
  world.player.x = belowPos.x;
  world.player.y = belowPos.y;
  world.enemies = []; // clear distractions for deterministic rock check

  for (let i = 0; i < 30; i++) {
    world.tickPlaying(NO_INPUT);
  }
  assert.equal(rock.state, 'PROPPED', 'Rock stays propped indefinitely while Taizo is beneath it');

  // Move Taizo safely out from beneath the rock -> starts wobbling!
  world.player.x = cellToPx(6, 9).x;
  world.player.y = cellToPx(6, 9).y;
  world.tickPlaying(NO_INPUT);
  assert.equal(rock.state, 'WOBBLING', 'Rock begins wobbling once Taizo moves clear');

  // Put 2 Pookas directly in the fall path below rock
  world.terrain.carveCell(rock.col, rock.row + 2, true);
  world.terrain.carveCell(rock.col, rock.row + 3, true);
  const p1 = { id: 901, type: 'pooka', x: cellToPx(rock.col, rock.row + 2).x, y: cellToPx(rock.col, rock.row + 2).y, dir: DIR.LEFT, horizFacing: DIR.LEFT, alive: true, state: 'INFLATED', inflateStage: 2, deflateTimer: 200, popTimer: 0, ghostTimer: 500, ghostMinTicks: 0, fireState: 'NONE', fireTimer: 0, fireCooldown: 200, fireDir: DIR.LEFT, fireLength: 0, animFrame: 0, animTick: 0, escaped: false };
  const p2 = { ...p1, id: 902, y: cellToPx(rock.col, rock.row + 3).y };
  world.enemies = [p1, p2];

  const scoreBefore = world.score;
  for (let i = 0; i < ROCK_WOBBLE_TICKS + 60; i++) {
    world.tickPlaying(NO_INPUT);
  }
  assert.equal(world.rocksDropped, 1, 'First rock landed');
  assert.equal(world.score - scoreBefore, 2500, 'Crushing 2 enemies with one rock awards 2500 pts');
  assert.equal(world.bonusVeggie, null, 'Bonus veggie should not spawn after only 1 rock');

  // Move Taizo one cell left of center so Carrot remains visible on spawn
  world.player.x = cellToPx(5, 9).x;
  world.player.y = cellToPx(5, 9).y;

  // Drop second rock -> triggers Round 1 Carrot at center!
  const rock2 = world.rocks[1];
  world.terrain.carveCell(rock2.col, rock2.row + 1, true);
  for (let i = 0; i < ROCK_WOBBLE_TICKS + 40; i++) {
    world.tickPlaying(NO_INPUT);
  }
  assert.equal(world.rocksDropped, 2, 'Second rock landed');
  assert.ok(world.bonusVeggie !== null, 'Bonus vegetable spawns after 2nd rock drop');
  assert.equal(world.bonusVeggie.id, 'carrot');

  // Walk Taizo onto center to collect Carrot (+400 pts)
  const beforeVeg = world.score;
  world.player.x = cellToPx(6, 9).x;
  world.tickPlaying(NO_INPUT);
  assert.equal(world.bonusVeggie, null, 'Carrot collected');
  assert.equal(world.score - beforeVeg, 400, 'Round 1 Carrot awards 400 pts');
});

test('2-Player alternating mode preserves independent sessions & starts properly', () => {
  const machine = new GameMachine({ freePlay: true, startingLives: 2 });
  assert.equal(machine.state, GAME_STATE.ATTRACT_TITLE);

  const started = machine.startGame(2);
  assert.equal(started, true);
  assert.equal(machine.numPlayers, 2);
  assert.equal(machine.activePlayerIdx, 0);
  assert.equal(machine.players[0].lives, 2);
  assert.equal(machine.players[1].lives, 2);
});
