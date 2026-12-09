import { FRANCHISE_MAP, type TeamCode } from '../shared/franchises.ts';

interface FranchiseCrestProps {
  code: TeamCode;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-6 h-6 text-[9px]',
  sm: 'w-8 h-8 text-[10px]',
  md: 'w-11 h-11 text-xs',
  lg: 'w-14 h-14 text-sm',
  xl: 'w-20 h-20 text-lg',
};

export function FranchiseCrest({ code, size = 'md', className = '' }: FranchiseCrestProps) {
  const team = FRANCHISE_MAP[code];
  const dims = SIZE_MAP[size];

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${dims} ${className}`}
      title={team.name}
      aria-label={team.name}
    >
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-sm" aria-hidden="true">
        <defs>
          <linearGradient id={`grad-${code}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={team.primaryColor} />
            <stop offset="100%" stopColor={team.secondaryColor} />
          </linearGradient>
        </defs>
        <path
          d="M32 3 L56 12 V32 C56 46 45.5 56.5 32 61 C18.5 56.5 8 46 8 32 V12 L32 3 Z"
          fill={`url(#grad-${code})`}
          stroke={team.secondaryColor}
          strokeWidth="2.5"
        />
        <path
          d="M32 8 L51 15 V31.5 C51 43 42.5 51.5 32 55.5 C21.5 51.5 13 43 13 31.5 V15 L32 8 Z"
          fill="none"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="1.2"
        />
      </svg>
      <span
        className="absolute inset-0 flex items-center justify-center font-display font-bold tracking-wider"
        style={{ color: team.accentText }}
      >
        {code}
      </span>
    </div>
  );
}
