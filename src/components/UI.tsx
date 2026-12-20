import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Info, Loader2, Mail, RefreshCw, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { apiRequest, ApiClientError } from '../lib/api.ts';

export function ErrorBanner({
  message,
  requestId,
  onRetry,
  className = '',
}: {
  message: string;
  requestId?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      aria-live="assertive"
      className={`flex flex-wrap items-start justify-between gap-3 rounded-[3px] border border-[#B03A2E]/30 bg-[#B03A2E]/5 px-4 py-3 text-sm text-[#7D261D] ${className}`}
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B03A2E]" />
        <div>
          <p className="font-medium leading-snug">{message}</p>
          {requestId && (
            <p className="mt-0.5 font-mono text-[11px] text-[#7D261D]/80">Reference: {requestId}</p>
          )}
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-[3px] border border-[#B03A2E]/40 bg-white px-3 py-1.5 text-xs font-medium text-[#7D261D] transition-colors hover:bg-[#B03A2E]/10"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-[4px] border border-[#E4DDD3] bg-white text-[#6B645C]">
        {icon}
      </div>
      <h3 className="font-serif text-2xl font-medium text-[#1C1C1C]">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-[#6B645C]">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-6 rounded-[3px] bg-[#1C1C1C] px-6 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-white transition-colors hover:bg-[#3E4A3D]"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-5 gap-y-10 md:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="animate-pulse">
          <div className="aspect-[3/4] w-full rounded-[2px] bg-[#E8E1D7]" />
          <div className="mt-3 h-3 w-20 bg-[#E8E1D7]" />
          <div className="mt-2 h-4 w-3/4 bg-[#E8E1D7]" />
          <div className="mt-2 h-3.5 w-16 bg-[#E8E1D7]" />
        </div>
      ))}
    </div>
  );
}

export function ToastStack() {
  const { toasts, dismissToast } = useStore();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto flex items-start gap-2.5 rounded-[3px] border border-[#E4DDD3] bg-white px-4 py-3 text-sm text-[#1C1C1C] shadow-md animate-fade-in"
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#4F7A5A]" />
          ) : toast.tone === 'error' ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B03A2E]" />
          ) : (
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#3E4A3D]" />
          )}
          <span className="flex-1 leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="text-[#6B645C] transition-colors hover:text-[#1C1C1C]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function VerifyEmailBanner() {
  const { user, pushToast } = useStore();
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  if (!user || user.emailVerified) return null;

  const handleResend = async () => {
    if (sending || cooldown > 0) return;
    setSending(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/resend-verification', {
        method: 'POST',
      });
      pushToast(res.message, 'success');
      setCooldown(60);
      const timer = window.setInterval(() => {
        setCooldown((prev) => {
          if (prev <= 1) {
            window.clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (err) {
      pushToast(
        err instanceof ApiClientError ? err.message : 'Unable to send email right now.',
        'error',
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="border-b border-[#B4533A]/25 bg-[#F2E5DF] px-4 py-2.5 text-center text-xs text-[#1C1C1C]">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-3">
        <span className="inline-flex items-center gap-1.5">
          <Mail className="h-3.5 w-3.5 text-[#B4533A]" />
          Verify your email ({user.email}) before checking out. You can still browse and fill your bag.
        </span>
        <button
          type="button"
          onClick={handleResend}
          disabled={sending || cooldown > 0}
          className="inline-flex items-center gap-1 font-medium text-[#B4533A] underline underline-offset-4 transition-opacity disabled:opacity-50"
        >
          {sending && <Loader2 className="h-3 w-3 animate-spin" />}
          {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend email'}
        </button>
      </div>
    </div>
  );
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'An unexpected display error occurred.' };
  }

  componentDidCatch(error: Error) {
    console.error('UI ErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[60vh] flex-col items-center justify-center bg-[#F7F3EE] px-6 py-20 text-center">
          <p className="text-xs uppercase tracking-[0.16em] text-[#B4533A]">Temporary Issue</p>
          <h1 className="mt-3 font-serif text-4xl font-medium text-[#1C1C1C]">
            We hit an unexpected hiccup
          </h1>
          <p className="mt-3 max-w-md text-sm text-[#6B645C]">
            Your cart and account are safe. Reload this page to continue browsing mitro.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-7 rounded-[3px] bg-[#1C1C1C] px-6 py-3 text-xs font-medium uppercase tracking-[0.12em] text-white transition-colors hover:bg-[#3E4A3D]"
          >
            Reload page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
