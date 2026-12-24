import {
  CELL_SIZE,
  START_COL,
  START_ROW,
  VEGGIE_DURATION_TICKS,
  cellToPx,
} from './constants.js';
import { getStageLayout } from '../data/stages.js';
import { getBonusVegetableForRound, getRoundParams } from '../data/tables.js';
import { computeNextBonusThreshold } from './scoring.js';
import { Terrain } from './terrain.js';
import { createPlayer, resetPlayerToCenter, setupRound1WalkIn, updatePlayer, updateRound1WalkIn } from './player.js';
import { createPump, updatePump } from './pump.js';
import { createRock, updateRocks } from './rocks.js';
import { createEnemy, updateEnemies } from './enemies.js';

export class PlayerWorld {
  constructor(playerIndex, dips, onScoreChange) {
    this.playerIndex = playerIndex; // 0 = 1UP, 1 = 2UP
    this.dips = dips;
    this.onScoreChange = onScoreChange;

    this.score = 0;
    this.lives = dips.startingLives;
    this.round = 1;
    this.nextBonusScore = computeNextBonusThreshold(0, dips.bonusLifePreset);

    this.terrain = new Terrain();
    this.player = createPlayer();
    this.pump = createPump();
    this.rocks = [];
    this.enemies = [];
    this.initialEnemyCount = 0;

    this.paletteIndex = 0;
    this.rocksDropped = 0;
    this.bonusVeggie = null; // { id, name, points, x, y, timer }
    this.scorePopups = [];   // [{ x, y, text, color, timer }]

    this.roundTimer = 0;
    this.hurryUp = false;
    this.lastEnemyFleeing = false;
    this.roundParams = getRoundParams(1, dips.difficulty);

    this.events = [];
  }

  emitEvent(type, data = {}) {
    this.events.push({ type, ...data });
  }

  consumeEvents() {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  addScore(points) {
    if (points <= 0) return;
    this.score = (this.score + points) % 1000000; // Authentic arcade 6-digit score rollover

    // Check extra life award
    if (this.score >= this.nextBonusScore) {
      this.lives = Math.min(9, this.lives + 1);
      this.nextBonusScore = computeNextBonusThreshold(this.nextBonusScore, this.dips.bonusLifePreset);
      this.emitEvent('extra_life', { playerIndex: this.playerIndex });
    }

    if (this.onScoreChange) {
      this.onScoreChange(this.playerIndex, this.score);
    }
  }

  addScorePopup(x, y, points, color = '#ffffff') {
    this.scorePopups.push({
      x: Math.max(4, Math.min(200, Math.round(x))),
      y: Math.max(24, Math.min(264, Math.round(y))),
      text: String(points),
      color,
      timer: 58,
    });
  }

  loadRound(roundNumber, isFirstIntro = false) {
    this.round = roundNumber;
    const layout = getStageLayout(roundNumber, this.dips.round256Bug);
    this.paletteIndex = layout.paletteIndex;
    this.roundParams = getRoundParams(roundNumber, this.dips.difficulty);

    // On Round 1 walk-in intro, don't pre-carve the vertical shaft so Taizo digs it live!
    this.terrain.loadStageTunnels(layout.tunnels, !isFirstIntro);
    this.rocks = layout.rocks.map((r) => createRock(r.col, r.row));
    this.enemies = layout.enemies.map((e, idx) => createEnemy(e, idx, this.roundParams));
    this.initialEnemyCount = this.enemies.length;

    this.pump = createPump();
    this.rocksDropped = 0;
    this.bonusVeggie = null;
    this.scorePopups = [];
    this.roundTimer = 0;
    this.hurryUp = false;
    this.lastEnemyFleeing = false;

    if (isFirstIntro) {
      setupRound1WalkIn(this.player);
    } else {
      resetPlayerToCenter(this.player);
    }
  }

  /**
   * Respawns Taizo in the center chamber after losing a life:
   * preserves all dug tunnels, remaining rocks, and remaining enemies (resetting enemy states
   * safely back into tunnels/pockets away from center so no instant spawn-kill occurs).
   */
  respawnAfterDeath() {
    resetPlayerToCenter(this.player);
    this.pump = createPump();
    this.bonusVeggie = null;
    this.terrain.carveCell(START_COL, START_ROW, true);

    // Remove dead/shattered rocks, keep resting ones
    for (const rock of this.rocks) {
      if (rock.state === 'FALLING' || rock.state === 'SHATTERING' || rock.state === 'WOBBLING') {
        rock.state = 'GONE';
      }
    }

    // Reposition surviving enemies safely away from center chamber if too close
    const centerPx = cellToPx(START_COL, START_ROW);
    for (const enemy of this.enemies) {
      if (!enemy.alive || enemy.state === 'CRUSHED' || enemy.state === 'POPPING') {
        enemy.alive = false;
        enemy.state = 'DEAD';
        continue;
      }
      enemy.state = 'NORMAL';
      enemy.inflateStage = 0;
      enemy.deflateTimer = 0;
      enemy.fireState = 'NONE';
      enemy.fireLength = 0;
      enemy.fireCooldown = Math.round(this.roundParams.fireCooldownTicks * 0.8);
      enemy.ghostTimer = Math.round(this.roundParams.baseGhostTicks * 0.75);

      const dist = Math.hypot(enemy.x - centerPx.x, enemy.y - centerPx.y);
      if (dist < CELL_SIZE * 2.6) {
        // Push enemy toward nearest outer dug cell or corner pocket
        const targetCol = enemy.x < centerPx.x ? 2 : 11;
        const targetRow = enemy.y < centerPx.y ? 4 : 13;
        const safePos = cellToPx(targetCol, targetRow);
        enemy.x = safePos.x;
        enemy.y = safePos.y;
        this.terrain.carveCell(targetCol, targetRow, true);
      } else {
        // Snap cleanly to grid
        enemy.x = Math.round(enemy.x / CELL_SIZE) * CELL_SIZE;
        enemy.y = Math.round(enemy.y / CELL_SIZE) * CELL_SIZE;
      }
    }
  }

  spawnBonusVegetable() {
    const veg = getBonusVegetableForRound(this.round);
    const pos = cellToPx(START_COL, START_ROW);
    this.bonusVeggie = {
      id: veg.id,
      name: veg.name,
      points: veg.points,
      x: pos.x,
      y: pos.y,
      timer: VEGGIE_DURATION_TICKS,
    };
    this.emitEvent('veggie_spawn', { id: veg.id });
  }

  updateBonusAndPopups() {
    // Update bonus vegetable
    if (this.bonusVeggie) {
      this.bonusVeggie.timer--;
      if (this.player.alive) {
        const dx = Math.abs((this.player.x + CELL_SIZE / 2) - (this.bonusVeggie.x + CELL_SIZE / 2));
        const dy = Math.abs((this.player.y + CELL_SIZE / 2) - (this.bonusVeggie.y + CELL_SIZE / 2));
        if (dx <= 11 && dy <= 11) {
          const pts = this.bonusVeggie.points;
          this.addScore(pts);
          this.addScorePopup(this.bonusVeggie.x, this.bonusVeggie.y - 2, pts, '#ffff00');
          this.emitEvent('veggie_collect', { points: pts, id: this.bonusVeggie.id });
          this.bonusVeggie = null;
        }
      }
      if (this.bonusVeggie && this.bonusVeggie.timer <= 0) {
        this.bonusVeggie = null;
      }
    }

    // Update floating score popups
    for (let i = this.scorePopups.length - 1; i >= 0; i--) {
      this.scorePopups[i].timer--;
      if (this.scorePopups[i].timer <= 0) {
        this.scorePopups.splice(i, 1);
      }
    }
  }

  tickIntroWalk() {
    return updateRound1WalkIn(this.player, this.terrain);
  }

  /**
   * Advances active gameplay by one fixed 60.606 Hz tick.
   * Returns: 'playing' | 'player_died' | 'round_clear'
   */
  tickPlaying(input) {
    this.roundTimer++;

    // Hurry-up timer check
    if (!this.hurryUp && this.roundTimer >= this.roundParams.hurryUpTicks) {
      this.hurryUp = true;
      this.emitEvent('hurry_up', { reason: 'timeout' });
    }

    updatePlayer(this, input.dir);
    updatePump(this, input.pumpPressed, input.pumpHeld);
    updateRocks(this);
    updateEnemies(this);
    this.updateBonusAndPopups();

    if (!this.player.alive) {
      return 'player_died';
    }

    // Check round clear: all enemies dead/escaped and no rock mid-shatter
    const anyAlive = this.enemies.some((e) => e.alive);
    const anyRockFalling = this.rocks.some((r) => r.state === 'FALLING' || r.state === 'SHATTERING');
    if (!anyAlive && !anyRockFalling) {
      return 'round_clear';
    }

    return 'playing';
  }
}
