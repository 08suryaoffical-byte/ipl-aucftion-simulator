import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { FranchiseCrest } from '../components/FranchiseCrest.tsx';
import { formatLakhsCompact } from '../shared/auctionRules.ts';
import type { RoomSummary } from '../shared/types.ts';

interface AuctionHistoryPageProps {
  navigate: (path: string) => void;
}

export function AuctionHistoryPage({ navigate }: AuctionHistoryPageProps) {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<{ rooms: RoomSummary[] }>('/api/rooms')
      .then((res) => {
        if (active) setRooms(res.rooms);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load auction history.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="border-b border-white/10 pb-6">
        <p className="text-xs font-medium text-[#D9A441] tracking-wide mb-1">
          Persisted Auction Archive
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
          Auction History
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Every room you hosted or participated in is permanently saved in PostgreSQL with full bid
          ledgers and final squad reports.
        </p>
      </div>

      {error && (
        <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="rounded-xl bg-[#0B0F17] border border-white/10 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 bg-[#080B12] text-xs text-slate-400">
                <th className="py-3 px-4 font-semibold">Room</th>
                <th className="py-3 px-4 font-semibold">Code</th>
                <th className="py-3 px-4 font-semibold">Your Franchise</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Owners</th>
                <th className="py-3 px-4 font-semibold text-right">Players Sold</th>
                <th className="py-3 px-4 font-semibold text-right">Starting Purse</th>
                <th className="py-3 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    Loading saved auctions...
                  </td>
                </tr>
              ) : rooms.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No auctions recorded yet. Create or join a room to start bidding.
                  </td>
                </tr>
              ) : (
                rooms.map((room) => (
                  <tr key={room.id} className="hover:bg-white/[0.03]">
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-white">{room.name}</p>
                      <p className="text-xs text-slate-500">
                        {new Date(room.createdAt).toLocaleString()}
                        {room.isHost ? ' · Host' : ''}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 font-mono-num font-semibold text-[#D9A441]">
                      {room.code}
                    </td>
                    <td className="py-3.5 px-4">
                      {room.myTeamCode ? (
                        <div className="flex items-center gap-2">
                          <FranchiseCrest code={room.myTeamCode} size="xs" />
                          <span className="font-display font-bold text-sm text-white">
                            {room.myTeamCode}
                          </span>
                        </div>
                      ) : room.isSpectator ? (
                        <span className="text-xs font-semibold text-[#3B82F6]">Spectator</span>
                      ) : (
                        <span className="text-xs text-slate-500">Auctioneer / Unassigned</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold text-slate-300">
                      {room.status}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num text-slate-300">
                      {room.participantCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num text-slate-300">
                      {room.soldCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num text-slate-300">
                      {formatLakhsCompact(room.startingPurseLakhs)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => navigate(`/room/${room.code}/replay`)}
                          className="text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                        >
                          Replay
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              room.status === 'COMPLETED'
                                ? `/room/${room.code}/results`
                                : room.status === 'LOBBY'
                                  ? `/room/${room.code}/lobby`
                                  : `/room/${room.code}/arena`,
                            )
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#D9A441] hover:text-[#F0C45E] cursor-pointer"
                        >
                          {room.status === 'COMPLETED' ? 'View Report' : 'Open Room'}
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
