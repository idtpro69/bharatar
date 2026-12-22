import { useState } from 'react';
import { Star, X } from 'lucide-react';
import { signInWithGoogle, submitFeedbackToCloud } from '../services/persistence';
import type { VisitorProfileMode } from '../types/heritage';

interface FeedbackModalProps {
  userUid: string | null;
  visitorProfile: VisitorProfileMode;
  measuredFps: number;
  loadTimeMs: number;
  onClose: () => void;
}

export function FeedbackModal({
  userUid,
  visitorProfile,
  measuredFps,
  loadTimeMs,
  onClose,
}: FeedbackModalProps) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusMsg(null);
    try {
      if (!userUid) {
        await signInWithGoogle();
      }
      await submitFeedbackToCloud({
        rating,
        fps: measuredFps,
        loadTimeMs,
        visitorProfile,
        comment,
      });
      setStatusMsg('Thank you for evaluating BharatAR! Your survey response was saved.');
      setComment('');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to save feedback right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F14]/88 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-title"
    >
      <div className="hud-panel-solid w-full max-w-md rounded-2xl p-6 text-[#F5EFE6] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
          <h2 id="feedback-title" className="font-display text-lg font-semibold">
            Evaluate BharatAR
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#F5EFE6]/70 hover:bg-white/10"
            aria-label="Close feedback modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <p className="text-xs text-[#F5EFE6]/75">Overall Heritage & WebAR Experience</p>
            <div className="mt-2 flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="p-1 text-[#D4A373]"
                  aria-label={`Rate ${star} out of 5`}
                >
                  <Star
                    className={`h-7 w-7 ${star <= rating ? 'fill-[#D4A373]' : 'opacity-35'}`}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-4 text-xs text-[#F5EFE6]/65 font-mono tabular-nums">
            <span>AR FPS: {measuredFps}</span>
            <span>Load: {(loadTimeMs / 1000).toFixed(2)}s</span>
          </div>

          <div>
            <label className="block text-xs text-[#F5EFE6]/75">Suggestions (optional)</label>
            <textarea
              maxLength={800}
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share feedback on AR accuracy, languages, or accessibility..."
              className="mt-1 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-[#F5EFE6] focus:border-[#D4A373] focus:outline-none"
            />
          </div>

          {statusMsg && <p className="text-xs text-[#E6BE94]">{statusMsg}</p>}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-lg px-4 text-xs text-[#F5EFE6]/75 hover:bg-white/10"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[40px] rounded-lg bg-[#D4A373] px-5 text-xs font-semibold text-[#0B0F14] hover:bg-[#E6BE94] disabled:opacity-60"
            >
              {submitting ? 'Saving...' : userUid ? 'Submit Feedback' : 'Sign in & Submit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
