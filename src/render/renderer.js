import {
  NATIVE_WIDTH,
  NATIVE_HEIGHT,
  CELL_SIZE,
  SKY_ROW,
  DIRT_TOP_ROW,
  HUD_BOTTOM_ROW,
  DIR,
  DIR_VEC,
  GAME_STATE,
} from '../core/constants.js';
import {
  SKY_BLUE,
  HUD_RED,
  HUD_WHITE,
  HUD_YELLOW,
  HUD_CYAN,
} from '../data/palettes.js';
import { TITLE_LOGO } from '../data/sprites.js';
import { BONUS_LIFE_PRESETS } from '../data/tables.js';
import { SpriteAtlas } from './spriteAtlas.js';
import { TerrainCanvas } from './terrainCanvas.js';

export class ArcadeRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.canvas.width = NATIVE_WIDTH;
    this.canvas.height = NATIVE_HEIGHT;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;

    this.atlas = new SpriteAtlas();
    this.terrainCanvas = new TerrainCanvas();
  }

  render(machine) {
    const ctx = this.ctx;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, NATIVE_WIDTH, NATIVE_HEIGHT);

    // Top HUD is always visible on every screen (authentic Namco arcade cabinet)
    this._drawTopHud(ctx, machine);

    switch (machine.state) {
      case GAME_STATE.ATTRACT_TITLE:
        this._drawAttractTitle(ctx, machine);
        break;
      case GAME_STATE.ATTRACT_SCORES:
        this._drawAttractScores(ctx, machine);
        break;
      case GAME_STATE.HIGH_SCORE_ENTRY:
        this._drawHighScoreEntry(ctx, machine);
        break;
      default:
        this._drawPlayfield(ctx, machine);
        break;
    }

    if (machine.paused) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
      ctx.fillRect(0, 120, NATIVE_WIDTH, 48);
      this.atlas.drawText(ctx, 'PAUSED', NATIVE_WIDTH / 2, 134, HUD_YELLOW, 'center');
      this.atlas.drawText(ctx, 'PRESS P TO RESUME', NATIVE_WIDTH / 2, 150, HUD_WHITE, 'center');
    }
  }

  _drawTopHud(ctx, machine) {
    const blinkOn = Math.floor(machine.globalTick / 16) % 2 === 0;
    const isPlaying =
      machine.state !== GAME_STATE.ATTRACT_TITLE &&
      machine.state !== GAME_STATE.ATTRACT_SCORES &&
      machine.state !== GAME_STATE.ATTRACT_DEMO;

    // 1UP header (flashes when Player 1 is active)
    if (!isPlaying || machine.activePlayerIdx !== 0 || blinkOn) {
      this.atlas.drawText(ctx, '1UP', 24, 0, HUD_RED, 'left');
    }
    this.atlas.drawText(ctx, 'HIGH SCORE', NATIVE_WIDTH / 2, 0, HUD_RED, 'center');

    const p1Score = machine.players[0]?.score ?? 0;
    const p2Score = machine.players[1]?.score ?? 0;

    this.atlas.drawText(ctx, String(p1Score).padStart(2, '0'), 56, 8, HUD_WHITE, 'right');
    this.atlas.drawText(ctx, String(machine.highScore), NATIVE_WIDTH / 2, 8, HUD_WHITE, 'center');

    if (machine.numPlayers === 2 || machine.state === GAME_STATE.ATTRACT_TITLE) {
      if (!isPlaying || machine.activePlayerIdx !== 1 || blinkOn) {
        this.atlas.drawText(ctx, '2UP', 176, 0, HUD_RED, 'left');
      }
      if (machine.numPlayers === 2) {
        this.atlas.drawText(ctx, String(p2Score).padStart(2, '0'), 208, 8, HUD_WHITE, 'right');
      }
    }
  }

  _drawTitleLogo(ctx, originX, originY) {
    const scale = 3;
    const rowColors = [
      '#ff1010', '#ff2800', '#ff4800', '#ff7000',
      '#ff9800', '#ffbe00', '#ffe000', '#fff040',
      '#ffe000', '#ffa800', '#ff6000', '#ff2010',
    ];
    // Pass 1a: chunky 2px drop shadow
    ctx.fillStyle = '#580800';
    for (let y = 0; y < TITLE_LOGO.length; y++) {
      const line = TITLE_LOGO[y];
      for (let x = 0; x < line.length; x++) {
        if (line[x] === '.') continue;
        ctx.fillRect(originX + x * scale + 2, originY + y * scale + 2, scale, scale);
      }
    }
    // Pass 1b: crisp 1px dark letter outline
    ctx.fillStyle = '#180000';
    for (let y = 0; y < TITLE_LOGO.length; y++) {
      const line = TITLE_LOGO[y];
      for (let x = 0; x < line.length; x++) {
        if (line[x] === '.') continue;
        ctx.fillRect(originX + x * scale - 1, originY + y * scale - 1, scale + 2, scale + 2);
      }
    }
    // Pass 2: fiery Namco horizontal gradient fill with bright top edge highlight
    for (let y = 0; y < TITLE_LOGO.length; y++) {
      const line = TITLE_LOGO[y];
      const col = rowColors[y] || '#ff2020';
      for (let x = 0; x < line.length; x++) {
        if (line[x] === '.') continue;
        ctx.fillStyle = col;
        ctx.fillRect(originX + x * scale, originY + y * scale, scale, scale);
        if (y === 0 || (y > 0 && TITLE_LOGO[y - 1][x] === '.')) {
          ctx.fillStyle = '#fff4a8';
          ctx.fillRect(originX + x * scale, originY + y * scale, scale, 1);
        }
      }
    }
  }

  _drawAttractTitle(ctx, machine) {
    const t = machine.globalTick;
    // Bold 12-row Namco DIG DUG marquee centered cleanly
    this._drawTitleLogo(ctx, 19, 26);

    // Classic arcade character parade & right-aligned point legend
    const animF = Math.floor(t / 14) % 2;
    this.atlas.drawText(ctx, '- CHARACTER / SCORE -', NATIVE_WIDTH / 2, 74, HUD_CYAN, 'center');

    // Taizo
    ctx.drawImage(this.atlas.get(`taizo_walk_${animF}`, 'R'), 24, 94);
    this.atlas.drawText(ctx, 'DIG DUG', 50, 98, HUD_WHITE, 'left');
    this.atlas.drawText(ctx, '10/DIG', 202, 98, HUD_CYAN, 'right');

    // Pooka
    ctx.drawImage(this.atlas.get(`pooka_walk_${animF}`, 'R'), 24, 118);
    this.atlas.drawText(ctx, 'POOKA', 50, 122, '#ff6868', 'left');
    this.atlas.drawText(ctx, '200-500', 202, 122, '#ff6868', 'right');

    // Fygar
    ctx.drawImage(this.atlas.get(`fygar_walk_${animF}`, 'R'), 24, 142);
    this.atlas.drawText(ctx, 'FYGAR', 50, 146, '#48e858', 'left');
    this.atlas.drawText(ctx, '200-1000', 202, 146, '#48e858', 'right');

    // Rock + Carrot bonus legend
    ctx.drawImage(this.atlas.get('rock_idle', 'R'), 24, 166);
    this.atlas.drawText(ctx, 'ROCK', 50, 170, '#e0d4c4', 'left');
    this.atlas.drawText(ctx, '1000-15000', 202, 170, '#e0d4c4', 'right');

    ctx.drawImage(this.atlas.get('veg_carrot', 'R'), 24, 190);
    this.atlas.drawText(ctx, 'BONUS', 50, 194, HUD_YELLOW, 'left');
    this.atlas.drawText(ctx, '400-8000', 202, 194, HUD_YELLOW, 'right');

    // Start prompt
    const blink = Math.floor(t / 24) % 2 === 0;
    if (machine.dips.freePlay) {
      if (blink) {
        this.atlas.drawText(ctx, 'PUSH 1P OR 2P START', NATIVE_WIDTH / 2, 224, HUD_CYAN, 'center');
      }
      this.atlas.drawText(ctx, 'FREE PLAY', NATIVE_WIDTH / 2, 240, HUD_WHITE, 'center');
    } else {
      if (machine.credits > 0) {
        if (blink) {
          this.atlas.drawText(ctx, 'PUSH START BUTTON', NATIVE_WIDTH / 2, 224, HUD_CYAN, 'center');
        }
        this.atlas.drawText(
          ctx,
          machine.credits >= 2 ? '1 OR 2 PLAYERS' : '1 PLAYER ONLY',
          NATIVE_WIDTH / 2,
          238,
          HUD_YELLOW,
          'center'
        );
      } else {
        if (blink) {
          this.atlas.drawText(ctx, 'INSERT COIN (KEY 5)', NATIVE_WIDTH / 2, 224, HUD_YELLOW, 'center');
        }
      }
      this.atlas.drawText(ctx, `CREDIT  ${machine.credits}`, 16, 276, HUD_WHITE, 'left');
    }

    const bonusInfo = BONUS_LIFE_PRESETS[machine.dips.bonusLifePreset]?.label || '10K & 40K';
    this.atlas.drawText(ctx, `1UP AT ${bonusInfo}`, NATIVE_WIDTH / 2, 254, '#ffb848', 'center');
    this.atlas.drawText(ctx, '1982 ARCADE TRIBUTE', NATIVE_WIDTH / 2, 276, '#ff3838', 'center');
  }

  _drawAttractScores(ctx, machine) {
    this.atlas.drawText(ctx, 'BEST 5 DIGGERS', NATIVE_WIDTH / 2, 36, HUD_YELLOW, 'center');
    this.atlas.drawText(ctx, 'RANK  SCORE   RND NAME', NATIVE_WIDTH / 2, 62, HUD_CYAN, 'center');

    const rankColors = ['#ff2828', '#ff9020', '#ffe800', '#48e858', '#58c8ff'];
    const labels = ['1ST', '2ND', '3RD', '4TH', '5TH'];

    machine.highScores.forEach((entry, idx) => {
      const y = 84 + idx * 24;
      const col = rankColors[idx] || HUD_WHITE;
      const rowStr = `${labels[idx]}  ${String(entry.score).padStart(6, ' ')}  ${String(entry.round).padStart(2, ' ')}  ${entry.initials}`;
      this.atlas.drawText(ctx, rowStr, NATIVE_WIDTH / 2, y, col, 'center');
    });

    // Show bonus vegetable progression preview strip
    const previewVegs = ['veg_carrot', 'veg_turnip', 'veg_mushroom', 'veg_cucumber', 'veg_eggplant', 'veg_galaxian', 'veg_pineapple'];
    previewVegs.forEach((v, i) => {
      ctx.drawImage(this.atlas.get(v, 'R'), 24 + i * 26, 214);
    });

    if (Math.floor(machine.globalTick / 24) % 2 === 0) {
      this.atlas.drawText(
        ctx,
        machine.dips.freePlay ? 'PRESS 1 OR 2 TO PLAY' : `CREDIT ${machine.credits}`,
        NATIVE_WIDTH / 2,
        252,
        HUD_WHITE,
        'center'
      );
    }
  }

  _drawHighScoreEntry(ctx, machine) {
    this.atlas.drawText(ctx, 'ENTER YOUR INITIALS', NATIVE_WIDTH / 2, 46, HUD_YELLOW, 'center');
    this.atlas.drawText(
      ctx,
      `PLAYER ${machine.entry.playerIndex + 1}`,
      NATIVE_WIDTH / 2,
      70,
      HUD_CYAN,
      'center'
    );
    this.atlas.drawText(
      ctx,
      `SCORE  ${machine.entry.score}`,
      NATIVE_WIDTH / 2,
      94,
      HUD_WHITE,
      'center'
    );

    const initials = machine.getEntryInitials();
    for (let i = 0; i < 3; i++) {
      const cx = 84 + i * 28;
      const isCursor = i === machine.entry.cursor;
      const color = isCursor ? HUD_YELLOW : HUD_WHITE;
      // Draw larger 2x letter
      ctx.save();
      ctx.translate(cx, 132);
      ctx.scale(2, 2);
      this.atlas.drawText(ctx, initials[i], 0, 0, color, 'left');
      ctx.restore();

      if (isCursor && Math.floor(machine.entry.blinkTick / 12) % 2 === 0) {
        ctx.fillStyle = HUD_RED;
        ctx.fillRect(cx, 152, 16, 3);
      }
    }

    this.atlas.drawText(ctx, 'UP/DOWN: LETTER', NATIVE_WIDTH / 2, 192, HUD_CYAN, 'center');
    this.atlas.drawText(ctx, 'SPACE / PUMP: OK', NATIVE_WIDTH / 2, 210, HUD_WHITE, 'center');
  }

  _drawFlowers(ctx, round) {
    // Arcade round flowers on right side of sky (row 1): big = 10, small = 1
    const capped = Math.min(round % 100, 69);
    const bigCount = Math.floor(capped / 10);
    const smallCount = capped % 10;

    let cursorX = NATIVE_WIDTH - 4;
    const y = SKY_ROW * CELL_SIZE;

    for (let i = 0; i < smallCount; i++) {
      cursorX -= 10;
      if (cursorX < 8) break;
      ctx.drawImage(this.atlas.get('flower_small', 'R'), cursorX, y);
    }
    for (let i = 0; i < bigCount; i++) {
      cursorX -= 16;
      if (cursorX < 8) break;
      ctx.drawImage(this.atlas.get('flower_large', 'R'), cursorX, y);
    }
  }

  _drawPlayfield(ctx, machine) {
    const world = machine.getActiveWorld();
    if (!world) return;

    // 1. Blue sky strip (row 1)
    ctx.fillStyle = SKY_BLUE;
    ctx.fillRect(0, SKY_ROW * CELL_SIZE, NATIVE_WIDTH, CELL_SIZE);

    // 2. Round flowers on the right side of the surface
    this._drawFlowers(ctx, world.round);

    // 3. Stratified underground earth canvas (rows 2..16)
    this.terrainCanvas.sync(world.terrain, world.paletteIndex);
    ctx.drawImage(this.terrainCanvas.canvas, 0, DIRT_TOP_ROW * CELL_SIZE);

    // 4. Bonus vegetable (blinks gently in final 2 seconds)
    if (world.bonusVeggie) {
      const blinkSkip = world.bonusVeggie.timer < 120 && Math.floor(world.bonusVeggie.timer / 6) % 2 === 0;
      if (!blinkSkip) {
        const sprite = this.atlas.get(`veg_${world.bonusVeggie.id}`, 'R');
        if (sprite) ctx.drawImage(sprite, Math.round(world.bonusVeggie.x), Math.round(world.bonusVeggie.y));
      }
    }

    // 5. Pump hose & harpoon tip
    if (world.pump.active && world.pump.length > 0) {
      this._drawPump(ctx, world.pump);
    }

    // 6. Enemies (Pooka & Fygar) + Fygar Fire Breath
    for (const enemy of world.enemies) {
      if (!enemy.alive) continue;
      this._drawEnemy(ctx, enemy);
    }

    // 7. Taizo Hori (Player)
    this._drawPlayer(ctx, world.player, machine.state);

    // 8. Rocks (drawn on top so falling/crushing rocks sit visibly over squished enemies!)
    for (const rock of world.rocks) {
      if (rock.state === 'GONE') continue;
      let spriteName = 'rock_idle';
      if (rock.state === 'SHATTERING') {
        spriteName = rock.timer > 14 ? 'rock_crack' : 'rock_shatter';
      }
      const rx = Math.round(rock.x + (rock.state === 'WOBBLING' ? rock.wobbleOffset : 0));
      const ry = Math.round(rock.y);
      ctx.drawImage(this.atlas.get(spriteName, 'R'), rx, ry);
    }

    // 9. Floating pixel score popups
    for (const pop of world.scorePopups) {
      this.atlas.drawText(ctx, pop.text, pop.x, pop.y, pop.color, 'left');
    }

    // 10. Bottom Status Bar (Row 17: Spare life icons + ROUND XX)
    const bottomY = HUD_BOTTOM_ROW * CELL_SIZE;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, bottomY, NATIVE_WIDTH, CELL_SIZE);

    const spareLives = Math.max(0, world.lives - 1);
    const maxIcons = Math.min(5, spareLives);
    for (let i = 0; i < maxIcons; i++) {
      ctx.drawImage(this.atlas.get('taizo_walk_0', 'R'), 4 + i * 16, bottomY);
    }
    this.atlas.drawText(ctx, 'ROUND', NATIVE_WIDTH - 64, bottomY + 4, HUD_WHITE, 'left');
    this.atlas.drawText(ctx, String(world.round), NATIVE_WIDTH - 4, bottomY + 4, HUD_WHITE, 'right');

    // 11. Contextual banners
    if (machine.state === GAME_STATE.ATTRACT_DEMO) {
      if (Math.floor(machine.globalTick / 20) % 2 === 0) {
        this.atlas.drawText(ctx, 'DEMO PLAY', NATIVE_WIDTH / 2, 136, HUD_YELLOW, 'center');
      }
    } else if (machine.state === GAME_STATE.PLAYER_READY) {
      this.atlas.drawText(
        ctx,
        `PLAYER ${machine.activePlayerIdx + 1}`,
        NATIVE_WIDTH / 2,
        122,
        HUD_CYAN,
        'center'
      );
      this.atlas.drawText(ctx, 'READY', NATIVE_WIDTH / 2, 138, HUD_YELLOW, 'center');
    } else if (machine.state === GAME_STATE.GAME_OVER) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.fillRect(48, 126, 128, 28);
      this.atlas.drawText(ctx, 'GAME OVER', NATIVE_WIDTH / 2, 136, HUD_RED, 'center');
    }
  }

  _drawPump(ctx, pump) {
    const vec = DIR_VEC[pump.dir];
    const isHoriz = vec.dx !== 0;
    const x1 = Math.round(pump.originX);
    const y1 = Math.round(pump.originY);
    const len = Math.round(pump.length);

    // Pure integer pixel-art striped white/cyan pump hose (no blurred stroke)
    for (let d = 6; d < len - 3; d += 2) {
      const px = x1 + vec.dx * d;
      const py = y1 + vec.dy * d;
      ctx.fillStyle = (Math.floor(d / 4) % 2 === 0) ? '#ffffff' : '#00d8ff';
      if (isHoriz) {
        ctx.fillRect(px, py - 1, 2, 2);
      } else {
        ctx.fillRect(px - 1, py, 2, 2);
      }
    }

    // Crisp pixel-art barbed harpoon arrowhead
    const tipX = x1 + vec.dx * len;
    const tipY = y1 + vec.dy * len;
    ctx.fillStyle = '#ffffff';
    if (isHoriz) {
      const back = -vec.dx;
      ctx.fillRect(tipX + back * 3, tipY - 3, 2, 7);
      ctx.fillStyle = '#ff1818';
      ctx.fillRect(tipX + back * 1, tipY - 2, 2, 5);
      ctx.fillStyle = '#ffe800';
      ctx.fillRect(tipX, tipY - 1, 2, 3);
    } else {
      const back = -vec.dy;
      ctx.fillRect(tipX - 3, tipY + back * 3, 7, 2);
      ctx.fillStyle = '#ff1818';
      ctx.fillRect(tipX - 2, tipY + back * 1, 5, 2);
      ctx.fillStyle = '#ffe800';
      ctx.fillRect(tipX - 1, tipY, 3, 2);
    }
  }

  _drawPlayer(ctx, player, machineState) {
    const px = Math.round(player.x);
    const py = Math.round(player.y);

    if (!player.alive) {
      if (player.deathCause === 'rock') {
        ctx.drawImage(this.atlas.get('taizo_squished', 'R'), px, py);
      } else {
        // Multi-stage death spin/burst
        if (player.deathTimer < 45) {
          const orient = ['R', 'D', 'L', 'U'][Math.floor(player.deathTimer / 6) % 4];
          ctx.drawImage(this.atlas.get('taizo_walk_0', orient), px, py);
        } else if (player.deathTimer < 72) {
          ctx.drawImage(this.atlas.get('taizo_die_0', 'R'), px, py);
        } else if (player.deathTimer < 95) {
          ctx.drawImage(this.atlas.get('taizo_die_1', 'R'), px, py);
        }
      }
      return;
    }

    let orient = 'R';
    if (player.facing === DIR.LEFT) orient = 'L';
    else if (player.facing === DIR.UP) orient = 'U';
    else if (player.facing === DIR.DOWN) orient = 'D';

    let spriteName = `taizo_walk_${player.animFrame}`;
    if (player.isPumping || player.pumpStanceTimer > 0) {
      spriteName = 'taizo_pump';
    } else if (player.isDigging || machineState === GAME_STATE.ROUND_INTRO_WALK) {
      spriteName = `taizo_dig_${player.animFrame}`;
    }

    ctx.drawImage(this.atlas.get(spriteName, orient), px, py);
  }

  _drawEnemy(ctx, enemy) {
    const ex = Math.round(enemy.x);
    const ey = Math.round(enemy.y);
    const orient = enemy.horizFacing === DIR.LEFT ? 'L' : 'R';

    if (enemy.state === 'POPPING') {
      const pop = this.atlas.get('enemy_pop', 'R');
      ctx.drawImage(pop, ex - 2, ey - 2);
      return;
    }

    if (enemy.state === 'CRUSHED') {
      ctx.drawImage(this.atlas.get(`${enemy.type}_squished`, orient), ex, ey);
      return;
    }

    if (enemy.state === 'INFLATED' && enemy.inflateStage >= 1) {
      const stage = Math.min(3, enemy.inflateStage);
      const sprite = this.atlas.get(`${enemy.type}_inflate_${stage}`, orient);
      // Slight tremble right before deflating
      const jitter = enemy.deflateTimer < 14 ? (enemy.deflateTimer % 2 === 0 ? -1 : 1) : 0;
      const ox = Math.round((CELL_SIZE - sprite.width) / 2) + jitter;
      const oy = Math.round((CELL_SIZE - sprite.height) / 2);
      ctx.drawImage(sprite, ex + ox, ey + oy);
      return;
    }

    if (enemy.state === 'GHOST') {
      ctx.drawImage(this.atlas.get(`${enemy.type}_ghost_${enemy.animFrame}`, orient), ex, ey);
      return;
    }

    // Fygar fire charge flash & active flame
    if (enemy.type === 'fygar' && enemy.fireState === 'CHARGE') {
      const flash = Math.floor(enemy.fireTimer / 4) % 2 === 0;
      const spriteName = flash ? 'fygar_charge_0' : 'fygar_walk_0';
      const fOrient = enemy.fireDir === DIR.LEFT ? 'L' : 'R';
      ctx.drawImage(this.atlas.get(spriteName, fOrient), ex, ey);
      return;
    }

    if (enemy.type === 'fygar' && enemy.fireState === 'BREATH') {
      const fOrient = enemy.fireDir === DIR.LEFT ? 'L' : 'R';
      ctx.drawImage(this.atlas.get('fygar_walk_0', fOrient), ex, ey);
      this._drawFlame(ctx, enemy);
      return;
    }

    ctx.drawImage(this.atlas.get(`${enemy.type}_walk_${enemy.animFrame}`, orient), ex, ey);
  }

  _drawFlame(ctx, enemy) {
    const len = Math.round(enemy.fireLength);
    if (len <= 0) return;

    const isRight = enemy.fireDir === DIR.RIGHT;
    const orient = isRight ? 'R' : 'L';
    const base = this.atlas.get('flame_base', orient);
    const tip = this.atlas.get('flame_tip', orient);

    const segments = Math.max(1, Math.ceil(len / 16));
    const y = Math.round(enemy.y);

    for (let s = 0; s < segments; s++) {
      const isLast = s === segments - 1;
      const img = isLast ? tip : base;
      const sx = isRight
        ? Math.round(enemy.x + CELL_SIZE + s * 16)
        : Math.round(enemy.x - (s + 1) * 16);
      ctx.drawImage(img, sx, y);
    }
  }
}
