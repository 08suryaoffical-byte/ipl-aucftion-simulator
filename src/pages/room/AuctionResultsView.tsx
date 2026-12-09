import { useMemo, useState } from 'react';
import {
  Award,
  Camera,
  Check,
  Copy,
  Download,
  FileText,
  MessageCircle,
  Shield,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';
import { FranchiseCrest } from '../../components/FranchiseCrest.tsx';
import { FRANCHISE_MAP, IPL_FRANCHISES } from '../../shared/franchises.ts';
import {
  evaluateSquadBalance,
  formatLakhs,
  formatLakhsCompact,
} from '../../shared/auctionRules.ts';
import { calculateTeamStrength } from '../../shared/teamStrength.ts';
import type { ParticipantState, RoomSnapshot } from '../../shared/types.ts';

interface AuctionResultsViewProps {
  room: RoomSnapshot;
  currentUid?: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function AuctionResultsView({ room, currentUid }: AuctionResultsViewProps) {
  const [copiedSquad, setCopiedSquad] = useState(false);

  const franchises = useMemo(
    () => room.participants.filter((p) => Boolean(p.teamCode)),
    [room.participants],
  );

  const franchiseByCode = useMemo(() => {
    const map = new Map<string, ParticipantState>();
    for (const f of franchises) {
      if (f.teamCode) map.set(f.teamCode, f);
    }
    return map;
  }, [franchises]);

  const myParticipant = useMemo(
    () => franchises.find((p) => p.userUid === currentUid) ?? franchises[0] ?? null,
    [franchises, currentUid],
  );

  const soldItems = useMemo(
    () =>
      room.playerPool
        .filter((item) => item.status === 'SOLD' && item.soldPriceLakhs !== null)
        .sort((a, b) => (b.soldPriceLakhs ?? 0) - (a.soldPriceLakhs ?? 0)),
    [room.playerPool],
  );

  const unsoldItems = useMemo(
    () => room.playerPool.filter((item) => item.status === 'UNSOLD' || item.status === 'SKIPPED'),
    [room.playerPool],
  );

  const totalSpentLakhs = useMemo(
    () => soldItems.reduce((sum, item) => sum + (item.soldPriceLakhs ?? 0), 0),
    [soldItems],
  );

  const mostExpensivePlayer = soldItems[0] ?? null;

  const rankedFranchises = useMemo(() => {
    return franchises
      .map((f) => ({
        participant: f,
        strength: calculateTeamStrength(f, room.rules),
        balance: evaluateSquadBalance(f, room.rules),
      }))
      .sort((a, b) => {
        if (b.strength.totalScore !== a.strength.totalScore) {
          return b.strength.totalScore - a.strength.totalScore;
        }
        return b.participant.totalPlayers - a.participant.totalPlayers;
      });
  }, [franchises, room.rules]);

  const mostExpensiveFranchise = useMemo(() => {
    if (franchises.length === 0) return null;
    return [...franchises].sort((a, b) => b.spentPurseLakhs - a.spentPurseLakhs)[0];
  }, [franchises]);

  const bestBalancedFranchise = useMemo(() => {
    if (rankedFranchises.length === 0) return null;
    return [...rankedFranchises].sort((a, b) => {
      if (b.balance.score !== a.balance.score) return b.balance.score - a.balance.score;
      return b.strength.totalScore - a.strength.totalScore;
    })[0];
  }, [rankedFranchises]);

  const strongestFranchise = rankedFranchises[0] ?? null;

  const squadShareText = useMemo(() => {
    if (!myParticipant || !myParticipant.teamCode) {
      return `🏏 IPL 2027 MEGA AUCTION RESULTS — ${room.name} (${room.code})\n${soldItems.length} players sold · Total spend: ${formatLakhs(totalSpentLakhs)}.`;
    }
    const franchise = FRANCHISE_MAP[myParticipant.teamCode];
    const strength = calculateTeamStrength(myParticipant, room.rules);
    const topPlayers = [...myParticipant.squad]
      .sort((a, b) => b.soldPriceLakhs - a.soldPriceLakhs)
      .slice(0, 6)
      .map((sp) => `• ${sp.name} (${sp.role}) — ${formatLakhsCompact(sp.soldPriceLakhs)}`)
      .join('\n');

    return [
      `🏆 IPL 2027 MEGA AUCTION — ${franchise.name.toUpperCase()}`,
      `Room: ${room.name} (${room.code})`,
      `Team Strength: ${strength.totalScore}/100 (${strength.tierLabel})`,
      `Squad: ${myParticipant.totalPlayers} Players | Spent: ${formatLakhs(myParticipant.spentPurseLakhs)} | Remaining: ${formatLakhs(myParticipant.remainingPurseLakhs)}`,
      '',
      topPlayers ? `Top Signings:\n${topPlayers}` : 'Ready for IPL 2027!',
      '',
      'YOUR FRANCHISE. YOUR STRATEGY. YOUR CHAMPIONSHIP.',
    ].join('\n');
  }, [myParticipant, room, soldItems.length, totalSpentLakhs]);

  const whatsappSquadHref = `https://wa.me/?text=${encodeURIComponent(squadShareText)}`;

  const handleCopySquadText = async () => {
    try {
      await navigator.clipboard.writeText(squadShareText);
      setCopiedSquad(true);
      window.setTimeout(() => setCopiedSquad(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  // Export 1: Full Auction Results CSV
  const handleExportCsv = () => {
    const headers = [
      'Status',
      'Player Name',
      'Nationality',
      'Role',
      'CappedStatus',
      'BasePriceLakhs',
      'SoldToFranchise',
      'FinalPriceLakhs',
      'Round',
    ];
    const rows = room.playerPool.map((item) =>
      [
        item.status,
        item.player.name,
        item.player.nationality,
        item.player.role,
        item.player.cappedStatus,
        item.player.basePriceLakhs,
        item.soldToTeamCode ?? '',
        item.soldPriceLakhs ?? '',
        item.roundNumber,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(','),
    );
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ipl-2027-auction-${room.code.toLowerCase()}-results.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Export 2: Printable Squad PDF via hidden iframe (no window.open)
  const handlePrintSquadPdf = () => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const franchiseSections = rankedFranchises
      .map(({ participant: f, strength }) => {
        const team = FRANCHISE_MAP[f.teamCode!];
        const rowsHtml =
          f.squad.length === 0
            ? '<tr><td colspan="4" style="padding:8px;color:#666;">No players purchased</td></tr>'
            : f.squad
                .map(
                  (sp, idx) =>
                    `<tr>
                      <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;">${idx + 1}</td>
                      <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-weight:600;">${escapeHtml(sp.name)}</td>
                      <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;">${escapeHtml(sp.role)} · ${escapeHtml(sp.nationality)}</td>
                      <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;text-align:right;font-family:monospace;">${escapeHtml(formatLakhs(sp.soldPriceLakhs))}</td>
                    </tr>`,
                )
                .join('');

        return `
          <section style="margin-bottom:24px;page-break-inside:avoid;">
            <h2 style="margin:0 0 4px 0;font-size:18px;border-bottom:2px solid ${escapeHtml(team.primaryColor)};padding-bottom:4px;">
              ${escapeHtml(team.name)} (${escapeHtml(team.code)}) — Owner: ${escapeHtml(f.displayName)}
            </h2>
            <p style="margin:0 0 8px 0;font-size:12px;color:#444;">
              Strength: <strong>${strength.totalScore}/100</strong> (${escapeHtml(strength.tierLabel)}) ·
              Players: ${f.totalPlayers}/${room.rules.maxSquadSize} ·
              Spent: ${escapeHtml(formatLakhs(f.spentPurseLakhs))} ·
              Remaining: ${escapeHtml(formatLakhs(f.remainingPurseLakhs))}
            </p>
            <table style="width:100%;border-collapse:collapse;font-size:12px;">
              <thead>
                <tr style="background:#f3f4f6;text-align:left;">
                  <th style="padding:6px 8px;">#</th>
                  <th style="padding:6px 8px;">Player</th>
                  <th style="padding:6px 8px;">Role / Country</th>
                  <th style="padding:6px 8px;text-align:right;">Final Price</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </section>`;
      })
      .join('');

    const html = `<!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>IPL 2027 Auction Squad Report — ${escapeHtml(room.name)}</title>
        </head>
        <body style="font-family:system-ui,sans-serif;padding:24px;color:#111;">
          <h1 style="margin:0;font-size:24px;">IPL 2027 MEGA AUCTION — OFFICIAL SQUAD REPORT</h1>
          <p style="margin:4px 0 20px 0;color:#555;font-size:13px;">
            Room: ${escapeHtml(room.name)} (${escapeHtml(room.code)}) ·
            ${soldItems.length} Sold · Total Spend: ${escapeHtml(formatLakhs(totalSpentLakhs))}
          </p>
          ${franchiseSections}
        </body>
      </html>`;

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      window.setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        window.setTimeout(() => {
          document.body.removeChild(iframe);
        }, 1200);
      }, 250);
    }
  };

  // Export 3: High-Resolution Broadcast Results Screenshot (PNG Canvas)
  const handleDownloadScreenshotPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 675;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background obsidian gradient
    const bg = ctx.createLinearGradient(0, 0, 1200, 675);
    bg.addColorStop(0, '#06080D');
    bg.addColorStop(0.5, '#0B101D');
    bg.addColorStop(1, '#06080D');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1200, 675);

    // Top gold border accent
    ctx.fillStyle = '#D9A441';
    ctx.fillRect(0, 0, 1200, 6);

    // Title Banner
    ctx.fillStyle = '#D9A441';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(`IPL 2027 MEGA AUCTION · ROOM ${room.code}`, 56, 58);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText(
      room.status === 'COMPLETED' ? 'THE AUCTION IS COMPLETE!' : `${room.name.toUpperCase()} — RESULTS`,
      56,
      108,
    );

    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 16px sans-serif';
    ctx.fillText('YOUR FRANCHISE. YOUR STRATEGY. YOUR CHAMPIONSHIP.', 56, 138);

    // Summary KPIs
    const kpis = [
      { label: 'PLAYERS SOLD', value: String(soldItems.length) },
      { label: 'TOTAL SPENDING', value: formatLakhs(totalSpentLakhs) },
      {
        label: 'TOP BUY',
        value: mostExpensivePlayer
          ? `${mostExpensivePlayer.player.name} (${formatLakhsCompact(mostExpensivePlayer.soldPriceLakhs ?? 0)})`
          : '—',
      },
      {
        label: 'STRONGEST SQUAD',
        value: strongestFranchise?.participant.teamCode
          ? `${strongestFranchise.participant.teamCode} (${strongestFranchise.strength.totalScore}/100)`
          : '—',
      },
    ];

    kpis.forEach((kpi, idx) => {
      const x = 56 + idx * 276;
      ctx.fillStyle = '#0F1524';
      ctx.fillRect(x, 166, 260, 82);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.strokeRect(x, 166, 260, 82);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 12px sans-serif';
      ctx.fillText(kpi.label, x + 16, 192);
      ctx.fillStyle = idx === 3 ? '#F0C45E' : '#FFFFFF';
      ctx.font = 'bold 19px sans-serif';
      ctx.fillText(kpi.value.slice(0, 22), x + 16, 226);
    });

    // Ranked Franchise Standings (up to 10 in 2 columns)
    ctx.fillStyle = '#D9A441';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('FINAL FRANCHISE STANDINGS', 56, 290);

    rankedFranchises.slice(0, 10).forEach((entry, idx) => {
      const col = idx < 5 ? 0 : 1;
      const row = idx % 5;
      const x = 56 + col * 556;
      const y = 310 + row * 62;
      const team = FRANCHISE_MAP[entry.participant.teamCode!];

      ctx.fillStyle = '#0F1524';
      ctx.fillRect(x, y, 532, 52);
      ctx.fillStyle = team.primaryColor;
      ctx.fillRect(x, y, 6, 52);

      ctx.fillStyle = '#F0C45E';
      ctx.font = 'bold 16px monospace';
      ctx.fillText(`#${idx + 1}`, x + 18, y + 31);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(`${team.code} · ${team.name}`, x + 56, y + 25);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '12px sans-serif';
      ctx.fillText(
        `${entry.participant.displayName} · ${entry.participant.totalPlayers} players · Left ${formatLakhsCompact(entry.participant.remainingPurseLakhs)}`,
        x + 56,
        y + 42,
      );

      ctx.fillStyle = '#F0C45E';
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${entry.strength.totalScore}/100`, x + 516, y + 31);
      ctx.textAlign = 'left';
    });

    // Footer watermark
    ctx.fillStyle = '#64748B';
    ctx.font = '12px sans-serif';
    ctx.fillText(`IPL 2027 – The Ultimate Auction Arena · Room ${room.name} (${room.code})`, 56, 646);

    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `ipl-2027-auction-${room.code.toLowerCase()}-summary.png`;
    a.click();
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
      {/* Final Auction Celebration Hero Banner */}
      <div className="relative rounded-2xl bg-[#0B0F17] border border-[#D9A441]/35 overflow-hidden p-6 sm:p-8">
        <div className="absolute inset-0 pointer-events-none opacity-20">
          <img
            src="/src/assets/images/hero_ipl_stadium_1796742292138.jpg"
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#06080D] via-[#0B0F17]/90 to-[#06080D]/80" />
        </div>

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2">
            <p className="inline-flex items-center gap-2 text-xs font-semibold text-[#D9A441] tracking-wider uppercase">
              <Trophy className="w-4 h-4" />
              {room.status === 'COMPLETED'
                ? 'Final Official Auction Celebration'
                : 'Live Auction Standings & Export Desk'}
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold text-white tracking-wide leading-none">
              {room.status === 'COMPLETED'
                ? 'THE AUCTION IS COMPLETE!'
                : `${room.name} — Auction Results`}
            </h1>
            <p className="font-display text-lg sm:text-xl font-semibold text-[#F0C45E] tracking-wider">
              YOUR FRANCHISE. YOUR STRATEGY. YOUR CHAMPIONSHIP.
            </p>
            <p className="text-sm text-slate-300">
              {soldItems.length} players sold across {franchises.length} human-owned franchises ·{' '}
              {unsoldItems.length} unsold · Total spending: {formatLakhs(totalSpentLakhs)}.
            </p>
          </div>

          {/* 4 Working Export & Share Controls */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handlePrintSquadPdf}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D9A441] text-[#06080D] text-xs font-bold hover:bg-[#F0C45E] transition-colors cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              Download Squad PDF
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/10 border border-white/15 text-xs font-semibold text-white hover:bg-white/15 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Export Results CSV
            </button>
            <button
              type="button"
              onClick={handleDownloadScreenshotPng}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#3B82F6] transition-colors cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              Download PNG Card
            </button>
            <a
              href={whatsappSquadHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#25D366] text-[#052310] text-xs font-bold hover:bg-[#32df73] transition-colors cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" />
              Share Squad
            </a>
            <button
              type="button"
              onClick={handleCopySquadText}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg border border-white/15 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              {copiedSquad ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedSquad ? 'Copied' : 'Copy Text'}
            </button>
          </div>
        </div>
      </div>

      {/* Headline Awards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-5">
          <p className="text-xs text-slate-400">Most Expensive Player</p>
          {mostExpensivePlayer ? (
            <>
              <p className="mt-2 font-display text-2xl font-bold text-white truncate">
                {mostExpensivePlayer.player.name}
              </p>
              <p className="mt-1 font-mono-num text-lg font-bold text-[#D9A441]">
                {formatLakhs(mostExpensivePlayer.soldPriceLakhs ?? 0)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {mostExpensivePlayer.soldToTeamCode} · {mostExpensivePlayer.player.role}
              </p>
            </>
          ) : (
            <p className="mt-3 text-sm text-slate-500">No sales yet</p>
          )}
        </div>

        <div className="rounded-xl bg-[#0B0F17] border border-[#D9A441]/30 p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-400">Highest Team Strength</p>
            <Shield className="w-4 h-4 text-[#D9A441]" />
          </div>
          {strongestFranchise && strongestFranchise.participant.teamCode ? (
            <>
              <div className="mt-2 flex items-center gap-2.5">
                <FranchiseCrest code={strongestFranchise.participant.teamCode} size="sm" />
                <p className="font-display text-2xl font-bold text-white">
                  {strongestFranchise.participant.teamCode}
                </p>
              </div>
              <p className="mt-1.5 font-mono-num text-lg font-bold text-[#F0C45E]">
                {strongestFranchise.strength.totalScore} / 100
              </p>
              <p className="text-xs text-slate-400">{strongestFranchise.strength.tierLabel}</p>
            </>
          ) : (
            <p className="mt-3 text-sm text-slate-500">—</p>
          )}
        </div>

        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-5">
          <p className="text-xs text-slate-400">Total Auction Spending</p>
          <p className="mt-2 font-mono-num text-3xl font-bold text-[#F0C45E]">
            {formatLakhs(totalSpentLakhs)}
          </p>
          <p className="mt-2 text-xs text-slate-400">
            {soldItems.length} sold · Avg{' '}
            {soldItems.length > 0
              ? formatLakhsCompact(Math.round(totalSpentLakhs / soldItems.length))
              : '₹0'}
          </p>
        </div>

        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-400">Highest Spending Franchise</p>
            <TrendingUp className="w-4 h-4 text-[#D9A441]" />
          </div>
          {mostExpensiveFranchise && mostExpensiveFranchise.teamCode ? (
            <>
              <div className="mt-2 flex items-center gap-2.5">
                <FranchiseCrest code={mostExpensiveFranchise.teamCode} size="sm" />
                <p className="font-display text-2xl font-bold text-white">
                  {mostExpensiveFranchise.teamCode}
                </p>
              </div>
              <p className="mt-1.5 font-mono-num text-lg font-bold text-[#D9A441]">
                {formatLakhs(mostExpensiveFranchise.spentPurseLakhs)}
              </p>
              <p className="text-xs text-slate-400">{mostExpensiveFranchise.displayName}</p>
            </>
          ) : (
            <p className="mt-3 text-sm text-slate-500">—</p>
          )}
        </div>

        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-400">Best Balanced Squad</p>
            <Award className="w-4 h-4 text-emerald-400" />
          </div>
          {bestBalancedFranchise && bestBalancedFranchise.participant.teamCode ? (
            <>
              <div className="mt-2 flex items-center gap-2.5">
                <FranchiseCrest code={bestBalancedFranchise.participant.teamCode} size="sm" />
                <p className="font-display text-2xl font-bold text-white">
                  {bestBalancedFranchise.participant.teamCode}
                </p>
              </div>
              <p className="mt-1.5 font-mono-num text-lg font-bold text-emerald-400">
                {bestBalancedFranchise.balance.score}% Balance
              </p>
              <p className="text-xs text-slate-400">
                {bestBalancedFranchise.participant.totalPlayers} players ·{' '}
                {bestBalancedFranchise.participant.displayName}
              </p>
            </>
          ) : (
            <p className="mt-3 text-sm text-slate-500">—</p>
          )}
        </div>
      </div>

      {/* Final Leaderboard Matrix */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-[#D9A441]" />
          <h2 className="font-display text-2xl font-bold text-white tracking-wide">
            Final Franchise Leaderboard &amp; Strength Comparison
          </h2>
        </div>

        <div className="rounded-xl bg-[#0B0F17] border border-white/10 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 bg-[#080B12] text-xs text-slate-400">
                  <th className="py-3 px-4 font-semibold">Rank</th>
                  <th className="py-3 px-4 font-semibold">Franchise</th>
                  <th className="py-3 px-4 font-semibold">Owner</th>
                  <th className="py-3 px-4 font-semibold text-right">Strength</th>
                  <th className="py-3 px-4 font-semibold text-right">Players (Ind/OS)</th>
                  <th className="py-3 px-4 font-semibold text-right">Bat / Bowl / AR / WK</th>
                  <th className="py-3 px-4 font-semibold text-right">Total Spent</th>
                  <th className="py-3 px-4 font-semibold text-right">Remaining Purse</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-sm">
                {rankedFranchises.map(({ participant: f, strength }, idx) => {
                  const code = f.teamCode!;
                  return (
                    <tr key={f.id} className="hover:bg-white/[0.02]">
                      <td className="py-3.5 px-4 font-mono-num font-bold text-[#D9A441]">
                        #{idx + 1}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <FranchiseCrest code={code} size="sm" />
                          <div>
                            <p className="font-display font-bold text-white">{code}</p>
                            <p className="text-xs text-slate-400">{FRANCHISE_MAP[code].name}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-300">{f.displayName}</td>
                      <td className="py-3.5 px-4 text-right font-mono-num font-bold text-[#F0C45E]">
                        {strength.totalScore}/100
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-xs text-white">
                        {f.totalPlayers}/{room.rules.maxSquadSize} ({f.indianCount}/{f.overseasCount})
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-xs text-slate-300">
                        {f.roleCounts.Batsman} / {f.roleCounts.Bowler} /{' '}
                        {f.roleCounts['All-Rounder']} / {f.roleCounts.Wicketkeeper}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-white">
                        {formatLakhs(f.spentPurseLakhs)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-[#D9A441]">
                        {formatLakhs(f.remainingPurseLakhs)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* All 10 IPL Franchise Squad Cards */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold text-white tracking-wide">
          All 10 IPL 2027 Franchise Squads
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {IPL_FRANCHISES.map((team) => {
            const owner = franchiseByCode.get(team.code);
            const strength = owner ? calculateTeamStrength(owner, room.rules) : null;
            return (
              <div
                key={team.code}
                className="rounded-xl bg-[#0B0F17] border border-white/10 p-4 flex flex-col justify-between gap-3"
                style={{ borderTopWidth: '3px', borderTopColor: team.primaryColor }}
              >
                <div className="flex items-center gap-2.5">
                  <FranchiseCrest code={team.code} size="sm" />
                  <div className="min-w-0">
                    <p className="font-display text-base font-bold text-white truncate">
                      {team.code}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {owner ? owner.displayName : 'Unassigned'}
                    </p>
                  </div>
                </div>

                {owner && strength ? (
                  <>
                    <div className="flex items-center justify-between text-xs border-t border-white/8 pt-2">
                      <span className="font-mono-num text-[#F0C45E] font-bold">
                        {strength.totalScore}/100
                      </span>
                      <span className="font-mono-num text-slate-300">
                        {owner.totalPlayers} players · {formatLakhsCompact(owner.remainingPurseLakhs)} left
                      </span>
                    </div>
                    <div className="space-y-1 max-h-36 overflow-y-auto text-[11px]">
                      {owner.squad.length === 0 ? (
                        <p className="text-slate-500">No signings</p>
                      ) : (
                        owner.squad.map((sp) => (
                          <div key={sp.playerId} className="flex justify-between gap-2">
                            <span className="text-slate-200 truncate">{sp.name}</span>
                            <span className="font-mono-num text-[#D9A441] shrink-0">
                              {formatLakhsCompact(sp.soldPriceLakhs)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-slate-500 pt-2 border-t border-white/8">
                    Did not participate in this room.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Top Buys & Unsold Players */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <section className="space-y-3">
          <h2 className="font-display text-2xl font-bold text-white tracking-wide">
            Sold Players Leaderboard ({soldItems.length})
          </h2>
          <div className="rounded-xl bg-[#0B0F17] border border-white/10 overflow-hidden max-h-[420px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-[#080B12] border-b border-white/10 text-xs text-slate-400">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Player</th>
                  <th className="py-2.5 px-4 font-semibold">Franchise</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Final Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-xs">
                {soldItems.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-10 text-center text-slate-500">
                      No players sold yet.
                    </td>
                  </tr>
                ) : (
                  soldItems.map((item) => (
                    <tr key={item.stateId} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-white">{item.player.name}</p>
                        <p className="text-slate-500">
                          {item.player.role} · {item.player.nationality}
                        </p>
                      </td>
                      <td className="py-2.5 px-4">
                        {item.soldToTeamCode && (
                          <div className="flex items-center gap-2">
                            <FranchiseCrest code={item.soldToTeamCode} size="xs" />
                            <span className="font-display font-bold text-white">
                              {item.soldToTeamCode}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-bold text-[#D9A441]">
                        {formatLakhs(item.soldPriceLakhs ?? 0)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-2xl font-bold text-white tracking-wide">
            Unsold &amp; Skipped Players ({unsoldItems.length})
          </h2>
          <div className="rounded-xl bg-[#0B0F17] border border-white/10 overflow-hidden max-h-[420px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-[#080B12] border-b border-white/10 text-xs text-slate-400">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Player</th>
                  <th className="py-2.5 px-4 font-semibold">Role</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Base Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-xs">
                {unsoldItems.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-10 text-center text-slate-500">
                      No unsold players in this room.
                    </td>
                  </tr>
                ) : (
                  unsoldItems.map((item) => (
                    <tr key={item.stateId} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-white">{item.player.name}</p>
                        <p className="text-slate-500">
                          {item.player.nationality} · {item.status}
                        </p>
                      </td>
                      <td className="py-2.5 px-4 text-slate-300">{item.player.role}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num text-slate-400">
                        {formatLakhsCompact(item.player.basePriceLakhs)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
