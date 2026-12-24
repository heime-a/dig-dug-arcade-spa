import {
  CELL_SIZE,
  GRID_COLS,
  SKY_ROW,
  DIRT_TOP_ROW,
  DIRT_BOTTOM_ROW,
  START_COL,
  START_ROW,
  DIR,
  DIR_VEC,
  PLAYER_SPEED_TUNNEL,
  PLAYER_SPEED_DIG,
  CORNER_WINDOW,
  cellToPx,
} from './constants.js';
import { DIRT_CELL_SCORE } from '../data/tables.js';

export function createPlayer() {
  const pos = cellToPx(START_COL, START_ROW);
  return {
    x: pos.x,
    y: pos.y,
    dir: DIR.RIGHT,
    facing: DIR.RIGHT, // Last non-NONE horizontal/vertical facing
    horizFacing: DIR.RIGHT, // For sprite flip when moving vertically
    isMoving: false,
    isDigging: false,
    isPumping: false,
    alive: true,
    crushedByRockId: null,
    deathTimer: 0,
    deathCause: null, // 'enemy' | 'fire' | 'rock'
    animFrame: 0,
    animTick: 0,
    pumpStanceTimer: 0,
    // Round 1 walk-in intro state
    introPhase: 'none', // 'walk_surface' | 'dig_down' | 'turn_right' | 'none'
  };
}

export function resetPlayerToCenter(player) {
  const pos = cellToPx(START_COL, START_ROW);
  player.x = pos.x;
  player.y = pos.y;
  player.dir = DIR.RIGHT;
  player.facing = DIR.RIGHT;
  player.horizFacing = DIR.RIGHT;
  player.isMoving = false;
  player.isDigging = false;
  player.isPumping = false;
  player.alive = true;
  player.crushedByRockId = null;
  player.deathTimer = 0;
  player.deathCause = null;
  player.animFrame = 0;
  player.animTick = 0;
  player.pumpStanceTimer = 0;
  player.introPhase = 'none';
}

export function setupRound1WalkIn(player) {
  resetPlayerToCenter(player);
  // Start at top-right surface lane (col 13, row 1) facing left
  player.x = (GRID_COLS - 1) * CELL_SIZE;
  player.y = SKY_ROW * CELL_SIZE;
  player.dir = DIR.LEFT;
  player.facing = DIR.LEFT;
  player.horizFacing = DIR.LEFT;
  player.introPhase = 'walk_surface';
}

/**
 * Advances Round 1 arcade walk-in animation:
 * Taizo walks left across the blue sky to col 6, digs straight down to row 9,
 * then turns right in the center chamber.
 * Returns true when intro completes.
 */
export function updateRound1WalkIn(player, terrain) {
  const targetX = START_COL * CELL_SIZE;
  const targetY = START_ROW * CELL_SIZE;

  player.isMoving = true;
  player.animTick++;
  if (player.animTick >= 6) {
    player.animTick = 0;
    player.animFrame = (player.animFrame + 1) & 1;
  }

  if (player.introPhase === 'walk_surface') {
    player.dir = DIR.LEFT;
    player.facing = DIR.LEFT;
    player.horizFacing = DIR.LEFT;
    player.isDigging = false;
    player.x -= 1.5;
    if (player.x <= targetX) {
      player.x = targetX;
      player.introPhase = 'dig_down';
    }
    return false;
  }

  if (player.introPhase === 'dig_down') {
    player.dir = DIR.DOWN;
    player.facing = DIR.DOWN;
    player.isDigging = true;
    player.y += 1.6;
    terrain.excavateAtPixel(player.x, player.y, DIR.DOWN);
    if (player.y >= targetY) {
      player.y = targetY;
      // Ensure center 3-cell chamber is cleanly opened
      terrain.carveCell(START_COL - 1, START_ROW, true);
      terrain.carveCell(START_COL, START_ROW, true);
      terrain.carveCell(START_COL + 1, START_ROW, true);
      player.dir = DIR.RIGHT;
      player.facing = DIR.RIGHT;
      player.horizFacing = DIR.RIGHT;
      player.isMoving = false;
      player.isDigging = false;
      player.introPhase = 'none';
      return true;
    }
    return false;
  }

  return true;
}

function isBlockedByRestingRock(nextX, nextY, rocks) {
  const px1 = nextX + 2;
  const py1 = nextY + 2;
  const px2 = nextX + CELL_SIZE - 3;
  const py2 = nextY + CELL_SIZE - 3;

  for (const rock of rocks) {
    if (rock.state !== 'RESTING' && rock.state !== 'PROPPED' && rock.state !== 'WOBBLING') continue;
    const rx1 = rock.x + 2;
    const ry1 = rock.y + 2;
    const rx2 = rock.x + CELL_SIZE - 3;
    const ry2 = rock.y + CELL_SIZE - 3;
    if (px1 <= rx2 && px2 >= rx1 && py1 <= ry2 && py2 >= ry1) {
      return true;
    }
  }
  return false;
}

/**
 * Updates Taizo's movement with arcade 16px centerline alignment, forgiving cornering,
 * rock blocking, and smooth sub-cell dirt excavation.
 */
export function updatePlayer(world, inputDir) {
  const { player, terrain, rocks } = world;
  if (!player.alive) {
    player.isMoving = false;
    player.isDigging = false;
    return;
  }

  if (player.pumpStanceTimer > 0) {
    player.pumpStanceTimer--;
  }

  // If pump is actively casting or locked and player didn't press a movement key, hold position
  if (inputDir === DIR.NONE) {
    player.isMoving = false;
    player.isDigging = false;
    return;
  }

  // Moving breaks an active pump tether (classic arcade cancel!)
  if (world.pump.active && world.pump.state !== 'IDLE') {
    world.pump.active = false;
    world.pump.state = 'IDLE';
    world.pump.latchedEnemyId = null;
    world.pump.length = 0;
    player.isPumping = false;
  }

  // Determine whether desired direction is horizontal or vertical
  const wantHoriz = inputDir === DIR.LEFT || inputDir === DIR.RIGHT;
  const wantVert = inputDir === DIR.UP || inputDir === DIR.DOWN;

  const remX = ((player.x % CELL_SIZE) + CELL_SIZE) % CELL_SIZE;
  const remY = ((player.y % CELL_SIZE) + CELL_SIZE) % CELL_SIZE;
  const offX = remX > CELL_SIZE / 2 ? remX - CELL_SIZE : remX; // signed offset from nearest col line
  const offY = remY > CELL_SIZE / 2 ? remY - CELL_SIZE : remY; // signed offset from nearest row line

  // Check if player is currently moving through solid dirt ahead to pick dig vs tunnel speed
  const lookVec = DIR_VEC[inputDir];
  const probeX = player.x + CELL_SIZE / 2 + lookVec.dx * 7;
  const probeY = player.y + CELL_SIZE / 2 + lookVec.dy * 7;
  const diggingAhead = terrain.isPixelSolidDirt(probeX, probeY);
  const speed = diggingAhead ? PLAYER_SPEED_DIG : PLAYER_SPEED_TUNNEL;

  let moveDir = inputDir;
  let nextX = player.x;
  let nextY = player.y;

  if (wantHoriz) {
    if (Math.abs(offY) <= 0.6) {
      // Aligned to horizontal corridor centerline
      nextY = Math.round(player.y / CELL_SIZE) * CELL_SIZE;
      nextX = player.x + lookVec.dx * speed;
    } else if (Math.abs(offY) <= CORNER_WINDOW) {
      // Forgiving cornering: glide smoothly onto the nearest row line first
      const step = Math.min(speed, Math.abs(offY));
      nextY = player.y - Math.sign(offY) * step;
      moveDir = offY > 0 ? DIR.UP : DIR.DOWN;
    } else {
      // Keep moving toward nearest centerline along current vertical axis
      const fallbackDir = player.dir === DIR.UP || player.dir === DIR.DOWN
        ? player.dir
        : (offY > 0 ? DIR.UP : DIR.DOWN);
      moveDir = fallbackDir;
      nextY = player.y + DIR_VEC[fallbackDir].dy * speed;
    }
  } else if (wantVert) {
    if (Math.abs(offX) <= 0.6) {
      nextX = Math.round(player.x / CELL_SIZE) * CELL_SIZE;
      nextY = player.y + lookVec.dy * speed;
    } else if (Math.abs(offX) <= CORNER_WINDOW) {
      const step = Math.min(speed, Math.abs(offX));
      nextX = player.x - Math.sign(offX) * step;
      moveDir = offX > 0 ? DIR.LEFT : DIR.RIGHT;
    } else {
      const fallbackDir = player.dir === DIR.LEFT || player.dir === DIR.RIGHT
        ? player.dir
        : (offX > 0 ? DIR.LEFT : DIR.RIGHT);
      moveDir = fallbackDir;
      nextX = player.x + DIR_VEC[fallbackDir].dx * speed;
    }
  }

  // Clamp to playfield bounds (cannot enter top HUD row 0 or bottom HUD row 17)
  // Note: On surface row 1, Taizo can walk horizontally in arcade Dig Dug!
  const minX = 0;
  const maxX = (GRID_COLS - 1) * CELL_SIZE;
  const minY = SKY_ROW * CELL_SIZE;
  const maxY = DIRT_BOTTOM_ROW * CELL_SIZE;

  nextX = Math.max(minX, Math.min(maxX, nextX));
  nextY = Math.max(minY, Math.min(maxY, nextY));

  // Prevent walking up into sky outside excavated columns (wait: Taizo CAN dig right up to the sky!)
  // Prevent overlapping resting/wobbling rocks
  if (isBlockedByRestingRock(nextX, nextY, rocks)) {
    // Still allow turning face toward the rock (so player can aim pump around it)
    player.facing = inputDir;
    if (inputDir === DIR.LEFT || inputDir === DIR.RIGHT) {
      player.horizFacing = inputDir;
    }
    player.isMoving = false;
    player.isDigging = false;
    return;
  }

  const movedDist = Math.abs(nextX - player.x) + Math.abs(nextY - player.y);
  player.x = nextX;
  player.y = nextY;
  player.dir = moveDir;
  player.facing = inputDir;
  if (inputDir === DIR.LEFT || inputDir === DIR.RIGHT) {
    player.horizFacing = inputDir;
  }

  if (movedDist > 0.01) {
    player.isMoving = true;
    const { newlyDugCells, dugAnySubcell } = terrain.excavateAtPixel(player.x, player.y, moveDir);
    player.isDigging = dugAnySubcell || diggingAhead;

    if (newlyDugCells > 0) {
      world.addScore(newlyDugCells * DIRT_CELL_SCORE);
    }

    player.animTick++;
    const frameDiv = player.isDigging ? 5 : 6;
    if (player.animTick >= frameDiv) {
      player.animTick = 0;
      player.animFrame = (player.animFrame + 1) & 1;
    }
  } else {
    player.isMoving = false;
    player.isDigging = false;
  }
}

export function killPlayer(world, cause, rockId = null) {
  const { player } = world;
  if (!player.alive) return;
  player.alive = false;
  player.isMoving = false;
  player.isDigging = false;
  player.isPumping = false;
  player.deathCause = cause;
  player.crushedByRockId = rockId;
  player.deathTimer = 0;

  world.pump.active = false;
  world.pump.state = 'IDLE';
  world.pump.latchedEnemyId = null;
  world.pump.length = 0;

  world.emitEvent('player_die', { cause });
}
