import { useState } from 'react';
import { MapPin } from 'lucide-react';
import { getCategoryLabel, getCoreStrings } from '../i18n/translations';
import type { TranslatedMonumentCard } from '../services/translationService';
import type { IndiaMonument, LanguageCode } from '../types/heritage';

interface IndiaHeritageMapProps {
  monuments: IndiaMonument[];
  language: LanguageCode;
  translatedCards: Record<string, TranslatedMonumentCard>;
  onLaunchAR: (monument: IndiaMonument) => void;
}

// Equirectangular projection bounds for mainland India
const LNG_MIN = 67.5;
const LNG_MAX = 97.5;
const LAT_MIN = 7.5;
const LAT_MAX = 36.0;

function project(lat: number, lng: number): { x: number; y: number } {
  const x = ((lng - LNG_MIN) / (LNG_MAX - LNG_MIN)) * 380 + 30;
  const y = ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * 420 + 20;
  return { x, y };
}

export function IndiaHeritageMap({
  monuments,
  language,
  translatedCards,
  onLaunchAR,
}: IndiaHeritageMapProps) {
  const [selected, setSelected] = useState<IndiaMonument | null>(monuments[0] ?? null);
  const strings = getCoreStrings(language);
  const tx = selected ? translatedCards[selected.slug] : undefined;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr] items-stretch">
      <div className="relative overflow-hidden rounded-2xl border border-white/12 bg-[#0F172A]/80 p-4">
        <svg
          viewBox="0 0 440 460"
          className="h-[380px] w-full sm:h-[440px]"
          role="img"
          aria-label="Interactive Heritage Map of India plotting monument coordinates"
        >
          {[100, 180, 260, 340].map((lx) => (
            <line key={lx} x1={lx} y1={16} x2={lx} y2={444} stroke="rgba(212,163,115,0.08)" strokeWidth="1" />
          ))}
          {[90, 180, 270, 360].map((ly) => (
            <line key={ly} x1={20} y1={ly} x2={420} y2={ly} stroke="rgba(212,163,115,0.08)" strokeWidth="1" />
          ))}

          <path
            d="M150 38 L188 46 L210 88 L205 128 L250 156 L305 168 L355 150 L398 158 L385 186 L345 198 L335 224 L310 218 L292 252 L255 292 L226 355 L186 418 L158 408 L138 352 L114 294 L98 258 L62 232 L68 202 L92 184 L96 154 L118 118 L128 74 Z"
            fill="rgba(212,163,115,0.10)"
            stroke="rgba(212,163,115,0.42)"
            strokeWidth="1.5"
          />

          {monuments.map((m) => {
            const pt = project(m.coordinates.lat, m.coordinates.lng);
            const active = selected?.slug === m.slug;
            const pinName = translatedCards[m.slug]?.name || m.name;
            return (
              <g
                key={m.slug}
                onClick={() => setSelected(m)}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={`${pinName}, ${m.stateOrUT}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setSelected(m);
                }}
              >
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={active ? 11 : 6.5}
                  fill={active ? '#E6BE94' : '#D4A373'}
                  fillOpacity={active ? 1 : 0.85}
                  stroke="#0B0F14"
                  strokeWidth="2"
                />
                {active && (
                  <text
                    x={pt.x + 14}
                    y={pt.y + 4}
                    fill="#F5EFE6"
                    fontSize="12"
                    fontWeight="600"
                  >
                    {pinName}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-col rounded-2xl border border-white/12 bg-[#0F172A]/80 overflow-hidden">
        {selected ? (
          <>
            <img
              src={selected.previewImage}
              alt={tx?.name || selected.name}
              referrerPolicy="no-referrer"
              className="h-48 w-full object-cover"
            />
            <div className="flex flex-1 flex-col p-5">
              <p className="flex items-center gap-1.5 text-xs text-[#D4A373]">
                <MapPin className="h-3.5 w-3.5" />
                <span>{selected.district}, {tx?.stateOrUT || selected.stateOrUT}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {selected.coordinates.lat.toFixed(2)}°N, {selected.coordinates.lng.toFixed(2)}°E
                </span>
              </p>
              <h3 className="mt-1.5 font-display text-xl font-semibold text-[#F5EFE6]">
                {tx?.name || selected.name}
              </h3>
              <p className="mt-1 text-xs text-[#F5EFE6]/65">
                {getCategoryLabel(selected.category, language)} · {selected.protectionStatus}
                {selected.unescoYear ? ` (${selected.unescoYear})` : ''}
              </p>
              <p className="mt-3 flex-1 text-sm leading-relaxed text-[#F5EFE6]/80">
                {tx?.historySummary || selected.historySummary}
              </p>
              <button
                type="button"
                onClick={() => onLaunchAR(selected)}
                className="mt-5 min-h-[44px] w-full cursor-pointer rounded-xl bg-[#D4A373] px-5 text-sm font-semibold text-[#0B0F14] hover:bg-[#E6BE94]"
              >
                {strings.launchAR}
              </button>
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center p-8 text-sm text-[#F5EFE6]/60">
            {strings.noResults}
          </div>
        )}
      </div>
    </div>
  );
}
