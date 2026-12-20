import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext.tsx';

export function CookieBanner() {
  const { consent, updateConsent } = useStore();
  if (consent !== null) return null;

  return (
    <div
      role="region"
      aria-label="Cookie preferences"
      className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-2xl rounded-[4px] border border-[#E4DDD3] bg-white p-5 shadow-xl sm:flex sm:items-center sm:justify-between sm:gap-6"
    >
      <div className="text-xs leading-relaxed text-[#6B645C]">
        <p className="font-medium text-[#1C1C1C]">Privacy &amp; analytics preferences</p>
        <p className="mt-1">
          We use essential cookies for sign-in and your bag. Optional privacy-friendly analytics only load if you accept. Read our{' '}
          <Link to="/privacy" className="text-[#1C1C1C] underline underline-offset-2">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
      <div className="mt-4 flex shrink-0 items-center gap-2.5 sm:mt-0">
        <button
          type="button"
          onClick={() => updateConsent('rejected')}
          className="rounded-[3px] border border-[#E4DDD3] px-4 py-2 text-xs font-medium uppercase tracking-[0.1em] text-[#1C1C1C] transition-colors hover:bg-[#F7F3EE]"
        >
          Reject
        </button>
        <button
          type="button"
          onClick={() => updateConsent('accepted')}
          className="rounded-[3px] bg-[#1C1C1C] px-4 py-2 text-xs font-medium uppercase tracking-[0.1em] text-white transition-colors hover:bg-[#3E4A3D]"
        >
          Accept
        </button>
      </div>
    </div>
  );
}
