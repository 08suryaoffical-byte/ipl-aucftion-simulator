import { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { TopNav } from './components/TopNav.tsx';
import type { RoomTab } from './components/RoomSubNav.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { CreateRoomPage } from './pages/CreateRoomPage.tsx';
import { JoinRoomPage } from './pages/JoinRoomPage.tsx';
import { PlayerDatabasePage } from './pages/PlayerDatabasePage.tsx';
import { WatchlistPage } from './pages/WatchlistPage.tsx';
import { AuctionHistoryPage } from './pages/AuctionHistoryPage.tsx';
import { RoomContainerPage } from './pages/RoomContainerPage.tsx';

const VALID_ROOM_TABS = new Set<RoomTab>([
  'lobby',
  'franchises',
  'arena',
  'queue',
  'trade',
  'playing-xi',
  'compare',
  'leaderboard',
  'my-team',
  'teams',
  'results',
  'replay',
  'settings',
  'admin',
]);

function parseRoomPath(pathname: string): { code: string; tab: RoomTab } | null {
  const match = pathname.match(/^\/room\/([A-Za-z0-9]+)(?:\/([a-z-]+))?\/?$/i);
  if (!match) return null;
  const code = match[1].toUpperCase();
  const rawTab = (match[2] || 'lobby').toLowerCase() as RoomTab;
  const tab: RoomTab = VALID_ROOM_TABS.has(rawTab) ? rawTab : 'lobby';
  return { code, tab };
}

function AppRouter() {
  const { firebaseUser, loading } = useAuth();
  const [locationUrl, setLocationUrl] = useState(
    () => `${window.location.pathname}${window.location.search}`,
  );
  const [pendingRedirect, setPendingRedirect] = useState<string | null>(null);

  const navigate = useCallback((nextPath: string) => {
    if (nextPath !== `${window.location.pathname}${window.location.search}`) {
      window.history.pushState({}, '', nextPath);
    }
    setLocationUrl(nextPath);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setLocationUrl(`${window.location.pathname}${window.location.search}`);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const parsedUrl = new URL(locationUrl, window.location.origin);
  const pathname = parsedUrl.pathname;
  const searchParams = parsedUrl.searchParams;
  const roomMatch = parseRoomPath(pathname);

  const isProtected =
    pathname === '/dashboard' ||
    pathname === '/create-room' ||
    pathname === '/join-room' ||
    pathname === '/watchlist' ||
    pathname === '/history' ||
    Boolean(roomMatch);

  useEffect(() => {
    if (!loading && !firebaseUser && isProtected) {
      setPendingRedirect(locationUrl);
    }
  }, [loading, firebaseUser, isProtected, locationUrl]);

  const renderContent = () => {
    if (pathname === '/') {
      return <LandingPage navigate={navigate} />;
    }
    if (pathname === '/players') {
      return <PlayerDatabasePage />;
    }
    if (pathname === '/auth') {
      return <AuthPage navigate={navigate} redirectAfterAuth={pendingRedirect} />;
    }

    if (loading) {
      return (
        <div className="max-w-lg mx-auto px-4 py-24 text-center text-slate-400">
          Loading your IPL 2027 Auction Arena session...
        </div>
      );
    }

    if (!firebaseUser) {
      return <AuthPage navigate={navigate} redirectAfterAuth={locationUrl} />;
    }

    if (pathname === '/dashboard') {
      return <DashboardPage navigate={navigate} />;
    }
    if (pathname === '/create-room') {
      return <CreateRoomPage navigate={navigate} />;
    }
    if (pathname === '/join-room') {
      return (
        <JoinRoomPage
          navigate={navigate}
          initialCode={searchParams.get('code') || ''}
          initialSpectator={searchParams.get('spectator') === '1'}
        />
      );
    }
    if (pathname === '/watchlist') {
      return <WatchlistPage />;
    }
    if (pathname === '/history') {
      return <AuctionHistoryPage navigate={navigate} />;
    }
    if (roomMatch) {
      return (
        <RoomContainerPage
          roomCode={roomMatch.code}
          activeTab={roomMatch.tab}
          navigate={navigate}
        />
      );
    }

    return <LandingPage navigate={navigate} />;
  };

  return (
    <div className="min-h-screen bg-[#06080D] text-slate-100 flex flex-col">
      <TopNav currentPath={pathname} navigate={navigate} />
      <main className="flex-1">{renderContent()}</main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}
