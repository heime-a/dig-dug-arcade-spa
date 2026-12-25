// Hardware-faithful 3-voice 1982 Namco WSG (Wavetable Sound Generator) + LFSR Noise
// Wavetables are 4-bit (0..15) 32-sample PROM shapes matched spectrally (H1..H12) to the
// 1982 Namco Dig Dug arcade board (136007.110), with authentic A4 ≈ 451 Hz WSG clock tuning.

export const NAMCO_A4_HZ = 451.0;

export const NAMCO_WAVETABLES = {
  // Bright reedy Namco lead (H1=1.00, H2=0.22, H3=0.44, H4=0.13, H5=0.15 — Walking lead, Game Start fanfare, Hurry-Up)
  wsgLead:   [8,13,15,14,13,13,12,12,11,11,11,12,12,11,11,10,8,5,4,4,3,3,4,4,4,3,3,2,2,1,0,2],
  // Sparkling Namco bell/comb (H1=1.00, H3=0.89, H5=0.23, H7=0.13 — Credit, Harpoon, Round Clear lead, Extend, Pump rise)
  wsgBell:   [8,13,15,15,13,12,11,9,9,9,11,12,13,15,15,13,8,2,0,0,2,3,4,6,6,6,4,3,2,0,0,2],
  // Authentic Namco Dig Dug bass (H1=0.26, H2=1.00, H3=0.54, H4=0.39..H10=0.13 — Walking bass, Round Clear bass, Squashed)
  wsgBass:   [8,15,14,13,12,11,9,8,7,6,6,6,6,6,6,6,8,9,9,9,9,9,9,9,8,7,6,4,3,2,1,0],
  // Game Start 3-octave intro reed (H1=1.00, H2=0.75, H6=0.21, H10=0.13 — cuts cleanly even on low G3!)
  wsgIntro:  [8,12,13,14,15,14,15,15,12,9,9,9,8,8,7,6,7,9,8,7,7,6,6,6,3,0,0,1,0,1,2,3],
  // Crisp 50% square (H1=1.00, H3=0.34, H5=0.21, H7=0.15 — Monster Blown Out, Rock Dropped, Touched)
  wsgSquare: [15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
  // Sparkling Namco organ/octave wave (H1=1.00, H2=0.12, H4=0.54, H8=0.70 — Time Out Warning, Game Over, Pump tail)
  wsgOrgan:  [8,12,11,9,11,12,9,7,11,15,12,9,10,10,7,4,7,11,8,5,5,6,3,0,4,8,6,3,4,6,4,3],
  // Full harmonic sawtooth (bright metallic accents & death spiral harmony)
  wsgSaw:    [8,15,13,13,12,12,12,11,11,11,10,10,9,9,8,8,8,7,7,6,6,5,5,4,4,4,3,3,3,2,2,0],
};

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

export function midiToHz(midi) {
  return NAMCO_A4_HZ * Math.pow(2, (midi - 69) / 12);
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
    this.volume = 0.50;
    this._bgmOpen = true;
    this._activeBgmNodes = new Set();
  }

  unlock() {
    if (typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.ctx = new AudioCtx();

      // Presence boost + wide cabinet speaker top-end (11 kHz) so bright WSG harmonics cut cleanly
      const cabPresence = this.ctx.createBiquadFilter();
      cabPresence.type = 'peaking';
      cabPresence.frequency.value = 3200;
      cabPresence.Q.value = 0.9;
      cabPresence.gain.value = 2.5;

      const cabinetLpf = this.ctx.createBiquadFilter();
      cabinetLpf.type = 'lowpass';
      cabinetLpf.frequency.value = 11200;
      cabinetLpf.Q.value = 0.7;

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 12;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.002;
      compressor.release.value = 0.06;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      this.bgmBus = this.ctx.createGain();
      this.bgmBus.gain.value = 1.0;

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 1.0;

      this.bgmBus.connect(this.masterGain);
      this.sfxBus.connect(this.masterGain);
      this.masterGain.connect(cabPresence);
      cabPresence.connect(cabinetLpf);
      cabinetLpf.connect(compressor);
      compressor.connect(this.ctx.destination);

      for (const [name, table] of Object.entries(NAMCO_WAVETABLES)) {
        this.waves[name] = buildPeriodicWave(this.ctx, table);
      }

      // 1-second 15-bit LFSR gritty arcade noise buffer (sample-and-hold every 3 samples for coarse 1982 crunch)
      const len = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      let lfsr = 0x7fff;
      let held = 0.8;
      for (let i = 0; i < len; i++) {
        if (i % 3 === 0) {
          const bit = ((lfsr >> 0) ^ (lfsr >> 1)) & 1;
          lfsr = (lfsr >> 1) | (bit << 14);
          held = (lfsr & 1) ? 0.85 : -0.85;
        }
        data[i] = held;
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
   * Immediately silences active BGM oscillators when Taizo stops moving.
   */
  gateBgm(open) {
    if (!this.bgmBus || !this.ctx || this._bgmOpen === open) return;
    this._bgmOpen = open;
    const now = this.ctx.currentTime;
    this.bgmBus.gain.cancelScheduledValues(now);
    this.bgmBus.gain.setValueAtTime(this.bgmBus.gain.value, now);
    this.bgmBus.gain.linearRampToValueAtTime(open ? 1.0 : 0.0001, now + 0.007);

    if (!open && this._activeBgmNodes.size > 0) {
      for (const osc of this._activeBgmNodes) {
        try {
          osc.stop(now + 0.009);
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

  /**
   * Plays a Namco WSG wavetable note with crisp 4-bit stepped percussive decay.
   */
  playTone({
    freq,
    endFreq = null,
    duration = 0.10,
    delay = 0,
    wave = 'wsgLead',
    gain = 0.22,
    attack = 0.002,
    release = 0.008,
    endGainRatio = 0.22,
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

    const bodyEnd = Math.max(now + attack + 0.004, now + duration - release);
    const tailGain = Math.max(0.0002, gain * endGainRatio);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gain, now + attack);
    env.gain.exponentialRampToValueAtTime(tailGain, bodyEnd);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(env);
    env.connect(this._destBus(bus));

    if (bus === 'bgm') {
      this._activeBgmNodes.add(osc);
      osc.onended = () => this._activeBgmNodes.delete(osc);
    }

    osc.start(now);
    osc.stop(now + duration + 0.010);
    return { osc, env };
  }

  /**
   * Schedules discrete 60.6 Hz / 55.6 Hz stepped frequency-register writes (Namco WSG SFX engine).
   * Returns a stoppable handle `{ stop() }` for continuous SFX like rock_fall.
   */
  playSteppedTone({
    freqs,
    stepSec = 0.018,
    delay = 0,
    wave = 'wsgSquare',
    gain = 0.22,
    endGainRatio = 0.85,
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

    const tailGain = Math.max(0.0002, gain * endGainRatio);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gain, now + 0.002);
    env.gain.linearRampToValueAtTime(tailGain, Math.max(now + 0.004, now + totalDur - 0.006));
    env.gain.exponentialRampToValueAtTime(0.0001, now + totalDur);

    osc.connect(env);
    env.connect(this._destBus(bus));
    osc.start(now);
    osc.stop(now + totalDur + 0.010);

    const ctx = this.ctx;
    return {
      stop() {
        try {
          const t = ctx.currentTime;
          env.gain.cancelScheduledValues(t);
          env.gain.setValueAtTime(Math.max(0.0001, env.gain.value), t);
          env.gain.exponentialRampToValueAtTime(0.0001, t + 0.009);
          osc.stop(t + 0.012);
        } catch {
          // Already stopped
        }
      },
    };
  }

  playNoise({
    duration = 0.12,
    delay = 0,
    gain = 0.22,
    startFreq = 1800,
    endFreq = 600,
    q = 1.0,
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
    env.gain.linearRampToValueAtTime(gain, now + 0.003);
    env.gain.setValueAtTime(gain * 0.85, Math.max(now + 0.004, now + duration * 0.55));
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(this._destBus(bus));
    src.start(now);
    src.stop(now + duration + 0.015);
  }
}
