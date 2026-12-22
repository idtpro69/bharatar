import { Move, Ruler, Sun, X } from 'lucide-react';
import { getCoreStrings } from '../i18n/translations';
import type { LanguageCode } from '../types/heritage';
import { LanguageSwitcher } from './LanguageSwitcher';

interface OnboardingOverlayProps {
  language: LanguageCode;
  onLanguageChange: (code: LanguageCode) => void;
  onDismiss: () => void;
}

export function OnboardingOverlay({
  language,
  onLanguageChange,
  onDismiss,
}: OnboardingOverlayProps) {
  const strings = getCoreStrings(language);
  const isHindi = language === 'hi';

  const steps = isHindi
    ? [
        {
          icon: Sun,
          title: 'स्पष्ट प्रकाश में रहें',
          detail: 'अच्छी पहचान के लिए स्मारक के प्रमुख हिस्से को सीधे सूर्य के प्रकाश या स्पष्ट रोशनी में रखें।',
        },
        {
          icon: Ruler,
          title: 'सही दूरी बनाए रखें',
          detail: 'पूरे गुंबद, प्रवेश द्वार या नक्काशी वाले पहियों को फ्रेम में लेने के लिए थोड़ा पीछे हटें।',
        },
        {
          icon: Move,
          title: 'फोन धीरे-धीरे घुमाएँ',
          detail: '3D पुनर्निर्माण को बेहतर कोण से देखने के लिए धीरे से पैन करें या मॉडल को उंगली से घुमाएँ।',
        },
      ]
    : [
        {
          icon: Sun,
          title: 'Find clear lighting',
          detail:
            'Aim at a well-lit facade and avoid pointing directly into harsh backlight or glare.',
        },
        {
          icon: Ruler,
          title: 'Step back slightly',
          detail:
            'Keep the full dome, chariot wheels, or gateway inside the scanning reticle for best match accuracy.',
        },
        {
          icon: Move,
          title: 'Move slowly & explore',
          detail:
            'Steady your phone while capturing, then drag, pinch, or tilt to inspect the 3D reconstruction.',
        },
      ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F14]/88 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="hud-panel-solid w-full max-w-md rounded-2xl p-6 text-[#F5EFE6] shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="onboarding-title" className="font-display text-xl font-semibold text-[#F5EFE6]">
              {isHindi ? 'स्कैन करने के लिए 3 सरल कदम' : 'Before you scan'}
            </h2>
            <p className="mt-1 text-sm text-[#F5EFE6]/72">
              {isHindi
                ? 'सटीक AI पहचान और स्थिर AR अनुभव के लिए:'
                : 'Quick tips for accurate Vision AI recognition and steady AR alignment.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#F5EFE6]/70 hover:bg-white/10 hover:text-[#F5EFE6]"
            aria-label={strings.closeBtn}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Inline searchable language picker on onboarding screen */}
        <div className="mt-4">
          <LanguageSwitcher
            value={language}
            onChange={onLanguageChange}
            variant="modal"
            ariaLabel="Choose preferred language"
          />
        </div>

        <ol className="mt-5 space-y-4">
          {steps.map((step, idx) => {
            const Icon = step.icon;
            return (
              <li key={step.title} className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#D4A373]/30 bg-[#D4A373]/12 text-[#E6BE94]">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#F5EFE6]">
                    <span className="me-1.5 font-mono text-xs text-[#D4A373]">0{idx + 1}</span>
                    {step.title}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#F5EFE6]/72">{step.detail}</p>
                </div>
              </li>
            );
          })}
        </ol>

        <button
          type="button"
          onClick={onDismiss}
          className="mt-6 min-h-[44px] w-full cursor-pointer rounded-xl bg-[#D4A373] px-5 py-2.5 text-sm font-semibold text-[#0B0F14] transition-colors hover:bg-[#E6BE94]"
        >
          {strings.startScan}
        </button>
      </div>
    </div>
  );
}
