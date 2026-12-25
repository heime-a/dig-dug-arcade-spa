import {
  DEFAULT_DIPS,
  DIR,
  GAME_STATE,
  CELL_SIZE,
} from './constants.js';
import { PlayerWorld } from './world.js';
import {
  loadHighScores,
  qualifiesForHighScore,
  insertHighScore,
} from './scoring.js';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.- ';

export class GameMachine {
  constructor(initialDips = {}) {
    this.dips = { ...DEFAULT_DIPS, ...initialDips };
    this.state = GAME_STATE.ATTRACT_TITLE;
    this.stateTimer = 0;
    this.globalTick = 0;
    this.paused = false;

    this.credits = 0;
    this.numPlayers = 1;
    this.activePlayerIdx = 0;
    this.players = [null, null];

    this.highScores = loadHighScores();
    this.highScore = this.highScores[0]?.score ?? 10000;

    // Autonomous attract demo world
    this.demoWorld = null;

    // High score initial entry state
    this.entry = {
      playerIndex: 0,
      score: 0,
      round: 1,
      chars: [0, 0, 0], // indices into ALPHABET
      cursor: 0,
      blinkTick: 0,
      inputCooldown: 0,
    };

    this.events = [];
    this.startAttractTitle();
  }

  emitEvent(type, data = {}) {
    this.events.push({ type, ...data });
  }

  consumeEvents() {
    const all = [...this.events];
    this.events = [];
    const active = this.getActiveWorld();
    if (active) {
      all.push(...active.consumeEvents());
    }
    if (this.demoWorld && this.state === GAME_STATE.ATTRACT_DEMO) {
      // Suppress audio events in attract demo (authentic arcade attract silence unless DIP enabled)
      this.demoWorld.consumeEvents();
    }
    return all;
  }

  getActiveWorld() {
    if (this.state === GAME_STATE.ATTRACT_DEMO) return this.demoWorld;
    return this.players[this.activePlayerIdx] || null;
  }

  setDips(partial) {
    this.dips = { ...this.dips, ...partial };
    // Sync live worlds with non-destructive dip switches
    for (const p of this.players) {
      if (p) p.dips = this.dips;
    }
  }

  insertCoin() {
    this.credits = Math.min(9, this.credits + 1);
    this.emitEvent('coin_insert');
  }

  canStart(numPlayers) {
    if (this.dips.freePlay) return true;
    return this.credits >= numPlayers;
  }

  startGame(numPlayers = 1) {
    if (!this.canStart(numPlayers)) return false;
    if (!this.dips.freePlay) {
      this.credits -= numPlayers;
    }

    this.paused = false;
    this.numPlayers = numPlayers;
    this.activePlayerIdx = 0;

    const onScore = (_pIdx, sc) => {
      if (sc > this.highScore) this.highScore = sc;
    };

    this.players[0] = new PlayerWorld(0, this.dips, onScore);
    this.players[1] = numPlayers === 2 ? new PlayerWorld(1, this.dips, onScore) : null;

    this.players[0].loadRound(1, true);
    if (this.players[1]) {
      this.players[1].loadRound(1, true);
    }

    this.state = GAME_STATE.PLAYER_READY;
    this.stateTimer = 105; // ~1.73s "PLAYER 1 READY" during 3 descending octaves of Game Start Music
    this.emitEvent('game_start', { numPlayers });
    return true;
  }

  startAttractTitle() {
    this.state = GAME_STATE.ATTRACT_TITLE;
    this.stateTimer = 420; // ~7s title screen
  }

  startAttractDemo() {
    this.state = GAME_STATE.ATTRACT_DEMO;
    this.stateTimer = 720; // ~12s live AI demo
    this.demoWorld = new PlayerWorld(0, this.dips, null);
    this.demoWorld.loadRound(1, false);
  }

  startAttractScores() {
    this.state = GAME_STATE.ATTRACT_SCORES;
    this.stateTimer = 360; // ~6s high score table
  }

  computeDemoInput(world) {
    // Simple deterministic showcase AI for Attract Demo:
    // Heads toward nearest enemy, digs toward them, and pumps when aligned!
    const { player, enemies } = world;
    const target = enemies.find((e) => e.alive && e.state !== 'POPPING');
    if (!target) return { dir: DIR.NONE, pumpPressed: false, pumpHeld: false };

    const dx = target.x - player.x;
    const dy = target.y - player.y;
    const dist = Math.hypot(dx, dy);

    // If aligned within pump range, fire pump!
    if ((Math.abs(dx) < 12 && Math.abs(dy) < 42) || (Math.abs(dy) < 12 && Math.abs(dx) < 42)) {
      const wantDir = Math.abs(dx) > Math.abs(dy)
        ? (dx > 0 ? DIR.RIGHT : DIR.LEFT)
        : (dy > 0 ? DIR.DOWN : DIR.UP);
      if (player.facing !== wantDir && !world.pump.active) {
        return { dir: wantDir, pumpPressed: false, pumpHeld: false };
      }
      return {
        dir: DIR.NONE,
        pumpPressed: (this.globalTick % 10) === 0,
        pumpHeld: true,
      };
    }

    if (dist > 28) {
      if (Math.abs(dx) > Math.abs(dy)) {
        return { dir: dx > 0 ? DIR.RIGHT : DIR.LEFT, pumpPressed: false, pumpHeld: false };
      }
      return { dir: dy > 0 ? DIR.DOWN : DIR.UP, pumpPressed: false, pumpHeld: false };
    }
    return { dir: DIR.NONE, pumpPressed: true, pumpHeld: true };
  }

  tick(input) {
    this.globalTick++;

    // Handle coin & start triggers from any attract or game-over state
    if (input.coinPressed) {
      this.insertCoin();
    }

    if (
      this.state === GAME_STATE.ATTRACT_TITLE ||
      this.state === GAME_STATE.ATTRACT_DEMO ||
      this.state === GAME_STATE.ATTRACT_SCORES
    ) {
      if (input.start1Pressed && this.startGame(1)) return;
      if (input.start2Pressed && this.startGame(2)) return;
    }

    // Pause toggle during active game states
    if (
      input.pausePressed &&
      (this.state === GAME_STATE.PLAYING ||
        this.state === GAME_STATE.ROUND_INTRO_WALK ||
        this.state === GAME_STATE.PLAYER_READY)
    ) {
      this.paused = !this.paused;
      this.emitEvent('pause_toggle', { paused: this.paused });
    }
    if (this.paused) return;

    // State updates
    switch (this.state) {
      case GAME_STATE.ATTRACT_TITLE:
        this.stateTimer--;
        if (this.stateTimer <= 0) this.startAttractDemo();
        break;

      case GAME_STATE.ATTRACT_DEMO: {
        this.stateTimer--;
        const demoInput = this.computeDemoInput(this.demoWorld);
        const res = this.demoWorld.tickPlaying(demoInput);
        if (this.stateTimer <= 0 || res !== 'playing') {
          this.startAttractScores();
        }
        break;
      }

      case GAME_STATE.ATTRACT_SCORES:
        this.stateTimer--;
        if (this.stateTimer <= 0) this.startAttractTitle();
        break;

      case GAME_STATE.PLAYER_READY: {
        this.stateTimer--;
        const world = this.players[this.activePlayerIdx];
        if (this.stateTimer <= 0) {
          if (world.player.introPhase !== 'none') {
            this.state = GAME_STATE.ROUND_INTRO_WALK;
            this.emitEvent('round_walk_in');
          } else {
            this.state = GAME_STATE.PLAYING;
          }
        }
        break;
      }

      case GAME_STATE.ROUND_INTRO_WALK: {
        const world = this.players[this.activePlayerIdx];
        const done = world.tickIntroWalk();
        if (done) {
          this.state = GAME_STATE.PLAYING;
        }
        break;
      }

      case GAME_STATE.PLAYING: {
        const world = this.players[this.activePlayerIdx];
        const result = world.tickPlaying(input);
        if (result === 'player_died') {
          this.state = GAME_STATE.PLAYER_DYING;
          this.stateTimer = 110; // ~1.8s death animation & melody
        } else if (result === 'round_clear') {
          this.state = GAME_STATE.ROUND_CLEAR;
          this.stateTimer = 115; // ~1.9s round clear fanfare
          this.emitEvent('round_clear', { round: world.round });
        }
        break;
      }

      case GAME_STATE.PLAYER_DYING: {
        const world = this.players[this.activePlayerIdx];
        world.player.deathTimer++;
        // Let any falling rock finish landing/shattering so crush score still shows!
        world.updateBonusAndPopups();
        this.stateTimer--;
        if (this.stateTimer <= 0) {
          world.lives--;

          // Determine next active player (2P alternating support)
          let nextIdx = this.activePlayerIdx;
          if (this.numPlayers === 2) {
            const otherIdx = 1 - this.activePlayerIdx;
            if (this.players[otherIdx] && this.players[otherIdx].lives > 0) {
              nextIdx = otherIdx;
            }
          }

          if (this.players[nextIdx] && this.players[nextIdx].lives > 0) {
            this.activePlayerIdx = nextIdx;
            const nextWorld = this.players[nextIdx];
            if (!nextWorld.player.alive) {
              nextWorld.respawnAfterDeath();
            }
            this.state = GAME_STATE.PLAYER_READY;
            this.stateTimer = 85;
          } else {
            // All players out of lives -> Game Over
            this.state = GAME_STATE.GAME_OVER;
            this.stateTimer = 150;
            this.emitEvent('game_over');
          }
        }
        break;
      }

      case GAME_STATE.ROUND_CLEAR: {
        this.stateTimer--;
        if (this.stateTimer <= 0) {
          const world = this.players[this.activePlayerIdx];
          world.loadRound(world.round + 1, false);
          this.state = GAME_STATE.PLAYER_READY;
          this.stateTimer = 65;
        }
        break;
      }

      case GAME_STATE.GAME_OVER: {
        this.stateTimer--;
        if (this.stateTimer <= 0) {
          // Check highest qualifying player score for arcade initials entry
          let bestP = this.players[0];
          if (this.players[1] && this.players[1].score > (bestP?.score ?? 0)) {
            bestP = this.players[1];
          }
          if (bestP && qualifiesForHighScore(bestP.score, this.highScores)) {
            this.entry = {
              playerIndex: bestP.playerIndex,
              score: bestP.score,
              round: bestP.round,
              chars: [0, 0, 0],
              cursor: 0,
              blinkTick: 0,
              inputCooldown: 12,
            };
            this.state = GAME_STATE.HIGH_SCORE_ENTRY;
            this.emitEvent('high_score_entry');
          } else {
            this.startAttractTitle();
          }
        }
        break;
      }

      case GAME_STATE.HIGH_SCORE_ENTRY: {
        this.entry.blinkTick++;
        if (this.entry.inputCooldown > 0) {
          this.entry.inputCooldown--;
          break;
        }
        if (input.dir === DIR.UP) {
          this.entry.chars[this.entry.cursor] = (this.entry.chars[this.entry.cursor] + 1) % ALPHABET.length;
          this.entry.inputCooldown = 9;
          this.emitEvent('ui_blip');
        } else if (input.dir === DIR.DOWN) {
          this.entry.chars[this.entry.cursor] = (this.entry.chars[this.entry.cursor] - 1 + ALPHABET.length) % ALPHABET.length;
          this.entry.inputCooldown = 9;
          this.emitEvent('ui_blip');
        } else if (input.dir === DIR.LEFT && this.entry.cursor > 0) {
          this.entry.cursor--;
          this.entry.inputCooldown = 12;
          this.emitEvent('ui_blip');
        } else if (input.dir === DIR.RIGHT && this.entry.cursor < 2) {
          this.entry.cursor++;
          this.entry.inputCooldown = 12;
          this.emitEvent('ui_blip');
        } else if (input.pumpPressed || input.start1Pressed) {
          if (this.entry.cursor < 2) {
            this.entry.cursor++;
            this.entry.inputCooldown = 12;
            this.emitEvent('ui_blip');
          } else {
            const initials = this.entry.chars.map((i) => ALPHABET[i]).join('');
            this.highScores = insertHighScore(this.highScores, initials, this.entry.score, this.entry.round);
            this.highScore = this.highScores[0]?.score ?? this.highScore;
            this.emitEvent('veggie_collect');
            this.startAttractScores();
          }
        }
        break;
      }
    }
  }

  getEntryInitials() {
    return this.entry.chars.map((i) => ALPHABET[i]);
  }
}

export { ALPHABET };
