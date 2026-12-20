import { useState } from 'react';
import { CheckCircle2, Loader2, Star, Upload, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { ErrorBanner } from './UI.tsx';

const CATEGORIES = ['Bug', 'Suggestion', 'Product', 'Delivery', 'Other'] as const;

export function FeedbackModal() {
  const { isFeedbackOpen, closeFeedback, feedbackOrderNumber, user } = useStore();
  const [rating, setRating] = useState(5);
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('Suggestion');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState(user?.email ?? '');
  const [screenshotName, setScreenshotName] = useState('');
  const [screenshotDataUrl, setScreenshotDataUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  if (!isFeedbackOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Please upload a PNG, JPG, or WebP screenshot.');
      return;
    }
    if (file.size > 200 * 1024) {
      setError('Screenshot must be under 200 KB.');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      setScreenshotName(file.name);
      setScreenshotDataUrl(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.readAsDataURL(file);
  };

  const resetAndClose = () => {
    setSubmitted(false);
    setError(null);
    setMessage('');
    setScreenshotName('');
    setScreenshotDataUrl('');
    closeFeedback();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (message.trim().length < 8) {
      setError('Share at least a short sentence so we know how to help.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await apiRequest('/api/feedback', {
        method: 'POST',
        body: JSON.stringify({
          rating,
          category,
          message: message.trim(),
          email: email.trim() || user?.email || '',
          orderNumber: feedbackOrderNumber || '',
          screenshotName,
          screenshotDataUrl,
          honeypot: '',
        }),
      });
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to send feedback right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Share feedback"
    >
      <div className="absolute inset-0 bg-[#1C1C1C]/45" onClick={resetAndClose} />
      <div className="relative w-full max-w-lg rounded-[4px] border border-[#E4DDD3] bg-[#F7F3EE] p-6 shadow-2xl sm:p-8 animate-fade-in">
        <button
          type="button"
          onClick={resetAndClose}
          aria-label="Close feedback form"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center text-[#6B645C] hover:text-[#1C1C1C]"
        >
          <X className="h-5 w-5" />
        </button>

        {submitted ? (
          <div className="py-8 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-[#4F7A5A]" />
            <h2 className="mt-4 font-serif text-3xl font-medium text-[#1C1C1C]">
              Thanks, we read every message
            </h2>
            <p className="mt-2 text-sm text-[#6B645C]">
              Your note helps our studio refine every garment and detail on mitro.
            </p>
            <button
              type="button"
              onClick={resetAndClose}
              className="mt-6 rounded-[3px] bg-[#1C1C1C] px-6 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-white hover:bg-[#3E4A3D]"
            >
              Back to shopping
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#B4533A]">Feedback</p>
              <h2 className="mt-1 font-serif text-3xl font-medium text-[#1C1C1C]">
                {feedbackOrderNumber ? `How was order ${feedbackOrderNumber}?` : 'Tell us what you think'}
              </h2>
            </div>

            {error && <ErrorBanner message={error} />}

            <div>
              <span className="text-xs font-medium uppercase tracking-[0.1em] text-[#6B645C]">
                Overall rating
              </span>
              <div className="mt-2 flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setRating(value)}
                    aria-label={`${value} out of 5 stars`}
                    className="flex h-10 w-10 items-center justify-center rounded-[2px] border border-[#E4DDD3] bg-white transition-colors hover:border-[#B4533A]"
                  >
                    <Star
                      className={`h-4 w-4 ${value <= rating ? 'fill-[#B4533A] text-[#B4533A]' : 'text-[#6B645C]'}`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="fb-category" className="text-xs font-medium uppercase tracking-[0.1em] text-[#6B645C]">
                Topic
              </label>
              <select
                id="fb-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as (typeof CATEGORIES)[number])}
                className="mt-1.5 w-full rounded-[3px] border border-[#E4DDD3] bg-white px-3.5 py-2.5 text-sm text-[#1C1C1C]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="fb-message" className="text-xs font-medium uppercase tracking-[0.1em] text-[#6B645C]">
                Your message
              </label>
              <textarea
                id="fb-message"
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Share details on fit, delivery, a bug, or something you'd love to see..."
                className="mt-1.5 w-full rounded-[3px] border border-[#E4DDD3] bg-white px-3.5 py-2.5 text-sm text-[#1C1C1C]"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="fb-email" className="text-xs font-medium uppercase tracking-[0.1em] text-[#6B645C]">
                  Email (optional)
                </label>
                <input
                  id="fb-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1.5 w-full rounded-[3px] border border-[#E4DDD3] bg-white px-3.5 py-2.5 text-sm text-[#1C1C1C]"
                />
              </div>

              <div>
                <span className="text-xs font-medium uppercase tracking-[0.1em] text-[#6B645C]">
                  Screenshot (optional)
                </span>
                <label className="mt-1.5 flex h-[42px] cursor-pointer items-center gap-2 rounded-[3px] border border-dashed border-[#CBBFAF] bg-white px-3 text-xs text-[#6B645C] hover:border-[#3E4A3D]">
                  <Upload className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{screenshotName || 'PNG/JPG up to 200 KB'}</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleFileChange} className="sr-only" />
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={resetAndClose}
                className="rounded-[3px] border border-[#E4DDD3] bg-white px-4 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#1C1C1C] hover:bg-[#EDE7DE]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-[3px] bg-[#B4533A] px-5 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-white transition-colors hover:bg-[#96422C] disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Send feedback
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
