import React, { useState } from 'react';
import { Building2, CheckCircle2, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useBuildTrack } from '../context/BuildTrackContext';

export function AuthGate() {
  const { signInWithGoogle, unauthorizedEmail, authLoading } = useBuildTrack();
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleLogin = async () => {
    setErrorMsg(null);
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign-in could not be completed.';
      if (message.includes('popup-closed-by-user') || message.includes('cancelled-popup-request')) {
        // User dismissed Google account chooser
      } else if (message.includes('popup-blocked')) {
        setErrorMsg(
          'Your browser blocked the Google Sign-In popup. Please allow popups for this site and click Sign In again.'
        );
      } else {
        setErrorMsg(message);
      }
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#141619] relative flex flex-col items-center justify-center p-4 sm:p-6 overflow-hidden">
      {/* Subtle architectural background texture */}
      <img
        src="/src/assets/images/site_rcc_structure_1795710026411.jpg"
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-12 pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#141619]/90 via-[#141619]/92 to-[#0e1013] pointer-events-none" />

      <div className="relative z-10 w-full max-w-md space-y-5">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-600 flex items-center justify-center text-white shadow-lg shadow-amber-950/40">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="text-left">
              <div className="text-xl font-bold tracking-tight text-white leading-none">BuildTrack</div>
              <div className="text-[11px] font-medium text-amber-500 mt-1">
                Private Construction Management ERP
              </div>
            </div>
          </div>
        </div>

        {/* Centered Partner Login Card (Always Above the Fold) */}
        <div className="bg-white border border-slate-200/90 rounded-2xl shadow-2xl overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-slate-900 text-amber-500 flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <h1 className="text-base font-bold text-slate-900 leading-tight">Partner Sign In</h1>
                <p className="text-xs text-slate-500 mt-0.5">Restricted two-partner workspace</p>
              </div>
            </div>
            <span className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1 whitespace-nowrap">
              <ShieldCheck className="w-3.5 h-3.5" />
              Private
            </span>
          </div>

          <div className="p-6 space-y-5">
            <p className="text-xs text-slate-600 leading-relaxed">
              Sign in with one of the <strong className="text-slate-900">two authorized partner Gmail accounts</strong>{' '}
              to unlock the live BuildTrack dashboard, financial ledgers, daily site progress, inventory, and customer
              receipts.
            </p>

            {/* Authorized Account Scope Indicator */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-3 space-y-1.5 text-xs">
              <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                Authorized Partner Whitelist Active
              </div>
              <div className="font-mono text-[11px] text-slate-600 pl-5 space-y-0.5">
                <div>Partner 1: aj••••••.acc@gmail.com</div>
                <div>Partner 2: va••••••••69@gmail.com</div>
              </div>
            </div>

            {unauthorizedEmail && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900">
                <div className="flex items-center gap-2 text-xs font-semibold text-red-800 mb-1">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  Access Denied — Unauthorized Account
                </div>
                <p className="text-xs text-red-700 leading-relaxed">
                  <span className="font-mono font-semibold">{unauthorizedEmail}</span> is not on the approved partner
                  list. Please click Sign In again and select one of the two authorized partner Gmail accounts.
                </p>
              </div>
            )}

            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              disabled={signingIn || authLoading}
              onClick={handleLogin}
              className="w-full flex items-center justify-center gap-3 px-4 py-3 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 active:bg-slate-950 rounded-xl transition-colors disabled:opacity-50 cursor-pointer shadow-sm"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 5c1.61 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.72 14.97 1 12 1 7.39 1 3.44 3.65 1.52 7.51l3.67 2.85C6.06 7.36 8.79 5 12 5z"
                />
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.7 2.87c2.16-2 3.72-4.94 3.72-8.69z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.19 14.64A7.07 7.07 0 0 1 4.82 12c0-.92.16-1.81.37-2.64L1.52 6.51A11.96 11.96 0 0 0 0 12c0 1.94.46 3.77 1.52 5.49l3.67-2.85z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c3.24 0 5.95-1.08 7.93-2.91l-3.7-2.87c-1.08.72-2.45 1.16-4.23 1.16-3.21 0-5.94-2.36-6.81-5.36l-3.67 2.85C3.44 20.35 7.39 23 12 23z"
                />
              </svg>
              {signingIn ? 'Verifying Partner Account…' : 'Sign in with Google'}
            </button>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span>No public sign-ups allowed</span>
              <span>Firestore Rules Enforced</span>
            </div>
          </div>
        </div>

        <p className="text-center text-[11px] text-slate-500">
          All 17 BuildTrack modules &amp; financial ledgers load immediately after partner verification.
        </p>
      </div>
    </div>
  );
}
