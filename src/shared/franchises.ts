export type TeamCode =
  | 'CSK'
  | 'MI'
  | 'RCB'
  | 'KKR'
  | 'SRH'
  | 'RR'
  | 'DC'
  | 'PBKS'
  | 'GT'
  | 'LSG';

export interface FranchiseInfo {
  code: TeamCode;
  name: string;
  shortName: string;
  city: string;
  homeGround: string;
  primaryColor: string;
  secondaryColor: string;
  accentText: string;
  titles: number;
}

export const IPL_FRANCHISES: FranchiseInfo[] = [
  {
    code: 'CSK',
    name: 'Chennai Super Kings',
    shortName: 'Super Kings',
    city: 'Chennai',
    homeGround: 'M. A. Chidambaram Stadium',
    primaryColor: '#F9CD05',
    secondaryColor: '#1D418C',
    accentText: '#111827',
    titles: 5,
  },
  {
    code: 'MI',
    name: 'Mumbai Indians',
    shortName: 'Mumbai',
    city: 'Mumbai',
    homeGround: 'Wankhede Stadium',
    primaryColor: '#004BA0',
    secondaryColor: '#D1AB3E',
    accentText: '#FFFFFF',
    titles: 5,
  },
  {
    code: 'RCB',
    name: 'Royal Challengers Bengaluru',
    shortName: 'Bengaluru',
    city: 'Bengaluru',
    homeGround: 'M. Chinnaswamy Stadium',
    primaryColor: '#D41724',
    secondaryColor: '#C5A059',
    accentText: '#FFFFFF',
    titles: 0,
  },
  {
    code: 'KKR',
    name: 'Kolkata Knight Riders',
    shortName: 'Knight Riders',
    city: 'Kolkata',
    homeGround: 'Eden Gardens',
    primaryColor: '#3A225D',
    secondaryColor: '#D4AF37',
    accentText: '#FFFFFF',
    titles: 3,
  },
  {
    code: 'SRH',
    name: 'Sunrisers Hyderabad',
    shortName: 'Sunrisers',
    city: 'Hyderabad',
    homeGround: 'Rajiv Gandhi Intl. Stadium',
    primaryColor: '#F26522',
    secondaryColor: '#1A1A1A',
    accentText: '#FFFFFF',
    titles: 1,
  },
  {
    code: 'RR',
    name: 'Rajasthan Royals',
    shortName: 'Royals',
    city: 'Jaipur',
    homeGround: 'Sawai Mansingh Stadium',
    primaryColor: '#EA1A85',
    secondaryColor: '#254AA5',
    accentText: '#FFFFFF',
    titles: 1,
  },
  {
    code: 'DC',
    name: 'Delhi Capitals',
    shortName: 'Capitals',
    city: 'New Delhi',
    homeGround: 'Arun Jaitley Stadium',
    primaryColor: '#004C93',
    secondaryColor: '#EF1B23',
    accentText: '#FFFFFF',
    titles: 0,
  },
  {
    code: 'PBKS',
    name: 'Punjab Kings',
    shortName: 'Punjab',
    city: 'Mullanpur',
    homeGround: 'Maharaja Yadavindra Singh Stadium',
    primaryColor: '#DD1F2D',
    secondaryColor: '#C0C0C0',
    accentText: '#FFFFFF',
    titles: 0,
  },
  {
    code: 'GT',
    name: 'Gujarat Titans',
    shortName: 'Titans',
    city: 'Ahmedabad',
    homeGround: 'Narendra Modi Stadium',
    primaryColor: '#1B2133',
    secondaryColor: '#D4AF37',
    accentText: '#F8FAFC',
    titles: 1,
  },
  {
    code: 'LSG',
    name: 'Lucknow Super Giants',
    shortName: 'Super Giants',
    city: 'Lucknow',
    homeGround: 'BRSABV Ekana Stadium',
    primaryColor: '#0057E2',
    secondaryColor: '#F28C28',
    accentText: '#FFFFFF',
    titles: 0,
  },
];

export const FRANCHISE_MAP: Record<TeamCode, FranchiseInfo> = IPL_FRANCHISES.reduce(
  (acc, franchise) => {
    acc[franchise.code] = franchise;
    return acc;
  },
  {} as Record<TeamCode, FranchiseInfo>,
);

export const VALID_TEAM_CODES = new Set<string>(IPL_FRANCHISES.map((f) => f.code));

export function isValidTeamCode(code: string | null | undefined): code is TeamCode {
  return typeof code === 'string' && VALID_TEAM_CODES.has(code);
}

export function getFranchise(code: TeamCode): FranchiseInfo {
  return FRANCHISE_MAP[code];
}
