/**
 * Renderizador Canvas de la Ruleta Circular con física realista,
 * clavijas metálicas, luces tipo marquesina dorada y aguja con rebote.
 */

import { WHEEL_SEGMENTS, positiveMod } from './state.js';

export class WheelRenderer {
  constructor(canvas, { onPegTick = null, interactive = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onPegTick = onPegTick;
    this.interactive = interactive;

    this.angle = 0;
    this.spinning = false;
    this.activePlan = null;
    this.spinStartPerf = 0;
    this.lastPegIndex = null;

    // Física de rebote de la aguja dorada (resorte amortiguado)
    this.needleAngle = 0;
    this.needleVel = 0;

    // Ciclo de animación continuo (marquesina parpadeante + giro + aguja)
    this.rafId = null;
    this.lastFrameTime = performance.now();
    this.bulbPhase = 0;
    this.highlightIndex = null;
    this.theme = 'dark';

    this._onCompleteCallback = null;
    this._loop = this._loop.bind(this);
    this._resize = this._resize.bind(this);

    this._resize();
    this._resizeObserver = new ResizeObserver(() => this._resize());
    if (this.canvas.parentElement) {
      this._resizeObserver.observe(this.canvas.parentElement);
    }

    this.rafId = requestAnimationFrame(this._loop);
  }

  setTheme(theme) {
    this.theme = theme === 'light' ? 'light' : 'dark';
  }

  _resize() {
    const rect = this.canvas.getBoundingClientRect();
    const cssSize = Math.max(180, Math.floor(Math.min(rect.width || 420, rect.height || 420)));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.size === cssSize && this.dpr === dpr) return;

    this.size = cssSize;
    this.dpr = dpr;
    this.canvas.width = Math.floor(cssSize * dpr);
    this.canvas.height = Math.floor(cssSize * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  setAngle(angle) {
    if (this.spinning) return;
    this.angle = Number(angle) || 0;
  }

  setHighlightSegment(index) {
    this.highlightIndex = typeof index === 'number' ? index : null;
  }

  /**
   * Ejecuta un giro hacia un plan precalculado (mismo targetIndex y targetAngle
   * tanto en Presentador como en Tablero TV).
   */
  spinToPlan(plan, onComplete = null) {
    if (!plan) return;
    this.activePlan = plan;
    this.spinning = true;
    this.highlightIndex = null;
    this._onCompleteCallback = onComplete;

    // Compensa cualquier pequeño retraso entre pestañas usando startedAt si es reciente
    const elapsedSinceStart = Math.max(0, Math.min(300, Date.now() - (plan.startedAt || Date.now())));
    this.spinStartPerf = performance.now() - elapsedSinceStart;
    this.angle = plan.startAngle;

    const slice = (Math.PI * 2) / WHEEL_SEGMENTS.length;
    this.lastPegIndex = Math.floor(positiveMod(-Math.PI / 2 - this.angle, Math.PI * 2) / slice);
  }

  cancelSpin(finalAngle = null) {
    this.spinning = false;
    this.activePlan = null;
    this._onCompleteCallback = null;
    if (typeof finalAngle === 'number') {
      this.angle = finalAngle;
    }
  }

  _easeOutFriction(t) {
    // Curva de fricción realista (arranque ágil y frenado suave lleno de suspenso)
    return 1 - Math.pow(1 - t, 4.15);
  }

  _loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    this.bulbPhase += dt * (this.spinning ? 7.5 : 2.2);

    // 1. Actualizar ángulo de ruleta si está girando
    if (this.spinning && this.activePlan) {
      const { startAngle, targetAngle, durationMs, targetIndex } = this.activePlan;
      const elapsed = now - this.spinStartPerf;
      const progress = Math.min(1, Math.max(0, elapsed / durationMs));
      const eased = this._easeOutFriction(progress);
      const prevAngle = this.angle;
      this.angle = startAngle + (targetAngle - startAngle) * eased;

      // Velocidad instantánea normalizada para timbre del clic y fuerza de rebote
      const angularSpeed = Math.abs(this.angle - prevAngle) / dt;
      const speedRatio = Math.min(1, angularSpeed / 14);

      // Detectar cruce de clavija por la aguja (las 12 en punto)
      const slice = (Math.PI * 2) / WHEEL_SEGMENTS.length;
      const currentPegBucket = Math.floor((this.angle + Math.PI / 2) / slice);
      if (this.lastPegIndex !== null && currentPegBucket !== this.lastPegIndex) {
        // Impulso de rebote en sentido antihorario (hacia la izquierda al golpear la clavija)
        this.needleVel = Math.max(-18, -7.5 - speedRatio * 10);
        this.needleAngle = Math.max(-0.58, this.needleAngle - (0.18 + speedRatio * 0.16));
        if (typeof this.onPegTick === 'function') {
          this.onPegTick(speedRatio);
        }
      }
      this.lastPegIndex = currentPegBucket;

      if (progress >= 1) {
        this.angle = targetAngle;
        this.spinning = false;
        this.highlightIndex = targetIndex;
        const donePlan = this.activePlan;
        const cb = this._onCompleteCallback;
        this.activePlan = null;
        this._onCompleteCallback = null;
        if (typeof cb === 'function') {
          cb(donePlan);
        }
      }
    }

    // 2. Física de resorte amortiguado para la aguja dorada
    const stiffness = 190;
    const damping = 13;
    const springAcc = -stiffness * this.needleAngle - damping * this.needleVel;
    this.needleVel += springAcc * dt;
    this.needleAngle += this.needleVel * dt;
    if (Math.abs(this.needleAngle) < 0.001 && Math.abs(this.needleVel) < 0.001) {
      this.needleAngle = 0;
      this.needleVel = 0;
    }

    // 3. Dibujar fotograma
    this._draw();
    this.rafId = requestAnimationFrame(this._loop);
  }

  _draw() {
    const ctx = this.ctx;
    const size = this.size || 400;
    const cx = size / 2;
    const cy = size / 2;
    const outerR = size * 0.465;
    const wheelR = size * 0.405;
    const hubR = size * 0.105;

    ctx.clearRect(0, 0, size, size);

    // Resplandor ambiental cian/azul detrás de la ruleta (adaptado a tema oscuro/claro)
    const isLight = this.theme === 'light';
    const aura = ctx.createRadialGradient(cx, cy, wheelR * 0.72, cx, cy, outerR * 1.07);
    aura.addColorStop(0, isLight ? 'rgba(25, 130, 255, 0.2)' : 'rgba(29, 233, 255, 0.24)');
    aura.addColorStop(0.65, isLight ? 'rgba(25, 130, 255, 0.08)' : 'rgba(25, 130, 255, 0.14)');
    aura.addColorStop(1, 'rgba(7, 21, 38, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR * 1.07, 0, Math.PI * 2);
    ctx.fill();

    // Anillo exterior metálico estilo marquesina del logotipo
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.fillStyle = '#071526';
    ctx.fill();
    ctx.lineWidth = Math.max(3, size * 0.011);
    ctx.strokeStyle = isLight ? '#1982FF' : '#1DE9FF';
    ctx.stroke();

    // Banda azul profundo de los focos
    ctx.beginPath();
    ctx.arc(cx, cy, (outerR + wheelR) / 2, 0, Math.PI * 2);
    ctx.lineWidth = outerR - wheelR - 2;
    ctx.strokeStyle = '#0E2E54';
    ctx.stroke();

    // Focos dorados parpadeantes en el anillo exterior
    const bulbCount = 32;
    const bulbRadius = (outerR + wheelR) / 2;
    const bulbSize = Math.max(3.2, size * 0.0115);
    for (let i = 0; i < bulbCount; i += 1) {
      const a = (i / bulbCount) * Math.PI * 2 - Math.PI / 2;
      const bx = cx + Math.cos(a) * bulbRadius;
      const by = cy + Math.sin(a) * bulbRadius;
      const wave = Math.sin(this.bulbPhase + i * 1.05);
      const isLit = wave > -0.15;

      if (isLit) {
        const glow = ctx.createRadialGradient(bx, by, 0, bx, by, bulbSize * 2.5);
        glow.addColorStop(0, 'rgba(255, 245, 200, 0.95)');
        glow.addColorStop(0.45, 'rgba(245, 185, 53, 0.55)');
        glow.addColorStop(1, 'rgba(245, 185, 53, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(bx, by, bulbSize * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(bx, by, bulbSize, 0, Math.PI * 2);
      ctx.fillStyle = isLit ? '#FFF5CC' : '#7E5E1E';
      ctx.fill();
    }
    ctx.restore();

    // Cuerpo giratorio de la ruleta
    const count = WHEEL_SEGMENTS.length;
    const slice = (Math.PI * 2) / count;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.angle);

    for (let i = 0; i < count; i += 1) {
      const seg = WHEEL_SEGMENTS[i];
      const startA = i * slice;
      const endA = startA + slice;
      const midA = startA + slice / 2;

      // Relleno del gajo con gradiente radial luminoso
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, wheelR, startA, endA);
      ctx.closePath();

      const segGrad = ctx.createRadialGradient(0, 0, hubR * 0.6, 0, 0, wheelR);
      if (seg.type === 'bankrupt') {
        segGrad.addColorStop(0, '#2B112B');
        segGrad.addColorStop(0.75, '#140B1F');
        segGrad.addColorStop(1, '#2E0F24');
      } else if (seg.type === 'lose_turn') {
        segGrad.addColorStop(0, '#133763');
        segGrad.addColorStop(1, '#071526');
      } else if (seg.type === 'wildcard') {
        segGrad.addColorStop(0, '#FFF1B3');
        segGrad.addColorStop(0.45, '#F5B935');
        segGrad.addColorStop(1, '#FF7A1A');
      } else {
        segGrad.addColorStop(0, seg.color);
        segGrad.addColorStop(0.85, seg.color);
        segGrad.addColorStop(1, 'rgba(7, 21, 38, 0.28)');
      }

      ctx.fillStyle = seg.color;
      ctx.fill();
      ctx.fillStyle = segGrad;
      ctx.fill();

      // Destello del gajo ganador cuando se detiene
      if (!this.spinning && this.highlightIndex === i) {
        const pulse = 0.25 + 0.18 * Math.sin(this.bulbPhase * 3);
        ctx.fillStyle = `rgba(232, 247, 255, ${pulse})`;
        ctx.fill();
      }

      // Separador brillante entre gajos
      ctx.strokeStyle = 'rgba(232, 247, 255, 0.48)';
      ctx.lineWidth = Math.max(1.3, size * 0.004);
      ctx.stroke();

      // Texto radial nítido y de alto contraste optimizado para TV de 55" a distancia
      ctx.save();
      ctx.rotate(midA);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';

      const displayLabel =
        seg.type === 'points'
          ? seg.shortLabel
          : seg.type === 'wildcard'
            ? '★ COMODÍN'
            : seg.label;
      const isLongText = displayLabel.length > 5;
      const fontSize = Math.max(
        11,
        Math.round(size * (isLongText ? 0.034 : seg.value >= 1000 ? 0.049 : 0.055))
      );
      ctx.font = `900 ${fontSize}px 'Montserrat', system-ui, sans-serif`;

      const textX = wheelR * 0.895;
      const isDarkText = seg.textColor === '#071526';
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(2.2, fontSize * 0.14);
      ctx.strokeStyle = isDarkText ? 'rgba(255, 255, 255, 0.45)' : 'rgba(7, 21, 38, 0.78)';
      ctx.fillStyle = seg.textColor;

      if (seg.type === 'lose_turn') {
        ctx.strokeText('PIERDE', textX, -fontSize * 0.52);
        ctx.fillText('PIERDE', textX, -fontSize * 0.52);
        ctx.strokeText('TURNO', textX, fontSize * 0.52);
        ctx.fillText('TURNO', textX, fontSize * 0.52);
      } else {
        ctx.strokeText(displayLabel, textX, 0);
        ctx.fillText(displayLabel, textX, 0);
      }
      ctx.restore();
    }

    // Borde interior luminoso de la ruleta
    ctx.beginPath();
    ctx.arc(0, 0, wheelR, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(2.5, size * 0.008);
    ctx.strokeStyle = '#E8F7FF';
    ctx.stroke();

    // Clavijas doradas metálicas en cada división de gajo
    const pegR = Math.max(3, size * 0.0105);
    for (let i = 0; i < count; i += 1) {
      const a = i * slice;
      const px = Math.cos(a) * (wheelR - pegR * 0.45);
      const py = Math.sin(a) * (wheelR - pegR * 0.45);

      ctx.beginPath();
      ctx.arc(px, py, pegR, 0, Math.PI * 2);
      const pegGrad = ctx.createRadialGradient(px - 1, py - 1, 0.5, px, py, pegR);
      pegGrad.addColorStop(0, '#FFF9DC');
      pegGrad.addColorStop(0.55, '#F5B935');
      pegGrad.addColorStop(1, '#8C590A');
      ctx.fillStyle = pegGrad;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#071526';
      ctx.stroke();
    }

    ctx.restore();

    // Medallón central luminoso
    ctx.save();
    const hubGrad = ctx.createRadialGradient(cx - hubR * 0.25, cy - hubR * 0.25, hubR * 0.1, cx, cy, hubR);
    hubGrad.addColorStop(0, '#1DE9FF');
    hubGrad.addColorStop(0.45, '#1982FF');
    hubGrad.addColorStop(1, '#071526');

    ctx.beginPath();
    ctx.arc(cx, cy, hubR, 0, Math.PI * 2);
    ctx.fillStyle = hubGrad;
    ctx.fill();
    ctx.lineWidth = Math.max(3, size * 0.01);
    ctx.strokeStyle = '#F5B935';
    ctx.stroke();

    // Estrella dorada central
    this._drawStar(ctx, cx, cy, 5, hubR * 0.55, hubR * 0.25, '#FFF2B2', '#F5B935');
    ctx.restore();

    // Aguja dorada superior (12 en punto) con pivote y rebote físico
    this._drawNeedle(ctx, cx, cy - outerR * 0.99, size);
  }

  _drawStar(ctx, cx, cy, spikes, outerR, innerR, fill, stroke) {
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i += 1) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }

  _drawNeedle(ctx, pivotX, pivotY, size) {
    const needleLen = size * 0.115;
    const needleHalfW = size * 0.042;

    ctx.save();
    ctx.translate(pivotX, pivotY);
    ctx.rotate(this.needleAngle);

    // Sombra profunda bajo la aguja
    ctx.shadowColor = 'rgba(7, 21, 38, 0.85)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;

    const grad = ctx.createLinearGradient(0, -needleHalfW * 0.5, 0, needleLen);
    grad.addColorStop(0, '#FFF6C8');
    grad.addColorStop(0.45, '#F5B935');
    grad.addColorStop(1, '#FF7A1A');

    ctx.beginPath();
    ctx.moveTo(0, needleLen); // punta inferior apuntando al gajo
    ctx.lineTo(-needleHalfW, -needleHalfW * 0.2);
    ctx.quadraticCurveTo(0, -needleHalfW * 0.85, needleHalfW, -needleHalfW * 0.2);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = Math.max(2, size * 0.006);
    ctx.strokeStyle = '#E8F7FF';
    ctx.stroke();

    // Tornillo/pivote brillante
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.beginPath();
    ctx.arc(0, 0, needleHalfW * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = '#071526';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#FFF2B2';
    ctx.stroke();

    ctx.restore();
  }

  destroy() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
    }
  }
}
