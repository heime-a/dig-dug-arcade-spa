import { NamcoWsgSynth, midiToHz } from './wsgSynth.js';
import { GAME_STATE } from '../core/constants.js';

const R = 0; // rest

// True 3-Voice Namco WSG Walking March (bouncy, syncopated 1982 arcade rhythm in C major)
// Advances ONLY while Taizo is actively walking/digging — including Round 1 walk-in!
const WALK_LEAD = [
  // Bar 1-2: Iconic bouncy syncopated hook
  76, R, 72, R, 76, 79, R, 76,
  74, R, 71, R, 74, 77, R, 74,
  // Bar 3-4: Quirky rising step & crisp turn
  76, R, 72, 76, 79, 81, 79, 76,
  74, 76, 74, 71, 72, R, R, R,
  // Bar 5-6: Playful upbeat B-phrase
  79, R, 76, R, 81, R, 79, 76,
  77, R, 74, R, 79, R, 74, R,
  // Bar 7-8: Zippy cadence back to top
  76, 79, 84, R, 81, 79, 76, 74,
  72, 76, 74, 71, 72, R, R, R,
];

// Voice 2: Tight staccato 3rd/6th chordal bounce
const WALK_HARM = [
  72, R, 67, R, 72, 76, R, 72,
  71, R, 67, R, 71, 74, R, 71,
  72, R, 67, 72, 76, 77, 76, 72,
  71, 72, 71, 67, 67, R, R, R,
  76, R, 72, R, 77, R, 76, 72,
  74, R, 71, R, 74, R, 71, R,
  72, 76, 79, R, 77, 76, 72, 71,
  67, 72, 71, 67, 67, R, R, R,
];

// Voice 3: Bouncy walking bassline with chromatic pickups & octave hops
const WALK_BASS = [
  48, R, 52, R, 55, R, 57, 55,
  50, R, 53, R, 55, R, 59, 55,
  48, R, 52, 55, 53, R, 52, R,
  50, R, 55, 59, 48, R, 55, R,
  48, R, 55, 52, 53, R, 57, 60,
  50, R, 55, 53, 55, R, 59, 55,
  48, R, 52, 55, 53, R, 50, 53,
  55, R, 59, 55, 48, R, 55, R,
];

// Long 0.72s stepped descending warble for tall rock falls (choked immediately on impact!)
const ROCK_FALL_FREQS = [
  560, 535, 510, 528, 490, 465, 440, 458,
  420, 395, 370, 388, 352, 330, 308, 324,
  292, 272, 252, 266, 238, 220, 204, 216,
  192, 178, 166, 174, 156, 144, 134, 140,
  128, 120, 114, 108, 102,  96,  92,  88,
];

export class SoundEngine {
  constructor() {
    this.synth = new NamcoWsgSynth();
    this.walkStep = 0;
    this.walkTickAccum = 0;
    this.digTickAccum = 0;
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
    this.walkTickAccum = 0;
    this.digTickAccum = 0;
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
   * Zero-latency walk-gating + tactile dirt-digging tick + dynamic arcade groove articulation.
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

    // Subtle tactile dirt-digging tick when carving fresh earth (distinct from open tunnels)
    if (world.player.isDigging) {
      this.digTickAccum++;
      if (this.digTickAccum >= 8) {
        this.digTickAccum = 0;
        this.synth.playNoise({
          duration: 0.016,
          gain: 0.045,
          startFreq: 1400,
          endFreq: 680,
          q: 2.0,
          bus: 'sfx',
        });
      }
    }

    // Taizo is actively walking/digging -> open BGM bus!
    this.synth.gateBgm(true);
    const stepTicks = world.hurryUp ? 5 : 7;

    if (!this._wasWalking) {
      this.walkTickAccum = stepTicks - 1;
      this._wasWalking = true;
    }

    this.walkTickAccum++;
    if (this.walkTickAccum >= stepTicks) {
      this.walkTickAccum = 0;
      const transpose = world.hurryUp ? 2 : 0;
      const idx = this.walkStep % WALK_LEAD.length;
      const nextIdx = (idx + 1) % WALK_LEAD.length;
      const leadNote = WALK_LEAD[idx];
      const harmNote = WALK_HARM[idx];
      const bassNote = WALK_BASS[idx];

      // Dynamic arcade articulation: crisp 0.56 staccato on rapid hops, 0.86 punch before rests
      const followedByRest = WALK_LEAD[nextIdx] === R;
      const gateRatio = followedByRest ? 0.86 : 0.58;
      const stepDur = stepTicks / 60.606;

      if (leadNote > 0) {
        this.synth.playTone({
          freq: midiToHz(leadNote + transpose),
          duration: stepDur * gateRatio,
          wave: 'namcoLead',
          gain: 0.16,
          bus: 'bgm',
        });
      }
      if (harmNote > 0) {
        this.synth.playTone({
          freq: midiToHz(harmNote + transpose),
          duration: stepDur * Math.min(0.76, gateRatio),
          wave: 'clarinet',
          gain: 0.085,
          bus: 'bgm',
        });
      }
      if (bassNote > 0) {
        const bassGate = WALK_BASS[nextIdx] === R ? 0.84 : 0.62;
        this.synth.playTone({
          freq: midiToHz(bassNote + transpose),
          duration: stepDur * bassGate,
          wave: 'triangle',
          gain: 0.145,
          bus: 'bgm',
        });
      }
      this.walkStep = (this.walkStep + 1) % WALK_LEAD.length;
    }
  }

  _playSequence(notes, stepSec, wave = 'namcoLead', gain = 0.2, gateRatio = 0.82) {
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
    this._handleEvent({ type, stage: 3, count: 2 });
  }

  _handleEvent(ev) {
    switch (ev.type) {
      case 'coin_insert':
        this._playSequence([76, 81], 0.055, 'namcoOrgan', 0.24);
        break;

      case 'game_start':
        this.resetMusic();
        this.jingleLockTicks = 78;
        this.synth.gateBgm(false);
        this._playSequence([60, 64, 67, 72, 67, 72, 76, 79], 0.105, 'namcoLead', 0.20, 0.8);
        this._playSequence([55, 60, 64, 67, 64, 67, 72, 76], 0.105, 'reed', 0.11, 0.8);
        this._playSequence([48, 52, 55, 60, 55, 60, 64, 67], 0.105, 'triangle', 0.14, 0.85);
        break;

      case 'round_walk_in':
        this.resetMusic();
        this.jingleLockTicks = 0;
        break;

      case 'pump_cast':
        this.synth.playNoise({ duration: 0.026, gain: 0.14, startFreq: 2600, endFreq: 1200, q: 1.8 });
        this.synth.playSteppedTone({
          freqs: [520, 760, 1080, 920],
          stepSec: 0.016,
          wave: 'pulse25',
          gain: 0.18,
        });
        break;

      case 'pump_inflate': {
        const st = ev.stage || 1;
        const base = st === 1 ? 280 : st === 2 ? 390 : 520;
        this.synth.playSteppedTone({
          freqs: [base, base * 1.12, base * 1.26, base * 1.42, base * 1.58],
          stepSec: 0.017,
          wave: 'clarinet',
          gain: 0.23,
        });
        // Stage 3 tension: tense high dual-voice WSG shimmer signaling imminent burst!
        if (st >= 3) {
          this.synth.playSteppedTone({
            freqs: [base * 1.5, base * 1.75, base * 2.0, base * 2.25, base * 2.45],
            stepSec: 0.017,
            wave: 'pulse25',
            gain: 0.13,
          });
        }
        break;
      }

      case 'enemy_deflate': {
        // Subtle downward elastic sigh when inflated enemy steps down
        const st = ev.stage ?? 0;
        const start = 340 + st * 55;
        this.synth.playSteppedTone({
          freqs: [start, start * 0.86, start * 0.72],
          stepSec: 0.022,
          wave: 'sine',
          gain: 0.08,
        });
        break;
      }

      case 'enemy_pop':
        this.synth.playSteppedTone({
          freqs: [640, 980, 1480],
          stepSec: 0.012,
          wave: 'pulse25',
          gain: 0.22,
        });
        this.synth.playNoise({ duration: 0.12, delay: 0.025, gain: 0.30, startFreq: 3200, endFreq: 420, q: 0.9 });
        this._playSequence([79, 84], 0.045, 'namcoOrgan', 0.18, 0.75);
        break;

      case 'rock_wobble':
        this.synth.playSteppedTone({ freqs: [148, 132, 118, 132], stepSec: 0.026, delay: 0, wave: 'reed', gain: 0.16 });
        this.synth.playSteppedTone({ freqs: [140, 124, 110, 124], stepSec: 0.026, delay: 0.15, wave: 'reed', gain: 0.17 });
        this.synth.playSteppedTone({ freqs: [130, 115, 100, 115], stepSec: 0.026, delay: 0.30, wave: 'reed', gain: 0.18 });
        break;

      case 'rock_fall':
        this._stopRockFall();
        this._rockFallHandle = this.synth.playSteppedTone({
          freqs: ROCK_FALL_FREQS,
          stepSec: 0.018,
          wave: 'clarinet',
          gain: 0.19,
        });
        break;

      case 'rock_land':
        this._stopRockFall();
        this.synth.playNoise({ duration: 0.20, gain: 0.28, startFreq: 780, endFreq: 110, q: 1.0 });
        break;

      case 'rock_crush':
        this._stopRockFall();
        this.synth.playNoise({ duration: 0.22, gain: 0.32, startFreq: 960, endFreq: 120, q: 0.9 });
        this._playSequence([72, 76, 79, 84, 88], 0.055, 'namcoOrgan', 0.22, 0.82);
        this._playSequence([67, 72, 76, 79, 84], 0.055, 'namcoLead', 0.14, 0.82);
        break;

      case 'fygar_fire':
        this.synth.playNoise({ duration: 0.36, gain: 0.28, startFreq: 3200, endFreq: 680, q: 1.3 });
        this.synth.playNoise({ duration: 0.28, delay: 0.06, gain: 0.20, startFreq: 1600, endFreq: 340, q: 1.1 });
        this.synth.playSteppedTone({
          freqs: [220, 195, 210, 180, 160, 175, 145, 125, 110, 95],
          stepSec: 0.032,
          wave: 'namcoLead',
          gain: 0.12,
        });
        break;

      case 'veggie_spawn':
        this._playSequence([72, 76, 79, 84], 0.045, 'namcoOrgan', 0.16);
        break;

      case 'veggie_collect':
        this._playSequence([72, 76, 79, 84, 88, 91], 0.05, 'namcoOrgan', 0.24);
        break;

      case 'extra_life':
        this._playSequence([72, 76, 79, 84, 79, 84, 88], 0.068, 'namcoOrgan', 0.24);
        this._playSequence([60, 64, 67, 72, 67, 72, 76], 0.068, 'triangle', 0.15);
        break;

      case 'hurry_up':
        this.jingleLockTicks = 58;
        this.synth.gateBgm(false);
        this._playSequence([74, 77, 81, 86, 81, 86, 74, 77, 81, 86, 89, 86], 0.075, 'pulse25', 0.22, 0.78);
        this._playSequence([62, 65, 69, 74, 69, 74, 62, 65, 69, 74, 77, 74], 0.075, 'reed', 0.13, 0.78);
        break;

      case 'player_die':
        this._stopRockFall();
        this.jingleLockTicks = 108;
        this.synth.gateBgm(false);
        this.synth.playSteppedTone({
          freqs: [880, 740, 820, 680, 760, 620, 690, 560, 620, 500, 550, 440, 490, 390, 430, 340],
          stepSec: 0.032,
          wave: 'namcoLead',
          gain: 0.22,
        });
        [72, 71, 69, 67, 64, 60].forEach((m, i) => {
          this.synth.playTone({ freq: midiToHz(m), duration: i === 5 ? 0.28 : 0.10, delay: 0.58 + i * 0.115, wave: 'reed', gain: 0.22 });
          this.synth.playTone({ freq: midiToHz(m - 12), duration: i === 5 ? 0.28 : 0.10, delay: 0.58 + i * 0.115, wave: 'triangle', gain: 0.14 });
        });
        break;

      case 'round_clear':
        this._stopRockFall();
        this.jingleLockTicks = 108;
        this.synth.gateBgm(false);
        this.resetMusic();
        this._playSequence([72, 74, 76, 79, 76, 79, 84, R, 84], 0.095, 'namcoLead', 0.22, 0.85);
        this._playSequence([67, 71, 72, 76, 72, 76, 79, R, 79], 0.095, 'reed', 0.12, 0.85);
        this._playSequence([60, 62, 64, 67, 64, 67, 72, R, 72], 0.095, 'triangle', 0.15, 0.88);
        break;

      case 'game_over':
        this._stopRockFall();
        this.jingleLockTicks = 120;
        this.synth.gateBgm(false);
        this._playSequence([72, 71, 69, 67, 65, 64, 62, 60], 0.125, 'reed', 0.22, 0.88);
        this._playSequence([60, 59, 57, 55, 53, 52, 50, 48], 0.125, 'triangle', 0.14, 0.88);
        break;

      case 'ui_blip':
        this.synth.playTone({ freq: 720, duration: 0.035, wave: 'pulse25', gain: 0.14 });
        break;
    }
  }
}
