/**
 * Motor de audio estilo programa de TV real con Web Audio API.
 * Incluye compresor de estudio, reverb de escenario generada proceduralmente,
 * clics físicos de clavija, metales/fanfarrias, campanas, aplausos estéreo,
 * redoble de tarola, intro del show y reloj de suspenso.
 */

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.dryBus = null;
    this.wetBus = null;
    this.compressor = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.volume = 0.82;
    this.unlocked = false;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      // Compresor de broadcast para sonido potente y limpio sin distorsión
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.18;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      this.dryBus = this.ctx.createGain();
      this.dryBus.gain.value = 0.92;

      this.wetBus = this.ctx.createGain();
      this.wetBus.gain.value = 0.28;

      // Reverb de estudio TV generada matemáticamente (0.95s estéreo)
      const convolver = this.ctx.createConvolver();
      convolver.buffer = this._createStudioReverbBuffer(this.ctx, 0.95, 2.8);

      this.dryBus.connect(this.compressor);
      this.wetBus.connect(convolver);
      convolver.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Buffer reutilizable de ruido blanco (2 segundos) para aplausos, tarola y clavijas
      this.noiseBuffer = this._createWhiteNoiseBuffer(this.ctx, 2.0);
    }
    return this.ctx;
  }

  _createStudioReverbBuffer(ctx, duration, decay) {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const impulse = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i += 1) {
        const env = Math.pow(1 - i / len, decay);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    return impulse;
  }

  _createWhiteNoiseBuffer(ctx, duration) {
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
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
    this.volume = Math.max(0, Math.min(1, Number(vol) || 0.82));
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

  _connectOutput(node, reverbSend = 0.25, pan = 0) {
    let target = node;
    if (pan !== 0 && typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(panner);
      target = panner;
    }
    target.connect(this.dryBus);
    if (reverbSend > 0) {
      const send = this.ctx.createGain();
      send.gain.value = reverbSend;
      target.connect(send);
      send.connect(this.wetBus);
    }
  }

  /**
   * Voz de metal/trompeta realista (sección de brass de programa de TV).
   */
  _playBrassNote(freq, startOffset, duration, gain = 0.16, { slideTo = null, vibrato = false, bright = 2400 } = {}) {
    if (!this.canPlay()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime + startOffset;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(Math.min(600, bright * 0.4), now);
    filter.frequency.exponentialRampToValueAtTime(bright, now + Math.min(0.08, duration * 0.35));
    filter.frequency.exponentialRampToValueAtTime(Math.max(450, bright * 0.55), now + duration);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gain, now + 0.024);
    amp.gain.setValueAtTime(gain * 0.88, now + Math.max(0.03, duration * 0.72));
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    // Doble oscilador ligeramente desafinado para grosor real de sección de metales
    const detunes = [-5.5, 5.5];
    detunes.forEach((cents) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime(cents, now);
      if (slideTo !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + duration);
      }
      if (vibrato) {
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.value = 5.4;
        lfoGain.gain.value = freq * 0.018;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        lfo.start(now + 0.08);
        lfo.stop(now + duration + 0.04);
      }
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + duration + 0.04);
    });

    filter.connect(amp);
    this._connectOutput(amp, 0.45);
  }

  /**
   * Voz de campana/glockenspiel cristalina de TV (aciertos y brillos).
   */
  _playBellNote(freq, startOffset, duration = 0.55, gain = 0.22) {
    if (!this.canPlay()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime + startOffset;

    const partials = [
      { mult: 1.0, amp: 1.0, dec: 1.0 },
      { mult: 2.0, amp: 0.42, dec: 0.65 },
      { mult: 2.98, amp: 0.18, dec: 0.42 },
      { mult: 4.04, amp: 0.11, dec: 0.28 },
    ];

    partials.forEach((p) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * p.mult, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gain * p.amp, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration * p.dec);
      osc.connect(g);
      this._connectOutput(g, 0.52);
      osc.start(now);
      osc.stop(now + duration + 0.03);
    });
  }

  /**
   * Golpe de timbal orquestal de estudio TV.
   */
  _playTimpaniHit(freq = 92, startOffset = 0, gain = 0.34, duration = 0.45) {
    if (!this.canPlay()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime + startOffset;

    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.48, now);
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.055);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + duration);

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gain, now + 0.005);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    this._connectOutput(amp, 0.4);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  _playFilteredNoise({
    duration = 0.08,
    startOffset = 0,
    gain = 0.14,
    filterType = 'bandpass',
    freq = 1800,
    q = 1.5,
    reverb = 0.25,
    pan = 0,
    attack = 0.004,
  }) {
    if (!this.canPlay() || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime + startOffset;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(q, now);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gain, now + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(amp);
    this._connectOutput(amp, reverb, pan);

    const maxStart = Math.max(0, this.noiseBuffer.duration - duration - 0.05);
    src.start(now, Math.random() * maxStart, duration + 0.02);
  }

  playSoftConfirm() {
    this._playBellNote(659.25, 0, 0.24, 0.16);
    this._playBellNote(987.77, 0.07, 0.34, 0.18);
  }

  /**
   * 1. Clic físico realista de la lengüeta de la ruleta golpeando clavija metálica.
   */
  playWheelTick(speedRatio = 0.5) {
    if (!this.canPlay()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const s = Math.max(0, Math.min(1, speedRatio));

    // Capa A: golpe seco de lengüeta de plástico/cuero (ruido filtrado ultracorto)
    this._playFilteredNoise({
      duration: 0.018,
      gain: 0.22 + s * 0.14,
      filterType: 'bandpass',
      freq: 2100 + s * 1700,
      q: 2.4,
      reverb: 0.08,
      attack: 0.001,
    });

    // Capa B: resonancia de madera hueca del tambor de la ruleta
    const body = ctx.createOscillator();
    const bodyAmp = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(640 + s * 340, now);
    body.frequency.exponentialRampToValueAtTime(210 + s * 90, now + 0.028);
    bodyAmp.gain.setValueAtTime(0.0001, now);
    bodyAmp.gain.linearRampToValueAtTime(0.24 + s * 0.09, now + 0.0015);
    bodyAmp.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    body.connect(bodyAmp);
    this._connectOutput(bodyAmp, 0.12);
    body.start(now);
    body.stop(now + 0.04);

    // Capa C: destello metálico sutil de la clavija de latón
    const ping = ctx.createOscillator();
    const pingAmp = ctx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(2950 + s * 700, now);
    pingAmp.gain.setValueAtTime(0.0001, now);
    pingAmp.gain.linearRampToValueAtTime(0.055, now + 0.001);
    pingAmp.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);
    ping.connect(pingAmp);
    this._connectOutput(pingAmp, 0.15);
    ping.start(now);
    ping.stop(now + 0.03);
  }

  /**
   * 2. Acierto de letra: campana brillante de programa de TV (escala ascendente).
   */
  playLetterHit(stepIndex = 0) {
    const scale = [587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
    const freq = scale[Math.min(stepIndex, scale.length - 1)];
    this._playBellNote(freq, 0, 0.62, 0.28);
    // Sutil armónico de brillo en quinta
    this._playBellNote(freq * 1.5, 0.025, 0.38, 0.09);
  }

  /**
   * 3. Compra de vocal: arpegio cristalino breve.
   */
  playBuyVowel() {
    this._playBellNote(659.25, 0, 0.28, 0.18);
    this._playBellNote(987.77, 0.075, 0.34, 0.2);
    this._playBellNote(1318.5, 0.15, 0.42, 0.16);
  }

  /**
   * 4. Chicharra clásica de programa de TV ("¡EHH-EHHH!").
   */
  playLetterMiss() {
    if (!this.canPlay()) return;
    const blasts = [
      { t: 0, d: 0.2 },
      { t: 0.23, d: 0.38 },
    ];
    blasts.forEach(({ t, d }) => {
      const ctx = this.ctx;
      const now = ctx.currentTime + t;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(920, now);
      filter.Q.value = 2.4;

      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0.0001, now);
      amp.gain.linearRampToValueAtTime(0.24, now + 0.012);
      amp.gain.setValueAtTime(0.22, now + d * 0.78);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + d);

      [138, 142.5, 207, 276].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx % 2 === 0 ? 'sawtooth' : 'square';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.linearRampToValueAtTime(f * 0.94, now + d);
        osc.connect(filter);
        osc.start(now);
        osc.stop(now + d + 0.03);
      });

      filter.connect(amp);
      this._connectOutput(amp, 0.24);
    });
  }

  /**
   * 5. QUIEBRA: silbato descendente + trombón triste "wah-wah-waaaah" + golpe grave.
   */
  playBankrupt() {
    if (!this.canPlay()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Silbato descendente clásico
    const whistle = ctx.createOscillator();
    const wAmp = ctx.createGain();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(1420, now);
    whistle.frequency.exponentialRampToValueAtTime(210, now + 0.72);
    wAmp.gain.setValueAtTime(0.0001, now);
    wAmp.gain.linearRampToValueAtTime(0.16, now + 0.04);
    wAmp.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
    whistle.connect(wAmp);
    this._connectOutput(wAmp, 0.35);
    whistle.start(now);
    whistle.stop(now + 0.78);

    // Trombón "wah-wah-wah-waaaah"
    this._playBrassNote(233.08, 0.14, 0.24, 0.18, { bright: 1200 });
    this._playBrassNote(220.0, 0.4, 0.24, 0.18, { bright: 1100 });
    this._playBrassNote(207.65, 0.66, 0.26, 0.19, { bright: 1000 });
    this._playBrassNote(196.0, 0.94, 0.85, 0.21, { slideTo: 155, vibrato: true, bright: 920 });
    this._playTimpaniHit(68, 0.94, 0.36, 0.65);
  }

  /**
   * 6. PIERDE TURNO: cadencia descendente de metales suaves y vibráfono.
   */
  playLoseTurn() {
    const seq = [440, 392, 329.63, 261.63];
    seq.forEach((f, idx) => {
      this._playBellNote(f, idx * 0.14, 0.34, 0.18);
      this._playBrassNote(f * 0.5, idx * 0.14, 0.26, 0.12, { bright: 1250 });
    });
  }

  /**
   * 7. COMODÍN: glissando mágico de arpa + acorde brillante de metales.
   */
  playWildcard() {
    const harpNotes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1567.98, 2093];
    harpNotes.forEach((f, idx) => {
      this._playBellNote(f, idx * 0.052, 0.48, 0.17);
    });
    [261.63, 329.63, 392.0, 523.25].forEach((f) => {
      this._playBrassNote(f, 0.45, 0.72, 0.11, { bright: 2800 });
    });
  }

  /**
   * 8. Victoria al resolver el panel: Fanfarria Big-Band de TV + timbales + aplausos.
   */
  playSolveVictory() {
    // Redoble rápido de timbal de entrada
    for (let i = 0; i < 6; i += 1) {
      this._playTimpaniHit(98, i * 0.055, 0.12 + i * 0.03, 0.16);
    }

    // Fanfarria triunfal de metales
    const chords = [
      { t: 0.32, d: 0.18, notes: [261.63, 329.63, 392.0, 523.25] },
      { t: 0.52, d: 0.18, notes: [293.66, 369.99, 440.0, 587.33] },
      { t: 0.72, d: 0.22, notes: [392.0, 493.88, 587.33, 783.99] },
      { t: 0.96, d: 1.15, notes: [261.63, 329.63, 392.0, 523.25, 659.25] },
    ];
    chords.forEach((ch) => {
      ch.notes.forEach((f) => {
        this._playBrassNote(f, ch.t, ch.d, 0.12, { bright: 3200 });
      });
    });

    // Destello de campanas + platillo + aplausos del público
    [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, idx) => {
      this._playBellNote(f, 0.98 + idx * 0.065, 0.75, 0.18);
    });
    this._playFilteredNoise({
      duration: 0.9,
      startOffset: 0.96,
      gain: 0.18,
      filterType: 'highpass',
      freq: 3800,
      q: 0.7,
      reverb: 0.55,
    });
    this._playTimpaniHit(130.81, 0.96, 0.38, 0.7);
    setTimeout(() => this.playApplause(2.4), 650);
  }

  /**
   * 9. Tema de Entrada del Programa de TV (Intro Splash).
   */
  playShowIntro() {
    for (let i = 0; i < 8; i += 1) {
      this._playTimpaniHit(87.31, i * 0.075, 0.08 + i * 0.03, 0.2);
    }
    const hits = [
      { t: 0.6, d: 0.22, notes: [261.63, 329.63, 392.0, 523.25] },
      { t: 0.88, d: 0.2, notes: [293.66, 392.0, 493.88, 587.33] },
      { t: 1.14, d: 0.22, notes: [329.63, 440.0, 523.25, 659.25] },
      { t: 1.44, d: 1.25, notes: [261.63, 329.63, 392.0, 523.25, 783.99] },
    ];
    hits.forEach((h) => {
      h.notes.forEach((f) => this._playBrassNote(f, h.t, h.d, 0.12, { bright: 3400 }));
    });
    [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, idx) => {
      this._playBellNote(f, 1.44 + idx * 0.07, 0.7, 0.16);
    });
    this._playTimpaniHit(130.81, 1.44, 0.4, 0.8);
    this._playFilteredNoise({
      duration: 1.0,
      startOffset: 1.44,
      gain: 0.16,
      filterType: 'highpass',
      freq: 3600,
      q: 0.8,
      reverb: 0.6,
    });
  }

  playTurnChange() {
    this._playBellNote(523.25, 0, 0.18, 0.13);
    this._playBellNote(659.25, 0.07, 0.22, 0.14);
  }

  /**
   * 10. Aplausos estéreo realistas de público de estudio de TV.
   */
  playApplause(durationSec = 2.6) {
    if (!this.canPlay()) return;
    const claps = Math.floor(durationSec * 30);
    for (let i = 0; i < claps; i += 1) {
      const progress = i / claps;
      const offset = progress * durationSec + (Math.random() - 0.5) * 0.04;
      const swell =
        progress < 0.18
          ? progress / 0.18
          : progress > 0.72
            ? (1 - progress) / 0.28
            : 1;
      const pan = (Math.random() * 2 - 1) * 0.85;
      this._playFilteredNoise({
        duration: 0.055 + Math.random() * 0.045,
        startOffset: Math.max(0, offset),
        gain: (0.055 + Math.random() * 0.05) * Math.max(0.18, swell),
        filterType: 'bandpass',
        freq: 950 + Math.random() * 1750,
        q: 1.35 + Math.random() * 0.8,
        reverb: 0.5,
        pan,
        attack: 0.002,
      });
    }
  }

  /**
   * 11. Redoble realista de tarola orquestal con remate de platillo y bombo.
   */
  playDrumroll() {
    if (!this.canPlay()) return;
    const strokes = 32;
    const step = 0.062;
    for (let i = 0; i < strokes; i += 1) {
      const t = i * step;
      const ramp = 0.04 + Math.pow(i / strokes, 1.35) * 0.18;
      const pan = i % 2 === 0 ? -0.18 : 0.18;
      // Entorchado de la tarola
      this._playFilteredNoise({
        duration: 0.048,
        startOffset: t,
        gain: ramp,
        filterType: 'highpass',
        freq: 1400 + i * 25,
        q: 0.9,
        reverb: 0.3,
        pan,
        attack: 0.001,
      });
      // Parche de la tarola
      this._playTimpaniHit(195 + (i % 2) * 8, t, ramp * 0.48, 0.055);
    }

    const climax = strokes * step;
    // Remate de platillo brillante + golpe de timbal grave
    this._playFilteredNoise({
      duration: 1.15,
      startOffset: climax,
      gain: 0.24,
      filterType: 'highpass',
      freq: 3400,
      q: 0.65,
      reverb: 0.65,
      attack: 0.003,
    });
    this._playTimpaniHit(82, climax, 0.4, 0.65);
  }

  /**
   * 12. Reloj de cuenta regresiva de programa de TV (tensión progresiva).
   */
  playCountdownTick(secondsLeft) {
    if (!this.canPlay()) return;
    const urgent = secondsLeft <= 3;
    // Madera seca tipo reloj de estudio
    this._playFilteredNoise({
      duration: 0.025,
      gain: urgent ? 0.24 : 0.16,
      filterType: 'bandpass',
      freq: urgent ? 1950 : 1280,
      q: 4.5,
      reverb: 0.22,
      attack: 0.001,
    });
    this._playTimpaniHit(urgent ? 110 : 82, 0, urgent ? 0.28 : 0.18, 0.16);
    if (urgent) {
      this._playBellNote(987.77, 0.01, 0.18, 0.16);
    }
  }

  playTimeUp() {
    this._playBrassNote(233.08, 0, 0.62, 0.24, { slideTo: 185, bright: 1500 });
    this._playBrassNote(174.61, 0, 0.65, 0.24, { slideTo: 146.8, bright: 1200 });
    this._playTimpaniHit(73.42, 0, 0.4, 0.55);
  }
}
