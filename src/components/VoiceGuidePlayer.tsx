import { Pause, Play, RotateCcw, Square, Volume2 } from 'lucide-react';
import type { ActiveVoiceEngine } from '../services/voiceEngine';
import type { SpeechSpeedRate } from '../types/heritage';

export type VoicePlaybackState = 'idle' | 'loading' | 'playing' | 'paused';

interface VoiceGuidePlayerProps {
  playbackState: VoicePlaybackState;
  engine: ActiveVoiceEngine | null;
  captionText: string;
  noticeText?: string | null;
  speedRate: SpeechSpeedRate;
  labels: {
    voiceGuide: string;
    pause: string;
    resume: string;
    preparing: string;
    caption: string;
  };
  onPlayPause: () => void;
  onStop: () => void;
  onReplay: () => void;
  onSpeedChange: (rate: SpeechSpeedRate) => void;
}

const ENGINE_LABEL: Record<ActiveVoiceEngine, string> = {
  'studio-ai': 'Studio AI Voice',
  bhashini: 'BHASHINI Voice',
  device: 'Device Voice',
};

const SPEEDS: SpeechSpeedRate[] = [0.75, 1, 1.25, 1.5];

export function VoiceGuidePlayer({
  playbackState,
  engine,
  captionText,
  noticeText,
  speedRate,
  labels,
  onPlayPause,
  onStop,
  onReplay,
  onSpeedChange,
}: VoiceGuidePlayerProps) {
  const showCaptions =
    playbackState === 'playing' || playbackState === 'paused' || playbackState === 'loading';

  return (
    <div className="space-y-2">
      {/* Synchronized High-Contrast Live Captions */}
      {showCaptions && (
        <div
          className="hud-panel-solid rounded-xl border border-[#D4A373]/45 px-4 py-2.5 text-center text-xs sm:text-sm leading-relaxed text-[#F5EFE6] shadow-lg"
          aria-live="polite"
        >
          <span className="me-2 inline-block font-mono text-[10px] uppercase tracking-wider text-[#D4A373]">
            {labels.caption}
          </span>
          <span>{captionText || labels.preparing}</span>
          {noticeText && (
            <p className="mt-1 text-[11px] text-amber-200">{noticeText}</p>
          )}
        </div>
      )}

      {/* Accessible Audio Controls Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onPlayPause}
          className="flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#D4A373]/45 bg-[#D4A373]/14 px-3 text-[11px] font-semibold text-[#E6BE94] hover:bg-[#D4A373]/24"
        >
          {playbackState === 'playing' ? (
            <Pause className="h-3.5 w-3.5" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          <span>
            {playbackState === 'loading'
              ? labels.preparing
              : playbackState === 'playing'
              ? labels.pause
              : playbackState === 'paused'
              ? labels.resume
              : labels.voiceGuide}
          </span>
        </button>

        {playbackState !== 'idle' && (
          <>
            <button
              type="button"
              onClick={onStop}
              className="flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-lg border border-white/15 text-[#F5EFE6]/80 hover:bg-white/10"
              aria-label="Stop narration"
            >
              <Square className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onReplay}
              className="flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-lg border border-white/15 text-[#F5EFE6]/80 hover:bg-white/10"
              aria-label="Replay narration"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </>
        )}

        <div
          className="flex items-center gap-0.5 rounded-lg border border-white/12 p-0.5"
          role="group"
          aria-label="Playback speed"
        >
          {SPEEDS.map((rate) => (
            <button
              key={rate}
              type="button"
              onClick={() => onSpeedChange(rate)}
              className={`cursor-pointer rounded px-1.5 py-1 font-mono text-[10px] ${
                speedRate === rate
                  ? 'bg-[#D4A373] font-semibold text-[#0B0F14]'
                  : 'text-[#F5EFE6]/65 hover:text-[#F5EFE6]'
              }`}
              aria-pressed={speedRate === rate}
            >
              {rate}x
            </button>
          ))}
        </div>

        {engine && playbackState !== 'idle' && (
          <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[10px] text-[#E6BE94]">
            <Volume2 className="h-3 w-3" />
            <span>{ENGINE_LABEL[engine]}</span>
          </span>
        )}
      </div>
    </div>
  );
}
