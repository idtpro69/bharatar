import { useState } from 'react';
import { UploadCloud, X } from 'lucide-react';
import { CATEGORY_LABELS } from '../i18n/translations';
import { signInWithGoogle, submitContributionToCloud } from '../services/persistence';
import type { MonumentCategory } from '../types/heritage';

interface ContributeModalProps {
  userUid: string | null;
  onClose: () => void;
}

export function ContributeModal({ userUid, onClose }: ContributeModalProps) {
  const [name, setName] = useState('');
  const [stateOrUT, setStateOrUT] = useState('');
  const [category, setCategory] = useState<MonumentCategory>('temples');
  const [builtYear, setBuiltYear] = useState('');
  const [description, setDescription] = useState('');
  const [glbModelUrl, setGlbModelUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      if (!userUid) {
        await signInWithGoogle();
      }
      await submitContributionToCloud({
        name,
        stateOrUT,
        category,
        builtYear,
        description,
        glbModelUrl,
      });
      setFeedback({
        kind: 'ok',
        text: 'Thank you! Your monument submission has been saved for heritage review.',
      });
      setName('');
      setStateOrUT('');
      setBuiltYear('');
      setDescription('');
      setGlbModelUrl('');
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Submission could not be saved.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F14]/88 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contrib-title"
    >
      <div className="hud-panel-solid max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl p-6 text-[#F5EFE6] shadow-2xl thin-scroll">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2">
            <UploadCloud className="h-5 w-5 text-[#D4A373]" />
            <h2 id="contrib-title" className="font-display text-lg font-semibold">
              Contribute Monument / GLB
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#F5EFE6]/70 hover:bg-white/10"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4 text-sm">
          <div>
            <label className="block text-xs text-[#F5EFE6]/75">Monument Name *</label>
            <input
              required
              minLength={2}
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Modhera Sun Temple"
              className="mt-1 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2.5 text-[#F5EFE6] focus:border-[#D4A373] focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs text-[#F5EFE6]/75">State or UT *</label>
              <input
                required
                minLength={2}
                maxLength={64}
                value={stateOrUT}
                onChange={(e) => setStateOrUT(e.target.value)}
                placeholder="e.g., Gujarat"
                className="mt-1 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2.5 text-[#F5EFE6] focus:border-[#D4A373] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[#F5EFE6]/75">Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as MonumentCategory)}
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#0F172A] px-3 py-2.5 text-[#F5EFE6] focus:border-[#D4A373] focus:outline-none"
              >
                {(Object.keys(CATEGORY_LABELS) as MonumentCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#F5EFE6]/75">Built Year / Dynasty</label>
            <input
              maxLength={60}
              value={builtYear}
              onChange={(e) => setBuiltYear(e.target.value)}
              placeholder="e.g., 1026 CE · Chaulukya"
              className="mt-1 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2.5 text-[#F5EFE6] focus:border-[#D4A373] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#F5EFE6]/75">Historical Context & Notes *</label>
            <textarea
              required
              minLength={10}
              maxLength={1200}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Share architectural significance, conservation risks, or visitor accessibility notes..."
              className="mt-1 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2.5 text-[#F5EFE6] focus:border-[#D4A373] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#F5EFE6]/75">
              Optional Photogrammetry / LiDAR .glb URL
            </label>
            <input
              maxLength={400}
              value={glbModelUrl}
              onChange={(e) => setGlbModelUrl(e.target.value)}
              placeholder="https://example.org/models/monument.glb"
              className="mt-1 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2.5 text-[#F5EFE6] focus:border-[#D4A373] focus:outline-none"
            />
          </div>

          {feedback && (
            <p className={`text-xs ${feedback.kind === 'ok' ? 'text-[#E6BE94]' : 'text-red-300'}`}>
              {feedback.text}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-lg px-4 text-sm text-[#F5EFE6]/75 hover:bg-white/10"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[42px] rounded-lg bg-[#D4A373] px-5 text-sm font-semibold text-[#0B0F14] hover:bg-[#E6BE94] disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : userUid ? 'Submit Site' : 'Sign in & Submit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
