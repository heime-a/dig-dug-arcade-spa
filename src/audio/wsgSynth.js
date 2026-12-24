// Custom Web Audio API 3-voice Namco WSG (Wavetable Sound Generator) + LFSR Noise channel
// Round 2 Polish: Active BGM oscillator tracking & clean hard-stop on gate close (zero overlap
// on rapid stop/start micro-taps), plus stoppable SFX handles for rock_fall impact choking.

function buildPeriodicWave(ctx, samples32) {
  const N = samples32.length;
  const real = new Float32Array(N / 2);
  const imag = new Float32Array(N / 2);

  for (let k = 1; k < N / 2; k++) {
    let re = 0;
    let im = 0;
    for (let n = 0; n < N; n++) {
      const val = (samples32[n] - 7.5) / 7.5;
      const angle = (2 * Math.PI * k * n) / N;
      re += val * Math.cos(angle);
      im -= val * Math.sin(angle);
    }
    real[k] = (2 / N) * re;
    imag[k] = (2 / N) * im;
  }
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

const NAMCO_WAVETABLES = {
  sine:       [8,9,11,12,13,14,15,15,15,15,14,13,12,11,9,8,7,6,4,3,2,1,0,0,0,0,1,2,3,4,6,7],
  clarinet:   [15,15,15,15,15,15,15,15,15,15,15,15,8,8,8,8,0,0,0,0,0,0,0,0,0,0,0,0,7,7,7,7],
  reed:       [15,14,13,12,15,14,10,8,6,4,2,1,0,0,2,4,8,11,13,12,10,8,6,5,3,2,1,0,2,5,9,12],
  triangle:   [8,9,10,11,12,13,14,15,14,13,12,11,10,9,8,7,6,5,4,3,2,1,0,1,2,3,4,5,6,7,8,8],
  pulse25:    [15,15,15,15,15,15,15,15,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
  namcoLead:  [15,15,14,13,12,11,10,9,14,13,12,10,8,6,4,2,0,0,1,2,3,4,6,8,2,3,4,6,8,10,12,14],
  namcoOrgan: [15,12,9,15,13,8,4,10,14,11,6,2,7,11,8,4,0,3,6,0,2,7,11,5,1,4,9,13,8,4,7,11],
};

export function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class NamcoWsgSynth {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.bgmBus = null;
    this.sfxBus = null;
    this.waves = {};
    this.noiseBuffer = null;
    this.muted = false;
    this.volume = 0.48;
    this._bgmOpen = true;
    this._activeBgmNodes = new Set();
  }

  unlock() {
    if (typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.ctx = new AudioCtx();

      const cabinetLpf = this.ctx.createBiquadFilter();
      cabinetLpf.type = 'lowpass';
      cabinetLpf.frequency.value = 6500;
      cabinetLpf.Q.value = 0.7;

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 12;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.08;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      this.bgmBus = this.ctx.createGain();
      this.bgmBus.gain.value = 1.0;

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 1.0;

      this.bgmBus.connect(this.masterGain);
      this.sfxBus.connect(this.masterGain);
      this.masterGain.connect(cabinetLpf);
      cabinetLpf.connect(compressor);
      compressor.connect(this.ctx.destination);

      for (const [name, table] of Object.entries(NAMCO_WAVETABLES)) {
        this.waves[name] = buildPeriodicWave(this.ctx, table);
      }

      // 1-second 15-bit LFSR gritty arcade noise buffer
      const len = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      let lfsr = 0x7fff;
      for (let i = 0; i < len; i++) {
        const bit = ((lfsr >> 0) ^ (lfsr >> 1)) & 1;
        lfsr = (lfsr >> 1) | (bit << 14);
        data[i] = (lfsr & 1) ? 0.8 : -0.8;
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.01);
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.01);
    }
  }

  /**
   * Click-free hardware gate for walk-coupled BGM:
   * On close, ramps bus down over 12ms AND stops every tracked BGM oscillator so rapid
   * micro-tapping never overlaps old notes onto new notes.
   */
  gateBgm(open) {
    if (!this.bgmBus || !this.ctx || this._bgmOpen === open) return;
    this._bgmOpen = open;
    const now = this.ctx.currentTime;
    this.bgmBus.gain.cancelScheduledValues(now);
    this.bgmBus.gain.setValueAtTime(this.bgmBus.gain.value, now);
    this.bgmBus.gain.linearRampToValueAtTime(open ? 1.0 : 0.0001, now + 0.012);

    if (!open && this._activeBgmNodes.size > 0) {
      for (const osc of this._activeBgmNodes) {
        try {
          osc.stop(now + 0.014);
        } catch {
          // Already stopped
        }
      }
      this._activeBgmNodes.clear();
    }
  }

  _destBus(bus) {
    return bus === 'bgm' ? this.bgmBus : this.sfxBus;
  }

  playTone({
    freq,
    endFreq = null,
    duration = 0.09,
    delay = 0,
    wave = 'namcoLead',
    gain = 0.22,
    attack = 0.004,
    release = 0.014,
    bus = 'sfx',
  }) {
    if (!this.ctx || this.muted || !freq) return null;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();

    if (this.waves[wave]) {
      osc.setPeriodicWave(this.waves[wave]);
    } else {
      osc.type = 'square';
    }

    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gain, now + attack);
    env.gain.setValueAtTime(gain, Math.max(now + attack, now + duration - release));
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(env);
    env.connect(this._destBus(bus));

    if (bus === 'bgm') {
      this._activeBgmNodes.add(osc);
      osc.onended = () => this._activeBgmNodes.delete(osc);
    }

    osc.start(now);
    osc.stop(now + duration + 0.015);
    return { osc, env };
  }

  /**
   * Schedules discrete 60.6 Hz stepped frequency-register writes.
   * Returns a stoppable voice handle `{ stop() }` so continuous SFX like rock_fall
   * can be choked cleanly on impact.
   */
  playSteppedTone({
    freqs,
    stepSec = 1 / 60.606,
    delay = 0,
    wave = 'namcoLead',
    gain = 0.22,
    bus = 'sfx',
  }) {
    if (!this.ctx || this.muted || !freqs || freqs.length === 0) return null;
    const now = this.ctx.currentTime + delay;
    const totalDur = freqs.length * stepSec;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();

    if (this.waves[wave]) {
      osc.setPeriodicWave(this.waves[wave]);
    } else {
      osc.type = 'square';
    }

    for (let i = 0; i < freqs.length; i++) {
      osc.frequency.setValueAtTime(Math.max(25, freqs[i]), now + i * stepSec);
    }

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gain, now + 0.004);
    env.gain.setValueAtTime(gain, Math.max(now + 0.004, now + totalDur - 0.012));
    env.gain.exponentialRampToValueAtTime(0.0001, now + totalDur);

    osc.connect(env);
    env.connect(this._destBus(bus));
    osc.start(now);
    osc.stop(now + totalDur + 0.015);

    const ctx = this.ctx;
    return {
      stop() {
        try {
          const t = ctx.currentTime;
          env.gain.cancelScheduledValues(t);
          env.gain.setValueAtTime(Math.max(0.0001, env.gain.value), t);
          env.gain.exponentialRampToValueAtTime(0.0001, t + 0.012);
          osc.stop(t + 0.016);
        } catch {
          // Already stopped
        }
      },
    };
  }

  playNoise({
    duration = 0.25,
    delay = 0,
    gain = 0.22,
    startFreq = 1800,
    endFreq = 400,
    q = 1.4,
    bus = 'sfx',
  }) {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, endFreq), now + duration);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gain, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(this._destBus(bus));
    src.start(now);
    src.stop(now + duration + 0.02);
  }
}
