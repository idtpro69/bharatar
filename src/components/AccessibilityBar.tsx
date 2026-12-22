import { Eye, Sparkles } from 'lucide-react';
import { getCoreStrings } from '../i18n/translations';
import type { AppPreferences, FontSizeScale } from '../types/heritage';

interface AccessibilityBarProps {
  skipLabel: string;
  preferences: AppPreferences;
  onUpdate: (patch: Partial<AppPreferences>) => void;
}

export function AccessibilityBar({ skipLabel, preferences, onUpdate }: AccessibilityBarProps) {
  const strings = getCoreStrings(preferences.language);
  const sizes: { key: FontSizeScale; label: string }[] = [
    { key: 'sm', label: 'A-' },
    { key: 'md', label: 'A' },
    { key: 'lg', label: 'A+' },
  ];

  return (
    <div
      className="border-b border-white/10 bg-[#080C12] text-xs text-[#F5EFE6]/82"
      role="region"
      aria-label="Accessibility controls"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 sm:px-6">
        <a
          href="#main-content"
          className="underline-offset-2 hover:text-[#E6BE94] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D4A373]"
        >
          {skipLabel}
        </a>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1" role="group" aria-label="Text size">
            {sizes.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => onUpdate({ fontSize: s.key })}
                className={`min-h-[26px] rounded px-1.5 font-mono text-[11px] font-medium transition-colors ${
                  preferences.fontSize === s.key
                    ? 'bg-[#D4A373] text-[#0B0F14]'
                    : 'text-[#F5EFE6]/75 hover:bg-white/10 hover:text-[#F5EFE6]'
                }`}
                aria-pressed={preferences.fontSize === s.key}
              >
                {s.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onUpdate({ highContrast: !preferences.highContrast })}
            className={`flex min-h-[26px] items-center gap-1 rounded px-2 text-[11px] font-medium transition-colors ${
              preferences.highContrast
                ? 'bg-[#F5EFE6] text-[#0B0F14]'
                : 'text-[#F5EFE6]/75 hover:bg-white/10 hover:text-[#F5EFE6]'
            }`}
            aria-pressed={preferences.highContrast}
          >
            <Eye className="h-3 w-3" />
            <span>{strings.highContrast}</span>
          </button>

          <button
            type="button"
            onClick={() => onUpdate({ dyslexiaFont: !preferences.dyslexiaFont })}
            className={`min-h-[26px] rounded px-2 text-[11px] font-medium transition-colors ${
              preferences.dyslexiaFont
                ? 'bg-[#D4A373] text-[#0B0F14]'
                : 'text-[#F5EFE6]/75 hover:bg-white/10 hover:text-[#F5EFE6]'
            }`}
            aria-pressed={preferences.dyslexiaFont}
          >
            {strings.readableFont}
          </button>

          <button
            type="button"
            onClick={() => onUpdate({ reducedMotion: !preferences.reducedMotion })}
            className={`flex min-h-[26px] items-center gap-1 rounded px-2 text-[11px] font-medium transition-colors ${
              preferences.reducedMotion
                ? 'bg-[#D4A373] text-[#0B0F14]'
                : 'text-[#F5EFE6]/75 hover:bg-white/10 hover:text-[#F5EFE6]'
            }`}
            aria-pressed={preferences.reducedMotion}
          >
            <Sparkles className="h-3 w-3" />
            <span>{strings.reduceMotion}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
