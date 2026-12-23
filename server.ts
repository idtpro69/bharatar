import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '8mb' }));

const hasGeminiKey = () =>
  typeof process.env.GEMINI_API_KEY === 'string' &&
  process.env.GEMINI_API_KEY.trim().length > 0 &&
  process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY';

const hasBhashiniKey = () =>
  typeof process.env.BHASHINI_API_KEY === 'string' &&
  process.env.BHASHINI_API_KEY.trim().length > 0 &&
  typeof process.env.BHASHINI_USER_ID === 'string' &&
  process.env.BHASHINI_USER_ID.trim().length > 0;

const getTripoApiKey = (): string =>
  (process.env.TRIPO_API_KEY || process.env.VITE_TRIPO_API_KEY || '').trim();

const hasTripoKey = () => getTripoApiKey().length > 0;

const TRIPO_API_BASE = (process.env.TRIPO_API_BASE || 'https://openapi.tripo3d.ai/v3').replace(/\/+$/, '');
const TRIPO_MODEL_VERSION = 'v3.1-20260211';

function isAllowedTripoAssetUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host.endsWith('tripo3d.ai') ||
      host.endsWith('tripo3d.com') ||
      host.includes('tripo-data') ||
      host.endsWith('cloudfront.net') ||
      host.endsWith('amazonaws.com') ||
      host.endsWith('aliyuncs.com') ||
      host.endsWith('r2.cloudflarestorage.com') ||
      host.endsWith('googleusercontent.com')
    );
  } catch {
    return false;
  }
}

function formatTripoError(httpStatus: number, json: Record<string, unknown>, fallback: string): string {
  const code = json.code !== undefined && json.code !== 0 ? ` (code ${String(json.code)})` : '';
  const msg =
    (typeof json.message === 'string' && json.message) ||
    (typeof json.error_message === 'string' && json.error_message) ||
    (typeof json.error === 'string' && json.error) ||
    fallback;
  return `Tripo API HTTP ${httpStatus}${code}: ${msg}`;
}

async function uploadImageBufferToTripoV3(
  bytes: Buffer,
  mimeType: string,
  apiKey: string,
): Promise<{ ok: true; fileToken: string } | { ok: false; status: number; error: string }> {
  const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
  const formData = new FormData();
  formData.append(
    'file',
    new Blob([new Uint8Array(bytes)], { type: mimeType || 'image/jpeg' }),
    `monument.${ext}`,
  );

  const uploadRes = await fetch(`${TRIPO_API_BASE}/files`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: formData,
  });

  const uploadJson = (await uploadRes.json().catch(() => ({}))) as {
    code?: number;
    data?: { file_token?: string; image_token?: string };
    message?: string;
    error_message?: string;
  };

  const fileToken = uploadJson.data?.file_token || uploadJson.data?.image_token;
  if (!uploadRes.ok || (uploadJson.code && uploadJson.code !== 0) || !fileToken) {
    return {
      ok: false,
      status: uploadRes.status >= 400 ? uploadRes.status : 502,
      error: formatTripoError(uploadRes.status, uploadJson, 'Failed to upload monument image to Tripo v3 /files.'),
    };
  }
  return { ok: true, fileToken };
}

// Strict 1-to-1 monument-to-unique-3D-model map (never reuse meshes)
const STRICT_UNIQUE_MODEL_OWNERS: Record<string, string> = {
  'hampi-stone-chariot': 'hampi-chariot',
  'taj-mahal': 'taj-mahal',
  'sanchi-stupa': 'sanchi-stupa',
  'brihadeeswarar-temple': 'dravidian-temple',
  'raigad-fort': 'hill-fort',
};

// Shared standard Gemini client (v1)
const getGeminiClient = () =>
  new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

// Dedicated v1beta audio client for gemini-3.8-flash-lite-tts
const getAudioGeminiClient = () =>
  new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

const translationCache = new Map<string, Record<string, string>>();
const monumentTranslationCache = new Map<string, Record<string, unknown>>();
const MAX_CACHE_ENTRIES = 800;

const KNOWN_INDIAN_SCHEDULED = new Set([
  'as', 'bn', 'brx', 'doi', 'gu', 'hi', 'kn', 'ks', 'kok', 'mai',
  'ml', 'mni', 'mr', 'ne', 'or', 'pa', 'sa', 'sat', 'sd', 'ta', 'te', 'ur',
]);

const KNOWN_SLUGS = [
  'hampi-stone-chariot',
  'taj-mahal',
  'sanchi-stupa',
  'brihadeeswarar-temple',
  'konark-sun-temple',
  'raigad-fort',
  'ellora-kailasa-temple',
  'rani-ki-vav',
  'dholavira',
  'sarnath-dhamek-stupa',
  'moidams-charaideo',
  'red-fort-delhi',
  'khajuraho-kandariya',
  'mysore-palace',
  'cst-mumbai',
  'golden-temple-amritsar',
  'basilica-bom-jesus',
  'ajanta-caves',
  'chand-baori-stepwell',
  'capitol-complex-chandigarh',
  'nalanda-mahavihara',
  'hawa-mahal-jaipur',
  'custom',
];

const MONUMENT_SCHEMA = {
  type: 'object',
  properties: {
    matchedSlug: {
      type: 'string',
      enum: KNOWN_SLUGS,
      description: 'Exact matching monument slug from the BharatAR registry, or "custom". Never guess a close substitute.',
    },
    name: { type: 'string' },
    era: { type: 'string' },
    location: { type: 'string' },
    architecturalStyle: { type: 'string' },
    confidenceScore: { type: 'number' },
    conservationRiskLevel: {
      type: 'string',
      enum: ['Low', 'Moderate', 'High', 'Critical'],
      description: 'Visual conservation risk assessment based on visible weathering, cracks, vegetation, or erosion.',
    },
    historySummary: { type: 'string' },
    intangibleHeritage: { type: 'string' },
    damageAndConservation: { type: 'string' },
    architecturalParts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          box2d: {
            type: 'array',
            items: { type: 'number' },
            description: 'Normalized 2D bounding box [ymin, xmin, ymax, xmax] in 0 to 1000 coordinates locating this visible feature in the photo.',
          },
          isDamagedOrRestorable: {
            type: 'boolean',
            description: 'True if this visible architectural feature shows weathering, missing elements, or benefits from restoration highlight.',
          },
        },
        required: ['title', 'description', 'box2d', 'isDamagedOrRestorable'],
      },
    },
  },
  required: [
    'matchedSlug',
    'name',
    'era',
    'location',
    'architecturalStyle',
    'confidenceScore',
    'conservationRiskLevel',
    'historySummary',
    'intangibleHeritage',
    'damageAndConservation',
    'architecturalParts',
  ],
};

function sanitizeLangMeta(body: { language?: string; bcp47?: string; languageName?: string }) {
  const code =
    typeof body.language === 'string' && /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(body.language)
      ? body.language
      : 'en';
  const bcp47 =
    typeof body.bcp47 === 'string' && /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(body.bcp47)
      ? body.bcp47
      : code;
  const languageName =
    typeof body.languageName === 'string' && body.languageName.trim().length > 0
      ? body.languageName.trim().slice(0, 60)
      : code;
  return { code, bcp47, languageName };
}

function setBoundedCache<T>(map: Map<string, T>, key: string, value: T) {
  if (map.size >= MAX_CACHE_ENTRIES) {
    const oldest = map.keys().next().value;
    if (oldest) map.delete(oldest);
  }
  map.set(key, value);
}

/**
 * Optional BHASHINI ULCA / Pipeline TTS specialist adapter for the 22 Scheduled Indian Languages.
 * Returns null when not configured or if BHASHINI cannot serve the requested language.
 */
async function tryBhashiniTTS(text: string, langCode: string): Promise<string | null> {
  if (!hasBhashiniKey()) return null;
  const base = langCode.split('-')[0].toLowerCase();
  if (!KNOWN_INDIAN_SCHEDULED.has(base)) return null;

  try {
    const configRes = await fetch(
      'https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          userID: process.env.BHASHINI_USER_ID!,
          ulcaApiKey: process.env.BHASHINI_API_KEY!,
        },
        body: JSON.stringify({
          pipelineTasks: [
            {
              taskType: 'tts',
              config: { language: { sourceLanguage: base } },
            },
          ],
          pipelineRequestConfig: { pipelineId: '64392f96daac500b55c543cd' },
        }),
      },
    );
    if (!configRes.ok) return null;
    const cfg = (await configRes.json()) as {
      pipelineInferenceAPIEndPoint?: {
        callbackUrl?: string;
        inferenceApiKey?: { name?: string; value?: string };
      };
      pipelineResponseConfig?: Array<{
        config?: Array<{ serviceId?: string }>;
      }>;
    };
    const endpoint = cfg.pipelineInferenceAPIEndPoint?.callbackUrl;
    const keyName = cfg.pipelineInferenceAPIEndPoint?.inferenceApiKey?.name;
    const keyVal = cfg.pipelineInferenceAPIEndPoint?.inferenceApiKey?.value;
    const serviceId = cfg.pipelineResponseConfig?.[0]?.config?.[0]?.serviceId;
    if (!endpoint || !keyName || !keyVal || !serviceId) return null;

    const inferRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [keyName]: keyVal,
      },
      body: JSON.stringify({
        pipelineTasks: [
          {
            taskType: 'tts',
            config: {
              language: { sourceLanguage: base },
              serviceId,
              gender: 'female',
            },
          },
        ],
        inputData: { input: [{ source: text }] },
      }),
    });
    if (!inferRes.ok) return null;
    const inferJson = (await inferRes.json()) as {
      pipelineResponse?: Array<{ audio?: Array<{ audioContent?: string }> }>;
    };
    return inferJson.pipelineResponse?.[0]?.audio?.[0]?.audioContent ?? null;
  } catch {
    return null;
  }
}

app.get('/api/status', (_req: Request, res: Response) => {
  res.json({
    visionConfigured: hasGeminiKey(),
    bhashiniConfigured: hasBhashiniKey(),
    tripoConfigured: hasTripoKey(),
    model: 'gemini-helium',
    translationModel: 'gemini-3.5-flash-lite',
    ttsModel: 'gemini-3.8-flash-lite-tts',
    registryCount: KNOWN_SLUGS.length - 1,
  });
});

app.post('/api/translate', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      language?: string;
      bcp47?: string;
      languageName?: string;
      items?: Record<string, string>;
    };
    const { code, bcp47, languageName } = sanitizeLangMeta(body);
    const items = body.items && typeof body.items === 'object' ? body.items : null;

    if (!items || Object.keys(items).length === 0) {
      res.status(400).json({ error: 'Missing translation items.' });
      return;
    }

    if (code === 'en' || code === 'en-IN' || code === 'en-US' || code === 'en-GB') {
      res.json({ language: code, translations: items, cached: true });
      return;
    }

    const keys = Object.keys(items).slice(0, 120);
    const cacheKey = `${bcp47}:${JSON.stringify(keys.map((k) => [k, String(items[k] ?? '').slice(0, 80)]))}`;
    const cached = translationCache.get(cacheKey);
    if (cached) {
      res.json({ language: code, translations: cached, cached: true });
      return;
    }

    if (!hasGeminiKey()) {
      res.status(503).json({ error: 'Translation service is not configured.', code: 'KEY_UNAVAILABLE' });
      return;
    }

    const filtered: Record<string, string> = {};
    for (const k of keys) {
      filtered[k] = String(items[k] ?? '').slice(0, 1800);
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      system_instruction:
        'You are an expert multilingual cultural heritage translator for India. Translate every string value in the JSON object naturally and accurately into the target language and script while preserving every key identically. Transliterate monument/city names into the target script when natural (Devanagari, Kannada, Tamil, Telugu, Malayalam, Bengali, Gurmukhi, Gujarati, Odia, Urdu/Nastaliq, Arabic, Japanese, Korean, Chinese, Cyrillic, etc.). Preserve ₹ currency symbols, numbers, URLs, and acronyms (UNESCO, ASI, AMASR, RPwD, DPDP). Return strictly valid JSON with identical keys.',
      input: `Target language: ${languageName} (BCP-47: ${bcp47})\n\nJSON:\n${JSON.stringify(filtered)}`,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Translation returned an empty response.' });
      return;
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const normalized: Record<string, string> = {};
    for (const k of keys) {
      const val = parsed[k];
      normalized[k] = typeof val === 'string' && val.trim().length > 0 ? val : filtered[k];
    }

    setBoundedCache(translationCache, cacheKey, normalized);
    res.json({ language: code, translations: normalized, cached: false });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Translation error.';
    console.error('[api/translate]', message);
    res.status(500).json({ error: message });
  }
});

app.post('/api/translate-monument', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      slug?: string;
      language?: string;
      bcp47?: string;
      languageName?: string;
      monument?: Record<string, unknown>;
    };
    const { code, bcp47, languageName } = sanitizeLangMeta(body);
    const slug = typeof body.slug === 'string' ? body.slug.slice(0, 140) : 'custom';
    const monument = body.monument && typeof body.monument === 'object' ? body.monument : null;

    if (!monument) {
      res.status(400).json({ error: 'Missing monument payload.' });
      return;
    }

    if (code === 'en' || code === 'en-IN' || code === 'en-US' || code === 'en-GB') {
      res.json({ language: code, slug, translation: monument, cached: true });
      return;
    }

    const cacheKey = `${slug}::${bcp47}`;
    const cached = monumentTranslationCache.get(cacheKey);
    if (cached) {
      res.json({ language: code, slug, translation: cached, cached: true });
      return;
    }

    if (!hasGeminiKey()) {
      res.status(503).json({ error: 'Translation service is not configured.', code: 'KEY_UNAVAILABLE' });
      return;
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      system_instruction:
        'You are a scholarly heritage translator. Translate every human-readable text field in the monument JSON object (including name, era, location, architecturalStyle, historySummary, intangibleHeritage, damageAndConservation, freeEntryRules, timings, closedOn, bestSeason, accessibilityNotes, etiquetteAndRules, and every item inside architecturalParts) into the requested language and script. Keep the JSON structure and keys identical. Keep ₹ symbols, numbers, and UNESCO/ASI/AMASR intact.',
      input: `Target language: ${languageName} (BCP-47: ${bcp47})\n\nMonument JSON:\n${JSON.stringify(monument)}`,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Monument translation returned empty output.' });
      return;
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    setBoundedCache(monumentTranslationCache, cacheKey, parsed);
    res.json({ language: code, slug, translation: parsed, cached: false });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Monument translation failed.';
    console.error('[api/translate-monument]', message);
    res.status(500).json({ error: message });
  }
});

app.post('/api/tts', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      text?: string;
      language?: string;
      bcp47?: string;
      languageName?: string;
      preferBhashini?: boolean;
    };
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 1800) : '';
    const { code, bcp47, languageName } = sanitizeLangMeta(body);

    if (!text) {
      res.status(400).json({ error: 'Missing narration text.' });
      return;
    }

    // Tier 2 Specialist check when explicitly preferred and configured for Indian scheduled languages
    if (body.preferBhashini && hasBhashiniKey()) {
      const bhashiniAudio = await tryBhashiniTTS(text, code);
      if (bhashiniAudio) {
        res.json({
          audioBase64: bhashiniAudio,
          mimeType: 'audio/wav',
          language: code,
          engine: 'bhashini',
        });
        return;
      }
    }

    // Tier 1 Primary: Gemini 3.8 Flash Lite TTS (130+ languages via v1beta)
    if (hasGeminiKey()) {
      const audioAi = getAudioGeminiClient();
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style: `Warm, clear, respectful museum audio docent speaking naturally in ${languageName}. Calm pacing and authentic pronunciation.`,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: bcp47,
              voice: 'Kore',
            },
          ],
        },
        store: false,
      });

      const audio = (interaction as { output_audio?: { data?: string; mime_type?: string } }).output_audio;
      if (audio?.data) {
        res.json({
          audioBase64: audio.data,
          mimeType: audio.mime_type || 'audio/wav',
          language: code,
          engine: 'studio-ai',
        });
        return;
      }
    }

    // Tier 2 Fallback for Indian scheduled languages if Gemini key missing
    if (hasBhashiniKey()) {
      const bhashiniAudio = await tryBhashiniTTS(text, code);
      if (bhashiniAudio) {
        res.json({
          audioBase64: bhashiniAudio,
          mimeType: 'audio/wav',
          language: code,
          engine: 'bhashini',
        });
        return;
      }
    }

    res.status(503).json({
      error: 'Cloud TTS is unavailable; falling back to device voice.',
      code: 'KEY_UNAVAILABLE',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Speech synthesis error.';
    console.error('[api/tts]', message);
    res.status(500).json({ error: message });
  }
});

app.post('/api/translate-history', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      historyText?: string;
      intangibleHeritage?: string;
      damageAndConservation?: string;
      targetLanguage?: string;
      bcp47?: string;
    };
    const historyText = typeof body.historyText === 'string' ? body.historyText.trim() : '';
    const intangibleHeritage =
      typeof body.intangibleHeritage === 'string' ? body.intangibleHeritage.trim() : '';
    const damageAndConservation =
      typeof body.damageAndConservation === 'string' ? body.damageAndConservation.trim() : '';
    const targetLanguage =
      typeof body.targetLanguage === 'string' && body.targetLanguage.trim().length > 0
        ? body.targetLanguage.trim().slice(0, 80)
        : '';

    if (!targetLanguage) {
      res.status(400).json({ error: 'Missing targetLanguage for history translation.' });
      return;
    }
    if (!historyText && !intangibleHeritage && !damageAndConservation) {
      res.status(400).json({ error: 'Missing history text to translate.' });
      return;
    }

    if (!hasGeminiKey()) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not configured on the server. Add it in AI Studio Secrets.',
        code: 'KEY_UNAVAILABLE',
      });
      return;
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      system_instruction:
        'You are a scholarly Indian cultural heritage translator. Translate the provided fields accurately and naturally into the requested target language and native script. Return strictly valid JSON with exact keys: "historyText", "intangibleHeritage", "damageAndConservation". Preserve UNESCO, ASI, AMASR, numbers, and dates.',
      input: [
        `Target Language: ${targetLanguage}${body.bcp47 ? ` (BCP-47: ${body.bcp47})` : ''}`,
        '',
        JSON.stringify({
          historyText,
          intangibleHeritage,
          damageAndConservation,
        }),
      ].join('\n'),
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(500).json({ error: 'Gemini returned an empty translation response.' });
      return;
    }

    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      res.status(500).json({ error: 'Could not parse JSON from Gemini translation response.' });
      return;
    }

    const parsed = JSON.parse(jsonMatch[0]) as {
      historyText?: unknown;
      intangibleHeritage?: unknown;
      damageAndConservation?: unknown;
    };

    res.json({
      historyText:
        typeof parsed.historyText === 'string' && parsed.historyText.trim().length > 0
          ? parsed.historyText
          : historyText,
      intangibleHeritage:
        typeof parsed.intangibleHeritage === 'string' && parsed.intangibleHeritage.trim().length > 0
          ? parsed.intangibleHeritage
          : intangibleHeritage,
      damageAndConservation:
        typeof parsed.damageAndConservation === 'string' &&
        parsed.damageAndConservation.trim().length > 0
          ? parsed.damageAndConservation
          : damageAndConservation,
      targetLanguage,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err || 'History translation failed.');
    console.error('[api/translate-history]', message);
    res.status(500).json({ error: message });
  }
});

async function handleScanMonument(req: Request, res: Response) {
  try {
    const body = req.body as {
      imageBase64?: string;
      mimeType?: string;
      language?: string;
      bcp47?: string;
      languageName?: string;
    };
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';
    const dataPrefixMatch = imageBase64.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/i);
    const detectedMime = dataPrefixMatch?.[1]?.toLowerCase();
    const rawMime =
      typeof body.mimeType === 'string' && body.mimeType
        ? body.mimeType.toLowerCase()
        : detectedMime || 'image/jpeg';
    const mimeType = ['image/jpeg', 'image/png', 'image/webp'].includes(rawMime)
      ? rawMime
      : 'image/jpeg';
    const { bcp47, languageName } = sanitizeLangMeta(body);

    if (!imageBase64) {
      res.status(400).json({ error: 'Missing image frame data for analysis.' });
      return;
    }

    if (!hasGeminiKey()) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not configured on the server. Add it in AI Studio Secrets.',
        code: 'KEY_UNAVAILABLE',
      });
      return;
    }

    const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/i, '').trim();
    if (cleanBase64.length < 100) {
      res.status(400).json({ error: 'Captured image frame is empty or corrupted.' });
      return;
    }

    const ai = getGeminiClient();
    const promptText = [
      'Carefully examine the actual photograph and identify the EXACT monument, temple, fort, palace, mosque, church, stupa, tomb, statue, or historic building visible.',
      'Use Google Search grounding to verify the exact monument name, construction date, dynasty/architect, location, historical facts, and current conservation status.',
      `Write EVERY descriptive field (name, era, location, architecturalStyle, historySummary, intangibleHeritage, damageAndConservation, and all architecturalParts titles and descriptions) in ${languageName} (BCP-47: ${bcp47}).`,
      `Set matchedSlug ONLY if the monument is an EXACT match to one of these IDs: ${KNOWN_SLUGS.filter((s) => s !== 'custom').join(', ')}. Otherwise ALWAYS set matchedSlug to "custom". NEVER guess or default to Hampi or any preset monument.`,
      'Respond with ONE raw JSON object containing keys: matchedSlug (string), name (string), era (string), location (string), architecturalStyle (string), confidenceScore (number 0-100), conservationRiskLevel ("Low" | "Moderate" | "High" | "Critical"), historySummary (string), intangibleHeritage (string), damageAndConservation (string), architecturalParts (array of 3-5 objects with title, description, box2d [ymin,xmin,ymax,xmax] 0-1000, isDamagedOrRestorable boolean).',
    ].join(' ');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are the chief architectural historian and conservation specialist for BharatAR. Identify the EXACT monument visible in the image accurately—never hallucinate or default to Hampi or any preset monument. Output strictly valid JSON only.',
      tools: [{ type: 'google_search' }],
      input: [
        {
          type: 'image',
          mime_type: mimeType,
          data: cleanBase64,
        },
        {
          type: 'text',
          text: promptText,
        },
      ],
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(500).json({ error: 'Vision AI returned an empty response. Please retry with a clearer photo.' });
      return;
    }

    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      res.status(500).json({
        error: `Vision AI response could not be parsed as JSON: ${rawText.slice(0, 160)}`,
      });
      return;
    }
    const parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;

    if (!parsed.name || typeof parsed.name !== 'string' || !parsed.name.trim()) {
      res.status(500).json({ error: 'Vision AI did not return a monument name. Please try a clearer photo.' });
      return;
    }

    // Extract Google Search grounding url_citation sources
    const seenUrls = new Set<string>();
    const sources: Array<{ url: string; title?: string }> = [];
    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url && !seenUrls.has(ann.url)) {
                seenUrls.add(ann.url);
                sources.push({ url: ann.url, title: ann.title });
              }
            }
          }
        }
      }
    }

    const matchedSlug = KNOWN_SLUGS.includes(String(parsed.matchedSlug))
      ? String(parsed.matchedSlug)
      : 'custom';
    // STRICT 1-TO-1: only assign a preset model if explicitly owned by this exact slug!
    const matchedPresetId = STRICT_UNIQUE_MODEL_OWNERS[matchedSlug] ?? 'custom';
    const arRenderStrategy = matchedPresetId !== 'custom' ? 'glb_verified' : 'smart_ar_overlay';
    const allowedRisks = ['Low', 'Moderate', 'High', 'Critical'];
    const conservationRiskLevel = allowedRisks.includes(String(parsed.conservationRiskLevel))
      ? String(parsed.conservationRiskLevel)
      : 'Moderate';

    res.json({
      source: 'gemini-vision',
      analysis: {
        ...parsed,
        matchedSlug,
        matchedPresetId,
        arRenderStrategy,
        conservationRiskLevel,
        confidenceScore: Math.max(0, Math.min(100, Math.round(Number(parsed.confidenceScore) || 75))),
        architecturalParts: Array.isArray(parsed.architecturalParts)
          ? parsed.architecturalParts.slice(0, 5)
          : [],
        sources: sources.slice(0, 6),
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err || 'Unexpected vision analysis error.');
    console.error('[api/scan-monument]', message);
    res.status(500).json({ error: message });
  }
}

app.post('/api/scan-monument', handleScanMonument);
app.post('/api/analyze', handleScanMonument);

/* -------------------------------------------------------------------------- */
/* Server-Side Image-to-3D Reconstruction Proxy (Tripo3D OpenAPI v3)          */
/* -------------------------------------------------------------------------- */

async function handleTripoGenerate(req: Request, res: Response) {
  try {
    const apiKey = getTripoApiKey();
    if (!apiKey) {
      res.status(503).json({
        code: 'KEY_UNAVAILABLE',
        error:
          'Tripo3D API key is not set on the server. Add TRIPO_API_KEY in AI Studio Secrets, or test a local .glb file from Settings.',
      });
      return;
    }

    const body = req.body as {
      imageBase64?: string;
      imageUrl?: string;
      slug?: string;
    };

    const rawInput = (body.imageBase64 || body.imageUrl || '').trim();
    if (!rawInput) {
      res.status(400).json({
        error: 'No monument photo available for 3D reconstruction. Capture a camera frame or upload an image first.',
      });
      return;
    }

    let taskBody: Record<string, unknown>;

    if (/^https?:\/\//i.test(rawInput)) {
      // Explorer Archive monuments store public https:// URLs.
      // Fetch server-side with browser-like User-Agent and upload to Tripo v3 /files
      // so hotlink-protected CDNs (like Wikimedia) never block Tripo's servers.
      try {
        const imgRes = await fetch(rawInput, {
          headers: {
            'User-Agent': 'BharatAR/1.0 (https://bharatar.example; heritage-ar)',
            Accept: 'image/*',
          },
        });
        if (!imgRes.ok) {
          throw new Error(`Archive image fetch returned HTTP ${imgRes.status}`);
        }
        const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
        const arrayBuf = await imgRes.arrayBuffer();
        const bytes = Buffer.from(arrayBuf);
        if (bytes.length < 100) {
          throw new Error('Downloaded archive image was empty.');
        }
        const uploaded = await uploadImageBufferToTripoV3(bytes, contentType, apiKey);
        if (!uploaded.ok) {
          res.status(uploaded.status).json({ error: uploaded.error });
          return;
        }
        taskBody = {
          model: TRIPO_MODEL_VERSION,
          file_token: uploaded.fileToken,
        };
      } catch {
        // Fallback to passing public URL directly to Tripo v3 if server fetch fails
        taskBody = {
          model: TRIPO_MODEL_VERSION,
          url: rawInput,
        };
      }
    } else if (rawInput.startsWith('data:image/') || rawInput.length >= 100) {
      const mimeMatch = rawInput.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/i);
      const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
      const cleanBase64 = rawInput.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
      const imgBytes = Buffer.from(cleanBase64, 'base64');

      if (imgBytes.length < 100) {
        res.status(400).json({
          error: 'Captured monument image is corrupted or empty. Please recapture or upload a clearer JPEG/PNG photo.',
        });
        return;
      }

      const uploaded = await uploadImageBufferToTripoV3(imgBytes, mimeType, apiKey);
      if (!uploaded.ok) {
        res.status(uploaded.status).json({ error: uploaded.error });
        return;
      }
      taskBody = {
        model: TRIPO_MODEL_VERSION,
        file_token: uploaded.fileToken,
      };
    } else {
      res.status(400).json({
        error: 'Unsupported image input for 3D reconstruction. Capture a camera photo or upload a JPEG/PNG image.',
      });
      return;
    }

    const taskRes = await fetch(`${TRIPO_API_BASE}/generation/image-to-model`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(taskBody),
    });

    const taskJson = (await taskRes.json().catch(() => ({}))) as {
      code?: number;
      data?: { task_id?: string };
      message?: string;
      error_message?: string;
    };

    const taskId = taskJson.data?.task_id;
    if (!taskRes.ok || (taskJson.code && taskJson.code !== 0) || !taskId) {
      res.status(taskRes.status >= 400 ? taskRes.status : 502).json({
        error: formatTripoError(taskRes.status, taskJson, 'Tripo v3 failed to create image-to-model task.'),
        code: taskJson.code,
      });
      return;
    }

    res.json({ provider: 'tripo', taskId, model: TRIPO_MODEL_VERSION });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected 3D generation error.';
    console.error('[api/tripo/generate]', message);
    res.status(500).json({ error: `Server proxy error: ${message}` });
  }
}

async function handleTripoTaskStatus(req: Request, res: Response) {
  try {
    const apiKey = getTripoApiKey();
    if (!apiKey) {
      res.status(503).json({
        status: 'failed',
        progress: 0,
        error: 'Tripo3D API key is not configured on the server (TRIPO_API_KEY).',
      });
      return;
    }

    const taskId = String(req.params.taskId || '').trim();
    if (!taskId || !/^[a-zA-Z0-9_-]+$/.test(taskId)) {
      res.status(400).json({ status: 'failed', progress: 0, error: 'Invalid Tripo task ID.' });
      return;
    }

    const r = await fetch(`${TRIPO_API_BASE}/tasks/${encodeURIComponent(taskId)}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    const json = (await r.json().catch(() => ({}))) as {
      code?: number;
      data?: {
        status?: string;
        progress?: number;
        error_code?: string | number;
        error_message?: string;
        files_expired?: boolean;
        output?: {
          model_url?: string;
          pbr_model?: string;
          model?: string;
          rendered_image_url?: string;
        };
      };
      message?: string;
    };

    if (!r.ok || (json.code && json.code !== 0) || !json.data) {
      res.status(r.status >= 400 ? r.status : 502).json({
        status: 'failed',
        progress: 0,
        error: formatTripoError(r.status, json, 'Failed to poll Tripo v3 task status.'),
      });
      return;
    }

    const st = (json.data.status || '').toLowerCase();
    const status =
      st === 'success'
        ? 'succeeded'
        : st === 'failed' || st === 'cancelled' || st === 'banned' || st === 'expired' || st === 'unknown'
        ? 'failed'
        : st === 'queued'
        ? 'pending'
        : 'processing';

    const rawModelUrl =
      json.data.output?.model_url ||
      json.data.output?.pbr_model ||
      json.data.output?.model;

    const proxiedModelUrl =
      rawModelUrl && isAllowedTripoAssetUrl(rawModelUrl)
        ? `/api/tripo/model?url=${encodeURIComponent(rawModelUrl)}`
        : rawModelUrl;

    const errDetail =
      status === 'failed'
        ? json.data.error_message ||
          (json.data.error_code
            ? `Tripo task ${st} (code ${String(json.data.error_code)})`
            : `Tripo task ended with status "${st}".`)
        : json.data.files_expired
        ? 'Generated 3D asset has expired (7-day Tripo retention window).'
        : undefined;

    res.json({
      status,
      rawStatus: st,
      progress:
        typeof json.data.progress === 'number'
          ? Math.max(0, Math.min(100, json.data.progress))
          : status === 'succeeded'
          ? 100
          : status === 'pending'
          ? 5
          : 15,
      modelUrl: status === 'succeeded' ? proxiedModelUrl : undefined,
      error: errDetail,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Status check failed.';
    console.error('[api/tripo/tasks]', message);
    res.status(500).json({ status: 'failed', progress: 0, error: message });
  }
}

app.post('/api/tripo/generate', handleTripoGenerate);
app.post('/api/generate-3d', handleTripoGenerate);

app.get('/api/tripo/tasks/:taskId', handleTripoTaskStatus);
app.get('/api/generate-3d/tripo/:taskId', handleTripoTaskStatus);

// Same-origin CORS-free .glb streaming proxy for Tripo CDN assets
app.get('/api/tripo/model', async (req: Request, res: Response) => {
  try {
    const targetUrl = String(req.query.url || '').trim();
    if (!targetUrl || !isAllowedTripoAssetUrl(targetUrl)) {
      res.status(400).json({ error: 'Invalid or disallowed 3D model URL.' });
      return;
    }

    const upstream = await fetch(targetUrl);
    if (!upstream.ok) {
      res.status(upstream.status).json({
        error: `Failed to fetch generated .glb from Tripo CDN (HTTP ${upstream.status}).`,
      });
      return;
    }

    const contentType = upstream.headers.get('content-type') || 'model/gltf-binary';
    const arrayBuf = await upstream.arrayBuffer();
    res.setHeader('Content-Type', contentType.includes('octet-stream') ? 'model/gltf-binary' : contentType);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(Buffer.from(arrayBuf));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to proxy .glb binary.';
    console.error('[api/tripo/model]', message);
    res.status(502).json({ error: message });
  }
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BharatAR server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
