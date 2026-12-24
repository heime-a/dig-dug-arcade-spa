import {
  CELL_SIZE,
  DIRT_BOTTOM_ROW,
  ROCK_WOBBLE_TICKS,
  ROCK_FALL_SPEED,
  ROCK_SHATTER_TICKS,
  cellToPx,
} from './constants.js';
import { getRockCrushScore } from './scoring.js';
import { killPlayer } from './player.js';

let nextRockId = 1;

export function createRock(col, row) {
  const pos = cellToPx(col, row);
  return {
    id: nextRockId++,
    col,
    row,
    x: pos.x,
    y: pos.y,
    startY: pos.y,
    state: 'RESTING', // 'RESTING' | 'PROPPED' | 'WOBBLING' | 'FALLING' | 'SHATTERING' | 'GONE'
    timer: 0,
    wobbleOffset: 0,
    crushedEnemyIds: [],
    crushedPlayer: false,
    fallDistance: 0,
  };
}

function isPlayerDirectlyBeneath(rock, player) {
  if (!player.alive) return false;
  const rockCenterX = rock.x + CELL_SIZE / 2;
  const playerCenterX = player.x + CELL_SIZE / 2;
  const dx = Math.abs(rockCenterX - playerCenterX);
  const dy = player.y - rock.y;
  // Directly in the cell below the rock (within ~14px horizontally and 8..22px below)
  return dx <= 12 && dy >= 6 && dy <= CELL_SIZE + 6;
}

function isSupportedByDirt(rock, terrain) {
  // Check the cell directly below the rock's current bottom edge
  const bottomY = rock.y + CELL_SIZE;
  const belowRow = Math.floor(bottomY / CELL_SIZE);
  if (belowRow > DIRT_BOTTOM_ROW) return true;

  // For resting rocks, check if the center of the cell directly below has been dug out
  if (rock.state === 'RESTING' || rock.state === 'PROPPED') {
    const col = Math.round(rock.x / CELL_SIZE);
    return !terrain.isCellDug(col, belowRow);
  }

  // While falling, rock lands when it hits solid dirt after falling at least 1 cell
  const col = Math.round(rock.x / CELL_SIZE);
  if (rock.fallDistance < CELL_SIZE - 2) return false;
  return !terrain.isCellDug(col, belowRow) && (rock.y % CELL_SIZE) < ROCK_FALL_SPEED + 1;
}

/**
 * Updates all rocks: propping rule, wobble warning, falling & crushing enemies/player,
 * shattering, multi-crush scoring, and triggering the 2-rock bonus vegetable.
 */
export function updateRocks(world) {
  const { rocks, terrain, player, enemies } = world;

  for (const rock of rocks) {
    if (rock.state === 'GONE') continue;

    if (rock.state === 'RESTING') {
      if (!isSupportedByDirt(rock, terrain)) {
        if (isPlayerDirectlyBeneath(rock, player)) {
          // Authentic arcade propping rule: rock waits indefinitely while Taizo stands underneath!
          rock.state = 'PROPPED';
        } else {
          rock.state = 'WOBBLING';
          rock.timer = ROCK_WOBBLE_TICKS;
          world.emitEvent('rock_wobble', { id: rock.id });
        }
      }
      continue;
    }

    if (rock.state === 'PROPPED') {
      if (!isPlayerDirectlyBeneath(rock, player)) {
        rock.state = 'WOBBLING';
        rock.timer = ROCK_WOBBLE_TICKS;
        world.emitEvent('rock_wobble', { id: rock.id });
      }
      continue;
    }

    if (rock.state === 'WOBBLING') {
      rock.timer--;
      rock.wobbleOffset = Math.floor(rock.timer / 4) % 2 === 0 ? -1 : 1;
      if (rock.timer <= 0) {
        rock.wobbleOffset = 0;
        rock.state = 'FALLING';
        rock.startY = rock.y;
        rock.fallDistance = 0;
        rock.crushedEnemyIds = [];
        rock.crushedPlayer = false;
        // Clear rock's original cell so tunnels connect cleanly behind it
        terrain.carveCell(Math.round(rock.x / CELL_SIZE), Math.round(rock.y / CELL_SIZE), true);
        world.emitEvent('rock_fall', { id: rock.id });
      }
      continue;
    }

    if (rock.state === 'FALLING') {
      const nextY = rock.y + ROCK_FALL_SPEED;
      const maxY = DIRT_BOTTOM_ROW * CELL_SIZE;

      rock.y = Math.min(maxY, nextY);
      rock.fallDistance = rock.y - rock.startY;
      rock.row = Math.floor((rock.y + CELL_SIZE / 2) / CELL_SIZE);

      // Carve path cleanly as rock falls through tunnels/edges
      terrain.excavateAtPixel(rock.x, rock.y);

      // Catch & pin any enemies overlapping the falling rock
      for (const enemy of enemies) {
        if (!enemy.alive || enemy.state === 'POPPING') continue;
        if (rock.crushedEnemyIds.includes(enemy.id)) {
          // Carry pinned enemy downward with the rock
          enemy.x = rock.x;
          enemy.y = rock.y + 4;
          continue;
        }
        const dx = Math.abs((rock.x + CELL_SIZE / 2) - (enemy.x + CELL_SIZE / 2));
        const dy = Math.abs((rock.y + CELL_SIZE / 2) - (enemy.y + CELL_SIZE / 2));
        if (dx <= 11 && dy <= 11) {
          enemy.state = 'CRUSHED';
          enemy.inflateStage = 0;
          enemy.fireState = 'NONE';
          enemy.fireLength = 0;
          enemy.x = rock.x;
          enemy.y = rock.y + 4;
          rock.crushedEnemyIds.push(enemy.id);

          // If Taizo was pumping this enemy, detach pump
          if (world.pump.latchedEnemyId === enemy.id) {
            world.pump.active = false;
            world.pump.state = 'IDLE';
            world.pump.latchedEnemyId = null;
            world.pump.length = 0;
            player.isPumping = false;
          }
        }
      }

      // Catch & crush player if caught under falling rock
      if (player.alive && !rock.crushedPlayer) {
        const dx = Math.abs((rock.x + CELL_SIZE / 2) - (player.x + CELL_SIZE / 2));
        const dy = Math.abs((rock.y + CELL_SIZE / 2) - (player.y + CELL_SIZE / 2));
        if (dx <= 10 && dy <= 10) {
          rock.crushedPlayer = true;
          killPlayer(world, 'rock', rock.id);
        }
      }
      if (rock.crushedPlayer && player.crushedByRockId === rock.id) {
        player.x = rock.x;
        player.y = rock.y + 4;
      }

      // Check landing on solid dirt or bottom boundary
      const hitBottom = rock.y >= maxY;
      const hitDirt = !hitBottom && isSupportedByDirt(rock, terrain);

      if (hitBottom || hitDirt) {
        rock.y = Math.round(rock.y / CELL_SIZE) * CELL_SIZE;
        rock.row = Math.round(rock.y / CELL_SIZE);
        rock.state = 'SHATTERING';
        rock.timer = ROCK_SHATTER_TICKS;

        // Award crush bonus immediately on landing (even if Taizo was crushed too!)
        const count = rock.crushedEnemyIds.length;
        if (count > 0) {
          const pts = getRockCrushScore(count);
          world.addScore(pts);
          world.addScorePopup(rock.x, rock.y - 4, pts);
          world.emitEvent('rock_crush', { count, points: pts });
        } else {
          world.emitEvent('rock_land', { id: rock.id });
        }

        // Increment dropped rock counter -> spawn Bonus Vegetable on 2nd rock drop
        world.rocksDropped++;
        if (world.rocksDropped === 2) {
          world.spawnBonusVegetable();
        }
      }
      continue;
    }

    if (rock.state === 'SHATTERING') {
      rock.timer--;
      if (rock.timer <= 0) {
        // Remove all enemies crushed by this rock
        for (const eid of rock.crushedEnemyIds) {
          const enemy = enemies.find((e) => e.id === eid);
          if (enemy) {
            enemy.alive = false;
            enemy.state = 'DEAD';
          }
        }
        rock.state = 'GONE';
      }
    }
  }
}
