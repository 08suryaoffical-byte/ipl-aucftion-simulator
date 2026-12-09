import { useState } from 'react';
import { Check, Copy, Eye, MessageCircle, Share2, X } from 'lucide-react';

interface InviteShareModalProps {
  roomCode: string;
  roomName: string;
  onClose: () => void;
}

export function buildInviteMessage(roomCode: string, joinUrl: string): string {
  return [
    '🏏 IPL 2027 MEGA AUCTION',
    '',
    'You are invited to join our IPL Auction!',
    '',
    `Room Code: ${roomCode}`,
    `Join Link: ${joinUrl}`,
    '',
    'Select your franchise, compete with friends and build your dream IPL squad!',
  ].join('\n');
}

export function InviteShareModal({ roomCode, roomName, onClose }: InviteShareModalProps) {
  const [copiedKey, setCopiedKey] = useState<'msg' | 'join' | 'spectator' | 'code' | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const joinUrl = `${origin}/join-room?code=${encodeURIComponent(roomCode)}`;
  const spectatorUrl = `${origin}/join-room?code=${encodeURIComponent(roomCode)}&spectator=1`;
  const inviteMessage = buildInviteMessage(roomCode, joinUrl);
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(inviteMessage)}`;

  const copyText = async (key: 'msg' | 'join' | 'spectator' | 'code', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Share auction room invitation"
    >
      <div className="w-full max-w-xl rounded-xl bg-[#0B0F17] border border-white/15 p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <p className="text-xs font-medium text-[#D9A441] tracking-wide">
              Invite Human Franchise Owners & Spectators
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-white tracking-wide">
              Share {roomName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close share dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Room Code Highlight */}
        <div className="rounded-lg bg-[#06080D] border border-white/12 p-4 flex items-center justify-between gap-4">
          <div>
            <span className="block text-[11px] text-slate-400">Private Room Code</span>
            <span className="font-mono-num text-3xl font-bold tracking-[0.22em] text-[#D9A441]">
              {roomCode}
            </span>
          </div>
          <button
            type="button"
            onClick={() => copyText('code', roomCode)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/8 border border-white/15 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
          >
            {copiedKey === 'code' ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copiedKey === 'code' ? 'Copied' : 'Copy Code'}
          </button>
        </div>

        {/* Invitation Message Preview */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">WhatsApp Invitation Message</span>
            <button
              type="button"
              onClick={() => copyText('msg', inviteMessage)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#D9A441] hover:text-[#F0C45E] cursor-pointer"
            >
              {copiedKey === 'msg' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedKey === 'msg' ? 'Message Copied' : 'Copy Message'}
            </button>
          </div>
          <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-200 rounded-lg bg-[#06080D] border border-white/10 p-3.5">
            {inviteMessage}
          </pre>
        </div>

        {/* Primary WhatsApp Share + Copy Link Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#25D366] text-[#052310] text-sm font-bold hover:bg-[#32df73] transition-colors cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            Share on WhatsApp
          </a>
          <button
            type="button"
            onClick={() => copyText('join', joinUrl)}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#D9A441] text-[#06080D] text-sm font-bold hover:bg-[#F0C45E] transition-colors cursor-pointer"
          >
            {copiedKey === 'join' ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
            {copiedKey === 'join' ? 'Join Link Copied' : 'Copy Player Join Link'}
          </button>
        </div>

        {/* Spectator Watch Link */}
        <div className="rounded-lg bg-[#080B12] border border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <Eye className="w-4 h-4 text-[#3B82F6] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white">Spectator Watch Link</p>
              <p className="text-[11px] text-slate-400 truncate">{spectatorUrl}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => copyText('spectator', spectatorUrl)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 text-xs font-semibold text-slate-200 hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedKey === 'spectator' ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copiedKey === 'spectator' ? 'Copied' : 'Copy Spectator Link'}
          </button>
        </div>
      </div>
    </div>
  );
}
