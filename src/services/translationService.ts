import { getLanguageInfo } from '../data/languages';
import type {
  IndiaMonument,
  MonumentAnalysis,
  MonumentTranslationPayload,
} from '../types/heritage';

export interface TranslatedMonumentCard {
  name: string;
  stateOrUT: string;
  historySummary: string;
  timings: string;
}

const IDB_NAME = 'bharatar_i18n_cache_v1';
const IDB_VERSION = 1;
const STORE_KV = 'kv_translations';
const STORE_MONUMENTS = 'monument_translations';
const STORE_UI = 'ui_dictionaries';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openCacheDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_KV)) db.createObjectStore(STORE_KV);
        if (!db.objectStoreNames.contains(STORE_MONUMENTS)) db.createObjectStore(STORE_MONUMENTS);
        if (!db.objectStoreNames.contains(STORE_UI)) db.createObjectStore(STORE_UI);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function idbGet<T>(storeName: string, key: string): Promise<T | null> {
  const db = await openCacheDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet<T>(storeName: string, key: string, value: T): Promise<void> {
  const db = await openCacheDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearTranslationCaches(): Promise<void> {
  memoryUIDicts.clear();
  memoryCardMap.clear();
  const db = await openCacheDB();
  if (!db) return;
  for (const storeName of [STORE_KV, STORE_MONUMENTS, STORE_UI]) {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).clear();
    } catch {
      // ignore
    }
  }
}

const memoryUIDicts = new Map<string, Record<string, string>>();
const memoryCardMap = new Map<string, Record<string, TranslatedMonumentCard>>();

/**
 * Dynamically translate a complete UI string dictionary for any of the 125+ languages
 * that do not have a pre-bundled static locale dictionary, cached in IndexedDB.
 */
export async function translateUIDictionary(
  baseEnglish: Record<string, string>,
  langCode: string,
): Promise<Record<string, string>> {
  const lang = getLanguageInfo(langCode);
  if (lang.code === 'en' || lang.code === 'en-IN' || lang.code === 'en-US' || lang.code === 'en-GB') {
    return baseEnglish;
  }

  const mem = memoryUIDicts.get(lang.bcp47);
  if (mem) return { ...baseEnglish, ...mem };

  const stored = await idbGet<Record<string, string>>(STORE_UI, lang.bcp47);
  if (stored && Object.keys(stored).length >= Object.keys(baseEnglish).length * 0.8) {
    memoryUIDicts.set(lang.bcp47, stored);
    return { ...baseEnglish, ...stored };
  }

  const entries = Object.entries(baseEnglish);
  const chunkSize = 40;
  const merged: Record<string, string> = {};

  for (let i = 0; i < entries.length; i += chunkSize) {
    const chunkObj = Object.fromEntries(entries.slice(i, i + chunkSize));
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language: lang.code,
          bcp47: lang.bcp47,
          languageName: lang.name,
          items: chunkObj,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { translations?: Record<string, string> };
        if (data.translations) {
          Object.assign(merged, data.translations);
        }
      }
    } catch {
      // keep English fallback for failed chunk
    }
  }

  if (Object.keys(merged).length > 0) {
    memoryUIDicts.set(lang.bcp47, merged);
    void idbSet(STORE_UI, lang.bcp47, merged);
  }
  return { ...baseEnglish, ...merged };
}

export async function translateItemsBatch(
  items: Record<string, string>,
  langCode: string,
): Promise<Record<string, string>> {
  const lang = getLanguageInfo(langCode);
  if (lang.code === 'en' || lang.code === 'en-IN' || lang.code === 'en-US' || lang.code === 'en-GB') {
    return items;
  }

  const cachedBucket = (await idbGet<Record<string, string>>(STORE_KV, lang.bcp47)) ?? {};
  const missing: Record<string, string> = {};
  const result: Record<string, string> = {};

  for (const [k, v] of Object.entries(items)) {
    const sig = `${k}::${v.slice(0, 50)}`;
    if (cachedBucket[sig]) {
      result[k] = cachedBucket[sig];
    } else {
      missing[k] = v;
      result[k] = v;
    }
  }

  if (Object.keys(missing).length === 0) return result;

  try {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        language: lang.code,
        bcp47: lang.bcp47,
        languageName: lang.name,
        items: missing,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { translations?: Record<string, string> };
      if (data.translations) {
        for (const [k, v] of Object.entries(missing)) {
          const translated = data.translations[k];
          if (typeof translated === 'string' && translated.trim().length > 0) {
            result[k] = translated;
            cachedBucket[`${k}::${v.slice(0, 50)}`] = translated;
          }
        }
        void idbSet(STORE_KV, lang.bcp47, cachedBucket);
      }
    }
  } catch {
    // fallback gracefully
  }
  return result;
}

export async function translateMonumentCards(
  monuments: IndiaMonument[],
  langCode: string,
): Promise<Record<string, TranslatedMonumentCard>> {
  const lang = getLanguageInfo(langCode);
  if (
    monuments.length === 0 ||
    lang.code === 'en' ||
    lang.code === 'en-IN' ||
    lang.code === 'en-US' ||
    lang.code === 'en-GB'
  ) {
    return {};
  }

  const mem = memoryCardMap.get(lang.bcp47);
  if (mem && monuments.every((m) => Boolean(mem[m.slug]))) {
    return mem;
  }

  const out: Record<string, TranslatedMonumentCard> = { ...(mem ?? {}) };
  const chunkSize = 8;

  for (let i = 0; i < monuments.length; i += chunkSize) {
    const chunk = monuments.slice(i, i + chunkSize);
    const items: Record<string, string> = {};
    for (const m of chunk) {
      items[`${m.slug}.name`] = m.name;
      items[`${m.slug}.state`] = m.stateOrUT;
      items[`${m.slug}.history`] = m.historySummary;
      items[`${m.slug}.timings`] = m.visitorNorms.timings;
    }
    const tx = await translateItemsBatch(items, lang.code);
    for (const m of chunk) {
      out[m.slug] = {
        name: tx[`${m.slug}.name`] || m.name,
        stateOrUT: tx[`${m.slug}.state`] || m.stateOrUT,
        historySummary: tx[`${m.slug}.history`] || m.historySummary,
        timings: tx[`${m.slug}.timings`] || m.visitorNorms.timings,
      };
    }
  }

  memoryCardMap.set(lang.bcp47, out);
  return out;
}

/**
 * Full monument + visitor norms + hotspot translation via /api/translate-monument
 * checking pre-populated monument.translations[lang] first, then IndexedDB cache.
 */
export async function translateMonumentFull(
  analysis: MonumentAnalysis,
  monument: IndiaMonument | undefined,
  langCode: string,
): Promise<MonumentTranslationPayload> {
  const lang = getLanguageInfo(langCode);

  const fallbackPayload: MonumentTranslationPayload = {
    name: analysis.name,
    era: analysis.era,
    location: analysis.location,
    architecturalStyle: analysis.architecturalStyle,
    historySummary: analysis.historySummary,
    intangibleHeritage: analysis.intangibleHeritage,
    damageAndConservation: analysis.damageAndConservation,
    freeEntryRules: monument?.visitorNorms.freeEntryRules,
    timings: monument?.visitorNorms.timings,
    closedOn: monument?.visitorNorms.closedOn,
    bestSeason: monument?.visitorNorms.bestSeason,
    accessibilityNotes: monument?.visitorNorms.accessibilityNotes,
    etiquetteAndRules: monument?.visitorNorms.etiquetteAndRules,
    architecturalParts: analysis.architecturalParts,
  };

  if (lang.code === 'en' || lang.code === 'en-IN' || lang.code === 'en-US' || lang.code === 'en-GB') {
    return fallbackPayload;
  }

  // 1. Check monument JSONB embedded translations
  const embedded = monument?.translations?.[lang.code] || monument?.translations?.[lang.bcp47];
  if (embedded?.historySummary) {
    return { ...fallbackPayload, ...embedded };
  }

  // 2. Check IndexedDB cache (include normalized name so dynamic AI monuments never collide)
  const nameKey = analysis.name.toLowerCase().replace(/\s+/g, '_').slice(0, 40);
  const cacheKey = `${analysis.matchedSlug}::${nameKey}::${lang.bcp47}`;
  const cached = await idbGet<MonumentTranslationPayload>(STORE_MONUMENTS, cacheKey);
  if (cached?.historySummary) {
    return { ...fallbackPayload, ...cached };
  }

  // 3. Request server-side Gemini translation & persist to IndexedDB
  try {
    const res = await fetch('/api/translate-monument', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slug: `${analysis.matchedSlug}::${nameKey}`,
        language: lang.code,
        bcp47: lang.bcp47,
        languageName: lang.name,
        monument: fallbackPayload,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { translation?: Partial<MonumentTranslationPayload> };
      if (data.translation?.historySummary) {
        const merged: MonumentTranslationPayload = {
          ...fallbackPayload,
          ...data.translation,
          architecturalParts: Array.isArray(data.translation.architecturalParts)
            ? data.translation.architecturalParts
            : fallbackPayload.architecturalParts,
        };
        void idbSet(STORE_MONUMENTS, cacheKey, merged);
        return merged;
      }
    }
  } catch {
    // graceful fallback
  }

  return fallbackPayload;
}

export interface TranslatedHistoryResult {
  historyText: string;
  intangibleHeritage: string;
  damageAndConservation: string;
  targetLanguage: string;
}

/**
 * Direct server-side history translation via POST /api/translate-history.
 * Never swallows errors — throws the exact error message for visible UI display.
 */
export async function translateHistorySection(params: {
  historyText: string;
  intangibleHeritage: string;
  damageAndConservation: string;
  targetLanguage: string;
}): Promise<TranslatedHistoryResult> {
  const lang = getLanguageInfo(params.targetLanguage);
  const res = await fetch('/api/translate-history', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      historyText: params.historyText,
      intangibleHeritage: params.intangibleHeritage,
      damageAndConservation: params.damageAndConservation,
      targetLanguage: lang.name,
      bcp47: lang.bcp47,
    }),
  });

  if (!res.ok) {
    let errMsg = `Translation failed (HTTP ${res.status}).`;
    try {
      const payload = (await res.json()) as { error?: string };
      if (payload.error) errMsg = payload.error;
    } catch {
      // keep HTTP error message
    }
    throw new Error(errMsg);
  }

  const data = (await res.json()) as Partial<TranslatedHistoryResult>;
  if (!data || (!data.historyText && !data.intangibleHeritage && !data.damageAndConservation)) {
    throw new Error('Translation service returned empty text.');
  }

  return {
    historyText: data.historyText || params.historyText,
    intangibleHeritage: data.intangibleHeritage || params.intangibleHeritage,
    damageAndConservation: data.damageAndConservation || params.damageAndConservation,
    targetLanguage: data.targetLanguage || lang.name,
  };
}
