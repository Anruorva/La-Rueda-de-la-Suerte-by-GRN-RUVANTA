/**
 * Lluvia de confeti a pantalla completa en Canvas para celebrar la resolución del panel.
 */

const CONFETTI_COLORS = [
  '#F5B935', // dorado cálido
  '#1DE9FF', // cian neón
  '#FF7A1A', // naranja brillante
  '#E83E8C', // magenta/rosa
  '#7ED938', // verde lima
  '#8B3DFF', // violeta
  '#12C2B8', // turquesa
  '#E8F7FF', // blanco brillante
];

export class ConfettiController {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.rafId = null;
    this.running = false;
    this._resize = this._resize.bind(this);
    this._tick = this._tick.bind(this);

    this._resize();
    window.addEventListener('resize', this._resize);
  }

  _resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.width = w;
    this.height = h;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  launch(durationMs = 5200) {
    this.stop();
    this._resize();
    this.running = true;
    this.endSpawnAt = performance.now() + durationMs * 0.65;
    this.particles = [];

    // Explosión inicial desde arriba y costados
    this._spawnBatch(130, true);
    this.canvas.classList.add('is-active');
    this.rafId = requestAnimationFrame(this._tick);
  }

  _spawnBatch(count, burst = false) {
    for (let i = 0; i < count; i += 1) {
      const fromSide = burst && i % 3 === 0;
      const x = fromSide
        ? i % 2 === 0
          ? this.width * 0.08
          : this.width * 0.92
        : Math.random() * this.width;
      const y = fromSide ? this.height * (0.2 + Math.random() * 0.4) : -20 - Math.random() * 140;
      const vx = fromSide
        ? (i % 2 === 0 ? 1 : -1) * (4 + Math.random() * 8)
        : (Math.random() - 0.5) * 4.5;
      const vy = fromSide ? -(4 + Math.random() * 7) : 2.5 + Math.random() * 4.5;

      this.particles.push({
        x,
        y,
        vx,
        vy,
        size: 7 + Math.random() * 9,
        aspect: 0.45 + Math.random() * 0.45,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.22,
        tiltPhase: Math.random() * Math.PI * 2,
        tiltSpeed: 0.08 + Math.random() * 0.12,
        shape: Math.random() > 0.22 ? 'rect' : 'circle',
      });
    }
  }

  _tick(now) {
    if (!this.running) return;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    if (now < this.endSpawnAt && this.particles.length < 240) {
      this._spawnBatch(6, false);
    }

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.vy += 0.13; // gravedad
      p.vx *= 0.992; // fricción del aire
      p.x += p.vx + Math.sin(p.tiltPhase) * 0.7;
      p.y += p.vy;
      p.rotation += p.rotSpeed;
      p.tiltPhase += p.tiltSpeed;

      if (p.y > this.height + 40) {
        this.particles.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      const scaleY = Math.cos(p.tiltPhase);
      ctx.scale(1, Math.max(0.18, Math.abs(scaleY)));
      ctx.fillStyle = p.color;

      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.size * 0.5, -p.size * p.aspect * 0.5, p.size, p.size * p.aspect);
      }
      ctx.restore();
    }

    if (this.particles.length > 0 || now < this.endSpawnAt) {
      this.rafId = requestAnimationFrame(this._tick);
    } else {
      this.stop();
    }
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.ctx) {
      this.ctx.clearRect(0, 0, this.width || 0, this.height || 0);
    }
    if (this.canvas) {
      this.canvas.classList.remove('is-active');
    }
  }

  destroy() {
    this.stop();
    window.removeEventListener('resize', this._resize);
  }
}
