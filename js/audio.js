/**
 * Motor de audio sintético con Web Audio API.
 * Incluye efectos de ruleta, aciertos, errores, quiebra, victoria
 * y mesa de efectos en vivo (aplausos, redoble de tambores, cuenta regresiva).
 */

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = false;
    this.volume = 0.76;
    this.unlocked = false;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  async unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      this.unlocked = ctx.state === 'running';
      if (this.unlocked) {
        this.playSoftConfirm();
      }
      return this.unlocked;
    } catch {
      return false;
    }
  }

  setMuted(isMuted) {
    this.muted = Boolean(isMuted);
    this._syncGain();
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, Number(vol) || 0.76));
    this._syncGain();
  }

  _syncGain() {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.02
      );
    }
  }

  canPlay() {
    if (this.muted) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    this.unlocked = ctx.state === 'running';
    return this.unlocked;
  }

  playTone({
    freq = 440,
    endFreq = null,
    type = 'sine',
    duration = 0.15,
    startOffset = 0,
    gain = 0.25,
    attack = 0.008,
  }) {
    if (!this.canPlay()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime + startOffset;

    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gain, now + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playNoiseBurst({ duration = 0.12, startOffset = 0, gain = 0.14, filterFreq = 1400, q = 1.2 }) {
    if (!this.canPlay()) return;
    const ctx = this.ctx;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    const now = ctx.currentTime + startOffset;
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(q, now);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gain, now + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(amp);
    amp.connect(this.masterGain);

    src.start(now);
    src.stop(now + duration + 0.02);
  }

  playSoftConfirm() {
    this.playTone({ freq: 660, type: 'triangle', duration: 0.09, gain: 0.16 });
    this.playTone({
      freq: 990,
      type: 'triangle',
      duration: 0.14,
      startOffset: 0.06,
      gain: 0.18,
    });
  }

  playWheelTick(speedRatio = 0.5) {
    if (!this.canPlay()) return;
    const clamped = Math.max(0, Math.min(1, speedRatio));
    const baseFreq = 520 + clamped * 420;
    this.playTone({
      freq: baseFreq,
      endFreq: baseFreq * 0.45,
      type: 'triangle',
      duration: 0.042,
      gain: 0.18 + clamped * 0.1,
      attack: 0.002,
    });
    this.playTone({
      freq: baseFreq * 2.1,
      endFreq: baseFreq * 0.9,
      type: 'sine',
      duration: 0.025,
      gain: 0.08,
      attack: 0.001,
    });
  }

  playLetterHit(stepIndex = 0) {
    const scale = [587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
    const freq = scale[Math.min(stepIndex, scale.length - 1)];
    this.playTone({ freq, type: 'triangle', duration: 0.28, gain: 0.28, attack: 0.006 });
    this.playTone({
      freq: freq * 2,
      type: 'sine',
      duration: 0.22,
      gain: 0.11,
      attack: 0.004,
    });
  }

  playBuyVowel() {
    this.playTone({ freq: 523.25, type: 'sine', duration: 0.12, gain: 0.18 });
    this.playTone({
      freq: 783.99,
      type: 'triangle',
      duration: 0.18,
      startOffset: 0.08,
      gain: 0.2,
    });
  }

  playLetterMiss() {
    this.playTone({
      freq: 185,
      endFreq: 148,
      type: 'sawtooth',
      duration: 0.22,
      gain: 0.17,
      attack: 0.01,
    });
    this.playTone({
      freq: 142,
      endFreq: 112,
      type: 'sawtooth',
      duration: 0.34,
      startOffset: 0.2,
      gain: 0.2,
      attack: 0.01,
    });
  }

  playBankrupt() {
    const notes = [
      { f: 392, e: 340, t: 0, d: 0.22 },
      { f: 330, e: 277, t: 0.2, d: 0.24 },
      { f: 261, e: 196, t: 0.42, d: 0.3 },
      { f: 185, e: 82, t: 0.68, d: 0.72 },
    ];
    notes.forEach((n) => {
      this.playTone({
        freq: n.f,
        endFreq: n.e,
        type: 'sawtooth',
        duration: n.d,
        startOffset: n.t,
        gain: 0.2,
        attack: 0.012,
      });
      this.playTone({
        freq: n.f * 0.5,
        endFreq: n.e * 0.5,
        type: 'triangle',
        duration: n.d,
        startOffset: n.t,
        gain: 0.18,
        attack: 0.012,
      });
    });
  }

  playLoseTurn() {
    const seq = [440, 392, 329.63, 261.63];
    seq.forEach((freq, idx) => {
      this.playTone({
        freq,
        endFreq: freq * 0.94,
        type: 'triangle',
        duration: 0.22,
        startOffset: idx * 0.13,
        gain: 0.22,
      });
    });
  }

  playWildcard() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    notes.forEach((freq, i) => {
      this.playTone({
        freq,
        type: 'triangle',
        duration: 0.3,
        startOffset: i * 0.075,
        gain: 0.22,
      });
      this.playTone({
        freq: freq * 1.5,
        type: 'sine',
        duration: 0.22,
        startOffset: i * 0.075 + 0.02,
        gain: 0.09,
      });
    });
  }

  playSolveVictory() {
    const melody = [
      { f: 523.25, t: 0.0, d: 0.18 },
      { f: 659.25, t: 0.14, d: 0.18 },
      { f: 783.99, t: 0.28, d: 0.18 },
      { f: 1046.5, t: 0.44, d: 0.55 },
      { f: 783.99, t: 0.68, d: 0.18 },
      { f: 1046.5, t: 0.86, d: 0.95 },
    ];
    melody.forEach((m) => {
      this.playTone({ freq: m.f, type: 'triangle', duration: m.d, startOffset: m.t, gain: 0.26 });
      this.playTone({ freq: m.f * 1.5, type: 'sine', duration: m.d * 0.9, startOffset: m.t, gain: 0.1 });
    });

    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq) => {
      this.playTone({ freq, type: 'sine', duration: 1.15, startOffset: 0.88, gain: 0.12 });
    });
  }

  playTurnChange() {
    this.playTone({ freq: 420, endFreq: 560, type: 'sine', duration: 0.14, gain: 0.13 });
  }

  /**
   * Efectos interactivos de la consola del presentador (Soundboard en vivo).
   */
  playApplause() {
    if (!this.canPlay()) return;
    // Ráfaga orgánica de aplausos sintéticos en capas
    for (let i = 0; i < 26; i += 1) {
      const offset = i * 0.075 + Math.random() * 0.03;
      const env = i < 6 ? i / 6 : i > 18 ? (26 - i) / 8 : 1;
      this.playNoiseBurst({
        duration: 0.11 + Math.random() * 0.06,
        startOffset: offset,
        gain: 0.08 * Math.max(0.2, env),
        filterFreq: 1100 + Math.random() * 1400,
        q: 1.4,
      });
    }
  }

  playDrumroll() {
    if (!this.canPlay()) return;
    const hits = 22;
    for (let i = 0; i < hits; i += 1) {
      const t = i * 0.085;
      const swell = 0.05 + (i / hits) * 0.14;
      this.playNoiseBurst({
        duration: 0.06,
        startOffset: t,
        gain: swell,
        filterFreq: 320 + i * 18,
        q: 1.8,
      });
      this.playTone({
        freq: 120 + i * 2.5,
        endFreq: 95,
        type: 'triangle',
        duration: 0.065,
        startOffset: t,
        gain: swell * 0.9,
        attack: 0.003,
      });
    }
    // Remate brillante de platillo + golpe grave
    this.playNoiseBurst({ duration: 0.55, startOffset: hits * 0.085, gain: 0.18, filterFreq: 3200, q: 0.7 });
    this.playTone({ freq: 180, endFreq: 55, type: 'sine', duration: 0.42, startOffset: hits * 0.085, gain: 0.25 });
  }

  playCountdownTick(secondsLeft) {
    const urgent = secondsLeft <= 3;
    this.playTone({
      freq: urgent ? 987.77 : 659.25,
      type: urgent ? 'triangle' : 'sine',
      duration: urgent ? 0.14 : 0.09,
      gain: urgent ? 0.24 : 0.16,
    });
  }

  playTimeUp() {
    this.playTone({ freq: 311.13, endFreq: 196, type: 'sawtooth', duration: 0.55, gain: 0.24 });
    this.playTone({ freq: 233.08, endFreq: 146.8, type: 'triangle', duration: 0.65, startOffset: 0.08, gain: 0.2 });
  }
}
