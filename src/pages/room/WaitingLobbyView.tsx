import { useState } from 'react';
import { Check, Copy, Eye, MessageCircle, Play, Share2, ShieldCheck, UserCheck } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { FranchiseCrest } from '../../components/FranchiseCrest.tsx';
import { InviteShareModal, buildInviteMessage } from '../../components/InviteShareModal.tsx';
import { FRANCHISE_MAP, IPL_FRANCHISES, type TeamCode } from '../../shared/franchises.ts';
import { formatLakhsCompact } from '../../shared/auctionRules.ts';
import type { RoomSnapshot } from '../../shared/types.ts';
import type { RoomTab } from '../../components/RoomSubNav.tsx';

interface WaitingLobbyViewProps {
  room: RoomSnapshot;
  currentUid: string;
  isHost: boolean;
  onRoomUpdated: (snap: RoomSnapshot) => void;
  onSelectTab: (tab: RoomTab) => void;
}

export function WaitingLobbyView({
  room,
  currentUid,
  isHost,
  onRoomUpdated,
  onSelectTab,
}: WaitingLobbyViewProps) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const me = room.participants.find((p) => p.userUid === currentUid);
  const amSpectator = room.spectators.some((s) => s.userUid === currentUid);
  const assignedParticipants = room.participants.filter((p) => Boolean(p.teamCode));
  const allAssignedReady =
    assignedParticipants.length >= 2 && assignedParticipants.every((p) => p.isReady);

  const inviteUrl = `${window.location.origin}/join-room?code=${room.code}`;
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(
    buildInviteMessage(room.code, inviteUrl),
  )}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleToggleReady = async () => {
    if (!me) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ room: RoomSnapshot }>(
        `/api/rooms/${encodeURIComponent(room.code)}/ready`,
        {
          method: 'POST',
          body: { isReady: !me.isReady },
        },
      );
      onRoomUpdated(res.room);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to update ready status.');
    } finally {
      setBusy(false);
    }
  };

  const handleHostAssignTeam = async (targetUserUid: string, teamCode: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ room: RoomSnapshot }>(
        `/api/rooms/${encodeURIComponent(room.code)}/franchise`,
        {
          method: 'POST',
          body: {
            targetUserUid,
            teamCode: teamCode ? (teamCode as TeamCode) : null,
          },
        },
      );
      onRoomUpdated(res.room);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to assign franchise.');
    } finally {
      setBusy(false);
    }
  };

  const handleStartAuction = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ room: RoomSnapshot }>(
        `/api/rooms/${encodeURIComponent(room.code)}/admin/start`,
        { method: 'POST' },
      );
      onRoomUpdated(res.room);
      onSelectTab('arena');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to start auction.');
    } finally {
      setBusy(false);
    }
  };

  const takenTeams = new Set(
    room.participants.map((p) => p.teamCode).filter((c): c is TeamCode => Boolean(c)),
  );

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Room Code & WhatsApp Invite Strip */}
      <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <p className="text-xs font-medium text-[#D9A441] tracking-wide mb-1">
            Private Multiplayer Waiting Room · 2–10 Human Owners
          </p>
          <h1 className="font-display text-3xl font-bold text-white tracking-wide">
            {room.name}
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Invite friends via WhatsApp or direct room link. Once at least 2 human owners claim a
            franchise and mark Ready, the host can open the live auction stage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="rounded-lg bg-[#06080D] border border-white/15 px-4 py-2">
            <span className="block text-[11px] text-slate-500">Room Code</span>
            <span className="font-mono-num text-2xl font-bold tracking-[0.2em] text-[#D9A441]">
              {room.code}
            </span>
          </div>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-3 rounded-lg bg-[#25D366] text-[#052310] text-xs font-bold hover:bg-[#32df73] transition-colors cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            WhatsApp Invite
          </a>
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-2 px-4 py-3 rounded-lg bg-white/8 border border-white/15 text-xs font-semibold text-white hover:bg-white/15 transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied Link' : 'Copy Link'}
          </button>
          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-3 rounded-lg border border-white/15 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            More Options
          </button>
        </div>
      </div>

      {amSpectator && (
        <div className="rounded-xl bg-[#2563EB]/12 border border-[#3B82F6]/35 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-2.5 text-blue-100">
            <Eye className="w-4 h-4 text-[#3B82F6] shrink-0" />
            <span>
              You are connected in <strong>Spectator Mode</strong>. When the host starts the
              auction, you will automatically view every live bid, purse update, and commentary.
            </span>
          </div>
          {room.status !== 'LOBBY' && (
            <button
              type="button"
              onClick={() => onSelectTab('arena')}
              className="px-4 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold cursor-pointer"
            >
              Watch Live Arena
            </button>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Participants Table */}
        <div className="lg:col-span-8 space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-white tracking-wide">
                Franchise Owners ({room.participants.length}/10)
              </h2>
              {!amSpectator && (
                <button
                  type="button"
                  onClick={() => onSelectTab('franchises')}
                  className="text-xs font-semibold text-[#D9A441] hover:text-[#F0C45E] cursor-pointer"
                >
                  {me?.teamCode ? 'Change Franchise →' : 'Pick Your Franchise →'}
                </button>
              )}
            </div>

            <div className="rounded-xl bg-[#0B0F17] border border-white/10 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 bg-[#080B12] text-xs text-slate-400">
                      <th className="py-3 px-4 font-semibold">Participant</th>
                      <th className="py-3 px-4 font-semibold">IPL Franchise</th>
                      <th className="py-3 px-4 font-semibold">Connection</th>
                      <th className="py-3 px-4 font-semibold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8 text-sm">
                    {room.participants.map((p) => {
                      const isSelf = p.userUid === currentUid;
                      return (
                        <tr key={p.id} className="hover:bg-white/[0.02]">
                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-white">
                              {p.displayName}
                              {isSelf && <span className="ml-2 text-xs text-[#D9A441]">(You)</span>}
                            </p>
                            <p className="text-xs text-slate-500">
                              {p.isHost ? 'Room Host · Auctioneer' : 'Franchise Owner'}
                            </p>
                          </td>
                          <td className="py-3.5 px-4">
                            {isHost && room.status === 'LOBBY' ? (
                              <div className="flex items-center gap-2">
                                {p.teamCode && <FranchiseCrest code={p.teamCode} size="xs" />}
                                <select
                                  value={p.teamCode || ''}
                                  disabled={busy}
                                  onChange={(e) => handleHostAssignTeam(p.userUid, e.target.value)}
                                  className="rounded-md bg-[#06080D] border border-white/15 px-2.5 py-1.5 text-xs text-white focus:border-[#D9A441] focus:outline-none"
                                >
                                  <option value="">Unassigned / Neutral</option>
                                  {IPL_FRANCHISES.map((team) => {
                                    const isTakenByOther =
                                      takenTeams.has(team.code) && p.teamCode !== team.code;
                                    return (
                                      <option
                                        key={team.code}
                                        value={team.code}
                                        disabled={isTakenByOther}
                                      >
                                        {team.code} — {team.name}
                                        {isTakenByOther ? ' (Taken)' : ''}
                                      </option>
                                    );
                                  })}
                                </select>
                              </div>
                            ) : p.teamCode ? (
                              <div className="flex items-center gap-2.5">
                                <FranchiseCrest code={p.teamCode} size="sm" />
                                <div>
                                  <p className="font-display font-bold text-white tracking-wide">
                                    {p.teamCode}
                                  </p>
                                  <p className="text-xs text-slate-400">
                                    {FRANCHISE_MAP[p.teamCode].name}
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-500">No franchise selected</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-xs">
                            <span
                              className={
                                p.isOnline ? 'text-emerald-400 font-medium' : 'text-slate-500'
                              }
                            >
                              {p.isOnline ? 'Connected' : 'Offline'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right text-xs font-semibold">
                            {!p.teamCode ? (
                              <span className="text-slate-500">Selecting Team</span>
                            ) : p.isReady ? (
                              <span className="text-emerald-400">Ready</span>
                            ) : (
                              <span className="text-amber-400">Not Ready</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Ready & Start Controls */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              {me && !amSpectator && room.status === 'LOBBY' && (
                <div className="flex items-center gap-3">
                  {!me.teamCode && (
                    <button
                      type="button"
                      onClick={() => onSelectTab('franchises')}
                      className="px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#3B82F6] transition-colors cursor-pointer"
                    >
                      Select IPL Franchise
                    </button>
                  )}
                  {me.teamCode && (
                    <button
                      type="button"
                      onClick={handleToggleReady}
                      disabled={busy}
                      className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                        me.isReady
                          ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                          : 'bg-white/10 text-white border border-white/15 hover:bg-white/15'
                      }`}
                    >
                      <UserCheck className="w-4 h-4" />
                      {me.isReady ? 'Marked Ready (Click to Undo)' : 'Mark Myself Ready'}
                    </button>
                  )}
                </div>
              )}

              {isHost && room.status === 'LOBBY' && (
                <button
                  type="button"
                  onClick={handleStartAuction}
                  disabled={busy || !allAssignedReady}
                  className="inline-flex items-center gap-2 px-7 py-3 rounded-lg bg-[#D9A441] text-[#06080D] text-sm font-bold hover:bg-[#F0C45E] disabled:opacity-45 transition-colors cursor-pointer"
                  title={
                    allAssignedReady
                      ? 'Start the live IPL auction'
                      : 'Requires at least 2 human participants with selected franchises all marked Ready'
                  }
                >
                  <Play className="w-4 h-4" />
                  Start Live Auction
                </button>
              )}

              {room.status !== 'LOBBY' && (
                <button
                  type="button"
                  onClick={() => onSelectTab(room.status === 'COMPLETED' ? 'results' : 'arena')}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#D9A441] text-[#06080D] text-sm font-semibold cursor-pointer"
                >
                  {room.status === 'COMPLETED' ? 'View Auction Results' : 'Enter Live Auction Arena'}
                </button>
              )}
            </div>
          </div>

          {/* Connected Spectators Section */}
          {room.spectators.length > 0 && (
            <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-[#3B82F6]" />
                  <h3 className="font-display text-lg font-bold text-white tracking-wide">
                    Live Spectators ({room.spectators.length})
                  </h3>
                </div>
                <span className="text-xs text-slate-400">Read-only audience</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {room.spectators.map((spec) => (
                  <div
                    key={spec.id}
                    className="rounded-lg bg-[#06080D] border border-white/8 px-3.5 py-2.5 flex items-center justify-between text-xs"
                  >
                    <span className="font-medium text-white truncate">
                      {spec.displayName}
                      {spec.userUid === currentUid && (
                        <span className="ml-1.5 text-[#3B82F6]">(You)</span>
                      )}
                    </span>
                    <span className={spec.isOnline ? 'text-emerald-400' : 'text-slate-500'}>
                      {spec.isOnline ? 'Live' : 'Away'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Rules Summary Sidebar */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#D9A441]" />
              <h2 className="font-display text-xl font-bold text-white tracking-wide">
                Room Auction Rules
              </h2>
            </div>

            <dl className="divide-y divide-white/8 text-sm">
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-400">Starting Purse</dt>
                <dd className="font-mono-num font-semibold text-[#D9A441]">
                  {formatLakhsCompact(room.rules.startingPurseLakhs)}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-400">Squad Size</dt>
                <dd className="font-mono-num font-semibold text-white">
                  {room.rules.minSquadSize}–{room.rules.maxSquadSize} Players
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-400">Max Overseas</dt>
                <dd className="font-mono-num font-semibold text-white">
                  {room.rules.maxOverseas}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-400">Min Indian</dt>
                <dd className="font-mono-num font-semibold text-white">
                  {room.rules.minIndian}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-400">Bid Countdown</dt>
                <dd className="font-mono-num font-semibold text-white">
                  {room.rules.countdownSeconds}s
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-400">Increment Mode</dt>
                <dd className="font-medium text-white">
                  {room.rules.incrementMode === 'SLAB'
                    ? 'Official Price Slabs'
                    : `Fixed +${formatLakhsCompact(room.rules.fixedIncrementLakhs)}`}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-400">Team Assignment</dt>
                <dd className="font-medium text-white">
                  {room.rules.teamAssignmentMode === 'HOST_ASSIGN'
                    ? 'Host Assigns'
                    : 'Self Selection'}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-400">Player Pool</dt>
                <dd className="font-mono-num font-semibold text-white">
                  {room.poolStats.total} Players
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      {showShareModal && (
        <InviteShareModal
          roomCode={room.code}
          roomName={room.name}
          onClose={() => setShowShareModal(false)}
        />
      )}
    </div>
  );
}
