import {
  CELL_SIZE,
  GRID_COLS,
  SKY_ROW,
  DIRT_TOP_ROW,
  DIRT_BOTTOM_ROW,
  DIR,
  DIR_VEC,
  OPPOSITE_DIR,
  ENEMY_DEFLATE_TICKS,
  cellToPx,
  pxToCell,
} from './constants.js';
import { killPlayer } from './player.js';

let nextEnemyId = 1;

function parseDir(str) {
  if (str === 'up') return DIR.UP;
  if (str === 'down') return DIR.DOWN;
  if (str === 'left') return DIR.LEFT;
  return DIR.RIGHT;
}

export function createEnemy(spec, index, roundParams) {
  const pos = cellToPx(spec.col, spec.row);
  const startDir = parseDir(spec.dir);
  const horiz = startDir === DIR.LEFT ? DIR.LEFT : DIR.RIGHT;
  return {
    id: nextEnemyId++,
    type: spec.type, // 'pooka' | 'fygar'
    x: pos.x,
    y: pos.y,
    dir: startDir,
    horizFacing: horiz,
    alive: true,
    state: 'NORMAL', // 'NORMAL' | 'GHOST' | 'INFLATED' | 'POPPING' | 'CRUSHED' | 'FLEE' | 'DEAD'
    inflateStage: 0,
    deflateTimer: 0,
    popTimer: 0,
    // Stagger ghost timers so all enemies don't ghost simultaneously
    ghostTimer: Math.round(roundParams.baseGhostTicks * (0.45 + (index % 4) * 0.25)),
    ghostMinTicks: 0,
    // Fygar fire breath state machine
    fireState: 'NONE', // 'NONE' | 'CHARGE' | 'BREATH'
    fireTimer: 0,
    fireCooldown: Math.round(roundParams.fireCooldownTicks * (0.5 + (index % 3) * 0.3)),
    fireDir: horiz,
    fireLength: 0,
    // Animation
    animFrame: 0,
    animTick: 0,
    // Flee flag
    escaped: false,
  };
}

/**
 * Checks whether a wobbling or falling rock threatens (col, row) from above.
 */
function isThreatenedByRock(world, col, row) {
  for (const rock of world.rocks) {
    if (rock.state !== 'WOBBLING' && rock.state !== 'FALLING') continue;
    const rockCol = Math.round(rock.x / CELL_SIZE);
    const rockRow = Math.floor(rock.y / CELL_SIZE);
    if (rockCol === col && rockRow <= row && row - rockRow <= 6) {
      return true;
    }
  }
  return false;
}

/**
 * Checks if a resting/wobbling rock occupies (col, row).
 */
function isRockAtCell(world, col, row) {
  for (const rock of world.rocks) {
    if (rock.state === 'RESTING' || rock.state === 'PROPPED' || rock.state === 'WOBBLING') {
      if (Math.round(rock.x / CELL_SIZE) === col && Math.round(rock.y / CELL_SIZE) === row) {
        return true;
      }
    }
  }
  return false;
}

function chooseTunnelDirection(world, enemy, targetCol, targetRow) {
  const { terrain } = world;
  const { col, row } = pxToCell(enemy.x, enemy.y);
  const opposite = OPPOSITE_DIR[enemy.dir];

  // Gather valid tunnel exits (excluding resting rocks)
  const validDirs = [];
  for (const dir of [DIR.UP, DIR.LEFT, DIR.DOWN, DIR.RIGHT]) {
    if (!terrain.canTraverseTunnel(col, row, dir)) continue;
    const v = DIR_VEC[dir];
    if (isRockAtCell(world, col + v.dx, row + v.dy)) continue;
    validDirs.push(dir);
  }

  if (validDirs.length === 0) return DIR.NONE;
  if (validDirs.length === 1) return validDirs[0];

  // Rock avoidance: if under a wobbling/falling rock, prioritize horizontal escape!
  if (isThreatenedByRock(world, col, row)) {
    const sideExits = validDirs.filter((d) => d === DIR.LEFT || d === DIR.RIGHT);
    if (sideExits.length > 0) {
      // Pick side exit moving away or toward player
      sideExits.sort((a, b) => {
        const va = DIR_VEC[a];
        const vb = DIR_VEC[b];
        const da = Math.abs(col + va.dx - targetCol);
        const db = Math.abs(col + vb.dx - targetCol);
        return da - db;
      });
      return sideExits[0];
    }
  }

  // Filter out 180-degree reversal unless no other choice
  const forwardDirs = validDirs.filter((d) => d !== opposite);
  const candidates = forwardDirs.length > 0 ? forwardDirs : validDirs;

  // Try exact BFS shortest path through open tunnels
  const bfs = terrain.findNextTunnelDirection(col, row, targetCol, targetRow, opposite);
  if (bfs && bfs.dir !== DIR.NONE && candidates.includes(bfs.dir)) {
    return bfs.dir;
  }

  // Fallback: Manhattan greedy toward target (for disconnected pockets)
  let bestDir = candidates[0];
  let bestDist = Infinity;
  for (const dir of candidates) {
    const v = DIR_VEC[dir];
    const nc = col + v.dx;
    const nr = row + v.dy;
    const dist = Math.abs(nc - targetCol) + Math.abs(nr - targetRow);
    if (dist < bestDist) {
      bestDist = dist;
      bestDir = dir;
    }
  }
  return bestDir;
}

function updateFygarFire(world, enemy) {
  const { player, terrain } = world;
  if (enemy.type !== 'fygar') return false;

  if (enemy.fireState === 'CHARGE') {
    enemy.fireTimer--;
    if (enemy.fireTimer <= 0) {
      enemy.fireState = 'BREATH';
      enemy.fireTimer = 26;
      enemy.fireLength = 16;
      world.emitEvent('fygar_fire', { id: enemy.id });
    }
    return true;
  }

  if (enemy.fireState === 'BREATH') {
    enemy.fireTimer--;
    // 3-stage flame extension: 16 -> 32 -> 48 px, then hold, then clear
    if (enemy.fireTimer > 20) enemy.fireLength = 16;
    else if (enemy.fireTimer > 14) enemy.fireLength = 32;
    else if (enemy.fireTimer > 4) enemy.fireLength = 48;
    else enemy.fireLength = 24;

    // Limit flame by thick dirt walls (passes through thin dirt wall <= 14px!)
    const originX = enemy.x + (enemy.fireDir === DIR.RIGHT ? CELL_SIZE : 0);
    const originY = enemy.y + CELL_SIZE / 2;
    const ray = terrain.measureRayDirtThickness(originX, originY, enemy.fireDir, enemy.fireLength);
    let actualLength = enemy.fireLength;
    if (ray.hitEdge) {
      actualLength = Math.min(actualLength, ray.blockedAt);
    } else if (ray.firstSolidAt !== -1 && (ray.exitedWallAt === undefined || ray.solidPx > 14)) {
      actualLength = Math.min(actualLength, Math.max(8, ray.firstSolidAt));
    }
    enemy.fireLength = actualLength;

    // Check flame hit on Taizo
    if (player.alive && actualLength > 4) {
      const fx1 = enemy.fireDir === DIR.RIGHT ? originX : originX - actualLength;
      const fx2 = enemy.fireDir === DIR.RIGHT ? originX + actualLength : originX;
      const fy1 = enemy.y + 3;
      const fy2 = enemy.y + CELL_SIZE - 3;

      const px1 = player.x + 3;
      const px2 = player.x + CELL_SIZE - 3;
      const py1 = player.y + 3;
      const py2 = player.y + CELL_SIZE - 3;

      if (px1 <= fx2 && px2 >= fx1 && py1 <= fy2 && py2 >= fy1) {
        killPlayer(world, 'fire');
      }
    }

    if (enemy.fireTimer <= 0) {
      enemy.fireState = 'NONE';
      enemy.fireLength = 0;
      enemy.fireCooldown = world.roundParams.fireCooldownTicks;
    }
    return true;
  }

  // Trigger check when in NORMAL mode
  if (enemy.fireCooldown > 0) {
    enemy.fireCooldown--;
    return false;
  }

  if (enemy.state === 'NORMAL' && player.alive) {
    // Only breathe fire horizontally when aligned near grid row
    const alignedY = Math.abs((enemy.y % CELL_SIZE)) < 2;
    const rowDiff = Math.abs(player.y - enemy.y);
    const colDiff = Math.abs(player.x - enemy.x);
    if (alignedY && rowDiff <= 18 && colDiff <= CELL_SIZE * 4.5) {
      enemy.fireDir = player.x >= enemy.x ? DIR.RIGHT : DIR.LEFT;
      enemy.horizFacing = enemy.fireDir;
      // Don't breathe straight into an impassable thick wall if nothing behind it
      const originX = enemy.x + (enemy.fireDir === DIR.RIGHT ? CELL_SIZE : 0);
      const originY = enemy.y + CELL_SIZE / 2;
      const ray = terrain.measureRayDirtThickness(originX, originY, enemy.fireDir, 44);
      const blockedHard = ray.firstSolidAt !== -1 && ray.firstSolidAt <= 8 && (ray.exitedWallAt === undefined || ray.solidPx > 14);
      if (!blockedHard) {
        enemy.fireState = 'CHARGE';
        enemy.fireTimer = 28;
        enemy.fireLength = 0;
        return true;
      }
    }
  }

  return false;
}

/**
 * Updates all Pookas and Fygars: inflation/deflation, pop timers, tunnel chase,
 * ghosting through solid dirt, Fygar fire breath, hurry-up speedups, and last-enemy flee.
 */
export function updateEnemies(world) {
  const { enemies, player, terrain, roundParams } = world;
  const hurryMult = world.hurryUp ? 1.24 : 1.0;

  // Check if only 1 live enemy remains -> trigger arcade flee mode!
  const activeEnemies = enemies.filter((e) => e.alive && e.state !== 'POPPING' && e.state !== 'CRUSHED');
  if (!world.lastEnemyFleeing && activeEnemies.length === 1 && world.initialEnemyCount > 1) {
    world.lastEnemyFleeing = true;
    world.hurryUp = true;
    world.emitEvent('hurry_up', { reason: 'last_enemy' });
  }

  for (const enemy of enemies) {
    if (!enemy.alive) continue;

    // Popping burst countdown
    if (enemy.state === 'POPPING') {
      enemy.popTimer--;
      if (enemy.popTimer <= 0) {
        enemy.alive = false;
        enemy.state = 'DEAD';
      }
      continue;
    }

    // Carried/crushed by rock (controlled by rocks.js)
    if (enemy.state === 'CRUSHED') {
      continue;
    }

    // Inflated enemies are immobilized & harmless, slowly deflating when not pumped
    if (enemy.state === 'INFLATED') {
      enemy.deflateTimer--;
      if (enemy.deflateTimer <= 0) {
        enemy.inflateStage--;
        world.emitEvent('enemy_deflate', { stage: enemy.inflateStage });
        if (enemy.inflateStage <= 0) {
          enemy.inflateStage = 0;
          enemy.state = 'NORMAL';
        } else {
          enemy.deflateTimer = ENEMY_DEFLATE_TICKS;
        }
      }
      continue;
    }

    // Fygar fire charge/breath pauses movement
    if (updateFygarFire(world, enemy)) {
      enemy.animTick++;
      if (enemy.animTick >= 5) {
        enemy.animTick = 0;
        enemy.animFrame = (enemy.animFrame + 1) & 1;
      }
      continue;
    }

    // Animate walk / ghost eyes
    enemy.animTick++;
    if (enemy.animTick >= 7) {
      enemy.animTick = 0;
      enemy.animFrame = (enemy.animFrame + 1) & 1;
    }

    // Determine target: top-left surface exit if last enemy fleeing, else Taizo
    const fleeing = world.lastEnemyFleeing && activeEnemies.length === 1;
    const targetCol = fleeing ? 0 : pxToCell(player.x, player.y).col;
    const targetRow = fleeing ? SKY_ROW : pxToCell(player.x, player.y).row;
    const targetPxX = fleeing ? -CELL_SIZE : player.x;
    const targetPxY = fleeing ? SKY_ROW * CELL_SIZE : player.y;

    // Ghosting movement (floating eyes gliding smoothly through solid dirt)
    if (enemy.state === 'GHOST') {
      const gSpeed = roundParams.ghostSpeed * hurryMult * (fleeing ? 1.15 : 1.0);
      const dx = targetPxX - enemy.x;
      const dy = targetPxY - enemy.y;
      const dist = Math.hypot(dx, dy) || 1;
      enemy.x += (dx / dist) * gSpeed;
      enemy.y += (dy / dist) * gSpeed;
      if (Math.abs(dx) > 1) {
        enemy.horizFacing = dx >= 0 ? DIR.RIGHT : DIR.LEFT;
      }

      // Clamp within playable area (allow fleeing enemy to exit off left of sky row)
      enemy.y = Math.max(SKY_ROW * CELL_SIZE, Math.min(DIRT_BOTTOM_ROW * CELL_SIZE, enemy.y));
      if (!fleeing) {
        enemy.x = Math.max(0, Math.min((GRID_COLS - 1) * CELL_SIZE, enemy.x));
      }

      if (enemy.ghostMinTicks > 0) {
        enemy.ghostMinTicks--;
      } else {
        // Re-materialize as soon as ghost reaches the center of an open tunnel cell (or sky lane)
        const cell = pxToCell(enemy.x, enemy.y);
        const cx = cell.col * CELL_SIZE;
        const cy = cell.row * CELL_SIZE;
        if (
          terrain.isCellDug(cell.col, cell.row) &&
          !isRockAtCell(world, cell.col, cell.row) &&
          Math.abs(enemy.x - cx) <= 2.5 &&
          Math.abs(enemy.y - cy) <= 2.5
        ) {
          enemy.x = cx;
          enemy.y = cy;
          enemy.state = 'NORMAL';
          enemy.ghostTimer = Math.round(roundParams.baseGhostTicks * (world.hurryUp ? 0.65 : 1.0));
          enemy.dir = chooseTunnelDirection(world, enemy, targetCol, targetRow) || enemy.horizFacing;
        }
      }
    } else {
      // NORMAL tunnel navigation
      const baseSpeed = enemy.type === 'pooka' ? roundParams.pookaSpeed : roundParams.fygarSpeed;
      const speed = baseSpeed * hurryMult * (fleeing ? 1.12 : 1.0);

      // If fleeing on surface row 1, run straight off the left edge!
      if (fleeing && Math.abs(enemy.y - SKY_ROW * CELL_SIZE) <= 2) {
        enemy.y = SKY_ROW * CELL_SIZE;
        enemy.dir = DIR.LEFT;
        enemy.horizFacing = DIR.LEFT;
        enemy.x -= speed;
        if (enemy.x <= -CELL_SIZE) {
          enemy.alive = false;
          enemy.escaped = true;
          enemy.state = 'DEAD';
          world.emitEvent('enemy_escaped', { id: enemy.id });
        }
        continue;
      }

      // Check if aligned on 16px grid intersection to choose/validate direction
      const remX = ((enemy.x % CELL_SIZE) + CELL_SIZE) % CELL_SIZE;
      const remY = ((enemy.y % CELL_SIZE) + CELL_SIZE) % CELL_SIZE;
      const nearGridX = remX <= speed + 0.5 || remX >= CELL_SIZE - (speed + 0.5);
      const nearGridY = remY <= speed + 0.5 || remY >= CELL_SIZE - (speed + 0.5);

      if (nearGridX && nearGridY) {
        const snappedX = Math.round(enemy.x / CELL_SIZE) * CELL_SIZE;
        const snappedY = Math.round(enemy.y / CELL_SIZE) * CELL_SIZE;
        const col = Math.round(snappedX / CELL_SIZE);
        const row = Math.round(snappedY / CELL_SIZE);

        // Snap cleanly when crossing intersection
        const vCur = DIR_VEC[enemy.dir];
        const crossing =
          enemy.dir === DIR.NONE ||
          (vCur.dx !== 0 && Math.abs(enemy.x - snappedX) <= speed + 0.5) ||
          (vCur.dy !== 0 && Math.abs(enemy.y - snappedY) <= speed + 0.5);

        if (crossing) {
          enemy.x = snappedX;
          enemy.y = snappedY;

          // Ghost timer countdown (ticks faster if disconnected from target or fleeing)
          const bfs = terrain.findNextTunnelDirection(col, row, targetCol, targetRow);
          const disconnected = bfs === null;
          enemy.ghostTimer -= disconnected ? 3 : (player.isMoving ? 1 : 2);
          if (fleeing && disconnected) enemy.ghostTimer -= 4;

          if (enemy.ghostTimer <= 0 && (disconnected || row !== targetRow || Math.abs(col - targetCol) > 2)) {
            enemy.state = 'GHOST';
            enemy.ghostMinTicks = 28; // Ensure ghost leaves current cell before checking landing
            continue;
          }

          const nextDir = chooseTunnelDirection(world, enemy, targetCol, targetRow);
          if (nextDir !== DIR.NONE) {
            enemy.dir = nextDir;
            if (nextDir === DIR.LEFT || nextDir === DIR.RIGHT) {
              enemy.horizFacing = nextDir;
            }
          }
        }
      }

      // Advance along current tunnel direction
      const vec = DIR_VEC[enemy.dir];
      const nextX = enemy.x + vec.dx * speed;
      const nextY = enemy.y + vec.dy * speed;

      // Keep inside playfield bounds
      if (
        nextX >= 0 &&
        nextX <= (GRID_COLS - 1) * CELL_SIZE &&
        nextY >= SKY_ROW * CELL_SIZE &&
        nextY <= DIRT_BOTTOM_ROW * CELL_SIZE
      ) {
        enemy.x = nextX;
        enemy.y = nextY;
      } else {
        enemy.dir = OPPOSITE_DIR[enemy.dir];
      }
    }

    // Contact lethality check (NORMAL and GHOST are both lethal; INFLATED/POPPING/CRUSHED are safe!)
    if (player.alive && (enemy.state === 'NORMAL' || enemy.state === 'GHOST')) {
      const dx = Math.abs((enemy.x + CELL_SIZE / 2) - (player.x + CELL_SIZE / 2));
      const dy = Math.abs((enemy.y + CELL_SIZE / 2) - (player.y + CELL_SIZE / 2));
      if (dx <= 10 && dy <= 10) {
        killPlayer(world, 'enemy');
      }
    }
  }
}
