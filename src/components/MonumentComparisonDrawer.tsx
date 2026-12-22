import { X } from 'lucide-react';
import { getCategoryLabel, getCoreStrings } from '../i18n/translations';
import type { TranslatedMonumentCard } from '../services/translationService';
import type { IndiaMonument, LanguageCode, VisitorProfileMode } from '../types/heritage';

interface MonumentComparisonDrawerProps {
  monuments: IndiaMonument[];
  visitorProfile: VisitorProfileMode;
  language: LanguageCode;
  translatedCards: Record<string, TranslatedMonumentCard>;
  onRemove: (slug: string) => void;
  onLaunchAR: (monument: IndiaMonument) => void;
  onClose: () => void;
}

export function MonumentComparisonDrawer({
  monuments,
  visitorProfile,
  language,
  translatedCards,
  onRemove,
  onLaunchAR,
  onClose,
}: MonumentComparisonDrawerProps) {
  const strings = getCoreStrings(language);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F14]/88 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={strings.compareTitle}
    >
      <div className="hud-panel-solid flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <h2 className="font-display text-lg font-semibold text-[#F5EFE6]">
            {strings.compareTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#F5EFE6]/70 hover:bg-white/10"
            aria-label={strings.closeBtn}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-5 thin-scroll">
          <div
            className="grid min-w-[640px] gap-4"
            style={{ gridTemplateColumns: `repeat(${monuments.length}, minmax(0, 1fr))` }}
          >
            {monuments.map((m) => {
              const tx = translatedCards[m.slug];
              return (
                <div
                  key={m.slug}
                  className="flex flex-col overflow-hidden rounded-xl border border-white/12 bg-white/[0.03]"
                >
                  <div className="relative h-36 bg-[#141D2B]">
                    <img
                      src={m.previewImage}
                      alt={tx?.name || m.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => onRemove(m.slug)}
                      className="absolute right-2 top-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[#0B0F14]/80 text-[#F5EFE6] hover:bg-[#D4A373] hover:text-[#0B0F14]"
                      aria-label={`Remove ${m.name}`}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col gap-3 p-4 text-xs">
                    <div>
                      <h3 className="font-display text-base font-semibold text-[#F5EFE6]">
                        {tx?.name || m.name}
                      </h3>
                      <p className="text-[#D4A373]">
                        {tx?.stateOrUT || m.stateOrUT} · {getCategoryLabel(m.category, language)}
                      </p>
                    </div>

                    <dl className="space-y-2 border-t border-white/10 pt-3 text-[#F5EFE6]/80">
                      <div>
                        <dt className="text-[11px] text-[#F5EFE6]/55">{strings.tabHistory}</dt>
                        <dd className="line-clamp-3">{tx?.historySummary || m.historySummary}</dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[#F5EFE6]/55">
                          {strings.entryFeesTitle} (
                          {visitorProfile === 'indian' ? strings.citizenShort : strings.intlShort})
                        </dt>
                        <dd className="font-mono tabular-nums text-[#E6BE94]">
                          {visitorProfile === 'indian'
                            ? `${m.visitorNorms.entryFeeIndian.cashless} ${strings.onlineLabel} · ${m.visitorNorms.entryFeeIndian.cash} ${strings.cashLabel}`
                            : `${m.visitorNorms.entryFeeForeign.cashless} ${strings.onlineLabel} (${m.visitorNorms.entryFeeForeign.usdRef})`}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[#F5EFE6]/55">{strings.timingsLabel}</dt>
                        <dd>{tx?.timings || m.visitorNorms.timings}</dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[#F5EFE6]/55">{strings.wheelchairOnly}</dt>
                        <dd>
                          {m.visitorNorms.wheelchairAccessible
                            ? strings.wheelchairYes
                            : strings.wheelchairLimited}
                        </dd>
                      </div>
                    </dl>

                    <button
                      type="button"
                      onClick={() => onLaunchAR(m)}
                      className="mt-auto min-h-[40px] w-full cursor-pointer rounded-lg bg-[#D4A373] font-semibold text-[#0B0F14] hover:bg-[#E6BE94]"
                    >
                      {strings.launchAR}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
