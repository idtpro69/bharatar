import { getLanguageInfo } from '../data/languages';
import type { SpeechSpeedRate } from '../types/heritage';

export type ActiveVoiceEngine = 'studio-ai' | 'bhashini' | 'device';

export interface SpeakOptions {
  cacheKey: string; // e.g. `${monumentSlug}|${section}|${bcp47}`
  text: string;
  language: string;
  rate: SpeechSpeedRate;
  preferBhashini?: boolean;
  onStart?: (engine: ActiveVoiceEngine) => void;
  onCaption?: (text: string) => void;
  onEnd?: () => void;
  onEngineNotice?: (notice: string) => void;
}

const AUDIO_DB_NAME = 'bharatar_audio_cache_v1';
const AUDIO_STORE = 'tts_wavs';

let audioDbPromise: Promise<IDBDatabase | null> | null = null;
let activeAudioEl: HTMLAudioElement | null = null;
let activeBlobUrl: string | null = null;
let captionInterval: number | null = null;
let playbackTicket = 0;
let lastOptions: SpeakOptions | null = null;

function openAudioDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (audioDbPromise) return audioDbPromise;

  audioDbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(AUDIO_DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(AUDIO_STORE)) {
          req.result.createObjectStore(AUDIO_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return audioDbPromise;
}

async function getCachedAudioBlob(
  key: string,
): Promise<{ blob: Blob; engine: ActiveVoiceEngine } | null> {
  const db = await openAudioDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(AUDIO_STORE, 'readonly');
      const req = tx.objectStore(AUDIO_STORE).get(key);
      req.onsuccess = () =>
        resolve((req.result as { blob: Blob; engine: ActiveVoiceEngine } | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function saveCachedAudioBlob(
  key: string,
  blob: Blob,
  engine: ActiveVoiceEngine,
): Promise<void> {
  const db = await openAudioDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(AUDIO_STORE, 'readwrite');
      tx.objectStore(AUDIO_STORE).put({ blob, engine }, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearAudioCache(): Promise<void> {
  const db = await openAudioDB();
  if (!db) return;
  try {
    const tx = db.transaction(AUDIO_STORE, 'readwrite');
    tx.objectStore(AUDIO_STORE).clear();
  } catch {
    // ignore
  }
}

function clearTimersAndBlob() {
  if (captionInterval !== null) {
    window.clearInterval(captionInterval);
    captionInterval = null;
  }
  if (activeBlobUrl) {
    URL.revokeObjectURL(activeBlobUrl);
    activeBlobUrl = null;
  }
}

function splitCaptionSentences(text: string): string[] {
  const parts = text
    .split(/(?<=[.!?।。！？؟])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [text];
}

export function stopVoice(): void {
  playbackTicket += 1;
  clearTimersAndBlob();
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function pauseVoice(): void {
  if (activeAudioEl && !activeAudioEl.paused) {
    activeAudioEl.pause();
    return;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.pause();
    } catch {
      // ignore
    }
  }
}

export function resumeVoice(): void {
  if (activeAudioEl && activeAudioEl.paused) {
    void activeAudioEl.play().catch(() => undefined);
    return;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.resume();
    } catch {
      // ignore
    }
  }
}

export function setVoiceSpeed(rate: SpeechSpeedRate): void {
  if (activeAudioEl) {
    activeAudioEl.playbackRate = rate;
  }
}

export async function replayVoice(): Promise<boolean> {
  if (!lastOptions) return false;
  return speakWithEngine(lastOptions);
}

function matchDeviceVoice(bcp47: string): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const exact = voices.find((v) => v.lang.toLowerCase() === bcp47.toLowerCase());
  if (exact) return exact;

  const base = bcp47.split('-')[0].toLowerCase();
  const byPrefix = voices.find((v) => v.lang.toLowerCase().startsWith(base));
  return byPrefix ?? null;
}

function speakViaDeviceFallback(options: SpeakOptions, ticket: number): boolean {
  if (ticket !== playbackTicket) return false;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options.onEngineNotice?.('Voice playback is not supported on this browser; captions remain active.');
    options.onEnd?.();
    return false;
  }

  const langInfo = getLanguageInfo(options.language);
  const voice = matchDeviceVoice(langInfo.bcp47);

  if (!voice) {
    options.onEngineNotice?.(
      `No local device voice pack found for ${langInfo.name}. Captions are displayed in full.`,
    );
  }

  const utterance = new SpeechSynthesisUtterance(options.text);
  utterance.lang = voice?.lang || langInfo.bcp47;
  if (voice) utterance.voice = voice;
  utterance.rate = options.rate;

  const chunks = splitCaptionSentences(options.text);
  utterance.onstart = () => {
    options.onStart?.('device');
    options.onCaption?.(chunks[0]);
  };
  utterance.onboundary = (event) => {
    if (typeof event.charIndex === 'number') {
      const slice = options.text.slice(
        Math.max(0, event.charIndex - 15),
        Math.min(options.text.length, event.charIndex + 125),
      );
      options.onCaption?.(slice.trim());
    }
  };
  utterance.onend = () => options.onEnd?.();
  utterance.onerror = () => options.onEnd?.();

  window.speechSynthesis.speak(utterance);
  return true;
}

function playBlob(
  blob: Blob,
  engine: ActiveVoiceEngine,
  options: SpeakOptions,
  ticket: number,
): Promise<boolean> {
  return new Promise((resolve) => {
    if (ticket !== playbackTicket) {
      resolve(false);
      return;
    }

    clearTimersAndBlob();
    const url = URL.createObjectURL(blob);
    activeBlobUrl = url;

    const audio = new Audio(url);
    audio.playbackRate = options.rate;
    activeAudioEl = audio;

    const chunks = splitCaptionSentences(options.text);
    const totalChars = Math.max(1, options.text.length);

    audio.onplay = () => {
      options.onStart?.(engine);
      options.onCaption?.(chunks[0]);
      captionInterval = window.setInterval(() => {
        if (!activeAudioEl || activeAudioEl.paused || !activeAudioEl.duration) return;
        const pct = activeAudioEl.currentTime / activeAudioEl.duration;
        const charTarget = pct * totalChars;
        let acc = 0;
        let selected = chunks[chunks.length - 1];
        for (const c of chunks) {
          acc += c.length + 1;
          if (charTarget <= acc) {
            selected = c;
            break;
          }
        }
        options.onCaption?.(selected);
      }, 260);
    };

    audio.onended = () => {
      clearTimersAndBlob();
      if (activeAudioEl === audio) activeAudioEl = null;
      options.onEnd?.();
    };

    audio.onerror = () => {
      clearTimersAndBlob();
      if (activeAudioEl === audio) activeAudioEl = null;
      resolve(speakViaDeviceFallback(options, ticket));
    };

    audio
      .play()
      .then(() => resolve(true))
      .catch(() => resolve(speakViaDeviceFallback(options, ticket)));
  });
}

/**
 * Unified 3-Tier Voice Engine:
 * Tier 1: Gemini 3.8 Flash Lite TTS (130+ languages, IndexedDB audio blob cached)
 * Tier 2: BHASHINI ULCA Pipeline TTS (22 Scheduled Indian Languages when configured server-side)
 * Tier 3: Device Web Speech API fallback (instant offline support)
 */
export async function speakWithEngine(options: SpeakOptions): Promise<boolean> {
  if (!options.text.trim()) return false;
  stopVoice();
  lastOptions = options;
  const ticket = playbackTicket;
  const langInfo = getLanguageInfo(options.language);

  // 1. Replay from IndexedDB audio blob cache when available
  const cached = await getCachedAudioBlob(options.cacheKey);
  if (ticket !== playbackTicket) return false;
  if (cached) {
    return playBlob(cached.blob, cached.engine, options, ticket);
  }

  // 2. Request Tier 1 (Gemini TTS) / Tier 2 (BHASHINI) from server proxy
  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: options.text,
        language: langInfo.code,
        bcp47: langInfo.bcp47,
        languageName: langInfo.name,
        preferBhashini: options.preferBhashini ?? false,
      }),
    });
    if (ticket !== playbackTicket) return false;

    if (res.ok) {
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        engine?: ActiveVoiceEngine;
      };
      if (data.audioBase64) {
        const binary = atob(data.audioBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
        const engine: ActiveVoiceEngine = data.engine || 'studio-ai';
        void saveCachedAudioBlob(options.cacheKey, blob, engine);
        return playBlob(blob, engine, options, ticket);
      }
    }
  } catch {
    // proceed directly to Tier 3
  }

  // 3. Tier 3: Instant browser Web Speech API fallback
  return speakViaDeviceFallback(options, ticket);
}
