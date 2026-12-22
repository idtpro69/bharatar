import { useRef, useState } from 'react';
import { Box, LogIn, LogOut, ShieldCheck, Trash2, Upload, UserCheck, X } from 'lucide-react';
import { getCoreStrings } from '../i18n/translations';
import { signInWithGoogle, signOutAccount } from '../services/persistence';
import type { AppPreferences, Model3DProvider } from '../types/heritage';
import { LanguageSwitcher } from './LanguageSwitcher';

interface SettingsModalProps {
  preferences: AppPreferences;
  stringsOverride?: Record<string, string>;
  visionConfigured: boolean;
  visionModel: string;
  tripoConfigured: boolean;
  userEmail: string | null;
  onUpdate: (patch: Partial<AppPreferences>) => void;
  onTestLocalGlb: (file: File) => void;
  onClearLocalData: () => Promise<void>;
  onClose: () => void;
}

export function SettingsModal({
  preferences,
  stringsOverride,
  visionConfigured,
  visionModel,
  tripoConfigured,
  userEmail,
  onUpdate,
  onTestLocalGlb,
  onClearLocalData,
  onClose,
}: SettingsModalProps) {
  const strings = { ...getCoreStrings(preferences.language), ...(stringsOverride ?? {}) };
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const glbInputRef = useRef<HTMLInputElement | null>(null);

  const handleSignIn = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in could not be completed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signOutAccount();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-out failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F14]/88 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
    >
      <div className="hud-panel-solid flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl text-[#F5EFE6] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <h2 id="settings-title" className="font-display text-lg font-semibold">
            {strings.settingsTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-[#F5EFE6]/70 hover:bg-white/10 hover:text-[#F5EFE6]"
            aria-label={strings.closeBtn}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5 text-sm thin-scroll">
          {/* Visitor Profile */}
          <section>
            <p className="text-xs font-medium text-[#E6BE94]">Visitor Profile Mode</p>
            <p className="mt-0.5 text-xs text-[#F5EFE6]/65">
              Adapts ticket fees (Indian/OCI vs. International) and visitor etiquette guidance.
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onUpdate({ visitorProfile: 'indian' })}
                className={`min-h-[42px] cursor-pointer rounded-xl border px-3 text-xs font-semibold transition-colors ${
                  preferences.visitorProfile === 'indian'
                    ? 'border-[#D4A373] bg-[#D4A373]/18 text-[#F5EFE6]'
                    : 'border-white/15 bg-white/5 text-[#F5EFE6]/75 hover:border-white/30'
                }`}
              >
                {strings.citizenMode}
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ visitorProfile: 'international' })}
                className={`min-h-[42px] cursor-pointer rounded-xl border px-3 text-xs font-semibold transition-colors ${
                  preferences.visitorProfile === 'international'
                    ? 'border-[#D4A373] bg-[#D4A373]/18 text-[#F5EFE6]'
                    : 'border-white/15 bg-white/5 text-[#F5EFE6]/75 hover:border-white/30'
                }`}
              >
                {strings.intlMode}
              </button>
            </div>
          </section>

          {/* Searchable Global Language Switcher (125+ Languages) */}
          <section className="border-t border-white/10 pt-5">
            <p className="mb-2 text-xs font-medium text-[#E6BE94]">
              Global Language (22 Indian + 100+ World Languages)
            </p>
            <LanguageSwitcher
              value={preferences.language}
              onChange={(code) => onUpdate({ language: code })}
              variant="modal"
              ariaLabel="Select platform and voice language"
            />
          </section>

          {/* Recognition Mode */}
          <section className="border-t border-white/10 pt-5">
            <p className="text-xs font-medium text-[#E6BE94]">Monument Recognition Mode</p>
            <p className="mt-1 text-xs leading-relaxed text-[#F5EFE6]/68">
              {visionConfigured
                ? `Live server-side Vision AI (${visionModel}) is active. Switch to Demo Archive anytime.`
                : 'Demo Archive mode runs instantly with curated ASI & UNESCO records.'}
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onUpdate({ analysisMode: 'live' })}
                className={`min-h-[40px] cursor-pointer rounded-xl border px-3 text-xs font-semibold transition-colors ${
                  preferences.analysisMode === 'live'
                    ? 'border-[#D4A373] bg-[#D4A373]/18 text-[#F5EFE6]'
                    : 'border-white/15 bg-white/5 text-[#F5EFE6]/75 hover:border-white/30'
                }`}
              >
                Live Vision AI
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ analysisMode: 'demo' })}
                className={`min-h-[40px] cursor-pointer rounded-xl border px-3 text-xs font-semibold transition-colors ${
                  preferences.analysisMode === 'demo'
                    ? 'border-[#D4A373] bg-[#D4A373]/18 text-[#F5EFE6]'
                    : 'border-white/15 bg-white/5 text-[#F5EFE6]/75 hover:border-white/30'
                }`}
              >
                Demo Archive
              </button>
            </div>
          </section>

          {/* 3D Asset Pipeline & Local .GLB Preview */}
          <section className="space-y-3 border-t border-white/10 pt-5">
            <div className="flex items-center gap-2 text-xs font-medium text-[#E6BE94]">
              <Box className="h-4 w-4" />
              <span>3D Reconstruction Pipeline (.GLB / Draco)</span>
            </div>
            <p className="text-xs leading-relaxed text-[#F5EFE6]/68">
              Each monument strictly uses its own verified 3D asset or switches to Smart AR Overlay—zero reused models.{' '}
              {tripoConfigured
                ? 'Server 3D AI ready (Tripo3D).'
                : 'Optional server key (TRIPO_API_KEY) enables live photo-to-3D generation.'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'auto', label: 'Auto' },
                  { id: 'tripo', label: 'Tripo3D' },
                ] as { id: Model3DProvider; label: string }[]
              ).map((prov) => (
                <button
                  key={prov.id}
                  type="button"
                  onClick={() => onUpdate({ model3DProvider: prov.id })}
                  className={`min-h-[38px] cursor-pointer rounded-xl border px-2 text-xs font-semibold transition-colors ${
                    preferences.model3DProvider === prov.id
                      ? 'border-[#D4A373] bg-[#D4A373]/18 text-[#F5EFE6]'
                      : 'border-white/15 bg-white/5 text-[#F5EFE6]/75 hover:border-white/30'
                  }`}
                >
                  {prov.label}
                </button>
              ))}
            </div>

            <input
              ref={glbInputRef}
              type="file"
              accept=".glb,.gltf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                onTestLocalGlb(file);
                onClose();
              }}
              aria-label="Test local GLB or GLTF 3D model"
            />
            <button
              type="button"
              onClick={() => glbInputRef.current?.click()}
              className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#D4A373]/45 bg-[#D4A373]/10 px-4 text-xs font-semibold text-[#E6BE94] hover:bg-[#D4A373]/20"
            >
              <Upload className="h-4 w-4" />
              <span>Test Local .GLB (Blender / Polycam / Meshroom)</span>
            </button>
          </section>

          {/* Playback & Performance */}
          <section className="space-y-3 border-t border-white/10 pt-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#F5EFE6]">Auto-play Voice Guide</p>
                <p className="text-[11px] text-[#F5EFE6]/62">
                  Begin audio narration & live captions after monument detection.
                </p>
              </div>
              <input
                type="checkbox"
                checked={preferences.autoNarrate}
                onChange={(e) => onUpdate({ autoNarrate: e.target.checked })}
                className="h-5 w-5 accent-[#D4A373]"
                aria-label="Toggle auto-play voice guide"
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#F5EFE6]">Performance Mode (3D AR)</p>
                <p className="text-[11px] text-[#F5EFE6]/62">
                  Reduces shadow cost and pixel ratio for smoother frames on mid-range phones.
                </p>
              </div>
              <input
                type="checkbox"
                checked={preferences.performanceMode}
                onChange={(e) => onUpdate({ performanceMode: e.target.checked })}
                className="h-5 w-5 accent-[#D4A373]"
                aria-label="Toggle performance mode"
              />
            </div>
          </section>

          {/* Account Sync */}
          <section className="border-t border-white/10 pt-5">
            <p className="text-xs font-medium text-[#E6BE94]">Cloud Bookmarks & Contributions</p>
            {userEmail ? (
              <div className="mt-2.5 flex items-center justify-between gap-3 rounded-xl border border-white/12 bg-white/5 px-3.5 py-2.5">
                <div className="flex items-center gap-2 text-xs text-[#F5EFE6]">
                  <UserCheck className="h-4 w-4 shrink-0 text-[#D4A373]" />
                  <span className="truncate">{userEmail}</span>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={authBusy}
                  className="flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs text-[#F5EFE6]/85 hover:bg-white/10"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authBusy}
                className="mt-2.5 flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#D4A373]/40 bg-[#D4A373]/10 text-xs font-semibold text-[#E6BE94] hover:bg-[#D4A373]/20"
              >
                <LogIn className="h-4 w-4" />
                <span>{authBusy ? 'Signing in...' : 'Sign in with Google to sync bookmarks'}</span>
              </button>
            )}
            {authError && <p className="mt-1.5 text-xs text-red-300">{authError}</p>}
          </section>

          {/* DPDP Act Privacy Control */}
          <section className="border-t border-white/10 pt-5">
            <div className="flex items-center gap-2 text-xs font-medium text-[#E6BE94]">
              <ShieldCheck className="h-4 w-4" />
              <span>India DPDP Act Data Control</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#F5EFE6]/65">
              Camera frames are never stored on servers. You may revoke consent and clear cached
              translations, audio, bookmarks, and preferences anytime.
            </p>
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="mt-3 flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-red-400/35 bg-red-500/10 px-4 text-xs font-semibold text-red-200 hover:bg-red-500/20"
              >
                <Trash2 className="h-4 w-4" />
                <span>Clear Local Data &amp; Revoke Consent</span>
              </button>
            ) : (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await onClearLocalData();
                    setConfirmClear(false);
                    onClose();
                  }}
                  className="min-h-[38px] cursor-pointer rounded-lg bg-red-600 px-3.5 text-xs font-semibold text-white hover:bg-red-500"
                >
                  Confirm Wipe
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[38px] cursor-pointer rounded-lg px-3 text-xs text-[#F5EFE6]/75 hover:bg-white/10"
                >
                  {strings.cancelBtn}
                </button>
              </div>
            )}
          </section>
        </div>

        <div className="flex justify-end border-t border-white/10 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] cursor-pointer rounded-xl bg-[#D4A373] px-5 text-sm font-semibold text-[#0B0F14] hover:bg-[#E6BE94]"
          >
            {strings.doneBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
