import { AlertTriangle, Layers, Sparkles, Volume2 } from 'lucide-react';
import { getLanguageInfo } from '../data/languages';
import type {
  ArchitecturalPart,
  BoundingBox2D,
  ConservationRiskLevel,
  LanguageCode,
} from '../types/heritage';

export interface SmartOverlayPin {
  index: number;
  title: string;
  description: string;
  box2d: BoundingBox2D;
  isDamagedOrRestorable: boolean;
}

interface SmartAROverlayProps {
  name: string;
  era: string;
  architecturalStyle: string;
  conservationRiskLevel: ConservationRiskLevel;
  parts: ArchitecturalPart[];
  language: LanguageCode;
  restorationBlend: number; // 0 = Before (current photo), 100 = Restored highlight
  selectedPinIndex: number | null;
  onSelectPin: (pin: SmartOverlayPin | null) => void;
  onListenGuide: () => void;
  onRestorationBlendChange: (val: number) => void;
  isGenerating3D?: boolean;
  generationProgress?: number;
  generationStatusLabel?: string;
}

const FALLBACK_BOXES: BoundingBox2D[] = [
  [180, 340, 440, 660],
  [440, 170, 740, 450],
  [440, 550, 740, 830],
  [660, 310, 880, 690],
];

const RISK_STYLES: Record<ConservationRiskLevel, { badge: string; dot: string }> = {
  Low: {
    badge: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
    dot: 'bg-emerald-400',
  },
  Moderate: {
    badge: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
    dot: 'bg-amber-400',
  },
  High: {
    badge: 'border-orange-400/45 bg-orange-500/15 text-orange-200',
    dot: 'bg-orange-400',
  },
  Critical: {
    badge: 'border-red-400/50 bg-red-500/20 text-red-200',
    dot: 'bg-red-400',
  },
};

export function SmartAROverlay({
  name,
  era,
  architecturalStyle,
  conservationRiskLevel,
  parts,
  language,
  restorationBlend,
  selectedPinIndex,
  onSelectPin,
  onListenGuide,
  onRestorationBlendChange,
  isGenerating3D = false,
  generationProgress = 0,
  generationStatusLabel,
}: SmartAROverlayProps) {
  const langInfo = getLanguageInfo(language);
  const pins: SmartOverlayPin[] = parts.slice(0, 5).map((part, idx) => ({
    index: idx,
    title: part.title,
    description: part.description,
    box2d: part.box2d ?? FALLBACK_BOXES[idx % FALLBACK_BOXES.length],
    isDamagedOrRestorable: Boolean(part.isDamagedOrRestorable),
  }));

  const restorablePins = pins.filter((p) => p.isDamagedOrRestorable);
  const highlightTargets = restorablePins.length > 0 ? restorablePins : pins.slice(0, 1);
  const restoreOpacity = Math.max(0, Math.min(1, restorationBlend / 100));
  const riskStyle = RISK_STYLES[conservationRiskLevel] || RISK_STYLES.Moderate;

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      dir={langInfo.dir}
    >
      {/* Subtle AR Structural Scan Grid & Corner Brackets (Zero fake 3D cubes/meshes) */}
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <pattern id="bharatar-ar-grid" width="80" height="80" patternUnits="userSpaceOnUse">
            <path
              d="M 80 0 L 0 0 0 80"
              fill="none"
              stroke="rgba(212, 163, 115, 0.08)"
              strokeWidth="1"
            />
          </pattern>
          <linearGradient id="bharatar-restore-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="rgba(246, 206, 134, 0.42)" />
            <stop offset="100%" stopColor="rgba(212, 163, 115, 0.16)" />
          </linearGradient>
        </defs>

        <rect width="1000" height="1000" fill="url(#bharatar-ar-grid)" opacity="0.7" />

        {/* Corner framing brackets */}
        <path
          d="M 70 150 L 70 110 L 115 110 M 885 110 L 930 110 L 930 150 M 70 740 L 70 780 L 115 780 M 885 780 L 930 780 L 930 740"
          fill="none"
          stroke="rgba(212, 163, 115, 0.55)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {/* Before / Restored translucent golden structural restoration overlay */}
        {restoreOpacity > 0.02 &&
          highlightTargets.map((pin) => {
            const [ymin, xmin, ymax, xmax] = pin.box2d;
            return (
              <g key={`restore-${pin.index}`} opacity={restoreOpacity}>
                <rect
                  x={xmin}
                  y={ymin}
                  width={Math.max(40, xmax - xmin)}
                  height={Math.max(40, ymax - ymin)}
                  rx={12}
                  fill="url(#bharatar-restore-grad)"
                  stroke="rgba(246, 206, 134, 0.9)"
                  strokeWidth="2.5"
                  strokeDasharray="10 6"
                />
                {/* Fine architectural alignment crosshairs */}
                <line
                  x1={(xmin + xmax) / 2}
                  y1={ymin}
                  x2={(xmin + xmax) / 2}
                  y2={ymax}
                  stroke="rgba(255, 232, 185, 0.45)"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
                <line
                  x1={xmin}
                  y1={(ymin + ymax) / 2}
                  x2={xmax}
                  y2={(ymin + ymax) / 2}
                  stroke="rgba(255, 232, 185, 0.45)"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
              </g>
            );
          })}

        {/* Sleek leader lines connecting each bounding box corner to its callout pin */}
        {pins.map((pin) => {
          const [ymin, xmin, ymax, xmax] = pin.box2d;
          const cx = (xmin + xmax) / 2;
          const cy = (ymin + ymax) / 2;
          const isSelected = selectedPinIndex === pin.index;
          return (
            <g key={`leader-${pin.index}`}>
              <rect
                x={xmin}
                y={ymin}
                width={Math.max(30, xmax - xmin)}
                height={Math.max(30, ymax - ymin)}
                rx={8}
                fill="none"
                stroke={
                  isSelected
                    ? 'rgba(246, 206, 134, 0.95)'
                    : pin.isDamagedOrRestorable
                    ? 'rgba(251, 191, 36, 0.48)'
                    : 'rgba(245, 239, 230, 0.25)'
                }
                strokeWidth={isSelected ? 2.5 : 1.2}
                strokeDasharray={isSelected ? undefined : '6 6'}
              />
              <circle
                cx={cx}
                cy={cy}
                r={isSelected ? 6 : 4}
                fill={pin.isDamagedOrRestorable ? '#FBBF24' : '#D4A373'}
              />
            </g>
          );
        })}
      </svg>

      {/* Interactive Tap-to-Speak Spatial Callout Pins */}
      {pins.map((pin) => {
        const [ymin, xmin, ymax, xmax] = pin.box2d;
        const leftPct = Math.max(10, Math.min(90, (xmin + xmax) / 20));
        const topPct = Math.max(16, Math.min(68, (ymin + ymax) / 20));
        const isSelected = selectedPinIndex === pin.index;

        return (
          <button
            key={`pin-${pin.index}`}
            type="button"
            onClick={() => onSelectPin(isSelected ? null : pin)}
            style={{ left: `${leftPct}%`, top: `${topPct}%` }}
            className={`pointer-events-auto absolute flex -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-semibold shadow-lg transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D4A373] ${
              isSelected
                ? 'border-[#F5EFE6] bg-[#D4A373] text-[#0B0F14]'
                : pin.isDamagedOrRestorable
                ? 'border-amber-300/80 bg-[#0F172A]/88 text-amber-100 hover:bg-[#1E293B]'
                : 'border-[#D4A373]/75 bg-[#0F172A]/88 text-[#F5EFE6] hover:bg-[#1E293B]'
            }`}
            aria-label={`Inspect and listen to ${pin.title}`}
          >
            <span className="font-mono text-[11px] tabular-nums">{pin.index + 1}</span>
            <span className="hidden max-w-[140px] truncate sm:inline">{pin.title}</span>
          </button>
        );
      })}

      {/* Floating AR Holo-Card (Compact top-end card so camera view remains unobstructed) */}
      <div className="pointer-events-auto absolute end-3 top-16 z-20 hidden w-72 rounded-2xl border border-[#D4A373]/35 bg-[#0B0F14]/88 p-4 shadow-2xl md:block">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[#D4A373]">{architecturalStyle}</p>
            <h3 className="truncate font-display text-sm font-semibold text-[#F5EFE6]">{name}</h3>
            <p className="truncate text-[11px] text-[#F5EFE6]/65">{era}</p>
          </div>
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${riskStyle.badge}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${riskStyle.dot}`} />
            {conservationRiskLevel} Risk
          </span>
        </div>

        {/* Before / Restored Slider */}
        <div className="mt-3 space-y-1 border-t border-white/10 pt-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1 text-[#F5EFE6]/78">
              <Layers className="h-3 w-3 text-[#D4A373]" />
              Before / Restored Overlay
            </span>
            <span className="font-mono tabular-nums text-[#E6BE94]">{restorationBlend}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={restorationBlend}
            onChange={(e) => onRestorationBlendChange(Number(e.target.value))}
            className="heritage-slider w-full"
            aria-label="Before and Restored highlight blend"
          />
          {restorablePins.length > 0 && (
            <p className="flex items-center gap-1 text-[10px] text-amber-200/85">
              <AlertTriangle className="h-3 w-3 shrink-0" />
              {restorablePins.length} restorable region{restorablePins.length > 1 ? 's' : ''} highlighted
            </p>
          )}
        </div>

        {/* Async AI 3D Generation Progress inside Holo-Card */}
        {isGenerating3D && (
          <div className="mt-3 rounded-xl border border-[#D4A373]/40 bg-[#D4A373]/10 p-2.5">
            <div className="flex items-center justify-between text-[11px] text-[#E6BE94]">
              <span className="flex items-center gap-1 font-medium">
                <Sparkles className="h-3.5 w-3.5" />
                {generationStatusLabel || 'Generating exact 3D mesh...'}
              </span>
              <span className="font-mono tabular-nums">{generationProgress}%</span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full bg-[#D4A373] transition-all duration-300"
                style={{ width: `${Math.max(4, generationProgress)}%` }}
              />
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onListenGuide}
          className="mt-3 flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#D4A373] px-3 text-xs font-semibold text-[#0B0F14] hover:bg-[#E6BE94]"
        >
          <Volume2 className="h-3.5 w-3.5" />
          <span>Listen (Voice Guide)</span>
        </button>
      </div>
    </div>
  );
}
