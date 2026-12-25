import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SoundEngine,
  WALK_LEAD,
  WALK_LEAD_SPAN,
  WALK_BASS,
  GAME_START_LEAD,
  GAME_START_BASS,
} from '../src/audio/soundEngine.js';
import { NAMCO_A4_HZ, NAMCO_WAVETABLES, midiToHz } from '../src/audio/wsgSynth.js';
import { GAME_STATE } from '../src/core/constants.js';

function createMockSynth() {
  const calls = {
    tones: [],
    stepped: [],
    noises: [],
    gates: [],
    rockStops: 0,
  };
  return {
    calls,
    unlock() { return true; },
    setMuted() {},
    setVolume() {},
    gateBgm(open) {
      calls.gates.push(Boolean(open));
    },
    playTone(opts) {
      assert.ok(Number.isFinite(opts.freq) && opts.freq > 0, `Invalid tone freq: ${opts.freq}`);
      assert.ok(Number.isFinite(opts.duration) && opts.duration > 0, `Invalid tone duration: ${opts.duration}`);
      assert.ok(NAMCO_WAVETABLES[opts.wave], `Unknown WSG wavetable: ${opts.wave}`);
      calls.tones.push(opts);
    },
    playSteppedTone(opts) {
      assert.ok(Array.isArray(opts.freqs) && opts.freqs.length > 0, 'stepped freqs must be non-empty');
      for (const f of opts.freqs) {
        assert.ok(Number.isFinite(f) && f > 0, `Invalid stepped freq: ${f}`);
      }
      assert.ok(Number.isFinite(opts.stepSec) && opts.stepSec > 0, `Invalid stepSec: ${opts.stepSec}`);
      assert.ok(NAMCO_WAVETABLES[opts.wave], `Unknown WSG wavetable: ${opts.wave}`);
      calls.stepped.push(opts);
      return {
        stop() {
          calls.rockStops++;
        },
      };
    },
    playNoise(opts) {
      assert.ok(Number.isFinite(opts.duration) && opts.duration > 0, `Invalid noise duration: ${opts.duration}`);
      calls.noises.push(opts);
    },
  };
}

function makeMockMachine({ isMoving = false, hurryUp = false, state = GAME_STATE.PLAYING } = {}) {
  const world = {
    hurryUp,
    player: {
      alive: true,
      isMoving,
    },
  };
  return {
    paused: false,
    state,
    getActiveWorld() {
      return world;
    },
  };
}

test('Authentic 1982 Namco Dig Dug C-major walking theme, Game Start fanfare, and WSG hardware tuning', () => {
  // Hardware Namco WSG clock tuning (A4 ≈ 451 Hz)
  assert.equal(NAMCO_A4_HZ, 451.0);
  assert.ok(Math.abs(midiToHz(79) - 803.6) < 5, 'G5 matches ~804-807 Hz arcade pitch');

  // 64-step (8-bar) C-major walking loop matching 03-DigDug Walking
  assert.equal(WALK_LEAD.length, 64);
  assert.equal(WALK_LEAD_SPAN.length, 64);
  assert.equal(WALK_BASS.length, 64);

  // Phrase A1: F#5-G5-G5-G5 over chromatic descending bass C4-G4 / B3-G4 / Bb3-G4 / A3-G4
  assert.deepEqual(WALK_LEAD.slice(0, 4), [78, 79, 79, 79]);
  assert.deepEqual(WALK_BASS.slice(0, 4), [60, 67, 60, 67]);
  assert.equal(WALK_BASS[4], 59);  // B3
  assert.equal(WALK_BASS[8], 58);  // A#3
  assert.equal(WALK_BASS[12], 57); // A3
  assert.equal(WALK_BASS[16], 56); // G#3 turnaround

  // Phrase A2: drops a third to D#5-E5-E5-E5
  assert.deepEqual(WALK_LEAD.slice(32, 36), [75, 76, 76, 76]);

  // Game Start Music: 3 descending F#-G-G-G octaves + C-major bouncy fanfare
  assert.equal(GAME_START_LEAD[0][1], 78); // F#5
  assert.equal(GAME_START_LEAD[4][1], 66); // F#4
  assert.equal(GAME_START_LEAD[8][1], 54); // F#3
  assert.ok(GAME_START_BASS.length >= 30);

  // All 4-bit Namco wavetables are 32 samples in range 0..15
  for (const [name, table] of Object.entries(NAMCO_WAVETABLES)) {
    assert.equal(table.length, 32, `${name} must have 32 samples`);
    for (const v of table) {
      assert.ok(Number.isInteger(v) && v >= 0 && v <= 15, `${name} sample out of 4-bit range: ${v}`);
    }
  }
});

test('Walk-gated BGM plays only while moving, pauses cleanly, and emits zero digging static', () => {
  const engine = new SoundEngine();
  const mock = createMockSynth();
  engine.synth = mock;

  // Standing still: BGM stays gated shut and emits no tones
  const idleMachine = makeMockMachine({ isMoving: false });
  for (let i = 0; i < 16; i++) {
    engine.update(idleMachine, []);
  }
  assert.equal(mock.calls.tones.length, 0);
  assert.equal(mock.calls.noises.length, 0);
  assert.ok(mock.calls.gates.every((g) => g === false));

  // Start walking: at 8 ticks/step, 25 ticks plays steps 0, 1, 2, 3 (4 steps)
  const walkMachine = makeMockMachine({ isMoving: true });
  for (let i = 0; i < 25; i++) {
    engine.update(walkMachine, []);
  }
  assert.equal(engine.walkStep, 4, 'Should advance 4 steps in 25 ticks at 8 ticks/step');
  assert.equal(mock.calls.noises.length, 0, 'Must NOT emit artificial digging static noise');

  // Stop walking: BGM pauses without resetting walkStep
  const savedStep = engine.walkStep;
  const tonesBeforePause = mock.calls.tones.length;
  for (let i = 0; i < 12; i++) {
    engine.update(idleMachine, []);
  }
  assert.equal(mock.calls.tones.length, tonesBeforePause);
  assert.equal(engine.walkStep, savedStep);
  assert.equal(mock.calls.gates.at(-1), false);

  // Resume walking: immediately picks up from savedStep
  engine.update(walkMachine, []);
  assert.equal(engine.walkStep, savedStep + 1);
  assert.equal(mock.calls.gates.at(-1), true);
});

test('Hurry-up mode speeds up walk tempo (5 vs 8 ticks/step)', () => {
  const normalEngine = new SoundEngine();
  normalEngine.synth = createMockSynth();

  const hurryEngine = new SoundEngine();
  hurryEngine.synth = createMockSynth();

  const normalMachine = makeMockMachine({ isMoving: true, hurryUp: false });
  const hurryMachine = makeMockMachine({ isMoving: true, hurryUp: true });

  for (let i = 0; i < 40; i++) {
    normalEngine.update(normalMachine, []);
    hurryEngine.update(hurryMachine, []);
  }

  assert.equal(normalEngine.walkStep, 5);
  assert.equal(hurryEngine.walkStep, 8);
});

test('All authentic 1982 arcade SFX cues execute cleanly and rock_land/rock_crush choke rock_fall', () => {
  const engine = new SoundEngine();
  const mock = createMockSynth();
  engine.synth = mock;

  const allEvents = [
    { type: 'coin_insert' },
    { type: 'game_start' },
    { type: 'round_walk_in' },
    { type: 'pump_cast' },
    { type: 'pump_inflate', stage: 1 },
    { type: 'pump_inflate', stage: 2 },
    { type: 'pump_inflate', stage: 3 },
    { type: 'enemy_deflate', stage: 1 },
    { type: 'enemy_pop' },
    { type: 'rock_wobble' },
    { type: 'rock_fall' },
    { type: 'rock_land' },
    { type: 'rock_fall' },
    { type: 'rock_crush', count: 2 },
    { type: 'fygar_fire' },
    { type: 'veggie_spawn' },
    { type: 'veggie_collect' },
    { type: 'extra_life' },
    { type: 'hurry_up' },
    { type: 'time_warning' },
    { type: 'player_die' },
    { type: 'round_clear' },
    { type: 'game_over' },
    { type: 'ui_blip' },
  ];

  const machine = makeMockMachine({ isMoving: false });
  engine.update(machine, allEvents);

  assert.ok(mock.calls.tones.length > 100);
  assert.ok(mock.calls.stepped.length >= 15);
  assert.ok(mock.calls.noises.length >= 4);
  // Each rock_fall has 2 voice handles; rock_land + rock_crush choke both sets (4 stops)
  assert.ok(mock.calls.rockStops >= 4, 'rock_land and rock_crush must choke both rock_fall voices');
});
