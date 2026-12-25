import { NamcoWsgSynth, midiToHz } from './wsgSynth.js';
import { GAME_STATE } from '../core/constants.js';

const R = 0; // rest

// ============================================================================
// AUTHENTIC 1982 NAMCO DIG DUG WALKING THEME (Yuriko Keino — Key of C Major)
// Verified note-for-note and spectrally against the 1982 Namco Z80 arcade rip
// (03-DigDug Walking) and MIDI transcription (1 step = 8 ticks at 60.606 Hz = 132ms).
// ============================================================================

const WALK_LEAD = [
  // Phrase A1 (steps 0..15)
  78, 79, 79, 79,   R, 79, 79, 79,   79, 79, 79, 79,   R, 79, 79, 79,
  // Phrase B1 (steps 16..31)
  76,  R, 74, 76,   R, 74, 76, 74,   76,  R,  R,  R,  74,  R,  R,  R,
  // Phrase A2 (steps 32..47)
  75, 76, 76, 76,   R, 76, 76, 76,   76, 76, 76, 76,   R, 76, 76, 76,
  // Phrase B2 (steps 48..63)
  76,  R, 74, 76,   R, 74, 76, 74,   79,  R,  R,  R,   R,  R,  R,  R,
];

const WALK_LEAD_SPAN = [
  1, 1, 1, 1,  1, 1, 1, 1,  1, 1, 1, 1,  1, 1, 1, 1,
  2, 1, 1, 1,  1, 1, 1, 1,  4, 1, 1, 1,  4, 1, 1, 1,
  1, 1, 1, 1,  1, 1, 1, 1,  1, 1, 1, 1,  1, 1, 1, 1,
  2, 1, 1, 1,  1, 1, 1, 1,  4, 1, 1, 1,  1, 1, 1, 1,
];

// Voice 2: Iconic bright Namco WSG chromatic walking bassline (wsgBass H1..H10)
const WALK_BASS = [
  60, 67, 60, 67,  59, 67, 59, 67,  58, 67, 58, 67,  57, 67, 57, 67,
  56, 65, 56, 65,  56, 65, 56, 65,  55, 65, 55, 65,  57, 65, 59, 65,
  60, 67, 60, 67,  59, 67, 59, 67,  58, 67, 58, 67,  57, 67, 57, 67,
  56, 65, 56, 65,  56, 65, 56, 65,  55, 65, 55, 65,  57, 65, 59, 65,
];

// Authentic 48-step 1982 Game Start Music (02-Game Start Music / Dig Dug - Start.mid)
// All 3 descending F#-G-G-G octaves cut cleanly with bright wsgIntro/wsgSquare harmonics!
const GAME_START_LEAD = [
  [0, 78, 1, 'wsgIntro'], [1, 79, 1, 'wsgIntro'], [2, 79, 1, 'wsgIntro'], [3, 79, 1, 'wsgIntro'],
  [4, 66, 1, 'wsgIntro'], [5, 67, 1, 'wsgIntro'], [6, 67, 1, 'wsgIntro'], [7, 67, 1, 'wsgIntro'],
  [8, 54, 1, 'wsgSquare'], [9, 55, 1, 'wsgSquare'], [10, 55, 1, 'wsgSquare'], [11, 55, 1, 'wsgSquare'],
  // Main C-major bouncy fanfare
  [14, 79, 1, 'wsgLead'], [15, 79, 1, 'wsgLead'], [16, 79, 1, 'wsgLead'], [17, 79, 2, 'wsgLead'],
  [19, 76, 1, 'wsgLead'], [21, 78, 1, 'wsgLead'], [22, 76, 2, 'wsgLead'],
  [24, 79, 1, 'wsgLead'], [25, 81, 1, 'wsgLead'], [26, 76, 1, 'wsgLead'], [27, 76, 1, 'wsgLead'],
  [28, 76, 2, 'wsgLead'], [30, 74, 1, 'wsgLead'], [31, 72, 1, 'wsgLead'],
  // Chromatic turnaround into punchy bright D5 finish
  [33, 73, 2, 'wsgLead'], [35, 67, 1, 'wsgLead'], [37, 73, 1, 'wsgLead'], [38, 67, 2, 'wsgLead'],
  [40, 73, 2, 'wsgLead'], [42, 74, 1, 'wsgBell'], [43, 74, 1, 'wsgBell'], [44, 74, 4, 'wsgBell'],
];

const GAME_START_BASS = [
  [14, 55, 1], [15, 57, 1], [16, 59, 1], [17, 60, 1], [18, 55, 1], [19, 60, 1],
  [20, 55, 1], [21, 60, 1], [22, 55, 1], [23, 60, 1], [24, 55, 1], [25, 60, 1],
  [26, 55, 1], [27, 60, 1], [28, 55, 1], [29, 60, 1], [30, 55, 1], [31, 60, 1],
  [32, 55, 1], [33, 58, 1], [34, 55, 1], [35, 58, 1], [36, 55, 1], [37, 58, 1],
  [38, 55, 1], [39, 58, 1], [40, 55, 1], [41, 59, 1], [42, 55, 1], [43, 59, 1],
  [44, 55, 4],
];

// Measured 1982 SFX frequency tables (18ms / ~55.6Hz discrete Namco WSG register steps)
// 17-Monster Squashed (FIXED OCTAVE!): true fundamental 204..635Hz into wsgBass (H2=409..1270Hz!)
const SQUASHED_FREQS = [
  204, 215, 237, 242, 274, 269, 301, 355, 339, 398,
  382, 441, 430, 490, 565, 543, 635, 603,
];

// 18-Monster Blown Out: punchy square+saw rising blowout (0.34s)
const BLOWN_OUT_FREQS = [
  118, 97, 108, 145, 161, 226, 248, 345, 377,
  528, 506, 517, 538, 560, 581, 549,
];

// 19-Rock Dropped on the Floor: deep square crunch (layered with coarse LFSR crash)
const ROCK_LAND_FREQS = [
  183, 183, 194, 194, 183, 183, 205, 248, 237, 248, 269, 248, 248, 258,
];

// 20-Rock Fall (exact 0.27s tight stepped burst — NOT doubled!)
const ROCK_FALL_VOICE1 = [
  807, 807, 807, 807, 807, 807, 807,
  2864, 2864, 2024, 2024, 2702, 2702, 2143,
];
const ROCK_FALL_VOICE2 = [
  97, 140, 205, 420, 431, 904, 904,
  1927, 1927, 1916, 1927, 1916, 1927, 1927,
];

// 21-Fygar Firing: fierce LFSR flame noise + rapid metallic sizzle trill + subtle low body
const FYGAR_GROWL_FREQS = [
  97, 97, 97, 97, 97, 97, 97,
  108, 108, 108, 108, 108, 108, 108,
  118, 118, 118, 118,
  108, 108, 108,
];
const FYGAR_SIZZLE_FREQS = [
  2024, 2702, 2024, 2702, 2024, 2702, 2024, 2702,
  2024, 2702, 2024, 2702, 2024, 2702, 2024, 2702,
  2024, 2702, 2024, 2702, 2024, 2702, 2024, 2702,
  2024, 2702, 2024, 2702, 2024, 2702,
];

// 22-Harpoon: sparkling wsgBell 4-note ascending arpeggio D6-F#6-G6-B6 repeated 3x
const HARPOON_FREQS = [
  1206, 1206, 1518, 1518, 1604, 1604, 2024, 2024,
  1206, 1206, 1518, 1518, 1604, 1604, 2024, 2024,
  1206, 1206, 1518, 1518, 1604, 1604, 2024,
];

// 23-Pumping: piercing wsgBell alternating-4th rise (F#6-B6..C7-F7) + crisp organ tail
const PUMP_RISE_FREQS = [
  1518, 2013, 1615, 2143, 1701, 2272, 1798, 2401, 1916, 2541, 2024, 2702, 2143, 2853,
];
const PUMP_TAIL_FREQS = [711, 711, 678, 678, 646, 635, 603];

// 09-Monster touched DigDug: bright sharp contrary-motion dual-voice alert zap
const TOUCH_LOW_FREQS = [
  495, 495, 495, 398, 398, 398, 312, 312, 312, 269, 269, 269, 495, 495, 495, 495, 495, 495,
];
const TOUCH_HIGH_FREQS = [
  1141, 1141, 1141, 1443, 1443, 1443, 1809, 1809, 1809, 2153, 2153, 2153, 1141, 1141, 1141, 1141, 1141, 1141,
];

// 10-DigDug Disappearing: exact 20-chord 3-voice staccato descending diminished sequence (48ms/chord)
// Pattern: 4 waves of 4 descending semitone chords (each wave stepping up +1) + iconic 3-chord vanish cadence
const DISAPPEAR_CHORDS = [
  // Wave 1 (0.00..0.19s)
  [0, 70, 73, 79], [1, 69, 72, 78], [2, 68, 71, 77], [3, 67, 70, 76],
  // Wave 2 (0.19..0.38s)
  [4, 68, 71, 77], [5, 67, 70, 76], [6, 66, 69, 75], [7, 65, 68, 74],
  // Wave 3 (0.38..0.58s)
  [8, 66, 69, 75], [9, 65, 68, 74], [10, 64, 67, 73], [11, 63, 66, 72],
  // Wave 4 (0.58..0.82s)
  [12, 64, 67, 73], [13, 63, 66, 72], [14, 62, 65, 71], [15, 61, 64, 70], [16, 60, 63, 69],
  // Iconic 3-chord vanish flourish (0.85..1.00s)
  [17.6, 68, 71, 77], [18.6, 64, 67, 73], [19.6, 72, 75, 81],
];

export class SoundEngine {
  constructor() {
    this.synth = new NamcoWsgSynth();
    this.walkStep = 0;
    this.walkTickAccum = 0;
    this.jingleLockTicks = 0;
    this._wasWalking = false;
    this._rockFallHandles = [];
  }

  unlock() {
    return this.synth.unlock();
  }

  setMuted(muted) {
    this.synth.setMuted(muted);
  }

  setVolume(vol) {
    this.synth.setVolume(vol);
  }

  resetMusic() {
    this.walkStep = 0;
    this.walkTickAccum = 0;
    this._wasWalking = false;
    this._stopRockFall();
  }

  _stopRockFall() {
    for (const h of this._rockFallHandles) {
      if (h && typeof h.stop === 'function') h.stop();
    }
    this._rockFallHandles = [];
  }

  /**
   * Called once per 60.606 Hz tick after simulation update.
   * Pure 1982 Namco walk-gated C-major BGM with crisp staccato articulation.
   */
  update(machine, events) {
    for (const ev of events) {
      this._handleEvent(ev);
    }

    if (this.jingleLockTicks > 0) {
      this.jingleLockTicks--;
      this.synth.gateBgm(false);
      this._wasWalking = false;
      return;
    }

    const canPlayWalkBgm =
      !machine.paused &&
      (machine.state === GAME_STATE.PLAYING || machine.state === GAME_STATE.ROUND_INTRO_WALK);

    if (!canPlayWalkBgm) {
      this.synth.gateBgm(false);
      this._wasWalking = false;
      return;
    }

    const world = machine.getActiveWorld();
    const isWalking = Boolean(world && world.player.alive && world.player.isMoving);

    if (!isWalking) {
      this.synth.gateBgm(false);
      this._wasWalking = false;
      return;
    }

    // Taizo is actively walking/digging -> open BGM bus cleanly!
    this.synth.gateBgm(true);
    // Authentic 1982 timing: 8 ticks/step normal (132ms), 5 ticks/step on hurry-up
    const stepTicks = world.hurryUp ? 5 : 8;

    if (!this._wasWalking) {
      this.walkTickAccum = stepTicks - 1;
      this._wasWalking = true;
    }

    this.walkTickAccum++;
    if (this.walkTickAccum >= stepTicks) {
      this.walkTickAccum = 0;
      const stepSec = stepTicks / 60.606;
      const idx = this.walkStep % WALK_LEAD.length;
      const leadNote = WALK_LEAD[idx];
      const leadSpan = WALK_LEAD_SPAN[idx];
      const bassNote = WALK_BASS[idx];
      this.walkStep = (this.walkStep + 1) % WALK_LEAD.length;

      if (leadNote > 0) {
        // Crisp ~68% staccato gate on single steps so repeated G5-G5-G5 / E5-E5-E5 bounce cleanly
        const dur = stepSec * (leadSpan > 1 ? leadSpan * 0.88 : 0.68);
        this.synth.playTone({
          freq: midiToHz(leadNote),
          duration: dur,
          wave: 'wsgLead',
          gain: 0.25,
          attack: 0.002,
          release: 0.008,
          endGainRatio: leadSpan > 1 ? 0.34 : 0.20,
          bus: 'bgm',
        });
      }

      if (bassNote > 0) {
        this.synth.playTone({
          freq: midiToHz(bassNote),
          duration: stepSec * 0.68,
          wave: 'wsgBass',
          gain: 0.23,
          attack: 0.002,
          release: 0.008,
          endGainRatio: 0.14,
          bus: 'bgm',
        });
      }
    }
  }

  _playNotes(entries, stepSec, defaultWave = 'wsgLead', gain = 0.22, endGainRatio = 0.22, singleGate = 0.72) {
    for (const entry of entries) {
      const [step, midi, span = 1, wave = defaultWave, customGain = gain] = entry;
      if (midi > 0) {
        this.synth.playTone({
          freq: midiToHz(midi),
          duration: stepSec * span * (span > 1 ? 0.88 : singleGate),
          delay: step * stepSec,
          wave,
          gain: customGain,
          attack: 0.002,
          release: 0.009,
          endGainRatio: span > 1 ? 0.36 : endGainRatio,
          bus: 'sfx',
        });
      }
    }
  }

  triggerTestCue(type) {
    this.unlock();
    this._handleEvent({ type, stage: 2, count: 2 });
  }

  _handleEvent(ev) {
    switch (ev.type) {
      case 'coin_insert':
        // 01-Credit Sound (0.55s): sparkling metallic Namco wsgBell arpeggio (H1+H3=0.89)
        this._playNotes([
          [0, 80, 2], [2, 81, 1], [3, 84, 2], [5, 88, 1],
          [6, 91, 2], [8, 88, 1], [9, 84, 2], [11, 81, 1.5],
        ], 0.045, 'wsgBell', 0.24, 0.70, 0.86);
        break;

      case 'game_start':
        // 02-Game Start Music (6.34s): bright 3-octave intro + snappy C-major fanfare + punchy finish
        this.resetMusic();
        this.jingleLockTicks = 384;
        this.synth.gateBgm(false);
        this._playNotes(GAME_START_LEAD, 0.132, 'wsgLead', 0.25, 0.24, 0.70);
        this._playNotes(
          GAME_START_BASS.map(([s, m, sp]) => [s, m, sp, 'wsgBass', 0.23]),
          0.132,
          'wsgBass',
          0.23,
          0.16,
          0.68
        );
        // Punchy brassy cadence reinforcement on final G-D chord
        this._playNotes([[44, 67, 4, 'wsgOrgan', 0.14]], 0.132, 'wsgOrgan', 0.14, 0.45);
        break;

      case 'round_walk_in':
        if (this.jingleLockTicks <= 0) {
          this.resetMusic();
        }
        break;

      case 'pump_cast':
        // 22-Harpoon: sparkling piercing metallic wsgBell arpeggio D6-F#6-G6-B6 repeated 3x
        this.synth.playSteppedTone({
          freqs: HARPOON_FREQS,
          stepSec: 0.017,
          wave: 'wsgBell',
          gain: 0.24,
          endGainRatio: 0.92,
        });
        break;

      case 'pump_inflate': {
        // 23-Pumping: cutting nasal wsgBell alternating-4th chirp + bright organ descending tail
        const st = ev.stage || 1;
        const mult = st === 1 ? 0.98 : st === 2 ? 1.0 : 1.04;
        this.synth.playSteppedTone({
          freqs: PUMP_RISE_FREQS.map((f) => f * mult),
          stepSec: 0.016,
          wave: 'wsgBell',
          gain: 0.25,
          endGainRatio: 0.94,
        });
        this.synth.playSteppedTone({
          freqs: PUMP_TAIL_FREQS.map((f) => f * mult),
          stepSec: 0.018,
          delay: PUMP_RISE_FREQS.length * 0.016,
          wave: 'wsgOrgan',
          gain: 0.22,
          endGainRatio: 0.80,
        });
        break;
      }

      case 'enemy_deflate': {
        const st = ev.stage ?? 0;
        const start = 360 + st * 45;
        this.synth.playSteppedTone({
          freqs: [start, start * 0.86, start * 0.72],
          stepSec: 0.018,
          wave: 'wsgLead',
          gain: 0.09,
          endGainRatio: 0.5,
        });
        break;
      }

      case 'enemy_pop':
        // 18-Monster Blown Out (0.34s): gritty explosive onset + crunchy square+saw upward pop
        this.synth.playNoise({ duration: 0.075, gain: 0.24, startFreq: 1400, endFreq: 320, q: 0.85 });
        this.synth.playSteppedTone({
          freqs: BLOWN_OUT_FREQS,
          stepSec: 0.019,
          delay: 0.020,
          wave: 'wsgSquare',
          gain: 0.26,
          endGainRatio: 0.95,
        });
        this.synth.playSteppedTone({
          freqs: BLOWN_OUT_FREQS.map((f) => f * 2),
          stepSec: 0.019,
          delay: 0.020,
          wave: 'wsgSaw',
          gain: 0.11,
          endGainRatio: 0.95,
        });
        break;

      case 'rock_wobble':
        for (let i = 0; i < 5; i++) {
          this.synth.playTone({
            freq: i % 2 === 0 ? 183 : 151,
            duration: 0.036,
            delay: i * 0.075,
            wave: 'wsgSquare',
            gain: 0.15,
            endGainRatio: 0.4,
          });
        }
        break;

      case 'rock_fall': {
        // 20-Rock Fall (exact 0.27s tight bright stepped cascade!)
        this._stopRockFall();
        const h1 = this.synth.playSteppedTone({
          freqs: ROCK_FALL_VOICE1,
          stepSec: 0.019,
          wave: 'wsgBell',
          gain: 0.20,
          endGainRatio: 0.92,
        });
        const h2 = this.synth.playSteppedTone({
          freqs: ROCK_FALL_VOICE2,
          stepSec: 0.019,
          wave: 'wsgSquare',
          gain: 0.17,
          endGainRatio: 0.92,
        });
        this._rockFallHandles = [h1, h2].filter(Boolean);
        break;
      }

      case 'rock_land':
        // 19-Rock Dropped on the Floor (0.29s): heavy coarse LFSR crash + gritty low square thud
        this._stopRockFall();
        this.synth.playNoise({ duration: 0.28, gain: 0.30, startFreq: 1600, endFreq: 240, q: 0.75 });
        this.synth.playSteppedTone({
          freqs: ROCK_LAND_FREQS,
          stepSec: 0.019,
          wave: 'wsgSquare',
          gain: 0.25,
          endGainRatio: 0.85,
        });
        break;

      case 'rock_crush':
        // 17-Monster Squashed (0.36s): gritty low-mid crunchy stepped wsgBass squish (TRUE octave 204..635Hz!)
        this._stopRockFall();
        this.synth.playNoise({ duration: 0.09, gain: 0.22, startFreq: 1200, endFreq: 350, q: 0.9 });
        this.synth.playSteppedTone({
          freqs: SQUASHED_FREQS,
          stepSec: 0.019,
          wave: 'wsgBass',
          gain: 0.28,
          endGainRatio: 0.92,
        });
        this.synth.playSteppedTone({
          freqs: SQUASHED_FREQS.map((f) => f * 0.5),
          stepSec: 0.019,
          wave: 'wsgSaw',
          gain: 0.11,
          endGainRatio: 0.85,
        });
        break;

      case 'fygar_fire':
        // 21-Fygar Firing (0.40s): fierce raspy LFSR flame roar + crisp high metallic sizzle (NO loud chainsaw drone!)
        this.synth.playNoise({ duration: 0.39, gain: 0.32, startFreq: 3200, endFreq: 1100, q: 0.7 });
        this.synth.playSteppedTone({
          freqs: FYGAR_SIZZLE_FREQS,
          stepSec: 0.013,
          wave: 'wsgBell',
          gain: 0.14,
          endGainRatio: 0.88,
        });
        this.synth.playSteppedTone({
          freqs: FYGAR_GROWL_FREQS,
          stepSec: 0.019,
          wave: 'wsgSquare',
          gain: 0.08,
          endGainRatio: 0.85,
        });
        break;

      case 'veggie_spawn':
        this._playNotes([[0, 84, 1], [1, 88, 1], [2, 91, 1.5]], 0.055, 'wsgBell', 0.20, 0.5, 0.8);
        break;

      case 'veggie_collect':
        this._playNotes([[0, 84, 1], [1, 86, 1], [2, 88, 1], [3, 91, 1], [4, 96, 2]], 0.052, 'wsgBell', 0.24, 0.5, 0.8);
        break;

      case 'extra_life':
        // 04-Extend Music (1.40s): sparkling bright wsgBell fanfare with triumphant ringing G6
        this._playNotes([
          [0, 84, 2], [2, 86, 3], [5, 88, 3], [8, 81, 2], [10, 79, 3],
          [15, 93, 4], [20, 91, 11],
        ], 0.045, 'wsgBell', 0.26, 0.65, 0.85);
        break;

      case 'hurry_up':
        // 07-Monster Bye-Bye Music (2.12s): piercing wsgBell lead + punchy wsgBass response
        this.jingleLockTicks = 128;
        this.synth.gateBgm(false);
        this._playNotes([
          [0, 79, 1], [1, 79, 1], [2, 76, 1], [3, 79, 1],
          [4, 81, 1], [5, 83, 1], [6, 84, 1], [7, 86, 1],
          [8, 88, 1], [9, 88, 1], [10, 88, 1], [11, 88, 1],
        ], 0.135, 'wsgBell', 0.24, 0.28, 0.70);
        this._playNotes([
          [0, 60, 1], [1, 55, 1], [3, 55, 1],
          [4, 60, 1], [5, 55, 1], [7, 55, 1],
          [8, 60, 1], [9, 55, 1], [11, 55, 1],
          [12.7, 55, 0.95], [13.7, 55, 0.95], [14.7, 55, 0.95],
        ], 0.135, 'wsgBass', 0.26, 0.22, 0.72);
        break;

      case 'time_warning':
        // 16-Time Out Warning (1.59s): piercing 2-voice wsgOrgan alarm with crisp staccato gating
        this._playNotes([
          [0, 79, 1], [1, 76, 1], [2, 76, 1], [3, 76, 1],
          [4, 80, 1], [5, 76, 1], [6, 76, 1], [7, 76, 1],
          [8, 81, 1], [9, 76, 1], [10, 76, 1], [11, 76, 1],
        ], 0.135, 'wsgOrgan', 0.21, 0.30, 0.66);
        this._playNotes([
          [0, 68, 1], [1, 67, 1], [2, 68, 1], [3, 67, 1],
          [4, 68, 1], [5, 67, 1], [6, 68, 1], [7, 67, 1],
          [8, 68, 1], [9, 67, 1], [10, 68, 1], [11, 67, 1],
        ], 0.135, 'wsgOrgan', 0.22, 0.30, 0.66);
        break;

      case 'player_die':
        // 09-Monster touched DigDug (0.33s bright zap) -> 10-DigDug Disappearing (0.99s crisp 3-voice diminished cascade)
        this._stopRockFall();
        this.jingleLockTicks = 104;
        this.synth.gateBgm(false);
        this.synth.playSteppedTone({
          freqs: TOUCH_LOW_FREQS,
          stepSec: 0.018,
          wave: 'wsgSquare',
          gain: 0.20,
          endGainRatio: 0.92,
        });
        this.synth.playSteppedTone({
          freqs: TOUCH_HIGH_FREQS,
          stepSec: 0.018,
          wave: 'wsgBell',
          gain: 0.22,
          endGainRatio: 0.92,
        });
        for (const [step, m1, m2, m3] of DISAPPEAR_CHORDS) {
          const delay = 0.34 + step * 0.048;
          const dur = step >= 19 ? 0.058 : 0.039;
          for (const midi of [m1, m2, m3]) {
            this.synth.playTone({
              freq: midiToHz(midi),
              duration: dur,
              delay,
              wave: 'wsgSquare',
              gain: 0.16,
              attack: 0.002,
              release: 0.006,
              endGainRatio: 0.72,
              bus: 'sfx',
            });
          }
        }
        break;

      case 'round_clear':
        // 05-Round Clear Music (2.12s): sparkling wsgBell lead + full wsgBass counterpoint + punchy C7-C6 finish!
        this._stopRockFall();
        this.jingleLockTicks = 132;
        this.synth.gateBgm(false);
        this.resetMusic();
        this._playNotes([
          [0, 88, 1], [1, 89, 1], [2, 90, 1], [3, 91, 1.2],
          [5.5, 88, 1], [6.5, 89, 1.2],
          [8.5, 86, 1.4], [10, 88, 1.2],
          [12, 84, 1], [13, 86, 1.2],
          [15, 83, 1.4], [16.5, 84, 1.5],
          [19.5, 96, 1.4],
          [22, 84, 1.8],
        ], 0.090, 'wsgBell', 0.25, 0.26, 0.72);
        this._playNotes([
          [3.5, 55, 1.4],
          [6.8, 56, 1.4],
          [10.0, 57, 1.4],
          [13.2, 59, 1.4],
          [16.6, 60, 1.5],
          [22.2, 60, 1.8],
        ], 0.090, 'wsgBass', 0.26, 0.22, 0.74);
        break;

      case 'game_over':
        // 11-Game Over Music (2.40s): full 3-voice dramatic Namco organ + bass resolving into rich buzzy C4+C5+C6 chord!
        this._stopRockFall();
        this.jingleLockTicks = 150;
        this.synth.gateBgm(false);
        // Voice 1: Bright organ lead
        this._playNotes([
          [0, 77, 1], [1, 78, 1], [2, 79, 1], [3, 80, 2.4],
          [5.5, 81, 1], [6.5, 82, 2.4], [9, 83, 3],
          [12, 79, 1], [13, 84, 3.2], [16.5, 79, 2.4],
          [19, 84, 7.6],
        ], 0.090, 'wsgOrgan', 0.21, 0.65, 0.84);
        // Voice 2: Prominent middle harmony
        this._playNotes([
          [0, 84, 1.6], [3, 83, 2.4], [6.5, 89, 2.2],
          [10, 81, 2.0], [13, 80, 3.2], [16.5, 86, 2.4],
          [19, 72, 7.6],
        ], 0.090, 'wsgLead', 0.19, 0.65, 0.84);
        // Voice 3: Rich buzzing Namco bass root moving underneath into final C4+G4 sustain!
        this._playNotes([
          [0, 53, 2.8], [3, 56, 2.6], [6.5, 58, 2.4],
          [9, 59, 3.0], [13, 56, 3.2], [16.5, 55, 2.4],
          [19, 60, 7.6],
        ], 0.090, 'wsgBass', 0.22, 0.68, 0.86);
        break;

      case 'ui_blip':
        this.synth.playTone({ freq: 807, duration: 0.036, wave: 'wsgBell', gain: 0.15, endGainRatio: 0.4 });
        break;
    }
  }
}

export { WALK_LEAD, WALK_LEAD_SPAN, WALK_BASS, GAME_START_LEAD, GAME_START_BASS };
