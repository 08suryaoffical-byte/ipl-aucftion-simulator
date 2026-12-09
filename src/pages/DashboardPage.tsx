import { useEffect, useState } from 'react';
import { ArrowRight, Database, History, PlusCircle, Users } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { FranchiseCrest } from '../components/FranchiseCrest.tsx';
import { formatLakhsCompact } from '../shared/auctionRules.ts';
import type { RoomSummary } from '../shared/types.ts';

interface DashboardPageProps {
  navigate: (path: string) => void;
}

export function DashboardPage({ navigate }: DashboardPageProps) {
  const { profile } = useAuth();
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<{ rooms: RoomSummary[] }>('/api/rooms')
      .then((res) => {
        if (active) {
          setRooms(res.rooms);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load your rooms.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeRooms = rooms.filter((r) => r.status !== 'COMPLETED');
  const completedRooms = rooms.filter((r) => r.status === 'COMPLETED');

  const openRoom = (room: RoomSummary) => {
    if (room.status === 'COMPLETED') {
      navigate(`/room/${room.code}/results`);
    } else if (room.status === 'LIVE' || room.status === 'PAUSED') {
      navigate(`/room/${room.code}/arena`);
    } else {
      navigate(`/room/${room.code}/lobby`);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <p className="text-xs font-medium text-[#D9A441] tracking-wide mb-1">
            Franchise Command Center
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
            Welcome back, {profile?.displayName || 'Team Owner'}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/join-room')}
            className="px-4 py-2.5 rounded-lg border border-white/15 text-sm font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Join with Code
          </button>
          <button
            type="button"
            onClick={() => navigate('/create-room')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#D9A441] text-[#06080D] text-sm font-semibold hover:bg-[#F0C45E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            Create Auction Room
          </button>
        </div>
      </div>

      {/* Quick Action Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => navigate('/create-room')}
          className="text-left rounded-xl bg-[#0B0F17] border border-white/10 p-5 hover:border-[#D9A441]/60 transition-colors cursor-pointer"
        >
          <PlusCircle className="w-5 h-5 text-[#D9A441] mb-3" />
          <h2 className="font-display text-lg font-bold text-white tracking-wide">
            Host Private Auction
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Configure purse, squad limits, countdown timer, and generate an invite link.
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('/join-room')}
          className="text-left rounded-xl bg-[#0B0F17] border border-white/10 p-5 hover:border-[#3B82F6]/60 transition-colors cursor-pointer"
        >
          <Users className="w-5 h-5 text-[#3B82F6] mb-3" />
          <h2 className="font-display text-lg font-bold text-white tracking-wide">
            Join Friends&apos; Room
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Enter a 6-character room code, claim an IPL franchise, and join the live stage.
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('/watchlist')}
          className="text-left rounded-xl bg-[#0B0F17] border border-white/10 p-5 hover:border-[#D9A441]/50 transition-colors cursor-pointer"
        >
          <Database className="w-5 h-5 text-[#D9A441] mb-3" />
          <h2 className="font-display text-lg font-bold text-white tracking-wide">
            My Private Watchlist
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Star target players from the 282-player shortlist and save private bidding notes.
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('/history')}
          className="text-left rounded-xl bg-[#0B0F17] border border-white/10 p-5 hover:border-white/25 transition-colors cursor-pointer"
        >
          <History className="w-5 h-5 text-slate-300 mb-3" />
          <h2 className="font-display text-lg font-bold text-white tracking-wide">
            History &amp; Replay
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Replay past bidding wars chronologically and inspect final franchise reports.
          </p>
        </button>
      </div>

      {/* Active Rooms List */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-white tracking-wide">
            Active Auction Rooms
          </h2>
          <span className="text-xs font-mono-num text-slate-400">
            {activeRooms.length} active · {completedRooms.length} completed
          </span>
        </div>

        {error && (
          <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-36 rounded-xl bg-[#0B0F17] border border-white/10 animate-pulse"
              />
            ))}
          </div>
        ) : activeRooms.length === 0 ? (
          <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-10 text-center">
            <h3 className="font-display text-xl font-bold text-white">No active auction rooms yet</h3>
            <p className="mt-2 text-sm text-slate-400 max-w-md mx-auto">
              Create your first private IPL 2027 auction room or enter a room code shared by a friend.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/create-room')}
                className="px-5 py-2.5 rounded-lg bg-[#D9A441] text-[#06080D] text-sm font-semibold hover:bg-[#F0C45E] transition-colors cursor-pointer"
              >
                Create Room
              </button>
              <button
                type="button"
                onClick={() => navigate('/join-room')}
                className="px-5 py-2.5 rounded-lg border border-white/15 text-sm font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                Join Room
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {activeRooms.map((room) => (
              <div
                key={room.id}
                className="rounded-xl bg-[#0B0F17] border border-white/10 p-5 flex flex-col justify-between gap-4 hover:border-white/25 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span className="font-mono-num text-[#D9A441] font-semibold">
                        {room.code}
                      </span>
                      <span>·</span>
                      <span>{room.status}</span>
                      {room.isHost && (
                        <>
                          <span>·</span>
                          <span className="text-slate-200">Host</span>
                        </>
                      )}
                    </div>
                    <h3 className="font-display text-xl font-bold text-white truncate mt-1">
                      {room.name}
                    </h3>
                  </div>
                  {room.myTeamCode && <FranchiseCrest code={room.myTeamCode} size="sm" />}
                </div>

                <div className="flex items-center justify-between text-xs text-slate-400 border-t border-white/10 pt-3">
                  <span className="font-mono-num">
                    {room.participantCount} Owners · {room.soldCount} Sold ·{' '}
                    {formatLakhsCompact(room.startingPurseLakhs)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openRoom(room)}
                    className="inline-flex items-center gap-1 font-semibold text-[#D9A441] hover:text-[#F0C45E] whitespace-nowrap cursor-pointer"
                  >
                    Enter
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
