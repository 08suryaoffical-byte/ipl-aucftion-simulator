import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Eye,
  FastForward,
  Gavel,
  MessageSquare,
  Mic,
  MicOff,
  Pause,
  Play,
  Radio,
  RotateCcw,
  SkipForward,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import {
  playAuctionStart,
  playBidChime,
  playCountdownTick,
  playGavelSold,
  playGoingOnce,
  playGoingTwice,
  playPlayerPresentation,
  playUnsoldTone,
} from '../../lib/soundFx.ts';
import {
  announceBidPlaced,
  announceGoingOnce,
  announceGoingTwice,
  announcePlayerPresented,
  announcePlayerSold,
  announcePlayerUnsold,
  isSpeechSupported,
} from '../../lib/voiceAnnouncer.ts';
import { FranchiseCrest } from '../../components/FranchiseCrest.tsx';
import { PlayerPortrait } from '../../components/PlayerPortrait.tsx';
import { PlayerProfileModal } from '../../components/PlayerProfileModal.tsx';
import { RoomChatPanel } from '../../components/RoomChatPanel.tsx';
import { WatchlistDrawer } from '../WatchlistPage.tsx';
import { getVerifiedPlayerStats } from '../../data/verifiedPlayerStats.ts';
import { FRANCHISE_MAP } from '../../shared/franchises.ts';
import {
  formatLakhs,
  formatLakhsCompact,
  validateParticipantBid,
} from '../../shared/auctionRules.ts';
import type {
  AuctionEventEntry,
  AuctionOutcomeBanner,
  RoomSnapshot,
} from '../../shared/types.ts';
import type { RoomTab } from '../../components/RoomSubNav.tsx';

interface LiveAuctionArenaViewProps {
  room: RoomSnapshot;
  currentUid: string;
  isHost: boolean;
  isSpectator: boolean;
  clockOffsetMs: number;
  outcomeBanner: AuctionOutcomeBanner | null;
  latestEvent: AuctionEventEntry | null;
  dismissOutcome: () => void;
  placeBid: (expectedAmountLakhs?: number) => Promise<void>;
  passCurrentPlayer: () => Promise<void>;
  sendChatMessage: (message: string) => Promise<void>;
  onRoomUpdated: (snap: RoomSnapshot) => void;
  onSelectTab: (tab: RoomTab) => void;
}

export function LiveAuctionArenaView({
  room,
  currentUid,
  isHost,
  isSpectator,
  clockOffsetMs,
  outcomeBanner,
  latestEvent,
  dismissOutcome,
  placeBid,
  passCurrentPlayer,
  sendChatMessage,
  onRoomUpdated,
  onSelectTab,
}: LiveAuctionArenaViewProps) {
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.75);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [rightTab, setRightTab] = useState<'BIDS' | 'CHAT'>('BIDS');
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showWatchlist, setShowWatchlist] = useState(false);
  const [bidBusy, setBidBusy] = useState(false);
  const [hostBusy, setHostBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [remainingMs, setRemainingMs] = useState(0);

  const lastHandledEventIdRef = useRef<number | null>(null);
  const lastTickSecondRef = useRef<number | null>(null);

  const speechAvailable = isSpeechSupported();

  const me = useMemo(
    () => room.participants.find((p) => p.userUid === currentUid) ?? null,
    [room.participants, currentUid],
  );

  const activeFranchises = useMemo(
    () => room.participants.filter((p) => Boolean(p.teamCode)),
    [room.participants],
  );

  const currentPlayerStats = useMemo(
    () => (room.currentPlayer ? getVerifiedPlayerStats(room.currentPlayer.name) : null),
    [room.currentPlayer],
  );

  const latestCommentary = room.commentaryFeed[0] ?? null;

  const upNextPlayers = useMemo(
    () =>
      room.playerPool
        .filter((item) => item.status === 'PENDING')
        .sort((a, b) => a.lotOrder - b.lotOrder)
        .slice(0, 5),
    [room.playerPool],
  );

  // Synchronized server countdown clock + countdown ticking audio
  useEffect(() => {
    if (room.status === 'PAUSED' && typeof room.remainingMsOnPause === 'number') {
      setRemainingMs(room.remainingMsOnPause);
      return;
    }
    if (room.status !== 'LIVE' || !room.timerEndsAt) {
      setRemainingMs(0);
      return;
    }

    const endMs = new Date(room.timerEndsAt).getTime();
    const update = () => {
      const serverNow = Date.now() + clockOffsetMs;
      const diff = Math.max(0, endMs - serverNow);
      setRemainingMs(diff);

      const sec = Math.ceil(diff / 1000);
      if (sec > 0 && sec <= 5 && lastTickSecondRef.current !== sec) {
        lastTickSecondRef.current = sec;
        playCountdownTick(muted, sec <= 3, volume);
      }
    };

    update();
    const id = window.setInterval(update, 100);
    return () => window.clearInterval(id);
  }, [room.status, room.timerEndsAt, room.remainingMsOnPause, clockOffsetMs, muted, volume]);

  // Event-driven Audio FX & Optional Auctioneer Voice Announcements
  useEffect(() => {
    if (!latestEvent || latestEvent.id === lastHandledEventIdRef.current) return;
    lastHandledEventIdRef.current = latestEvent.id;

    switch (latestEvent.eventType) {
      case 'AUCTION_STARTED':
        playAuctionStart(muted, volume);
        break;
      case 'PLAYER_PRESENTED':
        playPlayerPresentation(muted, volume);
        if (latestEvent.playerName && latestEvent.amountLakhs) {
          announcePlayerPresented(
            latestEvent.playerName,
            latestEvent.amountLakhs,
            voiceEnabled,
            volume,
          );
        }
        break;
      case 'BID_PLACED':
        playBidChime(muted, volume);
        if (latestEvent.teamCode && latestEvent.amountLakhs) {
          announceBidPlaced(latestEvent.teamCode, latestEvent.amountLakhs, voiceEnabled, volume);
        }
        break;
      case 'GOING_ONCE':
        playGoingOnce(muted, volume);
        announceGoingOnce(voiceEnabled, volume);
        break;
      case 'GOING_TWICE':
        playGoingTwice(muted, volume);
        announceGoingTwice(voiceEnabled, volume);
        break;
      case 'PLAYER_SOLD':
        playGavelSold(muted, volume);
        if (latestEvent.playerName && latestEvent.teamCode && latestEvent.amountLakhs) {
          announcePlayerSold(
            latestEvent.playerName,
            latestEvent.teamCode,
            latestEvent.amountLakhs,
            voiceEnabled,
            volume,
          );
        }
        break;
      case 'PLAYER_UNSOLD':
        playUnsoldTone(muted, volume);
        if (latestEvent.playerName) {
          announcePlayerUnsold(latestEvent.playerName, voiceEnabled, volume);
        }
        break;
      default:
        break;
    }
  }, [latestEvent, muted, volume, voiceEnabled]);

  const bidEligibility = useMemo(() => {
    if (isSpectator) {
      return { allowed: false, reason: 'Spectator Mode: Bidding is disabled.' };
    }
    if (room.status === 'PAUSED') {
      return { allowed: false, reason: 'Auction is paused by the host.' };
    }
    if (room.status !== 'LIVE') {
      return { allowed: false, reason: 'Auction is not live.' };
    }
    if (!room.currentPlayer || room.nextBidLakhs === null) {
      return { allowed: false, reason: 'Waiting for the host to present the next player.' };
    }
    if (remainingMs <= 0) {
      return { allowed: false, reason: 'Bidding timer expired.' };
    }
    if (!me) {
      return { allowed: false, reason: 'Join as a franchise owner to place bids.' };
    }
    return validateParticipantBid({
      participant: me,
      currentPlayer: room.currentPlayer,
      nextBidLakhs: room.nextBidLakhs,
      currentHighestTeamCode: room.currentHighestTeamCode,
      rules: room.rules,
    });
  }, [room, me, isSpectator, remainingMs]);

  const handlePlaceBid = async () => {
    if (!bidEligibility.allowed || room.nextBidLakhs === null) return;
    setBidBusy(true);
    setActionError(null);
    try {
      await placeBid(room.nextBidLakhs);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Bid could not be placed.');
    } finally {
      setBidBusy(false);
    }
  };

  const handlePass = async () => {
    if (isSpectator) return;
    setBidBusy(true);
    setActionError(null);
    try {
      await passCurrentPlayer();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Could not pass.');
    } finally {
      setBidBusy(false);
    }
  };

  const runHostAction = async (endpoint: string, body?: unknown) => {
    setHostBusy(true);
    setActionError(null);
    try {
      const res = await apiRequest<{ room: RoomSnapshot }>(
        `/api/rooms/${encodeURIComponent(room.code)}/admin/${endpoint}`,
        { method: 'POST', body },
      );
      onRoomUpdated(res.room);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Host action failed.');
    } finally {
      setHostBusy(false);
    }
  };

  const totalTimerMs = Math.max(1000, room.rules.countdownSeconds * 1000);
  const timerPct = Math.min(100, Math.max(0, (remainingMs / totalTimerMs) * 100));
  const secondsLeft = (remainingMs / 1000).toFixed(1);
  const isUrgent = remainingMs > 0 && remainingMs <= 5000;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-4">
      {/* Live Audio, Voice & Watchlist Utility Strip + Live Commentary Ticker */}
      <div className="rounded-xl bg-[#0B0F17] border border-white/10 px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Live Broadcast Commentary Ticker */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <Radio className="w-4 h-4 text-[#D9A441] shrink-0" />
          <div className="min-w-0">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#D9A441] block">
              Live Broadcast Commentary
            </span>
            <p className="text-sm font-medium text-white truncate">
              {latestCommentary
                ? latestCommentary.commentary
                : 'Welcome to the IPL 2027 Mega Auction! Waiting for the first lot.'}
            </p>
          </div>
        </div>

        {/* Audio Volume, Voice TTS & Private Watchlist Controls */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-2 rounded-lg bg-[#06080D] border border-white/10 px-2.5 py-1.5">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="text-slate-300 hover:text-white cursor-pointer"
              title={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            >
              {muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-[#D9A441]" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => {
                const v = Number(e.target.value);
                setVolume(v);
                if (v > 0 && muted) setMuted(false);
              }}
              aria-label="Sound effects volume"
              className="w-20 accent-[#D9A441] cursor-pointer"
            />
          </div>

          {speechAvailable && (
            <button
              type="button"
              onClick={() => setVoiceEnabled((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                voiceEnabled
                  ? 'bg-[#2563EB]/20 border-[#3B82F6] text-blue-200'
                  : 'bg-[#06080D] border-white/12 text-slate-400 hover:text-white'
              }`}
              title="Toggle browser text-to-speech auctioneer voice announcements"
            >
              {voiceEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
              Voice {voiceEnabled ? 'ON' : 'OFF'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowWatchlist(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#06080D] border border-white/15 text-xs font-semibold text-slate-200 hover:border-[#D9A441] hover:text-[#F0C45E] transition-colors cursor-pointer"
          >
            <Star className="w-3.5 h-3.5 text-[#D9A441]" />
            My Watchlist
          </button>
        </div>
      </div>

      {/* Host Live Auctioneer Quick Control Bar */}
      {isHost && room.status !== 'COMPLETED' && (
        <div className="rounded-xl bg-[#0B0F17] border border-[#D9A441]/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            <Gavel className="w-4 h-4 text-[#D9A441]" />
            <span className="font-semibold text-white">Auctioneer Controls</span>
            <span className="text-slate-600">·</span>
            <span className="font-mono-num text-slate-400">
              {room.poolStats.pending} Pending · {room.poolStats.sold} Sold ·{' '}
              {room.poolStats.unsold} Unsold
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {room.status === 'LOBBY' && (
              <button
                type="button"
                disabled={hostBusy}
                onClick={() => runHostAction('start')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#D9A441] text-[#06080D] text-xs font-bold hover:bg-[#F0C45E] cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Start Auction
              </button>
            )}

            {room.status === 'LIVE' && !room.currentPlayer && room.poolStats.pending > 0 && (
              <button
                type="button"
                disabled={hostBusy}
                onClick={() => runHostAction('next-player')}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#D9A441] text-[#06080D] text-xs font-bold hover:bg-[#F0C45E] cursor-pointer"
              >
                <FastForward className="w-3.5 h-3.5" />
                Present Next Player
              </button>
            )}

            {room.status === 'LIVE' &&
              !room.currentPlayer &&
              room.poolStats.pending === 0 &&
              room.poolStats.unsold + room.poolStats.skipped > 0 && (
                <button
                  type="button"
                  disabled={hostBusy}
                  onClick={() => runHostAction('reopen-unsold')}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-bold hover:bg-[#3B82F6] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Launch Unsold Round {room.currentRound + 1} ({room.poolStats.unsold + room.poolStats.skipped})
                </button>
              )}

            {room.status === 'LIVE' && room.currentPlayer && (
              <>
                <button
                  type="button"
                  disabled={hostBusy}
                  onClick={() => runHostAction('hammer')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 cursor-pointer"
                >
                  <Gavel className="w-3.5 h-3.5" />
                  {room.currentHighestTeamCode ? 'Hammer Sold Now' : 'Mark Unsold'}
                </button>
                <button
                  type="button"
                  disabled={hostBusy}
                  onClick={() => runHostAction('correct-bid')}
                  className="px-3 py-1.5 rounded-lg bg-white/8 text-slate-200 text-xs font-semibold hover:bg-white/15 cursor-pointer"
                >
                  Undo Bid
                </button>
                <button
                  type="button"
                  disabled={hostBusy}
                  onClick={() => runHostAction('skip')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/8 text-slate-200 text-xs font-semibold hover:bg-white/15 cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  Skip
                </button>
              </>
            )}

            {room.status === 'LIVE' && (
              <button
                type="button"
                disabled={hostBusy}
                onClick={() => runHostAction('pause')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-white/15 text-slate-200 text-xs font-semibold hover:bg-white/10 cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
                Pause
              </button>
            )}

            {room.status === 'PAUSED' && (
              <button
                type="button"
                disabled={hostBusy}
                onClick={() => runHostAction('resume')}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#D9A441] text-[#06080D] text-xs font-bold hover:bg-[#F0C45E] cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Resume
              </button>
            )}

            <button
              type="button"
              onClick={() => onSelectTab('admin')}
              className="px-3 py-1.5 rounded-lg border border-white/15 text-xs font-semibold text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              Full Controls
            </button>
          </div>
        </div>
      )}

      {actionError && (
        <div className="rounded-lg bg-red-500/12 border border-red-500/35 px-4 py-2.5 text-sm text-red-200 flex items-center justify-between">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-xs text-red-300 underline ml-4 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* MAIN 3-COLUMN ARENA STAGE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT PANEL: Participating Franchises */}
        <aside className="order-2 lg:order-1 lg:col-span-3 rounded-xl bg-[#0B0F17] border border-white/10 overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white tracking-wide">
              Franchise Purses ({activeFranchises.length})
            </h2>
            <span className="text-[11px] font-mono-num text-slate-400">
              Max {room.rules.maxSquadSize} · OS {room.rules.maxOverseas}
            </span>
          </div>

          <div className="divide-y divide-white/8 max-h-[580px] overflow-y-auto">
            {activeFranchises.map((p) => {
              const teamCode = p.teamCode!;
              const franchise = FRANCHISE_MAP[teamCode];
              const isLeading = room.currentHighestTeamCode === teamCode;
              const isMe = p.userUid === currentUid;

              return (
                <div
                  key={p.id}
                  className={`px-4 py-3 transition-colors ${
                    isLeading
                      ? 'bg-[#D9A441]/14'
                      : isMe
                        ? 'bg-[#2563EB]/10'
                        : 'hover:bg-white/[0.02]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FranchiseCrest code={teamCode} size="sm" />
                      <div className="min-w-0">
                        <p className="font-display text-sm font-bold text-white tracking-wide truncate">
                          {teamCode}
                          {isMe && (
                            <span className="ml-1.5 font-sans text-[11px] font-semibold text-[#3B82F6]">
                              (You)
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {p.displayName} · {franchise.city}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-mono-num text-sm font-bold text-[#D9A441]">
                        {formatLakhs(p.remainingPurseLakhs)}
                      </p>
                      <p className="font-mono-num text-[11px] text-slate-400">
                        {p.totalPlayers}/{room.rules.maxSquadSize} · OS {p.overseasCount}/
                        {room.rules.maxOverseas}
                      </p>
                    </div>
                  </div>

                  {(isLeading || p.hasPassedCurrent) && (
                    <div className="mt-1.5 flex items-center justify-between text-[11px]">
                      {isLeading ? (
                        <span className="font-semibold text-[#F0C45E]">
                          Holding Highest Bid · {formatLakhs(room.currentBidLakhs)}
                        </span>
                      ) : (
                        <span className="text-slate-500">Passed on current lot</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        {/* CENTER STAGE: Active Player Card + Countdown + Bottom Bid Deck */}
        <section className="order-1 lg:order-2 lg:col-span-6 space-y-4">
          <div className="relative rounded-xl bg-[#0B0F17] border border-white/12 overflow-hidden min-h-[470px] flex flex-col justify-between">
            {/* Subtle stadium stage background texture */}
            <div className="absolute inset-0 pointer-events-none opacity-20">
              <img
                src="/src/assets/images/auction_podium_stage_1796742294528.jpg"
                alt=""
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-[#06080D]/80 via-[#0B0F17]/92 to-[#06080D]" />
            </div>

            {/* SOLD / UNSOLD Dramatic Broadcast Overlay */}
            {outcomeBanner && (
              <div className="absolute inset-0 z-30 bg-[#06080D]/95 backdrop-blur-md flex flex-col items-center justify-center p-8 text-center">
                <p
                  className={`font-display text-6xl sm:text-7xl font-bold tracking-[0.12em] ${
                    outcomeBanner.type === 'SOLD' ? 'text-[#D9A441]' : 'text-slate-400'
                  }`}
                >
                  {outcomeBanner.type}!
                </p>

                <h3 className="mt-4 font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
                  {outcomeBanner.playerName}
                </h3>
                <p className="mt-1 text-sm text-slate-400">
                  {outcomeBanner.nationality} · {outcomeBanner.playerRole}
                </p>

                {outcomeBanner.type === 'SOLD' &&
                  outcomeBanner.teamCode &&
                  outcomeBanner.finalPriceLakhs && (
                    <div className="mt-6 flex flex-col items-center gap-3">
                      <FranchiseCrest code={outcomeBanner.teamCode} size="xl" />
                      <p className="text-xs font-semibold tracking-wider text-slate-400">
                        SOLD TO: {FRANCHISE_MAP[outcomeBanner.teamCode].name.toUpperCase()}
                      </p>
                      <p className="font-mono-num text-3xl sm:text-4xl font-bold text-[#F0C45E]">
                        FINAL PRICE: {formatLakhs(outcomeBanner.finalPriceLakhs)}
                      </p>
                    </div>
                  )}

                {outcomeBanner.type === 'UNSOLD' && (
                  <p className="mt-5 text-sm text-slate-400 max-w-sm">
                    No franchise placed an opening bid. The host can bring this player back in the
                    accelerated Unsold Round.
                  </p>
                )}

                <button
                  type="button"
                  onClick={dismissOutcome}
                  className="mt-8 px-5 py-2 rounded-lg border border-white/15 text-xs font-semibold text-slate-300 hover:bg-white/10 cursor-pointer"
                >
                  Continue
                </button>
              </div>
            )}

            {room.currentPlayer ? (
              <div className="relative z-10 p-5 sm:p-6 flex-1 flex flex-col justify-between gap-5">
                {/* Stage Header: Lot & Countdown */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
                  <div className="text-xs text-slate-300 flex flex-wrap items-center gap-2">
                    <span className="font-mono-num font-bold text-[#D9A441]">
                      LOT #{room.currentLotNumber}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span>{room.currentPlayer.auctionSet}</span>
                    <span className="text-slate-600">·</span>
                    <span>{room.currentPlayer.cappedStatus}</span>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setShowProfileModal(true)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/8 hover:bg-white/15 text-xs font-semibold text-slate-200 cursor-pointer"
                    >
                      <BarChart3 className="w-3.5 h-3.5 text-[#3B82F6]" />
                      Stats Profile
                    </button>
                    <div className="text-right">
                      <span className="block text-[10px] text-slate-400">
                        {room.status === 'PAUSED'
                          ? 'PAUSED'
                          : remainingMs > 0 && remainingMs <= 2000 && room.currentHighestTeamCode
                            ? 'GOING TWICE!'
                            : remainingMs > 0 && remainingMs <= 4000 && room.currentHighestTeamCode
                              ? 'GOING ONCE!'
                              : 'COUNTDOWN'}
                      </span>
                      <span
                        className={`font-mono-num text-2xl font-bold leading-none ${
                          room.status === 'PAUSED'
                            ? 'text-amber-400'
                            : isUrgent
                              ? 'text-red-400'
                              : 'text-white'
                        }`}
                      >
                        {secondsLeft}s
                      </span>
                    </div>
                  </div>
                </div>

                {/* Live Countdown Progress Bar */}
                <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden -mt-2">
                  <div
                    className={`h-full transition-all duration-100 ${
                      room.status === 'PAUSED'
                        ? 'bg-amber-400'
                        : isUrgent
                          ? 'bg-red-500'
                          : 'bg-[#D9A441]'
                    }`}
                    style={{ width: `${timerPct}%` }}
                  />
                </div>

                {/* Player Stage Core */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
                  <div className="sm:col-span-5 flex justify-center">
                    <PlayerPortrait player={room.currentPlayer} size="stage" />
                  </div>

                  <div className="sm:col-span-7 space-y-4">
                    <div>
                      <p className="text-xs font-medium text-slate-400">
                        {room.currentPlayer.nationality}
                        {room.currentPlayer.isOverseas ? ' · Overseas' : ' · Indian'} ·{' '}
                        {room.currentPlayer.role}
                      </p>
                      <h1 className="mt-1 font-display text-4xl sm:text-5xl font-bold text-white tracking-wide leading-tight">
                        {room.currentPlayer.name}
                      </h1>
                      <p className="mt-1.5 text-xs text-slate-400">
                        {room.currentPlayer.battingStyle}
                        {room.currentPlayer.bowlingStyle &&
                        room.currentPlayer.bowlingStyle !== 'None'
                          ? ` · ${room.currentPlayer.bowlingStyle}`
                          : ''}
                        {room.currentPlayer.previousTeam !== '—'
                          ? ` · Prev: ${room.currentPlayer.previousTeam}`
                          : ''}
                      </p>
                    </div>

                    {/* Inline Verified Career Snapshot (only when verified stats exist) */}
                    {currentPlayerStats && (
                      <div className="grid grid-cols-4 gap-2 rounded-lg bg-[#06080D]/80 border border-white/10 px-3 py-2 text-center">
                        <div>
                          <span className="block text-[10px] text-slate-500">IPL Mat</span>
                          <span className="font-mono-num text-xs font-bold text-white">
                            {currentPlayerStats.matches}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-slate-500">Runs</span>
                          <span className="font-mono-num text-xs font-bold text-white">
                            {currentPlayerStats.runs !== null ? currentPlayerStats.runs : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-slate-500">
                            {room.currentPlayer.role === 'Bowler' ? 'Wkts' : 'SR'}
                          </span>
                          <span className="font-mono-num text-xs font-bold text-[#F0C45E]">
                            {room.currentPlayer.role === 'Bowler'
                              ? (currentPlayerStats.wickets ?? '—')
                              : currentPlayerStats.strikeRate !== null
                                ? currentPlayerStats.strikeRate.toFixed(1)
                                : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-slate-500">
                            {room.currentPlayer.role === 'Bowler' ? 'Econ' : 'Avg'}
                          </span>
                          <span className="font-mono-num text-xs font-bold text-white">
                            {room.currentPlayer.role === 'Bowler'
                              ? currentPlayerStats.economy !== null
                                ? currentPlayerStats.economy.toFixed(2)
                                : '—'
                              : currentPlayerStats.battingAverage !== null
                                ? currentPlayerStats.battingAverage.toFixed(1)
                                : '—'}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Base Price vs Current Highest Bid */}
                    <div className="grid grid-cols-2 gap-4 pt-3 border-t border-white/10">
                      <div>
                        <span className="block text-xs text-slate-400">Base Price</span>
                        <span className="font-mono-num text-xl font-bold text-slate-200">
                          {formatLakhsCompact(room.currentPlayer.basePriceLakhs)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-xs text-slate-400">
                          {room.currentHighestTeamCode ? 'Current Highest Bid' : 'Opening Bid'}
                        </span>
                        <span className="font-mono-num text-3xl font-bold text-[#F0C45E]">
                          {room.currentHighestTeamCode
                            ? formatLakhs(room.currentBidLakhs)
                            : formatLakhs(room.currentPlayer.basePriceLakhs)}
                        </span>
                      </div>
                    </div>

                    {/* Current Highest Bidding Franchise */}
                    <div className="rounded-lg bg-[#06080D]/90 border border-white/12 p-3.5 flex items-center justify-between gap-3">
                      {room.currentHighestTeamCode ? (
                        <>
                          <div className="flex items-center gap-3 min-w-0">
                            <FranchiseCrest code={room.currentHighestTeamCode} size="md" />
                            <div className="min-w-0">
                              <p className="text-[11px] text-[#D9A441] font-semibold">
                                Leading Franchise
                              </p>
                              <p className="font-display text-lg font-bold text-white truncate">
                                {FRANCHISE_MAP[room.currentHighestTeamCode].name}
                              </p>
                            </div>
                          </div>
                          <span className="text-xs text-slate-400 truncate max-w-[110px]">
                            {room.participants.find(
                              (p) => p.teamCode === room.currentHighestTeamCode,
                            )?.displayName || ''}
                          </span>
                        </>
                      ) : (
                        <p className="text-sm text-slate-400">
                          No bids placed yet. First human bidder opens at{' '}
                          <span className="font-mono-num font-semibold text-white">
                            {formatLakhs(room.currentPlayer.basePriceLakhs)}
                          </span>
                          .
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* Waiting between players */
              <div className="relative z-10 p-10 flex-1 flex flex-col items-center justify-center text-center">
                <Gavel className="w-10 h-10 text-[#D9A441] mb-4" />
                <h2 className="font-display text-3xl font-bold text-white tracking-wide">
                  {room.status === 'LOBBY'
                    ? 'Auction Has Not Started Yet'
                    : room.status === 'TRADING'
                      ? 'PLAYER TRADING WINDOW IS OPEN!'
                      : room.status === 'SQUAD_SELECTION'
                        ? 'BUILD YOUR FINAL PLAYING XI'
                        : room.status === 'COMPLETED'
                          ? 'THE AUCTION IS COMPLETE!'
                          : 'Stage Ready for Next Player'}
                </h2>
                <p className="mt-2 text-sm text-slate-400 max-w-md">
                  {room.status === 'LOBBY'
                    ? 'Head to the Waiting Lobby so all participants can select their IPL franchises and mark Ready.'
                    : room.status === 'TRADING'
                      ? 'Auction bidding has concluded! Negotiate human-to-human player swaps, multi-player deals, and cash trades before the Trading Window closes.'
                      : room.status === 'SQUAD_SELECTION'
                        ? 'Trading is locked. Select your balanced 11-player Playing XI, Captain, Vice-Captain, Wicketkeeper, and Impact Player.'
                        : room.status === 'COMPLETED'
                          ? 'All phases are finalized. Compare franchises, view awards, export your Final Team Report, or watch the Auction Replay.'
                          : isHost
                            ? 'Click "Present Next Player" in your Auctioneer Controls above, or choose any player from the Queue or Auctioneer Panel.'
                            : 'Waiting for the human auctioneer host to call the next player onto the stage.'}
                </p>
                {room.status === 'TRADING' && (
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectTab('trade')}
                      className="px-6 py-2.5 rounded-lg bg-[#D9A441] text-[#06080D] text-sm font-bold cursor-pointer hover:bg-[#F0C45E]"
                    >
                      Open Player Trading Centre →
                    </button>
                  </div>
                )}
                {room.status === 'SQUAD_SELECTION' && (
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectTab('playing-xi')}
                      className="px-6 py-2.5 rounded-lg bg-emerald-500 text-[#06080D] text-sm font-bold cursor-pointer hover:bg-emerald-400"
                    >
                      Open Playing XI Builder →
                    </button>
                  </div>
                )}
                {room.status === 'COMPLETED' && (
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectTab('compare')}
                      className="px-6 py-2.5 rounded-lg bg-[#D9A441] text-[#06080D] text-sm font-bold cursor-pointer hover:bg-[#F0C45E]"
                    >
                      Franchise Comparison & Awards
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectTab('results')}
                      className="px-5 py-2.5 rounded-lg border border-white/15 text-sm font-semibold text-white hover:bg-white/10 cursor-pointer"
                    >
                      Auction Results
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectTab('replay')}
                      className="px-5 py-2.5 rounded-lg border border-white/15 text-sm font-semibold text-white hover:bg-white/10 cursor-pointer"
                    >
                      Watch Replay
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* BOTTOM ACTION DECK: BID & PASS (or Spectator Read-Only Bar) */}
          {isSpectator ? (
            <div className="rounded-xl bg-[#0B0F17] border border-[#3B82F6]/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Eye className="w-5 h-5 text-[#3B82F6] shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-white">Watching in Spectator Mode</p>
                  <p className="text-xs text-slate-400">
                    Bidding and franchise controls are locked. Follow live commentary, leaderboard,
                    and room chat.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectTab('leaderboard')}
                  className="px-3.5 py-2 rounded-lg bg-white/8 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
                >
                  Live Leaderboard
                </button>
                <button
                  type="button"
                  onClick={() => onSelectTab('teams')}
                  className="px-3.5 py-2 rounded-lg bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#3B82F6] cursor-pointer"
                >
                  All Squads
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <button
                  type="button"
                  disabled={!bidEligibility.allowed || bidBusy}
                  onClick={handlePlaceBid}
                  className="sm:col-span-8 min-h-[60px] py-4 px-6 rounded-xl bg-[#D9A441] text-[#06080D] font-display text-2xl font-bold tracking-wider hover:bg-[#F0C45E] active:scale-[0.99] disabled:bg-white/10 disabled:text-slate-500 transition-all cursor-pointer disabled:cursor-not-allowed"
                >
                  {bidBusy
                    ? 'SUBMITTING BID...'
                    : room.currentPlayer && room.nextBidLakhs !== null
                      ? `BID ${formatLakhs(room.nextBidLakhs)}`
                      : 'WAITING FOR PLAYER'}
                </button>

                <button
                  type="button"
                  disabled={
                    bidBusy ||
                    room.status !== 'LIVE' ||
                    !room.currentPlayer ||
                    !me?.teamCode ||
                    me.hasPassedCurrent ||
                    room.currentHighestTeamCode === me.teamCode
                  }
                  onClick={handlePass}
                  className="sm:col-span-4 min-h-[56px] py-4 px-5 rounded-xl border border-white/15 bg-white/5 text-white font-display text-xl font-bold tracking-wider hover:bg-white/12 disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  {me?.hasPassedCurrent ? 'PASSED' : 'PASS'}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">
                  {bidEligibility.allowed
                    ? `Bidding as ${me?.teamCode} · Remaining Purse: ${formatLakhs(me?.remainingPurseLakhs ?? 0)}`
                    : bidEligibility.reason}
                </span>
                {me?.teamCode && (
                  <button
                    type="button"
                    onClick={() => onSelectTab('my-team')}
                    className="font-semibold text-[#3B82F6] hover:text-blue-400 cursor-pointer"
                  >
                    View My {me.teamCode} Squad ({me.totalPlayers}) →
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {/* RIGHT PANEL: Clean Tab Switch — Bids & Commentary vs Room Chat */}
        <aside className="order-3 lg:col-span-3 rounded-xl bg-[#0B0F17] border border-white/10 overflow-hidden flex flex-col">
          <div className="p-2 border-b border-white/10 bg-[#080B12] grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setRightTab('BIDS')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                rightTab === 'BIDS'
                  ? 'bg-[#D9A441] text-[#06080D]'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              Bids & Feed ({room.currentPlayerBids.filter((b) => !b.isCorrected).length})
            </button>
            <button
              type="button"
              onClick={() => setRightTab('CHAT')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                rightTab === 'CHAT'
                  ? 'bg-[#D9A441] text-[#06080D]'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Room Chat ({room.chatMessages.length})
            </button>
          </div>

          {rightTab === 'CHAT' ? (
            <RoomChatPanel
              room={room}
              currentUid={currentUid}
              isHost={isHost}
              sendChatMessage={sendChatMessage}
              onRoomUpdated={onRoomUpdated}
            />
          ) : (
            <>
              <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-white tracking-wide">
                  Current Lot Bids
                </h2>
                <span className="font-mono-num text-[11px] text-slate-400">
                  {room.currentPlayerBids.filter((b) => !b.isCorrected).length} valid
                </span>
              </div>

              <div className="divide-y divide-white/8 max-h-[235px] overflow-y-auto">
                {room.currentPlayerBids.length === 0 ? (
                  <p className="px-4 py-6 text-xs text-slate-500 text-center">
                    No bids submitted on the active lot yet.
                  </p>
                ) : (
                  room.currentPlayerBids.map((b, idx) => (
                    <div
                      key={b.id}
                      className={`px-4 py-2.5 flex items-center justify-between gap-2 text-xs ${
                        idx === 0 && !b.isCorrected ? 'bg-[#D9A441]/10' : ''
                      } ${b.isCorrected ? 'opacity-45 line-through' : ''}`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FranchiseCrest code={b.teamCode} size="xs" />
                        <div className="min-w-0">
                          <p className="font-semibold text-white truncate">{b.teamCode}</p>
                          <p className="text-[11px] text-slate-500 truncate">{b.bidderName}</p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono-num font-bold text-[#F0C45E]">
                          {formatLakhs(b.amountLakhs)}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {b.isCorrected
                            ? 'Corrected'
                            : new Date(b.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit',
                              })}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Live Event Commentary Log */}
              <div className="px-4 py-2.5 border-t border-b border-white/10 bg-[#080B12] flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-slate-200 tracking-wide">
                  Live Commentary Log
                </h3>
                <span className="font-mono-num text-[11px] text-slate-400">
                  {room.poolStats.sold} Sold · {room.poolStats.unsold} Unsold
                </span>
              </div>

              <div className="divide-y divide-white/8 max-h-[245px] overflow-y-auto">
                {room.commentaryFeed.length === 0 ? (
                  <p className="px-4 py-6 text-xs text-slate-500 text-center">
                    Event-based auction commentary will stream here live.
                  </p>
                ) : (
                  room.commentaryFeed.slice(0, 25).map((ev) => (
                    <div key={ev.id} className="px-4 py-2.5 text-xs space-y-0.5">
                      <p className="text-slate-200 leading-snug">{ev.commentary}</p>
                      <p className="text-[10px] text-slate-500 font-mono-num">
                        R{ev.roundNumber} ·{' '}
                        {new Date(ev.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </aside>
      </div>

      {/* UP NEXT STRIP (Visible to all participants & spectators) */}
      {upNextPlayers.length > 0 && (
        <section className="rounded-xl bg-[#0B0F17] border border-white/10 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#D9A441]">
                Up Next in Queue
              </span>
              <span className="text-xs text-slate-400">
                Next {upNextPlayers.length} of {room.poolStats.pending} pending players
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('queue')}
              className="text-xs font-semibold text-[#3B82F6] hover:text-blue-400 cursor-pointer"
            >
              View Full Queue {isHost ? '& Reorder' : ''} →
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {upNextPlayers.map((item, index) => (
              <div
                key={item.player.id}
                className="flex items-center gap-2.5 rounded-lg bg-[#06080D] border border-white/8 px-3 py-2.5"
              >
                <span className="font-mono-num text-[11px] font-bold text-[#D9A441] w-5 shrink-0">
                  #{index + 1}
                </span>
                <PlayerPortrait player={item.player} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-white truncate">{item.player.name}</p>
                  <p className="text-[11px] text-slate-400 truncate">
                    {item.player.detailedCategory} · {item.player.nationality}
                  </p>
                  <p className="font-mono-num text-[11px] font-semibold text-[#F0C45E]">
                    Base {formatLakhsCompact(item.player.basePriceLakhs)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Player Verified Stats Modal */}
      {showProfileModal && room.currentPlayer && (
        <PlayerProfileModal
          player={room.currentPlayer}
          onClose={() => setShowProfileModal(false)}
        />
      )}

      {/* Private Watchlist Drawer */}
      {showWatchlist && (
        <WatchlistDrawer roomPool={room.playerPool} onClose={() => setShowWatchlist(false)} />
      )}
    </div>
  );
}
