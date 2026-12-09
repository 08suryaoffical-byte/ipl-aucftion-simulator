import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

export type TopRoute =
  | '/'
  | '/auth'
  | '/dashboard'
  | '/create-room'
  | '/join-room'
  | '/players'
  | '/watchlist'
  | '/history';

interface TopNavProps {
  currentPath: string;
  navigate: (path: string) => void;
}

export function TopNav({ currentPath, navigate }: TopNavProps) {
  const { firebaseUser, profile, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { label: string; path: TopRoute }[] = firebaseUser
    ? [
        { label: 'Dashboard', path: '/dashboard' },
        { label: 'Create Room', path: '/create-room' },
        { label: 'Join Room', path: '/join-room' },
        { label: 'Players', path: '/players' },
        { label: 'Watchlist', path: '/watchlist' },
        { label: 'History', path: '/history' },
      ]
    : [
        { label: 'Arena', path: '/' },
        { label: 'Players', path: '/players' },
        { label: 'Create Room', path: '/create-room' },
        { label: 'Join Room', path: '/join-room' },
      ];

  const handleLink = (path: string) => {
    setMobileOpen(false);
    navigate(path);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#06080D]/95 backdrop-blur-md border-b border-white/10">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => handleLink(firebaseUser ? '/dashboard' : '/')}
          className="font-display text-xl font-bold tracking-wider text-white hover:text-[#F0C45E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          IPL 2027 ARENA
        </button>

        {/* Zone 2: Clean single-line nav links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          {navItems.map((item) => {
            const active =
              item.path === '/'
                ? currentPath === '/'
                : currentPath.startsWith(item.path);
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => handleLink(item.path)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  active
                    ? 'text-white border-[#D9A441]'
                    : 'text-slate-400 border-transparent hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="hidden md:flex items-center gap-4 shrink-0">
          {firebaseUser ? (
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => handleLink('/auth')}
                className="text-sm text-slate-300 hover:text-white transition-colors truncate max-w-[150px] whitespace-nowrap cursor-pointer"
                title={profile?.email || ''}
              >
                {profile?.displayName || 'Account'}
              </button>
              <button
                type="button"
                onClick={() => {
                  void signOut().then(() => navigate('/'));
                }}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-white/15 text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleLink('/auth')}
              className="px-5 py-2 text-sm font-semibold rounded-lg bg-[#D9A441] text-[#06080D] hover:bg-[#F0C45E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden p-2.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-white/10 bg-[#0B0F17] px-4 py-4 space-y-2">
          {navItems.map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => handleLink(item.path)}
              className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                currentPath === item.path
                  ? 'bg-white/10 text-white'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 border-t border-white/10">
            {firebaseUser ? (
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-sm text-slate-300 truncate">{profile?.displayName}</span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    void signOut().then(() => navigate('/'));
                  }}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-white/15 text-slate-200 cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => handleLink('/auth')}
                className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[#D9A441] text-[#06080D] cursor-pointer"
              >
                Sign In with Google
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
