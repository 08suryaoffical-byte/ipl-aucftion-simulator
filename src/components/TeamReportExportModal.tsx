import { useState } from 'react';
import { Check, Copy, Download, FileText, Image as ImageIcon, Share2, X } from 'lucide-react';
import { FranchiseCrest } from './FranchiseCrest.tsx';
import { formatLakhs } from '../shared/auctionRules.ts';
import { getFranchise } from '../shared/franchises.ts';
import { calculateTeamStrength } from '../shared/teamStrength.ts';
import type { ParticipantState, PlayingXiConfig, RoomSnapshot, SquadPlayer } from '../shared/types.ts';

interface TeamReportExportModalProps {
  room: RoomSnapshot;
  participant: ParticipantState;
  playingXi: PlayingXiConfig;
  onClose: () => void;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function TeamReportExportModal({
  room,
  participant,
  playingXi,
  onClose,
}: TeamReportExportModalProps) {
  const [copied, setCopied] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);

  const teamCode = participant.teamCode!;
  const franchise = getFranchise(teamCode);
  const squadMap = new Map<number, SquadPlayer>(participant.squad.map((p) => [p.playerId, p]));

  const xiPlayers = playingXi.playingXiPlayerIds
    .map((id) => squadMap.get(id))
    .filter((p): p is SquadPlayer => Boolean(p));

  const subPlayers = playingXi.substitutePlayerIds
    .map((id) => squadMap.get(id))
    .filter((p): p is SquadPlayer => Boolean(p));

  const captain = playingXi.captainPlayerId ? squadMap.get(playingXi.captainPlayerId) : null;
  const viceCaptain = playingXi.viceCaptainPlayerId
    ? squadMap.get(playingXi.viceCaptainPlayerId)
    : null;
  const wicketkeeper = playingXi.wicketkeeperPlayerId
    ? squadMap.get(playingXi.wicketkeeperPlayerId)
    : null;
  const impactPlayer = playingXi.impactPlayerId ? squadMap.get(playingXi.impactPlayerId) : null;

  const strength = calculateTeamStrength(participant, room.rules);

  const buildTextReport = (): string => {
    const lines: string[] = [
      '🏏 IPL 2027 – FINAL PLAYING XI',
      `Team: ${franchise.name} (${franchise.code})`,
      `Owner: ${participant.displayName}`,
      `Room: ${room.name} (${room.code})`,
      '',
      'Playing XI:',
    ];

    xiPlayers.forEach((p, idx) => {
      const tags: string[] = [];
      if (p.playerId === playingXi.captainPlayerId) tags.push('C');
      if (p.playerId === playingXi.viceCaptainPlayerId) tags.push('VC');
      if (p.playerId === playingXi.wicketkeeperPlayerId) tags.push('WK');
      if (p.isOverseas) tags.push('✈');
      const role = playingXi.battingOrderRoles[String(p.playerId)] || p.role;
      const tagStr = tags.length > 0 ? ` (${tags.join('/')})` : '';
      lines.push(`${idx + 1}. ${p.name}${tagStr} — ${role}`);
    });

    lines.push('');
    lines.push(`Impact Player: ${impactPlayer ? impactPlayer.name : 'Not Selected'}`);
    if (subPlayers.length > 0) {
      lines.push(
        `Substitutes: ${subPlayers
          .filter((s) => s.playerId !== impactPlayer?.playerId)
          .map((s) => s.name)
          .join(', ') || 'None'}`,
      );
    }
    lines.push('');
    lines.push(`Original Purse: ${formatLakhs(room.rules.startingPurseLakhs)}`);
    lines.push(`Auction Spending: ${formatLakhs(participant.auctionSpentLakhs)}`);
    lines.push(
      `Trading Cash Adjustment: ${participant.tradeCashNetLakhs >= 0 ? '+' : '-'}${formatLakhs(Math.abs(participant.tradeCashNetLakhs))}`,
    );
    lines.push(`Remaining Purse: ${formatLakhs(participant.remainingPurseLakhs)}`);
    lines.push(`Squad Size: ${participant.totalPlayers} | Team Strength: ${strength.totalScore}/100`);

    return lines.join('\n');
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(buildTextReport());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = buildTextReport();
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }
  };

  // Option A: Download High-Resolution PNG Poster via HTML5 Canvas
  const handleDownloadImage = () => {
    setDownloadingPng(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 1560;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Rich stadium gradient backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, 1200, 1560);
      bgGrad.addColorStop(0, '#06080D');
      bgGrad.addColorStop(0.35, franchise.primaryColor);
      bgGrad.addColorStop(1, '#06080D');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, 1200, 1560);

      // Dark translucent inner card
      ctx.fillStyle = 'rgba(6, 8, 13, 0.86)';
      ctx.fillRect(48, 48, 1104, 1464);

      // Gold outer border
      ctx.strokeStyle = '#D9A441';
      ctx.lineWidth = 4;
      ctx.strokeRect(48, 48, 1104, 1464);

      // Header band
      ctx.fillStyle = franchise.primaryColor;
      ctx.fillRect(48, 48, 1104, 210);

      // Header text
      ctx.fillStyle = '#F4D078';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('IPL 2027 MEGA AUCTION · OFFICIAL FINAL PLAYING XI', 92, 108);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 58px sans-serif';
      ctx.fillText(franchise.name.toUpperCase(), 92, 178);

      ctx.fillStyle = '#E2E8F0';
      ctx.font = '600 24px sans-serif';
      ctx.fillText(
        `Owner: ${participant.displayName}   |   Room: ${room.code}   |   Strength: ${strength.totalScore}/100`,
        92,
        225,
      );

      // Leadership summary strip
      ctx.fillStyle = 'rgba(217, 164, 65, 0.14)';
      ctx.fillRect(88, 286, 1024, 66);
      ctx.strokeStyle = 'rgba(217, 164, 65, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(88, 286, 1024, 66);

      ctx.fillStyle = '#F4D078';
      ctx.font = 'bold 21px sans-serif';
      ctx.fillText(
        `CAPTAIN: ${captain?.name || '—'}    ·    VICE-CAPTAIN: ${viceCaptain?.name || '—'}    ·    WK: ${wicketkeeper?.name || '—'}`,
        112,
        327,
      );

      // Playing XI rows
      ctx.fillStyle = '#94A3B8';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('PLAYING XI & BATTING ORDER', 92, 398);

      xiPlayers.forEach((p, idx) => {
        const y = 420 + idx * 68;
        ctx.fillStyle = idx % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.015)';
        ctx.fillRect(88, y, 1024, 58);

        // Order badge
        ctx.fillStyle = franchise.primaryColor;
        ctx.fillRect(88, y, 56, 58);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 26px monospace';
        ctx.fillText(String(idx + 1).padStart(2, '0'), 101, y + 38);

        // Name + tags
        const tags: string[] = [];
        if (p.playerId === playingXi.captainPlayerId) tags.push('C');
        if (p.playerId === playingXi.viceCaptainPlayerId) tags.push('VC');
        if (p.playerId === playingXi.wicketkeeperPlayerId) tags.push('WK');
        if (p.isOverseas) tags.push('OS');

        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 25px sans-serif';
        const tagLabel = tags.length > 0 ? `  [${tags.join(' / ')}]` : '';
        ctx.fillText(`${p.name}${tagLabel}`, 166, y + 37);

        // Role & price right-aligned
        const role = playingXi.battingOrderRoles[String(p.playerId)] || p.role;
        ctx.fillStyle = '#CBD5E1';
        ctx.font = '600 20px sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(`${role}  ·  ${formatLakhs(p.soldPriceLakhs)}`, 1090, y + 37);
        ctx.textAlign = 'left';
      });

      // Impact Player & Substitutes box
      const impY = 1190;
      ctx.fillStyle = 'rgba(37, 99, 235, 0.14)';
      ctx.fillRect(88, impY, 1024, 110);
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.45)';
      ctx.strokeRect(88, impY, 1024, 110);

      ctx.fillStyle = '#93C5FD';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(`IMPACT PLAYER: ${impactPlayer ? impactPlayer.name : 'Not Selected'}`, 112, impY + 42);

      const otherSubs = subPlayers
        .filter((s) => s.playerId !== impactPlayer?.playerId)
        .map((s) => s.name)
        .join(', ');
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '500 18px sans-serif';
      ctx.fillText(
        `SUBSTITUTES: ${(otherSubs || 'None').slice(0, 88)}`,
        112,
        impY + 82,
      );

      // Financial summary bar
      const finY = 1330;
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.fillRect(88, finY, 1024, 132);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.strokeRect(88, finY, 1024, 132);

      const cols = [
        { label: 'ORIGINAL PURSE', val: formatLakhs(room.rules.startingPurseLakhs) },
        { label: 'AUCTION SPEND', val: formatLakhs(participant.auctionSpentLakhs) },
        {
          label: 'TRADE CASH NET',
          val: `${participant.tradeCashNetLakhs >= 0 ? '+' : '-'}${formatLakhs(Math.abs(participant.tradeCashNetLakhs))}`,
        },
        { label: 'REMAINING PURSE', val: formatLakhs(participant.remainingPurseLakhs) },
      ];
      cols.forEach((c, idx) => {
        const x = 112 + idx * 252;
        ctx.fillStyle = '#94A3B8';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText(c.label, x, finY + 46);
        ctx.fillStyle = idx === 3 ? '#34D399' : '#FFFFFF';
        ctx.font = 'bold 28px monospace';
        ctx.fillText(c.val, x, finY + 94);
      });

      const link = document.createElement('a');
      link.download = `IPL2027-${franchise.code}-Final-Playing-XI.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } finally {
      setDownloadingPng(false);
    }
  };

  // Option B: Printable PDF via hidden iframe (zero window.open, full HTML escaping)
  const handlePrintPdf = () => {
    const rowsHtml = xiPlayers
      .map((p, idx) => {
        const tags: string[] = [];
        if (p.playerId === playingXi.captainPlayerId) tags.push('C');
        if (p.playerId === playingXi.viceCaptainPlayerId) tags.push('VC');
        if (p.playerId === playingXi.wicketkeeperPlayerId) tags.push('WK');
        if (p.isOverseas) tags.push('Overseas');
        const role = playingXi.battingOrderRoles[String(p.playerId)] || p.role;
        return `<tr>
          <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-family:monospace;font-weight:700;">${idx + 1}</td>
          <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-weight:700;">${escapeHtml(p.name)} ${tags.length ? `<span style="font-size:11px;color:#b45309;">(${escapeHtml(tags.join(' / '))})</span>` : ''}</td>
          <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(role)}</td>
          <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(p.nationality)}</td>
          <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">${escapeHtml(formatLakhs(p.soldPriceLakhs))}</td>
        </tr>`;
      })
      .join('');

    const subsHtml = subPlayers
      .map(
        (s) =>
          `<li style="margin:3px 0;">${escapeHtml(s.name)} (${escapeHtml(s.detailedCategory)}) ${s.playerId === impactPlayer?.playerId ? '<strong>— IMPACT PLAYER</strong>' : ''}</li>`,
      )
      .join('');

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(franchise.name)} — IPL 2027 Final Team Report</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 28px; }
    .header { background: ${escapeHtml(franchise.primaryColor)}; color: #fff; padding: 20px 24px; border-radius: 10px; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 18px 0; }
    .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; }
    .label { font-size: 11px; color: #64748b; text-transform: uppercase; font-weight: 700; }
    .val { font-size: 16px; font-weight: 800; margin-top: 4px; font-family: monospace; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
    th { text-align: left; padding: 8px; background: #f1f5f9; border-bottom: 2px solid #cbd5e1; font-size: 11px; text-transform: uppercase; }
  </style>
</head>
<body>
  <div class="header">
    <div style="font-size:12px;letter-spacing:1.5px;opacity:0.9;">IPL 2027 MEGA AUCTION · FINAL FRANCHISE REPORT</div>
    <h1 style="margin:6px 0 2px;font-size:26px;">${escapeHtml(franchise.name)} (${escapeHtml(franchise.code)})</h1>
    <div style="font-size:13px;">Owner: ${escapeHtml(participant.displayName)} · Room: ${escapeHtml(room.name)} (${escapeHtml(room.code)})</div>
  </div>

  <div class="grid">
    <div class="card"><div class="label">Original Purse</div><div class="val">${escapeHtml(formatLakhs(room.rules.startingPurseLakhs))}</div></div>
    <div class="card"><div class="label">Auction Spending</div><div class="val">${escapeHtml(formatLakhs(participant.auctionSpentLakhs))}</div></div>
    <div class="card"><div class="label">Trade Cash Net</div><div class="val">${escapeHtml((participant.tradeCashNetLakhs >= 0 ? '+' : '-') + formatLakhs(Math.abs(participant.tradeCashNetLakhs)))}</div></div>
    <div class="card"><div class="label">Remaining Purse</div><div class="val">${escapeHtml(formatLakhs(participant.remainingPurseLakhs))}</div></div>
  </div>

  <p style="font-size:13px;">
    <strong>Captain:</strong> ${escapeHtml(captain?.name || '—')} &nbsp;|&nbsp;
    <strong>Vice-Captain:</strong> ${escapeHtml(viceCaptain?.name || '—')} &nbsp;|&nbsp;
    <strong>Wicketkeeper:</strong> ${escapeHtml(wicketkeeper?.name || '—')} &nbsp;|&nbsp;
    <strong>Impact Player:</strong> ${escapeHtml(impactPlayer?.name || '—')} &nbsp;|&nbsp;
    <strong>Squad Strength:</strong> ${strength.totalScore}/100
  </p>

  <h2 style="font-size:16px;margin-top:20px;">Confirmed Playing XI</h2>
  <table>
    <thead>
      <tr><th>#</th><th>Player</th><th>Assigned Role</th><th>Nationality</th><th style="text-align:right;">Price</th></tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  <h2 style="font-size:16px;margin-top:20px;">Substitutes & Squad Depth (${subPlayers.length})</h2>
  <ul style="font-size:13px;">${subsHtml || '<li>No substitutes</li>'}</ul>
</body>
</html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      window.setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        window.setTimeout(() => {
          document.body.removeChild(iframe);
        }, 1000);
      }, 250);
    }
  };

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(buildTextReport())}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[#D9A441]/40 bg-[#0D121F] shadow-2xl">
        {/* Top Franchise Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-4 p-6"
          style={{
            background: `linear-gradient(135deg, ${franchise.primaryColor} 0%, #0B0F17 100%)`,
          }}
        >
          <div className="flex items-center gap-4">
            <FranchiseCrest code={teamCode} size="lg" />
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-[#F4D078]">
                Official IPL 2027 Final Team Report
              </div>
              <h2 className="font-display text-3xl font-bold uppercase text-white">
                {franchise.name}
              </h2>
              <p className="text-sm text-slate-200">
                Owner: <strong>{participant.displayName}</strong> · Total Squad:{' '}
                {participant.totalPlayers} · Strength Rating:{' '}
                <strong className="text-[#F4D078]">{strength.totalScore}/100</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-black/40 p-2 text-white hover:bg-black/60"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6 p-6">
          {/* 3 Export Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={downloadingPng}
              onClick={handleDownloadImage}
              className="inline-flex items-center gap-2 rounded-lg bg-[#D9A441] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#06080D] hover:bg-[#E7B85B]"
            >
              <ImageIcon className="h-4 w-4" />
              {downloadingPng ? 'Rendering Poster...' : 'Download Poster (PNG)'}
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#3B82F6]"
            >
              <FileText className="h-4 w-4" />
              Download / Print PDF
            </button>
            <button
              type="button"
              onClick={() => void handleCopyText()}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#06080D] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/10"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Copied Lineup Text!' : 'Copy as Text'}
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-emerald-500"
            >
              <Share2 className="h-4 w-4" />
              Share on WhatsApp
            </a>
          </div>

          {/* Financial Summary Grid */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-white/10 bg-[#06080D] p-3.5">
              <div className="text-[11px] uppercase text-slate-400">Original Purse</div>
              <div className="mt-1 font-mono text-lg font-bold text-white">
                {formatLakhs(room.rules.startingPurseLakhs)}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#06080D] p-3.5">
              <div className="text-[11px] uppercase text-slate-400">Auction Spending</div>
              <div className="mt-1 font-mono text-lg font-bold text-amber-300">
                {formatLakhs(participant.auctionSpentLakhs)}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#06080D] p-3.5">
              <div className="text-[11px] uppercase text-slate-400">Trading Cash Net</div>
              <div
                className={`mt-1 font-mono text-lg font-bold ${
                  participant.tradeCashNetLakhs >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {participant.tradeCashNetLakhs >= 0 ? '+' : '-'}
                {formatLakhs(Math.abs(participant.tradeCashNetLakhs))}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#06080D] p-3.5">
              <div className="text-[11px] uppercase text-slate-400">Remaining Purse</div>
              <div className="mt-1 font-mono text-lg font-bold text-emerald-400">
                {formatLakhs(participant.remainingPurseLakhs)}
              </div>
            </div>
          </div>

          {/* Leadership Strip */}
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-[#D9A441]/30 bg-[#D9A441]/10 px-3 py-2 text-xs">
              <div className="text-[10px] font-bold uppercase text-[#F4D078]">Captain (C)</div>
              <div className="mt-0.5 font-bold text-white">{captain?.name || '—'}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 text-xs">
              <div className="text-[10px] font-bold uppercase text-slate-400">Vice-Captain (VC)</div>
              <div className="mt-0.5 font-bold text-white">{viceCaptain?.name || '—'}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 text-xs">
              <div className="text-[10px] font-bold uppercase text-slate-400">Wicketkeeper (WK)</div>
              <div className="mt-0.5 font-bold text-white">{wicketkeeper?.name || '—'}</div>
            </div>
            <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-xs">
              <div className="text-[10px] font-bold uppercase text-blue-300">Impact Player</div>
              <div className="mt-0.5 font-bold text-white">{impactPlayer?.name || '—'}</div>
            </div>
          </div>

          {/* Playing XI List */}
          <div className="overflow-hidden rounded-xl border border-white/10 bg-[#06080D]">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 bg-[#0B0F17] text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">#</th>
                  <th className="px-4 py-2.5">Player</th>
                  <th className="px-4 py-2.5">Assigned XI Role</th>
                  <th className="px-4 py-2.5">Origin</th>
                  <th className="px-4 py-2.5 text-right">Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {xiPlayers.map((p, idx) => (
                  <tr key={p.playerId}>
                    <td className="px-4 py-2.5 font-mono text-xs font-bold text-[#D9A441]">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-white">
                      {p.name}
                      {p.playerId === playingXi.captainPlayerId && (
                        <span className="ml-2 rounded bg-[#D9A441] px-1.5 py-0.5 text-[10px] font-black text-[#06080D]">
                          C
                        </span>
                      )}
                      {p.playerId === playingXi.viceCaptainPlayerId && (
                        <span className="ml-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-black text-[#06080D]">
                          VC
                        </span>
                      )}
                      {p.playerId === playingXi.wicketkeeperPlayerId && (
                        <span className="ml-1.5 rounded bg-emerald-400 px-1.5 py-0.5 text-[10px] font-black text-[#06080D]">
                          WK
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-300">
                      {playingXi.battingOrderRoles[String(p.playerId)] || p.role}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-400">{p.nationality}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold text-white">
                      {formatLakhs(p.soldPriceLakhs)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Substitutes */}
          {subPlayers.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-[#06080D] p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Bench & Substitutes ({subPlayers.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {subPlayers.map((s) => (
                  <span
                    key={s.playerId}
                    className={`rounded-lg border px-2.5 py-1 text-xs ${
                      s.playerId === impactPlayer?.playerId
                        ? 'border-blue-400 bg-blue-500/20 font-bold text-blue-200'
                        : 'border-white/10 bg-[#0D121F] text-slate-300'
                    }`}
                  >
                    {s.name} ({s.role})
                    {s.playerId === impactPlayer?.playerId ? ' · IMPACT' : ''}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleDownloadImage}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F4D078] hover:underline"
            >
              <Download className="h-3.5 w-3.5" />
              Save Team Poster to Device
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
