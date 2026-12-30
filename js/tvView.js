/**
 * Vista Modo Tablero TV (?modo=tv).
 * Proyección limpia 100vh sin scroll, con soporte de tema Oscuro/Claro sincronizado,
 * marquesina dorada, volteo 3D, ruleta física, confeti, cuenta regresiva 10s y efectos en vivo.
 */

import { AudioEngine } from './audio.js';
import { ConfettiController } from './confetti.js';
import { icon } from './icons.js';
import { loadPhrases } from './phrases.js';
import {
  buildBoardLayout,
  countLetterOccurrences,
  createInitialState,
  formatCurrency,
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
            <span class="tv-edition-seal">★ Edición Familia 2027</span>
          </div>
        </div>

        <div class="tv-category-wrap">
          <span class="tv-category-label">Categoría</span>
          <div class="tv-category-value" id="tv-category">CARGANDO...</div>
        </div>

        <div class="tv-utility-actions">
          <button type="button" class="tv-audio-btn" id="btn-tv-audio-fs" title="Activar audio y pantalla completa">
            <span id="tv-audio-icon">${icon('volumeOn')}</span>
            <span id="tv-audio-label">Activar Audio / Pantalla Completa</span>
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

      <footer class="tv-scoreboard" id="tv-scoreboard" aria-label="Marcador de equipos"></footer>
    </div>

    <div class="tv-countdown-badge" id="tv-countdown-badge" aria-live="polite">
      <span class="tv-countdown-num tabular" id="tv-countdown-num">10</span>
      <span class="tv-countdown-lbl">TIEMPO</span>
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

  let currentState = sync.loadStateSnapshot() || createInitialState(loadPhrases());
  let renderedPhraseKey = '';
  let previousRevealedSet = new Set();
  let revealTimers = [];
  let fxTimeout = null;
  let suspenseTimeout = null;
  let countdownInterval = null;

  function applyTheme(theme) {
    const resolved = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', resolved);
    wheel.setTheme(resolved);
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

  function startCountdown(seconds = 10) {
    stopCountdown();
    let remaining = Math.max(1, Math.min(30, Number(seconds) || 10));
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
      const staggerMs = newlyRevealedTiles.length > 7 ? 55 : 165;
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
        wheelCalloutEl.textContent = `${formatCurrency(seg.value)} · ELIGE CONSONANTE`;
      } else if (seg.type === 'wildcard') {
        wheelCalloutEl.textContent = `★ COMODÍN (${formatCurrency(seg.value)})`;
      } else {
        wheelCalloutEl.textContent = seg.label;
      }
      return;
    }
    wheelCalloutEl.textContent = '¡GIRA LA RULETA!';
  }

  function renderScoreboard(state) {
    scoreboardEl.innerHTML = (state.teams || [])
      .map((team, idx) => {
        const isActive = idx === state.activeTeamIndex;
        const accent = team.color || '#1DE9FF';
        const avatar = team.icon ? `${team.icon} ` : '';
        const wildcardsHtml =
          team.wildcards > 0
            ? `<span class="tv-team-wildcards">★ Comodín ×${team.wildcards}</span>`
            : '';
        return `
          <article class="tv-team-card ${isActive ? 'is-active' : ''}" style="--team-accent:${accent}">
            <div class="tv-team-meta">
              ${isActive ? '<span class="tv-team-turn-pill">▶ En Turno</span>' : ''}
              <div class="tv-team-name">${avatar}${escapeHtml(team.name)}</div>
              ${wildcardsHtml}
            </div>
            <div class="tv-team-scores">
              <div class="tv-score-box">
                <span class="tv-score-label">Ronda</span>
                <span class="tv-score-round tabular">${formatCurrency(team.roundScore)}</span>
              </div>
              <div class="tv-score-box">
                <span class="tv-score-label">Total</span>
                <span class="tv-score-total tabular">${formatCurrency(team.totalScore)}</span>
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
      return;
    }
    if (audio.unlocked) {
      audioIconEl.innerHTML = document.fullscreenElement ? icon('volumeOn') : icon('fullscreen');
      audioLabelEl.textContent = document.fullscreenElement ? 'Audio OK' : 'Pantalla Completa';
      audioFsBtn.classList.add('is-ready');
    } else {
      audioIconEl.innerHTML = icon('volumeOn');
      audioLabelEl.textContent = 'Activar Audio / Pantalla Completa';
      audioFsBtn.classList.remove('is-ready');
    }
  }

  audioFsBtn.addEventListener('click', async () => {
    await audio.unlock();
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        // Ignorar si fullscreen no está permitido
      }
    } else if (document.fullscreenElement && document.exitFullscreen) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignorar
      }
    }
    updateAudioButtonUi();
  });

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
      case 'THEME_CHANGE': {
        applyTheme(msg.payload?.theme || 'dark');
        currentState.theme = msg.payload?.theme || 'dark';
        break;
      }
      case 'SPIN_START': {
        const plan = msg.payload?.plan;
        if (plan) {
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
        audio.setMuted(Boolean(msg.payload?.muted));
        currentState.muted = Boolean(msg.payload?.muted);
        updateAudioButtonUi();
        break;
      }
      case 'AUDIO_VOLUME': {
        if (typeof msg.payload?.volume === 'number') {
          audio.setVolume(msg.payload.volume);
          currentState.volume = msg.payload.volume;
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
            `${teamName || 'Equipo'} pierde su puntaje de ronda y cede el turno`,
            '💥',
            3000
          );
        } else if (kind === 'LOSE_TURN') {
          audio.playLoseTurn();
          showFullscreenFx(
            'lose_turn',
            'PIERDE TURNO',
            `${teamName || 'Equipo'} cede el turno al siguiente equipo`,
            '⏳',
            2600
          );
        } else if (kind === 'WILDCARD') {
          audio.playWildcard();
          showFullscreenFx(
            'wildcard',
            '¡COMODÍN!',
            `${teamName || 'Equipo'} gana +1 Comodín y juega por $500`,
            '★',
            2900
          );
        } else if (kind === 'SOLVE_VICTORY') {
          stopCountdown();
          audio.playSolveVictory();
          confetti.launch(5600);
          showFullscreenFx(
            'victory',
            '¡PANEL RESUELTO!',
            `${teamName || '¡Felicidades!'} suma ${formatCurrency(pointsWon || 0)} al total`,
            '🏆',
            4600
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
        } else if (kind === 'APPLAUSE') {
          audio.playApplause();
          showFullscreenFx('applause', '¡APLAUSOS!', '¡Gran jugada en familia!', '👏', 2100);
        } else if (kind === 'DRUMROLL') {
          audio.playDrumroll();
          triggerSuspensePulse(2300);
        } else if (kind === 'CONFETTI_BURST') {
          audio.playSoftConfirm();
          confetti.launch(4200);
        } else if (kind === 'FANFARE') {
          audio.playSolveVictory();
          confetti.launch(3800);
        } else if (kind === 'BELL_HIT') {
          audio.playLetterHit(3);
        } else if (kind === 'COUNTDOWN_START') {
          startCountdown(seconds || 10);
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
