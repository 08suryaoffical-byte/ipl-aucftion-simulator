import { useState } from 'react';
import { Check } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { FranchiseCrest } from '../../components/FranchiseCrest.tsx';
import { IPL_FRANCHISES, type TeamCode } from '../../shared/franchises.ts';
import type { RoomSnapshot } from '../../shared/types.ts';
import type { RoomTab } from '../../components/RoomSubNav.tsx';

interface FranchiseSelectionViewProps {
  room: RoomSnapshot;
  currentUid: string;
  isHost: boolean;
  onRoomUpdated: (snap: RoomSnapshot) => void;
  onSelectTab: (tab: RoomTab) => void;
}

export function FranchiseSelectionView({
  room,
  currentUid,
  isHost,
  onRoomUpdated,
  onSelectTab,
}: FranchiseSelectionViewProps) {
  const [selectedTargetUid, setSelectedTargetUid] = useState(currentUid);
  const [busyTeam, setBusyTeam] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canAssignOthers = isHost && room.status === 'LOBBY';
  const canSelfSelect =
    room.status === 'LOBBY' && (room.rules.teamAssignmentMode === 'SELF_SELECT' || isHost);

  const handleSelectFranchise = async (teamCode: TeamCode | null) => {
    setBusyTeam(teamCode || 'NONE');
    setError(null);
    try {
      const res = await apiRequest<{ room: RoomSnapshot }>(
        `/api/rooms/${encodeURIComponent(room.code)}/franchise`,
        {
          method: 'POST',
          body: {
            teamCode,
            targetUserUid: canAssignOthers ? selectedTargetUid : currentUid,
          },
        },
      );
      onRoomUpdated(res.room);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to select franchise.');
    } finally {
      setBusyTeam(null);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="text-xs font-medium text-[#D9A441] tracking-wide mb-1">
            One Human Owner per Franchise · No AI Teams
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
            Select Your IPL Franchise
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            {room.status !== 'LOBBY'
              ? 'Franchise selections are locked while the auction is active.'
              : room.rules.teamAssignmentMode === 'HOST_ASSIGN' && !isHost
                ? 'This room uses Host Assignment mode. The host will assign your franchise.'
                : 'Claim any available IPL franchise below, then return to the Waiting Lobby to mark Ready.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {canAssignOthers && (
            <div className="flex items-center gap-2">
              <label htmlFor="assign-target" className="text-xs text-slate-400 whitespace-nowrap">
                Assigning for:
              </label>
              <select
                id="assign-target"
                value={selectedTargetUid}
                onChange={(e) => setSelectedTargetUid(e.target.value)}
                className="rounded-lg bg-[#0B0F17] border border-white/15 px-3 py-2 text-xs font-semibold text-white focus:border-[#D9A441] focus:outline-none"
              >
                {room.participants.map((p) => (
                  <option key={p.userUid} value={p.userUid}>
                    {p.displayName} {p.teamCode ? `(${p.teamCode})` : '(Unassigned)'}
                  </option>
                ))}
              </select>
            </div>
          )}
          <button
            type="button"
            onClick={() => onSelectTab('lobby')}
            className="px-4 py-2 rounded-lg bg-[#D9A441] text-[#06080D] text-xs font-semibold hover:bg-[#F0C45E] transition-colors cursor-pointer"
          >
            Back to Waiting Lobby
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {IPL_FRANCHISES.map((team) => {
          const owner = room.participants.find((p) => p.teamCode === team.code);
          const isOwnedByTarget = owner?.userUid === (canAssignOthers ? selectedTargetUid : currentUid);
          const isTakenByOther = Boolean(owner && !isOwnedByTarget);

          return (
            <div
              key={team.code}
              className={`rounded-xl bg-[#0B0F17] border p-5 flex flex-col justify-between gap-5 transition-colors ${
                isOwnedByTarget
                  ? 'border-[#D9A441]'
                  : isTakenByOther
                    ? 'border-white/8 opacity-75'
                    : 'border-white/12 hover:border-white/25'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <FranchiseCrest code={team.code} size="lg" />
                  <span className="font-mono-num text-xs text-slate-400">
                    {team.titles > 0 ? `${team.titles}x Champ` : team.city}
                  </span>
                </div>

                <div>
                  <h2 className="font-display text-xl font-bold text-white tracking-wide">
                    {team.name}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">{team.homeGround}</p>
                </div>
              </div>

              <div className="pt-3 border-t border-white/10">
                {isOwnedByTarget ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D9A441]">
                      <Check className="w-4 h-4" />
                      {owner?.displayName}
                    </span>
                    {canSelfSelect && (
                      <button
                        type="button"
                        disabled={busyTeam !== null}
                        onClick={() => handleSelectFranchise(null)}
                        className="text-xs text-slate-400 hover:text-white cursor-pointer"
                      >
                        Release
                      </button>
                    )}
                  </div>
                ) : isTakenByOther ? (
                  <p className="text-xs text-slate-400 truncate">
                    Claimed by <span className="text-white font-semibold">{owner?.displayName}</span>
                  </p>
                ) : (
                  <button
                    type="button"
                    disabled={!canSelfSelect || busyTeam !== null}
                    onClick={() => handleSelectFranchise(team.code)}
                    className="w-full py-2.5 rounded-lg bg-white/8 hover:bg-[#D9A441] hover:text-[#06080D] text-white text-xs font-semibold transition-colors disabled:opacity-40 cursor-pointer"
                  >
                    {busyTeam === team.code ? 'Assigning...' : `Claim ${team.code}`}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
