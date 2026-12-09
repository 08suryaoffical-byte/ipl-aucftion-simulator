import { getFranchise, type TeamCode } from '../shared/franchises.ts';
import { FORMATION_LAYOUTS } from '../shared/playingXiRules.ts';
import type { FormationLayoutId, SquadPlayer } from '../shared/types.ts';

interface CricketFieldFormationProps {
  teamCode: TeamCode;
  players: SquadPlayer[];
  battingOrderRoles: Record<string, string>;
  captainPlayerId: number | null;
  viceCaptainPlayerId: number | null;
  wicketkeeperPlayerId: number | null;
  formationLayout: FormationLayoutId;
  onChangeFormation?: (layout: FormationLayoutId) => void;
}

// Coordinates on a 640x480 SVG oval cricket ground
const LAYOUT_COORDS: Record<FormationLayoutId, Array<[number, number]>> = {
  CLASSIC_T20: [
    [255, 118], // 1 Opener
    [385, 118], // 2 Opener
    [165, 175], // 3 Top-Order
    [475, 175], // 4 Middle-Order
    [120, 265], // 5 Finisher
    [520, 265], // 6 All-Rounder
    [230, 290], // 7 All-Rounder
    [410, 290], // 8 Spinner
    [165, 378], // 9 Fast Bowler
    [320, 412], // 10 Fast Bowler
    [475, 378], // 11 Fast Bowler
  ],
  ATTACKING_FIELD: [
    [320, 92],  // WK / Top
    [225, 130], // Slip / Opener
    [415, 130], // Point / Top
    [140, 210], // Cover
    [500, 210], // Mid-wicket
    [235, 250], // Mid-off
    [405, 250], // Mid-on
    [145, 340], // Third / Fine
    [495, 340], // Square leg
    [255, 405], // Long-off
    [385, 405], // Long-on
  ],
  BALANCED_XI: [
    [210, 115],
    [320, 96],
    [430, 115],
    [125, 225],
    [250, 225],
    [390, 225],
    [515, 225],
    [155, 355],
    [265, 392],
    [375, 392],
    [485, 355],
  ],
};

function shortSurname(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName.slice(0, 14);
  return `${parts[0][0]}. ${parts.slice(1).join(' ')}`.slice(0, 16);
}

export function CricketFieldFormation({
  teamCode,
  players,
  battingOrderRoles,
  captainPlayerId,
  viceCaptainPlayerId,
  wicketkeeperPlayerId,
  formationLayout,
  onChangeFormation,
}: CricketFieldFormationProps) {
  const franchise = getFranchise(teamCode);
  const coords = LAYOUT_COORDS[formationLayout] ?? LAYOUT_COORDS.CLASSIC_T20;

  return (
    <div className="rounded-xl border border-white/10 bg-[#0D121F] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-lg font-bold uppercase tracking-wide text-white">
            {franchise.name} — Cricket Field Formation
          </h3>
          <p className="text-[11px] text-slate-400">
            Visual squad presentation of your 11 starters with batting order & leadership badges.
          </p>
        </div>

        {onChangeFormation && (
          <div className="flex flex-wrap gap-1.5">
            {FORMATION_LAYOUTS.map((layout) => (
              <button
                key={layout.id}
                type="button"
                onClick={() => onChangeFormation(layout.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                  formationLayout === layout.id
                    ? 'bg-[#D9A441] text-[#06080D]'
                    : 'border border-white/10 bg-[#06080D] text-slate-300 hover:bg-white/5'
                }`}
              >
                {layout.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Responsive SVG Cricket Stadium Ground */}
      <div className="relative overflow-hidden rounded-xl border border-emerald-500/20 bg-[#06170E]">
        <svg
          viewBox="0 0 640 480"
          className="h-auto w-full"
          role="img"
          aria-label={`${franchise.name} Playing XI Field Formation`}
        >
          <defs>
            <radialGradient id="stadiumTurf" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#14532D" />
              <stop offset="65%" stopColor="#0D3D22" />
              <stop offset="100%" stopColor="#072615" />
            </radialGradient>
          </defs>

          {/* Outer stadium apron */}
          <rect width="640" height="480" fill="#06120B" />
          {/* Main boundary oval */}
          <ellipse
            cx="320"
            cy="240"
            rx="294"
            ry="216"
            fill="url(#stadiumTurf)"
            stroke="#D9A441"
            strokeOpacity="0.65"
            strokeWidth="3"
          />
          {/* Mowed grass bands */}
          <ellipse
            cx="320"
            cy="240"
            rx="240"
            ry="176"
            fill="none"
            stroke="#22C55E"
            strokeOpacity="0.12"
            strokeWidth="16"
          />
          {/* 30-yard inner fielding circle */}
          <ellipse
            cx="320"
            cy="240"
            rx="160"
            ry="120"
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.32"
            strokeWidth="1.5"
            strokeDasharray="6 6"
          />
          {/* 22-yard cricket pitch */}
          <rect
            x="306"
            y="182"
            width="28"
            height="116"
            rx="4"
            fill="#C7A97B"
            stroke="#E7D4B5"
            strokeWidth="1"
          />
          {/* Popping creases */}
          <line x1="302" y1="196" x2="338" y2="196" stroke="#FFFFFF" strokeWidth="1.5" />
          <line x1="302" y1="284" x2="338" y2="284" stroke="#FFFFFF" strokeWidth="1.5" />
          {/* Stumps */}
          <line x1="316" y1="189" x2="324" y2="189" stroke="#F59E0B" strokeWidth="2.5" />
          <line x1="316" y1="291" x2="324" y2="291" stroke="#F59E0B" strokeWidth="2.5" />

          {/* Franchise watermark */}
          <text
            x="320"
            y="246"
            textAnchor="middle"
            fill="#FFFFFF"
            fillOpacity="0.18"
            fontSize="18"
            fontWeight="800"
            letterSpacing="3"
          >
            {franchise.code}
          </text>

          {/* 11 Player Nodes */}
          {players.slice(0, 11).map((p, idx) => {
            const [cx, cy] = coords[idx] ?? [320, 240];
            const isC = p.playerId === captainPlayerId;
            const isVC = p.playerId === viceCaptainPlayerId;
            const isWK = p.playerId === wicketkeeperPlayerId;
            const roleLabel = battingOrderRoles[String(p.playerId)] || p.role;

            const badges: string[] = [];
            if (isC) badges.push('C');
            if (isVC) badges.push('VC');
            if (isWK) badges.push('WK');

            return (
              <g key={p.playerId} transform={`translate(${cx}, ${cy})`}>
                {/* Player circle */}
                <circle
                  r="17"
                  fill={franchise.primaryColor}
                  stroke={isC ? '#FACC15' : '#FFFFFF'}
                  strokeWidth={isC ? '2.8' : '1.6'}
                />
                {/* Batting order # */}
                <text
                  y="5"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="12"
                  fontWeight="800"
                  fontFamily="monospace"
                >
                  {idx + 1}
                </text>

                {/* Leadership / WK badge pill */}
                {badges.length > 0 && (
                  <g transform="translate(15, -15)">
                    <rect
                      x="-12"
                      y="-8"
                      width={badges.join('/').length > 2 ? 32 : 22}
                      height="15"
                      rx="4"
                      fill="#FACC15"
                    />
                    <text
                      x={badges.join('/').length > 2 ? 4 : -1}
                      y="3"
                      textAnchor="middle"
                      fill="#06080D"
                      fontSize="9"
                      fontWeight="900"
                    >
                      {badges.join('/')}
                    </text>
                  </g>
                )}

                {/* Name Plate */}
                <rect
                  x="-54"
                  y="20"
                  width="108"
                  height="28"
                  rx="5"
                  fill="#06080D"
                  fillOpacity="0.9"
                  stroke={p.isOverseas ? '#3B82F6' : 'rgba(255,255,255,0.22)'}
                  strokeWidth="1"
                />
                <text
                  y="32"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="10"
                  fontWeight="700"
                >
                  {shortSurname(p.name)}
                </text>
                <text
                  y="43"
                  textAnchor="middle"
                  fill="#CBD5E1"
                  fontSize="8"
                >
                  {roleLabel.slice(0, 18)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <div className="flex items-center gap-3">
          <span>
            <strong className="text-[#FACC15]">C</strong> Captain
          </span>
          <span>
            <strong className="text-[#FACC15]">VC</strong> Vice-Captain
          </span>
          <span>
            <strong className="text-[#FACC15]">WK</strong> Wicketkeeper
          </span>
          <span>
            <strong className="text-blue-400">Blue Border</strong> Overseas Player
          </span>
        </div>
        <span>Presentation view only — batting order follows numbers 1 to 11.</span>
      </div>
    </div>
  );
}
