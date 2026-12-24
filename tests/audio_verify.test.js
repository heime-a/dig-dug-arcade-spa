import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SoundEngine,
  WALK_LEAD,
  WALK_BASS,
  WALK_PICKUP_LEAD,
} from '../src/audio/soundEngine.js';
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
      calls.tones.push(opts);
    },
    playSteppedTone(opts) {
      assert.ok(Array.isArray(opts.freqs) && opts.freqs.length > 0, 'stepped freqs must be non-empty');
      for (const f of opts.freqs) {
        assert.ok(Number.isFinite(f) && f > 0, `Invalid stepped freq: ${f}`);
      }
      assert.ok(Number.isFinite(opts.stepSec) && opts.stepSec > 0, `Invalid stepSec: ${opts.stepSec}`);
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

test('Authentic 1982 Dig Dug G-major chromatic pedal melody & pickup', () => {
  // Pickup: D5 - F5 - F#5 - G5
  assert.deepEqual(WALK_PICKUP_LEAD, [74, 77, 78, 79]);

  // 64-step (8-bar) main walking loop
  assert.equal(WALK_LEAD.length, 64);
  assert.equal(WALK_BASS.length, 64);

  // Iconic chromatic descending pedal motif: (D5-G5) -> (C#5-G5) -> (C5-G5) -> (B4-G5)
  assert.deepEqual(WALK_LEAD.slice(0, 2), [74, 79]);   // Bar 1: D5 -> G5
  assert.deepEqual(WALK_LEAD.slice(8, 10), [73, 79]);  // Bar 2: C#5 -> G5
  assert.deepEqual(WALK_LEAD.slice(16, 18), [72, 79]); // Bar 3: C5 -> G5
  assert.deepEqual(WALK_LEAD.slice(24, 26), [71, 79]); // Bar 4: B4 -> G5

  // Descending chromatic bassline anchor (G3 -> F#3 -> F3 -> E3)
  assert.equal(WALK_BASS[0], 55);
  assert.equal(WALK_BASS[8], 54);
  assert.equal(WALK_BASS[16], 53);
  assert.equal(WALK_BASS[24], 52);

  // Bar 5 bouncy E5-D5 trill
  assert.deepEqual(WALK_LEAD.slice(32, 34), [76, 74]);
});

test('Walk-gated BGM plays only while moving, pauses cleanly, and emits zero digging static', () => {
  const engine = new SoundEngine();
  const mock = createMockSynth();
  engine.synth = mock;

  // Standing still: BGM stays gated shut and emits no tones
  const idleMachine = makeMockMachine({ isMoving: false });
  for (let i = 0; i < 12; i++) {
    engine.update(idleMachine, []);
  }
  assert.equal(mock.calls.tones.length, 0);
  assert.equal(mock.calls.noises.length, 0);
  assert.ok(mock.calls.gates.every((g) => g === false));

  // Start walking: plays all 4 pickup notes + first 2 notes of main loop (6 steps * 6 ticks = 36 ticks)
  const walkMachine = makeMockMachine({ isMoving: true });
  for (let i = 0; i < 31; i++) {
    engine.update(walkMachine, []);
  }
  assert.equal(engine.inPickup, false, 'Should transition from pickup into main loop after 4 steps');
  assert.equal(engine.walkStep, 2, 'Should advance 2 steps into WALK_LEAD');
  assert.equal(mock.calls.noises.length, 0, 'Must NOT emit artificial digging static noise');

  // Stop walking: BGM pauses without resetting walkStep
  const savedStep = engine.walkStep;
  const tonesBeforePause = mock.calls.tones.length;
  for (let i = 0; i < 10; i++) {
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

test('Hurry-up mode speeds up walk tempo and transposes melody upward', () => {
  const normalEngine = new SoundEngine();
  const normalMock = createMockSynth();
  normalEngine.synth = normalMock;
  normalEngine.inPickup = false;

  const hurryEngine = new SoundEngine();
  const hurryMock = createMockSynth();
  hurryEngine.synth = hurryMock;
  hurryEngine.inPickup = false;

  const normalMachine = makeMockMachine({ isMoving: true, hurryUp: false });
  const hurryMachine = makeMockMachine({ isMoving: true, hurryUp: true });

  for (let i = 0; i < 24; i++) {
    normalEngine.update(normalMachine, []);
    hurryEngine.update(hurryMachine, []);
  }

  assert.ok(hurryEngine.walkStep > normalEngine.walkStep, 'Hurry-up must advance more steps in same ticks');
  assert.ok(hurryMock.calls.tones[0].freq > normalMock.calls.tones[0].freq, 'Hurry-up must transpose pitch upward');
});

test('All arcade SFX cues execute cleanly and rock_land chokes rock_fall', () => {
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
    { type: 'player_die' },
    { type: 'round_clear' },
    { type: 'game_over' },
    { type: 'ui_blip' },
  ];

  const machine = makeMockMachine({ isMoving: false });
  engine.update(machine, allEvents);

  assert.ok(mock.calls.tones.length > 20);
  assert.ok(mock.calls.stepped.length >= 6);
  assert.ok(mock.calls.noises.length >= 4);
  assert.ok(mock.calls.rockStops >= 2, 'rock_land and rock_crush must choke active rock_fall slide whistle');

  // Verify pump_inflate pitches rise strictly from stage 1 -> 2 -> 3
  const inflateCalls = mock.calls.stepped.filter((c) => c.wave === 'clarinet' && c.freqs.length === 6);
  assert.equal(inflateCalls.length, 3);
  assert.ok(inflateCalls[0].freqs[0] < inflateCalls[1].freqs[0]);
  assert.ok(inflateCalls[1].freqs[0] < inflateCalls[2].freqs[0]);
});
