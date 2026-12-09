import { useState } from 'react';
import { Check, LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface AuthPageProps {
  navigate: (path: string) => void;
  redirectAfterAuth?: string | null;
}

export function AuthPage({ navigate, redirectAfterAuth }: AuthPageProps) {
  const { firebaseUser, profile, loading, authError, signInWithGoogle, updateDisplayName } = useAuth();
  const [signingIn, setSigningIn] = useState(false);
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [savingName, setSavingName] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setLocalError(null);
    try {
      await signInWithGoogle();
      navigate(redirectAfterAuth || '/dashboard');
    } catch (err: unknown) {
      setLocalError(err instanceof Error ? err.message : 'Sign-in cancelled or failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed) {
      setLocalError('Please enter a display name.');
      return;
    }
    setSavingName(true);
    setLocalError(null);
    try {
      await updateDisplayName(trimmed);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err: unknown) {
      setLocalError(err instanceof Error ? err.message : 'Failed to save display name.');
    } finally {
      setSavingName(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-lg mx-auto px-4 py-24 text-center text-slate-400">
        Checking account session...
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="max-w-xl mx-auto rounded-xl bg-[#0B0F17] border border-white/10 p-8">
        {!firebaseUser ? (
          <>
            <p className="text-xs font-medium text-[#D9A441] tracking-wide mb-2">
              Authenticated Human Participants Only
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
              Sign In to IPL 2027 Auction Arena
            </h1>
            <p className="mt-3 text-sm text-slate-400 leading-relaxed">
              Every bid in the auction room is verified against your authenticated account to keep
              multiplayer rooms fair, synchronized, and saved across devices.
            </p>

            {(localError || authError) && (
              <div className="mt-5 rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-300">
                {localError || authError}
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={signingIn}
              className="mt-7 w-full inline-flex items-center justify-center gap-3 px-6 py-3.5 rounded-lg bg-[#D9A441] text-[#06080D] font-semibold text-sm hover:bg-[#F0C45E] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              {signingIn ? 'Opening Google Sign-In...' : 'Continue with Google'}
            </button>

            <p className="mt-4 text-xs text-slate-500 text-center">
              Your auction display name can be customized immediately after signing in.
            </p>
          </>
        ) : (
          <>
            <p className="text-xs font-medium text-emerald-400 tracking-wide mb-2">
              Signed In · Verified Account
            </p>
            <h1 className="font-display text-3xl font-bold text-white tracking-wide">
              Franchise Owner Profile
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              {profile?.email || firebaseUser.email}
            </p>

            <form onSubmit={handleSaveName} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="owner-display-name"
                  className="block text-xs font-semibold text-slate-300 mb-2"
                >
                  Auction Display Name
                </label>
                <input
                  id="owner-display-name"
                  type="text"
                  maxLength={40}
                  value={displayName || profile?.displayName || ''}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Enter your name shown in lobbies and bid logs"
                  className="w-full rounded-lg bg-[#06080D] border border-white/15 px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-[#D9A441] focus:outline-none"
                />
              </div>

              {localError && (
                <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-2.5 text-sm text-red-300">
                  {localError}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={savingName}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#D9A441] text-[#06080D] font-semibold text-sm hover:bg-[#F0C45E] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {savedNotice ? <Check className="w-4 h-4" /> : null}
                  {savingName ? 'Saving...' : savedNotice ? 'Saved' : 'Save Display Name'}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/dashboard')}
                  className="px-5 py-2.5 rounded-lg border border-white/15 text-sm font-semibold text-slate-200 hover:bg-white/5 transition-colors cursor-pointer"
                >
                  Go to Dashboard
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
