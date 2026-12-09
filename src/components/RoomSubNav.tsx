import { useState } from 'react';
import { Eye, Share2 } from 'lucide-react';
import { InviteShareModal } from './InviteShareModal.tsx';
import type { RoomSnapshot } from '../shared/types.ts';

export type RoomTab =
  | 'lobby'
  | 'franchises'
  | 'arena'
  | 'queue'
  | 'trade'
  | 'playing-xi'
  | 'compare'
  | 'leaderboard'
  | 'my-team'
  | 'teams'
  | 'results'
  | 'replay'
  | 'settings'
  | 'admin';

interface RoomSubNavProps {
  room: RoomSnapshot;
  activeTab: RoomTab;
  currentUid?: string;
  isHost: boolean;
  isSpectator: boolean;
  connected: boolean;
  onSelectTab: (tab: RoomTab) => void;
}

export function RoomSubNav({
  room,
  activeTab,
  currentUid,
  isHost,
  isSpectator,
  connected,
  onSelectTab,
}: RoomSubNavProps) {
  const [showShare, setShowShare] = useState(false);

  const myParticipant = currentUid
    ? room.participants.find((p) => p.userUid === currentUid) ?? null
    : null;
  const myTeamCode = myParticipant?.teamCode ?? null;

  const pendingTradeBadge = room.trades.filter((t) => {
    if (t.status === 'PENDING' && myTeamCode && t.toTeamCode === myTeamCode) return true;
    if (t.status === 'AWAITING_HOST' && isHost) return true;
    return false;
  }).length;

  const tabs: { id: RoomTab; label: string; show: boolean; badge?: number; pulse?: boolean }[] = [
    { id: 'lobby', label: 'Lobby', show: true },
    { id: 'franchises', label: 'Franchises', show: !isSpectator },
    { id: 'arena', label: 'Live Arena', show: true },
    { id: 'queue', label: 'Queue', show: true },
    {
      id: 'trade',
      label: 'Trade Centre',
      show: true,
      badge: pendingTradeBadge > 0 ? pendingTradeBadge : undefined,
      pulse: room.status === 'TRADING',
    },
    {
      id: 'playing-xi',
      label: 'Playing XI',
      show: true,
      pulse: room.status === 'SQUAD_SELECTION',
    },
    {
      id: 'compare',
      label: 'Compare',
      show: true,
      pulse: room.status === 'COMPLETED',
    },
    { id: 'leaderboard', label: 'Leaderboard', show: true },
    { id: 'my-team', label: 'My Team', show: !isSpectator },
    { id: 'teams', label: 'All Teams', show: true },
    { id: 'results', label: 'Results', show: true },
    { id: 'replay', label: 'Replay', show: true },
    { id: 'settings', label: 'Settings', show: true },
    { id: 'admin', label: 'Auctioneer', show: isHost },
  ];

  const statusLabel =
    room.status === 'LOBBY'
      ? 'Waiting Lobby'
      : room.status === 'LIVE'
        ? `Live · Round ${room.currentRound}`
        : room.status === 'PAUSED'
          ? 'Paused by Host'
          : room.status === 'TRADING'
            ? 'Trading Window Open'
            : room.status === 'SQUAD_SELECTION'
              ? 'Playing XI Selection'
              : 'Championship Completed';

  return (
    <>
      <div className="bg-[#0B0F17] border-b border-white/10">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
          {/* Room identity & status metadata */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="font-display font-bold tracking-wide text-white text-base">
              {room.name}
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-num text-[#D9A441] font-semibold tracking-wider">
              {room.code}
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="text-xs font-medium text-slate-300">{statusLabel}</span>
            {isSpectator && (
              <>
                <span className="text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#3B82F6]">
                  <Eye className="w-3.5 h-3.5" />
                  Spectator Mode
                </span>
              </>
            )}
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="text-xs text-slate-400">
              {connected ? 'Live Sync' : 'Reconnecting...'}
            </span>
            {room.spectators.length > 0 && (
              <>
                <span className="text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="text-xs font-mono-num text-slate-400">
                  {room.spectators.length} Watching
                </span>
              </>
            )}
            <button
              type="button"
              onClick={() => setShowShare(true)}
              className="inline-flex items-center gap-1.5 ml-1 px-2.5 py-1 text-xs font-semibold text-[#052310] bg-[#25D366] hover:bg-[#32df73] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              Share / WhatsApp
            </button>
          </div>

          {/* Sub-page navigation tabs */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 xl:pb-0">
            {tabs
              .filter((t) => t.show)
              .map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onSelectTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#D9A441] text-[#06080D]'
                        : tab.pulse
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/35 hover:bg-emerald-500/25'
                          : 'text-slate-300 hover:text-white hover:bg-white/8'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.badge && (
                      <span
                        className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded text-[10px] font-bold ${
                          active
                            ? 'bg-[#06080D] text-[#D9A441]'
                            : 'bg-red-500 text-white'
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
          </div>
        </div>
      </div>

      {showShare && (
        <InviteShareModal
          roomCode={room.code}
          roomName={room.name}
          onClose={() => setShowShare(false)}
        />
      )}
    </>
  );
}
