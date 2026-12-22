import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Accessibility,
  Bookmark,
  Camera,
  ChevronRight,
  Compass,
  GitCompare,
  Grid,
  HelpCircle,
  Map as MapIcon,
  MessageSquarePlus,
  Search,
  Settings,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import { AccessibilityBar } from './components/AccessibilityBar';
import { CameraScanner } from './components/CameraScanner';
import { ContributeModal } from './components/ContributeModal';
import { FeedbackModal } from './components/FeedbackModal';
import { HelplineDrawer } from './components/HelplineDrawer';
import { IndiaHeritageMap } from './components/IndiaHeritageMap';
import { LanguageSwitcher } from './components/LanguageSwitcher';
import { MonumentComparisonDrawer } from './components/MonumentComparisonDrawer';
import { OnboardingOverlay } from './components/OnboardingOverlay';
import { PrivacyConsentModal } from './components/PrivacyConsentModal';
import { SettingsModal } from './components/SettingsModal';
import {
  HERO_BANNER_IMAGE,
  INDIA_MONUMENTS,
  UNIQUE_STATES,
} from './data/indiaMonuments';
import {
  applyDocumentLocale,
  detectBrowserLanguage,
} from './data/languages';
import { auth } from './firebase/config';
import {
  CATEGORY_LABELS,
  getCategoryLabel,
  getCoreStrings,
} from './i18n/translations';
import {
  deleteUserProfileFromCloud,
  loadUserProfileFromCloud,
  saveUserProfileToCloud,
} from './services/persistence';
import {
  clearTranslationCaches,
  translateMonumentCards,
  translateUIDictionary,
  type TranslatedMonumentCard,
} from './services/translationService';
import { clear3DModelCache } from './services/model3DPipeline';
import { fetchVisionStatus } from './services/visionAI';
import { clearAudioCache, stopVoice } from './services/voiceEngine';
import type {
  AppPreferences,
  IndiaMonument,
  MonumentCategory,
  VisitorProfileMode,
} from './types/heritage';

const PREFS_STORAGE_KEY = 'bharatar_prefs_v1';
const BOOKMARKS_STORAGE_KEY = 'bharatar_bookmarks_v1';

const PREBUNDLED_LANGS = new Set([
  'en', 'en-IN', 'en-US', 'en-GB', 'en-CA',
  'hi', 'kn', 'ta', 'te', 'mr', 'bn',
  'fr', 'es', 'de', 'ja',
]);

function buildDefaultPreferences(): AppPreferences {
  return {
    visitorProfile: 'indian',
    language: detectBrowserLanguage(),
    analysisMode: 'live',
    model3DProvider: 'auto',
    performanceMode: false,
    speechRate: 1,
    autoNarrate: false,
    onboardingSeen: false,
    privacyConsentAccepted: false,
    fontSize: 'md',
    highContrast: false,
    dyslexiaFont: false,
    reducedMotion: false,
  };
}

function readStoredPrefs(): AppPreferences {
  const defaults = buildDefaultPreferences();
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AppPreferences> & { model3DProvider?: string };
    const safeProvider = parsed.model3DProvider === 'tripo' ? 'tripo' : 'auto';
    return { ...defaults, ...parsed, model3DProvider: safeProvider };
  } catch {
    return defaults;
  }
}

function readStoredBookmarks(): string[] {
  try {
    const raw = localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [preferences, setPreferences] = useState<AppPreferences>(() => readStoredPrefs());
  const [bookmarks, setBookmarks] = useState<string[]>(() => readStoredBookmarks());
  const [compareSlugs, setCompareSlugs] = useState<string[]>([]);

  const [dynamicStrings, setDynamicStrings] = useState<Record<string, string>>({});
  const [translatedCards, setTranslatedCards] = useState<Record<string, TranslatedMonumentCard>>({});
  const [translating, setTranslating] = useState(false);

  const [visionConfigured, setVisionConfigured] = useState(false);
  const [visionModel, setVisionModel] = useState('gemini-helium');
  const [tripoConfigured, setTripoConfigured] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [activeMonument, setActiveMonument] = useState<IndiaMonument | null>(null);
  const [localGlbPreview, setLocalGlbPreview] = useState<{ url: string; fileName: string } | null>(null);

  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helplineOpen, setHelplineOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [contributeOpen, setContributeOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | MonumentCategory>('all');
  const [stateFilter, setStateFilter] = useState<string>('all');
  const [unescoOnly, setUnescoOnly] = useState(false);
  const [wheelchairOnly, setWheelchairOnly] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'map'>('grid');

  const [measuredFps, setMeasuredFps] = useState(60);
  const loadTimeMsRef = useRef<number>(Math.round(performance.now()));

  const pendingScanAfterConsentRef = useRef(false);

  const baseStrings = getCoreStrings(preferences.language);
  const strings = { ...baseStrings, ...dynamicStrings };

  // Apply <html lang="{bcp47}" dir="{ltr|rtl}">, load Google Noto font, and sync accessibility classes
  useEffect(() => {
    applyDocumentLocale(preferences.language);
    const html = document.documentElement;
    html.classList.remove('font-scale-sm', 'font-scale-md', 'font-scale-lg');
    html.classList.add(`font-scale-${preferences.fontSize}`);
    html.classList.toggle('hc-mode', preferences.highContrast);
    html.classList.toggle('dyslexia-mode', preferences.dyslexiaFont);
    html.classList.toggle('reduce-motion', preferences.reducedMotion);
  }, [
    preferences.language,
    preferences.fontSize,
    preferences.highContrast,
    preferences.dyslexiaFont,
    preferences.reducedMotion,
  ]);

  // Dynamically translate UI dictionary (for the 115+ non-bundled languages) AND all monument cards!
  useEffect(() => {
    let cancelled = false;
    const langCode = preferences.language;
    const isEnglish = ['en', 'en-IN', 'en-US', 'en-GB', 'en-CA'].includes(langCode);

    if (isEnglish) {
      setDynamicStrings({});
      setTranslatedCards({});
      setTranslating(false);
      return;
    }

    setTranslating(true);
    const enRecord = getCoreStrings('en') as unknown as Record<string, string>;

    void Promise.all([
      PREBUNDLED_LANGS.has(langCode)
        ? Promise.resolve({})
        : translateUIDictionary(enRecord, langCode),
      translateMonumentCards(INDIA_MONUMENTS, langCode),
    ])
      .then(([uiDict, cardsMap]) => {
        if (cancelled) return;
        setDynamicStrings(uiDict);
        setTranslatedCards(cardsMap);
      })
      .finally(() => {
        if (!cancelled) setTranslating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [preferences.language]);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // ignore storage quota
    }
  }, [preferences]);

  useEffect(() => {
    try {
      localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(bookmarks));
    } catch {
      // ignore storage quota
    }
  }, [bookmarks]);

  useEffect(() => {
    void fetchVisionStatus().then((status) => {
      setVisionConfigured(status.visionConfigured);
      setVisionModel(status.model);
      setTripoConfigured(Boolean(status.tripoConfigured));
    });
  }, []);

  useEffect(() => {
    return () => {
      if (localGlbPreview?.url) {
        URL.revokeObjectURL(localGlbPreview.url);
      }
    };
  }, [localGlbPreview]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        try {
          const cloud = await loadUserProfileFromCloud(nextUser.uid);
          if (cloud) {
            setPreferences((prev) => ({
              ...prev,
              visitorProfile: cloud.visitorProfile || prev.visitorProfile,
              language: cloud.language || prev.language,
            }));
            if (cloud.bookmarkedSlugs.length > 0) {
              setBookmarks((prev) =>
                Array.from(new Set([...prev, ...cloud.bookmarkedSlugs])).slice(0, 50),
              );
            }
          }
        } catch {
          // graceful offline fallback
        }
      }
    });
    return () => unsub();
  }, []);

  const syncCloudProfile = useCallback(
    (nextPrefs: AppPreferences, nextBookmarks: string[]) => {
      if (!auth.currentUser) return;
      void saveUserProfileToCloud({
        uid: auth.currentUser.uid,
        visitorProfile: nextPrefs.visitorProfile,
        language: nextPrefs.language,
        bookmarkedSlugs: nextBookmarks,
      }).catch(() => undefined);
    },
    [],
  );

  const updatePreferences = useCallback(
    (patch: Partial<AppPreferences>) => {
      if (patch.language !== undefined && patch.language !== preferences.language) {
        stopVoice();
      }
      setPreferences((prev) => {
        const next = { ...prev, ...patch };
        if (patch.visitorProfile !== undefined || patch.language !== undefined) {
          syncCloudProfile(next, bookmarks);
        }
        return next;
      });
    },
    [bookmarks, preferences.language, syncCloudProfile],
  );

  const handleVisitorModeSwitch = (mode: VisitorProfileMode) => {
    updatePreferences({ visitorProfile: mode });
  };

  const toggleBookmark = (slug: string) => {
    setBookmarks((prev) => {
      const next = prev.includes(slug)
        ? prev.filter((s) => s !== slug)
        : [slug, ...prev].slice(0, 50);
      syncCloudProfile(preferences, next);
      return next;
    });
  };

  const toggleCompare = (slug: string) => {
    setCompareSlugs((prev) => {
      if (prev.includes(slug)) return prev.filter((s) => s !== slug);
      if (prev.length >= 3) return [...prev.slice(1), slug];
      return [...prev, slug];
    });
  };

  const openCameraFlow = () => {
    setActiveMonument(null);
    if (!preferences.privacyConsentAccepted) {
      pendingScanAfterConsentRef.current = true;
      setPrivacyModalOpen(true);
      return;
    }
    if (!preferences.onboardingSeen) {
      setOnboardingOpen(true);
      return;
    }
    setScannerOpen(true);
  };

  const handleAcceptPrivacyConsent = () => {
    updatePreferences({ privacyConsentAccepted: true });
    setPrivacyModalOpen(false);
    if (pendingScanAfterConsentRef.current) {
      pendingScanAfterConsentRef.current = false;
      if (!preferences.onboardingSeen) {
        setOnboardingOpen(true);
      } else {
        setScannerOpen(true);
      }
    }
  };

  const handleDismissOnboarding = () => {
    updatePreferences({ onboardingSeen: true });
    setOnboardingOpen(false);
    setScannerOpen(true);
  };

  const handleLaunchMonumentAR = (monument: IndiaMonument) => {
    setCompareOpen(false);
    setActiveMonument(monument);
    setScannerOpen(true);
  };

  const handleTestLocalGlb = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    setLocalGlbPreview({ url, fileName: file.name });
    setActiveMonument(null);
    setScannerOpen(true);
  }, []);

  const handleClearLocalData = async () => {
    stopVoice();
    try {
      if (auth.currentUser) {
        await deleteUserProfileFromCloud(auth.currentUser.uid).catch(() => undefined);
      }
      localStorage.removeItem(PREFS_STORAGE_KEY);
      localStorage.removeItem(BOOKMARKS_STORAGE_KEY);
      await clearTranslationCaches();
      await clearAudioCache();
      await clear3DModelCache();
    } catch {
      // ignore
    }
    setPreferences(buildDefaultPreferences());
    setBookmarks([]);
    setCompareSlugs([]);
    setDynamicStrings({});
    setTranslatedCards({});
  };

  const filteredMonuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return INDIA_MONUMENTS.filter((m) => {
      if (categoryFilter !== 'all' && m.category !== categoryFilter) return false;
      if (stateFilter !== 'all' && m.stateOrUT !== stateFilter) return false;
      if (unescoOnly && m.protectionStatus !== 'UNESCO World Heritage') return false;
      if (wheelchairOnly && !m.visitorNorms.wheelchairAccessible) return false;
      if (q) {
        const tx = translatedCards[m.slug];
        const hay = [
          m.name,
          tx?.name,
          m.stateOrUT,
          tx?.stateOrUT,
          m.district,
          m.dynastyOrPeriod,
          m.architecturalStyle,
          CATEGORY_LABELS[m.category],
          getCategoryLabel(m.category, preferences.language),
          ...m.alternateNames,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    searchQuery,
    categoryFilter,
    stateFilter,
    unescoOnly,
    wheelchairOnly,
    translatedCards,
    preferences.language,
  ]);

  const compareMonuments = useMemo(
    () =>
      compareSlugs
        .map((slug) => INDIA_MONUMENTS.find((m) => m.slug === slug))
        .filter((m): m is IndiaMonument => Boolean(m)),
    [compareSlugs],
  );

  return (
    <div className="min-h-screen bg-[#0B0F14] text-[#F5EFE6]">
      <AccessibilityBar
        skipLabel={strings.skipToContent}
        preferences={preferences}
        onUpdate={updatePreferences}
      />

      {/* Primary Header with Searchable Global Language Switcher */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B0F14]/92">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <a href="#main-content" className="flex shrink-0 items-center gap-2">
            <Compass className="h-6 w-6 text-[#D4A373]" />
            <span className="font-display text-lg font-semibold tracking-wide text-[#F5EFE6]">
              {strings.appName}
            </span>
          </a>

          <div
            className="hidden items-center rounded-xl border border-white/12 bg-white/[0.04] p-0.5 lg:flex"
            role="group"
            aria-label="Visitor profile"
          >
            <button
              type="button"
              onClick={() => handleVisitorModeSwitch('indian')}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                preferences.visitorProfile === 'indian'
                  ? 'bg-[#D4A373] text-[#0B0F14]'
                  : 'text-[#F5EFE6]/72 hover:text-[#F5EFE6]'
              }`}
            >
              {strings.citizenMode}
            </button>
            <button
              type="button"
              onClick={() => handleVisitorModeSwitch('international')}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                preferences.visitorProfile === 'international'
                  ? 'bg-[#D4A373] text-[#0B0F14]'
                  : 'text-[#F5EFE6]/72 hover:text-[#F5EFE6]'
              }`}
            >
              {strings.intlMode}
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <LanguageSwitcher
              value={preferences.language}
              onChange={(code) => updatePreferences({ language: code })}
              variant="header"
              ariaLabel="Change platform and voice language"
            />

            <button
              type="button"
              onClick={() => setHelplineOpen(true)}
              className="flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-2.5 text-xs font-medium text-[#E6BE94] hover:border-[#D4A373]/60"
              aria-label={strings.emergencyBtn}
            >
              <HelpCircle className="h-4 w-4" />
              <span className="hidden xl:inline">{strings.emergencyBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-2.5 text-xs font-medium text-[#F5EFE6] hover:border-[#D4A373]/60"
              aria-label={strings.settingsBtn}
            >
              <Settings className="h-4 w-4" />
              <span className="hidden sm:inline">{strings.settingsBtn}</span>
            </button>
          </div>
        </div>
      </header>

      <main id="main-content">
        <section className="relative overflow-hidden border-b border-white/10">
          <img
            src={HERO_BANNER_IMAGE}
            alt="Golden hour panoramic view of monumental Indian sandstone architecture"
            referrerPolicy="no-referrer"
            className="h-[520px] w-full object-cover object-center sm:h-[580px]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F14] via-[#0B0F14]/65 to-[#0B0F14]/35" />

          <div className="absolute inset-0 mx-auto flex max-w-7xl flex-col justify-end px-4 pb-12 sm:px-6 sm:pb-16">
            <p className="text-xs font-medium tracking-wide text-[#E6BE94]">
              {strings.statesBanner}
            </p>
            <h1 className="mt-2.5 max-w-3xl font-display text-3xl font-semibold leading-tight text-[#F5EFE6] sm:text-5xl">
              {strings.heroTitle}
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#F5EFE6]/82 sm:text-base">
              {strings.heroSubtitle}
            </p>

            <div className="mt-4 flex gap-2 lg:hidden">
              <button
                type="button"
                onClick={() => handleVisitorModeSwitch('indian')}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  preferences.visitorProfile === 'indian'
                    ? 'border-[#D4A373] bg-[#D4A373] text-[#0B0F14]'
                    : 'border-white/20 bg-[#0B0F14]/70 text-[#F5EFE6]'
                }`}
              >
                {strings.citizenShort}
              </button>
              <button
                type="button"
                onClick={() => handleVisitorModeSwitch('international')}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  preferences.visitorProfile === 'international'
                    ? 'border-[#D4A373] bg-[#D4A373] text-[#0B0F14]'
                    : 'border-white/20 bg-[#0B0F14]/70 text-[#F5EFE6]'
                }`}
              >
                {strings.intlShort}
              </button>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={openCameraFlow}
                className="flex min-h-[48px] cursor-pointer items-center gap-2 rounded-xl bg-[#D4A373] px-6 text-sm font-semibold text-[#0B0F14] transition-colors hover:bg-[#E6BE94]"
              >
                <Camera className="h-4 w-4" />
                <span>{strings.startScan}</span>
              </button>
              <a
                href="#explorer"
                className="flex min-h-[48px] items-center gap-1.5 rounded-xl border border-[#F5EFE6]/30 bg-[#0B0F14]/70 px-5 text-sm font-medium text-[#F5EFE6] transition-colors hover:border-[#D4A373]"
              >
                <span>{strings.exploreArchive}</span>
                <ChevronRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </section>

        <section id="explorer" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
          <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-6 md:flex-row md:items-end">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#F5EFE6] sm:text-3xl">
                {strings.archiveHeading}
              </h2>
              <p className="mt-1 text-sm text-[#F5EFE6]/68">
                {strings.showingPrefix} {filteredMonuments.length} {strings.ofLabel}{' '}
                {INDIA_MONUMENTS.length} {strings.curatedSitesLabel} · {strings.feesForLabel}{' '}
                <span className="text-[#E6BE94]">
                  {preferences.visitorProfile === 'indian'
                    ? strings.citizenMode
                    : strings.intlMode}
                </span>
                {translating && (
                  <span className="ms-2 text-xs text-[#D4A373]">· {strings.translatingLabel}</span>
                )}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                  viewMode === 'grid'
                    ? 'border-[#D4A373] bg-[#D4A373] text-[#0B0F14]'
                    : 'border-white/15 bg-white/[0.04] text-[#F5EFE6]/78 hover:border-white/30'
                }`}
              >
                <Grid className="h-3.5 w-3.5" />
                <span>{strings.listView}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                  viewMode === 'map'
                    ? 'border-[#D4A373] bg-[#D4A373] text-[#0B0F14]'
                    : 'border-white/15 bg-white/[0.04] text-[#F5EFE6]/78 hover:border-white/30'
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" />
                <span>{strings.mapView}</span>
              </button>
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_auto_auto]">
            <label className="relative block">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#F5EFE6]/45" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={strings.searchPlaceholder}
                className="w-full rounded-xl border border-white/15 bg-white/[0.04] py-2.5 ps-10 pe-3 text-sm text-[#F5EFE6] placeholder:text-[#F5EFE6]/42 focus:border-[#D4A373] focus:outline-none"
                aria-label={strings.searchPlaceholder}
              />
            </label>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | MonumentCategory)}
              className="rounded-xl border border-white/15 bg-[#0F172A] px-3 py-2.5 text-sm text-[#F5EFE6] focus:border-[#D4A373] focus:outline-none"
              aria-label={strings.allCategories}
            >
              <option value="all">{strings.allCategories}</option>
              {(Object.keys(CATEGORY_LABELS) as MonumentCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {getCategoryLabel(cat, preferences.language)}
                </option>
              ))}
            </select>

            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#0F172A] px-3 py-2.5 text-sm text-[#F5EFE6] focus:border-[#D4A373] focus:outline-none"
              aria-label={strings.allStates}
            >
              <option value="all">{strings.allStates}</option>
              {UNIQUE_STATES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setUnescoOnly((v) => !v)}
              className={`min-h-[42px] cursor-pointer rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                unescoOnly
                  ? 'border-[#D4A373] bg-[#D4A373]/18 text-[#E6BE94]'
                  : 'border-white/15 bg-white/[0.04] text-[#F5EFE6]/78 hover:border-white/30'
              }`}
              aria-pressed={unescoOnly}
            >
              {strings.unescoOnly}
            </button>

            <button
              type="button"
              onClick={() => setWheelchairOnly((v) => !v)}
              className={`flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                wheelchairOnly
                  ? 'border-[#D4A373] bg-[#D4A373]/18 text-[#E6BE94]'
                  : 'border-white/15 bg-white/[0.04] text-[#F5EFE6]/78 hover:border-white/30'
              }`}
              aria-pressed={wheelchairOnly}
            >
              <Accessibility className="h-3.5 w-3.5" />
              <span>{strings.wheelchairOnly}</span>
            </button>
          </div>

          <div className="mt-8">
            {viewMode === 'map' ? (
              <IndiaHeritageMap
                monuments={filteredMonuments}
                language={preferences.language}
                translatedCards={translatedCards}
                onLaunchAR={handleLaunchMonumentAR}
              />
            ) : filteredMonuments.length === 0 ? (
              <div className="rounded-2xl border border-white/12 bg-white/[0.03] px-6 py-12 text-center text-sm text-[#F5EFE6]/70">
                {strings.noResults}
              </div>
            ) : (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {filteredMonuments.map((m) => {
                  const tx = translatedCards[m.slug];
                  const isBookmarked = bookmarks.includes(m.slug);
                  const isCompared = compareSlugs.includes(m.slug);
                  const feeLine =
                    preferences.visitorProfile === 'indian'
                      ? `${m.visitorNorms.entryFeeIndian.cashless} ${strings.onlineLabel} · ${m.visitorNorms.entryFeeIndian.cash} ${strings.cashLabel}`
                      : `${m.visitorNorms.entryFeeForeign.cashless} ${strings.onlineLabel} (${m.visitorNorms.entryFeeForeign.usdRef})`;

                  return (
                    <article
                      key={m.slug}
                      className="flex flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#0F172A]/75 transition-colors hover:border-[#D4A373]/45"
                    >
                      <div className="relative h-48 overflow-hidden bg-[#162033]">
                        <img
                          src={m.previewImage}
                          alt={tx?.name || m.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                        />
                        <button
                          type="button"
                          onClick={() => toggleBookmark(m.slug)}
                          className={`absolute end-3 top-3 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                            isBookmarked
                              ? 'border-[#D4A373] bg-[#D4A373] text-[#0B0F14]'
                              : 'border-white/20 bg-[#0B0F14]/75 text-[#F5EFE6] hover:border-[#D4A373]'
                          }`}
                          aria-label={isBookmarked ? `Remove bookmark for ${m.name}` : `Bookmark ${m.name}`}
                          aria-pressed={isBookmarked}
                        >
                          <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`} />
                        </button>
                      </div>

                      <div className="flex flex-1 flex-col p-5">
                        <p className="text-[11px] font-medium text-[#D4A373]">
                          {tx?.stateOrUT || m.stateOrUT} ·{' '}
                          {getCategoryLabel(m.category, preferences.language)}
                          {m.unescoYear ? ` · UNESCO ${m.unescoYear}` : ''}
                        </p>
                        <h3 className="mt-1 font-display text-lg font-semibold text-[#F5EFE6]">
                          {tx?.name || m.name}
                        </h3>
                        <p className="mt-2 line-clamp-2 flex-1 text-xs leading-relaxed text-[#F5EFE6]/74">
                          {tx?.historySummary || m.historySummary}
                        </p>

                        <div className="mt-4 space-y-1 border-t border-white/10 pt-3 text-[11px]">
                          <p className="font-mono tabular-nums text-[#E6BE94]">{feeLine}</p>
                          <p className="text-[#F5EFE6]/60">
                            {tx?.timings || m.visitorNorms.timings} ·{' '}
                            {m.visitorNorms.wheelchairAccessible
                              ? strings.wheelchairYes
                              : strings.wheelchairLimited}
                          </p>
                        </div>

                        <div className="mt-4 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleLaunchMonumentAR(m)}
                            className="min-h-[40px] flex-1 cursor-pointer rounded-xl bg-[#D4A373] px-3 text-xs font-semibold text-[#0B0F14] hover:bg-[#E6BE94]"
                          >
                            {strings.launchAR}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleCompare(m.slug)}
                            className={`flex min-h-[40px] cursor-pointer items-center gap-1 rounded-xl border px-3 text-xs font-medium ${
                              isCompared
                                ? 'border-[#D4A373] bg-[#D4A373]/18 text-[#E6BE94]'
                                : 'border-white/15 bg-white/[0.04] text-[#F5EFE6]/80 hover:border-white/30'
                            }`}
                            aria-pressed={isCompared}
                          >
                            <GitCompare className="h-3.5 w-3.5" />
                            <span>{isCompared ? strings.removeCompare : strings.addToCompare}</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-12 flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#D4A373]/28 bg-[#D4A373]/8 p-5 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#D4A373]" />
              <p className="text-xs leading-relaxed text-[#F5EFE6]/86 sm:text-sm">
                {strings.responsibleBanner}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setContributeOpen(true)}
                className="flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#D4A373]/40 bg-[#0B0F14]/70 px-3.5 text-xs font-semibold text-[#E6BE94] hover:border-[#D4A373]"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                <span>{strings.contributeBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => setFeedbackOpen(true)}
                className="flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-[#0B0F14]/70 px-3.5 text-xs font-semibold text-[#F5EFE6] hover:border-[#D4A373]/60"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                <span>{strings.feedbackBtn}</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      {compareMonuments.length > 0 && (
        <div className="fixed inset-x-4 bottom-4 z-30 mx-auto max-w-2xl">
          <div className="hud-panel-solid flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D4A373]/45 px-4 py-3 shadow-2xl">
            <div className="text-xs">
              <p className="font-semibold text-[#E6BE94]">
                {strings.compareTitle} ({compareMonuments.length}/3)
              </p>
              <p className="truncate text-[#F5EFE6]/72">
                {compareMonuments.map((m) => translatedCards[m.slug]?.name || m.name).join(' · ')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCompareSlugs([])}
                className="min-h-[36px] cursor-pointer rounded-lg px-3 text-xs text-[#F5EFE6]/75 hover:bg-white/10"
              >
                {strings.clearCompare}
              </button>
              <button
                type="button"
                onClick={() => setCompareOpen(true)}
                className="min-h-[36px] cursor-pointer rounded-lg bg-[#D4A373] px-4 text-xs font-semibold text-[#0B0F14] hover:bg-[#E6BE94]"
              >
                {strings.openComparison}
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="border-t border-white/10 bg-[#080C12] px-4 py-8 text-xs text-[#F5EFE6]/62 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="max-w-xl space-y-1">
            <p className="font-display text-sm font-semibold text-[#F5EFE6]">
              {strings.appName} — {strings.tagline}
            </p>
            <p className="text-[11px] leading-relaxed">{strings.aiDisclaimer}</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setHelplineOpen(true)}
              className="cursor-pointer hover:text-[#E6BE94]"
            >
              {strings.emergencyBtn}
            </button>
            <button
              type="button"
              onClick={() => setContributeOpen(true)}
              className="cursor-pointer hover:text-[#E6BE94]"
            >
              {strings.contributeBtn}
            </button>
            <button
              type="button"
              onClick={() => setFeedbackOpen(true)}
              className="cursor-pointer hover:text-[#E6BE94]"
            >
              {strings.feedbackBtn}
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="cursor-pointer hover:text-[#E6BE94]"
            >
              {strings.settingsTitle}
            </button>
          </div>
        </div>
      </footer>

      {scannerOpen && (
        <CameraScanner
          preferences={preferences}
          stringsOverride={dynamicStrings}
          initialMonument={activeMonument}
          localGlbPreview={localGlbPreview}
          translatedCards={translatedCards}
          onUpdatePreferences={updatePreferences}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenHelpline={() => setHelplineOpen(true)}
          onFpsReport={setMeasuredFps}
          onClearLocalGlb={() => setLocalGlbPreview(null)}
          onExit={() => {
            setScannerOpen(false);
            setActiveMonument(null);
            setLocalGlbPreview(null);
          }}
        />
      )}

      {privacyModalOpen && (
        <PrivacyConsentModal
          language={preferences.language}
          onAccept={handleAcceptPrivacyConsent}
          onDecline={() => {
            pendingScanAfterConsentRef.current = false;
            setPrivacyModalOpen(false);
          }}
        />
      )}

      {onboardingOpen && (
        <OnboardingOverlay
          language={preferences.language}
          onLanguageChange={(code) => updatePreferences({ language: code })}
          onDismiss={handleDismissOnboarding}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          preferences={preferences}
          stringsOverride={dynamicStrings}
          visionConfigured={visionConfigured}
          visionModel={visionModel}
          tripoConfigured={tripoConfigured}
          userEmail={user?.email ?? null}
          onUpdate={updatePreferences}
          onTestLocalGlb={handleTestLocalGlb}
          onClearLocalData={handleClearLocalData}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {helplineOpen && <HelplineDrawer onClose={() => setHelplineOpen(false)} />}

      {compareOpen && compareMonuments.length > 0 && (
        <MonumentComparisonDrawer
          monuments={compareMonuments}
          visitorProfile={preferences.visitorProfile}
          language={preferences.language}
          translatedCards={translatedCards}
          onRemove={(slug) =>
            setCompareSlugs((prev) => prev.filter((s) => s !== slug))
          }
          onLaunchAR={handleLaunchMonumentAR}
          onClose={() => setCompareOpen(false)}
        />
      )}

      {contributeOpen && (
        <ContributeModal
          userUid={user?.uid ?? null}
          onClose={() => setContributeOpen(false)}
        />
      )}

      {feedbackOpen && (
        <FeedbackModal
          userUid={user?.uid ?? null}
          visitorProfile={preferences.visitorProfile}
          measuredFps={measuredFps}
          loadTimeMs={loadTimeMsRef.current}
          onClose={() => setFeedbackOpen(false)}
        />
      )}
    </div>
  );
}
