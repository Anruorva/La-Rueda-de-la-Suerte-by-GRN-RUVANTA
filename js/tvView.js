/**
 * Vista Modo Tablero TV (?modo=tv) optimizada para TV de 55 pulgadas a distancia.
 * Incluye 3 pantallas sincronizadas desde el Presentador:
 *  1) Pantalla de Presentación tipo Programa de TV (Intro con logo gigante y 5 familias)
 *  2) Pantalla Oficial de Reglas e Instrucciones (legible para toda la familia)
 *  3) Tablero de Juego en Vivo (marquesina dorada, volteo 3D, ruleta física, puntos y audio TV)
 */

import { AudioEngine } from './audio.js';
import { ConfettiController } from './confetti.js';
import { icon } from './icons.js';
import { loadPhrases } from './phrases.js';
import {
  TURN_SECONDS,
  VOWEL_COST,
  WILDCARD_BONUS_VALUE,
  buildBoardLayout,
  countLetterOccurrences,
  createInitialState,
  formatPoints,
  formatPointsNumber,
  splitFamilyName,
} from './state.js';
import { SyncBus } from './sync.js';
import { WheelRenderer } from './wheel.js';

function createMarqueeBulbs(container, count) {
  container.innerHTML = '';
  for (let i = 0; i < count; i += 1) {
    const bulb = document.createElement('span');
    bulb.className = `marquee-bulb${i % 2 === 1 ? ' is-alt' : ''}`;
    container.appendChild(bulb);
  }
}

export function mountTvView(root) {
  document.body.className = 'mode-tv';
  document.title = 'La Rueda de la Suerte · Tablero TV';

  const audio = new AudioEngine();
  const sync = new SyncBus('tv');

  root.innerHTML = `
    <div class="tv-marquee-edge tv-marquee-top" id="tv-marquee-top" aria-hidden="true"></div>
    <div class="tv-marquee-edge tv-marquee-bottom" id="tv-marquee-bottom" aria-hidden="true"></div>
    <div class="tv-marquee-edge tv-marquee-left" id="tv-marquee-left" aria-hidden="true"></div>
    <div class="tv-marquee-edge tv-marquee-right" id="tv-marquee-right" aria-hidden="true"></div>

    <!-- ================================================================
         PANTALLA 3 (BASE): TABLERO DE JUEGO EN VIVO (55" TV)
         ================================================================ -->
    <div class="tv-shell">
      <header class="tv-header">
        <div class="tv-header-lights" id="tv-header-lights" aria-hidden="true"></div>
        <div class="tv-brand-cluster">
          <div class="brand-emblem tv-logo" id="tv-logo-wrap">
            <img src="./assets/logo-rueda.png" alt="Logotipo La Rueda de la Suerte" id="tv-logo-img" />
            <div class="brand-emblem-fallback">LA RUEDA<br />2027</div>
          </div>
          <div class="tv-edition-block">
            <h1 class="tv-show-title">La Rueda de la Suerte</h1>
            <span class="tv-edition-seal">★ Familia Vázquez López · 2027</span>
          </div>
        </div>

        <div class="tv-category-wrap">
          <span class="tv-category-label">Categoría</span>
          <div class="tv-category-value" id="tv-category">CARGANDO...</div>
        </div>

        <div class="tv-utility-actions">
          <button type="button" class="tv-audio-btn" id="btn-tv-audio-fs" title="Activar audio y pantalla completa">
            <span id="tv-audio-icon">${icon('volumeOn')}</span>
            <span id="tv-audio-label">Audio / Pantalla Completa</span>
          </button>
        </div>
      </header>

      <main class="tv-stage">
        <section class="tv-board-column" aria-label="Tablero de letras">
          <div class="tv-board-frame" id="tv-board-frame">
            <div class="tv-board-grid" id="tv-board-grid"></div>
          </div>
          <div class="tv-board-footer">
            <div class="tv-status-banner" id="tv-status-banner">¡Listos para girar!</div>
            <div class="tv-used-letters" id="tv-used-letters" aria-label="Letras usadas"></div>
          </div>
        </section>

        <section class="tv-wheel-column" aria-label="Ruleta de la suerte">
          <div class="tv-wheel-canvas-wrap">
            <canvas id="tv-wheel-canvas" class="tv-wheel-canvas"></canvas>
          </div>
          <div class="tv-wheel-callout" id="tv-wheel-callout">¡GIRA LA RULETA!</div>
        </section>
      </main>

      <footer class="tv-scoreboard" id="tv-scoreboard" aria-label="Marcador de familias"></footer>
    </div>

    <!-- ================================================================
         PANTALLA 1: PRESENTACIÓN TIPO PROGRAMA DE TV (VIDEO INTRO + LOGO)
         ================================================================ -->
    <section class="tv-screen-layer" id="tv-intro-screen" aria-label="Presentación del programa">
      <video
        id="tv-intro-video"
        class="tv-intro-video"
        src="./Rueda_Intro.mp4"
        playsinline
        muted
        loop
        autoplay
        preload="auto"
      ></video>
      <div class="tv-intro-scrim" aria-hidden="true"></div>
      <div class="tv-intro-beams" aria-hidden="true"></div>

      <div class="tv-intro-content">
        <div class="tv-intro-logo-stage">
          <div class="tv-intro-logo-halo"></div>
          <img src="./assets/logo-rueda.png" alt="La Rueda de la Suerte" />
        </div>
        <span class="tv-intro-kicker">★ Edición Familia Vázquez López · 2027 ★</span>
        <h2 class="tv-intro-headline">La Rueda de la Suerte</h2>
        <p class="tv-intro-subtitle">Especial Hermanos Vázquez</p>
        <div class="tv-intro-families" id="tv-intro-families"></div>
        <div class="tv-intro-cta-row">
          <button type="button" class="tv-intro-btn" id="btn-intro-audio">
            ${icon('play', 'ui-icon ui-icon-lg')}
            <span id="intro-audio-label">Reproducir Intro con Audio / Pantalla Completa</span>
          </button>
        </div>
        <footer class="tv-intro-credits">
          <span><strong>© 2027 Grupo Ruvanta de Negocios Digitales (GRN RUVANTA®).</strong> Todos los derechos reservados.</span>
          <span>Concepto y producción de <strong>RTS | Rubs TV Shows</strong>, en colaboración estratégica con <strong>RDS | Rubs Digital Studio</strong>.</span>
        </footer>
      </div>

      <div class="tv-intro-video-hud" id="tv-intro-video-hud">
        <button type="button" class="tv-intro-hud-pill" id="btn-video-unmute" style="display:none;">
          ${icon('volumeOn', 'ui-icon ui-icon-sm')}
          <span>Activar Sonido del Video</span>
        </button>
        <span style="flex:1;"></span>
        <button type="button" class="tv-intro-hud-pill is-subtle" id="btn-video-skip">
          ${icon('skipNext', 'ui-icon ui-icon-sm')}
          <span>Ir al Tablero</span>
        </button>
      </div>
    </section>

    <!-- ================================================================
         PANTALLA 2: INSTRUCCIONES Y REGLAS DEL JUEGO (55" TV)
         ================================================================ -->
    <section class="tv-screen-layer" id="tv-rules-screen" aria-label="Instrucciones y reglas del juego">
      <div class="tv-rules-container">
        <div class="tv-rules-header">
          <div class="tv-brand-cluster">
            <div class="brand-emblem tv-logo">
              <img src="./assets/logo-rueda.png" alt="La Rueda de la Suerte" />
            </div>
            <div>
              <span class="tv-edition-seal">★ Familia Vázquez López · Especial Hermanos Vázquez 2027</span>
              <h2 class="tv-rules-title">¿Cómo se juega?</h2>
            </div>
          </div>
          <button type="button" class="tv-audio-btn" id="btn-rules-audio">
            ${icon('fullscreen')}
            <span>Audio / Pantalla Completa</span>
          </button>
        </div>

        <div class="tv-rules-grid">
          <article class="tv-rule-card" style="--rule-accent:#1DE9FF">
            <div class="tv-rule-head">
              <span class="tv-rule-emoji">🎡</span>
              <h3>1. Gira y Acumula Puntos</h3>
            </div>
            <ul class="tv-rule-list">
              <li>En su turno, la familia <strong>gira la ruleta</strong> y dice una <strong>consonante</strong>.</li>
              <li>Si la letra aparece en el panel, ganan <strong>puntos × cada aparición</strong> y <strong>siguen jugando</strong>.</li>
              <li>¡Todos los premios son en <strong>puntos</strong>!</li>
            </ul>
          </article>

          <article class="tv-rule-card" style="--rule-accent:#F5B935">
            <div class="tv-rule-head">
              <span class="tv-rule-emoji">🔤</span>
              <h3>2. Comprar Vocal y Resolver</h3>
            </div>
            <ul class="tv-rule-list">
              <li>Pueden <strong>comprar una vocal por ${formatPoints(VOWEL_COST)}</strong> usando sus puntos de ronda.</li>
              <li>Si creen saber la frase completa, pueden pedir <strong>Resolver el Panel</strong>.</li>
              <li>Solo la familia que resuelve la frase pasa sus <strong>puntos de ronda al Total</strong>.</li>
            </ul>
          </article>

          <article class="tv-rule-card" style="--rule-accent:#7ED938">
            <div class="tv-rule-head">
              <span class="tv-rule-emoji">⏱️</span>
              <h3>3. Tiempos y Cambio de Turno</h3>
            </div>
            <ul class="tv-rule-list">
              <li>Cuando el presentador active el reloj, tienen <strong>${TURN_SECONDS} segundos</strong> para responder.</li>
              <li>Si la letra <strong>no está</strong> en el tablero o se <strong>acaba el tiempo</strong>, pasa el turno.</li>
              <li>También pasa el turno si fallan al intentar resolver la frase completa.</li>
            </ul>
          </article>

          <article class="tv-rule-card" style="--rule-accent:#E83E8C">
            <div class="tv-rule-head">
              <span class="tv-rule-emoji">⚡</span>
              <h3>4. Casillas y Penalizaciones</h3>
            </div>
            <ul class="tv-rule-list">
              <li><strong>💥 QUIEBRA:</strong> pierden todos sus puntos de la <strong>ronda actual</strong> y ceden el turno.</li>
              <li><strong>⏳ PIERDE TURNO:</strong> conservan sus puntos, pero pasa el turno a la siguiente familia.</li>
              <li><strong>★ COMODÍN:</strong> ganan 1 Comodín y juegan por <strong>${formatPoints(WILDCARD_BONUS_VALUE)}</strong> por consonante.</li>
            </ul>
          </article>
        </div>

        <div style="display:flex;flex-direction:column;gap:6px;">
          <div class="tv-rules-footer">
            🏆 ¡La familia con más puntos totales será la Gran Campeona de los Hermanos Vázquez 2027!
          </div>
          <div class="tv-rules-credits">
            © 2027 Grupo Ruvanta de Negocios Digitales (GRN RUVANTA®). Todos los derechos reservados. · Concepto y producción de RTS | Rubs TV Shows, en colaboración estratégica con RDS | Rubs Digital Studio.
          </div>
        </div>
      </div>
    </section>

    <div class="tv-countdown-badge" id="tv-countdown-badge" aria-live="polite">
      <span class="tv-countdown-num tabular" id="tv-countdown-num">${TURN_SECONDS}</span>
      <span class="tv-countdown-lbl">SEGUNDOS</span>
    </div>

    <canvas id="tv-confetti-canvas" class="tv-confetti-canvas"></canvas>

    <div id="tv-fx-overlay" class="tv-fx-overlay" aria-live="assertive">
      <div class="tv-fx-card">
        <div class="tv-fx-icon" id="tv-fx-icon"></div>
        <h2 class="tv-fx-title" id="tv-fx-title"></h2>
        <p class="tv-fx-subtitle" id="tv-fx-subtitle"></p>
      </div>
    </div>
  `;

  const logoImg = root.querySelector('#tv-logo-img');
  const logoWrap = root.querySelector('#tv-logo-wrap');
  logoImg.addEventListener('error', () => logoWrap.classList.add('is-fallback'));

  const populateMarquees = () => {
    const horizCount = Math.max(18, Math.floor(window.innerWidth / 46));
    const vertCount = Math.max(10, Math.floor(window.innerHeight / 48));
    createMarqueeBulbs(root.querySelector('#tv-marquee-top'), horizCount);
    createMarqueeBulbs(root.querySelector('#tv-marquee-bottom'), horizCount);
    createMarqueeBulbs(root.querySelector('#tv-marquee-left'), vertCount);
    createMarqueeBulbs(root.querySelector('#tv-marquee-right'), vertCount);
    createMarqueeBulbs(root.querySelector('#tv-header-lights'), Math.max(12, Math.floor(horizCount * 0.7)));
  };
  populateMarquees();
  window.addEventListener('resize', populateMarquees);

  const introScreenEl = root.querySelector('#tv-intro-screen');
  const introVideoEl = root.querySelector('#tv-intro-video');
  const introFamiliesEl = root.querySelector('#tv-intro-families');
  const introAudioBtn = root.querySelector('#btn-intro-audio');
  const introAudioLabelEl = root.querySelector('#intro-audio-label');
  const videoUnmuteBtn = root.querySelector('#btn-video-unmute');
  const videoSkipBtn = root.querySelector('#btn-video-skip');
  const rulesScreenEl = root.querySelector('#tv-rules-screen');
  const rulesAudioBtn = root.querySelector('#btn-rules-audio');

  const categoryEl = root.querySelector('#tv-category');
  const boardFrameEl = root.querySelector('#tv-board-frame');
  const boardGridEl = root.querySelector('#tv-board-grid');
  const statusBannerEl = root.querySelector('#tv-status-banner');
  const usedLettersEl = root.querySelector('#tv-used-letters');
  const wheelCalloutEl = root.querySelector('#tv-wheel-callout');
  const scoreboardEl = root.querySelector('#tv-scoreboard');
  const audioFsBtn = root.querySelector('#btn-tv-audio-fs');
  const audioIconEl = root.querySelector('#tv-audio-icon');
  const audioLabelEl = root.querySelector('#tv-audio-label');
  const fxOverlayEl = root.querySelector('#tv-fx-overlay');
  const fxIconEl = root.querySelector('#tv-fx-icon');
  const fxTitleEl = root.querySelector('#tv-fx-title');
  const fxSubtitleEl = root.querySelector('#tv-fx-subtitle');
  const countdownBadgeEl = root.querySelector('#tv-countdown-badge');
  const countdownNumEl = root.querySelector('#tv-countdown-num');

  const confetti = new ConfettiController(root.querySelector('#tv-confetti-canvas'));
  const wheel = new WheelRenderer(root.querySelector('#tv-wheel-canvas'), {
    onPegTick: (speedRatio) => audio.playWheelTick(speedRatio),
  });

  const loadedSnap = sync.loadStateSnapshot();
  let currentState =
    loadedSnap && loadedSnap.version >= 3
      ? loadedSnap
      : createInitialState(loadPhrases(), 5);
  let renderedPhraseKey = '';
  let previousRevealedSet = new Set();
  let revealTimers = [];
  let fxTimeout = null;
  let suspenseTimeout = null;
  let countdownInterval = null;
  let isCinemaIntroPlaying = false;
  let videoHasError = false;

  introVideoEl.addEventListener('error', () => {
    videoHasError = true;
    introVideoEl.style.display = 'none';
  });

  function setAmbientIntroVideo(active) {
    if (videoHasError) return;
    if (!active) {
      isCinemaIntroPlaying = false;
      introScreenEl.classList.remove('is-playing-video');
      videoUnmuteBtn.style.display = 'none';
      introVideoEl.pause();
      return;
    }
    if (!isCinemaIntroPlaying) {
      introVideoEl.loop = true;
      introVideoEl.muted = true;
      introVideoEl.play().catch(() => {});
    }
  }

  async function playFullIntroVideo({ autoAdvance = true } = {}) {
    if (videoHasError) {
      audio.playShowIntro();
      return;
    }

    currentState.tvScreen = 'intro';
    introScreenEl.scrollTop = 0;
    introScreenEl.scrollLeft = 0;
    introScreenEl.classList.add('is-active');
    rulesScreenEl.classList.remove('is-active');
    stopCountdown();
    hideFullscreenFx();

    isCinemaIntroPlaying = true;
    introScreenEl.classList.add('is-playing-video');
    videoUnmuteBtn.style.display = 'none';

    introVideoEl.dataset.autoAdvance = autoAdvance ? 'true' : 'false';
    introVideoEl.loop = false;
    introVideoEl.currentTime = 0;
    introVideoEl.volume = typeof currentState.volume === 'number' ? currentState.volume : 0.82;
    introVideoEl.muted = Boolean(currentState.muted);

    try {
      await introVideoEl.play();
    } catch {
      // Si el navegador bloquea reproducción con sonido antes del clic en TV,
      // reproduce en silencio sin trabarse y muestra el botón de activar sonido
      introVideoEl.muted = true;
      if (!currentState.muted) {
        videoUnmuteBtn.style.display = 'inline-flex';
      }
      introVideoEl.play().catch(() => {
        isCinemaIntroPlaying = false;
        introScreenEl.classList.remove('is-playing-video');
      });
    }
  }

  function finishIntroToGame() {
    videoSkipBtn.blur();
    videoUnmuteBtn.blur();
    introScreenEl.scrollTop = 0;
    introScreenEl.scrollLeft = 0;
    isCinemaIntroPlaying = false;
    introScreenEl.classList.remove('is-playing-video');
    videoUnmuteBtn.style.display = 'none';
    introVideoEl.pause();
    currentState.tvScreen = 'game';
    applyTvScreen('game');
    sync.send('TV_INTRO_ENDED', { nextScreen: 'game' });
  }

  introVideoEl.addEventListener('ended', () => {
    if (!isCinemaIntroPlaying) return;
    if (introVideoEl.dataset.autoAdvance === 'true') {
      finishIntroToGame();
    } else {
      isCinemaIntroPlaying = false;
      introScreenEl.classList.remove('is-playing-video');
      videoUnmuteBtn.style.display = 'none';
      setAmbientIntroVideo(true);
    }
  });

  videoUnmuteBtn.addEventListener('click', async () => {
    await audio.unlock();
    introVideoEl.muted = Boolean(currentState.muted);
    videoUnmuteBtn.style.display = 'none';
    updateAudioButtonUi();
  });

  videoSkipBtn.addEventListener('click', () => {
    finishIntroToGame();
  });

  function applyTheme(theme) {
    const resolved = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', resolved);
    wheel.setTheme(resolved);
  }

  function applyTvScreen(screenName) {
    const mode = screenName === 'intro' || screenName === 'rules' ? screenName : 'game';
    introScreenEl.classList.toggle('is-active', mode === 'intro');
    rulesScreenEl.classList.toggle('is-active', mode === 'rules');
    setAmbientIntroVideo(mode === 'intro');
    if (mode !== 'game') {
      stopCountdown();
      hideFullscreenFx();
    }
  }

  function clearRevealTimers() {
    revealTimers.forEach((id) => clearTimeout(id));
    revealTimers = [];
  }

  function stopCountdown() {
    if (countdownInterval) {
      clearInterval(countdownInterval);
      countdownInterval = null;
    }
    countdownBadgeEl.classList.remove('is-visible', 'is-urgent');
  }

  function startCountdown(seconds = TURN_SECONDS) {
    stopCountdown();
    let remaining = Math.max(1, Math.min(30, Number(seconds) || TURN_SECONDS));
    countdownNumEl.textContent = String(remaining);
    countdownBadgeEl.classList.add('is-visible');
    countdownBadgeEl.classList.toggle('is-urgent', remaining <= 3);
    audio.playCountdownTick(remaining);

    countdownInterval = setInterval(() => {
      remaining -= 1;
      if (remaining > 0) {
        countdownNumEl.textContent = String(remaining);
        countdownBadgeEl.classList.toggle('is-urgent', remaining <= 3);
        audio.playCountdownTick(remaining);
      } else {
        countdownNumEl.textContent = '0';
        countdownBadgeEl.classList.add('is-urgent');
        audio.playTimeUp();
        clearInterval(countdownInterval);
        countdownInterval = null;
        setTimeout(() => {
          countdownBadgeEl.classList.remove('is-visible', 'is-urgent');
        }, 1200);
      }
    }, 1000);
  }

  function triggerSuspensePulse(ms = 2300) {
    if (suspenseTimeout) clearTimeout(suspenseTimeout);
    boardFrameEl.classList.add('is-suspense');
    suspenseTimeout = setTimeout(() => {
      boardFrameEl.classList.remove('is-suspense');
    }, ms);
  }

  function showFullscreenFx(kind, title, subtitle, fxIcon, durationMs = 2800) {
    if (fxTimeout) {
      clearTimeout(fxTimeout);
      fxTimeout = null;
    }
    fxOverlayEl.className = `tv-fx-overlay fx-${kind} is-visible`;
    fxIconEl.textContent = fxIcon;
    fxTitleEl.textContent = title;
    fxSubtitleEl.textContent = subtitle;

    if (durationMs > 0) {
      fxTimeout = setTimeout(() => {
        fxOverlayEl.classList.remove('is-visible');
      }, durationMs);
    }
  }

  function hideFullscreenFx() {
    if (fxTimeout) {
      clearTimeout(fxTimeout);
      fxTimeout = null;
    }
    fxOverlayEl.classList.remove('is-visible');
  }

  function buildBoardDom(phraseText, revealedLetters) {
    clearRevealTimers();
    const layout = buildBoardLayout(phraseText);
    const revealedSet = new Set(revealedLetters || []);
    boardGridEl.innerHTML = '';

    layout.grid.forEach((rowCells) => {
      const rowEl = document.createElement('div');
      rowEl.className = 'tv-board-row';
      rowEl.style.gridTemplateColumns = `repeat(${layout.cols}, minmax(0, 1fr))`;

      rowCells.forEach((cell) => {
        const tileEl = document.createElement('div');
        tileEl.className = 'letter-tile';

        if (cell.isSpace) {
          tileEl.innerHTML = '<div class="letter-tile-space"></div>';
        } else if (cell.isPunctuation) {
          tileEl.classList.add('is-revealed');
          tileEl.innerHTML = `
            <div class="letter-tile-inner">
              <div class="letter-tile-face letter-tile-front"></div>
              <div class="letter-tile-face letter-tile-back">${cell.char}</div>
            </div>
          `;
        } else {
          tileEl.dataset.letter = cell.normalized;
          if (revealedSet.has(cell.normalized)) {
            tileEl.classList.add('is-revealed');
          }
          tileEl.innerHTML = `
            <div class="letter-tile-inner">
              <div class="letter-tile-face letter-tile-front"></div>
              <div class="letter-tile-face letter-tile-back">${cell.char}</div>
            </div>
          `;
        }
        rowEl.appendChild(tileEl);
      });

      boardGridEl.appendChild(rowEl);
    });

    previousRevealedSet = new Set(revealedSet);
  }

  function syncBoardReveals(revealedLetters, animateNewlyRevealed = true) {
    const nextSet = new Set(revealedLetters || []);
    const allTiles = Array.from(boardGridEl.querySelectorAll('.letter-tile[data-letter]'));
    const newlyRevealedTiles = [];

    allTiles.forEach((tile) => {
      const norm = tile.dataset.letter;
      const shouldReveal = nextSet.has(norm);
      const wasRevealed = previousRevealedSet.has(norm);

      if (shouldReveal && !wasRevealed) {
        if (animateNewlyRevealed) {
          newlyRevealedTiles.push(tile);
        } else {
          tile.classList.add('is-revealed');
        }
      } else if (!shouldReveal) {
        tile.classList.remove('is-revealed', 'is-just-revealed');
      } else {
        tile.classList.add('is-revealed');
      }
    });

    if (newlyRevealedTiles.length > 0) {
      const staggerMs = newlyRevealedTiles.length > 7 ? 55 : 175;
      newlyRevealedTiles.forEach((tile, idx) => {
        const timerId = setTimeout(() => {
          tile.classList.add('is-revealed', 'is-just-revealed');
          if (newlyRevealedTiles.length <= 7) {
            audio.playLetterHit(idx);
          }
          setTimeout(() => tile.classList.remove('is-just-revealed'), 950);
        }, idx * staggerMs);
        revealTimers.push(timerId);
      });
    }

    previousRevealedSet = nextSet;
  }

  function renderUsedLetters(state) {
    const used = state.usedLetters || [];
    if (used.length === 0) {
      usedLettersEl.innerHTML = '';
      return;
    }
    usedLettersEl.innerHTML = used
      .map((letter) => {
        const hits = countLetterOccurrences(state.phraseText, letter);
        return `<span class="tv-used-chip ${hits > 0 ? 'is-hit' : 'is-miss'}">${letter}</span>`;
      })
      .join('');
  }

  function renderWheelCallout(state) {
    wheelCalloutEl.classList.toggle('is-spinning', state.phase === 'SPINNING');
    if (state.phase === 'SPINNING') {
      wheelCalloutEl.textContent = '✨ ¡GIRANDO RULETA!';
      return;
    }
    if (state.phase === 'ROUND_WON') {
      wheelCalloutEl.textContent = '🏆 ¡PANEL RESUELTO!';
      return;
    }
    if (state.currentSegment) {
      const seg = state.currentSegment;
      if (seg.type === 'points') {
        wheelCalloutEl.textContent = `${formatPoints(seg.value)} · CONSONANTE`;
      } else if (seg.type === 'wildcard') {
        wheelCalloutEl.textContent = `★ COMODÍN (${formatPoints(seg.value)})`;
      } else {
        wheelCalloutEl.textContent = seg.label;
      }
      return;
    }
    wheelCalloutEl.textContent = '¡GIRA LA RULETA!';
  }

  function renderIntroFamilies(state) {
    introFamiliesEl.innerHTML = (state.teams || [])
      .map(
        (team) => `
          <span class="tv-intro-family-pill" style="--team-accent:${team.color || '#1DE9FF'}">
            <span>${team.icon || '⭐'}</span>
            <span>${escapeHtml(team.name)}</span>
          </span>
        `
      )
      .join('');
  }

  function renderScoreboard(state) {
    const teams = state.teams || [];
    scoreboardEl.style.setProperty('--team-count', String(Math.max(2, teams.length)));

    scoreboardEl.innerHTML = teams
      .map((team, idx) => {
        const isActive = idx === state.activeTeamIndex;
        const accent = team.color || '#1DE9FF';
        const { prefix, main } = splitFamilyName(team.name);
        const wildcardsHtml =
          team.wildcards > 0 ? `<span class="tv-team-wildcards">★ ×${team.wildcards}</span>` : '';

        return `
          <article class="tv-team-card ${isActive ? 'is-active' : ''}" style="--team-accent:${accent}">
            <div>
              <div class="tv-team-header-row">
                ${
                  isActive
                    ? '<span class="tv-team-turn-pill">▶ EN TURNO</span>'
                    : `<span class="tv-family-eyebrow">${team.icon || '⭐'} ${prefix || 'EQUIPO'}</span>`
                }
                ${wildcardsHtml}
              </div>
              <div class="tv-team-name" title="${escapeHtml(team.name)}">${escapeHtml(main)}</div>
            </div>

            <div class="tv-team-scores">
              <div class="tv-score-box">
                <span class="tv-score-label">Ronda</span>
                <span class="tv-score-round tabular">${formatPointsNumber(team.roundScore)}<span class="tv-pts-unit">pts</span></span>
              </div>
              <div class="tv-score-box is-right">
                <span class="tv-score-label">Total</span>
                <span class="tv-score-total tabular">${formatPointsNumber(team.totalScore)}<span class="tv-pts-unit">pts</span></span>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderState(state, { animateReveals = true } = {}) {
    currentState = state;
    applyTheme(state.theme || 'dark');
    applyTvScreen(state.tvScreen || 'intro');
    audio.setMuted(Boolean(state.muted));
    if (typeof state.volume === 'number') {
      audio.setVolume(state.volume);
    }
    updateAudioButtonUi();

    categoryEl.textContent = state.category || 'GENERAL';

    const phraseKey = `${state.phraseId || ''}::${state.phraseText || ''}`;
    if (phraseKey !== renderedPhraseKey) {
      renderedPhraseKey = phraseKey;
      buildBoardDom(state.phraseText, state.revealedLetters);
      hideFullscreenFx();
      stopCountdown();
      confetti.stop();
    } else {
      syncBoardReveals(state.revealedLetters, animateReveals);
    }

    statusBannerEl.textContent = state.statusMessage || '¡Listos para girar!';
    statusBannerEl.classList.toggle(
      'is-miss',
      Boolean(state.lastLetterEvent && state.lastLetterEvent.count === 0)
    );

    renderIntroFamilies(state);
    renderUsedLetters(state);
    renderWheelCallout(state);
    renderScoreboard(state);

    if (state.phase !== 'SPINNING' && !wheel.spinning) {
      wheel.setAngle(state.wheelAngle || 0);
      if (state.currentSegment) {
        const idx = state.activeSpin?.targetIndex ?? null;
        if (idx !== null) wheel.setHighlightSegment(idx);
      } else {
        wheel.setHighlightSegment(null);
      }
    }
  }

  function updateAudioButtonUi() {
    if (currentState.muted) {
      audioIconEl.innerHTML = icon('volumeOff');
      audioLabelEl.textContent = 'Silenciado';
      audioFsBtn.classList.add('is-ready');
      introAudioLabelEl.textContent = 'Audio Silenciado · Reproducir Video Intro';
      return;
    }
    if (audio.unlocked) {
      audioIconEl.innerHTML = document.fullscreenElement ? icon('volumeOn') : icon('fullscreen');
      audioLabelEl.textContent = document.fullscreenElement ? 'Audio TV OK' : 'Pantalla Completa';
      audioFsBtn.classList.add('is-ready');
      introAudioLabelEl.textContent = '▶ Reproducir Video Intro en Pantalla Completa';
    } else {
      audioIconEl.innerHTML = icon('volumeOn');
      audioLabelEl.textContent = 'Audio / Pantalla Completa';
      audioFsBtn.classList.remove('is-ready');
      introAudioLabelEl.textContent = 'Reproducir Intro con Audio / Pantalla Completa';
    }
  }

  async function handleUnlockAndFullscreen({ launchIntroVideo = false } = {}) {
    await audio.unlock();
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        // Ignorar si fullscreen no está permitido
      }
    } else if (document.fullscreenElement && document.exitFullscreen && !launchIntroVideo) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignorar
      }
    }
    updateAudioButtonUi();
    if (launchIntroVideo) {
      await playFullIntroVideo({ autoAdvance: true });
    }
  }

  audioFsBtn.addEventListener('click', () => handleUnlockAndFullscreen({ launchIntroVideo: false }));
  introAudioBtn.addEventListener('click', () => handleUnlockAndFullscreen({ launchIntroVideo: true }));
  rulesAudioBtn.addEventListener('click', () => handleUnlockAndFullscreen({ launchIntroVideo: false }));

  document.addEventListener('fullscreenchange', updateAudioButtonUi);

  sync.subscribe((msg) => {
    switch (msg.type) {
      case 'STATE_SYNC': {
        if (msg.payload?.state) {
          renderState(msg.payload.state, {
            animateReveals: msg.payload.animateReveals !== false,
          });
        }
        break;
      }
      case 'TV_SCREEN': {
        const nextScreen = msg.payload?.screen || 'game';
        currentState.tvScreen = nextScreen;
        if (nextScreen === 'intro' && msg.payload?.playVideo) {
          playFullIntroVideo({ autoAdvance: msg.payload?.autoAdvance !== false });
        } else {
          isCinemaIntroPlaying = false;
          introScreenEl.classList.remove('is-playing-video');
          applyTvScreen(nextScreen);
        }
        break;
      }
      case 'PLAY_INTRO_VIDEO': {
        playFullIntroVideo({ autoAdvance: msg.payload?.autoAdvance !== false });
        break;
      }
      case 'THEME_CHANGE': {
        applyTheme(msg.payload?.theme || 'dark');
        currentState.theme = msg.payload?.theme || 'dark';
        break;
      }
      case 'SPIN_START': {
        const plan = msg.payload?.plan;
        if (plan) {
          currentState.tvScreen = 'game';
          applyTvScreen('game');
          hideFullscreenFx();
          stopCountdown();
          wheelCalloutEl.classList.add('is-spinning');
          wheelCalloutEl.textContent = '✨ ¡GIRANDO RULETA!';
          wheel.spinToPlan(plan);
        }
        break;
      }
      case 'SPIN_CANCEL': {
        wheel.cancelSpin(msg.payload?.wheelAngle ?? 0);
        hideFullscreenFx();
        stopCountdown();
        confetti.stop();
        break;
      }
      case 'AUDIO_MUTE': {
        const muted = Boolean(msg.payload?.muted);
        audio.setMuted(muted);
        currentState.muted = muted;
        if (isCinemaIntroPlaying) {
          introVideoEl.muted = muted;
        }
        updateAudioButtonUi();
        break;
      }
      case 'AUDIO_VOLUME': {
        if (typeof msg.payload?.volume === 'number') {
          audio.setVolume(msg.payload.volume);
          currentState.volume = msg.payload.volume;
          introVideoEl.volume = Math.max(0, Math.min(1, msg.payload.volume));
        }
        break;
      }
      case 'FX_TRIGGER': {
        const { kind, teamName, pointsWon, letter, seconds } = msg.payload || {};
        if (kind === 'BANKRUPT') {
          audio.playBankrupt();
          showFullscreenFx(
            'bankrupt',
            '¡QUIEBRA!',
            `${teamName || 'Familia'} pierde sus puntos de ronda y cede el turno`,
            '💥',
            3200
          );
        } else if (kind === 'LOSE_TURN') {
          audio.playLoseTurn();
          showFullscreenFx(
            'lose_turn',
            'PIERDE TURNO',
            `${teamName || 'Familia'} cede el turno a la siguiente familia`,
            '⏳',
            2600
          );
        } else if (kind === 'WILDCARD') {
          audio.playWildcard();
          showFullscreenFx(
            'wildcard',
            '¡COMODÍN!',
            `${teamName || 'Familia'} gana +1 Comodín y juega por ${formatPoints(WILDCARD_BONUS_VALUE)}`,
            '★',
            2900
          );
        } else if (kind === 'SOLVE_VICTORY') {
          stopCountdown();
          audio.playSolveVictory();
          confetti.launch(5800);
          showFullscreenFx(
            'victory',
            '¡PANEL RESUELTO!',
            `${teamName || '¡Felicidades!'} suma ${formatPoints(pointsWon || 0)} a su marcador total`,
            '🏆',
            4800
          );
        } else if (kind === 'LETTER_MISS') {
          audio.playLetterMiss();
          statusBannerEl.classList.add('is-miss');
          if (letter) {
            statusBannerEl.textContent = `✖ La letra "${letter}" no está en el panel`;
          }
        } else if (kind === 'BUY_VOWEL') {
          audio.playBuyVowel();
        } else if (kind === 'TURN_CHANGE') {
          audio.playTurnChange();
        } else if (kind === 'SHOW_INTRO') {
          playFullIntroVideo({ autoAdvance: true });
        } else if (kind === 'APPLAUSE') {
          audio.playApplause();
          showFullscreenFx('applause', '¡APLAUSOS!', '¡Gran jugada en familia!', '👏', 2200);
        } else if (kind === 'DRUMROLL') {
          audio.playDrumroll();
          triggerSuspensePulse(2400);
        } else if (kind === 'CONFETTI_BURST') {
          audio.playSoftConfirm();
          confetti.launch(4400);
        } else if (kind === 'FANFARE') {
          audio.playSolveVictory();
          confetti.launch(4000);
        } else if (kind === 'BELL_HIT') {
          audio.playLetterHit(3);
        } else if (kind === 'COUNTDOWN_START') {
          startCountdown(seconds || TURN_SECONDS);
        } else if (kind === 'COUNTDOWN_STOP') {
          stopCountdown();
        }
        break;
      }
      case 'HOST_PING': {
        sync.send('TV_PONG', { ready: true });
        break;
      }
      default:
        break;
    }
  });

  renderState(currentState, { animateReveals: false });
  sync.send('REQUEST_STATE', {});
  sync.send('TV_PONG', { ready: true });

  const heartbeatInterval = setInterval(() => {
    sync.send('TV_PONG', { ready: true });
  }, 3000);

  return () => {
    clearInterval(heartbeatInterval);
    clearRevealTimers();
    stopCountdown();
    wheel.destroy();
    confetti.destroy();
    sync.destroy();
  };
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
