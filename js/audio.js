/**
 * Motor de audio sintético con Web Audio API.
 * Sin dependencias externas ni archivos MP3; funciona 100% offline.
 */

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = false;
    this.unlocked = false;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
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
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : 0.72,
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

  /**
   * Clic realista de clavija al pasar por la aguja de la ruleta.
   * @param {number} speedRatio - 0 (lento) a 1 (rápido)
   */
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

  /**
   * Campana brillante de acierto de letra (sube sutilmente en letras repetidas).
   */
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

  /**
   * Sonido suave de compra de vocal.
   */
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

  /**
   * Chicharra clásica de error.
   */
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

  /**
   * Efecto dramático de QUIEBRA.
   */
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

  /**
   * Cadencia descendente para PIERDE TURNO.
   */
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

  /**
   * Arpegio dorado brillante para COMODÍN.
   */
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

  /**
   * Fanfarria de victoria al resolver el panel.
   */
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
      this.playTone({
        freq: m.f,
        type: 'triangle',
        duration: m.d,
        startOffset: m.t,
        gain: 0.26,
      });
      this.playTone({
        freq: m.f * 1.5,
        type: 'sine',
        duration: m.d * 0.9,
        startOffset: m.t,
        gain: 0.1,
      });
    });

    // Acorde brillante final
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq) => {
      this.playTone({
        freq,
        type: 'sine',
        duration: 1.15,
        startOffset: 0.88,
        gain: 0.12,
      });
    });
  }

  playTurnChange() {
    this.playTone({ freq: 420, endFreq: 560, type: 'sine', duration: 0.14, gain: 0.13 });
  }
}
