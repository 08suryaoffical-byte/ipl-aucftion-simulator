import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  History,
  Save,
  Settings,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { formatLakhs } from '../../shared/auctionRules.ts';
import type {
  DetailedPlayerCategory,
  IncrementMode,
  RoomRulesConfig,
  RoomSnapshot,
  SelectionOrderMode,
  TeamAssignmentMode,
} from '../../shared/types.ts';

interface HostSettingsViewProps {
  room: RoomSnapshot;
  isHost: boolean;
  onRoomUpdated: (snap: RoomSnapshot) => void;
}

const ALL_CATEGORIES: DetailedPlayerCategory[] = [
  'Batsman',
  'Fast Bowler',
  'Spin Bowler',
  'All-Rounder',
  'Wicketkeeper',
  'Wicketkeeper-Batsman',
];

export function HostSettingsView({ room, isHost, onRoomUpdated }: HostSettingsViewProps) {
  const [form, setForm] = useState<RoomRulesConfig>(room.rules);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    warnings: string[];
    summary: string;
  } | null>(null);

  useEffect(() => {
    setForm(room.rules);
  }, [room.rules]);

  const isLobby = room.status === 'LOBBY';

  const toggleCategory = (cat: DetailedPlayerCategory) => {
    if (!isLobby) return;
    setForm((prev) => {
      const exists = prev.enabledCategories.includes(cat);
      const next = exists
        ? prev.enabledCategories.filter((c) => c !== cat)
        : [...prev.enabledCategories, cat];
      if (next.length === 0) return prev;
      return { ...prev, enabledCategories: next };
    });
  };

  const submitSettings = async (confirmImpact: boolean) => {
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await apiRequest<{
        room?: RoomSnapshot;
        requiresConfirmation?: boolean;
        warnings?: string[];
        summary?: string;
      }>(`/api/rooms/${encodeURIComponent(room.code)}/settings`, {
        method: 'PATCH',
        body: { rules: form, confirmImpact },
      });

      if (res.requiresConfirmation && res.warnings) {
        setPendingConfirm({
          warnings: res.warnings,
          summary: res.summary || 'Auction rules are changing mid-session.',
        });
        return;
      }

      if (res.room) {
        onRoomUpdated(res.room);
        setPendingConfirm(null);
        setSuccess('Global auction settings saved and synchronized across all connected owners.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update settings.');
      setPendingConfirm(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#0D121F] p-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#D9A441]">
            <Settings className="h-4 w-4" />
            Host Control Center — Flexible Global Settings
          </div>
          <h2 className="mt-1 font-display text-2xl font-bold uppercase tracking-wide text-white">
            Live Auction & Trading Rules
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            {isHost
              ? 'Modify purse, squad limits, countdown timer, bidding increments, queue order, and trading rules — even after the auction has started. Completed sales are protected.'
              : 'Viewing active room configuration. Only the room host can modify global settings.'}
          </p>
        </div>
        {isHost && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void submitSettings(false)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#D9A441] px-5 py-2.5 text-sm font-bold text-[#06080D] transition hover:bg-[#E7B85B] disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Synchronizing...' : 'Save & Sync Settings'}
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>{success}</span>
        </div>
      )}

      {/* Confirmation Modal / Banner when mid-auction changes affect squads or purse */}
      {pendingConfirm && (
        <div className="rounded-xl border-2 border-amber-400/60 bg-amber-500/10 p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div className="flex-1">
              <h3 className="font-display text-lg font-bold uppercase text-amber-200">
                Confirm Mid-Auction Rule Changes
              </h3>
              <p className="mt-1 text-xs text-amber-100/80">{pendingConfirm.summary}</p>
              <ul className="mt-3 space-y-1.5 text-sm text-amber-100">
                {pendingConfirm.warnings.map((w, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                    <span>{w}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void submitSettings(true)}
                  className="rounded-lg bg-amber-400 px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#06080D] hover:bg-amber-300"
                >
                  Confirm & Apply to All Participants
                </button>
                <button
                  type="button"
                  onClick={() => setPendingConfirm(null)}
                  className="rounded-lg border border-white/20 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Purse & Squad Composition */}
        <section className="rounded-xl border border-white/10 bg-[#0D121F] p-5 space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <Sliders className="h-4 w-4 text-[#D9A441]" />
            Purse & Squad Composition
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-400">
                Starting Purse (₹ Cr) — Current: {formatLakhs(form.startingPurseLakhs)}
              </span>
              <input
                type="number"
                min={10}
                max={500}
                step={5}
                disabled={!isHost}
                value={Math.round(form.startingPurseLakhs / 100)}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    startingPurseLakhs: Math.max(10, Number(e.target.value) || 125) * 100,
                  }))
                }
                className="w-full rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 font-mono text-sm text-white disabled:opacity-60"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-400">Minimum Base Price (₹ Lakhs)</span>
              <select
                disabled={!isHost}
                value={form.minBasePriceLakhs}
                onChange={(e) =>
                  setForm((p) => ({ ...p, minBasePriceLakhs: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 font-mono text-sm text-white disabled:opacity-60"
              >
                <option value={20}>₹20 Lakhs (All Players)</option>
                <option value={30}>₹30 Lakhs</option>
                <option value={50}>₹50 Lakhs</option>
                <option value={75}>₹75 Lakhs</option>
                <option value={100}>₹1.00 Crore</option>
                <option value={150}>₹1.50 Crore</option>
                <option value={200}>₹2.00 Crore (Marquee Only)</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-400">Maximum Squad Size</span>
              <input
                type="number"
                min={11}
                max={35}
                disabled={!isHost}
                value={form.maxSquadSize}
                onChange={(e) =>
                  setForm((p) => ({ ...p, maxSquadSize: Number(e.target.value) || 25 }))
                }
                className="w-full rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 font-mono text-sm text-white disabled:opacity-60"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-400">Minimum Squad Size</span>
              <input
                type="number"
                min={1}
                max={form.maxSquadSize}
                disabled={!isHost}
                value={form.minSquadSize}
                onChange={(e) =>
                  setForm((p) => ({ ...p, minSquadSize: Number(e.target.value) || 18 }))
                }
                className="w-full rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 font-mono text-sm text-white disabled:opacity-60"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-400">Maximum Overseas Players</span>
              <input
                type="number"
                min={0}
                max={form.maxSquadSize}
                disabled={!isHost}
                value={form.maxOverseas}
                onChange={(e) =>
                  setForm((p) => ({ ...p, maxOverseas: Number(e.target.value) || 8 }))
                }
                className="w-full rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 font-mono text-sm text-white disabled:opacity-60"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-400">Minimum Indian Players</span>
              <input
                type="number"
                min={0}
                max={form.maxSquadSize}
                disabled={!isHost}
                value={form.minIndian}
                onChange={(e) =>
                  setForm((p) => ({ ...p, minIndian: Number(e.target.value) || 12 }))
                }
                className="w-full rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 font-mono text-sm text-white disabled:opacity-60"
              />
            </label>
          </div>
        </section>

        {/* Bidding Engine & Queue Order */}
        <section className="rounded-xl border border-white/10 bg-[#0D121F] p-5 space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <Clock className="h-4 w-4 text-[#2563EB]" />
            Timer, Bidding Increments & Queue Order
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-400">
                Auction Countdown Duration (Seconds)
              </span>
              <input
                type="number"
                min={5}
                max={60}
                disabled={!isHost}
                value={form.countdownSeconds}
                onChange={(e) =>
                  setForm((p) => ({ ...p, countdownSeconds: Number(e.target.value) || 15 }))
                }
                className="w-full rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 font-mono text-sm text-white disabled:opacity-60"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-400">Bidding Increment Mode</span>
              <select
                disabled={!isHost}
                value={form.incrementMode}
                onChange={(e) =>
                  setForm((p) => ({ ...p, incrementMode: e.target.value as IncrementMode }))
                }
                className="w-full rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 text-sm text-white disabled:opacity-60"
              >
                <option value="SLAB">Official IPL Slab Increments</option>
                <option value="FIXED">Fixed Step Increment</option>
              </select>
            </label>

            {form.incrementMode === 'FIXED' && (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-400">Fixed Step (₹ Lakhs)</span>
                <input
                  type="number"
                  min={5}
                  max={500}
                  step={5}
                  disabled={!isHost}
                  value={form.fixedIncrementLakhs}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      fixedIncrementLakhs: Number(e.target.value) || 25,
                    }))
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 font-mono text-sm text-white disabled:opacity-60"
                />
              </label>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-400">Player Selection Order</span>
              <select
                disabled={!isHost}
                value={form.selectionOrderMode}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    selectionOrderMode: e.target.value as SelectionOrderMode,
                  }))
                }
                className="w-full rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 text-sm text-white disabled:opacity-60"
              >
                <option value="SET_PRIORITY">Official Marquee & Set Priority</option>
                <option value="BASE_PRICE_DESC">Highest Base Price First</option>
                <option value="ROLE_GROUPED">Grouped by Role (Bat → WK → AR → Bowl)</option>
                <option value="CUSTOM">Custom Host Queue Order</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-400">Franchise Assignment Mode</span>
              <select
                disabled={!isHost || !isLobby}
                value={form.teamAssignmentMode}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    teamAssignmentMode: e.target.value as TeamAssignmentMode,
                  }))
                }
                className="w-full rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 text-sm text-white disabled:opacity-60"
              >
                <option value="SELF_SELECT">Participants Pick Own Franchise</option>
                <option value="HOST_ASSIGN">Host Assigns Franchises</option>
              </select>
            </label>
          </div>
        </section>

        {/* Trading Window Rules */}
        <section className="rounded-xl border border-white/10 bg-[#0D121F] p-5 space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            Player Trading Window Rules
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-400">
                Trading Window Duration (Minutes)
              </span>
              <input
                type="number"
                min={2}
                max={120}
                disabled={!isHost}
                value={form.tradingDurationMinutes}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    tradingDurationMinutes: Number(e.target.value) || 15,
                  }))
                }
                className="w-full rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 font-mono text-sm text-white disabled:opacity-60"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-400">
                Max Completed Trades per Franchise
              </span>
              <input
                type="number"
                min={1}
                max={20}
                disabled={!isHost}
                value={form.maxTradesPerTeam}
                onChange={(e) =>
                  setForm((p) => ({ ...p, maxTradesPerTeam: Number(e.target.value) || 5 }))
                }
                className="w-full rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 font-mono text-sm text-white disabled:opacity-60"
              />
            </label>
          </div>

          <div className="space-y-2.5 pt-1">
            <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#06080D] px-3.5 py-2.5 text-sm text-slate-200">
              <span>Allow Cash Adjustments & Player Purchases</span>
              <input
                type="checkbox"
                disabled={!isHost}
                checked={form.allowCashTrades}
                onChange={(e) => setForm((p) => ({ ...p, allowCashTrades: e.target.checked }))}
                className="h-4 w-4 accent-[#D9A441]"
              />
            </label>

            <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#06080D] px-3.5 py-2.5 text-sm text-slate-200">
              <span>Allow Multi-Player Package Exchanges</span>
              <input
                type="checkbox"
                disabled={!isHost}
                checked={form.allowMultiPlayerTrades}
                onChange={(e) =>
                  setForm((p) => ({ ...p, allowMultiPlayerTrades: e.target.checked }))
                }
                className="h-4 w-4 accent-[#D9A441]"
              />
            </label>

            <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#06080D] px-3.5 py-2.5 text-sm text-slate-200">
              <div>
                <span>Require Host Final Approval on Agreed Trades</span>
                <p className="text-xs text-slate-400">
                  Both teams must agree first; host can only approve or decline (never alter terms).
                </p>
              </div>
              <input
                type="checkbox"
                disabled={!isHost}
                checked={form.requireHostTradeApproval}
                onChange={(e) =>
                  setForm((p) => ({ ...p, requireHostTradeApproval: e.target.checked }))
                }
                className="h-4 w-4 accent-[#D9A441]"
              />
            </label>
          </div>
        </section>

        {/* Enabled Player Categories (Pre-Auction) */}
        <section className="rounded-xl border border-white/10 bg-[#0D121F] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Enabled Player Categories ({form.enabledCategories.length}/6)
            </span>
            <span className="text-[11px] text-slate-400">
              {isLobby ? 'Editable before auction starts' : 'Locked once auction starts'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {ALL_CATEGORIES.map((cat) => {
              const active = form.enabledCategories.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  disabled={!isHost || !isLobby}
                  onClick={() => toggleCategory(cat)}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-xs font-semibold transition ${
                    active
                      ? 'border-[#D9A441]/60 bg-[#D9A441]/15 text-[#F4D078]'
                      : 'border-white/10 bg-[#06080D] text-slate-500'
                  } disabled:cursor-not-allowed disabled:opacity-65`}
                >
                  <span>{cat}</span>
                  <span>{active ? 'ON' : 'OFF'}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Settings Change History */}
      <section className="rounded-xl border border-white/10 bg-[#0D121F] p-5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
          <History className="h-4 w-4 text-[#D9A441]" />
          Settings Change History ({room.settingsHistory.length})
        </div>

        {room.settingsHistory.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">
            No settings changes have been recorded yet for this room.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-white/5">
            {room.settingsHistory.map((item) => (
              <div key={item.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                <div>
                  <div className="text-sm font-medium text-white">{item.summary}</div>
                  <div className="mt-0.5 text-xs text-slate-400">
                    Changed by <span className="text-slate-200">{item.changedByName}</span>
                    {item.warningAcknowledged && (
                      <span className="ml-2 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                        Impact Confirmed
                      </span>
                    )}
                  </div>
                </div>
                <span className="font-mono text-xs text-slate-500">
                  {new Date(item.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
