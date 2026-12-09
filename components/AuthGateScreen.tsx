'use client';

import React, { useState, useCallback } from 'react';
import { motion } from 'motion/react';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  UserPlus,
  Sparkles,
  Check,
  UserCheck,
  ShieldCheck,
} from 'lucide-react';
import {
  signInWithEmail,
  signUpWithEmail,
  resetUserPassword,
  signInWithGooglePopup,
  signInAsGuest,
} from '@/lib/firebase';

export interface AuthSessionInfo {
  uid: string;
  displayName: string;
  email: string | null;
  isGuest: boolean;
  provider: 'email' | 'google' | 'anonymous' | 'local_guest';
}

interface AuthGateScreenProps {
  onAuthenticated: (session: AuthSessionInfo) => void;
}

export default function AuthGateScreen({ onAuthenticated }: AuthGateScreenProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const handlePasswordReset = useCallback(async () => {
    setErrorMsg('');
    setInfoMsg('');
    if (!email.trim()) {
      setErrorMsg('Enter your email address above first to receive a password reset link.');
      return;
    }
    setIsLoading(true);
    try {
      await resetUserPassword(email);
      setInfoMsg(`Password reset email sent to ${email.trim()}.`);
    } catch {
      setErrorMsg('Could not send password reset email. Verify the email address or check Firebase Auth settings.');
    } finally {
      setIsLoading(false);
    }
  }, [email]);

  const handleEmailAuth = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setErrorMsg('');

      if (!email.trim() || password.length < 6) {
        setErrorMsg('Please enter a valid email address and a password of at least 6 characters.');
        return;
      }

      setIsLoading(true);
      try {
        const user =
          mode === 'signin'
            ? await signInWithEmail(email, password)
            : await signUpWithEmail(email, password);

        onAuthenticated({
          uid: user.uid,
          displayName: user.displayName || user.email?.split('@')[0] || 'Event Planner',
          email: user.email,
          isGuest: false,
          provider: 'email',
        });
      } catch (err) {
        const raw = err instanceof Error ? err.message : 'Authentication failed';
        if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
          setErrorMsg('Invalid email or password. Try again or continue as Guest.');
        } else if (raw.includes('auth/email-already-in-use')) {
          setErrorMsg('This email already has an account. Switch to Sign In.');
        } else if (raw.includes('auth/operation-not-allowed')) {
          setErrorMsg('Email/Password sign-in is disabled in Firebase Console. Use Google or Guest mode.');
        } else {
          setErrorMsg('Could not complete email authentication. You can also use Google or Guest mode.');
        }
      } finally {
        setIsLoading(false);
      }
    },
    [mode, email, password, onAuthenticated]
  );

  const handleGoogleSignIn = useCallback(async () => {
    setErrorMsg('');
    setIsLoading(true);
    try {
      const user = await signInWithGooglePopup();
      onAuthenticated({
        uid: user.uid,
        displayName: user.displayName || user.email?.split('@')[0] || 'Google Planner',
        email: user.email,
        isGuest: false,
        provider: 'google',
      });
    } catch {
      setErrorMsg('Google Sign-In popup was closed or blocked. You can continue as Guest anytime.');
    } finally {
      setIsLoading(false);
    }
  }, [onAuthenticated]);

  const handleGuestMode = useCallback(async () => {
    setErrorMsg('');
    setIsLoading(true);
    try {
      const user = await signInAsGuest();
      onAuthenticated({
        uid: user.uid,
        displayName: 'Guest Planner',
        email: null,
        isGuest: true,
        provider: 'anonymous',
      });
    } catch {
      // Fallback seamlessly to local offline guest session if Firebase anonymous auth isn't enabled
      onAuthenticated({
        uid: 'local-guest-planner',
        displayName: 'Guest Planner (Offline)',
        email: null,
        isGuest: true,
        provider: 'local_guest',
      });
    } finally {
      setIsLoading(false);
    }
  }, [onAuthenticated]);

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-[#0B1120] text-slate-100 relative overflow-hidden">
      {/* Subtle animated ambient backdrop */}
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 0.45, scale: 1 }}
        transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[680px] h-[380px] rounded-full bg-gradient-to-tr from-cyan-500/20 via-indigo-500/20 to-emerald-500/15 blur-3xl"
      />

      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/95 backdrop-blur-md p-6 sm:p-8 shadow-2xl relative z-10"
      >
        {/* Brand Header */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="text-center mb-6"
        >
          <div className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-cyan-400/15 border border-cyan-400/30 text-cyan-300 mb-3">
            <Sparkles className="w-5 h-5" aria-hidden="true" />
          </div>
          <h1
            className="text-2xl font-bold tracking-tight text-white"
            style={{ fontFamily: 'var(--font-display), Georgia, serif' }}
          >
            Event Planner
          </h1>
          <p className="text-xs text-slate-400 mt-1.5">
            AI Event Planner powered by The Agent Trio (Mastermind · Workhorse · Devil&apos;s Advocate)
          </p>
        </motion.div>

        {/* Sign In / Create Account Segmented Tabs */}
        <div
          role="tablist"
          aria-label="Authentication Mode"
          className="grid grid-cols-2 p-1 rounded-full border border-slate-700/80 bg-slate-950/70 mb-5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signin'}
            onClick={() => {
              setMode('signin');
              setErrorMsg('');
            }}
            className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-full transition-all cursor-pointer ${
              mode === 'signin'
                ? 'bg-emerald-950/90 text-emerald-400 border border-emerald-500/30 shadow-xs'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            {mode === 'signin' && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>Sign In</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            onClick={() => {
              setMode('signup');
              setErrorMsg('');
            }}
            className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-full transition-all cursor-pointer ${
              mode === 'signup'
                ? 'bg-emerald-950/90 text-emerald-400 border border-emerald-500/30 shadow-xs'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Create Account</span>
          </button>
        </div>

        {/* Email & Password Form */}
        <form onSubmit={handleEmailAuth} className="space-y-3.5">
          <div>
            <label htmlFor="auth-email" className="sr-only">
              Email Address
            </label>
            <div className="relative">
              <Mail
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                placeholder="Email Address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-700 bg-slate-950/80 text-white placeholder:text-slate-400 focus:border-cyan-400"
              />
            </div>
          </div>

          <div>
            <label htmlFor="auth-password" className="sr-only">
              Password (6+ chars)
            </label>
            <div className="relative">
              <Lock
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                required
                minLength={6}
                placeholder="Password (6+ chars)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-10 py-2.5 text-sm rounded-xl border border-slate-700 bg-slate-950/80 text-white placeholder:text-slate-400 focus:border-cyan-400"
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="text-xs text-rose-300 bg-rose-950/60 border border-rose-500/30 rounded-lg px-3 py-2"
            >
              {errorMsg}
            </p>
          )}

          {infoMsg && (
            <p
              role="status"
              className="text-xs text-emerald-300 bg-emerald-950/60 border border-emerald-500/30 rounded-lg px-3 py-2"
            >
              {infoMsg}
            </p>
          )}

          {mode === 'signin' && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handlePasswordReset}
                disabled={isLoading}
                className="text-[11px] text-cyan-300 hover:text-cyan-200 underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>
          )}

          <motion.button
            whileTap={{ scale: 0.985 }}
            type="submit"
            disabled={isLoading}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>
              {isLoading
                ? 'Authenticating...'
                : mode === 'signin'
                ? 'Sign In with Email'
                : 'Create Account'}
            </span>
          </motion.button>
        </form>

        {/* Secondary Providers: Google & Guest Mode */}
        <div className="mt-3 space-y-2.5">
          <motion.button
            whileTap={{ scale: 0.985 }}
            type="button"
            disabled={isLoading}
            onClick={handleGoogleSignIn}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-slate-700 bg-slate-950/60 hover:bg-slate-800 text-cyan-300 font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60"
          >
            <span className="font-bold text-base leading-none" aria-hidden="true">
              G
            </span>
            <span>Continue with Google</span>
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.985 }}
            type="button"
            disabled={isLoading}
            onClick={handleGuestMode}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-slate-800 bg-slate-800/50 hover:bg-slate-800 text-slate-200 font-medium text-xs transition-colors cursor-pointer disabled:opacity-60"
          >
            <UserCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <span>Continue as Anonymous Guest (Instant Access)</span>
          </motion.button>
        </div>

        <div className="mt-5 pt-4 border-t border-slate-800 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>Supports Online BYOK Gemini &amp; Offline Deterministic Regex Mode</span>
        </div>
      </motion.div>
    </div>
  );
}
