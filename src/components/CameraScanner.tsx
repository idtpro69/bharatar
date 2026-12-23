import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Box,
  Camera,
  ChevronDown,
  ChevronUp,
  Compass,
  ExternalLink,
  Gauge,
  HelpCircle,
  Layers,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Settings,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { MONUMENT_BY_SLUG } from '../data/indiaMonuments';
import { getLanguageInfo } from '../data/languages';
import { getCoreStrings } from '../i18n/translations';
import {
  cacheGenerated3DModel,
  getCached3DModel,
  pollImageTo3DTask,
  probeLocalVerifiedGlb,
  startImageTo3DGeneration,
} from '../services/model3DPipeline';
import {
  translateHistorySection,
  translateMonumentFull,
  type TranslatedHistoryResult,
  type TranslatedMonumentCard,
} from '../services/translationService';
import {
  analyzeMonumentImage,
  buildAnalysisFromMonument,
  compressImageFileToBase64,
  compressVideoFrameToBase64,
} from '../services/visionAI';
import {
  type ActiveVoiceEngine,
  pauseVoice,
  replayVoice,
  resumeVoice,
  setVoiceSpeed,
  speakWithEngine,
  stopVoice,
} from '../services/voiceEngine';
import type {
  AppPreferences,
  ARRenderStrategy,
  ARViewMode,
  IndiaMonument,
  MonumentAnalysis,
  MonumentTranslationPayload,
  ScanStatus,
  SpeechSpeedRate,
} from '../types/heritage';
import { type ActiveHotspot, type ARModelLoadedInfo, ARScene } from './ARScene';
import { LanguageSwitcher } from './LanguageSwitcher';
import { SmartAROverlay, type SmartOverlayPin } from './SmartAROverlay';
import { VoiceGuidePlayer, type VoicePlaybackState } from './VoiceGuidePlayer';

interface CameraScannerProps {
  preferences: AppPreferences;
  stringsOverride: Record<string, string>;
  initialMonument?: IndiaMonument | null;
  localGlbPreview?: { url: string; fileName: string } | null;
  translatedCards: Record<string, TranslatedMonumentCard>;
  onUpdatePreferences: (patch: Partial<AppPreferences>) => void;
  onOpenSettings: () => void;
  onOpenHelpline: () => void;
  onFpsReport: (fps: number) => void;
  onClearLocalGlb?: () => void;
  onExit: () => void;
}

type DrawerTab = 'history' | 'traditions' | 'conservation' | 'architecture' | 'norms';

const DEMO_PRESET_SLUGS = [
  'hampi-stone-chariot',
  'taj-mahal',
  'sanchi-stupa',
  'brihadeeswarar-temple',
  'raigad-fort',
];

const DEMO_PRESETS: IndiaMonument[] = DEMO_PRESET_SLUGS
  .map((slug) => MONUMENT_BY_SLUG[slug])
  .filter((m): m is IndiaMonument => Boolean(m));

function buildLocalGlbAnalysis(preview: { url: string; fileName: string }): MonumentAnalysis {
  const cleanTitle = preview.fileName.replace(/\.(glb|gltf)$/i, '').replace(/[_-]+/g, ' ').trim();
  return {
    matchedSlug: 'local-glb-preview',
    matchedPresetId: 'custom',
    arRenderStrategy: 'glb_verified',
    glbModelUrl: preview.url,
    name: cleanTitle || 'Local 3D Scan (.glb)',
    era: 'Custom DCC / Photogrammetry Import',
    location: 'Local Device Preview',
    architecturalStyle: 'Blender / Polycam / Meshroom Export',
    confidenceScore: 100,
    conservationRiskLevel: 'Low',
    historySummary:
      'Viewing your local .glb 3D heritage scan directly in WebAR with Draco decompression, ACES lighting, and contact shadows.',
    intangibleHeritage:
      'Use drag/pinch to inspect carvings, proportions, and surface texture before publishing to /models/{slug}.glb.',
    damageAndConservation:
      'Local preview stays entirely on your device and is never uploaded to external servers.',
    architecturalParts: [
      {
        title: 'Mesh Geometry Check',
        description: 'Inspect vertex density, normals, and silhouette from every angle.',
      },
      {
        title: 'PBR Lighting Response',
        description: 'Confirm stone roughness and tone under natural studio environment lighting.',
      },
    ],
    source: 'demo-archive',
    capturedImageUrl: '',
  };
}

export function CameraScanner({
  preferences,
  stringsOverride,
  initialMonument,
  localGlbPreview,
  translatedCards,
  onUpdatePreferences,
  onOpenSettings,
  onOpenHelpline,
  onFpsReport,
  onClearLocalGlb,
  onExit,
}: CameraScannerProps) {
  const strings = { ...getCoreStrings(preferences.language), ...stringsOverride };
  const langInfo = getLanguageInfo(preferences.language);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCamInputRef = useRef<HTMLInputElement | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const cachedBlobUrlRef = useRef<string | null>(null);
  const prevBaseAnalysisRef = useRef<MonumentAnalysis | null>(null);
  const pendingAutoNarrateRef = useRef(false);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [scanStatus, setScanStatus] = useState<ScanStatus>('ready');
  const [scanError, setScanError] = useState<string | null>(null);

  const [baseAnalysis, setBaseAnalysis] = useState<MonumentAnalysis | null>(
    localGlbPreview
      ? buildLocalGlbAnalysis(localGlbPreview)
      : initialMonument
      ? buildAnalysisFromMonument(initialMonument)
      : null,
  );
  const [localizedPayload, setLocalizedPayload] = useState<MonumentTranslationPayload | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translatedHistory, setTranslatedHistory] = useState<TranslatedHistoryResult | null>(null);
  const [isTranslatingHistory, setIsTranslatingHistory] = useState(false);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const baseLanguageRef = useRef<string>('en');

  const [isDemoBackdrop, setIsDemoBackdrop] = useState<boolean>(
    Boolean(initialMonument || localGlbPreview),
  );
  const [arSessionId, setArSessionId] = useState(0);

  const [viewMode, setViewMode] = useState<ARViewMode>('solid');
  const [opacity, setOpacity] = useState(0.92);
  const [restorationBlend, setRestorationBlend] = useState(40);
  const [gyroEnabled, setGyroEnabled] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [fps, setFps] = useState(60);
  const [modelInfo, setModelInfo] = useState<ARModelLoadedInfo | null>(null);

  const [resolvedStrategy, setResolvedStrategy] = useState<ARRenderStrategy>(
    localGlbPreview
      ? 'glb_verified'
      : initialMonument
      ? buildAnalysisFromMonument(initialMonument).arRenderStrategy
      : 'smart_ar_overlay',
  );
  const [resolvedGlbUrl, setResolvedGlbUrl] = useState<string | undefined>(
    localGlbPreview?.url ?? initialMonument?.arAssets.glbModelUrl,
  );

  const [isGenerating3D, setIsGenerating3D] = useState(false);
  const [genProgress, setGenProgress] = useState(0);
  const [genNotice, setGenNotice] = useState<string | null>(null);

  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('history');
  const [selectedHotspot, setSelectedHotspot] = useState<ActiveHotspot | null>(null);
  const [selectedSmartPin, setSelectedSmartPin] = useState<SmartOverlayPin | null>(null);

  const [playbackState, setPlaybackState] = useState<VoicePlaybackState>('idle');
  const [voiceEngine, setVoiceEngine] = useState<ActiveVoiceEngine | null>(null);
  const [captionText, setCaptionText] = useState('');
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  const playbackStateRef = useRef(playbackState);
  playbackStateRef.current = playbackState;

  const statusLabel: Record<ScanStatus, string> = {
    ready: strings.statusReady,
    capturing: strings.statusCapturing,
    analyzing: strings.statusAnalyzing,
    tracking: strings.statusTracking,
    lost: strings.statusLost,
    error: strings.statusError,
  };

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopCameraStream();
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        const hint = !window.isSecureContext
          ? 'Live camera requires HTTPS on mobile browsers. Use "Take Photo" or "Upload Photo" below.'
          : 'Live camera is unavailable in this browser. Use "Take Photo" or "Upload Photo" below.';
        setCameraError(hint);
        return;
      }

      const constraintCandidates: MediaStreamConstraints[] = [
        {
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        },
        {
          video: { facingMode: { ideal: mode } },
          audio: false,
        },
        { video: true, audio: false },
      ];

      let stream: MediaStream | null = null;
      let lastError: unknown = null;

      for (const constraints of constraintCandidates) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          break;
        } catch (err) {
          lastError = err;
          const name = err instanceof DOMException ? err.name : '';
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
            break;
          }
        }
      }

      if (!stream) {
        const errName = lastError instanceof DOMException ? lastError.name : '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          setCameraError(
            'Camera permission was denied. Enable camera access in browser settings, or tap "Take Photo" / "Upload Photo" below.',
          );
        } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          setCameraError(
            'No camera was detected on this device. Tap "Take Photo" or "Upload Photo" to scan a monument.',
          );
        } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
          setCameraError(
            'Camera is already in use by another app or tab. Close it and retry, or tap "Take Photo" / "Upload Photo".',
          );
        } else {
          const detail = lastError instanceof Error ? lastError.message : String(lastError || '');
          setCameraError(
            `Unable to start live camera${detail ? ` (${detail})` : ''}. Tap "Take Photo" or "Upload Photo" below.`,
          );
        }
        return;
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.setAttribute('playsinline', 'true');
        video.setAttribute('webkit-playsinline', 'true');
        video.muted = true;
        video.srcObject = stream;
        if (video.readyState < 1) {
          await new Promise<void>((resolve) => {
            const done = () => {
              video.removeEventListener('loadedmetadata', done);
              video.removeEventListener('error', done);
              window.clearTimeout(timer);
              resolve();
            };
            const timer = window.setTimeout(done, 2500);
            video.addEventListener('loadedmetadata', done, { once: true });
            video.addEventListener('error', done, { once: true });
          });
        }
        await video.play().catch((playErr: unknown) => {
          const msg = playErr instanceof Error ? playErr.message : '';
          setCameraError(
            `Tap the screen or use "Take Photo" if live preview is paused by your browser${msg ? ` (${msg})` : ''}.`,
          );
        });
      }
      setCameraActive(true);
    },
    [stopCameraStream],
  );

  const stopPolling3D = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  // Strict cleanup on unmount
  useEffect(() => {
    return () => {
      stopPolling3D();
      stopVoice();
      stopCameraStream();
      if (cachedBlobUrlRef.current) {
        URL.revokeObjectURL(cachedBlobUrlRef.current);
        cachedBlobUrlRef.current = null;
      }
    };
  }, [stopCameraStream, stopPolling3D]);

  // React to newly imported local .GLB file from Settings
  useEffect(() => {
    if (!localGlbPreview) return;
    stopPolling3D();
    setBaseAnalysis(buildLocalGlbAnalysis(localGlbPreview));
    setResolvedStrategy('glb_verified');
    setResolvedGlbUrl(localGlbPreview.url);
    setIsDemoBackdrop(true);
    setScanStatus('tracking');
    setModelInfo(null);
    setGenNotice(null);
    setArSessionId((n) => n + 1);
  }, [localGlbPreview, stopPolling3D]);

  useEffect(() => {
    if (!initialMonument && !localGlbPreview && !isDemoBackdrop) {
      void startCamera(facingMode);
    } else if (initialMonument || localGlbPreview) {
      setScanStatus('tracking');
    }
  }, [initialMonument, localGlbPreview, isDemoBackdrop, facingMode, startCamera]);

  // Auto-probe `/models/{slug}.glb` and IndexedDB cached AI-generated `.glb`
  useEffect(() => {
    if (!baseAnalysis || localGlbPreview) return;
    if (baseAnalysis.matchedSlug === 'local-glb-preview') return;

    let cancelled = false;
    setResolvedStrategy(baseAnalysis.arRenderStrategy);
    setResolvedGlbUrl(baseAnalysis.glbModelUrl);
    setModelInfo(null);
    setGenNotice(null);

    const slug = baseAnalysis.matchedSlug;
    if (!slug || slug === 'custom') return;

    void (async () => {
      const localVerified = await probeLocalVerifiedGlb(slug);
      if (cancelled) return;
      if (localVerified) {
        setResolvedGlbUrl(localVerified);
        setResolvedStrategy('glb_verified');
        return;
      }

      const cached = await getCached3DModel(slug);
      if (cancelled) {
        if (cached?.isBlob) URL.revokeObjectURL(cached.url);
        return;
      }
      if (cached) {
        if (cachedBlobUrlRef.current) URL.revokeObjectURL(cachedBlobUrlRef.current);
        cachedBlobUrlRef.current = cached.isBlob ? cached.url : null;
        setResolvedGlbUrl(cached.url);
        setResolvedStrategy('ai_3d_generated');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [baseAnalysis, localGlbPreview]);

  const handleStopVoice = useCallback(() => {
    stopVoice();
    setPlaybackState('idle');
    setCaptionText('');
    setVoiceNotice(null);
  }, []);

  const speakTextSection = useCallback(
    async (section: string, slug: string, text: string, targetLang?: string) => {
      const activeLang = targetLang || preferences.language;
      const info = getLanguageInfo(activeLang);
      setVoiceNotice(null);
      setPlaybackState('loading');
      setCaptionText(strings.preparingVoice);

      const started = await speakWithEngine({
        cacheKey: `${slug}|${section}|${info.bcp47}`,
        text,
        language: activeLang,
        rate: preferences.speechRate,
        preferBhashini: Boolean(info.isScheduledIndian),
        onStart: (eng) => {
          setVoiceEngine(eng);
          setPlaybackState('playing');
        },
        onCaption: (slice) => setCaptionText(slice),
        onEngineNotice: (note) => setVoiceNotice(note),
        onEnd: () => {
          setPlaybackState('idle');
          setCaptionText('');
        },
      });
      if (!started) setPlaybackState('idle');
    },
    [preferences.language, preferences.speechRate, strings.preparingVoice],
  );

  const buildFullNarrationText = useCallback(
    (payload: MonumentTranslationPayload) =>
      `${payload.name}. ${payload.era}. ${payload.location}. ${payload.historySummary} ${payload.intangibleHeritage} ${payload.damageAndConservation}`,
    [],
  );

  // Auto-translate monument + norms + hotspots whenever baseAnalysis or language changes
  useEffect(() => {
    if (!baseAnalysis) {
      prevBaseAnalysisRef.current = null;
      setLocalizedPayload(null);
      return;
    }

    const monumentChanged = prevBaseAnalysisRef.current !== baseAnalysis;
    prevBaseAnalysisRef.current = baseAnalysis;
    if (monumentChanged) {
      setLocalizedPayload(null);
    }

    let cancelled = false;
    const wasSpeaking =
      playbackStateRef.current === 'playing' || playbackStateRef.current === 'loading';
    const shouldAutoNarrate = pendingAutoNarrateRef.current;
    pendingAutoNarrateRef.current = false;
    const matched = baseAnalysis.matchedSlug ? MONUMENT_BY_SLUG[baseAnalysis.matchedSlug] : undefined;

    // Immediately stop old language audio on language switch
    if (wasSpeaking) {
      stopVoice();
      setCaptionText(strings.translatingLabel);
    }

    setIsTranslating(true);
    void translateMonumentFull(baseAnalysis, matched, preferences.language).then((payload) => {
      if (cancelled) return;
      setLocalizedPayload(payload);
      setIsTranslating(false);

      if (wasSpeaking || shouldAutoNarrate) {
        void speakTextSection(
          'full',
          baseAnalysis.matchedSlug,
          buildFullNarrationText(payload),
          preferences.language,
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    baseAnalysis,
    preferences.language,
    buildFullNarrationText,
    speakTextSection,
    strings.translatingLabel,
  ]);

  const handleFpsUpdate = useCallback(
    (nextFps: number) => {
      setFps(nextFps);
      onFpsReport(nextFps);
    },
    [onFpsReport],
  );

  // Reactive History translation strictly via POST /api/translate-history
  useEffect(() => {
    if (!baseAnalysis?.name) {
      setTranslatedHistory(null);
      setIsTranslatingHistory(false);
      setTranslationError(null);
      return;
    }

    const baseLang = baseLanguageRef.current;
    const targetInfo = getLanguageInfo(preferences.language);
    const isEnglishTarget =
      targetInfo.code === 'en' ||
      targetInfo.code === 'en-IN' ||
      targetInfo.code === 'en-US' ||
      targetInfo.code === 'en-GB';
    const isEnglishBase =
      baseLang === 'en' || baseLang === 'en-IN' || baseLang === 'en-US' || baseLang === 'en-GB';

    if (targetInfo.code === baseLang || (isEnglishTarget && isEnglishBase)) {
      setTranslatedHistory({
        historyText: baseAnalysis.historySummary,
        intangibleHeritage: baseAnalysis.intangibleHeritage,
        damageAndConservation: baseAnalysis.damageAndConservation,
        targetLanguage: targetInfo.name,
      });
      setIsTranslatingHistory(false);
      setTranslationError(null);
      return;
    }

    let cancelled = false;
    setIsTranslatingHistory(true);
    setTranslationError(null);

    void translateHistorySection({
      historyText: baseAnalysis.historySummary,
      intangibleHeritage: baseAnalysis.intangibleHeritage,
      damageAndConservation: baseAnalysis.damageAndConservation,
      targetLanguage: preferences.language,
    })
      .then((result) => {
        if (cancelled) return;
        setTranslatedHistory(result);
        setIsTranslatingHistory(false);
        setTranslationError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setIsTranslatingHistory(false);
        setTranslatedHistory(null);
        setTranslationError(
          err instanceof Error ? err.message : 'History translation failed. Please retry.',
        );
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseAnalysis?.name, preferences.language]);

  const activeAnalysis: MonumentAnalysis | null = baseAnalysis
    ? {
        ...baseAnalysis,
        name: localizedPayload?.name || baseAnalysis.name,
        era: localizedPayload?.era || baseAnalysis.era,
        location: localizedPayload?.location || baseAnalysis.location,
        architecturalStyle: localizedPayload?.architecturalStyle || baseAnalysis.architecturalStyle,
        historySummary:
          translatedHistory?.historyText ||
          localizedPayload?.historySummary ||
          baseAnalysis.historySummary,
        intangibleHeritage:
          translatedHistory?.intangibleHeritage ||
          localizedPayload?.intangibleHeritage ||
          baseAnalysis.intangibleHeritage,
        damageAndConservation:
          translatedHistory?.damageAndConservation ||
          localizedPayload?.damageAndConservation ||
          baseAnalysis.damageAndConservation,
        architecturalParts:
          localizedPayload?.architecturalParts || baseAnalysis.architecturalParts,
      }
    : null;

  const handlePlayPause = () => {
    if (!activeAnalysis) return;
    if (playbackState === 'playing') {
      pauseVoice();
      setPlaybackState('paused');
    } else if (playbackState === 'paused') {
      resumeVoice();
      setPlaybackState('playing');
    } else {
      const payload: MonumentTranslationPayload = localizedPayload || {
        name: activeAnalysis.name,
        era: activeAnalysis.era,
        location: activeAnalysis.location,
        architecturalStyle: activeAnalysis.architecturalStyle,
        historySummary: activeAnalysis.historySummary,
        intangibleHeritage: activeAnalysis.intangibleHeritage,
        damageAndConservation: activeAnalysis.damageAndConservation,
        architecturalParts: activeAnalysis.architecturalParts,
      };
      void speakTextSection(
        'full',
        activeAnalysis.matchedSlug,
        buildFullNarrationText(payload),
      );
    }
  };

  const handleReplay = () => {
    setPlaybackState('loading');
    void replayVoice();
  };

  const handleSpeedChange = (rate: SpeechSpeedRate) => {
    onUpdatePreferences({ speechRate: rate });
    setVoiceSpeed(rate);
  };

  // Tap-to-Speak 3D AR Hotspots!
  const handleSelectHotspot = useCallback(
    (hs: ActiveHotspot | null) => {
      setSelectedHotspot(hs);
      setSelectedSmartPin(null);
      if (hs && baseAnalysis) {
        void speakTextSection(
          `hotspot_${hs.index}`,
          baseAnalysis.matchedSlug,
          `${hs.title}. ${hs.description}`,
        );
      }
    },
    [baseAnalysis, speakTextSection],
  );

  // Tap-to-Speak Smart AR Overlay Callout Pins!
  const handleSelectSmartPin = useCallback(
    (pin: SmartOverlayPin | null) => {
      setSelectedSmartPin(pin);
      setSelectedHotspot(null);
      if (pin && baseAnalysis) {
        void speakTextSection(
          `smart_pin_${pin.index}`,
          baseAnalysis.matchedSlug,
          `${pin.title}. ${pin.description}`,
        );
      }
    },
    [baseAnalysis, speakTextSection],
  );

  // Strict reset & GPU disposal
  const resetARSession = useCallback(() => {
    stopPolling3D();
    handleStopVoice();
    onClearLocalGlb?.();
    if (cachedBlobUrlRef.current) {
      URL.revokeObjectURL(cachedBlobUrlRef.current);
      cachedBlobUrlRef.current = null;
    }
    setBaseAnalysis(null);
    setLocalizedPayload(null);
    setTranslatedHistory(null);
    setTranslationError(null);
    setIsTranslatingHistory(false);
    baseLanguageRef.current = 'en';
    setSelectedHotspot(null);
    setSelectedSmartPin(null);
    setDrawerOpen(false);
    setDrawerTab('history');
    setViewMode('solid');
    setOpacity(0.92);
    setRestorationBlend(40);
    setResolvedStrategy('smart_ar_overlay');
    setResolvedGlbUrl(undefined);
    setModelInfo(null);
    setIsGenerating3D(false);
    setGenProgress(0);
    setGenNotice(null);
    setScanError(null);
    setScanStatus('ready');
    setIsDemoBackdrop(false);
    setArSessionId((prev) => prev + 1);
    void startCamera(facingMode);
  }, [facingMode, handleStopVoice, onClearLocalGlb, startCamera, stopPolling3D]);

  const handleExit = useCallback(() => {
    stopPolling3D();
    handleStopVoice();
    stopCameraStream();
    onExit();
  }, [handleStopVoice, onExit, stopCameraStream, stopPolling3D]);

  const activateAnalysisResult = useCallback(
    (result: MonumentAnalysis, demoBackdrop: boolean) => {
      stopPolling3D();
      handleStopVoice();
      onClearLocalGlb?.();
      setSelectedHotspot(null);
      setSelectedSmartPin(null);
      setIsDemoBackdrop(demoBackdrop);
      baseLanguageRef.current =
        result.source === 'gemini-vision' ? preferences.language : 'en';
      setBaseAnalysis(result);
      setLocalizedPayload(null);
      setTranslatedHistory(null);
      setTranslationError(null);
      setResolvedStrategy(result.arRenderStrategy);
      setResolvedGlbUrl(result.glbModelUrl);
      setModelInfo(null);
      setIsGenerating3D(false);
      setGenProgress(0);
      setGenNotice(null);
      setRestorationBlend(40);
      setArSessionId((prev) => prev + 1);
      setViewMode('solid');
      setOpacity(0.92);
      setScanStatus('tracking');
      setDrawerTab('history');
      pendingAutoNarrateRef.current = Boolean(preferences.autoNarrate);
    },
    [handleStopVoice, onClearLocalGlb, preferences.autoNarrate, preferences.language, stopPolling3D],
  );

  // Trigger async Image-to-3D generation from current scan/image (Tripo3D OpenAPI v3 via Express proxy)
  const handleGenerateExact3D = async () => {
    if (!baseAnalysis || isGenerating3D) return;
    setGenNotice(null);

    let sourceImage = baseAnalysis.capturedImageUrl;
    if (!sourceImage && videoRef.current && cameraActive) {
      sourceImage = compressVideoFrameToBase64(videoRef.current, 1024, 0.8);
    }
    if (!sourceImage) {
      const dbMon = MONUMENT_BY_SLUG[baseAnalysis.matchedSlug];
      sourceImage = dbMon?.previewImage;
    }
    if (!sourceImage) {
      setGenNotice('Capture or upload a monument photograph first to generate an exact 3D model.');
      return;
    }

    try {
      setIsGenerating3D(true);
      setGenProgress(5);

      const { taskId, provider } = await startImageTo3DGeneration({
        imageBase64: sourceImage,
        provider: preferences.model3DProvider,
        slug: baseAnalysis.matchedSlug,
      });

      setGenProgress(12);
      stopPolling3D();
      pollTimerRef.current = window.setInterval(() => {
        void (async () => {
          try {
            const poll = await pollImageTo3DTask({ provider, taskId });
            setGenProgress((prev) => Math.max(prev, poll.progress));
            if (poll.status === 'succeeded' && poll.modelUrl) {
              stopPolling3D();
              const cached = await cacheGenerated3DModel(
                baseAnalysis.matchedSlug,
                provider,
                poll.modelUrl,
              );
              if (cachedBlobUrlRef.current) URL.revokeObjectURL(cachedBlobUrlRef.current);
              cachedBlobUrlRef.current = cached.isBlob ? cached.url : null;
              setResolvedGlbUrl(cached.url);
              setResolvedStrategy('ai_3d_generated');
              setIsGenerating3D(false);
              setGenProgress(100);
              setGenNotice(null);
            } else if (poll.status === 'failed') {
              stopPolling3D();
              setIsGenerating3D(false);
              setGenProgress(0);
              setGenNotice(poll.error || 'Tripo 3D generation failed. Staying in Smart AR Overlay.');
            }
          } catch (pollErr) {
            stopPolling3D();
            setIsGenerating3D(false);
            setGenProgress(0);
            setGenNotice(
              pollErr instanceof Error
                ? pollErr.message
                : 'Lost connection while checking Tripo 3D task status.',
            );
          }
        })();
      }, 2500);
    } catch (err) {
      setIsGenerating3D(false);
      setGenProgress(0);
      setGenNotice(
        err instanceof Error
          ? err.message
          : 'Tripo 3D reconstruction failed. You can preview a local .glb file from Settings.',
      );
    }
  };

  const handleCaptureAndAnalyze = async () => {
    setScanError(null);
    if (!videoRef.current || !cameraActive) {
      setScanError('Camera feed is not ready yet. Upload a photo or pick a 3D demo below.');
      return;
    }
    try {
      setScanStatus('capturing');
      const frameBase64 = compressVideoFrameToBase64(videoRef.current);
      setScanStatus('analyzing');
      const result = await analyzeMonumentImage({
        imageBase64: frameBase64,
        language: preferences.language,
        mode: preferences.analysisMode,
      });
      activateAnalysisResult(result, false);
    } catch (err) {
      setScanStatus('error');
      setScanError(
        err instanceof Error
          ? err.message
          : 'Could not recognize the monument. Try again in clearer lighting.',
      );
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setScanError(null);
    try {
      setScanStatus('capturing');
      const imgBase64 = await compressImageFileToBase64(file);
      setScanStatus('analyzing');
      const result = await analyzeMonumentImage({
        imageBase64: imgBase64,
        language: preferences.language,
        mode: preferences.analysisMode,
      });
      activateAnalysisResult(result, true);
    } catch (err) {
      setScanStatus('error');
      setScanError(err instanceof Error ? err.message : 'Unable to analyze uploaded image.');
    }
  };

  const handleSelectDemoPreset = (monument: IndiaMonument) => {
    setScanError(null);
    activateAnalysisResult(buildAnalysisFromMonument(monument), true);
  };

  const handleFlipCamera = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (!isDemoBackdrop) void startCamera(next);
  };

  const handleGyroToggle = async () => {
    if (!gyroEnabled) {
      const DeviceOrient = window.DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof DeviceOrient?.requestPermission === 'function') {
        try {
          const perm = await DeviceOrient.requestPermission();
          if (perm !== 'granted') return;
        } catch {
          return;
        }
      }
    }
    setGyroEnabled((prev) => !prev);
  };

  const matchedDbMonument: IndiaMonument | undefined = activeAnalysis?.matchedSlug
    ? MONUMENT_BY_SLUG[activeAnalysis.matchedSlug]
    : undefined;

  const isLocalPreview = activeAnalysis?.matchedSlug === 'local-glb-preview';
  const backdropImage =
    isDemoBackdrop && activeAnalysis && !isLocalPreview
      ? activeAnalysis.capturedImageUrl || matchedDbMonument?.previewImage || null
      : null;

  const use3DScene =
    Boolean(activeAnalysis) &&
    !isGenerating3D &&
    (resolvedStrategy === 'glb_verified' || resolvedStrategy === 'ai_3d_generated');

  const modeBadgeLabel =
    resolvedStrategy === 'glb_verified'
      ? 'HD 3D Model (.glb)'
      : resolvedStrategy === 'ai_3d_generated'
      ? 'AI 3D Reconstruction'
      : 'Smart AR Overlay';

  const modeBadgeClass =
    resolvedStrategy === 'glb_verified'
      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
      : resolvedStrategy === 'ai_3d_generated'
      ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
      : 'border-[#D4A373]/45 bg-[#D4A373]/15 text-[#E6BE94]';

  const activeInspection = selectedHotspot
    ? { index: selectedHotspot.index, title: selectedHotspot.title, description: selectedHotspot.description }
    : selectedSmartPin
    ? { index: selectedSmartPin.index, title: selectedSmartPin.title, description: selectedSmartPin.description }
    : null;

  return (
    <div
      className="fixed inset-0 z-40 overflow-hidden bg-[#0B0F14] text-[#F5EFE6]"
      dir={langInfo.dir}
    >
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`h-full w-full object-cover transition-opacity ${
          isDemoBackdrop || !cameraActive ? 'opacity-0' : 'opacity-100'
        }`}
      />

      {backdropImage && (
        <div className="pointer-events-none absolute inset-0">
          <img
            src={backdropImage}
            alt={activeAnalysis?.name || 'Monument backdrop'}
            referrerPolicy="no-referrer"
            className={`h-full w-full object-cover ${use3DScene ? 'opacity-55' : 'opacity-85'}`}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F14] via-[#0B0F14]/25 to-[#0B0F14]/65" />
        </div>
      )}

      {!cameraActive && !backdropImage && (
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(212,163,115,0.08),transparent_65%)]" />
      )}

      {/* Strict 1-to-1 AR Engine Switch: HD/AI 3D Mesh OR Smart Lightweight AR Overlay */}
      {activeAnalysis && use3DScene && (
        <div className="absolute inset-0 z-10">
          <ARScene
            key={`ar-session-${arSessionId}-${activeAnalysis.matchedSlug}-${resolvedGlbUrl || 'owned'}`}
            slug={activeAnalysis.matchedSlug}
            presetId={activeAnalysis.matchedPresetId}
            glbModelUrl={resolvedGlbUrl}
            viewMode={viewMode}
            opacity={opacity}
            performanceMode={preferences.performanceMode}
            gyroEnabled={gyroEnabled}
            resetSignal={resetSignal}
            isDemoBackdrop={isDemoBackdrop}
            parts={activeAnalysis.architecturalParts}
            selectedHotspotId={selectedHotspot?.id ?? null}
            onSelectHotspot={handleSelectHotspot}
            onFpsUpdate={handleFpsUpdate}
            onModelInfo={setModelInfo}
            onGlbError={(msg) => {
              setGenNotice(msg);
              setResolvedStrategy('smart_ar_overlay');
              setResolvedGlbUrl(undefined);
            }}
          />
        </div>
      )}

      {activeAnalysis && !use3DScene && (
        <div className="absolute inset-0 z-10">
          <SmartAROverlay
            name={activeAnalysis.name}
            era={activeAnalysis.era}
            architecturalStyle={activeAnalysis.architecturalStyle}
            conservationRiskLevel={activeAnalysis.conservationRiskLevel}
            parts={activeAnalysis.architecturalParts}
            language={preferences.language}
            restorationBlend={restorationBlend}
            selectedPinIndex={selectedSmartPin?.index ?? null}
            onSelectPin={handleSelectSmartPin}
            onListenGuide={() => handlePlayPause()}
            onRestorationBlendChange={setRestorationBlend}
            isGenerating3D={isGenerating3D}
            generationProgress={genProgress}
          />
        </div>
      )}

      {isGenerating3D && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-30 flex justify-center px-3">
          <div className="hud-panel-solid flex items-center gap-2.5 rounded-full border border-[#D4A373]/55 px-4 py-2 text-xs font-semibold text-[#E6BE94] shadow-xl">
            <Sparkles className="h-3.5 w-3.5 animate-pulse text-[#D4A373]" />
            <span>Generating 3D Model...</span>
            <span className="font-mono tabular-nums text-[#F5EFE6]">{genProgress}%</span>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileUpload}
        aria-label={strings.uploadPhotoBtn}
      />
      <input
        ref={nativeCamInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFileUpload}
        aria-label="Take monument photo with device camera"
      />

      {/* Top HUD Bar */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-3 py-3 sm:px-5">
        <div className="pointer-events-auto flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={handleExit}
            className="hud-panel flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#F5EFE6] hover:border-[#D4A373]/60"
            aria-label={strings.backBtn}
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">{strings.backBtn}</span>
          </button>

          {activeAnalysis ? (
            <div
              className={`flex h-10 min-w-0 items-center gap-2 rounded-xl border px-3 text-xs font-semibold ${modeBadgeClass}`}
            >
              {use3DScene ? (
                <Box className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Layers className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">{isTranslating ? strings.translatingLabel : modeBadgeLabel}</span>
              {use3DScene && (
                <>
                  <span aria-hidden="true" className="opacity-35">·</span>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums opacity-85">
                    {fps} FPS
                  </span>
                </>
              )}
              {use3DScene && modelInfo && modelInfo.triangles > 0 && (
                <span className="hidden shrink-0 font-mono text-[10px] tabular-nums opacity-75 lg:inline">
                  · {(modelInfo.triangles / 1000).toFixed(1)}k tris
                </span>
              )}
            </div>
          ) : (
            <div className="hud-panel flex h-10 min-w-0 items-center gap-2 rounded-xl px-3 text-xs">
              <span className="truncate font-medium text-[#E6BE94]">
                {isTranslating ? strings.translatingLabel : statusLabel[scanStatus]}
              </span>
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
          <LanguageSwitcher
            value={preferences.language}
            onChange={(code) => onUpdatePreferences({ language: code })}
            variant="hud"
            ariaLabel="Change AR language and voice narration"
          />

          {!isDemoBackdrop && (
            <button
              type="button"
              onClick={handleFlipCamera}
              className="hud-panel flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-[#F5EFE6] hover:border-[#D4A373]/60"
              aria-label="Flip camera"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onOpenHelpline}
            className="hud-panel flex h-10 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-[#E6BE94] hover:border-[#D4A373]/60"
            aria-label={strings.emergencyBtn}
          >
            <HelpCircle className="h-4 w-4" />
            <span className="hidden font-mono md:inline">1363</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="hud-panel flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-[#F5EFE6] hover:border-[#D4A373]/60"
            aria-label={strings.settingsBtn}
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Scanning Reticle & Capture Controls */}
      {!activeAnalysis && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between px-4 pb-6 pt-20">
          <div />

          <div className="relative flex h-56 w-56 items-center justify-center sm:h-64 sm:w-64">
            <span className="absolute left-0 top-0 h-8 w-8 rounded-tl-2xl border-l-2 border-t-2 border-[#D4A373]" />
            <span className="absolute right-0 top-0 h-8 w-8 rounded-tr-2xl border-r-2 border-t-2 border-[#D4A373]" />
            <span className="absolute bottom-0 left-0 h-8 w-8 rounded-bl-2xl border-b-2 border-l-2 border-[#D4A373]" />
            <span className="absolute bottom-0 right-0 h-8 w-8 rounded-br-2xl border-b-2 border-r-2 border-[#D4A373]" />
            <ScanLine className="h-8 w-8 text-[#D4A373]/55" />
          </div>

          <div className="pointer-events-auto w-full max-w-xl space-y-3">
            {(cameraError || scanError) && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-red-400/55 bg-red-950/85 px-4 py-3 text-xs leading-relaxed text-red-100 shadow-lg backdrop-blur-md"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                <span>{scanError || cameraError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => nativeCamInputRef.current?.click()}
                disabled={scanStatus === 'capturing' || scanStatus === 'analyzing'}
                className="flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#D4A373] px-5 text-sm font-semibold text-[#0B0F14] shadow-lg hover:bg-[#E6BE94] disabled:opacity-60 sm:w-auto"
              >
                <Camera className="h-4 w-4" />
                <span>
                  {scanStatus === 'analyzing'
                    ? strings.analyzingBtn
                    : scanStatus === 'capturing'
                    ? strings.capturingBtn
                    : 'Snap / Upload Monument Photo'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleCaptureAndAnalyze}
                disabled={scanStatus === 'capturing' || scanStatus === 'analyzing' || !cameraActive}
                className="hud-panel flex min-h-[46px] cursor-pointer items-center gap-2 rounded-xl px-4 text-sm font-medium text-[#F5EFE6] hover:border-[#D4A373]/60 disabled:opacity-45"
              >
                <ScanLine className="h-4 w-4 text-[#D4A373]" />
                <span>{strings.analyzeBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={scanStatus === 'capturing' || scanStatus === 'analyzing'}
                className="hud-panel flex min-h-[46px] cursor-pointer items-center gap-2 rounded-xl px-4 text-sm font-medium text-[#F5EFE6] hover:border-[#D4A373]/60 disabled:opacity-60"
              >
                <Upload className="h-4 w-4" />
                <span>{strings.uploadPhotoBtn}</span>
              </button>
            </div>

            <div className="hud-panel rounded-2xl p-3">
              <p className="mb-2 text-center text-[11px] font-medium text-[#E6BE94]">
                {strings.curatedDemoPrompt}
              </p>
              <div className="flex gap-2 overflow-x-auto pb-1 thin-scroll">
                {DEMO_PRESETS.map((m) => {
                  const displayName = translatedCards[m.slug]?.name || m.name;
                  return (
                    <button
                      key={m.slug}
                      type="button"
                      onClick={() => handleSelectDemoPreset(m)}
                      className="flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-white/12 bg-white/5 pe-3 text-start text-xs text-[#F5EFE6] transition-colors hover:border-[#D4A373]"
                    >
                      <img
                        src={m.previewImage}
                        alt={displayName}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 rounded-s-xl object-cover"
                      />
                      <span className="max-w-[120px] truncate font-medium">{displayName}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Active Hotspot / Callout Detail Card */}
      {activeAnalysis && activeInspection && !drawerOpen && (
        <div className="pointer-events-auto fixed start-3 end-3 top-16 z-30 mx-auto max-w-md sm:start-5 sm:end-auto">
          <div className="hud-panel-solid rounded-2xl p-4 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[11px] text-[#D4A373]">
                  {strings.archDetailPrefix} 0{activeInspection.index + 1}
                </p>
                <h3 className="mt-0.5 font-display text-base font-semibold text-[#F5EFE6]">
                  {activeInspection.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedHotspot(null);
                  setSelectedSmartPin(null);
                }}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#F5EFE6]/70 hover:bg-white/10"
                aria-label={strings.closeBtn}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#F5EFE6]/82">
              {activeInspection.description}
            </p>
          </div>
        </div>
      )}

      {/* Bottom Unified AR Control Dock + Accessible VoiceGuidePlayer */}
      {activeAnalysis && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-3 sm:px-5 sm:pb-4">
          <div className="pointer-events-auto hud-panel-solid mx-auto max-w-4xl rounded-2xl shadow-2xl">
            <div className="flex items-center justify-between gap-2 px-4 py-2.5">
              <div className="min-w-0">
                <h2 className="truncate font-display text-sm font-semibold text-[#F5EFE6] sm:text-base">
                  {activeAnalysis.name}
                </h2>
                <p className="truncate text-[11px] text-[#D4A373]">
                  {activeAnalysis.era} · {activeAnalysis.confidenceScore}% · {activeAnalysis.conservationRiskLevel} Risk
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#D4A373] px-3 text-xs font-semibold text-[#0B0F14] hover:bg-[#E6BE94]"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{strings.heritageGuideBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDockCollapsed((c) => !c)}
                  className="flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-xl border border-white/15 text-[#F5EFE6]/80 hover:bg-white/10"
                  aria-label="Toggle controls"
                >
                  {dockCollapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {!dockCollapsed && (
              <div className="space-y-3 border-t border-white/10 px-4 py-3 text-xs">
                {translationError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-red-400/55 bg-red-950/90 px-3 py-2 text-[11px] text-red-100"
                  >
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-300" />
                    <span className="flex-1">{translationError}</span>
                    <button
                      type="button"
                      onClick={() => setTranslationError(null)}
                      className="cursor-pointer text-red-200/80 hover:text-white"
                      aria-label="Dismiss error"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
                {genNotice && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-100">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                    <span className="flex-1">{genNotice}</span>
                    <button
                      type="button"
                      onClick={() => setGenNotice(null)}
                      className="cursor-pointer text-amber-200/80 hover:text-white"
                      aria-label="Dismiss notice"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {use3DScene ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1" role="group" aria-label="3D reconstruction mode">
                      {(
                        [
                          { id: 'solid', label: strings.solidStone },
                          { id: 'restored', label: strings.restoredForm },
                          { id: 'xray', label: strings.blueprintXray },
                        ] as { id: ARViewMode; label: string }[]
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setViewMode(m.id)}
                          className={`min-h-[34px] cursor-pointer rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
                            viewMode === m.id
                              ? 'border-[#D4A373] bg-[#D4A373] text-[#0B0F14]'
                              : 'border-white/15 bg-white/5 text-[#F5EFE6]/80 hover:border-white/30'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    <label className="flex min-w-[150px] flex-1 items-center gap-2 sm:max-w-[200px]">
                      <span className="shrink-0 text-[11px] text-[#F5EFE6]/70">
                        {strings.opacityLabel}
                      </span>
                      <input
                        type="range"
                        min={0.25}
                        max={1}
                        step={0.05}
                        value={opacity}
                        onChange={(e) => setOpacity(Number(e.target.value))}
                        className="heritage-slider w-full"
                        aria-label={strings.opacityLabel}
                      />
                    </label>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex min-w-[180px] flex-1 items-center gap-2 md:max-w-[260px]">
                      <span className="shrink-0 text-[11px] text-[#F5EFE6]/75">
                        Before / Restored
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={restorationBlend}
                        onChange={(e) => setRestorationBlend(Number(e.target.value))}
                        className="heritage-slider w-full"
                        aria-label="Before and Restored highlight blend"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => void handleGenerateExact3D()}
                      disabled={isGenerating3D}
                      className="flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#D4A373]/55 bg-[#D4A373]/16 px-3.5 text-[11px] font-semibold text-[#E6BE94] hover:bg-[#D4A373]/28 disabled:opacity-60"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>
                        {isGenerating3D
                          ? `Generating Exact 3D... ${genProgress}%`
                          : 'Generate Exact 3D Model from Scan'}
                      </span>
                    </button>
                  </div>
                )}

                {isGenerating3D && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/12">
                    <div
                      className="h-full bg-[#D4A373] transition-all duration-300"
                      style={{ width: `${Math.max(4, genProgress)}%` }}
                    />
                  </div>
                )}

                {/* Unified Caption-Synced Voice Guide Player */}
                <VoiceGuidePlayer
                  playbackState={playbackState}
                  engine={voiceEngine}
                  captionText={captionText}
                  noticeText={voiceNotice}
                  speedRate={preferences.speechRate}
                  labels={{
                    voiceGuide: strings.voiceGuideBtn,
                    pause: strings.pauseGuideBtn,
                    resume: strings.resumeGuideBtn,
                    preparing: strings.preparingVoice,
                    caption: strings.captionBadge,
                  }}
                  onPlayPause={handlePlayPause}
                  onStop={handleStopVoice}
                  onReplay={handleReplay}
                  onSpeedChange={handleSpeedChange}
                />

                <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-white/10 pt-2.5">
                  {use3DScene && (
                    <>
                      <button
                        type="button"
                        onClick={() => setResetSignal((n) => n + 1)}
                        className="flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border border-white/15 px-2.5 text-[11px] text-[#F5EFE6]/82 hover:bg-white/10"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span className="hidden md:inline">{strings.resetBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleGyroToggle}
                        className={`flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] ${
                          gyroEnabled
                            ? 'border-[#D4A373] bg-[#D4A373]/18 text-[#E6BE94]'
                            : 'border-white/15 text-[#F5EFE6]/82 hover:bg-white/10'
                        }`}
                      >
                        <Compass className="h-3.5 w-3.5" />
                        <span>{gyroEnabled ? strings.tiltOn : strings.tiltOff}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePreferences({ performanceMode: !preferences.performanceMode })
                        }
                        className={`flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] ${
                          preferences.performanceMode
                            ? 'border-[#D4A373] bg-[#D4A373]/18 text-[#E6BE94]'
                            : 'border-white/15 text-[#F5EFE6]/82 hover:bg-white/10'
                        }`}
                      >
                        <Gauge className="h-3.5 w-3.5" />
                        <span className="hidden md:inline">Perf</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={resetARSession}
                    className="flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border border-[#D4A373]/50 px-2.5 text-[11px] font-semibold text-[#E6BE94] hover:bg-[#D4A373]/15"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>{strings.scanNewBtn}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Expanded Heritage Guide Drawer */}
      {activeAnalysis && drawerOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-end bg-[#0B0F14]/70 sm:items-stretch">
          <div className="flex-1" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
          <aside
            className="hud-panel-solid flex max-h-[86vh] w-full flex-col rounded-t-3xl sm:max-h-full sm:w-[460px] sm:rounded-none sm:border-s sm:border-[#D4A373]/25"
            role="dialog"
            aria-label={`${activeAnalysis.name} ${strings.heritageGuideBtn}`}
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/10 p-5">
              <div>
                <p className="text-xs font-medium text-[#D4A373]">{activeAnalysis.location}</p>
                <h2 className="mt-0.5 font-display text-xl font-semibold text-[#F5EFE6]">
                  {activeAnalysis.name}
                </h2>
                <p className="mt-0.5 text-xs text-[#F5EFE6]/65">
                  {activeAnalysis.era} · {activeAnalysis.architecturalStyle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#F5EFE6]/70 hover:bg-white/10"
                aria-label={strings.closeBtn}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="border-b border-white/10 px-5 py-3">
              <VoiceGuidePlayer
                playbackState={playbackState}
                engine={voiceEngine}
                captionText={captionText}
                noticeText={voiceNotice}
                speedRate={preferences.speechRate}
                labels={{
                  voiceGuide: strings.listenVoiceGuide,
                  pause: strings.pauseGuideBtn,
                  resume: strings.resumeGuideBtn,
                  preparing: strings.preparingVoice,
                  caption: strings.captionBadge,
                }}
                onPlayPause={handlePlayPause}
                onStop={handleStopVoice}
                onReplay={handleReplay}
                onSpeedChange={handleSpeedChange}
              />
            </div>

            <div className="flex gap-1 overflow-x-auto border-b border-white/10 px-4 py-2 text-xs thin-scroll">
              {(
                [
                  { id: 'history', label: strings.tabHistory },
                  { id: 'traditions', label: strings.tabTraditions },
                  { id: 'conservation', label: strings.tabConservation },
                  { id: 'architecture', label: strings.tabArchitecture },
                  { id: 'norms', label: strings.tabNorms },
                ] as { id: DrawerTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDrawerTab(tab.id)}
                  className={`shrink-0 cursor-pointer rounded-lg px-3 py-1.5 font-medium transition-colors ${
                    drawerTab === tab.id
                      ? 'bg-[#D4A373] text-[#0B0F14]'
                      : 'text-[#F5EFE6]/72 hover:bg-white/10 hover:text-[#F5EFE6]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-sm leading-relaxed thin-scroll">
              {translationError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-400/55 bg-red-950/90 px-3.5 py-2.5 text-xs leading-relaxed text-red-100"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                  <span>{translationError}</span>
                </div>
              )}

              {drawerTab === 'history' && (
                <p className="text-[#F5EFE6]/86">
                  {isTranslatingHistory
                    ? 'Translating...'
                    : translatedHistory?.historyText || ''}
                </p>
              )}

              {drawerTab === 'traditions' && (
                <p className="text-[#F5EFE6]/86">
                  {isTranslatingHistory
                    ? 'Translating...'
                    : translatedHistory?.intangibleHeritage || ''}
                </p>
              )}

              {drawerTab === 'conservation' && (
                <div className="space-y-4">
                  <p className="text-[#F5EFE6]/86">
                    {isTranslatingHistory
                      ? 'Translating...'
                      : translatedHistory?.damageAndConservation || ''}
                  </p>
                  <div className="rounded-xl border border-[#D4A373]/30 bg-[#D4A373]/8 p-3.5 text-xs text-[#E6BE94]">
                    {strings.responsibleBanner}
                  </div>
                </div>
              )}

              {drawerTab === 'architecture' && (
                <ul className="space-y-3">
                  {activeAnalysis.architecturalParts.map((part, idx) => (
                    <li
                      key={`${part.title}-${idx}`}
                      className="rounded-xl border border-white/12 bg-white/[0.03] p-3.5"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          void speakTextSection(
                            `hotspot_${idx}`,
                            activeAnalysis.matchedSlug,
                            `${part.title}. ${part.description}`,
                          )
                        }
                        className="w-full cursor-pointer text-start"
                      >
                        <p className="text-xs font-semibold text-[#E6BE94]">
                          <span className="me-1.5 font-mono text-[#D4A373]">0{idx + 1}</span>
                          {part.title}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#F5EFE6]/80">
                          {part.description}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {drawerTab === 'norms' && matchedDbMonument && (
                <div className="space-y-4 text-xs">
                  <div className="rounded-xl border border-[#D4A373]/30 bg-[#D4A373]/10 p-3.5">
                    <p className="font-semibold text-[#E6BE94]">
                      {strings.entryFeesTitle} (
                      {preferences.visitorProfile === 'indian'
                        ? strings.citizenMode
                        : strings.intlMode}
                      )
                    </p>
                    <p className="mt-1 font-mono text-sm tabular-nums text-[#F5EFE6]">
                      {preferences.visitorProfile === 'indian'
                        ? `${matchedDbMonument.visitorNorms.entryFeeIndian.cashless} ${strings.onlineLabel} · ${matchedDbMonument.visitorNorms.entryFeeIndian.cash} ${strings.cashLabel}`
                        : `${matchedDbMonument.visitorNorms.entryFeeForeign.cashless} ${strings.onlineLabel} (${matchedDbMonument.visitorNorms.entryFeeForeign.usdRef}) · ${matchedDbMonument.visitorNorms.entryFeeForeign.cash} ${strings.cashLabel}`}
                    </p>
                    <p className="mt-1 text-[#F5EFE6]/72">
                      {localizedPayload?.freeEntryRules || matchedDbMonument.visitorNorms.freeEntryRules}
                    </p>
                  </div>

                  <dl className="grid grid-cols-2 gap-3 text-[#F5EFE6]/82">
                    <div>
                      <dt className="text-[11px] text-[#F5EFE6]/55">{strings.timingsLabel}</dt>
                      <dd>{localizedPayload?.timings || matchedDbMonument.visitorNorms.timings}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-[#F5EFE6]/55">{strings.closedOnLabel}</dt>
                      <dd>{localizedPayload?.closedOn || matchedDbMonument.visitorNorms.closedOn}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-[#F5EFE6]/55">{strings.bestSeasonLabel}</dt>
                      <dd>{localizedPayload?.bestSeason || matchedDbMonument.visitorNorms.bestSeason}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-[#F5EFE6]/55">{strings.crowdLevelLabel}</dt>
                      <dd>{matchedDbMonument.visitorNorms.crowdLevel}</dd>
                    </div>
                  </dl>

                  <div className="border-t border-white/10 pt-3">
                    <p className="font-semibold text-[#E6BE94]">{strings.accessibilityTitle}</p>
                    <p className="mt-1 text-[#F5EFE6]/80">
                      {matchedDbMonument.visitorNorms.wheelchairAccessible
                        ? `${strings.wheelchairYes} — `
                        : `${strings.wheelchairLimited} — `}
                      {localizedPayload?.accessibilityNotes ||
                        matchedDbMonument.visitorNorms.accessibilityNotes}
                    </p>
                  </div>

                  <div className="border-t border-white/10 pt-3">
                    <p className="font-semibold text-[#E6BE94]">{strings.etiquetteTitle}</p>
                    <p className="mt-1 text-[#F5EFE6]/80">
                      {localizedPayload?.etiquetteAndRules ||
                        matchedDbMonument.visitorNorms.etiquetteAndRules}
                    </p>
                  </div>

                  <a
                    href={matchedDbMonument.visitorNorms.officialTicketUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-[#D4A373] px-4 font-semibold text-[#0B0F14] hover:bg-[#E6BE94]"
                  >
                    <span>{strings.ticketPortalBtn}</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              )}

              {drawerTab === 'norms' && !matchedDbMonument && (
                <p className="text-xs text-[#F5EFE6]/75">{strings.responsibleBanner}</p>
              )}

              {activeAnalysis.sources && activeAnalysis.sources.length > 0 && (
                <div className="space-y-2 border-t border-white/10 pt-4">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#E6BE94]">
                    Verified Sources
                  </p>
                  <ul className="space-y-1.5">
                    {activeAnalysis.sources.map((src, idx) => (
                      <li key={`${src.url}-${idx}`}>
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-[#D4A373] underline-offset-2 hover:text-[#E6BE94] hover:underline"
                        >
                          <ExternalLink className="h-3 w-3 shrink-0" />
                          <span className="break-all">{src.title || src.url}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <p className="border-t border-white/10 pt-4 text-[11px] leading-relaxed text-[#F5EFE6]/52">
                {strings.aiDisclaimer}
              </p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
