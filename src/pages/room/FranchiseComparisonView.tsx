import { useMemo, useState } from 'react';
import { Award, CheckCircle2, FileText, Scale, Trophy } from 'lucide-react';
import { FranchiseCrest } from '../../components/FranchiseCrest.tsx';
import { TeamReportExportModal } from '../../components/TeamReportExportModal.tsx';
import { formatLakhs } from '../../shared/auctionRules.ts';
import { getFranchise, type TeamCode } from '../../shared/franchises.ts';
import {
  buildAutoSuggestedPlayingXi,
  evaluateFranchiseComparison,
} from '../../shared/playingXiRules.ts';
import type { ParticipantState, PlayingXiConfig, RoomSnapshot } from '../../shared/types.ts';

interface FranchiseComparisonViewProps {
  room: RoomSnapshot;
}

export function FranchiseComparisonView({ room }: FranchiseComparisonViewProps) {
  const [inspectTeamCode, setInspectTeamCode] = useState<TeamCode | null>(null);

  const report = useMemo(
    () =>
      evaluateFranchiseComparison(room.participants, room.playingXis, {
        minSquadSize: room.rules.minSquadSize,
        maxSquadSize: room.rules.maxSquadSize,
        maxOverseas: room.rules.maxOverseas,
      }),
    [room.participants, room.playingXis, room.rules],
  );

  const inspectedData = useMemo(() => {
    if (!inspectTeamCode) return null;
    const participant: ParticipantState | undefined = room.participants.find(
      (p) => p.teamCode === inspectTeamCode,
    );
    if (!participant) return null;
    const saved = room.playingXis.find((x) => x.teamCode === inspectTeamCode);
    const playingXi: PlayingXiConfig =
      saved ??
      buildAutoSuggestedPlayingXi(participant.squad, inspectTeamCode, participant.userUid);
    return { participant, playingXi };
  }, [inspectTeamCode, room.participants, room.playingXis]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      {/* Header */}
      <section className="rounded-xl border border-[#D9A441]/30 bg-gradient-to-r from-[#111727] via-[#0D121F] to-[#111727] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded bg-[#D9A441]/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#F4D078]">
              <Scale className="h-3.5 w-3.5" />
              Deterministic Rule-Based Comparison (Zero AI)
            </div>
            <h2 className="mt-2 font-display text-2xl font-bold uppercase tracking-wide text-white sm:text-3xl">
              Final Franchise Comparison & Tournament Awards
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              Calculated transparently from confirmed squads, verified player roles, historical IPL
              records, overseas balance, and purse efficiency.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#06080D] px-4 py-2.5 text-right">
            <div className="text-[11px] uppercase text-slate-400">Confirmed Playing XIs</div>
            <div className="font-mono text-xl font-bold text-emerald-400">
              {room.playingXis.filter((x) => x.isConfirmed).length} /{' '}
              {room.participants.filter((p) => p.teamCode).length}
            </div>
          </div>
        </div>
      </section>

      {/* 8 Rule-Based Award Cards */}
      {report.awards.length > 0 && (
        <section className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {report.awards.map((award) => {
            const f = getFranchise(award.teamCode);
            return (
              <div
                key={award.key}
                className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#0D121F] p-4 transition hover:border-[#D9A441]/40"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#F4D078]">
                      <Award className="h-3.5 w-3.5" />
                      {award.title}
                    </span>
                    <span className="font-mono text-xs font-bold text-emerald-400">
                      {award.metricLabel}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center gap-2.5">
                    <FranchiseCrest code={award.teamCode} size="sm" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-white">{f.name}</div>
                      <div className="truncate text-xs text-slate-400">{award.ownerName}</div>
                    </div>
                  </div>
                </div>
                <p className="mt-3 text-[11px] text-slate-400">{award.detail}</p>
              </div>
            );
          })}
        </section>
      )}

      {/* Side-by-Side Comparison Matrix */}
      <section className="overflow-hidden rounded-xl border border-white/10 bg-[#0D121F]">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[#D9A441]" />
            <h3 className="font-display text-lg font-bold uppercase text-white">
              Franchise Head-to-Head Scorecard
            </h3>
          </div>
          <span className="text-xs text-slate-400">
            Click any franchise to view & export its Final Team Report
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/10 bg-[#080B13] text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Rank</th>
                <th className="px-4 py-3">Franchise & Owner</th>
                <th className="px-4 py-3 text-center">XI Status</th>
                <th className="px-4 py-3 text-right">Batting</th>
                <th className="px-4 py-3 text-right">Bowling</th>
                <th className="px-4 py-3 text-right">Balance</th>
                <th className="px-4 py-3 text-right">ARs / OS</th>
                <th className="px-4 py-3 text-right">Total Spend</th>
                <th className="px-4 py-3 text-right">Purse Left</th>
                <th className="px-4 py-3 text-right">Report</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {report.metrics.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                    No active franchises to compare yet.
                  </td>
                </tr>
              ) : (
                report.metrics.map((m, idx) => {
                  const f = getFranchise(m.teamCode);
                  return (
                    <tr key={m.teamCode} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-mono text-xs font-bold text-[#D9A441]">
                        #{idx + 1}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <FranchiseCrest code={m.teamCode} size="sm" />
                          <div>
                            <div className="font-bold text-white">{f.name}</div>
                            <div className="text-xs text-slate-400">
                              {m.ownerName} · {m.squadSize} Players
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        {m.xiConfirmed ? (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            CONFIRMED
                          </span>
                        ) : (
                          <span className="rounded bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                            {m.xiSize > 0 ? `${m.xiSize}/11 DRAFT` : 'PENDING'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-bold text-white">
                        {m.battingScore}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-bold text-white">
                        {m.bowlingScore}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-bold text-[#F4D078]">
                        {m.balanceScore}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-300">
                        {m.allRounderCount} / {m.overseasCount}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-amber-300">
                        {formatLakhs(m.totalSpentLakhs)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-bold text-emerald-400">
                        {formatLakhs(m.remainingPurseLakhs)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setInspectTeamCode(m.teamCode)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#06080D] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-[#D9A441]/50 hover:text-[#F4D078]"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Report
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {inspectedData && (
        <TeamReportExportModal
          room={room}
          participant={inspectedData.participant}
          playingXi={inspectedData.playingXi}
          onClose={() => setInspectTeamCode(null)}
        />
      )}
    </div>
  );
}
