import { NamcoWsgSynth, midiToHz } from './wsgSynth.js';
import { GAME_STATE } from '../core/constants.js';

const R = 0; // rest

// ============================================================================
// AUTHENTIC 1982 NAMCO DIG DUG WALKING THEME (Yuriko Keino — Key of G Major)
// Iconic chromatic pedal hook:
//   Pickup:   D5 - F5 - F#5 - G5
//   Bar 1-4:  (D5-G5 x2) -> (C#5-G5 x2) -> (C5-G5 x2) -> (B4-G5 x2)
//   Bar 5-8:  (E5-D5 bounce x4) -> E5(hold)-D5 -> turnaround back to D5-G5!
// Advances ONLY while Taizo is actively moving (including Round 1 walk-in!).
// ============================================================================

// Short 4-step pickup played once when starting a fresh round
const WALK_PICKUP_LEAD = [74, 77, 78, 79]; // D5, F5, F#5, G5
const WALK_PICKUP_BASS = [50, 53, 54, 55]; // D3, F3, F#3, G3

// 64-step (8-bar) main looping walking theme in G Major (1 step = 1 eighth-note)
const WALK_LEAD = [
  // Bar 1: G major  (D5 - G5, D5 - G5)
  74, 79, R, 74, 79, R, 74, 79,
  // Bar 2: G/F#     (C#5 - G5, C#5 - G5)
  73, 79, R, 73, 79, R, 73, 79,
  // Bar 3: G7/F     (C5 - G5, C5 - G5)
  72, 79, R, 72, 79, R, 72, 79,
  // Bar 4: Em/G     (B4 - G5, B4 - G5)
  71, 79, R, 71, 79, R, 71, R,
  // Bar 5-6: Iconic bouncy E5-D5 playful trill
  76, 74, R, 76, 74, R, 76, 74,
  R,  76, 74, R, 76, 76, R, 74,
  // Bar 7-8: Upbeat Namco turnaround resolving into loop
  72, 74, 76, 79, 76, 74, 72, 71,
  69, 71, 72, 74, 71, R, 74, R,
];

// Voice 2: Subtle staccato arcade harmony counter-rhythm
const WALK_HARM = [
  67, 71, R, 67, 71, R, 67, 71,
  66, 71, R, 66, 71, R, 66, 71,
  65, 71, R, 65, 71, R, 65, 71,
  64, 71, R, 64, 71, R, 64, R,
  72, 71, R, 72, 71, R, 72, 71,
  R,  72, 71, R, 72, 72, R, 71,
  69, 71, 72, 74, 72, 71, 69, 67,
  66, 67, 69, 71, 67, R, 66, R,
];

// Voice 3: Classic bouncy chromatic-descent walking bassline
const WALK_BASS = [
  55, R, 62, R, 55, R, 62, R,
  54, R, 62, R, 54, R, 62, R,
  53, R, 62, R, 53, R, 62, R,
  52, R, 59, R, 52, R, 55, R,
  48, R, 55, R, 48, R, 55, R,
  50, R, 57, R, 50, R, 57, R,
  48, R, 52, R, 55, R, 52, R,
  50, R, 54, R, 55, R, 50, R,
];

// Smooth stepped descending slide whistle for falling rocks (choked immediately on impact)
const ROCK_FALL_FREQS = Array.from({ length: 42 }, (_, i) => {
  const ratio = i / 41;
  return Math.round(880 * Math.pow(170 / 880, ratio));
});

export class SoundEngine {
  constructor() {
    this.synth = new NamcoWsgSynth();
    this.walkStep = 0;
    this.inPickup = true;
    this.walkTickAccum = 0;
    this.jingleLockTicks = 0;
    this._wasWalking = false;
    this._rockFallHandle = null;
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
    this.inPickup = true;
    this.walkTickAccum = 0;
    this._wasWalking = false;
    this._stopRockFall();
  }

  _stopRockFall() {
    if (this._rockFallHandle) {
      this._rockFallHandle.stop();
      this._rockFallHandle = null;
    }
  }

  /**
   * Called once per 60.606 Hz tick after simulation update.
   * Pure Namco 1982 walk-gated BGM (zero artificial digging static noise!).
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
    // Authentic crisp tempo: 6 ticks/step (~151 BPM eighth notes), 4 ticks/step on hurry-up!
    const stepTicks = world.hurryUp ? 4 : 6;

    if (!this._wasWalking) {
      this.walkTickAccum = stepTicks - 1;
      this._wasWalking = true;
    }

    this.walkTickAccum++;
    if (this.walkTickAccum >= stepTicks) {
      this.walkTickAccum = 0;
      const transpose = world.hurryUp ? 2 : 0;
      const stepDur = stepTicks / 60.606;

      let leadNote = R;
      let harmNote = R;
      let bassNote = R;
      let gateRatio = 0.64;

      if (this.inPickup) {
        leadNote = WALK_PICKUP_LEAD[this.walkStep];
        bassNote = WALK_PICKUP_BASS[this.walkStep];
        gateRatio = 0.72;
        this.walkStep++;
        if (this.walkStep >= WALK_PICKUP_LEAD.length) {
          this.inPickup = false;
          this.walkStep = 0;
        }
      } else {
        const idx = this.walkStep % WALK_LEAD.length;
        const nextIdx = (idx + 1) % WALK_LEAD.length;
        leadNote = WALK_LEAD[idx];
        harmNote = WALK_HARM[idx];
        bassNote = WALK_BASS[idx];
        gateRatio = WALK_LEAD[nextIdx] === R ? 0.82 : 0.60;
        this.walkStep = (this.walkStep + 1) % WALK_LEAD.length;
      }

      if (leadNote > 0) {
        this.synth.playTone({
          freq: midiToHz(leadNote + transpose),
          duration: stepDur * gateRatio,
          wave: 'clarinet',
          gain: 0.17,
          bus: 'bgm',
        });
      }
      if (harmNote > 0) {
        this.synth.playTone({
          freq: midiToHz(harmNote + transpose),
          duration: stepDur * 0.55,
          wave: 'reed',
          gain: 0.065,
          bus: 'bgm',
        });
      }
      if (bassNote > 0) {
        this.synth.playTone({
          freq: midiToHz(bassNote + transpose),
          duration: stepDur * 0.74,
          wave: 'triangle',
          gain: 0.14,
          bus: 'bgm',
        });
      }
    }
  }

  _playSequence(notes, stepSec, wave = 'clarinet', gain = 0.2, gateRatio = 0.82) {
    notes.forEach((midi, idx) => {
      if (midi > 0) {
        this.synth.playTone({
          freq: midiToHz(midi),
          duration: stepSec * gateRatio,
          delay: idx * stepSec,
          wave,
          gain,
          bus: 'sfx',
        });
      }
    });
  }

  triggerTestCue(type) {
    this.unlock();
    this._handleEvent({ type, stage: 2, count: 2 });
  }

  _handleEvent(ev) {
    switch (ev.type) {
      case 'coin_insert':
        // Crisp 2-tone Namco coin chime
        this._playSequence([79, 86], 0.055, 'pulse25', 0.22, 0.75);
        break;

      case 'game_start':
        this.resetMusic();
        this.jingleLockTicks = 66;
        this.synth.gateBgm(false);
        // Classic bright G-major Namco game-start intro fanfare
        this._playSequence([67, 71, 74, 79, 76, 74, 79, R], 0.10, 'clarinet', 0.21, 0.78);
        this._playSequence([55, 59, 62, 67, 64, 62, 67, R], 0.10, 'triangle', 0.14, 0.82);
        break;

      case 'round_walk_in':
        this.resetMusic();
        this.jingleLockTicks = 0; // Walking theme plays immediately as Taizo walks in!
        break;

      case 'pump_cast':
        // Dry crisp mechanical harpoon flick ("pfft-zip!")
        this.synth.playSteppedTone({
          freqs: [460, 680, 920],
          stepSec: 0.015,
          wave: 'pulse25',
          gain: 0.15,
        });
        break;

      case 'pump_inflate': {
        // Authentic rubbery bicycle-pump squeak ("bwoop!") climbing higher on pump 1 -> 2 -> 3
        const st = ev.stage || 1;
        const base = st === 1 ? 260 : st === 2 ? 360 : 480;
        this.synth.playSteppedTone({
          freqs: [base, base * 1.25, base * 1.55, base * 1.85, base * 1.50, base * 1.25],
          stepSec: 0.016,
          wave: 'clarinet',
          gain: 0.22,
        });
        break;
      }

      case 'enemy_deflate': {
        const st = ev.stage ?? 0;
        const start = 330 + st * 50;
        this.synth.playSteppedTone({
          freqs: [start, start * 0.85, start * 0.70],
          stepSec: 0.020,
          wave: 'sine',
          gain: 0.075,
        });
        break;
      }

      case 'enemy_pop':
        // Authentic sharp cartoon balloon POP ("BO-POP!") — no cheesy musical triad!
        this.synth.playSteppedTone({
          freqs: [280, 520, 960, 1420],
          stepSec: 0.010,
          wave: 'pulse25',
          gain: 0.24,
        });
        this.synth.playNoise({
          duration: 0.095,
          delay: 0.028,
          gain: 0.30,
          startFreq: 2400,
          endFreq: 320,
          q: 0.85,
        });
        break;

      case 'rock_wobble':
        // Rapid rhythmic dry boulder rattle ("tk-tk-tk-tk")
        for (let i = 0; i < 6; i++) {
          this.synth.playTone({
            freq: i % 2 === 0 ? 155 : 128,
            duration: 0.042,
            delay: i * 0.072,
            wave: 'pulse25',
            gain: 0.15,
          });
        }
        break;

      case 'rock_fall':
        // Classic smooth-stepped descending slide-whistle ("wheeeeeooow...")
        this._stopRockFall();
        this._rockFallHandle = this.synth.playSteppedTone({
          freqs: ROCK_FALL_FREQS,
          stepSec: 0.017,
          wave: 'sine',
          gain: 0.19,
        });
        break;

      case 'rock_land':
        this._stopRockFall();
        this.synth.playNoise({ duration: 0.16, gain: 0.26, startFreq: 680, endFreq: 110, q: 1.0 });
        break;

      case 'rock_crush':
        this._stopRockFall();
        this.synth.playNoise({ duration: 0.18, gain: 0.30, startFreq: 840, endFreq: 115, q: 0.9 });
        // Crisp joyful ascending arcade crush reward arpeggio
        this._playSequence([74, 78, 79, 83, 86], 0.052, 'clarinet', 0.22, 0.8);
        break;

      case 'fygar_fire':
        // Raw raspy arcade dragon flame roar ("FSHHHHHH!")
        this.synth.playNoise({ duration: 0.34, gain: 0.28, startFreq: 3000, endFreq: 520, q: 1.1 });
        this.synth.playNoise({ duration: 0.26, delay: 0.07, gain: 0.18, startFreq: 1500, endFreq: 280, q: 1.0 });
        break;

      case 'veggie_spawn':
        this._playSequence([74, 79, 83], 0.045, 'pulse25', 0.15);
        break;

      case 'veggie_collect':
        this._playSequence([74, 79, 83, 86, 91], 0.048, 'pulse25', 0.22);
        break;

      case 'extra_life':
        this._playSequence([74, 79, 83, 86, 83, 86, 91], 0.068, 'clarinet', 0.24);
        this._playSequence([62, 67, 71, 74, 71, 74, 79], 0.068, 'triangle', 0.15);
        break;

      case 'hurry_up':
        // Iconic dramatic 8-note urgent gallop alert before double-time walking march!
        this.jingleLockTicks = 56;
        this.synth.gateBgm(false);
        this._playSequence([79, 79, 79, 86, 78, 78, 78, 85, 79, 83, 86], 0.072, 'pulse25', 0.22, 0.72);
        this._playSequence([67, 67, 67, 74, 66, 66, 66, 73, 67, 71, 74], 0.072, 'reed', 0.13, 0.72);
        break;

      case 'player_die':
        this._stopRockFall();
        this.jingleLockTicks = 104;
        this.synth.gateBgm(false);
        // Descending dizzy warble + classic arcade death cadence
        this.synth.playSteppedTone({
          freqs: [820, 720, 780, 660, 720, 600, 660, 540, 600, 480, 540, 420, 480, 360],
          stepSec: 0.032,
          wave: 'clarinet',
          gain: 0.21,
        });
        [71, 70, 69, 67, 64, 62].forEach((m, i) => {
          this.synth.playTone({ freq: midiToHz(m), duration: i === 5 ? 0.26 : 0.095, delay: 0.50 + i * 0.11, wave: 'reed', gain: 0.21 });
          this.synth.playTone({ freq: midiToHz(m - 12), duration: i === 5 ? 0.26 : 0.095, delay: 0.50 + i * 0.11, wave: 'triangle', gain: 0.14 });
        });
        break;

      case 'round_clear':
        this._stopRockFall();
        this.jingleLockTicks = 100;
        this.synth.gateBgm(false);
        this.resetMusic();
        // Joyful Namco G-major round clear cadence
        this._playSequence([79, 78, 79, 81, 83, 86, R, 86], 0.095, 'clarinet', 0.22, 0.82);
        this._playSequence([67, 66, 67, 69, 71, 74, R, 74], 0.095, 'triangle', 0.15, 0.86);
        break;

      case 'game_over':
        this._stopRockFall();
        this.jingleLockTicks = 115;
        this.synth.gateBgm(false);
        this._playSequence([79, 78, 76, 74, 72, 71, 69, 67], 0.125, 'reed', 0.21, 0.85);
        this._playSequence([67, 66, 64, 62, 60, 59, 57, 55], 0.125, 'triangle', 0.14, 0.85);
        break;

      case 'ui_blip':
        this.synth.playTone({ freq: 740, duration: 0.035, wave: 'pulse25', gain: 0.13 });
        break;
    }
  }
}

export { WALK_LEAD, WALK_BASS, WALK_PICKUP_LEAD };
