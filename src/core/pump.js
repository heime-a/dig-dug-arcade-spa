import {
  CELL_SIZE,
  DIR,
  DIR_VEC,
  PUMP_MAX_LENGTH,
  PUMP_EXTEND_SPEED,
  PUMP_HOLD_CADENCE,
  PUMP_TAP_COOLDOWN,
  ENEMY_DEFLATE_TICKS,
  ENEMY_POP_TICKS,
  getStratumForY,
} from './constants.js';
import { getPopScore } from './scoring.js';

export function createPump() {
  return {
    active: false,
    state: 'IDLE', // 'IDLE' | 'EXTENDING' | 'LATCHED' | 'RETRACTING'
    dir: DIR.RIGHT,
    originX: 0,
    originY: 0,
    length: 0,
    latchedEnemyId: null,
    holdTimer: 0,
    tapCooldown: 0,
    retractTimer: 0,
  };
}

/**
 * Finds the first live, non-popping, non-crushed enemy hit by the harpoon tip segment.
 */
function findHitEnemy(world, tipX, tipY) {
  for (const enemy of world.enemies) {
    if (!enemy.alive || enemy.state === 'POPPING' || enemy.state === 'CRUSHED') continue;
    const ex = enemy.x + CELL_SIZE / 2;
    const ey = enemy.y + CELL_SIZE / 2;
    if (Math.abs(tipX - ex) <= 10 && Math.abs(tipY - ey) <= 10) {
      return enemy;
    }
  }
  return null;
}

/**
 * Checks if a rock blocks the harpoon tip.
 */
function isHitRock(world, tipX, tipY) {
  for (const rock of world.rocks) {
    if (rock.state === 'GONE' || rock.state === 'SHATTERING') continue;
    if (
      tipX >= rock.x + 2 &&
      tipX <= rock.x + CELL_SIZE - 2 &&
      tipY >= rock.y + 2 &&
      tipY <= rock.y + CELL_SIZE - 2
    ) {
      return true;
    }
  }
  return false;
}

function inflateEnemy(world, enemy, pumpDir) {
  enemy.inflateStage = Math.min(4, enemy.inflateStage + 1);
  enemy.deflateTimer = ENEMY_DEFLATE_TICKS;
  enemy.state = 'INFLATED';
  enemy.fireState = 'NONE';
  enemy.fireLength = 0;

  world.player.pumpStanceTimer = 10;

  if (enemy.inflateStage >= 4) {
    // Enemy bursts!
    enemy.state = 'POPPING';
    enemy.popTimer = ENEMY_POP_TICKS;
    const stratum = getStratumForY(enemy.y);
    const isHorizontal = pumpDir === DIR.LEFT || pumpDir === DIR.RIGHT;
    const pts = getPopScore(enemy.type, stratum, isHorizontal);

    world.addScore(pts);
    world.addScorePopup(enemy.x, enemy.y, pts);
    world.emitEvent('enemy_pop', {
      type: enemy.type,
      points: pts,
      horizontal: isHorizontal,
      stratum,
    });

    // Release pump immediately after pop
    world.pump.active = false;
    world.pump.state = 'IDLE';
    world.pump.latchedEnemyId = null;
    world.pump.length = 0;
    world.player.isPumping = false;
  } else {
    world.emitEvent('pump_inflate', { stage: enemy.inflateStage });
  }
}

/**
 * Updates Taizo's air pump (harpoon cast, thin-wall piercing, tap vs hold pumping).
 * `pumpPressed` = true on rising edge (button tap), `pumpHeld` = true while button is held.
 */
export function updatePump(world, pumpPressed, pumpHeld) {
  const { player, pump, terrain } = world;
  if (!player.alive) return;

  if (pump.tapCooldown > 0) pump.tapCooldown--;

  // Cast new harpoon if idle and button pressed
  if (pump.state === 'IDLE') {
    player.isPumping = false;
    if (pumpPressed && pump.tapCooldown === 0) {
      pump.active = true;
      pump.state = 'EXTENDING';
      pump.dir = player.facing || DIR.RIGHT;
      pump.originX = player.x + CELL_SIZE / 2;
      pump.originY = player.y + CELL_SIZE / 2;
      pump.length = 8;
      pump.latchedEnemyId = null;
      pump.holdTimer = PUMP_HOLD_CADENCE;
      pump.tapCooldown = PUMP_TAP_COOLDOWN;
      player.isPumping = true;
      player.pumpStanceTimer = 12;
      world.emitEvent('pump_cast', { dir: pump.dir });
    }
    return;
  }

  // Keep pump origin synced with Taizo
  pump.originX = player.x + CELL_SIZE / 2;
  pump.originY = player.y + CELL_SIZE / 2;
  const vec = DIR_VEC[pump.dir];

  if (pump.state === 'EXTENDING') {
    const prevLen = pump.length;
    pump.length = Math.min(PUMP_MAX_LENGTH, pump.length + PUMP_EXTEND_SPEED);

    // Check ray along newly extended segment so fast extension never skips an enemy
    const rayInfo = terrain.measureRayDirtThickness(pump.originX, pump.originY, pump.dir, pump.length);

    for (let d = prevLen; d <= pump.length; d += 4) {
      const tipX = pump.originX + vec.dx * d;
      const tipY = pump.originY + vec.dy * d;

      // Check rock collision
      if (isHitRock(world, tipX, tipY)) {
        pump.length = Math.max(8, d - 2);
        pump.state = 'RETRACTING';
        pump.retractTimer = 6;
        return;
      }

      // Check enemy hit (can pierce thin dirt walls <= 14px!)
      const enemy = findHitEnemy(world, tipX, tipY);
      if (enemy) {
        const allowWallPierce = rayInfo.solidPx <= 14;
        if (rayInfo.firstSolidAt === -1 || d < rayInfo.firstSolidAt || allowWallPierce) {
          pump.length = d;
          pump.state = 'LATCHED';
          pump.latchedEnemyId = enemy.id;
          pump.holdTimer = PUMP_HOLD_CADENCE;
          inflateEnemy(world, enemy, pump.dir);
          return;
        }
      }

      // Stop on thick solid dirt (> 14px or no open tunnel behind it within max range)
      if (terrain.isPixelSolidDirt(tipX, tipY)) {
        const fullRay = terrain.measureRayDirtThickness(pump.originX, pump.originY, pump.dir, PUMP_MAX_LENGTH);
        const canPierceWall = fullRay.exitedWallAt !== undefined && fullRay.solidPx <= 14;
        if (!canPierceWall) {
          pump.length = Math.max(8, d);
          pump.state = 'RETRACTING';
          pump.retractTimer = 6;
          return;
        }
      }
    }

    if (pump.length >= PUMP_MAX_LENGTH) {
      pump.state = 'RETRACTING';
      pump.retractTimer = 6;
    }
    return;
  }

  if (pump.state === 'LATCHED') {
    const enemy = world.enemies.find((e) => e.id === pump.latchedEnemyId);
    if (!enemy || !enemy.alive || enemy.state === 'POPPING' || enemy.state === 'CRUSHED') {
      pump.active = false;
      pump.state = 'IDLE';
      pump.latchedEnemyId = null;
      pump.length = 0;
      player.isPumping = false;
      return;
    }

    // Update tether visual length to enemy center
    const ex = enemy.x + CELL_SIZE / 2;
    const ey = enemy.y + CELL_SIZE / 2;
    pump.length = Math.max(10, Math.hypot(ex - pump.originX, ey - pump.originY));

    // Rapid tapping pumps faster than holding!
    if (pumpPressed && pump.tapCooldown === 0) {
      pump.tapCooldown = PUMP_TAP_COOLDOWN;
      pump.holdTimer = PUMP_HOLD_CADENCE;
      inflateEnemy(world, enemy, pump.dir);
    } else if (pumpHeld) {
      pump.holdTimer--;
      if (pump.holdTimer <= 0) {
        pump.holdTimer = PUMP_HOLD_CADENCE;
        inflateEnemy(world, enemy, pump.dir);
      }
    } else {
      // Neither tapped nor held: stay tethered briefly until player moves or enemy deflates completely
      if (enemy.inflateStage === 0) {
        pump.active = false;
        pump.state = 'IDLE';
        pump.latchedEnemyId = null;
        pump.length = 0;
        player.isPumping = false;
      }
    }
    return;
  }

  if (pump.state === 'RETRACTING') {
    pump.retractTimer--;
    pump.length = Math.max(0, pump.length - PUMP_EXTEND_SPEED * 1.5);
    if (pump.retractTimer <= 0 || pump.length <= 0) {
      pump.active = false;
      pump.state = 'IDLE';
      pump.length = 0;
      player.isPumping = false;
    }
  }
}
