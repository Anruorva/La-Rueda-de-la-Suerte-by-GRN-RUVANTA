/**
 * Vista Modo Control Remoto / Presentador (?modo=host, vista por defecto).
 * Consola compacta y ágil con frase resuelta, conteo de letras, teclado inteligente,
 * giro sincronizado, deshacer, ajuste de 2 a 4 equipos y editor de frases en localStorage.
 */

import { AudioEngine } from './audio.js';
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
  VOWELS,
  VOWEL_COST,
  WILDCARD_BONUS_VALUE,
  areAllLettersRevealed,
  cloneState,
  computeSpinPlan,
  countLetterOccurrences,
  createInitialState,
  createTeam,
  formatCurrency,
  getPhraseLetterCounts,
  isSpanishLetter,
  normalizeSpanishLetter,
} from './state.js';
import { SyncBus } from './sync.js';

const MAX_UNDO_HISTORY = 30;
const PRESET_CATEGORIES = [
  'Refrán Mexicano',
  'Cultura General',
  'Cine',
  'Familia',
  'Música',
  'Comida',
  'Deportes',
];

export function mountHostView(root) {
  document.body.className = 'mode-host';
  document.title = 'La Rueda de la Suerte · Control Presentador';

  const sync = new SyncBus('host');
  const localAudio = new AudioEngine();
  let phrases = loadPhrases();

  // Recuperar estado guardado si existe o crear uno nuevo
  const saved = sync.loadStateSnapshot();
  let state = saved && Array.isArray(saved.teams) && saved.teams.length >= 2
    ? { ...saved, phase: saved.phase === 'SPINNING' ? 'READY_TO_SPIN' : saved.phase, activeSpin: null }
    : createInitialState(phrases, 3);

  const undoStack = [];
  let activeSpinTimer = null;
  let tvLastSeenAt = 0;
  let toastTimer = null;
  let editingPhraseId = null;

  root.innerHTML = `
    <div class="host-shell">
      <header class="host-header">
        <div class="host-brand">
          <div class="brand-emblem host-logo" id="host-logo-wrap">
            <img src="./assets/logo-rueda.png" alt="Logo La Rueda de la Suerte" id="host-logo-img" />
            <div class="brand-emblem-fallback">RUEDA<br />2027</div>
          </div>
          <div class="host-title-group">
            <h1>La Rueda de la Suerte</h1>
            <div class="host-subline">
              <span class="edition-chip">Edición Familia 2027</span>
              <span>Control Presentador</span>
              <span class="sync-status-pill" id="host-tv-status">
                <span class="sync-dot"></span>
                <span id="host-tv-status-text">Esperando Tablero TV</span>
              </span>
            </div>
          </div>
        </div>

        <div class="host-header-actions">
          <button type="button" class="btn btn-tv-launch" id="btn-open-tv">
            📺 Abrir Tablero TV
          </button>
          <button type="button" class="btn btn-ghost" id="btn-toggle-mute">
            🔊 Audio Activo
          </button>
          <button type="button" class="btn btn-ghost" id="btn-open-editor">
            📝 Editor de Frases
          </button>
          <button type="button" class="btn btn-danger" id="btn-reset-game" title="Reiniciar puntajes y partida">
            ↺ Reiniciar
          </button>
        </div>
      </header>

      <!-- Tarjeta de frase resuelta (solo visible para el presentador) -->
      <section class="host-card" aria-label="Frase actual resuelta">
        <div class="host-phrase-top">
          <div class="host-category-pill">
            <span id="host-category-text">CATEGORÍA</span>
            <span>·</span>
            <span id="host-phrase-counter">Frase 1 / 15</span>
          </div>
          <div class="host-round-meta">
            <span id="host-turn-summary">Turno: Equipo Sol</span>
            <span class="host-wheel-badge" id="host-wheel-badge">Ruleta: Listo</span>
          </div>
        </div>

        <div class="host-solved-phrase" id="host-solved-phrase"></div>

        <div class="host-status-strip">
          <span id="host-status-message">¡Gira la ruleta para comenzar!</span>
          <span id="host-progress-summary">0 / 0 letras reveladas</span>
        </div>
      </section>

      <!-- Botones grandes principales -->
      <section class="host-actions-grid" aria-label="Acciones principales">
        <button type="button" class="btn btn-spin-hero" id="btn-spin-wheel">
          🎡 GIRAR RULETA
        </button>
        <button type="button" class="btn btn-turn" id="btn-next-turn">
          🔁 Cambiar Turno
        </button>
        <button type="button" class="btn btn-undo" id="btn-undo" disabled>
          ↩ Deshacer (0)
        </button>
        <button type="button" class="btn btn-solve" id="btn-solve-panel">
          🏆 Resolver Panel
        </button>
        <button type="button" class="btn btn-next" id="btn-next-phrase">
          ⏭ Siguiente Frase
        </button>
      </section>

      <!-- Teclado inteligente + Equipos -->
      <div class="host-main-grid">
        <section class="host-card" aria-label="Teclado de letras">
          <div class="keyboard-block">
            <div class="section-heading">
              <h2>Consonantes</h2>
              <span class="section-hint" id="host-consonant-hint">Premio actual: $100 (gira la ruleta)</span>
            </div>
            <div class="keyboard-grid" id="host-consonants-grid"></div>
          </div>

          <div class="keyboard-block">
            <div class="section-heading">
              <h2>Comprar Vocal (-${formatCurrency(VOWEL_COST)})</h2>
              <span class="section-hint">Resta ${formatCurrency(VOWEL_COST)} del puntaje de ronda</span>
            </div>
            <div class="keyboard-grid is-vowels" id="host-vowels-grid"></div>
          </div>
        </section>

        <section class="host-card" aria-label="Equipos y puntajes">
          <div class="section-heading">
            <h2>Equipos y Puntajes</h2>
            <div class="team-count-tabs" id="team-count-tabs" role="group" aria-label="Número de equipos">
              <button type="button" class="team-count-tab" data-teams="2">2</button>
              <button type="button" class="team-count-tab" data-teams="3">3</button>
              <button type="button" class="team-count-tab" data-teams="4">4</button>
            </div>
          </div>
          <div class="host-teams-list" id="host-teams-list"></div>
        </section>
      </div>
    </div>

    <div class="host-toast" id="host-toast" role="status" aria-live="polite"></div>

    <!-- Modal Editor de Frases -->
    <div class="modal-backdrop is-hidden" id="phrase-editor-modal" role="dialog" aria-modal="true" aria-labelledby="editor-modal-title">
      <div class="modal-panel">
        <div class="modal-header">
          <h2 id="editor-modal-title">📝 Editor de Frases (localStorage)</h2>
          <button type="button" class="btn btn-sm btn-ghost" id="btn-close-editor">✕ Cerrar</button>
        </div>

        <div class="modal-body">
          <form class="phrase-form" id="phrase-form">
            <input
              type="text"
              class="field-input"
              id="input-phrase-category"
              list="category-suggestions"
              placeholder="Categoría (ej. Familia)"
              maxlength="40"
              required
            />
            <datalist id="category-suggestions">
              ${PRESET_CATEGORIES.map((c) => `<option value="${c}"></option>`).join('')}
            </datalist>
            <input
              type="text"
              class="field-input"
              id="input-phrase-text"
              placeholder="Escribe la frase en español (máx. 68 caracteres)..."
              maxlength="68"
              required
            />
            <button type="submit" class="btn btn-tv-launch" id="btn-save-phrase">＋ Agregar</button>
          </form>

          <div class="modal-toolbar">
            <span class="section-hint" id="editor-count-label">15 frases guardadas</span>
            <div class="host-header-actions">
              <button type="button" class="btn btn-sm btn-ghost" id="btn-export-json">⬇ Exportar JSON</button>
              <button type="button" class="btn btn-sm btn-ghost" id="btn-import-json">⬆ Importar JSON</button>
              <input type="file" id="input-import-file" accept=".json,application/json" style="display:none" />
              <button type="button" class="btn btn-sm btn-danger" id="btn-restore-phrases">↺ Restaurar 15 Iniciales</button>
            </div>
          </div>

          <div class="phrase-list" id="editor-phrase-list"></div>
        </div>
      </div>
    </div>
  `;

  // Fallback logo
  const logoImg = root.querySelector('#host-logo-img');
  const logoWrap = root.querySelector('#host-logo-wrap');
  logoImg.addEventListener('error', () => logoWrap.classList.add('is-fallback'));

  // Referencias del DOM
  const tvStatusEl = root.querySelector('#host-tv-status');
  const tvStatusTextEl = root.querySelector('#host-tv-status-text');
  const openTvBtn = root.querySelector('#btn-open-tv');
  const muteBtn = root.querySelector('#btn-toggle-mute');
  const openEditorBtn = root.querySelector('#btn-open-editor');
  const resetGameBtn = root.querySelector('#btn-reset-game');

  const categoryTextEl = root.querySelector('#host-category-text');
  const phraseCounterEl = root.querySelector('#host-phrase-counter');
  const turnSummaryEl = root.querySelector('#host-turn-summary');
  const wheelBadgeEl = root.querySelector('#host-wheel-badge');
  const solvedPhraseEl = root.querySelector('#host-solved-phrase');
  const statusMessageEl = root.querySelector('#host-status-message');
  const progressSummaryEl = root.querySelector('#host-progress-summary');

  const spinBtn = root.querySelector('#btn-spin-wheel');
  const nextTurnBtn = root.querySelector('#btn-next-turn');
  const undoBtn = root.querySelector('#btn-undo');
  const solveBtn = root.querySelector('#btn-solve-panel');
  const nextPhraseBtn = root.querySelector('#btn-next-phrase');

  const consonantHintEl = root.querySelector('#host-consonant-hint');
  const consonantsGridEl = root.querySelector('#host-consonants-grid');
  const vowelsGridEl = root.querySelector('#host-vowels-grid');
  const teamCountTabsEl = root.querySelector('#team-count-tabs');
  const teamsListEl = root.querySelector('#host-teams-list');
  const toastEl = root.querySelector('#host-toast');

  // Editor modal refs
  const editorModalEl = root.querySelector('#phrase-editor-modal');
  const closeEditorBtn = root.querySelector('#btn-close-editor');
  const phraseFormEl = root.querySelector('#phrase-form');
  const catInputEl = root.querySelector('#input-phrase-category');
  const textInputEl = root.querySelector('#input-phrase-text');
  const savePhraseBtn = root.querySelector('#btn-save-phrase');
  const editorCountLabelEl = root.querySelector('#editor-count-label');
  const editorPhraseListEl = root.querySelector('#editor-phrase-list');
  const exportJsonBtn = root.querySelector('#btn-export-json');
  const importJsonBtn = root.querySelector('#btn-import-json');
  const importFileInput = root.querySelector('#input-import-file');
  const restorePhrasesBtn = root.querySelector('#btn-restore-phrases');

  function showToast(message) {
    if (toastTimer) clearTimeout(toastTimer);
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('is-visible');
    }, 2600);
  }

  function pushUndo() {
    const snap = cloneState(state);
    snap.phase = snap.phase === 'SPINNING' ? 'READY_TO_SPIN' : snap.phase;
    snap.activeSpin = null;
    undoStack.push(snap);
    if (undoStack.length > MAX_UNDO_HISTORY) {
      undoStack.shift();
    }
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

  // =========================================================================
  // Acciones principales del Presentador
  // =========================================================================

  function handleSpinWheel() {
    if (state.phase === 'SPINNING') return;
    if (state.phase === 'ROUND_WON') {
      showToast('El panel ya está resuelto. Pasa a la siguiente frase.');
      return;
    }

    pushUndo();
    const plan = computeSpinPlan(state.wheelAngle || 0);
    const activeTeam = getActiveTeam();

    state.phase = 'SPINNING';
    state.activeSpin = plan;
    state.currentSegment = null;
    state.lastLetterEvent = null;
    state.statusMessage = `🎡 ${activeTeam.name} está girando la ruleta...`;

    // Guardar y transmitir el plan exacto ANTES de animar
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
        advanceTurn(`💥 ¡QUIEBRA! ${lostTeamName} pierde la ronda · Turno de ${state.teams[(state.activeTeamIndex + 1) % state.teams.length].name}`);
        state.currentSegment = seg;
        commitAndBroadcast();
        sync.send('FX_TRIGGER', { kind: 'BANKRUPT', teamName: lostTeamName });
        showToast(`¡QUIEBRA para ${lostTeamName}!`);
      } else if (seg.type === 'lose_turn') {
        const lostTeamName = team.name;
        advanceTurn(`⏳ PIERDE TURNO · Turno de ${state.teams[(state.activeTeamIndex + 1) % state.teams.length].name}`);
        state.currentSegment = seg;
        commitAndBroadcast();
        sync.send('FX_TRIGGER', { kind: 'LOSE_TURN', teamName: lostTeamName });
        showToast(`${lostTeamName} pierde el turno.`);
      } else if (seg.type === 'wildcard') {
        team.wildcards = (team.wildcards || 0) + 1;
        state.currentWheelValue = WILDCARD_BONUS_VALUE;
        state.phase = 'PICK_CONSONANT';
        state.statusMessage = `★ ¡COMODÍN para ${team.name}! Juega por ${formatCurrency(WILDCARD_BONUS_VALUE)}`;
        commitAndBroadcast();
        sync.send('FX_TRIGGER', { kind: 'WILDCARD', teamName: team.name });
        showToast(`★ ¡${team.name} obtuvo un COMODÍN!`);
      } else {
        state.currentWheelValue = seg.value;
        state.phase = 'PICK_CONSONANT';
        state.statusMessage = `${team.name} juega por ${formatCurrency(seg.value)} · Elige una consonante`;
        commitAndBroadcast();
        showToast(`Ruleta cayó en ${formatCurrency(seg.value)}`);
      }
    }, plan.durationMs + 140);
  }

  function handlePickLetter(letter, asVowel) {
    if (state.phase === 'SPINNING') return;
    if (state.phase === 'ROUND_WON') {
      showToast('El panel ya está resuelto.');
      return;
    }

    const base = normalizeSpanishLetter(letter);
    if (state.usedLetters.includes(base)) return;

    const team = getActiveTeam();

    // Validación de compra de vocal
    if (asVowel && team.roundScore < VOWEL_COST) {
      showToast(`${team.name} necesita al menos ${formatCurrency(VOWEL_COST)} en ronda para comprar vocal.`);
      return;
    }

    pushUndo();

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
        state.statusMessage = `✔ ¡${occurrences} "${base}"! ${team.name} suma ${formatCurrency(earned)}`;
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

      // ¿Se revelaron todas las letras del panel?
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
    // Revelar todas las letras únicas de la frase
    const allLetters = new Set(state.revealedLetters);
    for (const ch of state.phraseText) {
      if (isSpanishLetter(ch)) {
        allLetters.add(normalizeSpanishLetter(ch));
      }
    }
    state.revealedLetters = Array.from(allLetters);
    const wonPoints = team.roundScore;
    team.totalScore += wonPoints;
    state.phase = 'ROUND_WON';
    state.winnerInfo = {
      teamName: team.name,
      pointsWon: wonPoints,
      phraseText: state.phraseText,
    };
    state.statusMessage = `🏆 ¡${team.name} resolvió el panel y acumula ${formatCurrency(wonPoints)}!`;
    commitAndBroadcast({ animateReveals: true });
    sync.send('FX_TRIGGER', {
      kind: 'SOLVE_VICTORY',
      teamName: team.name,
      pointsWon: wonPoints,
    });
    showToast(`🏆 ¡Panel resuelto por ${team.name}!`);
  }

  function handleSolvePanel() {
    if (state.phase === 'SPINNING') return;
    if (state.phase === 'ROUND_WON') {
      showToast('Este panel ya fue resuelto.');
      return;
    }
    pushUndo();
    completeRoundWin(getActiveTeam());
  }

  function loadPhraseByIndex(index, { pushToUndo = true } = {}) {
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
    showToast(`Frase #${safeIdx + 1} cargada en Tablero TV`);
  }

  function handleNextPhrase() {
    loadPhraseByIndex(state.phraseIndex + 1, { pushToUndo: true });
  }

  function handleManualTurnChange(targetIndex = null) {
    if (state.phase === 'SPINNING') return;
    pushUndo();
    if (typeof targetIndex === 'number') {
      state.activeTeamIndex = targetIndex;
      state.phase = state.phase === 'ROUND_WON' ? 'ROUND_WON' : 'READY_TO_SPIN';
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
    const prev = undoStack.pop();
    state = prev;
    sync.send('SPIN_CANCEL', { wheelAngle: state.wheelAngle || 0 });
    commitAndBroadcast({ animateReveals: false });
    showToast('↩ Última acción deshecha');
  }

  function handleSetTeamCount(count) {
    const targetCount = Math.max(2, Math.min(4, count));
    if (state.teams.length === targetCount) return;
    pushUndo();
    const nextTeams = Array.from({ length: targetCount }, (_, i) =>
      createTeam(i, state.teams[i] || null)
    );
    state.teams = nextTeams;
    if (state.activeTeamIndex >= targetCount) {
      state.activeTeamIndex = 0;
    }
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
    state.currentWheelValue = WILDCARD_BONUS_VALUE;
    state.phase = 'PICK_CONSONANT';
    state.statusMessage = `★ ${team.name} usó su Comodín · Juega por ${formatCurrency(WILDCARD_BONUS_VALUE)}`;
    commitAndBroadcast({ animateReveals: false });
    sync.send('FX_TRIGGER', { kind: 'WILDCARD', teamName: team.name });
    showToast(`★ ${team.name} activó su Comodín`);
  }

  function handleToggleMute() {
    state.muted = !state.muted;
    localAudio.setMuted(state.muted);
    sync.saveStateSnapshot(state);
    sync.send('AUDIO_MUTE', { muted: state.muted });
    sync.send('STATE_SYNC', { state, animateReveals: false });
    render();
    showToast(state.muted ? '🔇 Audio silenciado en Tablero TV' : '🔊 Audio activado');
  }

  function handleResetGame() {
    if (!window.confirm('¿Reiniciar todos los puntajes y comenzar una nueva partida desde la frase 1?')) {
      return;
    }
    cancelActiveSpinTimer();
    pushUndo();
    const teamCount = state.teams.length;
    const preservedNames = state.teams.map((t) => t.name);
    const muted = state.muted;
    state = createInitialState(phrases, teamCount);
    state.muted = muted;
    state.teams.forEach((t, i) => {
      if (preservedNames[i]) t.name = preservedNames[i];
    });
    sync.send('SPIN_CANCEL', { wheelAngle: 0 });
    commitAndBroadcast({ animateReveals: false });
    showToast('Partida reiniciada');
  }

  // =========================================================================
  // Renderizado de la Consola Presentador
  // =========================================================================

  function renderSolvedPhrase() {
    const revealedSet = new Set(state.revealedLetters || []);
    const words = String(state.phraseText || '').trim().split(/\s+/).filter(Boolean);

    let totalLetterCells = 0;
    let revealedLetterCells = 0;

    solvedPhraseEl.innerHTML = words
      .map((word) => {
        const charsHtml = Array.from(word)
          .map((ch) => {
            if (!isSpanishLetter(ch)) {
              return `<span class="host-phrase-char is-punct">${escapeHtml(ch)}</span>`;
            }
            totalLetterCells += 1;
            const isRev = revealedSet.has(normalizeSpanishLetter(ch));
            if (isRev) revealedLetterCells += 1;
            return `<span class="host-phrase-char ${isRev ? 'is-revealed' : ''}">${escapeHtml(ch)}</span>`;
          })
          .join('');
        return `<span class="host-phrase-word">${charsHtml}</span>`;
      })
      .join('');

    progressSummaryEl.textContent = `${revealedLetterCells} / ${totalLetterCells} letras reveladas`;
  }

  function renderKeyboard() {
    const counts = getPhraseLetterCounts(state.phraseText);
    const usedSet = new Set(state.usedLetters || []);
    const activeTeam = getActiveTeam();
    const isBusy = state.phase === 'SPINNING' || state.phase === 'ROUND_WON';

    const effectiveConsonantVal = state.currentWheelValue > 0 ? state.currentWheelValue : 100;
    consonantHintEl.textContent =
      state.currentWheelValue > 0
        ? `Premio activo de ruleta: ${formatCurrency(state.currentWheelValue)} por letra`
        : `Sin giro activo (valor base ${formatCurrency(effectiveConsonantVal)} si eliges directo)`;

    consonantsGridEl.innerHTML = CONSONANTS.map((letter) => {
      const count = counts[letter] || 0;
      const isUsed = usedSet.has(letter);
      const cls = [
        'key-btn',
        count > 0 ? 'has-matches' : '',
        isUsed ? (count > 0 ? 'is-used-hit' : 'is-used-miss') : '',
      ]
        .filter(Boolean)
        .join(' ');
      return `
        <button
          type="button"
          class="${cls}"
          data-letter="${letter}"
          data-vowel="false"
          ${isUsed || isBusy ? 'disabled' : ''}
          title="${letter}: ${count} aparición(es)"
        >
          <span class="key-letter">${letter}</span>
          <span class="key-count">${count > 0 ? `×${count}` : '0'}</span>
        </button>
      `;
    }).join('');

    const canAffordVowel = activeTeam.roundScore >= VOWEL_COST;
    vowelsGridEl.innerHTML = VOWELS.map((letter) => {
      const count = counts[letter] || 0;
      const isUsed = usedSet.has(letter);
      const cls = [
        'key-btn is-vowel',
        count > 0 ? 'has-matches' : '',
        isUsed ? (count > 0 ? 'is-used-hit' : 'is-used-miss') : '',
      ]
        .filter(Boolean)
        .join(' ');
      return `
        <button
          type="button"
          class="${cls}"
          data-letter="${letter}"
          data-vowel="true"
          ${isUsed || isBusy ? 'disabled' : ''}
          title="Comprar ${letter} (-${formatCurrency(VOWEL_COST)}): ${count} aparición(es)${!canAffordVowel ? ' · Saldo insuficiente' : ''}"
        >
          <span class="key-letter">${letter}</span>
          <span class="key-count">${count > 0 ? `×${count}` : '0'}</span>
        </button>
      `;
    }).join('');
  }

  function renderTeams() {
    Array.from(teamCountTabsEl.querySelectorAll('.team-count-tab')).forEach((btn) => {
      btn.classList.toggle('is-selected', Number(btn.dataset.teams) === state.teams.length);
    });

    teamsListEl.innerHTML = state.teams
      .map((team, idx) => {
        const isActive = idx === state.activeTeamIndex;
        return `
          <div class="host-team-item ${isActive ? 'is-active' : ''}" data-team-idx="${idx}">
            <div class="host-team-row">
              <input
                type="text"
                class="host-team-name-input"
                data-team-name-idx="${idx}"
                value="${escapeHtml(team.name)}"
                maxlength="24"
                aria-label="Nombre del equipo ${idx + 1}"
              />
              <button
                type="button"
                class="btn btn-sm ${isActive ? 'btn-spin-hero' : 'btn-ghost'}"
                data-set-turn="${idx}"
              >
                ${isActive ? '▶ En Turno' : 'Dar Turno'}
              </button>
            </div>

            <div class="host-team-scores-line">
              <span class="score-pill">Ronda: <strong>${formatCurrency(team.roundScore)}</strong></span>
              <span class="score-pill is-total">Total: <strong>${formatCurrency(team.totalScore)}</strong></span>
              ${
                team.wildcards > 0
                  ? `<button type="button" class="btn btn-sm btn-undo" data-use-wildcard="${idx}">★ Usar Comodín (${team.wildcards})</button>`
                  : ''
              }
            </div>

            <div class="score-adjust-row">
              <span class="adjust-label">Ronda:</span>
              <button type="button" class="btn btn-sm btn-ghost" data-adj="${idx}:roundScore:-500">-500</button>
              <button type="button" class="btn btn-sm btn-ghost" data-adj="${idx}:roundScore:-100">-100</button>
              <button type="button" class="btn btn-sm btn-ghost" data-adj="${idx}:roundScore:100">+100</button>
              <button type="button" class="btn btn-sm btn-ghost" data-adj="${idx}:roundScore:500">+500</button>
            </div>

            <div class="score-adjust-row">
              <span class="adjust-label">Total:</span>
              <button type="button" class="btn btn-sm btn-ghost" data-adj="${idx}:totalScore:-500">-500</button>
              <button type="button" class="btn btn-sm btn-ghost" data-adj="${idx}:totalScore:-100">-100</button>
              <button type="button" class="btn btn-sm btn-ghost" data-adj="${idx}:totalScore:100">+100</button>
              <button type="button" class="btn btn-sm btn-ghost" data-adj="${idx}:totalScore:500">+500</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderEditorList() {
    editorCountLabelEl.textContent = `${phrases.length} frases guardadas en este navegador`;
    editorPhraseListEl.innerHTML = phrases
      .map((item, idx) => {
        const isCurrent = item.id === state.phraseId;
        return `
          <div class="phrase-row ${isCurrent ? 'is-current' : ''}">
            <span class="phrase-num">#${idx + 1}</span>
            <span class="phrase-cat-tag">${escapeHtml(item.category)}</span>
            <span class="phrase-text-val">${escapeHtml(item.text)}</span>
            <div class="phrase-row-actions">
              <button type="button" class="btn btn-sm btn-tv-launch" data-load-phrase="${idx}">Cargar</button>
              <button type="button" class="btn btn-sm btn-ghost" data-edit-phrase="${item.id}">Editar</button>
              <button type="button" class="btn btn-sm btn-danger" data-delete-phrase="${item.id}" ${phrases.length <= 1 ? 'disabled' : ''}>Borrar</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function updateTvConnectionBadge() {
    const connected = Date.now() - tvLastSeenAt < 8000;
    tvStatusEl.classList.toggle('is-online', connected);
    tvStatusTextEl.textContent = connected ? 'Tablero TV conectado' : 'Esperando Tablero TV';
  }

  function render() {
    const activeTeam = getActiveTeam();
    categoryTextEl.textContent = state.category || 'GENERAL';
    phraseCounterEl.textContent = `Frase ${Math.min(state.phraseIndex + 1, phrases.length)} / ${phrases.length}`;
    turnSummaryEl.textContent = `Turno: ${activeTeam.name}`;

    if (state.phase === 'SPINNING') {
      wheelBadgeEl.textContent = 'Ruleta: Girando...';
    } else if (state.currentSegment) {
      wheelBadgeEl.textContent = `Ruleta: ${state.currentSegment.label}`;
    } else {
      wheelBadgeEl.textContent = 'Ruleta: Listo';
    }

    statusMessageEl.textContent = state.statusMessage || '';
    muteBtn.textContent = state.muted ? '🔇 Silenciado' : '🔊 Audio Activo';

    spinBtn.disabled = state.phase === 'SPINNING' || state.phase === 'ROUND_WON';
    spinBtn.textContent = state.phase === 'SPINNING' ? '🎡 GIRANDO...' : '🎡 GIRAR RULETA';
    nextTurnBtn.disabled = state.phase === 'SPINNING';
    solveBtn.disabled = state.phase === 'SPINNING' || state.phase === 'ROUND_WON';
    undoBtn.disabled = undoStack.length === 0;
    undoBtn.textContent = `↩ Deshacer (${undoStack.length})`;

    renderSolvedPhrase();
    renderKeyboard();
    renderTeams();
    updateTvConnectionBadge();
  }

  // =========================================================================
  // Eventos de UI del Presentador
  // =========================================================================

  openTvBtn.addEventListener('click', () => {
    const tvUrl = new URL('./?modo=tv', window.location.href).href;
    const win = window.open(tvUrl, 'la_rueda_tv_2027');
    if (!win) {
      showToast('Permite ventanas emergentes o abre ./?modo=tv en otra pestaña.');
    } else {
      showToast('Abriendo Modo Tablero TV...');
    }
  });

  muteBtn.addEventListener('click', handleToggleMute);
  resetGameBtn.addEventListener('click', handleResetGame);
  spinBtn.addEventListener('click', handleSpinWheel);
  nextTurnBtn.addEventListener('click', () => handleManualTurnChange());
  undoBtn.addEventListener('click', handleUndo);
  solveBtn.addEventListener('click', handleSolvePanel);
  nextPhraseBtn.addEventListener('click', handleNextPhrase);

  const onKeyboardClick = (e) => {
    const btn = e.target.closest('button[data-letter]');
    if (!btn || btn.disabled) return;
    handlePickLetter(btn.dataset.letter, btn.dataset.vowel === 'true');
  };
  consonantsGridEl.addEventListener('click', onKeyboardClick);
  vowelsGridEl.addEventListener('click', onKeyboardClick);

  teamCountTabsEl.addEventListener('click', (e) => {
    const tab = e.target.closest('button[data-teams]');
    if (!tab) return;
    handleSetTeamCount(Number(tab.dataset.teams));
  });

  teamsListEl.addEventListener('click', (e) => {
    const turnBtn = e.target.closest('button[data-set-turn]');
    if (turnBtn) {
      handleManualTurnChange(Number(turnBtn.dataset.setTurn));
      return;
    }

    const adjBtn = e.target.closest('button[data-adj]');
    if (adjBtn) {
      const [idxStr, field, deltaStr] = adjBtn.dataset.adj.split(':');
      handleAdjustScore(Number(idxStr), field, Number(deltaStr));
      return;
    }

    const wcBtn = e.target.closest('button[data-use-wildcard]');
    if (wcBtn) {
      handleUseWildcard(Number(wcBtn.dataset.useWildcard));
    }
  });

  teamsListEl.addEventListener('change', (e) => {
    const input = e.target.closest('input[data-team-name-idx]');
    if (!input) return;
    const idx = Number(input.dataset.teamNameIdx);
    const name = input.value.trim() || `Equipo ${idx + 1}`;
    if (state.teams[idx]) {
      state.teams[idx].name = name;
      commitAndBroadcast({ animateReveals: false });
    }
  });

  // =========================================================================
  // Modal Editor de Frases
  // =========================================================================

  function openEditor() {
    editingPhraseId = null;
    catInputEl.value = '';
    textInputEl.value = '';
    savePhraseBtn.textContent = '＋ Agregar';
    renderEditorList();
    editorModalEl.classList.remove('is-hidden');
  }

  function closeEditor() {
    editorModalEl.classList.add('is-hidden');
    editingPhraseId = null;
  }

  openEditorBtn.addEventListener('click', openEditor);
  closeEditorBtn.addEventListener('click', closeEditor);
  editorModalEl.addEventListener('click', (e) => {
    if (e.target === editorModalEl) closeEditor();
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
      savePhraseBtn.textContent = '＋ Agregar';
      showToast('Frase actualizada');
    } else {
      const res = addPhrase(phrases, { category, text });
      phrases = res.phrases;
      showToast('Frase agregada al banco');
    }

    catInputEl.value = '';
    textInputEl.value = '';
    renderEditorList();
    render();
  });

  editorPhraseListEl.addEventListener('click', (e) => {
    const loadBtn = e.target.closest('button[data-load-phrase]');
    if (loadBtn) {
      loadPhraseByIndex(Number(loadBtn.dataset.loadPhrase));
      closeEditor();
      return;
    }

    const editBtn = e.target.closest('button[data-edit-phrase]');
    if (editBtn) {
      const item = phrases.find((p) => p.id === editBtn.dataset.editPhrase);
      if (!item) return;
      editingPhraseId = item.id;
      catInputEl.value = item.category;
      textInputEl.value = item.text;
      savePhraseBtn.textContent = '💾 Guardar';
      textInputEl.focus();
      return;
    }

    const delBtn = e.target.closest('button[data-delete-phrase]');
    if (delBtn) {
      const id = delBtn.dataset.deletePhrase;
      phrases = deletePhrase(phrases, id);
      if (state.phraseIndex >= phrases.length) {
        state.phraseIndex = 0;
      }
      if (state.phraseId === id) {
        loadPhraseByIndex(0, { pushToUndo: false });
      }
      renderEditorList();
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
      const rawText = await file.text();
      const imported = parseImportedPhrases(rawText);
      const replace = window.confirm(
        `Se encontraron ${imported.length} frases válidas.\n\nAceptar = Reemplazar lista actual\nCancelar = Agregar al final de la lista`
      );
      phrases = savePhrases(replace ? imported : [...phrases, ...imported]);
      if (replace) {
        loadPhraseByIndex(0, { pushToUndo: true });
      }
      renderEditorList();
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
    renderEditorList();
    showToast('15 frases iniciales restauradas');
  });

  // =========================================================================
  // Escucha de mensajes desde el Tablero TV
  // =========================================================================

  sync.subscribe((msg) => {
    if (msg.type === 'REQUEST_STATE') {
      tvLastSeenAt = Date.now();
      sync.send('STATE_SYNC', { state, animateReveals: false });
      updateTvConnectionBadge();
    } else if (msg.type === 'TV_PONG') {
      tvLastSeenAt = Date.now();
      updateTvConnectionBadge();
    }
  });

  // Inicialización y ping periódico al Tablero TV
  commitAndBroadcast({ animateReveals: false });
  sync.send('HOST_PING', {});

  const pingInterval = setInterval(() => {
    sync.send('HOST_PING', {});
    updateTvConnectionBadge();
  }, 3500);

  return () => {
    clearInterval(pingInterval);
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
