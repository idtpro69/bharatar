import { INDIA_MONUMENTS, MONUMENT_BY_SLUG } from '../data/indiaMonuments';
import { getLanguageInfo } from '../data/languages';
import type {
  AnalysisMode,
  ARRenderStrategy,
  BoundingBox2D,
  ConservationRiskLevel,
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

export function compressVideoFrameToBase64(
  video: HTMLVideoElement,
  maxDimension = 1024,
  quality = 0.78,
): string {
  const srcW = video.videoWidth || 640;
  const srcH = video.videoHeight || 480;
  const scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(srcW * scale));
  canvas.height = Math.max(1, Math.round(srcH * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize camera capture buffer.');
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

export async function compressImageFileToBase64(
  file: File,
  maxDimension = 1024,
  quality = 0.8,
): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('Could not process the selected image.');
  }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', quality);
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

  if (mode === 'demo') {
    const mon = (preferredSlug && MONUMENT_BY_SLUG[preferredSlug]) || INDIA_MONUMENTS[0];
    return buildAnalysisFromMonument(mon, imageBase64);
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
      // ignore
    }

    if (payload.code === 'KEY_UNAVAILABLE') {
      const mon = (preferredSlug && MONUMENT_BY_SLUG[preferredSlug]) || INDIA_MONUMENTS[0];
      return buildAnalysisFromMonument(mon, imageBase64);
    }
    throw new Error(
      payload.error || 'Vision analysis could not complete. Try again with clearer lighting.',
    );
  }

  const data = (await response.json()) as {
    source: 'gemini-vision';
    analysis: Partial<MonumentAnalysis> & { matchedSlug?: string };
  };

  const matchedSlug =
    data.analysis.matchedSlug && MONUMENT_BY_SLUG[data.analysis.matchedSlug]
      ? data.analysis.matchedSlug
      : 'custom';
  const matchedDbRecord = matchedSlug !== 'custom' ? MONUMENT_BY_SLUG[matchedSlug] : undefined;

  // STRICT 1-TO-1 ENFORCEMENT: never assign another monument's 3D model!
  const verifiedPreset = getVerifiedUniquePreset(matchedSlug);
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
    matchedSlug,
    matchedPresetId,
    arRenderStrategy,
    glbModelUrl: matchedDbRecord?.arAssets.glbModelUrl,
    name: data.analysis.name || matchedDbRecord?.name || 'Unidentified Heritage Structure',
    era: data.analysis.era || (matchedDbRecord ? `${matchedDbRecord.builtYear} · ${matchedDbRecord.dynastyOrPeriod}` : 'Historical Period'),
    location: data.analysis.location || (matchedDbRecord ? `${matchedDbRecord.district}, ${matchedDbRecord.stateOrUT}, India` : 'India'),
    architecturalStyle: data.analysis.architecturalStyle || matchedDbRecord?.architecturalStyle || 'Vernacular Heritage',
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
    source: 'gemini-vision',
    capturedImageUrl: imageBase64,
  };
}
