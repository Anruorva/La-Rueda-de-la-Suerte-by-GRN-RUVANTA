/**
 * Estado del juego, reglas en español, diseño del panel de letras,
 * configuración de la ruleta en PUNTOS, 5 familias por defecto y cálculo determinista del giro.
 */

export const VOWELS = ['A', 'E', 'I', 'O', 'U'];
export const CONSONANTS = [
  'B', 'C', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'M',
  'N', 'Ñ', 'P', 'Q', 'R', 'S', 'T', 'V', 'W', 'X', 'Y', 'Z',
];
export const VOWEL_COST = 250;
export const WILDCARD_BONUS_VALUE = 500;
export const TURN_SECONDS = 10;

export const WHEEL_SEGMENTS = [
  { id: 's0', label: '500 pts', shortLabel: '500', type: 'points', value: 500, color: '#12C2B8', textColor: '#071526' },
  { id: 's1', label: '200 pts', shortLabel: '200', type: 'points', value: 200, color: '#FF7A1A', textColor: '#FFFFFF' },
  { id: 's2', label: 'QUIEBRA', shortLabel: 'QUIEBRA', type: 'bankrupt', value: 0, color: '#150E22', accent: '#E83E8C', textColor: '#FF5C8D' },
  { id: 's3', label: '350 pts', shortLabel: '350', type: 'points', value: 350, color: '#7ED938', textColor: '#071526' },
  { id: 's4', label: '1,000 pts', shortLabel: '1000', type: 'points', value: 1000, color: '#F5B935', textColor: '#071526' },
  { id: 's5', label: '150 pts', shortLabel: '150', type: 'points', value: 150, color: '#8B3DFF', textColor: '#FFFFFF' },
  { id: 's6', label: 'PIERDE TURNO', shortLabel: 'PIERDE', type: 'lose_turn', value: 0, color: '#0A223D', accent: '#1DE9FF', textColor: '#E8F7FF' },
  { id: 's7', label: '400 pts', shortLabel: '400', type: 'points', value: 400, color: '#E83E8C', textColor: '#FFFFFF' },
  { id: 's8', label: '250 pts', shortLabel: '250', type: 'points', value: 250, color: '#1982FF', textColor: '#FFFFFF' },
  { id: 's9', label: 'COMODÍN', shortLabel: 'COMODÍN', type: 'wildcard', value: WILDCARD_BONUS_VALUE, color: '#F5B935', accent: '#1DE9FF', textColor: '#071526' },
  { id: 's10', label: '300 pts', shortLabel: '300', type: 'points', value: 300, color: '#12C2B8', textColor: '#071526' },
  { id: 's11', label: '600 pts', shortLabel: '600', type: 'points', value: 600, color: '#FF7A1A', textColor: '#FFFFFF' },
  { id: 's12', label: 'QUIEBRA', shortLabel: 'QUIEBRA', type: 'bankrupt', value: 0, color: '#150E22', accent: '#E83E8C', textColor: '#FF5C8D' },
  { id: 's13', label: '450 pts', shortLabel: '450', type: 'points', value: 450, color: '#7ED938', textColor: '#071526' },
  { id: 's14', label: '750 pts', shortLabel: '750', type: 'points', value: 750, color: '#8B3DFF', textColor: '#FFFFFF' },
  { id: 's15', label: '200 pts', shortLabel: '200', type: 'points', value: 200, color: '#E83E8C', textColor: '#FFFFFF' },
];

const ACCENT_MAP = {
  Á: 'A', À: 'A', Ä: 'A', Â: 'A',
  É: 'E', È: 'E', Ë: 'E', Ê: 'E',
  Í: 'I', Ì: 'I', Ï: 'I', Î: 'I',
  Ó: 'O', Ò: 'O', Ö: 'O', Ô: 'O',
  Ú: 'U', Ù: 'U', Ü: 'U', Û: 'U',
};

const VALID_LETTERS_SET = new Set([...VOWELS, ...CONSONANTS]);

/**
 * Normaliza vocales con tilde/diéresis a su letra base (Á->A, Ü->U)
 * manteniendo intacta la Ñ como letra independiente.
 */
export function normalizeSpanishLetter(char) {
  if (!char) return '';
  const upper = String(char).toUpperCase();
  if (upper === 'Ñ') return 'Ñ';
  return ACCENT_MAP[upper] || upper;
}

export function isSpanishLetter(char) {
  const norm = normalizeSpanishLetter(char);
  return VALID_LETTERS_SET.has(norm);
}

export function isVowel(letter) {
  return VOWELS.includes(normalizeSpanishLetter(letter));
}

export function countLetterOccurrences(phraseText, baseLetter) {
  const target = normalizeSpanishLetter(baseLetter);
  let count = 0;
  for (const ch of String(phraseText || '')) {
    if (normalizeSpanishLetter(ch) === target) {
      count += 1;
    }
  }
  return count;
}

export function getPhraseLetterCounts(phraseText) {
  const counts = {};
  for (const letter of [...VOWELS, ...CONSONANTS]) {
    counts[letter] = 0;
  }
  for (const ch of String(phraseText || '')) {
    const norm = normalizeSpanishLetter(ch);
    if (VALID_LETTERS_SET.has(norm)) {
      counts[norm] += 1;
    }
  }
  return counts;
}

export function areAllLettersRevealed(phraseText, revealedLetters) {
  const revealedSet = new Set(revealedLetters || []);
  let hasAnyLetter = false;
  for (const ch of String(phraseText || '')) {
    const norm = normalizeSpanishLetter(ch);
    if (VALID_LETTERS_SET.has(norm)) {
      hasAnyLetter = true;
      if (!revealedSet.has(norm)) return false;
    }
  }
  return hasAnyLetter;
}

/**
 * Genera el tablero clásico de 4 filas (estilo TV 55") centrando palabras
 * sin partir ninguna palabra entre líneas.
 */
export function buildBoardLayout(phraseText) {
  const clean = String(phraseText || '').trim().toUpperCase().replace(/\s+/g, ' ');
  const words = clean ? clean.split(' ') : [];

  const longestWord = words.reduce((max, w) => Math.max(max, w.length), 0);
  const maxCols = Math.max(13, Math.min(18, longestWord));

  const packWords = (limit) => {
    const lines = [];
    let current = '';
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= limit) {
        current += ` ${word}`;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines;
  };

  let lines = packWords(maxCols);
  let cols = maxCols;
  while (lines.length > 4 && cols < 20) {
    cols += 1;
    lines = packWords(cols);
  }
  const totalRows = Math.max(4, lines.length);

  const topOffset = Math.floor((totalRows - lines.length) / 2);
  const grid = [];

  for (let r = 0; r < totalRows; r += 1) {
    const lineText = lines[r - topOffset] || '';
    const leftPad = Math.floor((cols - lineText.length) / 2);
    const rowCells = [];

    for (let c = 0; c < cols; c += 1) {
      const charIdx = c - leftPad;
      const rawChar = charIdx >= 0 && charIdx < lineText.length ? lineText[charIdx] : ' ';
      const isSpace = rawChar === ' ';
      const isLetter = !isSpace && isSpanishLetter(rawChar);
      const isPunctuation = !isSpace && !isLetter;

      rowCells.push({
        row: r,
        col: c,
        char: rawChar,
        normalized: isLetter ? normalizeSpanishLetter(rawChar) : '',
        isSpace,
        isLetter,
        isPunctuation,
      });
    }
    grid.push(rowCells);
  }

  return { rows: totalRows, cols, grid };
}

export function positiveMod(value, mod) {
  return ((value % mod) + mod) % mod;
}

export function getSegmentIndexAtAngle(angle, segmentCount = WHEEL_SEGMENTS.length) {
  const slice = (Math.PI * 2) / segmentCount;
  const localUnderNeedle = positiveMod(-Math.PI / 2 - angle, Math.PI * 2);
  return Math.floor(localUnderNeedle / slice) % segmentCount;
}

/**
 * Calcula el índice ganador ANTES de iniciar la animación para garantizar
 * concordancia exacta entre la aguja física y el resultado del juego.
 */
export function computeSpinPlan(currentAngle = 0) {
  const count = WHEEL_SEGMENTS.length;
  const slice = (Math.PI * 2) / count;
  const targetIndex = Math.floor(Math.random() * count);

  const safeOffset = (0.2 + Math.random() * 0.6) * slice;
  const targetLocalAngle = targetIndex * slice + safeOffset;

  const desiredMod = positiveMod(-Math.PI / 2 - targetLocalAngle, Math.PI * 2);
  const currentMod = positiveMod(currentAngle, Math.PI * 2);
  const deltaMod = positiveMod(desiredMod - currentMod, Math.PI * 2);

  const extraTurns = 5 + Math.floor(Math.random() * 3);
  const targetAngle = currentAngle + extraTurns * Math.PI * 2 + deltaMod;

  const verifiedIndex = getSegmentIndexAtAngle(targetAngle, count);
  const finalIndex = verifiedIndex === targetIndex ? targetIndex : verifiedIndex;

  return {
    spinId: `spin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    targetIndex: finalIndex,
    segment: WHEEL_SEGMENTS[finalIndex],
    startAngle: currentAngle,
    targetAngle,
    durationMs: 4600 + Math.floor(Math.random() * 700),
    startedAt: Date.now(),
  };
}

export const DEFAULT_TEAM_NAMES = [
  'Familia Ortega Vázquez',
  'Familia Hernández Vázquez',
  'Familia Vázquez Morales',
  'Familia Vázquez Álvarez',
  'Familia Santos Vázquez',
  'Familia Invitada',
];

export const TEAM_ACCENTS = [
  { color: '#F5B935', icon: '☀️' },
  { color: '#1DE9FF', icon: '⭐' },
  { color: '#E83E8C', icon: '🌙' },
  { color: '#7ED938', icon: '💎' },
  { color: '#FF7A1A', icon: '🏆' },
  { color: '#8B3DFF', icon: '🔥' },
];

export function createTeam(index, existing = null) {
  const preset = TEAM_ACCENTS[index % TEAM_ACCENTS.length];
  return {
    id: `team-${index + 1}`,
    name: existing?.name || DEFAULT_TEAM_NAMES[index] || `Familia ${index + 1}`,
    color: existing?.color || preset.color,
    icon: existing?.icon || preset.icon,
    roundScore: existing?.roundScore ?? 0,
    totalScore: existing?.totalScore ?? 0,
    wildcards: existing?.wildcards ?? 0,
  };
}

/**
 * Separa "Familia " del apellido para mostrar apellidos grandes y legibles en TV de 55".
 */
export function splitFamilyName(fullName) {
  const trimmed = String(fullName || '').trim();
  const match = trimmed.match(/^familia\s+(.+)$/i);
  if (match) {
    return { prefix: 'FAMILIA', main: match[1].trim() };
  }
  return { prefix: '', main: trimmed || 'FAMILIA' };
}

export function createInitialState(phrases, teamCount = 5) {
  const safePhrases = Array.isArray(phrases) && phrases.length > 0 ? phrases : [];
  const first = safePhrases[0] || {
    id: 'fallback',
    category: 'Familia',
    text: 'LA RUEDA DE LA SUERTE',
  };

  const clampedTeams = Math.max(2, Math.min(6, teamCount));
  const teams = Array.from({ length: clampedTeams }, (_, i) => createTeam(i));

  return {
    version: 3,
    tvScreen: 'intro', // intro | rules | game
    phraseIndex: 0,
    phraseId: first.id,
    category: first.category,
    phraseText: first.text,
    revealedLetters: [],
    usedLetters: [],
    lastLetterEvent: null,
    teams,
    activeTeamIndex: 0,
    phase: 'READY_TO_SPIN', // READY_TO_SPIN | SPINNING | PICK_CONSONANT | ROUND_WON
    wheelAngle: 0,
    currentSegment: null,
    currentWheelValue: 0,
    activeSpin: null,
    muted: false,
    volume: 0.82,
    theme: 'dark', // dark | light
    statusMessage: '¡Gira la ruleta para comenzar!',
    winnerInfo: null,
    updatedAt: Date.now(),
  };
}

export function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

export function formatPoints(amount) {
  const num = Number(amount) || 0;
  return `${num.toLocaleString('es-MX')} pts`;
}

export function formatPointsNumber(amount) {
  const num = Number(amount) || 0;
  return num.toLocaleString('es-MX');
}

export const formatCurrency = formatPoints;
