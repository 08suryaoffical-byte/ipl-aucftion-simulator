import { useEffect, useRef, useState } from 'react';
import { Bell, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useRoomSocket } from '../hooks/useRoomSocket.ts';
import { apiRequest } from '../lib/api.ts';
import { RoomSubNav, type RoomTab } from '../components/RoomSubNav.tsx';
import { GamePhaseBar } from '../components/GamePhaseBar.tsx';
import { WaitingLobbyView } from './room/WaitingLobbyView.tsx';
import { FranchiseSelectionView } from './room/FranchiseSelectionView.tsx';
import { LiveAuctionArenaView } from './room/LiveAuctionArenaView.tsx';
import { UpcomingQueueView } from './room/UpcomingQueueView.tsx';
import { TradeCentreView } from './room/TradeCentreView.tsx';
import { PlayingXiBuilderView } from './room/PlayingXiBuilderView.tsx';
import { FranchiseComparisonView } from './room/FranchiseComparisonView.tsx';
import { HostSettingsView } from './room/HostSettingsView.tsx';
import { LeaderboardView } from './room/LeaderboardView.tsx';
import { MyTeamDashboardView } from './room/MyTeamDashboardView.tsx';
import { AllTeamsDashboardView } from './room/AllTeamsDashboardView.tsx';
import { AuctionResultsView } from './room/AuctionResultsView.tsx';
import { AuctionReplayView } from './room/AuctionReplayView.tsx';
import { AdminPanelView } from './room/AdminPanelView.tsx';
import type { RoomSnapshot } from '../shared/types.ts';

interface RoomContainerPageProps {
  roomCode: string;
  activeTab: RoomTab;
  navigate: (path: string) => void;
}

export function RoomContainerPage({
  roomCode,
  activeTab,
  navigate,
}: RoomContainerPageProps) {
  const { firebaseUser, profile } = useAuth();
  const {
    room,
    loading,
    error,
    connected,
    clockOffsetMs,
    outcomeBanner,
    latestEvent,
    notifications,
    dismissNotification,
    dismissOutcome,
    placeBid,
    passCurrentPlayer,
    sendChatMessage,
    setRoomSnapshot,
  } = useRoomSocket(roomCode);

  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [phaseBusy, setPhaseBusy] = useState(false);
  const [phaseError, setPhaseError] = useState<string | null>(null);
  const prevStatusRef = useRef<string | null>(null);

  const selectTab = (tab: RoomTab) => {
    navigate(`/room/${roomCode.toUpperCase()}/${tab}`);
  };

  // Automatically guide participants & spectators across major phase transitions
  useEffect(() => {
    if (!room) return;
    const prev = prevStatusRef.current;
    prevStatusRef.current = room.status;
    if (!prev || prev === room.status) return;

    if (
      prev === 'LOBBY' &&
      room.status === 'LIVE' &&
      (activeTab === 'lobby' || activeTab === 'franchises')
    ) {
      navigate(`/room/${room.code}/arena`);
    } else if ((prev === 'LIVE' || prev === 'PAUSED') && room.status === 'TRADING') {
      navigate(`/room/${room.code}/trade`);
    } else if (prev === 'TRADING' && room.status === 'SQUAD_SELECTION') {
      navigate(`/room/${room.code}/playing-xi`);
    } else if (room.status === 'COMPLETED') {
      navigate(`/room/${room.code}/compare`);
    }
  }, [room, activeTab, navigate]);

  if (loading) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 py-20 text-center text-slate-400">
        Connecting to Auction Room <span className="font-mono-num text-[#D9A441]">{roomCode}</span>...
      </div>
    );
  }

  if (error || !room) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-8 space-y-4">
          <h1 className="font-display text-2xl font-bold text-white">Unable to Open Room</h1>
          <p className="text-sm text-slate-400">{error || 'Auction room not found.'}</p>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="px-5 py-2.5 rounded-lg bg-[#D9A441] text-[#06080D] text-sm font-semibold cursor-pointer"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const currentUid = firebaseUser?.uid || '';
  const isHost = room.hostUid === currentUid;
  const myParticipant = room.participants.find((p) => p.userUid === currentUid) ?? null;
  const isOwnerMember = Boolean(myParticipant);
  const isSpectator = room.spectators.some((s) => s.userUid === currentUid);
  const isMember = isOwnerMember || isSpectator;

  const handleJoinDirectly = async (asSpectator: boolean) => {
    setJoining(true);
    setJoinError(null);
    try {
      const res = await apiRequest<{ room: RoomSnapshot }>('/api/rooms/join', {
        method: 'POST',
        body: {
          code: room.code,
          displayName: profile?.displayName || (asSpectator ? 'Spectator' : 'Team Owner'),
          asSpectator,
        },
      });
      setRoomSnapshot(res.room);
      if (asSpectator) {
        selectTab(res.room.status === 'LOBBY' ? 'lobby' : 'arena');
      } else if (res.room.status === 'LOBBY') {
        selectTab('franchises');
      }
    } catch (err: unknown) {
      setJoinError(err instanceof Error ? err.message : 'Unable to join room.');
    } finally {
      setJoining(false);
    }
  };

  const runPhaseTransition = async (path: string) => {
    setPhaseBusy(true);
    setPhaseError(null);
    try {
      const res = await apiRequest<{ room: RoomSnapshot }>(path, { method: 'POST' });
      setRoomSnapshot(res.room);
    } catch (err: unknown) {
      setPhaseError(err instanceof Error ? err.message : 'Phase transition failed.');
    } finally {
      setPhaseBusy(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#06080D] relative">
      <RoomSubNav
        room={room}
        activeTab={activeTab}
        currentUid={currentUid}
        isHost={isHost}
        isSpectator={isSpectator}
        connected={connected}
        onSelectTab={selectTab}
      />

      <GamePhaseBar
        room={room}
        isHost={isHost}
        busy={phaseBusy}
        onEndAuctionToTrading={() =>
          runPhaseTransition(`/api/rooms/${encodeURIComponent(room.code)}/admin/end`)
        }
        onCloseTradingToSquad={() =>
          runPhaseTransition(`/api/rooms/${encodeURIComponent(room.code)}/phases/close-trading`)
        }
        onFinalizeChampionship={() =>
          runPhaseTransition(`/api/rooms/${encodeURIComponent(room.code)}/phases/finalize`)
        }
      />

      {phaseError && (
        <div className="bg-red-500/15 border-b border-red-500/30">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-between text-xs text-red-200">
            <span>{phaseError}</span>
            <button
              type="button"
              onClick={() => setPhaseError(null)}
              className="underline hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Real-time Room Notifications Toast Stack */}
      {notifications.length > 0 && (
        <div className="fixed top-20 right-4 z-50 flex flex-col gap-2.5 w-[340px] max-w-[calc(100vw-2rem)] pointer-events-none">
          {notifications.map((notice) => (
            <div
              key={notice.id}
              className={`pointer-events-auto rounded-xl border p-3.5 shadow-2xl backdrop-blur-md transition-all ${
                notice.kind === 'TRADE'
                  ? 'bg-[#0F172A]/95 border-[#D9A441]/55 text-white'
                  : notice.kind === 'SETTINGS'
                    ? 'bg-[#0F172A]/95 border-blue-400/50 text-white'
                    : notice.kind === 'PHASE'
                      ? 'bg-[#0D1A14]/95 border-emerald-400/55 text-white'
                      : 'bg-[#0B0F17]/95 border-white/20 text-white'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Bell className="w-4 h-4 text-[#D9A441] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#F4D078]">
                      {notice.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-200 leading-relaxed">
                      {notice.message}
                    </p>
                    {notice.kind === 'TRADE' && activeTab !== 'trade' && (
                      <button
                        type="button"
                        onClick={() => {
                          dismissNotification(notice.id);
                          selectTab('trade');
                        }}
                        className="mt-2 inline-flex items-center px-2.5 py-1 rounded bg-[#D9A441] text-[#06080D] text-[11px] font-bold hover:bg-[#F0C45E] cursor-pointer"
                      >
                        Open Trade Centre →
                      </button>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => dismissNotification(notice.id)}
                  aria-label="Dismiss notification"
                  className="text-slate-400 hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {!isMember && room.status !== 'COMPLETED' && (
        <div className="bg-[#2563EB]/15 border-b border-[#3B82F6]/30">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="text-slate-200">
              You are previewing room{' '}
              <strong className="font-mono-num text-white">{room.code}</strong>. Claim a franchise
              to bid or join as a Spectator to watch live.
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              {joinError && <span className="text-xs text-red-300">{joinError}</span>}
              <button
                type="button"
                disabled={joining}
                onClick={() => handleJoinDirectly(false)}
                className="px-4 py-1.5 rounded-lg bg-[#D9A441] text-[#06080D] text-xs font-bold hover:bg-[#F0C45E] cursor-pointer"
              >
                {joining ? 'Joining...' : 'Join as Franchise Owner'}
              </button>
              <button
                type="button"
                disabled={joining}
                onClick={() => handleJoinDirectly(true)}
                className="px-4 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#3B82F6] cursor-pointer"
              >
                Watch as Spectator
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'lobby' && (
        <WaitingLobbyView
          room={room}
          currentUid={currentUid}
          isHost={isHost}
          onRoomUpdated={setRoomSnapshot}
          onSelectTab={selectTab}
        />
      )}

      {activeTab === 'franchises' && !isSpectator && (
        <FranchiseSelectionView
          room={room}
          currentUid={currentUid}
          isHost={isHost}
          onRoomUpdated={setRoomSnapshot}
          onSelectTab={selectTab}
        />
      )}

      {activeTab === 'arena' && (
        <LiveAuctionArenaView
          room={room}
          currentUid={currentUid}
          isHost={isHost}
          isSpectator={isSpectator}
          clockOffsetMs={clockOffsetMs}
          outcomeBanner={outcomeBanner}
          latestEvent={latestEvent}
          dismissOutcome={dismissOutcome}
          placeBid={placeBid}
          passCurrentPlayer={passCurrentPlayer}
          sendChatMessage={sendChatMessage}
          onRoomUpdated={setRoomSnapshot}
          onSelectTab={selectTab}
        />
      )}

      {activeTab === 'queue' && (
        <UpcomingQueueView room={room} isHost={isHost} onRoomUpdated={setRoomSnapshot} />
      )}

      {activeTab === 'trade' && (
        <TradeCentreView
          room={room}
          myParticipant={myParticipant}
          isHost={isHost}
          clockOffsetMs={clockOffsetMs}
          onRoomUpdated={setRoomSnapshot}
        />
      )}

      {activeTab === 'playing-xi' && (
        <PlayingXiBuilderView
          room={room}
          myParticipant={myParticipant}
          isHost={isHost}
          onRoomUpdated={setRoomSnapshot}
        />
      )}

      {activeTab === 'compare' && <FranchiseComparisonView room={room} />}

      {activeTab === 'settings' && (
        <HostSettingsView room={room} isHost={isHost} onRoomUpdated={setRoomSnapshot} />
      )}

      {activeTab === 'leaderboard' && <LeaderboardView room={room} />}

      {activeTab === 'my-team' && !isSpectator && (
        <MyTeamDashboardView
          room={room}
          currentUid={currentUid}
          onSelectTab={selectTab}
        />
      )}

      {activeTab === 'teams' && <AllTeamsDashboardView room={room} />}

      {activeTab === 'results' && <AuctionResultsView room={room} currentUid={currentUid} />}

      {activeTab === 'replay' && <AuctionReplayView room={room} />}

      {activeTab === 'admin' && (
        <AdminPanelView
          room={room}
          isHost={isHost}
          onRoomUpdated={setRoomSnapshot}
          onSelectTab={selectTab}
        />
      )}
    </div>
  );
}
