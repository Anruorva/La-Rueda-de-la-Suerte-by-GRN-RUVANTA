/**
 * Vista Modo Control Remoto / Presentador (?modo=host, vista por defecto).
 * Estudio UX/UI guiado:
 *  - Control remoto de pantalla TV: Intro del Programa, Reglas Oficiales y Tablero en Vivo.
 *  - 5 Familias precargadas (Ortega Vázquez, Hernández Vázquez, Vázquez Morales, Vázquez Álvarez, Santos Vázquez).
 *  - Sistema 100% en PUNTOS (pts) sin dinero.
 *  - 4 pestañas limpias: En Vivo, Efectos (sonidos realistas de TV), Familias y Frases.
 */

import { AudioEngine } from './audio.js';
import { icon } from './icons.js';
import {
  addPhrase,
  deletePhrase,
  exportPhrasesToJson,
  loadPhrases,
  parseImportedPhrases,
  resetDefaultPhrases,
  savePhrases,
  updatePhrase,
} from './phrases.js';
import {
  CONSONANTS,
  TEAM_ACCENTS,
  TURN_SECONDS,
  VOWELS,
  VOWEL_COST,
  WILDCARD_BONUS_VALUE,
  areAllLettersRevealed,
  buildBoardLayout,
  cloneState,
  computeSpinPlan,
  countLetterOccurrences,
  createInitialState,
  createTeam,
  formatPoints,
  formatPointsNumber,
  getPhraseLetterCounts,
  isSpanishLetter,
  normalizeSpanishLetter,
  splitFamilyName,
} from './state.js';
import { SyncBus } from './sync.js';

const MAX_UNDO_HISTORY = 30;
const THEME_STORAGE_KEY = 'rueda2027_theme_pref';
const TEAM_ICON_OPTIONS = ['☀️', '⭐', '🌙', '☄️', '🏆', '💎', '🔥', '🎯'];
const PRESET_CATEGORIES = [
  'Refrán Mexicano',
  'Cultura General',
  'Cine',
  'Familia',
  'Música',
  'Comida',
  'Deportes',
];

const SOUNDBOARD_PADS = [
  { id: 'SHOW_INTRO', emoji: '🎬', title: 'Video Intro del Show', desc: 'Reproduce Rueda_Intro.mp4 a pantalla completa y pasa al tablero al terminar', color: '#1982FF', glow: 'rgba(25, 130, 255, 0.28)' },
  { id: 'DRUMROLL', emoji: '🥁', title: 'Redoble de Tarola', desc: 'Redoble realista con platillo y destello de suspenso en TV', color: '#F5B935', glow: 'rgba(245, 185, 53, 0.28)' },
  { id: 'APPLAUSE', emoji: '👏', title: 'Aplausos de Estudio', desc: 'Ovación estéreo de público con tarjeta de aplausos en TV', color: '#12C2B8', glow: 'rgba(18, 194, 184, 0.26)' },
  { id: 'COUNTDOWN_START', emoji: '⏱️', title: `Reloj ${TURN_SECONDS} Segundos`, desc: 'Cuenta regresiva TV con reloj de tensión y bocina al final', color: '#1DE9FF', glow: 'rgba(29, 233, 255, 0.26)' },
  { id: 'CONFETTI_BURST', emoji: '🎉', title: 'Lluvia de Confeti', desc: 'Dispara confeti festivo en cualquier momento del show', color: '#E83E8C', glow: 'rgba(232, 62, 140, 0.28)' },
  { id: 'FANFARE', emoji: '🎺', title: 'Fanfarria Big-Band', desc: 'Celebración triunfal con metales, timbales y confeti', color: '#FF7A1A', glow: 'rgba(255, 122, 26, 0.28)' },
  { id: 'BELL_HIT', emoji: '🔔', title: 'Campana de Acierto', desc: 'Campana cristalina de programa de TV para confirmar aciertos', color: '#7ED938', glow: 'rgba(126, 217, 56, 0.25)' },
  { id: 'LETTER_MISS', emoji: '✖️', title: 'Chicharra de Error', desc: 'Buzzer clásico de programa de TV cuando fallan al responder', color: '#E83E8C', glow: 'rgba(232, 62, 140, 0.22)' },
];

export function mountHostView(root) {
  document.body.className = 'mode-host';
  document.title = 'La Rueda de la Suerte · Estudio Presentador';

  const sync = new SyncBus('host');
  const localAudio = new AudioEngine();
  let phrases = loadPhrases();

  const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) || 'dark';
  const saved = sync.loadStateSnapshot();
  let state =
    saved && saved.version >= 3 && Array.isArray(saved.teams) && saved.teams.length >= 2
      ? {
          ...saved,
          teams: saved.teams.map((t, i) => createTeam(i, t)),
          phase: saved.phase === 'SPINNING' ? 'READY_TO_SPIN' : saved.phase,
          activeSpin: null,
          tvScreen: saved.tvScreen || 'intro',
          theme: saved.theme || savedTheme,
          volume: typeof saved.volume === 'number' ? saved.volume : 0.82,
        }
      : { ...createInitialState(phrases, 5), theme: savedTheme };

  let activeTab = 'live'; // live | fx | teams | phrases
  let maskAnswer = false;
  let phraseFilterCategory = 'Todas';
  let phraseSearchQuery = '';
  let editingPhraseId = null;
  let countdownActive = false;
  let countdownStopTimer = null;

  const undoStack = [];
  let activeSpinTimer = null;
  let tvLastSeenAt = 0;
  let toastTimer = null;

  function applyTheme(theme) {
    const next = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignorar
    }
  }

  applyTheme(state.theme);

  root.innerHTML = `
    <div class="studio-shell">
      <header class="studio-topbar">
        <div class="studio-brand">
          <div class="brand-emblem studio-logo" id="host-logo-wrap">
            <img src="./assets/logo-rueda.png" alt="Logo La Rueda de la Suerte" id="host-logo-img" />
            <div class="brand-emblem-fallback">RUEDA<br />2027</div>
          </div>
          <div class="studio-brand-copy">
            <h1>La Rueda de la Suerte</h1>
            <div class="studio-brand-meta">
              <span class="studio-edition-tag">Familia Vázquez López · 2027</span>
              <span class="tv-conn-pill" id="host-tv-status">
                <span class="tv-conn-dot"></span>
                <span id="host-tv-status-text">TV sin abrir</span>
              </span>
            </div>
          </div>
        </div>

        <nav class="studio-nav" aria-label="Secciones del estudio">
          <button type="button" class="nav-tab is-active" data-tab="live">
            ${icon('play', 'ui-icon ui-icon-sm')}
            <span class="nav-label">En Vivo</span>
          </button>
          <button type="button" class="nav-tab" data-tab="fx">
            ${icon('sparkles', 'ui-icon ui-icon-sm')}
            <span class="nav-label">Efectos</span>
          </button>
          <button type="button" class="nav-tab" data-tab="teams">
            ${icon('users', 'ui-icon ui-icon-sm')}
            <span class="nav-label">Familias</span>
            <span class="nav-badge tabular" id="nav-teams-count">5</span>
          </button>
          <button type="button" class="nav-tab" data-tab="phrases">
            ${icon('book', 'ui-icon ui-icon-sm')}
            <span class="nav-label">Frases</span>
            <span class="nav-badge tabular" id="nav-phrases-count">15</span>
          </button>
        </nav>

        <div class="studio-topbar-actions">
          <a href="./?modo=tv" target="la_rueda_tv_2027" rel="opener" class="btn btn-primary-tv" id="btn-open-tv" style="text-decoration:none;" title="Abrir Tablero TV en una segunda pestaña sincronizada">
            ${icon('tv', 'ui-icon ui-icon-sm')}
            <span>Tablero TV</span>
          </a>
          <button type="button" class="btn btn-icon" id="btn-toggle-theme" title="Cambiar entre tema oscuro y claro">
            ${icon('sun', 'ui-icon')}
          </button>
          <button type="button" class="btn btn-icon" id="btn-toggle-mute" title="Silenciar o activar audio">
            ${icon('volumeOn', 'ui-icon')}
          </button>
          <button type="button" class="btn btn-icon" id="btn-open-help" title="Reglas y atajos de teclado">
            ${icon('help', 'ui-icon')}
          </button>
        </div>
      </header>

      <!-- ================================================================
           PESTAÑA 1: EN VIVO (Control de Escena TV + Flujo Guiado)
           ================================================================ -->
      <main class="studio-view" data-view="live">
        <!-- Control de qué pantalla ven todos en la TV de 55" -->
        <section class="tv-screen-switcher" aria-label="Escena proyectada en TV">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span class="card-eyebrow">${icon('tv', 'ui-icon ui-icon-sm')} Pantalla en TV:</span>
            <div class="tv-screen-pills" id="tv-screen-pills" role="group" aria-label="Cambiar pantalla en TV">
              <button type="button" class="tv-screen-pill" data-tv-screen="intro">🎬 Intro Show</button>
              <button type="button" class="tv-screen-pill" data-tv-screen="rules">📖 Reglas</button>
              <button type="button" class="tv-screen-pill" data-tv-screen="game">🎮 Tablero en Vivo</button>
            </div>
          </div>
          <div class="guided-coach-text">
            <span class="guided-coach-dot"></span>
            <span id="guided-coach-msg">Proyecta la Intro o las Reglas y pulsa Tablero en Vivo para comenzar</span>
          </div>
        </section>

        <!-- Barra guía 1-2-3 -->
        <section class="guided-banner" aria-label="Guía del turno actual" style="padding:9px 16px;">
          <div class="stepper-steps" id="guided-stepper">
            <div class="step-chip" data-step="1">
              <span class="step-num">1</span>
              <span>Girar Ruleta</span>
            </div>
            <span class="step-arrow">→</span>
            <div class="step-chip" data-step="2">
              <span class="step-num">2</span>
              <span>Elegir Letra</span>
            </div>
            <span class="step-arrow">→</span>
            <div class="step-chip" data-step="3">
              <span class="step-num">3</span>
              <span>Resolver o Seguir</span>
            </div>
          </div>
          <button type="button" class="btn btn-sm btn-gold-soft" id="btn-play-intro-video">
            🎬 Reproducir Video Intro
          </button>
        </section>

        <div class="live-grid">
          <div class="live-main-col">
            <section class="studio-card" aria-label="Frase en juego">
              <div class="card-header-row">
                <div class="phrase-meta-bar">
                  <span class="category-badge" id="host-category-text">REFRÁN MEXICANO</span>
                  <div class="progress-track-wrap">
                    <span class="tabular" id="host-phrase-counter">Frase 1 / 15</span>
                    <div class="progress-track"><div class="progress-fill" id="host-progress-fill" style="width:0%"></div></div>
                    <span class="tabular" id="host-progress-summary">0 / 0</span>
                  </div>
                </div>
                <button type="button" class="btn btn-sm" id="btn-toggle-mask" title="Ocultar o mostrar la respuesta en esta pantalla">
                  ${icon('eyeOff', 'ui-icon ui-icon-sm')}
                  <span>Ocultar respuesta</span>
                </button>
              </div>

              <div class="answer-stage" id="host-solved-phrase"></div>

              <div class="live-action-dock">
                <button type="button" class="btn btn-spin-studio" id="btn-spin-wheel">
                  ${icon('wheel', 'ui-icon ui-icon-lg')}
                  <span id="spin-btn-label">Girar Ruleta</span>
                </button>
                <button type="button" class="btn btn-success" id="btn-solve-panel">
                  ${icon('trophy', 'ui-icon ui-icon-sm')}
                  <span>Resolver</span>
                </button>
                <button type="button" class="btn btn-violet" id="btn-next-phrase">
                  ${icon('skipNext', 'ui-icon ui-icon-sm')}
                  <span>Siguiente</span>
                </button>
                <button type="button" class="btn" id="btn-next-turn">
                  ${icon('repeat', 'ui-icon ui-icon-sm')}
                  <span>Turno</span>
                </button>
              </div>

              <div class="wheel-readout-strip">
                <span class="wheel-prize-chip" id="host-wheel-badge">Ruleta lista para girar</span>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span style="font-size:0.78rem;color:var(--text-secondary);font-weight:600;" id="host-status-message"></span>
                  <button type="button" class="btn btn-sm btn-gold-soft" id="btn-undo" disabled>
                    ${icon('undo', 'ui-icon ui-icon-sm')}
                    <span id="undo-label">Deshacer (0)</span>
                  </button>
                </div>
              </div>
            </section>

            <section class="studio-card" aria-label="Teclado de letras">
              <div class="kb-section">
                <div class="kb-header">
                  <h2 class="kb-title">Consonantes</h2>
                  <span class="kb-sub" id="host-consonant-hint">Valor por letra: 100 pts</span>
                </div>
                <div class="kb-grid" id="host-consonants-grid"></div>
              </div>

              <div class="kb-section">
                <div class="kb-header">
                  <h2 class="kb-title">Comprar Vocal (-${formatPoints(VOWEL_COST)})</h2>
                  <span class="kb-sub" id="host-vowel-hint">Descuenta ${formatPoints(VOWEL_COST)} de ronda</span>
                </div>
                <div class="kb-grid is-vowels" id="host-vowels-grid"></div>
              </div>
            </section>
          </div>

          <aside class="live-side-col">
            <section class="studio-card" aria-label="Marcador de familias en vivo">
              <div class="card-header-row" style="margin-bottom:10px;">
                <span class="card-eyebrow">${icon('users', 'ui-icon ui-icon-sm')} Familias (Puntos)</span>
                <button type="button" class="btn btn-sm" id="btn-goto-teams">Editar →</button>
              </div>
              <div class="mini-teams-list" id="live-teams-list"></div>
            </section>

            <section class="studio-card" aria-label="Reacciones rápidas TV">
              <div class="card-header-row" style="margin-bottom:10px;">
                <span class="card-eyebrow">${icon('zap', 'ui-icon ui-icon-sm')} Reacciones TV</span>
                <button type="button" class="btn btn-sm" id="btn-goto-fx">Todos →</button>
              </div>
              <div class="quick-fx-grid">
                <button type="button" class="fx-pad-mini" data-fx="DRUMROLL" style="--pad-color:#F5B935">
                  <span class="fx-pad-emoji">🥁</span><span>Redoble</span>
                </button>
                <button type="button" class="fx-pad-mini" data-fx="APPLAUSE" style="--pad-color:#12C2B8">
                  <span class="fx-pad-emoji">👏</span><span>Aplausos</span>
                </button>
                <button type="button" class="fx-pad-mini" data-fx="COUNTDOWN_TOGGLE" id="btn-quick-timer" style="--pad-color:#1DE9FF">
                  <span class="fx-pad-emoji">⏱️</span><span id="quick-timer-label">Reloj ${TURN_SECONDS}s</span>
                </button>
                <button type="button" class="fx-pad-mini" data-fx="CONFETTI_BURST" style="--pad-color:#E83E8C">
                  <span class="fx-pad-emoji">🎉</span><span>Confeti</span>
                </button>
              </div>
            </section>
          </aside>
        </div>
      </main>

      <!-- ================================================================
           PESTAÑA 2: EFECTOS Y SONIDO REALISTA DE TV
           ================================================================ -->
      <section class="studio-view is-hidden" data-view="fx" aria-label="Mesa de efectos y sonido">
        <div class="studio-card volume-bar-card">
          <div>
            <span class="card-eyebrow">${icon('music', 'ui-icon ui-icon-sm')} Consola de Audio Broadcast TV</span>
            <p style="margin:4px 0 0;font-size:0.82rem;color:var(--text-secondary);">
              Efectos realistas de programa de televisión (con compresor y reverberación de estudio) enviados directo a la TV.
            </p>
          </div>
          <div class="volume-slider-wrap">
            ${icon('volumeOn', 'ui-icon')}
            <input type="range" class="studio-range" id="input-master-volume" min="0" max="100" value="82" aria-label="Volumen maestro" />
            <span class="tabular" id="volume-pct-label" style="font-weight:800;font-size:0.84rem;min-width:40px;">82%</span>
            <button type="button" class="btn btn-sm" id="btn-fx-mute">Silenciar</button>
          </div>
        </div>

        <div class="soundboard-grid" id="soundboard-grid">
          ${SOUNDBOARD_PADS.map(
            (pad) => `
              <button type="button" class="sound-pad" data-fx="${pad.id}" style="--pad-color:${pad.color};--pad-glow:${pad.glow}">
                <span class="sound-pad-icon">${pad.emoji}</span>
                <span class="sound-pad-title">${pad.title}</span>
                <span class="sound-pad-desc">${pad.desc}</span>
              </button>
            `
          ).join('')}
        </div>
      </section>

      <!-- ================================================================
           PESTAÑA 3: FAMILIAS Y PUNTOS (2 a 6 familias, 5 por defecto)
           ================================================================ -->
      <section class="studio-view is-hidden" data-view="teams" aria-label="Configuración de familias">
        <div class="studio-card" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
          <div>
            <span class="card-eyebrow">${icon('users', 'ui-icon ui-icon-sm')} Familias Participantes</span>
            <p style="margin:4px 0 0;font-size:0.82rem;color:var(--text-secondary);">
              Precargadas las 5 familias de la Edición 2027. Edita nombres, íconos o ajusta puntos manualmente.
            </p>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <div class="studio-nav" id="team-count-tabs" role="group" aria-label="Cantidad de familias">
              <button type="button" class="nav-tab" data-teams="2" style="padding:6px 10px;">2</button>
              <button type="button" class="nav-tab" data-teams="3" style="padding:6px 10px;">3</button>
              <button type="button" class="nav-tab" data-teams="4" style="padding:6px 10px;">4</button>
              <button type="button" class="nav-tab" data-teams="5" style="padding:6px 10px;">5</button>
              <button type="button" class="nav-tab" data-teams="6" style="padding:6px 10px;">6</button>
            </div>
            <button type="button" class="btn btn-danger-soft" id="btn-reset-game">
              ${icon('rotateCcw', 'ui-icon ui-icon-sm')}
              <span>Reiniciar Partida</span>
            </button>
          </div>
        </div>

        <div class="teams-studio-grid" id="teams-studio-grid"></div>
      </section>

      <!-- ================================================================
           PESTAÑA 4: BANCO DE FRASES
           ================================================================ -->
      <section class="studio-view is-hidden" data-view="phrases" aria-label="Banco de frases">
        <div class="studio-card">
          <div class="card-header-row">
            <span class="card-eyebrow">${icon('plus', 'ui-icon ui-icon-sm')} <span id="phrase-form-heading">Agregar Nueva Frase</span></span>
            <span style="font-size:0.78rem;font-weight:700;color:var(--text-secondary);" id="phrase-live-preview">
              Vista previa: escribe una frase para ver cuántas filas ocupa en TV
            </span>
          </div>
          <form class="phrase-studio-form" id="phrase-form">
            <input
              type="text"
              class="studio-input"
              id="input-phrase-category"
              list="category-suggestions"
              placeholder="Categoría (Familia)"
              maxlength="40"
              required
            />
            <datalist id="category-suggestions">
              ${PRESET_CATEGORIES.map((c) => `<option value="${c}"></option>`).join('')}
            </datalist>
            <input
              type="text"
              class="studio-input"
              id="input-phrase-text"
              placeholder="Escribe la frase en español (máx. 68 caracteres)..."
              maxlength="68"
              required
            />
            <div style="display:flex;gap:6px;">
              <button type="submit" class="btn btn-primary-tv" id="btn-save-phrase">
                ${icon('plus', 'ui-icon ui-icon-sm')}
                <span>Agregar</span>
              </button>
              <button type="button" class="btn btn-sm" id="btn-cancel-edit" style="display:none;">Cancelar</button>
            </div>
          </form>
        </div>

        <div class="studio-card" style="display:flex;flex-direction:column;gap:14px;">
          <div class="filter-strip">
            <div class="filter-pills" id="phrase-category-filters"></div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <input type="search" class="studio-input" id="input-phrase-search" placeholder="Buscar frase..." style="width:190px;padding:7px 11px;font-size:0.8rem;" />
              <button type="button" class="btn btn-sm" id="btn-export-json">${icon('download', 'ui-icon ui-icon-sm')} Exportar</button>
              <button type="button" class="btn btn-sm" id="btn-import-json">${icon('upload', 'ui-icon ui-icon-sm')} Importar</button>
              <input type="file" id="input-import-file" accept=".json,application/json" style="display:none" />
              <button type="button" class="btn btn-sm btn-danger-soft" id="btn-restore-phrases">${icon('rotateCcw', 'ui-icon ui-icon-sm')} Restaurar 15</button>
            </div>
          </div>

          <div class="phrase-cards-list" id="editor-phrase-list"></div>
        </div>
      </section>

      <footer class="studio-footer-credits" aria-label="Créditos y derechos de autor">
        <span><strong>Edición Familia Vázquez López (Hermanos Vázquez) · © 2027 Grupo Ruvanta de Negocios Digitales (GRN RUVANTA®).</strong> Todos los derechos reservados.</span>
        <span>Concepto y producción de <strong>RTS | Rubs TV Shows</strong>, en colaboración estratégica con <strong>RDS | Rubs Digital Studio</strong>.</span>
      </footer>
    </div>

    <!-- Modal de Reglas Oficiales, Información y Créditos -->
    <div class="studio-modal-backdrop is-hidden" id="help-modal" role="dialog" aria-modal="true" aria-labelledby="help-modal-title">
      <div class="studio-modal">
        <div class="card-header-row" style="margin:0;">
          <h2 id="help-modal-title" style="margin:0;font-family:var(--font-display);font-weight:900;font-size:1.1rem;">
            Información, Reglas y Créditos · Familia Vázquez López
          </h2>
          <button type="button" class="btn btn-icon" id="btn-close-help" aria-label="Cerrar información">
            ${icon('x', 'ui-icon')}
          </button>
        </div>

        <div class="guide-steps-grid">
          <div class="guide-step-card">
            <strong>🎡 Turnos y Puntos</strong>
            <p>Gira la ruleta y pide una consonante. Cada aparición multiplica los puntos. Comprar vocal cuesta <b>${formatPoints(VOWEL_COST)}</b>.</p>
          </div>
          <div class="guide-step-card">
            <strong>⏱️ Tiempos (${TURN_SECONDS}s)</strong>
            <p>Usa el botón <b>Reloj ${TURN_SECONDS}s</b> cuando alguien piense demasiado. Si se acaba el tiempo o falla la letra, pasa el turno.</p>
          </div>
          <div class="guide-step-card">
            <strong>⚡ Penalizaciones</strong>
            <p><b>QUIEBRA</b> borra los puntos de ronda y cede turno; <b>PIERDE TURNO</b> cede turno; <b>COMODÍN</b> suma +1 y juega por ${formatPoints(WILDCARD_BONUS_VALUE)}.</p>
          </div>
        </div>

        <div class="modal-credits-box">
          <strong>Especial Hermanos Vázquez — Familia Vázquez López 2027</strong>
          <span>© 2027 Grupo Ruvanta de Negocios Digitales (GRN RUVANTA®). Todos los derechos reservados.</span>
          <span>Concepto y producción de <strong>RTS | Rubs TV Shows</strong>, en colaboración estratégica con <strong>RDS | Rubs Digital Studio</strong>.</span>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding-top:10px;border-top:1px solid var(--border-subtle);">
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <span class="kbd-pill"><kbd>Espacio</kbd> Girar</span>
            <span class="kbd-pill"><kbd>A – Z / Ñ</kbd> Letra</span>
            <span class="kbd-pill"><kbd>Ctrl + Z</kbd> Deshacer</span>
          </div>
          <button type="button" class="btn btn-primary-tv btn-sm" id="btn-modal-show-rules-tv">
            📖 Proyectar Reglas en la TV
          </button>
        </div>
      </div>
    </div>

    <div class="studio-toast" id="host-toast" role="status" aria-live="polite"></div>
  `;

  const logoImg = root.querySelector('#host-logo-img');
  const logoWrap = root.querySelector('#host-logo-wrap');
  logoImg.addEventListener('error', () => logoWrap.classList.add('is-fallback'));

  const tvStatusEl = root.querySelector('#host-tv-status');
  const tvStatusTextEl = root.querySelector('#host-tv-status-text');
  const openTvBtn = root.querySelector('#btn-open-tv');
  const themeBtn = root.querySelector('#btn-toggle-theme');
  const muteBtn = root.querySelector('#btn-toggle-mute');
  const helpBtn = root.querySelector('#btn-open-help');
  const helpModalEl = root.querySelector('#help-modal');
  const closeHelpBtn = root.querySelector('#btn-close-help');
  const modalShowRulesBtn = root.querySelector('#btn-modal-show-rules-tv');

  const navTeamsCountEl = root.querySelector('#nav-teams-count');
  const navPhrasesCountEl = root.querySelector('#nav-phrases-count');
  const tvScreenPillsEl = root.querySelector('#tv-screen-pills');
  const guidedStepperEl = root.querySelector('#guided-stepper');
  const guidedCoachMsgEl = root.querySelector('#guided-coach-msg');

  const categoryTextEl = root.querySelector('#host-category-text');
  const phraseCounterEl = root.querySelector('#host-phrase-counter');
  const progressFillEl = root.querySelector('#host-progress-fill');
  const progressSummaryEl = root.querySelector('#host-progress-summary');
  const toggleMaskBtn = root.querySelector('#btn-toggle-mask');
  const solvedPhraseEl = root.querySelector('#host-solved-phrase');
  const wheelBadgeEl = root.querySelector('#host-wheel-badge');
  const statusMessageEl = root.querySelector('#host-status-message');

  const spinBtn = root.querySelector('#btn-spin-wheel');
  const spinBtnLabel = root.querySelector('#spin-btn-label');
  const solveBtn = root.querySelector('#btn-solve-panel');
  const nextPhraseBtn = root.querySelector('#btn-next-phrase');
  const nextTurnBtn = root.querySelector('#btn-next-turn');
  const undoBtn = root.querySelector('#btn-undo');
  const undoLabelEl = root.querySelector('#undo-label');

  const consonantHintEl = root.querySelector('#host-consonant-hint');
  const vowelHintEl = root.querySelector('#host-vowel-hint');
  const consonantsGridEl = root.querySelector('#host-consonants-grid');
  const vowelsGridEl = root.querySelector('#host-vowels-grid');
  const liveTeamsListEl = root.querySelector('#live-teams-list');
  const quickTimerLabelEl = root.querySelector('#quick-timer-label');

  const volumeInputEl = root.querySelector('#input-master-volume');
  const volumePctLabelEl = root.querySelector('#volume-pct-label');
  const fxMuteBtn = root.querySelector('#btn-fx-mute');

  const teamCountTabsEl = root.querySelector('#team-count-tabs');
  const teamsStudioGridEl = root.querySelector('#teams-studio-grid');
  const resetGameBtn = root.querySelector('#btn-reset-game');

  const phraseFormHeadingEl = root.querySelector('#phrase-form-heading');
  const phraseLivePreviewEl = root.querySelector('#phrase-live-preview');
  const phraseFormEl = root.querySelector('#phrase-form');
  const catInputEl = root.querySelector('#input-phrase-category');
  const textInputEl = root.querySelector('#input-phrase-text');
  const savePhraseBtn = root.querySelector('#btn-save-phrase');
  const cancelEditBtn = root.querySelector('#btn-cancel-edit');
  const phraseCategoryFiltersEl = root.querySelector('#phrase-category-filters');
  const phraseSearchEl = root.querySelector('#input-phrase-search');
  const editorPhraseListEl = root.querySelector('#editor-phrase-list');
  const exportJsonBtn = root.querySelector('#btn-export-json');
  const importJsonBtn = root.querySelector('#btn-import-json');
  const importFileInput = root.querySelector('#input-import-file');
  const restorePhrasesBtn = root.querySelector('#btn-restore-phrases');
  const toastEl = root.querySelector('#host-toast');

  function showToast(message) {
    if (toastTimer) clearTimeout(toastTimer);
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2500);
  }

  function switchTab(tabName) {
    activeTab = tabName;
    root.querySelectorAll('.studio-nav .nav-tab[data-tab]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tab === tabName);
    });
    root.querySelectorAll('.studio-view[data-view]').forEach((sec) => {
      sec.classList.toggle('is-hidden', sec.dataset.view !== tabName);
    });
    render();
  }

  function pushUndo() {
    const snap = cloneState(state);
    snap.phase = snap.phase === 'SPINNING' ? 'READY_TO_SPIN' : snap.phase;
    snap.activeSpin = null;
    undoStack.push(snap);
    if (undoStack.length > MAX_UNDO_HISTORY) undoStack.shift();
  }

  function cancelActiveSpinTimer() {
    if (activeSpinTimer) {
      clearTimeout(activeSpinTimer);
      activeSpinTimer = null;
    }
  }

  function commitAndBroadcast({ animateReveals = true } = {}) {
    state.updatedAt = Date.now();
    sync.saveStateSnapshot(state);
    sync.send('STATE_SYNC', { state, animateReveals });
    render();
  }

  function getActiveTeam() {
    return state.teams[state.activeTeamIndex] || state.teams[0];
  }

  function advanceTurn(reasonMessage = null) {
    state.activeTeamIndex = (state.activeTeamIndex + 1) % state.teams.length;
    state.phase = 'READY_TO_SPIN';
    state.currentSegment = null;
    state.currentWheelValue = 0;
    const nextTeam = getActiveTeam();
    state.statusMessage = reasonMessage || `Turno de ${nextTeam.name} · ¡Gira la ruleta!`;
  }

  function handleSetTvScreen(screenName, { playIntro = false } = {}) {
    const valid = screenName === 'intro' || screenName === 'rules' ? screenName : 'game';
    state.tvScreen = valid;
    sync.saveStateSnapshot(state);
    sync.send('TV_SCREEN', { screen: valid, playIntro });
    sync.send('STATE_SYNC', { state, animateReveals: false });
    render();

    const names = {
      intro: '🎬 Pantalla de Presentación proyectada en TV',
      rules: '📖 Reglas del Juego proyectadas en TV',
      game: '🎮 Tablero de Juego activo en TV',
    };
    showToast(names[valid]);
  }

  // =========================================================================
  // Lógica de Juego (100% Puntos)
  // =========================================================================

  function handleSpinWheel() {
    if (state.phase === 'SPINNING') return;
    if (state.phase === 'ROUND_WON') {
      showToast('El panel ya está resuelto. Pulsa "Siguiente" para otra frase.');
      return;
    }

    pushUndo();
    const plan = computeSpinPlan(state.wheelAngle || 0);
    const activeTeam = getActiveTeam();

    state.tvScreen = 'game';
    state.phase = 'SPINNING';
    state.activeSpin = plan;
    state.currentSegment = null;
    state.lastLetterEvent = null;
    state.statusMessage = `${activeTeam.name} está girando la ruleta...`;

    sync.saveStateSnapshot(state);
    sync.send('STATE_SYNC', { state, animateReveals: false });
    sync.send('SPIN_START', { plan });
    render();

    cancelActiveSpinTimer();
    activeSpinTimer = setTimeout(() => {
      activeSpinTimer = null;
      const seg = plan.segment;
      const team = getActiveTeam();
      state.wheelAngle = plan.targetAngle;
      state.currentSegment = seg;
      state.activeSpin = { ...plan };

      if (seg.type === 'bankrupt') {
        team.roundScore = 0;
        const lostTeamName = team.name;
        const nextName = state.teams[(state.activeTeamIndex + 1) % state.teams.length].name;
        advanceTurn(`💥 ¡QUIEBRA! ${lostTeamName} pierde la ronda · Turno de ${nextName}`);
        state.currentSegment = seg;
        commitAndBroadcast();
        sync.send('FX_TRIGGER', { kind: 'BANKRUPT', teamName: lostTeamName });
        showToast(`💥 ¡QUIEBRA para ${lostTeamName}!`);
      } else if (seg.type === 'lose_turn') {
        const lostTeamName = team.name;
        const nextName = state.teams[(state.activeTeamIndex + 1) % state.teams.length].name;
        advanceTurn(`⏳ PIERDE TURNO · Turno de ${nextName}`);
        state.currentSegment = seg;
        commitAndBroadcast();
        sync.send('FX_TRIGGER', { kind: 'LOSE_TURN', teamName: lostTeamName });
        showToast(`⏳ ${lostTeamName} pierde el turno`);
      } else if (seg.type === 'wildcard') {
        team.wildcards = (team.wildcards || 0) + 1;
        state.currentWheelValue = WILDCARD_BONUS_VALUE;
        state.phase = 'PICK_CONSONANT';
        state.statusMessage = `★ ¡COMODÍN para ${team.name}! Consonante vale ${formatPoints(WILDCARD_BONUS_VALUE)}`;
        commitAndBroadcast();
        sync.send('FX_TRIGGER', { kind: 'WILDCARD', teamName: team.name });
        showToast(`★ ¡${team.name} obtuvo un COMODÍN!`);
      } else {
        state.currentWheelValue = seg.value;
        state.phase = 'PICK_CONSONANT';
        state.statusMessage = `Salió ${formatPoints(seg.value)} · Elige una consonante`;
        commitAndBroadcast();
        showToast(`🎡 Ruleta cayó en ${formatPoints(seg.value)}`);
      }
    }, plan.durationMs + 140);
  }

  function handlePickLetter(letter, asVowel) {
    if (state.phase === 'SPINNING') return;
    if (state.phase === 'ROUND_WON') {
      showToast('El panel ya fue resuelto.');
      return;
    }

    const base = normalizeSpanishLetter(letter);
    if (state.usedLetters.includes(base)) return;

    const team = getActiveTeam();
    if (asVowel && team.roundScore < VOWEL_COST) {
      showToast(`${team.name} necesita ${formatPoints(VOWEL_COST)} en ronda para comprar vocal.`);
      return;
    }

    pushUndo();
    state.tvScreen = 'game';

    if (asVowel) {
      team.roundScore = Math.max(0, team.roundScore - VOWEL_COST);
      sync.send('FX_TRIGGER', { kind: 'BUY_VOWEL', letter: base });
    }

    const occurrences = countLetterOccurrences(state.phraseText, base);
    state.usedLetters = [...state.usedLetters, base];

    if (occurrences > 0) {
      if (!state.revealedLetters.includes(base)) {
        state.revealedLetters = [...state.revealedLetters, base];
      }

      let earned = 0;
      if (!asVowel) {
        const unitValue = state.currentWheelValue > 0 ? state.currentWheelValue : 100;
        earned = unitValue * occurrences;
        team.roundScore += earned;
        state.statusMessage = `✔ ¡${occurrences} "${base}"! ${team.name} suma ${formatPoints(earned)}`;
      } else {
        state.statusMessage = `✔ Vocal "${base}" comprada (${occurrences} en el panel)`;
      }

      state.lastLetterEvent = {
        letter: base,
        count: occurrences,
        isVowel: asVowel,
        pointsEarned: earned,
        teamIndex: state.activeTeamIndex,
        ts: Date.now(),
      };
      state.phase = 'READY_TO_SPIN';

      if (areAllLettersRevealed(state.phraseText, state.revealedLetters)) {
        completeRoundWin(team);
        return;
      }

      commitAndBroadcast({ animateReveals: true });
    } else {
      state.lastLetterEvent = {
        letter: base,
        count: 0,
        isVowel: asVowel,
        pointsEarned: 0,
        teamIndex: state.activeTeamIndex,
        ts: Date.now(),
      };
      const nextName = state.teams[(state.activeTeamIndex + 1) % state.teams.length].name;
      advanceTurn(`✖ No hay "${base}" · Turno de ${nextName}`);
      commitAndBroadcast({ animateReveals: false });
      sync.send('FX_TRIGGER', { kind: 'LETTER_MISS', letter: base });
    }
  }

  function completeRoundWin(team) {
    const allLetters = new Set(state.revealedLetters);
    for (const ch of state.phraseText) {
      if (isSpanishLetter(ch)) allLetters.add(normalizeSpanishLetter(ch));
    }
    state.revealedLetters = Array.from(allLetters);
    state.tvScreen = 'game';
    const wonPoints = team.roundScore;
    team.totalScore += wonPoints;
    state.phase = 'ROUND_WON';
    state.winnerInfo = {
      teamName: team.name,
      pointsWon: wonPoints,
      phraseText: state.phraseText,
    };
    state.statusMessage = `🏆 ¡${team.name} resolvió el panel y suma ${formatPoints(wonPoints)}!`;
    commitAndBroadcast({ animateReveals: true });
    sync.send('FX_TRIGGER', {
      kind: 'SOLVE_VICTORY',
      teamName: team.name,
      pointsWon: wonPoints,
    });
    showToast(`🏆 ¡Panel resuelto por ${team.name}!`);
  }

  function handleSolvePanel() {
    if (state.phase === 'SPINNING' || state.phase === 'ROUND_WON') return;
    pushUndo();
    completeRoundWin(getActiveTeam());
  }

  function loadPhraseByIndex(index, { pushToUndo = true, goLive = false } = {}) {
    if (!phrases.length) return;
    cancelActiveSpinTimer();
    if (pushToUndo) pushUndo();

    const safeIdx = ((index % phrases.length) + phrases.length) % phrases.length;
    const item = phrases[safeIdx];

    state.phraseIndex = safeIdx;
    state.phraseId = item.id;
    state.category = item.category;
    state.phraseText = item.text;
    state.revealedLetters = [];
    state.usedLetters = [];
    state.lastLetterEvent = null;
    state.phase = 'READY_TO_SPIN';
    state.currentSegment = null;
    state.currentWheelValue = 0;
    state.activeSpin = null;
    state.winnerInfo = null;
    state.teams.forEach((t) => {
      t.roundScore = 0;
    });
    state.statusMessage = `Nueva frase: ${item.category} · Turno de ${getActiveTeam().name}`;

    commitAndBroadcast({ animateReveals: false });
    if (goLive) {
      state.tvScreen = 'game';
      sync.send('TV_SCREEN', { screen: 'game' });
      switchTab('live');
    }
    showToast(`Frase #${safeIdx + 1} cargada en TV`);
  }

  function handleManualTurnChange(targetIndex = null) {
    if (state.phase === 'SPINNING') return;
    pushUndo();
    if (typeof targetIndex === 'number') {
      state.activeTeamIndex = targetIndex;
      if (state.phase !== 'ROUND_WON') state.phase = 'READY_TO_SPIN';
      state.currentSegment = null;
      state.currentWheelValue = 0;
      state.statusMessage = `Turno asignado a ${getActiveTeam().name}`;
    } else {
      advanceTurn();
    }
    commitAndBroadcast({ animateReveals: false });
    sync.send('FX_TRIGGER', { kind: 'TURN_CHANGE' });
  }

  function handleUndo() {
    if (undoStack.length === 0) return;
    cancelActiveSpinTimer();
    state = undoStack.pop();
    applyTheme(state.theme || 'dark');
    sync.send('SPIN_CANCEL', { wheelAngle: state.wheelAngle || 0 });
    commitAndBroadcast({ animateReveals: false });
    showToast('↩ Última acción deshecha');
  }

  function handleTriggerFx(fxId) {
    if (fxId === 'COUNTDOWN_TOGGLE' || fxId === 'COUNTDOWN_START') {
      if (countdownActive && fxId === 'COUNTDOWN_TOGGLE') {
        countdownActive = false;
        if (countdownStopTimer) clearTimeout(countdownStopTimer);
        sync.send('FX_TRIGGER', { kind: 'COUNTDOWN_STOP' });
        showToast('⏱️ Reloj detenido');
        render();
        return;
      }
      countdownActive = true;
      if (countdownStopTimer) clearTimeout(countdownStopTimer);
      sync.send('FX_TRIGGER', { kind: 'COUNTDOWN_START', seconds: TURN_SECONDS });
      showToast(`⏱️ Cuenta regresiva de ${TURN_SECONDS}s en TV`);
      countdownStopTimer = setTimeout(() => {
        countdownActive = false;
        render();
      }, (TURN_SECONDS + 1.2) * 1000);
      render();
      return;
    }

    sync.send('FX_TRIGGER', {
      kind: fxId,
      teamName: getActiveTeam().name,
    });

    const labels = {
      SHOW_INTRO: '🎬 Fanfarria de entrada del programa en TV',
      DRUMROLL: '🥁 Redoble de tarola en TV',
      APPLAUSE: '👏 Aplausos de estudio en TV',
      CONFETTI_BURST: '🎉 Lluvia de confeti en TV',
      FANFARE: '🎺 Fanfarria Big-Band en TV',
      BELL_HIT: '🔔 Campana de acierto en TV',
      LETTER_MISS: '✖️ Chicharra de error en TV',
      WILDCARD: '★ Brillo de Comodín en TV',
    };
    showToast(labels[fxId] || 'Efecto enviado a TV');
  }

  function handleToggleTheme() {
    state.theme = state.theme === 'light' ? 'dark' : 'light';
    applyTheme(state.theme);
    sync.saveStateSnapshot(state);
    sync.send('THEME_CHANGE', { theme: state.theme });
    sync.send('STATE_SYNC', { state, animateReveals: false });
    render();
    showToast(state.theme === 'light' ? '☀️ Tema Claro activado en ambos modos' : '🌙 Tema Oscuro activado en ambos modos');
  }

  function handleToggleMute() {
    state.muted = !state.muted;
    localAudio.setMuted(state.muted);
    sync.saveStateSnapshot(state);
    sync.send('AUDIO_MUTE', { muted: state.muted });
    sync.send('STATE_SYNC', { state, animateReveals: false });
    render();
    showToast(state.muted ? '🔇 Audio silenciado en TV' : '🔊 Audio activo en TV');
  }

  function handleSetVolume(volPercent) {
    const vol = Math.max(0, Math.min(1, Number(volPercent) / 100));
    state.volume = vol;
    localAudio.setVolume(vol);
    volumePctLabelEl.textContent = `${Math.round(vol * 100)}%`;
    sync.saveStateSnapshot(state);
    sync.send('AUDIO_VOLUME', { volume: vol });
  }

  function handleSetTeamCount(count) {
    const targetCount = Math.max(2, Math.min(6, count));
    if (state.teams.length === targetCount) return;
    pushUndo();
    state.teams = Array.from({ length: targetCount }, (_, i) =>
      createTeam(i, state.teams[i] || null)
    );
    if (state.activeTeamIndex >= targetCount) state.activeTeamIndex = 0;
    commitAndBroadcast({ animateReveals: false });
  }

  function handleAdjustScore(teamIndex, field, delta) {
    const team = state.teams[teamIndex];
    if (!team) return;
    pushUndo();
    team[field] = Math.max(0, (team[field] || 0) + delta);
    commitAndBroadcast({ animateReveals: false });
  }

  function handleUseWildcard(teamIndex) {
    const team = state.teams[teamIndex];
    if (!team || (team.wildcards || 0) <= 0) return;
    pushUndo();
    team.wildcards -= 1;
    state.activeTeamIndex = teamIndex;
    state.tvScreen = 'game';
    state.currentWheelValue = WILDCARD_BONUS_VALUE;
    state.phase = 'PICK_CONSONANT';
    state.statusMessage = `★ ${team.name} usó su Comodín · Juega por ${formatPoints(WILDCARD_BONUS_VALUE)}`;
    commitAndBroadcast({ animateReveals: false });
    sync.send('FX_TRIGGER', { kind: 'WILDCARD', teamName: team.name });
    showToast(`★ ${team.name} activó su Comodín`);
  }

  function handleResetGame() {
    if (!window.confirm('¿Reiniciar todos los puntos y volver a la pantalla de presentación?')) return;
    cancelActiveSpinTimer();
    pushUndo();
    const prevTeams = state.teams.map((t) => ({ name: t.name, icon: t.icon, color: t.color }));
    const { muted, theme, volume } = state;
    state = createInitialState(phrases, prevTeams.length);
    state.muted = muted;
    state.theme = theme;
    state.volume = volume;
    state.teams.forEach((t, i) => {
      if (prevTeams[i]) {
        t.name = prevTeams[i].name;
        t.icon = prevTeams[i].icon;
        t.color = prevTeams[i].color;
      }
    });
    sync.send('SPIN_CANCEL', { wheelAngle: 0 });
    commitAndBroadcast({ animateReveals: false });
    showToast('Partida reiniciada');
  }

  // =========================================================================
  // Renderizado por Secciones
  // =========================================================================

  function renderGuidedBanner() {
    tvScreenPillsEl.querySelectorAll('.tv-screen-pill').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tvScreen === (state.tvScreen || 'intro'));
    });

    const team = getActiveTeam();
    let currentStep = 1;
    let coach = `Paso 1: Pulsa GIRAR RULETA para ${team.name}`;

    if (state.tvScreen === 'intro') {
      coach = 'TV en Pantalla de Presentación · Pulsa "Reglas" o "Tablero en Vivo" cuando estén listos';
    } else if (state.tvScreen === 'rules') {
      coach = 'TV mostrando Reglas Oficiales · Pulsa "Tablero en Vivo" para comenzar la ronda 1';
    } else if (state.phase === 'SPINNING') {
      currentStep = 1;
      coach = `Girando la ruleta para ${team.name}...`;
    } else if (state.phase === 'PICK_CONSONANT') {
      currentStep = 2;
      coach = `Paso 2: Salió ${formatPoints(state.currentWheelValue)} — Toca una consonante`;
    } else if (state.phase === 'ROUND_WON') {
      currentStep = 3;
      coach = `¡Panel resuelto por ${team.name}! Pulsa "Siguiente" para la próxima frase`;
    } else if (state.revealedLetters.length > 0) {
      currentStep = 3;
      coach = `Turno de ${team.name}: vuelve a girar, compra vocal o pulsa Resolver`;
    }

    guidedStepperEl.querySelectorAll('.step-chip').forEach((chip) => {
      const s = Number(chip.dataset.step);
      chip.classList.toggle('is-current', s === currentStep);
      chip.classList.toggle('is-done', s < currentStep);
    });
    guidedCoachMsgEl.textContent = coach;
    spinBtn.classList.toggle(
      'is-recommended',
      state.tvScreen === 'game' && state.phase === 'READY_TO_SPIN' && state.revealedLetters.length === 0
    );
  }

  function renderSolvedPhrase() {
    const revealedSet = new Set(state.revealedLetters || []);
    const words = String(state.phraseText || '').trim().split(/\s+/).filter(Boolean);
    let totalLetters = 0;
    let revealedCount = 0;

    solvedPhraseEl.classList.toggle('is-masked', maskAnswer);
    solvedPhraseEl.innerHTML = words
      .map((word) => {
        const chars = Array.from(word)
          .map((ch) => {
            if (!isSpanishLetter(ch)) {
              return `<span class="answer-tile is-punct">${escapeHtml(ch)}</span>`;
            }
            totalLetters += 1;
            const rev = revealedSet.has(normalizeSpanishLetter(ch));
            if (rev) revealedCount += 1;
            return `<span class="answer-tile ${rev ? 'is-revealed' : ''}">${escapeHtml(ch)}</span>`;
          })
          .join('');
        return `<span class="answer-word">${chars}</span>`;
      })
      .join('');

    const pct = totalLetters > 0 ? Math.round((revealedCount / totalLetters) * 100) : 0;
    progressFillEl.style.width = `${pct}%`;
    progressSummaryEl.textContent = `${revealedCount}/${totalLetters}`;

    toggleMaskBtn.innerHTML = maskAnswer
      ? `${icon('eye', 'ui-icon ui-icon-sm')} <span>Ver respuesta</span>`
      : `${icon('eyeOff', 'ui-icon ui-icon-sm')} <span>Ocultar respuesta</span>`;
  }

  function renderKeyboard() {
    const counts = getPhraseLetterCounts(state.phraseText);
    const usedSet = new Set(state.usedLetters || []);
    const activeTeam = getActiveTeam();
    const isBusy = state.phase === 'SPINNING' || state.phase === 'ROUND_WON';

    consonantHintEl.textContent =
      state.currentWheelValue > 0
        ? `Premio activo: ${formatPoints(state.currentWheelValue)} por letra`
        : 'Premio base 100 pts (gira la ruleta para premio mayor)';

    consonantsGridEl.innerHTML = CONSONANTS.map((letter) => {
      const count = counts[letter] || 0;
      const isUsed = usedSet.has(letter);
      const showCount = !maskAnswer;
      const cls = [
        'key-cap',
        showCount && count > 0 ? 'has-hit' : '',
        isUsed ? (count > 0 ? 'used-hit' : 'used-miss') : '',
      ]
        .filter(Boolean)
        .join(' ');
      return `
        <button type="button" class="${cls}" data-letter="${letter}" data-vowel="false" ${isUsed || isBusy ? 'disabled' : ''}>
          <span class="key-char">${letter}</span>
          ${showCount ? `<span class="key-pill tabular">${count}</span>` : ''}
        </button>
      `;
    }).join('');

    const canAfford = activeTeam.roundScore >= VOWEL_COST;
    vowelHintEl.className = `kb-sub ${canAfford ? 'is-ok' : 'is-warn'}`;
    vowelHintEl.textContent = canAfford
      ? `${activeTeam.name} tiene puntos suficientes (${formatPoints(activeTeam.roundScore)}) ✓`
      : `${activeTeam.name} necesita ${formatPoints(VOWEL_COST)} en ronda`;

    vowelsGridEl.innerHTML = VOWELS.map((letter) => {
      const count = counts[letter] || 0;
      const isUsed = usedSet.has(letter);
      const showCount = !maskAnswer;
      const cls = [
        'key-cap is-vowel',
        showCount && count > 0 ? 'has-hit' : '',
        isUsed ? (count > 0 ? 'used-hit' : 'used-miss') : '',
      ]
        .filter(Boolean)
        .join(' ');
      return `
        <button type="button" class="${cls}" data-letter="${letter}" data-vowel="true" ${isUsed || isBusy ? 'disabled' : ''}>
          <span class="key-char">${letter}</span>
          ${showCount ? `<span class="key-pill tabular">${count}</span>` : ''}
        </button>
      `;
    }).join('');
  }

  function renderLiveMiniScoreboard() {
    liveTeamsListEl.innerHTML = state.teams
      .map((team, idx) => {
        const isActive = idx === state.activeTeamIndex;
        const accent = team.color || TEAM_ACCENTS[idx % TEAM_ACCENTS.length].color;
        const { main } = splitFamilyName(team.name);
        return `
          <div class="mini-team-card ${isActive ? 'is-active' : ''}" style="--team-accent:${accent}" data-live-turn="${idx}" role="button" tabindex="0">
            <div class="mini-team-left">
              <span class="team-avatar">${team.icon || '⭐'}</span>
              <div style="min-width:0;">
                <div class="mini-team-name" title="${escapeHtml(team.name)}">${escapeHtml(main)}</div>
                <div class="mini-team-sub">
                  ${isActive ? '<span class="turn-dot-pill">En turno</span>' : '<span>Toca para turno</span>'}
                  ${team.wildcards > 0 ? `<button type="button" class="btn btn-sm btn-gold-soft" data-use-wc="${idx}" style="padding:1px 6px;font-size:0.66rem;">★ ×${team.wildcards}</button>` : ''}
                </div>
              </div>
            </div>
            <div class="mini-team-scores">
              <div>
                <span class="mini-score-lbl">Ronda</span>
                <span class="mini-score-round tabular">${formatPointsNumber(team.roundScore)}</span>
              </div>
              <div>
                <span class="mini-score-lbl">Total</span>
                <span class="mini-score-total tabular">${formatPointsNumber(team.totalScore)}</span>
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderTeamsStudio() {
    teamCountTabsEl.querySelectorAll('button[data-teams]').forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.teams) === state.teams.length);
    });

    teamsStudioGridEl.innerHTML = state.teams
      .map((team, idx) => {
        const isActive = idx === state.activeTeamIndex;
        const accent = team.color || TEAM_ACCENTS[idx % TEAM_ACCENTS.length].color;
        return `
          <article class="team-studio-card ${isActive ? 'is-active' : ''}" style="--team-accent:${accent}">
            <div style="display:flex;align-items:center;gap:8px;">
              <button type="button" class="team-avatar" data-cycle-icon="${idx}" title="Cambiar ícono de la familia" style="border:1px solid var(--border-subtle);cursor:pointer;">
                ${team.icon || '⭐'}
              </button>
              <input type="text" class="studio-input" data-team-name="${idx}" value="${escapeHtml(team.name)}" maxlength="32" aria-label="Nombre familia ${idx + 1}" />
              <button type="button" class="btn btn-sm ${isActive ? 'btn-primary-tv' : ''}" data-set-turn="${idx}">
                ${isActive ? 'En Turno' : 'Turno'}
              </button>
            </div>

            <div class="score-stepper-box">
              <div class="score-stepper-top">
                <span class="mini-score-lbl">Puntos de Ronda</span>
                <span class="score-stepper-val tabular" style="color:var(--accent-primary);">${formatPoints(team.roundScore)}</span>
              </div>
              <div class="score-stepper-btns">
                <button type="button" class="btn btn-sm" data-adj="${idx}:roundScore:-500">-500</button>
                <button type="button" class="btn btn-sm" data-adj="${idx}:roundScore:-100">-100</button>
                <button type="button" class="btn btn-sm" data-adj="${idx}:roundScore:100">+100</button>
                <button type="button" class="btn btn-sm" data-adj="${idx}:roundScore:500">+500</button>
              </div>
            </div>

            <div class="score-stepper-box">
              <div class="score-stepper-top">
                <span class="mini-score-lbl">Puntos Totales</span>
                <span class="score-stepper-val tabular">${formatPoints(team.totalScore)}</span>
              </div>
              <div class="score-stepper-btns">
                <button type="button" class="btn btn-sm" data-adj="${idx}:totalScore:-500">-500</button>
                <button type="button" class="btn btn-sm" data-adj="${idx}:totalScore:-100">-100</button>
                <button type="button" class="btn btn-sm" data-adj="${idx}:totalScore:100">+100</button>
                <button type="button" class="btn btn-sm" data-adj="${idx}:totalScore:500">+500</button>
              </div>
            </div>

            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <span style="font-size:0.8rem;font-weight:700;color:var(--accent-gold-ink);">★ Comodines: ${team.wildcards || 0}</span>
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn btn-sm" data-adj="${idx}:wildcards:1">+1 Comodín</button>
                <button type="button" class="btn btn-sm btn-gold-soft" data-use-wc="${idx}" ${team.wildcards > 0 ? '' : 'disabled'}>Usar</button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderPhrasesStudio() {
    const categories = ['Todas', ...Array.from(new Set(phrases.map((p) => p.category)))];
    if (!categories.includes(phraseFilterCategory)) phraseFilterCategory = 'Todas';

    phraseCategoryFiltersEl.innerHTML = categories
      .map(
        (cat) => `
          <button type="button" class="filter-pill ${cat === phraseFilterCategory ? 'is-active' : ''}" data-cat-filter="${escapeHtml(cat)}">
            ${escapeHtml(cat)}
          </button>
        `
      )
      .join('');

    const q = phraseSearchQuery.trim().toLowerCase();
    const visible = phrases
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => {
        if (phraseFilterCategory !== 'Todas' && item.category !== phraseFilterCategory) return false;
        if (q && !item.text.toLowerCase().includes(q) && !item.category.toLowerCase().includes(q)) return false;
        return true;
      });

    if (visible.length === 0) {
      editorPhraseListEl.innerHTML =
        '<p style="margin:12px 0;text-align:center;color:var(--text-secondary);font-size:0.85rem;">No hay frases que coincidan con tu búsqueda.</p>';
      return;
    }

    editorPhraseListEl.innerHTML = visible
      .map(({ item, idx }) => {
        const isCurrent = item.id === state.phraseId;
        return `
          <div class="phrase-studio-item ${isCurrent ? 'is-current' : ''}">
            <span class="phrase-num-badge tabular">#${idx + 1}</span>
            <span class="phrase-cat-chip">${escapeHtml(item.category)}</span>
            <span class="phrase-body-txt">${escapeHtml(item.text)}</span>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <button type="button" class="btn btn-sm btn-primary-tv" data-load-phrase="${idx}">Jugar</button>
              <button type="button" class="btn btn-sm" data-edit-phrase="${item.id}" title="Editar">${icon('edit', 'ui-icon ui-icon-sm')}</button>
              <button type="button" class="btn btn-sm btn-danger-soft" data-delete-phrase="${item.id}" ${phrases.length <= 1 ? 'disabled' : ''} title="Borrar">${icon('trash', 'ui-icon ui-icon-sm')}</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function updateTvConnectionBadge() {
    const connected = Date.now() - tvLastSeenAt < 8000;
    tvStatusEl.classList.toggle('is-online', connected);
    tvStatusTextEl.textContent = connected ? 'TV conectada' : 'TV sin abrir';
  }

  function render() {
    navTeamsCountEl.textContent = String(state.teams.length);
    navPhrasesCountEl.textContent = String(phrases.length);

    themeBtn.innerHTML = state.theme === 'light' ? icon('moon') : icon('sun');
    themeBtn.title = state.theme === 'light' ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro';
    muteBtn.innerHTML = state.muted ? icon('volumeOff') : icon('volumeOn');
    fxMuteBtn.textContent = state.muted ? 'Activar Audio' : 'Silenciar';

    const volPct = Math.round((typeof state.volume === 'number' ? state.volume : 0.82) * 100);
    volumeInputEl.value = String(volPct);
    volumePctLabelEl.textContent = `${volPct}%`;
    quickTimerLabelEl.textContent = countdownActive ? 'Detener' : `Reloj ${TURN_SECONDS}s`;

    categoryTextEl.textContent = state.category || 'GENERAL';
    phraseCounterEl.textContent = `Frase ${Math.min(state.phraseIndex + 1, phrases.length)} / ${phrases.length}`;
    statusMessageEl.textContent = state.statusMessage || '';

    if (state.phase === 'SPINNING') {
      wheelBadgeEl.textContent = '🎡 Girando ruleta...';
    } else if (state.currentSegment) {
      wheelBadgeEl.textContent = `Ruleta: ${state.currentSegment.label}`;
    } else {
      wheelBadgeEl.textContent = 'Ruleta lista para girar';
    }

    spinBtn.disabled = state.phase === 'SPINNING' || state.phase === 'ROUND_WON';
    spinBtnLabel.textContent = state.phase === 'SPINNING' ? 'Girando...' : 'Girar Ruleta';
    solveBtn.disabled = state.phase === 'SPINNING' || state.phase === 'ROUND_WON';
    nextTurnBtn.disabled = state.phase === 'SPINNING';
    undoBtn.disabled = undoStack.length === 0;
    undoLabelEl.textContent = `Deshacer (${undoStack.length})`;

    renderGuidedBanner();
    renderSolvedPhrase();
    renderKeyboard();
    renderLiveMiniScoreboard();
    if (activeTab === 'teams') renderTeamsStudio();
    if (activeTab === 'phrases') renderPhrasesStudio();
    updateTvConnectionBadge();
  }

  // =========================================================================
  // Eventos de Interacción
  // =========================================================================

  root.querySelector('.studio-nav').addEventListener('click', (e) => {
    const tab = e.target.closest('button[data-tab]');
    if (tab) switchTab(tab.dataset.tab);
  });

  tvScreenPillsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-tv-screen]');
    if (!btn) return;
    const target = btn.dataset.tvScreen;
    handleSetTvScreen(target, { playIntro: false });
  });

  root.querySelector('#btn-play-intro-video').addEventListener('click', () => {
    state.tvScreen = 'intro';
    sync.saveStateSnapshot(state);
    sync.send('PLAY_INTRO_VIDEO', { autoAdvance: true });
    render();
    showToast('🎬 Reproduciendo Rueda_Intro.mp4 en TV...');
  });

  root.querySelector('#btn-goto-teams').addEventListener('click', () => switchTab('teams'));
  root.querySelector('#btn-goto-fx').addEventListener('click', () => switchTab('fx'));

  openTvBtn.addEventListener('click', () => {
    showToast('📺 Abriendo Tablero TV sincronizado...');
  });

  themeBtn.addEventListener('click', handleToggleTheme);
  muteBtn.addEventListener('click', handleToggleMute);
  fxMuteBtn.addEventListener('click', handleToggleMute);
  volumeInputEl.addEventListener('input', (e) => handleSetVolume(e.target.value));

  helpBtn.addEventListener('click', () => helpModalEl.classList.remove('is-hidden'));
  closeHelpBtn.addEventListener('click', () => helpModalEl.classList.add('is-hidden'));
  helpModalEl.addEventListener('click', (e) => {
    if (e.target === helpModalEl) helpModalEl.classList.add('is-hidden');
  });
  modalShowRulesBtn.addEventListener('click', () => {
    helpModalEl.classList.add('is-hidden');
    handleSetTvScreen('rules');
  });

  toggleMaskBtn.addEventListener('click', () => {
    maskAnswer = !maskAnswer;
    render();
  });

  spinBtn.addEventListener('click', handleSpinWheel);
  solveBtn.addEventListener('click', handleSolvePanel);
  nextPhraseBtn.addEventListener('click', () => loadPhraseByIndex(state.phraseIndex + 1));
  nextTurnBtn.addEventListener('click', () => handleManualTurnChange());
  undoBtn.addEventListener('click', handleUndo);
  resetGameBtn.addEventListener('click', handleResetGame);

  const onKeyboardClick = (e) => {
    const btn = e.target.closest('button[data-letter]');
    if (!btn || btn.disabled) return;
    handlePickLetter(btn.dataset.letter, btn.dataset.vowel === 'true');
  };
  consonantsGridEl.addEventListener('click', onKeyboardClick);
  vowelsGridEl.addEventListener('click', onKeyboardClick);

  root.addEventListener('click', (e) => {
    const fxBtn = e.target.closest('[data-fx]');
    if (fxBtn) {
      handleTriggerFx(fxBtn.dataset.fx);
    }
  });

  liveTeamsListEl.addEventListener('click', (e) => {
    const wcBtn = e.target.closest('[data-use-wc]');
    if (wcBtn) {
      e.stopPropagation();
      handleUseWildcard(Number(wcBtn.dataset.useWc));
      return;
    }
    const card = e.target.closest('[data-live-turn]');
    if (card) {
      handleManualTurnChange(Number(card.dataset.liveTurn));
    }
  });

  teamCountTabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-teams]');
    if (btn) handleSetTeamCount(Number(btn.dataset.teams));
  });

  teamsStudioGridEl.addEventListener('click', (e) => {
    const iconBtn = e.target.closest('[data-cycle-icon]');
    if (iconBtn) {
      const idx = Number(iconBtn.dataset.cycleIcon);
      const team = state.teams[idx];
      if (!team) return;
      const curPos = TEAM_ICON_OPTIONS.indexOf(team.icon);
      team.icon = TEAM_ICON_OPTIONS[(curPos + 1) % TEAM_ICON_OPTIONS.length];
      commitAndBroadcast({ animateReveals: false });
      return;
    }
    const turnBtn = e.target.closest('[data-set-turn]');
    if (turnBtn) {
      handleManualTurnChange(Number(turnBtn.dataset.setTurn));
      return;
    }
    const adjBtn = e.target.closest('[data-adj]');
    if (adjBtn) {
      const [idxStr, field, deltaStr] = adjBtn.dataset.adj.split(':');
      handleAdjustScore(Number(idxStr), field, Number(deltaStr));
      return;
    }
    const wcBtn = e.target.closest('[data-use-wc]');
    if (wcBtn) {
      handleUseWildcard(Number(wcBtn.dataset.useWc));
    }
  });

  teamsStudioGridEl.addEventListener('change', (e) => {
    const inp = e.target.closest('input[data-team-name]');
    if (!inp) return;
    const idx = Number(inp.dataset.teamName);
    if (state.teams[idx]) {
      state.teams[idx].name = inp.value.trim() || `Familia ${idx + 1}`;
      commitAndBroadcast({ animateReveals: false });
    }
  });

  textInputEl.addEventListener('input', () => {
    const val = textInputEl.value.trim();
    if (!val) {
      phraseLivePreviewEl.textContent = 'Vista previa: escribe una frase para ver cuántas filas ocupa en TV';
      return;
    }
    const layout = buildBoardLayout(val);
    phraseLivePreviewEl.textContent = `Ocupa ${layout.rows} filas × ${layout.cols} columnas en TV ✓`;
  });

  cancelEditBtn.addEventListener('click', () => {
    editingPhraseId = null;
    catInputEl.value = '';
    textInputEl.value = '';
    phraseFormHeadingEl.textContent = 'Agregar Nueva Frase';
    savePhraseBtn.innerHTML = `${icon('plus', 'ui-icon ui-icon-sm')} <span>Agregar</span>`;
    cancelEditBtn.style.display = 'none';
    phraseLivePreviewEl.textContent = 'Vista previa: escribe una frase para ver cuántas filas ocupa en TV';
  });

  phraseFormEl.addEventListener('submit', (e) => {
    e.preventDefault();
    const category = catInputEl.value.trim();
    const text = textInputEl.value.trim();
    if (!text) return;

    if (editingPhraseId) {
      phrases = updatePhrase(phrases, editingPhraseId, { category, text });
      const updated = phrases.find((p) => p.id === editingPhraseId);
      if (updated && state.phraseId === editingPhraseId) {
        state.category = updated.category;
        state.phraseText = updated.text;
        commitAndBroadcast({ animateReveals: false });
      }
      editingPhraseId = null;
      phraseFormHeadingEl.textContent = 'Agregar Nueva Frase';
      savePhraseBtn.innerHTML = `${icon('plus', 'ui-icon ui-icon-sm')} <span>Agregar</span>`;
      cancelEditBtn.style.display = 'none';
      showToast('Frase actualizada');
    } else {
      const res = addPhrase(phrases, { category, text });
      phrases = res.phrases;
      showToast('Frase agregada al banco');
    }

    catInputEl.value = '';
    textInputEl.value = '';
    phraseLivePreviewEl.textContent = 'Vista previa: escribe una frase para ver cuántas filas ocupa en TV';
    render();
  });

  phraseCategoryFiltersEl.addEventListener('click', (e) => {
    const pill = e.target.closest('button[data-cat-filter]');
    if (!pill) return;
    phraseFilterCategory = pill.dataset.catFilter;
    renderPhrasesStudio();
  });

  phraseSearchEl.addEventListener('input', (e) => {
    phraseSearchQuery = e.target.value;
    renderPhrasesStudio();
  });

  editorPhraseListEl.addEventListener('click', (e) => {
    const loadBtn = e.target.closest('button[data-load-phrase]');
    if (loadBtn) {
      loadPhraseByIndex(Number(loadBtn.dataset.loadPhrase), { pushToUndo: true, goLive: true });
      return;
    }
    const editBtn = e.target.closest('button[data-edit-phrase]');
    if (editBtn) {
      const item = phrases.find((p) => p.id === editBtn.dataset.editPhrase);
      if (!item) return;
      editingPhraseId = item.id;
      catInputEl.value = item.category;
      textInputEl.value = item.text;
      phraseFormHeadingEl.textContent = 'Editando Frase';
      savePhraseBtn.innerHTML = `${icon('check', 'ui-icon ui-icon-sm')} <span>Guardar</span>`;
      cancelEditBtn.style.display = 'inline-flex';
      textInputEl.focus();
      return;
    }
    const delBtn = e.target.closest('button[data-delete-phrase]');
    if (delBtn) {
      const id = delBtn.dataset.deletePhrase;
      phrases = deletePhrase(phrases, id);
      if (state.phraseIndex >= phrases.length) state.phraseIndex = 0;
      if (state.phraseId === id) loadPhraseByIndex(0, { pushToUndo: false });
      render();
      showToast('Frase eliminada');
    }
  });

  exportJsonBtn.addEventListener('click', () => {
    const json = exportPhrasesToJson(phrases);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'frases-rueda-familia-2027.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Archivo JSON exportado');
  });

  importJsonBtn.addEventListener('click', () => {
    importFileInput.value = '';
    importFileInput.click();
  });

  importFileInput.addEventListener('change', async () => {
    const file = importFileInput.files?.[0];
    if (!file) return;
    try {
      const imported = parseImportedPhrases(await file.text());
      const replace = window.confirm(
        `Se encontraron ${imported.length} frases válidas.\n\nAceptar = Reemplazar lista actual\nCancelar = Agregar al final`
      );
      phrases = savePhrases(replace ? imported : [...phrases, ...imported]);
      if (replace) loadPhraseByIndex(0, { pushToUndo: true });
      render();
      showToast(`Se importaron ${imported.length} frases`);
    } catch (err) {
      showToast(`Error al importar JSON: ${err.message}`);
    }
  });

  restorePhrasesBtn.addEventListener('click', () => {
    if (!window.confirm('¿Restaurar las 15 frases iniciales en español?')) return;
    phrases = resetDefaultPhrases();
    loadPhraseByIndex(0, { pushToUndo: true });
    render();
    showToast('15 frases iniciales restauradas');
  });

  const onKeyDown = (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!helpModalEl.classList.contains('is-hidden')) {
      if (e.key === 'Escape') helpModalEl.classList.add('is-hidden');
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      handleUndo();
      return;
    }

    if (activeTab !== 'live') return;

    if (e.code === 'Space') {
      e.preventDefault();
      handleSpinWheel();
      return;
    }

    if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1) {
      const norm = normalizeSpanishLetter(e.key);
      if (CONSONANTS.includes(norm)) {
        handlePickLetter(norm, false);
      } else if (VOWELS.includes(norm)) {
        handlePickLetter(norm, true);
      }
    }
  };
  window.addEventListener('keydown', onKeyDown);

  sync.subscribe((msg) => {
    if (msg.type === 'REQUEST_STATE') {
      tvLastSeenAt = Date.now();
      sync.send('STATE_SYNC', { state, animateReveals: false });
      updateTvConnectionBadge();
    } else if (msg.type === 'TV_PONG') {
      tvLastSeenAt = Date.now();
      updateTvConnectionBadge();
    } else if (msg.type === 'TV_INTRO_ENDED') {
      state.tvScreen = msg.payload?.nextScreen || 'game';
      sync.saveStateSnapshot(state);
      render();
      showToast('🎬 Video Intro finalizado · ¡Tablero listo en TV!');
    }
  });

  commitAndBroadcast({ animateReveals: false });
  sync.send('HOST_PING', {});

  const pingInterval = setInterval(() => {
    sync.send('HOST_PING', {});
    updateTvConnectionBadge();
  }, 3500);

  return () => {
    clearInterval(pingInterval);
    window.removeEventListener('keydown', onKeyDown);
    cancelActiveSpinTimer();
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
