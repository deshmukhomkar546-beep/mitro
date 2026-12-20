import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase.ts';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { trackEvent } from '../lib/analytics.ts';
import { getPasswordStrength } from '../shared/validation.ts';
import { useStore } from '../context/StoreContext.tsx';
import { ErrorBanner } from '../components/UI.tsx';

function AuthShell({ title, eyebrow, children }: { title: string; eyebrow: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-md px-4 py-14 sm:py-20">
      <div className="rounded-[2px] border border-[#E4DDD3] bg-white p-7 sm:p-9">
        <p className="text-[11px] uppercase tracking-[0.16em] text-[#6B645C]">{eyebrow}</p>
        <h1 className="mt-1 font-serif text-4xl font-medium text-[#1C1C1C]">{title}</h1>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}

function PasswordStrengthMeter({ password }: { password: string }) {
  if (!password) return null;
  const { score, label, checks } = getPasswordStrength(password);
  const barColor =
    score <= 1 ? 'bg-[#B03A2E]' : score === 2 ? 'bg-[#B4533A]' : score === 3 ? 'bg-[#9A813F]' : 'bg-[#4F7A5A]';
  return (
    <div className="mt-2">
      <div className="flex items-center justify-between text-[11px] text-[#6B645C]">
        <span>Strength</span>
        <span className="font-medium text-[#1C1C1C]">{label}</span>
      </div>
      <div className="mt-1 grid grid-cols-4 gap-1">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className={`h-1 ${n <= score ? barColor : 'bg-[#E4DDD3]'}`} />
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
        {checks.map((c) => (
          <span key={c.label} className={c.ok ? 'text-[#4F7A5A]' : 'text-[#6B645C]'}>
            {c.ok ? '✓' : '·'} {c.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function LoginPage() {
  const { refreshSession, pushToast } = useStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect') || '/account';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCountdown, setRetryCountdown] = useState(0);

  useEffect(() => {
    if (retryCountdown <= 0) return;
    const t = window.setInterval(() => setRetryCountdown((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(t);
  }, [retryCountdown]);

  const safeRedirect = redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/account';

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      });
      await refreshSession();
      trackEvent('login', { method: 'password' });
      pushToast('Welcome back to mitro.', 'success');
      navigate(safeRedirect, { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        if (err.status === 429 && err.retryAfter) setRetryCountdown(err.retryAfter);
      } else {
        setError('Unable to sign in right now. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setGoogleBusy(true);
    setError(null);
    try {
      const cred = await signInWithGoogle();
      const idToken = await cred.user.getIdToken();
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'X-Requested-With': 'mitro-web',
        },
        credentials: 'include',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.message ?? 'Google sign-in could not be verified.');
      }
      await refreshSession();
      trackEvent('login', { method: 'google' });
      pushToast('Signed in with Google.', 'success');
      navigate(safeRedirect, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in was cancelled.');
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <AuthShell eyebrow="Account" title="Sign in">
      {error && <ErrorBanner message={error} className="mb-4" />}

      <button
        type="button"
        disabled={googleBusy}
        onClick={handleGoogle}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-[2px] border border-[#1C1C1C] bg-white text-xs font-medium uppercase tracking-[0.12em] text-[#1C1C1C] transition-colors hover:bg-[#F7F3EE] disabled:opacity-60"
      >
        {googleBusy && <Loader2 className="h-4 w-4 animate-spin" />}
        Continue with Google
      </button>

      <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-[0.12em] text-[#6B645C]">
        <span className="h-px flex-1 bg-[#E4DDD3]" />
        or email
        <span className="h-px flex-1 bg-[#E4DDD3]" />
      </div>

      <form onSubmit={handleLogin} className="space-y-4">
        <div>
          <label htmlFor="login-email" className="text-xs text-[#6B645C]">Email</label>
          <input
            id="login-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm"
          />
        </div>
        <div>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="login-password" className="text-[#6B645C]">Password</label>
            <Link to="/forgot-password" className="text-[#3E4A3D] underline underline-offset-2">
              Forgot password?
            </Link>
          </div>
          <input
            id="login-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={loading || retryCountdown > 0}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[2px] bg-[#1C1C1C] text-xs font-medium uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#3E4A3D] disabled:opacity-50"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {retryCountdown > 0 ? `Try again in ${retryCountdown}s` : 'Sign in'}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-[#6B645C]">
        New to mitro?{' '}
        <Link to="/register" className="font-medium text-[#1C1C1C] underline underline-offset-4">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { refreshSession, pushToast } = useStore();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; fieldErrors?: Record<string, string> } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await apiRequest('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
          acceptTerms,
          honeypot: '',
        }),
      });
      await refreshSession();
      trackEvent('signup', { method: 'password' });
      pushToast('Account created. Check your email to verify before checkout.', 'success');
      navigate('/account', { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError({ message: err.message, fieldErrors: err.fieldErrors });
      } else {
        setError({ message: 'Unable to create account right now.' });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell eyebrow="Join mitro" title="Create account">
      {error && <ErrorBanner message={error.message} className="mb-4" />}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="reg-name" className="text-xs text-[#6B645C]">Full name</label>
          <input
            id="reg-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm"
          />
          {error?.fieldErrors?.name && <p className="mt-1 text-xs text-[#B03A2E]">{error.fieldErrors.name}</p>}
        </div>
        <div>
          <label htmlFor="reg-email" className="text-xs text-[#6B645C]">Email</label>
          <input
            id="reg-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm"
          />
          {error?.fieldErrors?.email && <p className="mt-1 text-xs text-[#B03A2E]">{error.fieldErrors.email}</p>}
        </div>
        <div>
          <label htmlFor="reg-phone" className="text-xs text-[#6B645C]">Mobile (optional, 10 digits)</label>
          <input
            id="reg-phone"
            type="tel"
            inputMode="numeric"
            maxLength={10}
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
            className="mt-1 w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm"
          />
          {error?.fieldErrors?.phone && <p className="mt-1 text-xs text-[#B03A2E]">{error.fieldErrors.phone}</p>}
        </div>
        <div>
          <label htmlFor="reg-password" className="text-xs text-[#6B645C]">Password</label>
          <input
            id="reg-password"
            type="password"
            required
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm"
          />
          <PasswordStrengthMeter password={password} />
          {error?.fieldErrors?.password && <p className="mt-1 text-xs text-[#B03A2E]">{error.fieldErrors.password}</p>}
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 pt-1 text-xs text-[#6B645C]">
          <input
            type="checkbox"
            required
            checked={acceptTerms}
            onChange={(e) => setAcceptTerms(e.target.checked)}
            className="mt-0.5 accent-[#3E4A3D]"
          />
          <span>
            I agree to the{' '}
            <Link to="/terms" className="text-[#1C1C1C] underline">Terms</Link> and{' '}
            <Link to="/privacy" className="text-[#1C1C1C] underline">Privacy Policy</Link>.
          </span>
        </label>

        <button
          type="submit"
          disabled={loading}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[2px] bg-[#1C1C1C] text-xs font-medium uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#3E4A3D] disabled:opacity-50"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          Create account
        </button>
      </form>
      <p className="mt-6 text-center text-xs text-[#6B645C]">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-[#1C1C1C] underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), honeypot: '' }),
      });
      setDone(res.message);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to process request.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell eyebrow="Recovery" title="Forgot password">
      {done ? (
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-[#4F7A5A]">{done}</p>
          <Link to="/login" className="inline-block text-xs font-medium uppercase tracking-[0.12em] text-[#1C1C1C] underline underline-offset-4">
            Back to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-sm text-[#6B645C]">
            Enter the email linked to your account. If found, we will send a single-use reset link valid for 30 minutes.
          </p>
          {error && <ErrorBanner message={error} />}
          <input
            type="email"
            required
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[2px] bg-[#1C1C1C] text-xs font-medium uppercase tracking-[0.14em] text-white disabled:opacity-50"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Send reset link
          </button>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell eyebrow="Security" title="Reset password">
      {done ? (
        <div className="space-y-4 text-center">
          <CheckCircle2 className="mx-auto h-9 w-9 text-[#4F7A5A]" />
          <p className="text-sm text-[#1C1C1C]">Your password has been updated and older sessions were signed out.</p>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="h-11 w-full rounded-[2px] bg-[#1C1C1C] text-xs uppercase tracking-[0.14em] text-white"
          >
            Sign in with new password
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <div>
            <label htmlFor="reset-pw" className="text-xs text-[#6B645C]">New password</label>
            <input
              id="reset-pw"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-[2px] border border-[#E4DDD3] bg-[#F7F3EE] px-3.5 py-2.5 text-sm"
            />
            <PasswordStrengthMeter password={password} />
          </div>
          <button
            type="submit"
            disabled={loading || !token}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[2px] bg-[#1C1C1C] text-xs font-medium uppercase tracking-[0.14em] text-white disabled:opacity-50"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Update password
          </button>
        </form>
      )}
    </AuthShell>
  );
}

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const { refreshSession } = useStore();
  const token = searchParams.get('token') ?? '';
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Verifying your email address...');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Verification link is missing a token.');
      return;
    }
    void apiRequest<{ message: string }>('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        setStatus('success');
        setMessage(res.message);
        await refreshSession();
      })
      .catch((err) => {
        setStatus('error');
        setMessage(err instanceof ApiClientError ? err.message : 'Unable to verify email link.');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  return (
    <AuthShell eyebrow="Verification" title={status === 'success' ? 'Email verified' : status === 'error' ? 'Link issue' : 'Verifying...'}>
      <p className={`text-sm leading-relaxed ${status === 'success' ? 'text-[#4F7A5A]' : status === 'error' ? 'text-[#B03A2E]' : 'text-[#6B645C]'}`}>
        {message}
      </p>
      <div className="mt-6 flex gap-3">
        <Link to="/checkout" className="rounded-[2px] bg-[#1C1C1C] px-5 py-2.5 text-xs uppercase tracking-[0.12em] text-white">
          Go to checkout
        </Link>
        <Link to="/" className="rounded-[2px] border border-[#E4DDD3] px-5 py-2.5 text-xs uppercase tracking-[0.12em] text-[#1C1C1C]">
          Home
        </Link>
      </div>
    </AuthShell>
  );
}
