export type LanguageCode = string;

export type VisitorProfileMode = 'indian' | 'international';

export type MonumentCategory =
  | 'temples'
  | 'forts'
  | 'palaces'
  | 'buddhist-jain'
  | 'rock-cut-caves'
  | 'tombs'
  | 'stepwells'
  | 'worship'
  | 'colonial-modernist'
  | 'archaeological';

export type ProtectionStatus =
  | 'UNESCO World Heritage'
  | 'ASI Centrally Protected'
  | 'State Protected'
  | 'INTACH / Local';

export type MonumentPresetId =
  | 'hampi-chariot'
  | 'taj-mahal'
  | 'sanchi-stupa'
  | 'dravidian-temple'
  | 'hill-fort'
  | 'custom';

export type ARViewMode = 'solid' | 'restored' | 'xray';

export type AnalysisMode = 'live' | 'demo';

export type FontSizeScale = 'sm' | 'md' | 'lg';

export type ScanStatus =
  | 'ready'
  | 'capturing'
  | 'analyzing'
  | 'tracking'
  | 'lost'
  | 'error';

export type SpeechSpeedRate = 0.75 | 1 | 1.25 | 1.5;

export type ARRenderStrategy =
  | 'glb_verified'
  | 'ai_3d_generated'
  | 'smart_ar_overlay';

export type Model3DProvider = 'auto' | 'tripo';

export type ConservationRiskLevel = 'Low' | 'Moderate' | 'High' | 'Critical';

/** Normalized 2D bounding box [ymin, xmin, ymax, xmax] in 0-1000 space */
export type BoundingBox2D = [number, number, number, number];

export interface ArchitecturalPart {
  title: string;
  description: string;
  box2d?: BoundingBox2D;
  isDamagedOrRestorable?: boolean;
}

export interface HotspotDefinition {
  id: string;
  position: [number, number, number];
  defaultTitle: string;
  defaultDescription: string;
  defaultBox2d?: BoundingBox2D;
  isDamagedOrRestorable?: boolean;
}

export interface VisitorNorms {
  entryFeeIndian: { cashless: string; cash: string };
  entryFeeForeign: { cashless: string; cash: string; usdRef: string };
  freeEntryRules: string;
  timings: string;
  closedOn: string;
  bestSeason: string;
  crowdLevel: 'Low' | 'Moderate' | 'High' | 'Very High';
  etiquetteAndRules: string;
  wheelchairAccessible: boolean;
  accessibilityNotes: string;
  officialTicketUrl: string;
}

export interface IndiaMonument {
  id: string;
  slug: string;
  name: string;
  alternateNames: string[];
  category: MonumentCategory;
  architecturalStyle: string;
  dynastyOrPeriod: string;
  builtYear: string;
  stateOrUT: string;
  district: string;
  coordinates: { lat: number; lng: number };
  nearestAirport: string;
  nearestRailway: string;
  protectionStatus: ProtectionStatus;
  unescoYear?: number;
  previewImage: string;
  historySummary: string;
  intangibleHeritage: string;
  conservationStatus: string;
  conservationRiskLevel?: ConservationRiskLevel;
  visitorNorms: VisitorNorms;
  translations?: Record<string, Partial<MonumentTranslationPayload>>;
  arAssets: {
    preset3DModelId: MonumentPresetId;
    arRenderStrategy?: ARRenderStrategy;
    glbModelUrl?: string;
    defaultScale: number;
    cameraDistance: number;
    targetY: number;
    hotspots: HotspotDefinition[];
  };
}

export interface MonumentTranslationPayload {
  name: string;
  era: string;
  location: string;
  architecturalStyle: string;
  historySummary: string;
  intangibleHeritage: string;
  damageAndConservation: string;
  freeEntryRules?: string;
  timings?: string;
  closedOn?: string;
  bestSeason?: string;
  accessibilityNotes?: string;
  etiquetteAndRules?: string;
  architecturalParts: ArchitecturalPart[];
}

export interface GroundingSource {
  url: string;
  title?: string;
}

export interface MonumentAnalysis {
  matchedSlug: string;
  matchedPresetId: MonumentPresetId;
  arRenderStrategy: ARRenderStrategy;
  glbModelUrl?: string;
  name: string;
  era: string;
  location: string;
  architecturalStyle: string;
  confidenceScore: number;
  conservationRiskLevel: ConservationRiskLevel;
  historySummary: string;
  intangibleHeritage: string;
  damageAndConservation: string;
  architecturalParts: ArchitecturalPart[];
  sources?: GroundingSource[];
  source: 'gemini-vision' | 'demo-archive';
  capturedImageUrl?: string;
}

export interface AppPreferences {
  visitorProfile: VisitorProfileMode;
  language: LanguageCode;
  analysisMode: AnalysisMode;
  model3DProvider: Model3DProvider;
  performanceMode: boolean;
  speechRate: SpeechSpeedRate;
  autoNarrate: boolean;
  onboardingSeen: boolean;
  privacyConsentAccepted: boolean;
  fontSize: FontSizeScale;
  highContrast: boolean;
  dyslexiaFont: boolean;
  reducedMotion: boolean;
}
