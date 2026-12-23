import { MONUMENT_BY_SLUG } from '../data/indiaMonuments';
import { getLanguageInfo } from '../data/languages';
import type {
  AnalysisMode,
  ARRenderStrategy,
  BoundingBox2D,
  ConservationRiskLevel,
  GroundingSource,
  IndiaMonument,
  LanguageCode,
  MonumentAnalysis,
  MonumentPresetId,
} from '../types/heritage';
import { getVerifiedUniquePreset } from './model3DPipeline';

export interface ServerVisionStatus {
  visionConfigured: boolean;
  bhashiniConfigured?: boolean;
  tripoConfigured?: boolean;
  model: string;
}

export async function fetchVisionStatus(): Promise<ServerVisionStatus> {
  try {
    const res = await fetch('/api/status');
    if (!res.ok) {
      return {
        visionConfigured: false,
        tripoConfigured: false,
        model: 'gemini-helium',
      };
    }
    return (await res.json()) as ServerVisionStatus;
  } catch {
    return {
      visionConfigured: false,
      tripoConfigured: false,
      model: 'gemini-helium',
    };
  }
}

/**
 * Checks whether a captured canvas has actual visual detail (not blank/all-black).
 */
function assertFrameNotBlank(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const sampleSize = 16;
  const stepX = Math.max(1, Math.floor(canvas.width / sampleSize));
  const stepY = Math.max(1, Math.floor(canvas.height / sampleSize));
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let totalLuminance = 0;
  let samples = 0;
  for (let y = 0; y < canvas.height; y += stepY) {
    for (let x = 0; x < canvas.width; x += stepX) {
      const idx = (y * canvas.width + x) * 4;
      totalLuminance += 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      samples += 1;
    }
  }
  const avgLum = samples > 0 ? totalLuminance / samples : 0;
  if (avgLum < 3) {
    throw new Error(
      'Captured camera frame is blank or completely dark. Ensure the camera lens is uncovered, wait a moment for focus, or use Take Photo / Upload Photo.',
    );
  }
}

export function compressVideoFrameToBase64(
  video: HTMLVideoElement,
  maxDimension = 1024,
  quality = 0.82,
): string {
  if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
    throw new Error(
      'Camera video stream is still initializing. Wait a second for the live preview to appear, or use Take Photo / Upload Photo.',
    );
  }
  const srcW = video.videoWidth;
  const srcH = video.videoHeight;
  const scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(srcW * scale));
  canvas.height = Math.max(1, Math.round(srcH * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Could not initialize camera capture buffer.');
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  assertFrameNotBlank(canvas, ctx);
  return canvas.toDataURL('image/jpeg', quality);
}

export async function compressImageFileToBase64(
  file: File,
  maxDimension = 1024,
  quality = 0.82,
): Promise<string> {
  // Fallback via Image + ObjectURL for older iOS Safari builds where createImageBitmap struggles with EXIF/HEIC
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Could not initialize image processing canvas.');

  let drawSource: CanvasImageSource;
  let width = 0;
  let height = 0;
  let cleanup: () => void = () => undefined;

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      drawSource = bitmap;
      width = bitmap.width;
      height = bitmap.height;
      cleanup = () => bitmap.close();
    } catch {
      const objUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Unsupported or corrupted image file. Try a JPEG or PNG photo.'));
        el.src = objUrl;
      });
      drawSource = img;
      width = img.naturalWidth || img.width;
      height = img.naturalHeight || img.height;
      cleanup = () => URL.revokeObjectURL(objUrl);
    }
  } else {
    const objUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unsupported or corrupted image file. Try a JPEG or PNG photo.'));
      el.src = objUrl;
    });
    drawSource = img;
    width = img.naturalWidth || img.width;
    height = img.naturalHeight || img.height;
    cleanup = () => URL.revokeObjectURL(objUrl);
  }

  try {
    if (!width || !height) {
      throw new Error('Selected image has zero dimensions. Please choose another photo.');
    }
    const scale = Math.min(1, maxDimension / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    ctx.drawImage(drawSource, 0, 0, canvas.width, canvas.height);
    assertFrameNotBlank(canvas, ctx);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    cleanup();
  }
}

const DEFAULT_SMART_BOXES: BoundingBox2D[] = [
  [180, 340, 440, 660],
  [440, 180, 740, 460],
  [440, 540, 740, 820],
  [680, 300, 890, 700],
];

function inferRiskLevel(monument: IndiaMonument): ConservationRiskLevel {
  if (monument.conservationRiskLevel) return monument.conservationRiskLevel;
  const text = monument.conservationStatus.toLowerCase();
  if (/critical|urgent|endangered|collapse/.test(text)) return 'Critical';
  if (/erosion|crack|salt|weather|fragile|threat|high|monsoon/.test(text)) return 'High';
  if (/well-preserved|stable|restored|active/.test(text)) return 'Low';
  return 'Moderate';
}

function makeDynamicSlug(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned ? `dynamic-${cleaned}` : `dynamic-${Date.now()}`;
}

export function buildAnalysisFromMonument(
  monument: IndiaMonument,
  capturedImageUrl?: string,
): MonumentAnalysis {
  const verifiedPreset = getVerifiedUniquePreset(monument.slug);
  const hasRealGlb = Boolean(monument.arAssets.glbModelUrl);
  const matchedPresetId: MonumentPresetId = verifiedPreset ?? 'custom';
  const arRenderStrategy: ARRenderStrategy =
    verifiedPreset || hasRealGlb ? 'glb_verified' : 'smart_ar_overlay';

  return {
    matchedSlug: monument.slug,
    matchedPresetId,
    arRenderStrategy,
    glbModelUrl: monument.arAssets.glbModelUrl,
    name: monument.name,
    era: `${monument.builtYear} · ${monument.dynastyOrPeriod}`,
    location: `${monument.district}, ${monument.stateOrUT}, India`,
    architecturalStyle: monument.architecturalStyle,
    confidenceScore: 98,
    conservationRiskLevel: inferRiskLevel(monument),
    historySummary: monument.historySummary,
    intangibleHeritage: monument.intangibleHeritage,
    damageAndConservation: monument.conservationStatus,
    architecturalParts:
      monument.arAssets.hotspots.length > 0
        ? monument.arAssets.hotspots.map((h, idx) => ({
            title: h.defaultTitle,
            description: h.defaultDescription,
            box2d: h.defaultBox2d ?? DEFAULT_SMART_BOXES[idx % DEFAULT_SMART_BOXES.length],
            isDamagedOrRestorable: h.isDamagedOrRestorable ?? idx === 1,
          }))
        : [
            {
              title: monument.architecturalStyle,
              description: monument.historySummary,
              box2d: DEFAULT_SMART_BOXES[0],
              isDamagedOrRestorable: false,
            },
            {
              title: 'Restorable Elevation',
              description: monument.conservationStatus,
              box2d: DEFAULT_SMART_BOXES[1],
              isDamagedOrRestorable: true,
            },
            {
              title: 'Visitor Accessibility',
              description: monument.visitorNorms.accessibilityNotes,
              box2d: DEFAULT_SMART_BOXES[2],
              isDamagedOrRestorable: false,
            },
          ],
    source: 'demo-archive',
    capturedImageUrl: capturedImageUrl || monument.previewImage,
  };
}

function sanitizeBox2d(raw: unknown, fallbackIdx: number): BoundingBox2D {
  if (Array.isArray(raw) && raw.length === 4 && raw.every((n) => typeof n === 'number' && Number.isFinite(n))) {
    const ymin = Math.max(40, Math.min(900, Math.round(raw[0])));
    const xmin = Math.max(40, Math.min(900, Math.round(raw[1])));
    const ymax = Math.max(ymin + 60, Math.min(960, Math.round(raw[2])));
    const xmax = Math.max(xmin + 60, Math.min(960, Math.round(raw[3])));
    return [ymin, xmin, ymax, xmax];
  }
  return DEFAULT_SMART_BOXES[fallbackIdx % DEFAULT_SMART_BOXES.length];
}

export async function analyzeMonumentImage(params: {
  imageBase64: string;
  language: LanguageCode;
  mode: AnalysisMode;
  preferredSlug?: string;
}): Promise<MonumentAnalysis> {
  const { imageBase64, language, mode, preferredSlug } = params;

  if (!imageBase64 || imageBase64.length < 100) {
    throw new Error('Captured image frame is empty. Please retry in clearer lighting or upload a photo.');
  }

  // Only serve an explicit archive entry when user specifically launched a demo record.
  // NEVER fall back to Hampi / INDIA_MONUMENTS[0].
  if (mode === 'demo') {
    if (preferredSlug && MONUMENT_BY_SLUG[preferredSlug]) {
      return buildAnalysisFromMonument(MONUMENT_BY_SLUG[preferredSlug], imageBase64);
    }
    throw new Error(
      'Demo Archive mode requires selecting a specific monument from the list. Switch to Live Vision AI in Settings to identify scanned photos.',
    );
  }

  const langInfo = getLanguageInfo(language);
  const response = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageBase64,
      mimeType: 'image/jpeg',
      language: langInfo.code,
      bcp47: langInfo.bcp47,
      languageName: langInfo.name,
    }),
  });

  if (!response.ok) {
    let payload: { error?: string; code?: string } = {};
    try {
      payload = (await response.json()) as { error?: string; code?: string };
    } catch {
      // ignore non-JSON error body
    }
    if (payload.code === 'KEY_UNAVAILABLE') {
      throw new Error(
        payload.error ||
          'Gemini Vision API key is not configured on the server. Add GEMINI_API_KEY in AI Studio Secrets.',
      );
    }
    throw new Error(
      payload.error ||
        `Vision AI analysis failed (HTTP ${response.status}). Check your connection and try again.`,
    );
  }

  const data = (await response.json()) as {
    source: 'gemini-vision';
    analysis: Partial<MonumentAnalysis> & {
      matchedSlug?: string;
      sources?: GroundingSource[];
    };
  };

  if (!data?.analysis || !data.analysis.name) {
    throw new Error(
      'Vision AI did not return a valid monument identification. Please frame the monument clearly and try again.',
    );
  }

  const rawSlug = data.analysis.matchedSlug;
  const matchedDbRecord =
    rawSlug && rawSlug !== 'custom' && MONUMENT_BY_SLUG[rawSlug]
      ? MONUMENT_BY_SLUG[rawSlug]
      : undefined;

  // Dynamic slug for any monument outside our local 22-entry registry so caches never collide
  const effectiveSlug = matchedDbRecord
    ? matchedDbRecord.slug
    : makeDynamicSlug(data.analysis.name);

  // STRICT 1-TO-1 ENFORCEMENT: never assign another monument's 3D model!
  const verifiedPreset = matchedDbRecord ? getVerifiedUniquePreset(matchedDbRecord.slug) : null;
  const hasRealGlb = Boolean(matchedDbRecord?.arAssets.glbModelUrl);
  const matchedPresetId: MonumentPresetId = verifiedPreset ?? 'custom';
  const arRenderStrategy: ARRenderStrategy =
    verifiedPreset || hasRealGlb ? 'glb_verified' : 'smart_ar_overlay';

  const validRisks: ConservationRiskLevel[] = ['Low', 'Moderate', 'High', 'Critical'];
  const riskRaw = String(data.analysis.conservationRiskLevel || '');
  const conservationRiskLevel: ConservationRiskLevel = validRisks.includes(riskRaw as ConservationRiskLevel)
    ? (riskRaw as ConservationRiskLevel)
    : matchedDbRecord
    ? inferRiskLevel(matchedDbRecord)
    : 'Moderate';

  const rawParts = Array.isArray(data.analysis.architecturalParts)
    ? data.analysis.architecturalParts
    : [];

  return {
    matchedSlug: effectiveSlug,
    matchedPresetId,
    arRenderStrategy,
    glbModelUrl: matchedDbRecord?.arAssets.glbModelUrl,
    name: data.analysis.name,
    era:
      data.analysis.era ||
      (matchedDbRecord ? `${matchedDbRecord.builtYear} · ${matchedDbRecord.dynastyOrPeriod}` : 'Historical Period'),
    location:
      data.analysis.location ||
      (matchedDbRecord ? `${matchedDbRecord.district}, ${matchedDbRecord.stateOrUT}, India` : ''),
    architecturalStyle:
      data.analysis.architecturalStyle || matchedDbRecord?.architecturalStyle || 'Architectural Heritage',
    confidenceScore: Math.max(0, Math.min(100, Math.round(Number(data.analysis.confidenceScore) || 75))),
    conservationRiskLevel,
    historySummary: data.analysis.historySummary || matchedDbRecord?.historySummary || '',
    intangibleHeritage: data.analysis.intangibleHeritage || matchedDbRecord?.intangibleHeritage || '',
    damageAndConservation: data.analysis.damageAndConservation || matchedDbRecord?.conservationStatus || '',
    architecturalParts: rawParts.slice(0, 5).map((part, idx) => ({
      title: part.title || `Feature 0${idx + 1}`,
      description: part.description || '',
      box2d: sanitizeBox2d(part.box2d, idx),
      isDamagedOrRestorable: Boolean(part.isDamagedOrRestorable),
    })),
    sources: Array.isArray(data.analysis.sources) ? data.analysis.sources : [],
    source: 'gemini-vision',
    capturedImageUrl: imageBase64,
  };
}
