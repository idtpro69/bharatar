import { ShieldCheck, X } from 'lucide-react';
import { getCoreStrings } from '../i18n/translations';
import type { LanguageCode } from '../types/heritage';

interface PrivacyConsentModalProps {
  language: LanguageCode;
  onAccept: () => void;
  onDecline: () => void;
}

export function PrivacyConsentModal({ language, onAccept, onDecline }: PrivacyConsentModalProps) {
  const strings = getCoreStrings(language);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F14]/90 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dpdp-title"
    >
      <div className="hud-panel-solid w-full max-w-md rounded-2xl p-6 text-[#F5EFE6] shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-6 w-6 text-[#D4A373]" />
            <h2 id="dpdp-title" className="font-display text-lg font-semibold">
              {strings.privacyTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onDecline}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#F5EFE6]/70 hover:bg-white/10"
            aria-label={strings.cancelBtn}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-[#F5EFE6]/82">
          In accordance with India’s <strong>Digital Personal Data Protection (DPDP) Act</strong>,
          BharatAR requests access to your device camera solely to identify architectural monuments
          and anchor 3D reconstructions in real time.
        </p>

        <ul className="mt-4 space-y-2 border-t border-white/10 pt-4 text-xs leading-relaxed text-[#F5EFE6]/76">
          <li>• Captured frames are processed ephemerally for Vision AI recognition.</li>
          <li>• Camera images are <strong>never permanently stored or archived</strong> on servers.</li>
          <li>• You can revoke preferences and clear saved local data anytime in Settings.</li>
        </ul>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onDecline}
            className="min-h-[44px] cursor-pointer rounded-xl px-4 text-sm font-medium text-[#F5EFE6]/80 hover:bg-white/10"
          >
            {strings.cancelBtn}
          </button>
          <button
            type="button"
            onClick={onAccept}
            className="min-h-[44px] cursor-pointer rounded-xl bg-[#D4A373] px-5 text-sm font-semibold text-[#0B0F14] hover:bg-[#E6BE94]"
          >
            {strings.acceptCameraBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
