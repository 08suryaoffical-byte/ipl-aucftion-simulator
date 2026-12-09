import { useState } from 'react';
import { ArrowRight, Eye, Shield } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import type { RoomSnapshot } from '../shared/types.ts';

interface JoinRoomPageProps {
  navigate: (path: string) => void;
  initialCode?: string;
  initialSpectator?: boolean;
}

export function JoinRoomPage({
  navigate,
  initialCode = '',
  initialSpectator = false,
}: JoinRoomPageProps) {
  const { profile } = useAuth();
  const [code, setCode] = useState(initialCode.toUpperCase());
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [asSpectator, setAsSpectator] = useState(initialSpectator);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    if (cleanCode.length < 4) {
      setError('Please enter a valid 6-character auction room code.');
      return;
    }

    setJoining(true);
    setError(null);
    try {
      const res = await apiRequest<{ room: RoomSnapshot }>('/api/rooms/join', {
        method: 'POST',
        body: {
          code: cleanCode,
          displayName: (
            displayName ||
            profile?.displayName ||
            (asSpectator ? 'Spectator' : 'Team Owner')
          ).trim(),
          asSpectator,
        },
      });

      if (res.room.status === 'COMPLETED') {
        navigate(`/room/${res.room.code}/results`);
      } else if (asSpectator) {
        navigate(`/room/${res.room.code}/${res.room.status === 'LOBBY' ? 'lobby' : 'arena'}`);
      } else if (res.room.status === 'LIVE' || res.room.status === 'PAUSED') {
        navigate(`/room/${res.room.code}/arena`);
      } else {
        navigate(`/room/${res.room.code}/franchises`);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to join room.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="max-w-lg mx-auto rounded-xl bg-[#0B0F17] border border-white/10 p-8">
        <p className="text-xs font-medium text-[#3B82F6] tracking-wide mb-2">
          Live Multiplayer Entry
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
          Join Auction Room
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Enter the 6-character room code shared by your host to claim an IPL franchise or watch the
          bidding war live in Spectator Mode.
        </p>

        <form onSubmit={handleJoin} className="mt-7 space-y-5">
          {/* Role Mode Selector */}
          <div>
            <span className="block text-xs font-semibold text-slate-300 mb-2">Entry Role</span>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setAsSpectator(false)}
                className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                  !asSpectator
                    ? 'bg-[#D9A441]/15 border-[#D9A441] text-white'
                    : 'bg-[#06080D] border-white/12 text-slate-400 hover:border-white/25'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Shield className="w-4 h-4 text-[#D9A441]" />
                  Franchise Owner
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Claim a team & place live bids
                </p>
              </button>

              <button
                type="button"
                onClick={() => setAsSpectator(true)}
                className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                  asSpectator
                    ? 'bg-[#2563EB]/20 border-[#3B82F6] text-white'
                    : 'bg-[#06080D] border-white/12 text-slate-400 hover:border-white/25'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Eye className="w-4 h-4 text-[#3B82F6]" />
                  Spectator Mode
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Watch live bids, commentary & chat
                </p>
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="join-code" className="block text-xs font-semibold text-slate-300 mb-2">
              Room Code
            </label>
            <input
              id="join-code"
              type="text"
              required
              maxLength={8}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. IPL27X"
              className="w-full rounded-lg bg-[#06080D] border border-white/15 px-4 py-3.5 text-xl font-mono-num font-bold tracking-[0.25em] text-[#D9A441] placeholder-slate-600 focus:border-[#D9A441] focus:outline-none uppercase"
            />
          </div>

          <div>
            <label htmlFor="join-name" className="block text-xs font-semibold text-slate-300 mb-2">
              Your Display Name
            </label>
            <input
              id="join-name"
              type="text"
              required
              maxLength={40}
              value={displayName || profile?.displayName || ''}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={
                asSpectator
                  ? 'Name shown in viewer list & chat'
                  : 'Name shown to other franchise owners'
              }
              className="w-full rounded-lg bg-[#06080D] border border-white/15 px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-[#D9A441] focus:outline-none"
            />
          </div>

          {asSpectator && (
            <div className="rounded-lg bg-[#2563EB]/10 border border-[#3B82F6]/30 px-4 py-3 text-xs text-blue-200">
              Spectators can watch every player presentation, live bid, purse balance, commentary,
              leaderboard, and chat — bidding and team controls are strictly locked.
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={joining}
            className={`w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg font-semibold text-sm disabled:opacity-60 transition-colors cursor-pointer ${
              asSpectator
                ? 'bg-[#2563EB] text-white hover:bg-[#3B82F6]'
                : 'bg-[#D9A441] text-[#06080D] hover:bg-[#F0C45E]'
            }`}
          >
            {joining
              ? 'Entering Room...'
              : asSpectator
                ? 'Enter Room as Spectator'
                : 'Join Room & Select Franchise'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
