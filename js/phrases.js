/**
 * Banco de frases en español con persistencia en localStorage,
 * CRUD completo e importación/exportación JSON.
 */

export const PHRASES_STORAGE_KEY = 'rueda2027_phrases_v1';

export const DEFAULT_PHRASES = [
  {
    id: 'p-01',
    category: 'Refrán Mexicano',
    text: 'CAMARÓN QUE SE DUERME SE LO LLEVA LA CORRIENTE',
  },
  {
    id: 'p-02',
    category: 'Refrán Mexicano',
    text: 'AL QUE MADRUGA DIOS LO AYUDA',
  },
  {
    id: 'p-03',
    category: 'Refrán Mexicano',
    text: 'BARRIGA LLENA CORAZÓN CONTENTO',
  },
  {
    id: 'p-04',
    category: 'Refrán Mexicano',
    text: 'DE TAL PALO TAL ASTILLA',
  },
  {
    id: 'p-05',
    category: 'Cultura General',
    text: 'LA PIRÁMIDE DE CHICHÉN ITZÁ',
  },
  {
    id: 'p-06',
    category: 'Cultura General',
    text: 'LAS MARIPOSAS MONARCA DE MICHOACÁN',
  },
  {
    id: 'p-07',
    category: 'Cultura General',
    text: 'EL MARIACHI PATRIMONIO DE LA HUMANIDAD',
  },
  {
    id: 'p-08',
    category: 'Cultura General',
    text: 'EL ÁGUILA DEVORANDO UNA SERPIENTE',
  },
  {
    id: 'p-09',
    category: 'Cine',
    text: 'RECUÉRDAME DE LA PELÍCULA COCO',
  },
  {
    id: 'p-10',
    category: 'Cine',
    text: 'QUE LA FUERZA TE ACOMPAÑE',
  },
  {
    id: 'p-11',
    category: 'Cine',
    text: 'HAKUNA MATATA SIN PREOCUPARSE',
  },
  {
    id: 'p-12',
    category: 'Cine',
    text: 'HASTA EL INFINITO Y MÁS ALLÁ',
  },
  {
    id: 'p-13',
    category: 'Familia',
    text: 'DOMINGOS DE CARNE ASADA EN FAMILIA',
  },
  {
    id: 'p-14',
    category: 'Familia',
    text: 'NOCHE DE JUEGOS Y RISAS EN CASA',
  },
  {
    id: 'p-15',
    category: 'Familia',
    text: 'ABRAZOS QUE LLENAN EL CORAZÓN',
  },
];

function createPhraseId() {
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function sanitizePhraseItem(item) {
  const category = String(item?.category || 'General')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 40);
  const text = String(item?.text || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase()
    .slice(0, 68);

  if (!text) return null;

  return {
    id: item?.id ? String(item.id) : createPhraseId(),
    category: category || 'General',
    text,
  };
}

export function loadPhrases() {
  try {
    const raw = localStorage.getItem(PHRASES_STORAGE_KEY);
    if (!raw) {
      savePhrases(DEFAULT_PHRASES);
      return DEFAULT_PHRASES.map((p) => ({ ...p }));
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      savePhrases(DEFAULT_PHRASES);
      return DEFAULT_PHRASES.map((p) => ({ ...p }));
    }
    const cleaned = parsed.map(sanitizePhraseItem).filter(Boolean);
    if (cleaned.length === 0) {
      savePhrases(DEFAULT_PHRASES);
      return DEFAULT_PHRASES.map((p) => ({ ...p }));
    }
    return cleaned;
  } catch {
    return DEFAULT_PHRASES.map((p) => ({ ...p }));
  }
}

export function savePhrases(phrases) {
  const cleaned = phrases.map(sanitizePhraseItem).filter(Boolean);
  const list = cleaned.length > 0 ? cleaned : DEFAULT_PHRASES.map((p) => ({ ...p }));
  try {
    localStorage.setItem(PHRASES_STORAGE_KEY, JSON.stringify(list));
  } catch (err) {
    console.warn('No se pudo guardar el banco de frases:', err);
  }
  return list;
}

export function addPhrase(phrases, { category, text }) {
  const item = sanitizePhraseItem({ id: createPhraseId(), category, text });
  if (!item) return { phrases, added: null };
  const next = [...phrases, item];
  savePhrases(next);
  return { phrases: next, added: item };
}

export function updatePhrase(phrases, id, { category, text }) {
  const updatedItem = sanitizePhraseItem({ id, category, text });
  if (!updatedItem) return phrases;
  const next = phrases.map((p) => (p.id === id ? updatedItem : p));
  return savePhrases(next);
}

export function deletePhrase(phrases, id) {
  if (phrases.length <= 1) return phrases;
  const next = phrases.filter((p) => p.id !== id);
  return savePhrases(next);
}

export function resetDefaultPhrases() {
  const copy = DEFAULT_PHRASES.map((p) => ({ ...p }));
  return savePhrases(copy);
}

export function exportPhrasesToJson(phrases) {
  return JSON.stringify(
    {
      app: 'La Rueda de la Suerte: Edición Familia 2027',
      version: 1,
      exportedAt: new Date().toISOString(),
      phrases: phrases.map(({ category, text }) => ({ category, text })),
    },
    null,
    2
  );
}

export function parseImportedPhrases(jsonString) {
  const parsed = JSON.parse(jsonString);
  const rawList = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.phrases)
      ? parsed.phrases
      : null;

  if (!rawList) {
    throw new Error('El JSON debe contener un arreglo de frases o la propiedad "phrases".');
  }

  const valid = rawList
    .map((entry) =>
      sanitizePhraseItem({
        id: createPhraseId(),
        category: entry?.category || entry?.categoria || 'General',
        text: entry?.text || entry?.frase || entry?.phrase || '',
      })
    )
    .filter(Boolean);

  if (valid.length === 0) {
    throw new Error('No se encontraron frases válidas en el archivo JSON.');
  }

  return valid;
}
