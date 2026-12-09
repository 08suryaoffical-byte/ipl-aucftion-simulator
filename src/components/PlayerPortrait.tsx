import { useState } from 'react';
import type { PlayerRecord } from '../shared/types.ts';

interface PlayerPortraitProps {
  player: Pick<PlayerRecord, 'name' | 'nationality' | 'role' | 'isOverseas' | 'imageUrl' | 'previousTeam'>;
  size?: 'sm' | 'md' | 'stage';
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const COUNTRY_CODE: Record<string, string> = {
  India: 'IND',
  Australia: 'AUS',
  England: 'ENG',
  'South Africa': 'RSA',
  'New Zealand': 'NZL',
  'West Indies': 'WI',
  Afghanistan: 'AFG',
  'Sri Lanka': 'SL',
  Bangladesh: 'BAN',
  Ireland: 'IRE',
  Zimbabwe: 'ZIM',
};

export function PlayerPortrait({ player, size = 'stage' }: PlayerPortraitProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(player.imageUrl && !imgFailed);
  const initials = getInitials(player.name);
  const iso = COUNTRY_CODE[player.nationality] || player.nationality.slice(0, 3).toUpperCase();

  if (size === 'sm') {
    return (
      <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-[#161E2E] border border-white/10 shrink-0 flex items-center justify-center">
        {showImage ? (
          <img
            src={player.imageUrl!}
            alt={player.name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span className="font-display font-bold text-sm tracking-wide text-[#D9A441]">
            {initials}
          </span>
        )}
      </div>
    );
  }

  if (size === 'md') {
    return (
      <div className="relative w-16 h-20 rounded-xl overflow-hidden bg-gradient-to-b from-[#161E2E] to-[#0B0F17] border border-white/10 shrink-0 flex flex-col items-center justify-center">
        {showImage ? (
          <img
            src={player.imageUrl!}
            alt={player.name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <>
            <span className="font-display font-bold text-xl tracking-wide text-[#F1F5F9]">
              {initials}
            </span>
            <span className="text-[10px] font-mono-num text-[#D9A441] mt-0.5">{iso}</span>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="relative w-full aspect-[4/5] max-w-[260px] rounded-xl overflow-hidden bg-gradient-to-b from-[#151D2E] via-[#0E1420] to-[#06080D] border border-white/12 flex flex-col items-center justify-end shrink-0">
      {/* Broadcast rim glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: player.isOverseas
            ? 'radial-gradient(circle at 50% 28%, rgba(37,99,235,0.28), transparent 65%)'
            : 'radial-gradient(circle at 50% 28%, rgba(217,164,65,0.26), transparent 65%)',
        }}
      />

      {showImage ? (
        <img
          src={player.imageUrl!}
          alt={player.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-top"
        />
      ) : (
        <div className="relative z-10 flex flex-col items-center justify-center flex-1 w-full px-4 pt-6">
          {/* Athletic cricketer silhouette bust */}
          <svg
            viewBox="0 0 200 220"
            className="w-40 h-44 text-white/10"
            fill="currentColor"
            aria-hidden="true"
          >
            <circle cx="100" cy="64" r="36" fill="rgba(255,255,255,0.11)" />
            <path
              d="M34 210 C38 148 64 118 100 118 C136 118 162 148 166 210 Z"
              fill="rgba(255,255,255,0.08)"
            />
            <path
              d="M72 124 L100 156 L128 124"
              fill="none"
              stroke={player.isOverseas ? '#3B82F6' : '#D9A441'}
              strokeWidth="4"
              strokeLinecap="round"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center pb-6">
            <span className="font-display text-5xl font-bold tracking-wider text-white/95 drop-shadow">
              {initials}
            </span>
          </div>
        </div>
      )}

      {/* Bottom measured contrast scrim with country & role */}
      <div className="relative z-20 w-full bg-gradient-to-t from-black/95 via-black/75 to-transparent px-4 pt-8 pb-3.5 flex items-center justify-between text-xs">
        <span className="font-mono-num font-semibold tracking-wider text-[#D9A441]">{iso}</span>
        <span className="text-slate-300 font-medium">{player.role}</span>
      </div>
    </div>
  );
}
