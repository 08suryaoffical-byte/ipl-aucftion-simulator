import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Crown,
  FileCheck2,
  GripVertical,
  Plus,
  Save,
  Shield,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { CricketFieldFormation } from '../../components/CricketFieldFormation.tsx';
import { TeamReportExportModal } from '../../components/TeamReportExportModal.tsx';
import { formatLakhs } from '../../shared/auctionRules.ts';
import {
  buildAutoSuggestedPlayingXi,
  DEFAULT_PLAYING_XI_ROLES,
  ROLE_SUGGESTION_OPTIONS,
  validatePlayingXi,
} from '../../shared/playingXiRules.ts';
import type {
  FormationLayoutId,
  ParticipantState,
  PlayingXiConfig,
  RoomSnapshot,
  SquadPlayer,
} from '../../shared/types.ts';

interface PlayingXiBuilderViewProps {
  room: RoomSnapshot;
  myParticipant: ParticipantState | null;
  isHost: boolean;
  onRoomUpdated: (snap: RoomSnapshot) => void;
}

export function PlayingXiBuilderView({
  room,
  myParticipant,
  isHost,
  onRoomUpdated,
}: PlayingXiBuilderViewProps) {
  const canEditPhase = room.status === 'SQUAD_SELECTION' || room.status === 'COMPLETED';
  const myTeamCode = myParticipant && !myParticipant.isSpectator ? myParticipant.teamCode : null;

  const savedXi = useMemo(
    () => (myTeamCode ? room.playingXis.find((x) => x.teamCode === myTeamCode) ?? null : null),
    [room.playingXis, myTeamCode],
  );

  const [xiIds, setXiIds] = useState<number[]>([]);
  const [rolesMap, setRolesMap] = useState<Record<string, string>>({});
  const [captainId, setCaptainId] = useState<number | null>(null);
  const [viceCaptainId, setViceCaptainId] = useState<number | null>(null);
  const [wkId, setWkId] = useState<number | null>(null);
  const [impactId, setImpactId] = useState<number | null>(null);
  const [formation, setFormation] = useState<FormationLayoutId>('CLASSIC_T20');
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showReportModal, setShowReportModal] = useState(false);

  // Sync local builder state from server saved Playing XI (or auto-initialize if empty)
  useEffect(() => {
    if (!myParticipant || !myTeamCode) return;
    if (savedXi) {
      setXiIds(savedXi.playingXiPlayerIds);
      setRolesMap(savedXi.battingOrderRoles || {});
      setCaptainId(savedXi.captainPlayerId);
      setViceCaptainId(savedXi.viceCaptainPlayerId);
      setWkId(savedXi.wicketkeeperPlayerId);
      setImpactId(savedXi.impactPlayerId);
      setFormation(savedXi.formationLayout || 'CLASSIC_T20');
    } else if (xiIds.length === 0 && myParticipant.squad.length > 0) {
      const auto = buildAutoSuggestedPlayingXi(
        myParticipant.squad,
        myTeamCode,
        myParticipant.userUid,
      );
      setXiIds(auto.playingXiPlayerIds);
      setRolesMap(auto.battingOrderRoles);
      setCaptainId(auto.captainPlayerId);
      setViceCaptainId(auto.viceCaptainPlayerId);
      setWkId(auto.wicketkeeperPlayerId);
      setImpactId(auto.impactPlayerId);
      setFormation(auto.formationLayout);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedXi?.updatedAt, myTeamCode]);

  const squadMap = useMemo(
    () => new Map<number, SquadPlayer>((myParticipant?.squad ?? []).map((p) => [p.playerId, p])),
    [myParticipant?.squad],
  );

  // Clean out any players no longer owned (e.g. if trading reopened)
  const activeXiIds = useMemo(
    () => xiIds.filter((id) => squadMap.has(id)),
    [xiIds, squadMap],
  );

  const xiPlayers = useMemo(
    () =>
      activeXiIds
        .map((id) => squadMap.get(id))
        .filter((p): p is SquadPlayer => Boolean(p)),
    [activeXiIds, squadMap],
  );

  const substitutePlayers = useMemo(() => {
    const xiSet = new Set(activeXiIds);
    return (myParticipant?.squad ?? []).filter((p) => !xiSet.has(p.playerId));
  }, [myParticipant?.squad, activeXiIds]);

  const validation = useMemo(
    () =>
      validatePlayingXi(
        myParticipant?.squad ?? [],
        {
          playingXiPlayerIds: activeXiIds,
          battingOrderRoles: rolesMap,
          substitutePlayerIds: substitutePlayers.map((s) => s.playerId),
          captainPlayerId: captainId,
          viceCaptainPlayerId: viceCaptainId,
          wicketkeeperPlayerId: wkId,
          impactPlayerId: impactId,
          formationLayout: formation,
          isConfirmed: true,
        },
        true,
      ),
    [
      myParticipant?.squad,
      activeXiIds,
      rolesMap,
      substitutePlayers,
      captainId,
      viceCaptainId,
      wkId,
      impactId,
      formation,
    ],
  );

  const addToXi = (player: SquadPlayer) => {
    if (activeXiIds.includes(player.playerId) || activeXiIds.length >= 11) return;
    const next = [...activeXiIds, player.playerId];
    setXiIds(next);
    if (impactId === player.playerId) setImpactId(null);
    if (!rolesMap[String(player.playerId)]) {
      setRolesMap((prev) => ({
        ...prev,
        [String(player.playerId)]: DEFAULT_PLAYING_XI_ROLES[next.length - 1] || player.role,
      }));
    }
    if (!wkId && player.role === 'Wicketkeeper') {
      setWkId(player.playerId);
    }
  };

  const removeFromXi = (playerId: number) => {
    setXiIds((prev) => prev.filter((id) => id !== playerId));
    if (captainId === playerId) setCaptainId(null);
    if (viceCaptainId === playerId) setViceCaptainId(null);
    if (wkId === playerId) setWkId(null);
  };

  const moveSlot = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= activeXiIds.length || fromIdx === toIdx) return;
    const next = [...activeXiIds];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setXiIds(next);
  };

  const handleAutoSuggest = () => {
    if (!myParticipant || !myTeamCode) return;
    const auto = buildAutoSuggestedPlayingXi(
      myParticipant.squad,
      myTeamCode,
      myParticipant.userUid,
    );
    setXiIds(auto.playingXiPlayerIds);
    setRolesMap(auto.battingOrderRoles);
    setCaptainId(auto.captainPlayerId);
    setViceCaptainId(auto.viceCaptainPlayerId);
    setWkId(auto.wicketkeeperPlayerId);
    setImpactId(auto.impactPlayerId);
    setFormation(auto.formationLayout);
    setError(null);
  };

  const persistXi = async (confirm: boolean) => {
    if (!myParticipant || !myTeamCode) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await apiRequest<{ room: RoomSnapshot }>(
        `/api/rooms/${encodeURIComponent(room.code)}/playing-xi`,
        {
          method: 'PUT',
          body: {
            playingXiPlayerIds: activeXiIds,
            battingOrderRoles: rolesMap,
            substitutePlayerIds: substitutePlayers.map((s) => s.playerId),
            captainPlayerId: captainId,
            viceCaptainPlayerId: viceCaptainId,
            wicketkeeperPlayerId: wkId,
            impactPlayerId: impactId,
            formationLayout: formation,
            isConfirmed: confirm,
          },
        },
      );
      onRoomUpdated(res.room);
      if (confirm) {
        setSuccess('Official Playing XI confirmed! Your Final Team Report is ready to export.');
        setShowReportModal(true);
      } else {
        setSuccess('Playing XI draft saved.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save Playing XI.');
    } finally {
      setSaving(false);
    }
  };

  const handleFinalizeChampionship = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await apiRequest<{ room: RoomSnapshot }>(
        `/api/rooms/${encodeURIComponent(room.code)}/phases/finalize`,
        { method: 'POST' },
      );
      onRoomUpdated(res.room);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to finalize championship.');
    } finally {
      setSaving(false);
    }
  };

  const currentPreviewConfig: PlayingXiConfig | null =
    myParticipant && myTeamCode
      ? {
          teamCode: myTeamCode,
          ownerUid: myParticipant.userUid,
          playingXiPlayerIds: activeXiIds,
          battingOrderRoles: rolesMap,
          substitutePlayerIds: substitutePlayers.map((s) => s.playerId),
          captainPlayerId: captainId,
          viceCaptainPlayerId: viceCaptainId,
          wicketkeeperPlayerId: wkId,
          impactPlayerId: impactId,
          formationLayout: formation,
          isConfirmed: Boolean(savedXi?.isConfirmed),
          confirmedAt: savedXi?.confirmedAt ?? null,
          updatedAt: new Date().toISOString(),
        }
      : null;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      {/* Header Banner */}
      <section className="rounded-xl border border-white/10 bg-[#0D121F] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D9A441]">
              <Shield className="h-4 w-4" />
              Final Squad Management & Playing XI Builder
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold uppercase tracking-wide text-white">
              {myTeamCode ? `${myTeamCode} Playing XI & Field Formation` : 'Franchise Playing XI Selection'}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Select 11 starters (max 4 overseas), drag-and-drop batting order, assign Captain,
              Vice-Captain, Wicketkeeper, and Impact Player, then export your Final Team Report.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {myTeamCode && canEditPhase && (
              <>
                <button
                  type="button"
                  onClick={handleAutoSuggest}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
                >
                  <Wand2 className="h-3.5 w-3.5 text-[#D9A441]" />
                  Auto-Balance XI
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void persistXi(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#06080D] px-3.5 py-2 text-xs font-bold text-white hover:bg-white/10 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Draft
                </button>
                <button
                  type="button"
                  disabled={saving || !validation.valid}
                  onClick={() => void persistXi(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#D9A441] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#06080D] hover:bg-[#E7B85B] disabled:opacity-45"
                >
                  <FileCheck2 className="h-4 w-4" />
                  Confirm XI & Team Report
                </button>
              </>
            )}

            {savedXi?.isConfirmed && (
              <button
                type="button"
                onClick={() => setShowReportModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-[#06080D] hover:bg-emerald-400"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Open Final Report
              </button>
            )}

            {isHost && room.status === 'SQUAD_SELECTION' && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleFinalizeChampionship()}
                className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#3B82F6]"
              >
                Finalize & Compare All Teams
              </button>
            )}
          </div>
        </div>

        {/* All Franchises Submission Tracker */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
          <span className="text-[11px] font-semibold uppercase text-slate-400">
            Franchise Status:
          </span>
          {room.participants
            .filter((p) => p.teamCode)
            .map((p) => {
              const conf = room.playingXis.some((x) => x.teamCode === p.teamCode && x.isConfirmed);
              return (
                <span
                  key={p.teamCode}
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold ${
                    conf
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-white/5 text-slate-400 border border-white/10'
                  }`}
                >
                  {conf && <CheckCircle2 className="h-3 w-3" />}
                  {p.teamCode} {conf ? 'CONFIRMED' : 'DRAFTING'}
                </span>
              );
            })}
        </div>
      </section>

      {!canEditPhase && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
          Playing XI lock-in opens automatically once the Host closes the Player Trading Window.
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-sm text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-sm text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{success}</span>
        </div>
      )}

      {myParticipant && myTeamCode ? (
        <div className="grid gap-6 xl:grid-cols-12">
          {/* Left Column: Full Squad & Substitutes */}
          <div className="space-y-4 xl:col-span-4">
            <div className="rounded-xl border border-white/10 bg-[#0D121F] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  Bench & Available Squad ({substitutePlayers.length})
                </h3>
                <span className="font-mono text-xs text-slate-400">
                  Total: {myParticipant.squad.length}
                </span>
              </div>

              {substitutePlayers.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">
                  All squad players are currently placed in your Playing XI.
                </p>
              ) : (
                <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
                  {substitutePlayers.map((sp) => {
                    const isImpact = impactId === sp.playerId;
                    return (
                      <div
                        key={sp.playerId}
                        className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 text-xs ${
                          isImpact
                            ? 'border-blue-400/60 bg-blue-500/15'
                            : 'border-white/10 bg-[#06080D]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-white">
                            {sp.name}{' '}
                            {sp.isOverseas && (
                              <span className="ml-1 rounded bg-blue-500/20 px-1 text-[10px] text-blue-300">
                                OS
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {sp.detailedCategory} · {formatLakhs(sp.soldPriceLakhs)}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={!canEditPhase}
                            onClick={() => setImpactId(isImpact ? null : sp.playerId)}
                            className={`rounded px-2 py-1 text-[10px] font-bold transition ${
                              isImpact
                                ? 'bg-blue-500 text-white'
                                : 'border border-white/15 text-slate-300 hover:bg-white/10'
                            }`}
                          >
                            {isImpact ? 'IMPACT ✓' : 'Impact'}
                          </button>
                          <button
                            type="button"
                            disabled={!canEditPhase || activeXiIds.length >= 11}
                            onClick={() => addToXi(sp)}
                            title="Add to Playing XI"
                            className="rounded bg-[#D9A441] p-1 text-[#06080D] hover:bg-[#E7B85B] disabled:opacity-40"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Live Validation Rules Card */}
            <div className="rounded-xl border border-white/10 bg-[#0D121F] p-4 space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
                IPL Playing XI Compliance
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div
                  className={`rounded-lg border px-2.5 py-2 ${
                    activeXiIds.length === 11
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                  }`}
                >
                  Starters: <strong className="font-mono">{activeXiIds.length}/11</strong>
                </div>
                <div
                  className={`rounded-lg border px-2.5 py-2 ${
                    validation.overseasInXi <= 4
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                  }`}
                >
                  Overseas: <strong className="font-mono">{validation.overseasInXi}/4</strong>
                </div>
              </div>
              {validation.errors.length > 0 && (
                <ul className="space-y-1 text-xs text-rose-300">
                  {validation.errors.map((e, i) => (
                    <li key={i}>• {e}</li>
                  ))}
                </ul>
              )}
              {validation.warnings.length > 0 && (
                <ul className="space-y-1 text-xs text-amber-300">
                  {validation.warnings.map((w, i) => (
                    <li key={i}>• {w}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Right Column: Interactive Playing XI Batting Order + Live Field Formation */}
          <div className="space-y-6 xl:col-span-8">
            <div className="rounded-xl border border-white/10 bg-[#0D121F] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  Playing XI Batting Order ({xiPlayers.length}/11)
                </h3>
                <span className="text-[11px] text-slate-400">
                  Drag rows or use arrows to reorder · Toggle C / VC / WK badges
                </span>
              </div>

              {xiPlayers.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">
                  Add 11 players from your squad on the left or click "Auto-Balance XI".
                </p>
              ) : (
                <div className="space-y-2">
                  {xiPlayers.map((p, idx) => {
                    const isC = captainId === p.playerId;
                    const isVC = viceCaptainId === p.playerId;
                    const isWK = wkId === p.playerId;
                    return (
                      <div
                        key={p.playerId}
                        draggable={canEditPhase}
                        onDragStart={() => setDragIndex(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragIndex !== null) {
                            moveSlot(dragIndex, idx);
                            setDragIndex(null);
                          }
                        }}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 text-xs transition hover:border-[#D9A441]/40"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <GripVertical className="h-4 w-4 cursor-grab text-slate-500" />
                          <span className="flex h-6 w-6 items-center justify-center rounded bg-[#D9A441]/20 font-mono text-xs font-bold text-[#F4D078]">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate font-bold text-white">
                              {p.name}{' '}
                              {p.isOverseas && (
                                <span className="ml-1 rounded bg-blue-500/20 px-1 text-[10px] text-blue-300">
                                  OS
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {p.detailedCategory} · {p.nationality}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            disabled={!canEditPhase}
                            value={rolesMap[String(p.playerId)] || DEFAULT_PLAYING_XI_ROLES[idx] || p.role}
                            onChange={(e) =>
                              setRolesMap((prev) => ({
                                ...prev,
                                [String(p.playerId)]: e.target.value,
                              }))
                            }
                            className="rounded border border-white/10 bg-[#0D121F] px-2 py-1 text-[11px] text-slate-200"
                          >
                            {ROLE_SUGGESTION_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            disabled={!canEditPhase}
                            onClick={() => {
                              setCaptainId(p.playerId);
                              if (viceCaptainId === p.playerId) setViceCaptainId(null);
                            }}
                            title="Assign Captain"
                            className={`inline-flex items-center gap-0.5 rounded px-2 py-1 text-[10px] font-black ${
                              isC
                                ? 'bg-[#D9A441] text-[#06080D]'
                                : 'border border-white/15 text-slate-400 hover:text-white'
                            }`}
                          >
                            <Crown className="h-2.5 w-2.5" />C
                          </button>

                          <button
                            type="button"
                            disabled={!canEditPhase}
                            onClick={() => {
                              setViceCaptainId(p.playerId);
                              if (captainId === p.playerId) setCaptainId(null);
                            }}
                            title="Assign Vice-Captain"
                            className={`rounded px-2 py-1 text-[10px] font-black ${
                              isVC
                                ? 'bg-slate-200 text-[#06080D]'
                                : 'border border-white/15 text-slate-400 hover:text-white'
                            }`}
                          >
                            VC
                          </button>

                          <button
                            type="button"
                            disabled={!canEditPhase}
                            onClick={() => setWkId(p.playerId)}
                            title="Assign Wicketkeeper"
                            className={`rounded px-2 py-1 text-[10px] font-black ${
                              isWK
                                ? 'bg-emerald-400 text-[#06080D]'
                                : 'border border-white/15 text-slate-400 hover:text-white'
                            }`}
                          >
                            WK
                          </button>

                          <button
                            type="button"
                            disabled={!canEditPhase || idx === 0}
                            onClick={() => moveSlot(idx, idx - 1)}
                            title="Move Up"
                            className="rounded border border-white/10 p-1 text-slate-300 hover:bg-white/10 disabled:opacity-30"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={!canEditPhase || idx === xiPlayers.length - 1}
                            onClick={() => moveSlot(idx, idx + 1)}
                            title="Move Down"
                            className="rounded border border-white/10 p-1 text-slate-300 hover:bg-white/10 disabled:opacity-30"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={!canEditPhase}
                            onClick={() => removeFromXi(p.playerId)}
                            title="Move to Bench"
                            className="rounded border border-rose-500/30 p-1 text-rose-300 hover:bg-rose-500/15"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Live Cricket Field Formation Visualization */}
            <CricketFieldFormation
              teamCode={myTeamCode}
              players={xiPlayers}
              battingOrderRoles={rolesMap}
              captainPlayerId={captainId}
              viceCaptainPlayerId={viceCaptainId}
              wicketkeeperPlayerId={wkId}
              formationLayout={formation}
              onChangeFormation={setFormation}
            />
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-white/10 bg-[#0D121F] p-8 text-center text-sm text-slate-400">
          You are viewing as a spectator or neutral host. Switch to the Compare tab to inspect every
          franchise's submitted Playing XI and Final Team Report.
        </div>
      )}

      {showReportModal && myParticipant && currentPreviewConfig && (
        <TeamReportExportModal
          room={room}
          participant={myParticipant}
          playingXi={currentPreviewConfig}
          onClose={() => setShowReportModal(false)}
        />
      )}
    </div>
  );
}
