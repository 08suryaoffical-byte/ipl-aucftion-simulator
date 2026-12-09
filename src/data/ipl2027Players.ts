import type {
  CappedStatus,
  DetailedPlayerCategory,
  PlayerRole,
  PlayerSourceType,
} from '../shared/types.ts';
import { EXPANDED_REAL_PLAYER_DATA } from './expandedRealPlayers.ts';

export interface SeedPlayer {
  externalCode: string;
  name: string;
  nationality: string;
  isOverseas: boolean;
  role: PlayerRole;
  detailedCategory: DetailedPlayerCategory;
  sourceType: PlayerSourceType;
  verificationStatus: string;
  verifiedAge?: number | null;
  cappedStatus: CappedStatus;
  battingStyle: string;
  bowlingStyle: string;
  basePriceLakhs: number;
  auctionSet: string;
  previousTeam: string;
  imageUrl?: string | null;
}

export function deriveDetailedCategory(
  role: PlayerRole,
  bowlingStyle: string,
  basePriceLakhs: number,
): DetailedPlayerCategory {
  if (role === 'Batsman') return 'Batsman';
  if (role === 'All-Rounder') return 'All-Rounder';
  if (role === 'Wicketkeeper') {
    return basePriceLakhs >= 75 ? 'Wicketkeeper-Batsman' : 'Wicketkeeper';
  }
  const lower = bowlingStyle.toLowerCase();
  if (
    lower.includes('spin') ||
    lower.includes('offbreak') ||
    lower.includes('legbreak') ||
    lower.includes('orthodox') ||
    lower.includes('chinaman')
  ) {
    return 'Spin Bowler';
  }
  return 'Fast Bowler';
}

type CompactPlayerTuple = [
  name: string,
  nationality: string,
  role: PlayerRole,
  cappedStatus: CappedStatus,
  battingStyle: string,
  bowlingStyle: string,
  basePriceLakhs: number,
  auctionSet: string,
  previousTeam: string,
];

// Authentic 208 Indian + 74 Overseas = 282 Real Shortlisted Cricketers
const RAW_PLAYER_DATA: CompactPlayerTuple[] = [
  // =========================================================================
  // INDIAN PLAYERS (208)
  // =========================================================================

  // SET M1 — MARQUEE INDIAN STARS (12)
  ['Virat Kohli', 'India', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Medium', 200, 'M1 - Marquee Set 1', 'RCB'],
  ['Rohit Sharma', 'India', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Offbreak', 200, 'M1 - Marquee Set 1', 'MI'],
  ['Jasprit Bumrah', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast', 200, 'M1 - Marquee Set 1', 'MI'],
  ['MS Dhoni', 'India', 'Wicketkeeper', 'Capped', 'Right-Hand Bat', 'Right-Arm Medium', 200, 'M1 - Marquee Set 1', 'CSK'],
  ['Suryakumar Yadav', 'India', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Medium', 200, 'M1 - Marquee Set 1', 'MI'],
  ['Hardik Pandya', 'India', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 200, 'M1 - Marquee Set 1', 'MI'],
  ['Rishabh Pant', 'India', 'Wicketkeeper', 'Capped', 'Left-Hand Bat', 'None', 200, 'M2 - Marquee Set 2', 'LSG'],
  ['Shreyas Iyer', 'India', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Legbreak', 200, 'M2 - Marquee Set 2', 'PBKS'],
  ['KL Rahul', 'India', 'Wicketkeeper', 'Capped', 'Right-Hand Bat', 'None', 200, 'M2 - Marquee Set 2', 'DC'],
  ['Shubman Gill', 'India', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Offbreak', 200, 'M2 - Marquee Set 2', 'GT'],
  ['Yashasvi Jaiswal', 'India', 'Batsman', 'Capped', 'Left-Hand Bat', 'Right-Arm Legbreak', 200, 'M2 - Marquee Set 2', 'RR'],
  ['Ravindra Jadeja', 'India', 'All-Rounder', 'Capped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 200, 'M2 - Marquee Set 2', 'CSK'],

  // SET BA1 — CAPPED INDIAN BATTERS (22)
  ['Ruturaj Gaikwad', 'India', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Offbreak', 200, 'BA1 - Capped Batters', 'CSK'],
  ['Rinku Singh', 'India', 'Batsman', 'Capped', 'Left-Hand Bat', 'Right-Arm Offbreak', 150, 'BA1 - Capped Batters', 'KKR'],
  ['Tilak Varma', 'India', 'Batsman', 'Capped', 'Left-Hand Bat', 'Right-Arm Offbreak', 150, 'BA1 - Capped Batters', 'MI'],
  ['Abhishek Sharma', 'India', 'All-Rounder', 'Capped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 150, 'BA1 - Capped Batters', 'SRH'],
  ['Rajat Patidar', 'India', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Offbreak', 150, 'BA1 - Capped Batters', 'RCB'],
  ['Sai Sudharsan', 'India', 'Batsman', 'Capped', 'Left-Hand Bat', 'Right-Arm Legbreak', 150, 'BA1 - Capped Batters', 'GT'],
  ['Shivam Dube', 'India', 'All-Rounder', 'Capped', 'Left-Hand Bat', 'Right-Arm Medium', 200, 'BA1 - Capped Batters', 'CSK'],
  ['Nitish Rana', 'India', 'Batsman', 'Capped', 'Left-Hand Bat', 'Right-Arm Offbreak', 150, 'BA1 - Capped Batters', 'RR'],
  ['Ajinkya Rahane', 'India', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Medium', 150, 'BA1 - Capped Batters', 'KKR'],
  ['Mayank Agarwal', 'India', 'Batsman', 'Capped', 'Right-Hand Bat', 'None', 100, 'BA1 - Capped Batters', 'SRH'],
  ['Prithvi Shaw', 'India', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Offbreak', 75, 'BA1 - Capped Batters', 'DC'],
  ['Devdutt Padikkal', 'India', 'Batsman', 'Capped', 'Left-Hand Bat', 'Right-Arm Offbreak', 150, 'BA1 - Capped Batters', 'RCB'],
  ['Sarfaraz Khan', 'India', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Legbreak', 75, 'BA1 - Capped Batters', 'DC'],
  ['Rahul Tripathi', 'India', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Medium', 75, 'BA1 - Capped Batters', 'CSK'],
  ['Manish Pandey', 'India', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Medium', 75, 'BA1 - Capped Batters', 'KKR'],
  ['Karun Nair', 'India', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Offbreak', 75, 'BA1 - Capped Batters', 'DC'],
  ['Deepak Hooda', 'India', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Offbreak', 75, 'BA1 - Capped Batters', 'CSK'],
  ['Shashank Singh', 'India', 'Batsman', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Medium', 75, 'BA1 - Capped Batters', 'PBKS'],
  ['Ashutosh Sharma', 'India', 'Batsman', 'Uncapped', 'Right-Hand Bat', 'None', 75, 'BA1 - Capped Batters', 'DC'],
  ['Riyan Parag', 'India', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Legbreak', 150, 'BA1 - Capped Batters', 'RR'],
  ['Nehal Wadhera', 'India', 'Batsman', 'Uncapped', 'Left-Hand Bat', 'Right-Arm Legbreak', 50, 'BA1 - Capped Batters', 'PBKS'],
  ['Abhinav Manohar', 'India', 'Batsman', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Legbreak', 50, 'BA1 - Capped Batters', 'SRH'],

  // SET WK1 — CAPPED & SENIOR INDIAN WICKETKEEPERS (12)
  ['Sanju Samson', 'India', 'Wicketkeeper', 'Capped', 'Right-Hand Bat', 'None', 200, 'WK1 - Capped Wicketkeepers', 'RR'],
  ['Ishan Kishan', 'India', 'Wicketkeeper', 'Capped', 'Left-Hand Bat', 'None', 200, 'WK1 - Capped Wicketkeepers', 'SRH'],
  ['Jitesh Sharma', 'India', 'Wicketkeeper', 'Capped', 'Right-Hand Bat', 'None', 150, 'WK1 - Capped Wicketkeepers', 'RCB'],
  ['Dhruv Jurel', 'India', 'Wicketkeeper', 'Capped', 'Right-Hand Bat', 'None', 150, 'WK1 - Capped Wicketkeepers', 'RR'],
  ['Prabhsimran Singh', 'India', 'Wicketkeeper', 'Uncapped', 'Right-Hand Bat', 'None', 75, 'WK1 - Capped Wicketkeepers', 'PBKS'],
  ['KS Bharat', 'India', 'Wicketkeeper', 'Capped', 'Right-Hand Bat', 'None', 75, 'WK1 - Capped Wicketkeepers', 'KKR'],
  ['Wriddhiman Saha', 'India', 'Wicketkeeper', 'Capped', 'Right-Hand Bat', 'None', 75, 'WK1 - Capped Wicketkeepers', 'GT'],
  ['Narayan Jagadeesan', 'India', 'Wicketkeeper', 'Uncapped', 'Right-Hand Bat', 'None', 50, 'WK1 - Capped Wicketkeepers', 'KKR'],
  ['Anuj Rawat', 'India', 'Wicketkeeper', 'Uncapped', 'Left-Hand Bat', 'None', 50, 'WK1 - Capped Wicketkeepers', 'GT'],
  ['Abishek Porel', 'India', 'Wicketkeeper', 'Uncapped', 'Left-Hand Bat', 'None', 75, 'WK1 - Capped Wicketkeepers', 'DC'],
  ['Vishnu Vinod', 'India', 'Wicketkeeper', 'Uncapped', 'Right-Hand Bat', 'None', 50, 'WK1 - Capped Wicketkeepers', 'PBKS'],
  ['Upendra Yadav', 'India', 'Wicketkeeper', 'Uncapped', 'Right-Hand Bat', 'None', 50, 'WK1 - Capped Wicketkeepers', 'SRH'],

  // SET AL1 — CAPPED INDIAN ALL-ROUNDERS (20)
  ['Axar Patel', 'India', 'All-Rounder', 'Capped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 200, 'AL1 - Capped All-Rounders', 'DC'],
  ['Washington Sundar', 'India', 'All-Rounder', 'Capped', 'Left-Hand Bat', 'Right-Arm Offbreak', 200, 'AL1 - Capped All-Rounders', 'GT'],
  ['Shardul Thakur', 'India', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 200, 'AL1 - Capped All-Rounders', 'LSG'],
  ['Venkatesh Iyer', 'India', 'All-Rounder', 'Capped', 'Left-Hand Bat', 'Right-Arm Medium', 200, 'AL1 - Capped All-Rounders', 'KKR'],
  ['Nitish Kumar Reddy', 'India', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 150, 'AL1 - Capped All-Rounders', 'SRH'],
  ['Krunal Pandya', 'India', 'All-Rounder', 'Capped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 200, 'AL1 - Capped All-Rounders', 'RCB'],
  ['Shahbaz Ahmed', 'India', 'All-Rounder', 'Capped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 100, 'AL1 - Capped All-Rounders', 'LSG'],
  ['Vijay Shankar', 'India', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Right-Arm Medium', 75, 'AL1 - Capped All-Rounders', 'CSK'],
  ['Harshal Patel', 'India', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 200, 'AL1 - Capped All-Rounders', 'SRH'],
  ['Deepak Chahar', 'India', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Right-Arm Medium-Fast', 200, 'AL1 - Capped All-Rounders', 'MI'],
  ['Shivam Mavi', 'India', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 75, 'AL1 - Capped All-Rounders', 'LSG'],
  ['Rahul Tewatia', 'India', 'All-Rounder', 'Uncapped', 'Left-Hand Bat', 'Right-Arm Legbreak', 100, 'AL1 - Capped All-Rounders', 'GT'],
  ['Ramandeep Singh', 'India', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Right-Arm Medium', 100, 'AL1 - Capped All-Rounders', 'KKR'],
  ['Lalit Yadav', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Offbreak', 50, 'AL1 - Capped All-Rounders', 'DC'],
  ['Rishi Dhawan', 'India', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Right-Arm Medium-Fast', 75, 'AL1 - Capped All-Rounders', 'PBKS'],
  ['Jalaj Saxena', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Offbreak', 50, 'AL1 - Capped All-Rounders', 'PBKS'],
  ['Baba Aparajith', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Offbreak', 50, 'AL1 - Capped All-Rounders', 'CSK'],
  ['Mahipal Lomror', 'India', 'All-Rounder', 'Uncapped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 75, 'AL1 - Capped All-Rounders', 'GT'],
  ['Swapnil Singh', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Slow Left-Arm Orthodox', 50, 'AL1 - Capped All-Rounders', 'RCB'],
  ['Ayush Badoni', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Offbreak', 75, 'AL1 - Capped All-Rounders', 'LSG'],

  // SET FA1 — CAPPED INDIAN FAST BOWLERS (24)
  ['Mohammed Shami', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast', 200, 'FA1 - Capped Fast Bowlers', 'SRH'],
  ['Mohammed Siraj', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast', 200, 'FA1 - Capped Fast Bowlers', 'GT'],
  ['Arshdeep Singh', 'India', 'Bowler', 'Capped', 'Left-Hand Bat', 'Left-Arm Fast-Medium', 200, 'FA1 - Capped Fast Bowlers', 'PBKS'],
  ['Bhuvneshwar Kumar', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Medium-Fast', 200, 'FA1 - Capped Fast Bowlers', 'RCB'],
  ['Avesh Khan', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 200, 'FA1 - Capped Fast Bowlers', 'LSG'],
  ['Mukesh Kumar', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Medium-Fast', 200, 'FA1 - Capped Fast Bowlers', 'DC'],
  ['Prasidh Krishna', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast', 200, 'FA1 - Capped Fast Bowlers', 'GT'],
  ['Akash Deep', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 150, 'FA1 - Capped Fast Bowlers', 'LSG'],
  ['Khaleel Ahmed', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Left-Arm Fast-Medium', 200, 'FA1 - Capped Fast Bowlers', 'CSK'],
  ['T Natarajan', 'India', 'Bowler', 'Capped', 'Left-Hand Bat', 'Left-Arm Fast-Medium', 200, 'FA1 - Capped Fast Bowlers', 'DC'],
  ['Umran Malik', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast', 75, 'FA1 - Capped Fast Bowlers', 'KKR'],
  ['Ishant Sharma', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 75, 'FA1 - Capped Fast Bowlers', 'GT'],
  ['Umesh Yadav', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast', 100, 'FA1 - Capped Fast Bowlers', 'GT'],
  ['Navdeep Saini', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast', 75, 'FA1 - Capped Fast Bowlers', 'RR'],
  ['Chetan Sakariya', 'India', 'Bowler', 'Capped', 'Left-Hand Bat', 'Left-Arm Medium-Fast', 75, 'FA1 - Capped Fast Bowlers', 'KKR'],
  ['Sandeep Sharma', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Medium', 100, 'FA1 - Capped Fast Bowlers', 'RR'],
  ['Mohit Sharma', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Medium-Fast', 100, 'FA1 - Capped Fast Bowlers', 'DC'],
  ['Jaydev Unadkat', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Left-Arm Medium-Fast', 100, 'FA1 - Capped Fast Bowlers', 'SRH'],
  ['Kartik Tyagi', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Fast', 50, 'FA1 - Capped Fast Bowlers', 'GT'],
  ['Harshit Rana', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast', 150, 'FA1 - Capped Fast Bowlers', 'KKR'],
  ['Mayank Yadav', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast', 150, 'FA1 - Capped Fast Bowlers', 'LSG'],
  ['Yash Dayal', 'India', 'Bowler', 'Uncapped', 'Left-Hand Bat', 'Left-Arm Fast-Medium', 100, 'FA1 - Capped Fast Bowlers', 'RCB'],
  ['Vaibhav Arora', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 75, 'FA1 - Capped Fast Bowlers', 'KKR'],
  ['Tushar Deshpande', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 100, 'FA1 - Capped Fast Bowlers', 'RR'],

  // SET SP1 — CAPPED INDIAN SPINNERS (14)
  ['Kuldeep Yadav', 'India', 'Bowler', 'Capped', 'Left-Hand Bat', 'Left-Arm Wrist Spin', 200, 'SP1 - Capped Spinners', 'DC'],
  ['Yuzvendra Chahal', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Legbreak', 200, 'SP1 - Capped Spinners', 'PBKS'],
  ['Ravi Bishnoi', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Legbreak', 200, 'SP1 - Capped Spinners', 'LSG'],
  ['Varun Chakravarthy', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Legbreak', 200, 'SP1 - Capped Spinners', 'KKR'],
  ['Ravichandran Ashwin', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Offbreak', 200, 'SP1 - Capped Spinners', 'CSK'],
  ['Rahul Chahar', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Legbreak', 100, 'SP1 - Capped Spinners', 'SRH'],
  ['Amit Mishra', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Legbreak', 75, 'SP1 - Capped Spinners', 'LSG'],
  ['Piyush Chawla', 'India', 'Bowler', 'Capped', 'Left-Hand Bat', 'Right-Arm Legbreak', 75, 'SP1 - Capped Spinners', 'MI'],
  ['Karn Sharma', 'India', 'Bowler', 'Capped', 'Left-Hand Bat', 'Right-Arm Legbreak', 75, 'SP1 - Capped Spinners', 'MI'],
  ['Mayank Markande', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Legbreak', 75, 'SP1 - Capped Spinners', 'KKR'],
  ['Sai Kishore', 'India', 'Bowler', 'Capped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 100, 'SP1 - Capped Spinners', 'GT'],
  ['Murugan Ashwin', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Legbreak', 50, 'SP1 - Capped Spinners', 'RR'],
  ['Shreyas Gopal', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Legbreak', 50, 'SP1 - Capped Spinners', 'CSK'],
  ['Krishnappa Gowtham', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Offbreak', 75, 'SP1 - Capped Spinners', 'LSG'],

  // SET UBA1 — UNCAPPED INDIAN BATTERS (28)
  ['Angkrish Raghuvanshi', 'India', 'Batsman', 'Uncapped', 'Right-Hand Bat', 'Slow Left-Arm Orthodox', 50, 'UBA1 - Uncapped Batters', 'KKR'],
  ['Priyansh Arya', 'India', 'Batsman', 'Uncapped', 'Left-Hand Bat', 'Right-Arm Offbreak', 50, 'UBA1 - Uncapped Batters', 'PBKS'],
  ['Vaibhav Suryavanshi', 'India', 'Batsman', 'Uncapped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 50, 'UBA1 - Uncapped Batters', 'RR'],
  ['Sameer Rizvi', 'India', 'Batsman', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Offbreak', 50, 'UBA1 - Uncapped Batters', 'DC'],
  ['Shaik Rasheed', 'India', 'Batsman', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Legbreak', 30, 'UBA1 - Uncapped Batters', 'CSK'],
  ['Musheer Khan', 'India', 'Batsman', 'Uncapped', 'Right-Hand Bat', 'Slow Left-Arm Orthodox', 50, 'UBA1 - Uncapped Batters', 'PBKS'],
  ['Yash Dhull', 'India', 'Batsman', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Offbreak', 30, 'UBA1 - Uncapped Batters', 'DC'],
  ['Harnoor Singh', 'India', 'Batsman', 'Uncapped', 'Left-Hand Bat', 'None', 30, 'UBA1 - Uncapped Batters', 'PBKS'],
  ['Himmat Singh', 'India', 'Batsman', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Offbreak', 30, 'UBA1 - Uncapped Batters', 'LSG'],
  ['Shubham Dubey', 'India', 'Batsman', 'Uncapped', 'Left-Hand Bat', 'Right-Arm Offbreak', 30, 'UBA1 - Uncapped Batters', 'RR'],
  ['Swastik Chikara', 'India', 'Batsman', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Offbreak', 30, 'UBA1 - Uncapped Batters', 'RCB'],
  ['Sachin Baby', 'India', 'Batsman', 'Uncapped', 'Left-Hand Bat', 'Right-Arm Offbreak', 30, 'UBA1 - Uncapped Batters', 'SRH'],
  ['Anmolpreet Singh', 'India', 'Batsman', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Offbreak', 30, 'UBA1 - Uncapped Batters', 'SRH'],
  ['Rohan Kunnummal', 'India', 'Batsman', 'Uncapped', 'Right-Hand Bat', 'None', 30, 'UBA1 - Uncapped Batters', '—'],
  ['Ricky Bhui', 'India', 'Batsman', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Legbreak', 30, 'UBA1 - Uncapped Batters', 'DC'],
  ['Yash Rathod', 'India', 'Batsman', 'Uncapped', 'Left-Hand Bat', 'Right-Arm Offbreak', 30, 'UBA1 - Uncapped Batters', '—'],
  ['Andre Siddarth', 'India', 'Batsman', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Offbreak', 30, 'UBA1 - Uncapped Batters', 'CSK'],
  ['Atharva Taide', 'India', 'Batsman', 'Uncapped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 30, 'UBA1 - Uncapped Batters', 'SRH'],
  ['Pyla Avinash', 'India', 'Batsman', 'Uncapped', 'Right-Hand Bat', 'None', 30, 'UBA1 - Uncapped Batters', 'PBKS'],
  ['Aman Rao', 'India', 'Batsman', 'Uncapped', 'Right-Hand Bat', 'None', 30, 'UBA1 - Uncapped Batters', '—'],
  ['Sakibul Gani', 'India', 'Batsman', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Medium', 30, 'UBA1 - Uncapped Batters', '—'],
  ['Pukhraj Mann', 'India', 'Batsman', 'Uncapped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 30, 'UBA1 - Uncapped Batters', '—'],
  ['Smaran Ravichandran', 'India', 'Batsman', 'Uncapped', 'Left-Hand Bat', 'None', 30, 'UBA1 - Uncapped Batters', 'SRH'],
  ['Ayush Mhatre', 'India', 'Batsman', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Offbreak', 50, 'UBA1 - Uncapped Batters', 'CSK'],
  ['Suryansh Shedge', 'India', 'Batsman', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Medium', 30, 'UBA1 - Uncapped Batters', 'PBKS'],
  ['Aniket Verma', 'India', 'Batsman', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Medium', 50, 'UBA1 - Uncapped Batters', 'SRH'],
  ['Vaibhav Kandpal', 'India', 'Batsman', 'Uncapped', 'Right-Hand Bat', 'None', 30, 'UBA1 - Uncapped Batters', '—'],
  ['Shivalik Sharma', 'India', 'Batsman', 'Uncapped', 'Left-Hand Bat', 'Right-Arm Legbreak', 30, 'UBA1 - Uncapped Batters', 'MI'],

  // SET UWK1 — UNCAPPED INDIAN WICKETKEEPERS (14)
  ['Kumar Kushagra', 'India', 'Wicketkeeper', 'Uncapped', 'Right-Hand Bat', 'None', 50, 'UWK1 - Uncapped Wicketkeepers', 'GT'],
  ['Robin Minz', 'India', 'Wicketkeeper', 'Uncapped', 'Left-Hand Bat', 'None', 50, 'UWK1 - Uncapped Wicketkeepers', 'MI'],
  ['Urvil Patel', 'India', 'Wicketkeeper', 'Uncapped', 'Right-Hand Bat', 'None', 50, 'UWK1 - Uncapped Wicketkeepers', 'CSK'],
  ['Aryan Juyal', 'India', 'Wicketkeeper', 'Uncapped', 'Right-Hand Bat', 'None', 30, 'UWK1 - Uncapped Wicketkeepers', 'LSG'],
  ['Luvnith Sisodia', 'India', 'Wicketkeeper', 'Uncapped', 'Left-Hand Bat', 'None', 30, 'UWK1 - Uncapped Wicketkeepers', 'KKR'],
  ['Vansh Bedi', 'India', 'Wicketkeeper', 'Uncapped', 'Right-Hand Bat', 'None', 30, 'UWK1 - Uncapped Wicketkeepers', 'CSK'],
  ['Harvik Desai', 'India', 'Wicketkeeper', 'Uncapped', 'Right-Hand Bat', 'None', 30, 'UWK1 - Uncapped Wicketkeepers', 'MI'],
  ['Sheldon Jackson', 'India', 'Wicketkeeper', 'Uncapped', 'Right-Hand Bat', 'None', 30, 'UWK1 - Uncapped Wicketkeepers', 'KKR'],
  ['Mohammed Azharuddeen', 'India', 'Wicketkeeper', 'Uncapped', 'Right-Hand Bat', 'None', 30, 'UWK1 - Uncapped Wicketkeepers', 'RCB'],
  ['BR Sharath', 'India', 'Wicketkeeper', 'Uncapped', 'Right-Hand Bat', 'None', 30, 'UWK1 - Uncapped Wicketkeepers', 'GT'],
  ['Kunal Singh Rathore', 'India', 'Wicketkeeper', 'Uncapped', 'Left-Hand Bat', 'None', 30, 'UWK1 - Uncapped Wicketkeepers', 'RR'],
  ['Avanish Rao Aravelly', 'India', 'Wicketkeeper', 'Uncapped', 'Left-Hand Bat', 'None', 30, 'UWK1 - Uncapped Wicketkeepers', 'CSK'],
  ['Tejasvi Dahiya', 'India', 'Wicketkeeper', 'Uncapped', 'Right-Hand Bat', 'None', 30, 'UWK1 - Uncapped Wicketkeepers', '—'],
  ['Pradosh Ranjan Paul', 'India', 'Wicketkeeper', 'Uncapped', 'Left-Hand Bat', 'None', 30, 'UWK1 - Uncapped Wicketkeepers', '—'],

  // SET UAL1 — UNCAPPED INDIAN ALL-ROUNDERS (26)
  ['Naman Dhir', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Offbreak', 75, 'UAL1 - Uncapped All-Rounders', 'MI'],
  ['Abdul Samad', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Legbreak', 75, 'UAL1 - Uncapped All-Rounders', 'LSG'],
  ['Shahrukh Khan', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Offbreak', 75, 'UAL1 - Uncapped All-Rounders', 'GT'],
  ['Vipraj Nigam', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Legbreak', 50, 'UAL1 - Uncapped All-Rounders', 'DC'],
  ['Arshin Kulkarni', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Medium', 30, 'UAL1 - Uncapped All-Rounders', 'LSG'],
  ['Raj Angad Bawa', 'India', 'All-Rounder', 'Uncapped', 'Left-Hand Bat', 'Right-Arm Medium-Fast', 30, 'UAL1 - Uncapped All-Rounders', 'MI'],
  ['Nishant Sindhu', 'India', 'All-Rounder', 'Uncapped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 30, 'UAL1 - Uncapped All-Rounders', 'GT'],
  ['Tanush Kotian', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Offbreak', 50, 'UAL1 - Uncapped All-Rounders', 'RR'],
  ['Shams Mulani', 'India', 'All-Rounder', 'Uncapped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 30, 'UAL1 - Uncapped All-Rounders', 'MI'],
  ['Utkarsh Singh', 'India', 'All-Rounder', 'Uncapped', 'Left-Hand Bat', 'Right-Arm Offbreak', 30, 'UAL1 - Uncapped All-Rounders', 'PBKS'],
  ['Sanvir Singh', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Medium', 30, 'UAL1 - Uncapped All-Rounders', 'SRH'],
  ['Darshan Nalkande', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 30, 'UAL1 - Uncapped All-Rounders', 'DC'],
  ['Rajvardhan Hangargekar', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 30, 'UAL1 - Uncapped All-Rounders', 'LSG'],
  ['Prerak Mankad', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Medium', 30, 'UAL1 - Uncapped All-Rounders', 'LSG'],
  ['Sumit Kumar', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Medium', 30, 'UAL1 - Uncapped All-Rounders', 'DC'],
  ['Anukul Roy', 'India', 'All-Rounder', 'Uncapped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 30, 'UAL1 - Uncapped All-Rounders', 'KKR'],
  ['Ripal Patel', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Medium', 30, 'UAL1 - Uncapped All-Rounders', 'DC'],
  ['Manoj Bhandage', 'India', 'All-Rounder', 'Uncapped', 'Left-Hand Bat', 'Right-Arm Medium', 30, 'UAL1 - Uncapped All-Rounders', 'RCB'],
  ['Sonu Yadav', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Medium-Fast', 30, 'UAL1 - Uncapped All-Rounders', 'RCB'],
  ['Yudhvir Singh Charak', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 30, 'UAL1 - Uncapped All-Rounders', 'RR'],
  ['Mohit Rathee', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Legbreak', 30, 'UAL1 - Uncapped All-Rounders', 'RCB'],
  ['Divyansh Saxena', 'India', 'All-Rounder', 'Uncapped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 30, 'UAL1 - Uncapped All-Rounders', '—'],
  ['Atit Sheth', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Medium-Fast', 30, 'UAL1 - Uncapped All-Rounders', '—'],
  ['Ninad Rathva', 'India', 'All-Rounder', 'Uncapped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 30, 'UAL1 - Uncapped All-Rounders', '—'],
  ['Harsh Dubey', 'India', 'All-Rounder', 'Uncapped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 50, 'UAL1 - Uncapped All-Rounders', 'SRH'],
  ['Mayank Dagar', 'India', 'All-Rounder', 'Uncapped', 'Right-Hand Bat', 'Slow Left-Arm Orthodox', 30, 'UAL1 - Uncapped All-Rounders', 'RCB'],

  // SET UFA1 — UNCAPPED INDIAN FAST BOWLERS (24)
  ['Akash Madhwal', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 50, 'UFA1 - Uncapped Fast Bowlers', 'RR'],
  ['Rasikh Salam', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 75, 'UFA1 - Uncapped Fast Bowlers', 'RCB'],
  ['Vijaykumar Vyshak', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Medium-Fast', 50, 'UFA1 - Uncapped Fast Bowlers', 'PBKS'],
  ['Kuldeep Sen', 'India', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast', 75, 'UFA1 - Uncapped Fast Bowlers', 'PBKS'],
  ['Yash Thakur', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 50, 'UFA1 - Uncapped Fast Bowlers', 'PBKS'],
  ['Simarjeet Singh', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 50, 'UFA1 - Uncapped Fast Bowlers', 'SRH'],
  ['Mohsin Khan', 'India', 'Bowler', 'Uncapped', 'Left-Hand Bat', 'Left-Arm Fast-Medium', 75, 'UFA1 - Uncapped Fast Bowlers', 'LSG'],
  ['Mukesh Choudhary', 'India', 'Bowler', 'Uncapped', 'Left-Hand Bat', 'Left-Arm Medium-Fast', 50, 'UFA1 - Uncapped Fast Bowlers', 'CSK'],
  ['Anshul Kamboj', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 50, 'UFA1 - Uncapped Fast Bowlers', 'CSK'],
  ['Gurjapneet Singh', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Left-Arm Fast-Medium', 30, 'UFA1 - Uncapped Fast Bowlers', 'CSK'],
  ['Ashwani Kumar', 'India', 'Bowler', 'Uncapped', 'Left-Hand Bat', 'Left-Arm Medium-Fast', 50, 'UFA1 - Uncapped Fast Bowlers', 'MI'],
  ['Gurnoor Brar', 'India', 'Bowler', 'Uncapped', 'Left-Hand Bat', 'Right-Arm Fast-Medium', 30, 'UFA1 - Uncapped Fast Bowlers', 'GT'],
  ['Vidwath Kaverappa', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Medium-Fast', 30, 'UFA1 - Uncapped Fast Bowlers', 'PBKS'],
  ['Kuldip Yadav', 'India', 'Bowler', 'Uncapped', 'Left-Hand Bat', 'Left-Arm Medium-Fast', 30, 'UFA1 - Uncapped Fast Bowlers', 'RR'],
  ['Sushant Mishra', 'India', 'Bowler', 'Uncapped', 'Left-Hand Bat', 'Left-Arm Fast-Medium', 30, 'UFA1 - Uncapped Fast Bowlers', 'GT'],
  ['Rajan Kumar', 'India', 'Bowler', 'Uncapped', 'Left-Hand Bat', 'Left-Arm Medium-Fast', 30, 'UFA1 - Uncapped Fast Bowlers', 'RCB'],
  ['Sakib Hussain', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 30, 'UFA1 - Uncapped Fast Bowlers', 'KKR'],
  ['Prince Yadav', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 30, 'UFA1 - Uncapped Fast Bowlers', 'LSG'],
  ['Satyanarayana Raju', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Medium-Fast', 30, 'UFA1 - Uncapped Fast Bowlers', 'MI'],
  ['Basil Thampi', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 30, 'UFA1 - Uncapped Fast Bowlers', 'MI'],
  ['KM Asif', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 30, 'UFA1 - Uncapped Fast Bowlers', 'RR'],
  ['Lukman Meriwala', 'India', 'Bowler', 'Uncapped', 'Left-Hand Bat', 'Left-Arm Fast-Medium', 30, 'UFA1 - Uncapped Fast Bowlers', 'DC'],
  ['Chama Milind', 'India', 'Bowler', 'Uncapped', 'Left-Hand Bat', 'Left-Arm Medium', 30, 'UFA1 - Uncapped Fast Bowlers', 'RCB'],
  ['Akash Singh', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Left-Arm Fast-Medium', 30, 'UFA1 - Uncapped Fast Bowlers', 'LSG'],

  // SET USP1 — UNCAPPED INDIAN SPINNERS (12)
  ['Suyash Sharma', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Legbreak', 50, 'USP1 - Uncapped Spinners', 'RCB'],
  ['Digvesh Rathi', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Legbreak', 50, 'USP1 - Uncapped Spinners', 'LSG'],
  ['Manav Suthar', 'India', 'Bowler', 'Uncapped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 50, 'USP1 - Uncapped Spinners', 'GT'],
  ['Vignesh Puthur', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Left-Arm Wrist Spin', 50, 'USP1 - Uncapped Spinners', 'MI'],
  ['Zeeshan Ansari', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Legbreak', 50, 'USP1 - Uncapped Spinners', 'SRH'],
  ['Kumar Kartikeya', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Left-Arm Wrist Spin', 30, 'USP1 - Uncapped Spinners', 'RR'],
  ['Manimaran Siddharth', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Slow Left-Arm Orthodox', 30, 'USP1 - Uncapped Spinners', 'LSG'],
  ['Prashant Solanki', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Legbreak', 30, 'USP1 - Uncapped Spinners', 'KKR'],
  ['Himanshu Sharma', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Legbreak', 30, 'USP1 - Uncapped Spinners', 'RCB'],
  ['Hrithik Shokeen', 'India', 'Bowler', 'Uncapped', 'Right-Hand Bat', 'Right-Arm Offbreak', 30, 'USP1 - Uncapped Spinners', 'MI'],
  ['Saurabh Kumar', 'India', 'Bowler', 'Uncapped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 30, 'USP1 - Uncapped Spinners', '—'],
  ['Tanay Thyagarajan', 'India', 'Bowler', 'Uncapped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 30, 'USP1 - Uncapped Spinners', '—'],

  // =========================================================================
  // OVERSEAS PLAYERS (74)
  // =========================================================================

  // SET M1/M2 — MARQUEE OVERSEAS STARS (10)
  ['Pat Cummins', 'Australia', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast', 200, 'M1 - Marquee Set 1', 'SRH'],
  ['Travis Head', 'Australia', 'Batsman', 'Capped', 'Left-Hand Bat', 'Right-Arm Offbreak', 200, 'M1 - Marquee Set 1', 'SRH'],
  ['Mitchell Starc', 'Australia', 'Bowler', 'Capped', 'Left-Hand Bat', 'Left-Arm Fast', 200, 'M1 - Marquee Set 1', 'DC'],
  ['Jos Buttler', 'England', 'Wicketkeeper', 'Capped', 'Right-Hand Bat', 'None', 200, 'M1 - Marquee Set 1', 'GT'],
  ['Heinrich Klaasen', 'South Africa', 'Wicketkeeper', 'Capped', 'Right-Hand Bat', 'None', 200, 'M1 - Marquee Set 1', 'SRH'],
  ['Rashid Khan', 'Afghanistan', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Legbreak', 200, 'M2 - Marquee Set 2', 'GT'],
  ['Nicholas Pooran', 'West Indies', 'Wicketkeeper', 'Capped', 'Left-Hand Bat', 'None', 200, 'M2 - Marquee Set 2', 'LSG'],
  ['Sunil Narine', 'West Indies', 'All-Rounder', 'Capped', 'Left-Hand Bat', 'Right-Arm Offbreak', 200, 'M2 - Marquee Set 2', 'KKR'],
  ['Andre Russell', 'West Indies', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast', 200, 'M2 - Marquee Set 2', 'KKR'],
  ['Kagiso Rabada', 'South Africa', 'Bowler', 'Capped', 'Left-Hand Bat', 'Right-Arm Fast', 200, 'M2 - Marquee Set 2', 'GT'],

  // SET OBA1 — OVERSEAS BATTERS (14)
  ['David Miller', 'South Africa', 'Batsman', 'Capped', 'Left-Hand Bat', 'Right-Arm Offbreak', 200, 'OBA1 - Overseas Batters', 'LSG'],
  ['Jake Fraser-McGurk', 'Australia', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Legbreak', 200, 'OBA1 - Overseas Batters', 'DC'],
  ['Faf du Plessis', 'South Africa', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Legbreak', 200, 'OBA1 - Overseas Batters', 'DC'],
  ['Steve Smith', 'Australia', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Legbreak', 200, 'OBA1 - Overseas Batters', 'DC'],
  ['Harry Brook', 'England', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Medium', 200, 'OBA1 - Overseas Batters', 'DC'],
  ['Tim David', 'Australia', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Offbreak', 200, 'OBA1 - Overseas Batters', 'RCB'],
  ['Shimron Hetmyer', 'West Indies', 'Batsman', 'Capped', 'Left-Hand Bat', 'None', 200, 'OBA1 - Overseas Batters', 'RR'],
  ['Rovman Powell', 'West Indies', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Medium-Fast', 150, 'OBA1 - Overseas Batters', 'KKR'],
  ['Tristan Stubbs', 'South Africa', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Offbreak', 200, 'OBA1 - Overseas Batters', 'DC'],
  ['Aiden Markram', 'South Africa', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Offbreak', 200, 'OBA1 - Overseas Batters', 'LSG'],
  ['Kane Williamson', 'New Zealand', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Offbreak', 200, 'OBA1 - Overseas Batters', 'GT'],
  ['Devon Conway', 'New Zealand', 'Batsman', 'Capped', 'Left-Hand Bat', 'None', 200, 'OBA1 - Overseas Batters', 'CSK'],
  ['Daryl Mitchell', 'New Zealand', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Medium', 150, 'OBA1 - Overseas Batters', 'CSK'],
  ['Dewald Brevis', 'South Africa', 'Batsman', 'Capped', 'Right-Hand Bat', 'Right-Arm Legbreak', 100, 'OBA1 - Overseas Batters', 'CSK'],

  // SET OWK1 — OVERSEAS WICKETKEEPERS (8)
  ['Phil Salt', 'England', 'Wicketkeeper', 'Capped', 'Right-Hand Bat', 'None', 200, 'OWK1 - Overseas Wicketkeepers', 'RCB'],
  ['Quinton de Kock', 'South Africa', 'Wicketkeeper', 'Capped', 'Left-Hand Bat', 'None', 200, 'OWK1 - Overseas Wicketkeepers', 'KKR'],
  ['Rahmanullah Gurbaz', 'Afghanistan', 'Wicketkeeper', 'Capped', 'Right-Hand Bat', 'None', 150, 'OWK1 - Overseas Wicketkeepers', 'KKR'],
  ['Josh Inglis', 'Australia', 'Wicketkeeper', 'Capped', 'Right-Hand Bat', 'None', 200, 'OWK1 - Overseas Wicketkeepers', 'PBKS'],
  ['Ryan Rickelton', 'South Africa', 'Wicketkeeper', 'Capped', 'Left-Hand Bat', 'None', 150, 'OWK1 - Overseas Wicketkeepers', 'MI'],
  ['Jonny Bairstow', 'England', 'Wicketkeeper', 'Capped', 'Right-Hand Bat', 'None', 200, 'OWK1 - Overseas Wicketkeepers', 'MI'],
  ['Shai Hope', 'West Indies', 'Wicketkeeper', 'Capped', 'Right-Hand Bat', 'None', 100, 'OWK1 - Overseas Wicketkeepers', 'DC'],
  ['Tim Seifert', 'New Zealand', 'Wicketkeeper', 'Capped', 'Right-Hand Bat', 'None', 100, 'OWK1 - Overseas Wicketkeepers', 'RCB'],

  // SET OAL1 — OVERSEAS ALL-ROUNDERS (18)
  ['Glenn Maxwell', 'Australia', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Right-Arm Offbreak', 200, 'OAL1 - Overseas All-Rounders', 'PBKS'],
  ['Cameron Green', 'Australia', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 200, 'OAL1 - Overseas All-Rounders', 'RCB'],
  ['Marcus Stoinis', 'Australia', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Right-Arm Medium', 200, 'OAL1 - Overseas All-Rounders', 'PBKS'],
  ['Mitchell Marsh', 'Australia', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 200, 'OAL1 - Overseas All-Rounders', 'LSG'],
  ['Liam Livingstone', 'England', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Right-Arm Legbreak', 200, 'OAL1 - Overseas All-Rounders', 'RCB'],
  ['Sam Curran', 'England', 'All-Rounder', 'Capped', 'Left-Hand Bat', 'Left-Arm Medium-Fast', 200, 'OAL1 - Overseas All-Rounders', 'CSK'],
  ['Ben Stokes', 'England', 'All-Rounder', 'Capped', 'Left-Hand Bat', 'Right-Arm Fast-Medium', 200, 'OAL1 - Overseas All-Rounders', 'CSK'],
  ['Will Jacks', 'England', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Right-Arm Offbreak', 200, 'OAL1 - Overseas All-Rounders', 'MI'],
  ['Moeen Ali', 'England', 'All-Rounder', 'Capped', 'Left-Hand Bat', 'Right-Arm Offbreak', 150, 'OAL1 - Overseas All-Rounders', 'KKR'],
  ['Jacob Bethell', 'England', 'All-Rounder', 'Capped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 150, 'OAL1 - Overseas All-Rounders', 'RCB'],
  ['Rachin Ravindra', 'New Zealand', 'All-Rounder', 'Capped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 150, 'OAL1 - Overseas All-Rounders', 'CSK'],
  ['Glenn Phillips', 'New Zealand', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Right-Arm Offbreak', 150, 'OAL1 - Overseas All-Rounders', 'GT'],
  ['Mitchell Santner', 'New Zealand', 'All-Rounder', 'Capped', 'Left-Hand Bat', 'Slow Left-Arm Orthodox', 200, 'OAL1 - Overseas All-Rounders', 'MI'],
  ['Marco Jansen', 'South Africa', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Left-Arm Fast', 200, 'OAL1 - Overseas All-Rounders', 'PBKS'],
  ['Romario Shepherd', 'West Indies', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 150, 'OAL1 - Overseas All-Rounders', 'RCB'],
  ['Jason Holder', 'West Indies', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Right-Arm Medium-Fast', 150, 'OAL1 - Overseas All-Rounders', 'RR'],
  ['Azmatullah Omarzai', 'Afghanistan', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Right-Arm Medium-Fast', 150, 'OAL1 - Overseas All-Rounders', 'PBKS'],
  ['Wanindu Hasaranga', 'Sri Lanka', 'All-Rounder', 'Capped', 'Right-Hand Bat', 'Right-Arm Legbreak', 200, 'OAL1 - Overseas All-Rounders', 'RR'],

  // SET OFA1 — OVERSEAS FAST BOWLERS (16)
  ['Josh Hazlewood', 'Australia', 'Bowler', 'Capped', 'Left-Hand Bat', 'Right-Arm Fast-Medium', 200, 'OFA1 - Overseas Fast Bowlers', 'RCB'],
  ['Jofra Archer', 'England', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast', 200, 'OFA1 - Overseas Fast Bowlers', 'RR'],
  ['Trent Boult', 'New Zealand', 'Bowler', 'Capped', 'Right-Hand Bat', 'Left-Arm Fast-Medium', 200, 'OFA1 - Overseas Fast Bowlers', 'MI'],
  ['Lockie Ferguson', 'New Zealand', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast', 200, 'OFA1 - Overseas Fast Bowlers', 'PBKS'],
  ['Matt Henry', 'New Zealand', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 150, 'OFA1 - Overseas Fast Bowlers', 'LSG'],
  ['Anrich Nortje', 'South Africa', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast', 200, 'OFA1 - Overseas Fast Bowlers', 'KKR'],
  ['Gerald Coetzee', 'South Africa', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast', 150, 'OFA1 - Overseas Fast Bowlers', 'GT'],
  ['Lungi Ngidi', 'South Africa', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast', 100, 'OFA1 - Overseas Fast Bowlers', 'RCB'],
  ['Spencer Johnson', 'Australia', 'Bowler', 'Capped', 'Left-Hand Bat', 'Left-Arm Fast', 150, 'OFA1 - Overseas Fast Bowlers', 'KKR'],
  ['Nathan Ellis', 'Australia', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 150, 'OFA1 - Overseas Fast Bowlers', 'CSK'],
  ['Xavier Bartlett', 'Australia', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 100, 'OFA1 - Overseas Fast Bowlers', 'PBKS'],
  ['Matheesha Pathirana', 'Sri Lanka', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast', 200, 'OFA1 - Overseas Fast Bowlers', 'CSK'],
  ['Nuwan Thushara', 'Sri Lanka', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast-Medium', 100, 'OFA1 - Overseas Fast Bowlers', 'RCB'],
  ['Alzarri Joseph', 'West Indies', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Fast', 150, 'OFA1 - Overseas Fast Bowlers', 'RCB'],
  ['Mustafizur Rahman', 'Bangladesh', 'Bowler', 'Capped', 'Left-Hand Bat', 'Left-Arm Fast-Medium', 150, 'OFA1 - Overseas Fast Bowlers', 'DC'],
  ['Fazalhaq Farooqi', 'Afghanistan', 'Bowler', 'Capped', 'Right-Hand Bat', 'Left-Arm Fast-Medium', 150, 'OFA1 - Overseas Fast Bowlers', 'RR'],

  // SET OSP1 — OVERSEAS SPINNERS (8)
  ['Noor Ahmad', 'Afghanistan', 'Bowler', 'Capped', 'Right-Hand Bat', 'Left-Arm Wrist Spin', 200, 'OSP1 - Overseas Spinners', 'CSK'],
  ['Adam Zampa', 'Australia', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Legbreak', 200, 'OSP1 - Overseas Spinners', 'SRH'],
  ['Adil Rashid', 'England', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Legbreak', 200, 'OSP1 - Overseas Spinners', 'SRH'],
  ['Maheesh Theekshana', 'Sri Lanka', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Offbreak', 150, 'OSP1 - Overseas Spinners', 'RR'],
  ['Keshav Maharaj', 'South Africa', 'Bowler', 'Capped', 'Right-Hand Bat', 'Slow Left-Arm Orthodox', 100, 'OSP1 - Overseas Spinners', 'RR'],
  ['Tabraiz Shamsi', 'South Africa', 'Bowler', 'Capped', 'Right-Hand Bat', 'Left-Arm Wrist Spin', 100, 'OSP1 - Overseas Spinners', 'RR'],
  ['Mujeeb Ur Rahman', 'Afghanistan', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Offbreak', 150, 'OSP1 - Overseas Spinners', 'MI'],
  ['AM Ghazanfar', 'Afghanistan', 'Bowler', 'Capped', 'Right-Hand Bat', 'Right-Arm Offbreak', 100, 'OSP1 - Overseas Spinners', 'MI'],
];

export const IPL_2027_SHORTLIST: SeedPlayer[] = RAW_PLAYER_DATA.map((tuple, idx) => ({
  externalCode: `IPL27-${String(idx + 1).padStart(3, '0')}`,
  name: tuple[0],
  nationality: tuple[1],
  isOverseas: tuple[1] !== 'India',
  role: tuple[2],
  detailedCategory: deriveDetailedCategory(tuple[2], tuple[5], tuple[6]),
  sourceType: 'OFFICIAL_2027_SHORTLIST',
  verificationStatus: 'Official 2027 Shortlist',
  verifiedAge: null,
  cappedStatus: tuple[3],
  battingStyle: tuple[4],
  bowlingStyle: tuple[5],
  basePriceLakhs: tuple[6],
  auctionSet: tuple[7],
  previousTeam: tuple[8],
  imageUrl: null,
}));

const existingShortlistNames = new Set(
  IPL_2027_SHORTLIST.map((p) => p.name.trim().toLowerCase()),
);

export const EXPANDED_REAL_PLAYERS: SeedPlayer[] = EXPANDED_REAL_PLAYER_DATA.filter(
  (tuple) => !existingShortlistNames.has(tuple[0].trim().toLowerCase()),
).map((tuple, idx) => ({
  externalCode: `REAL27-${String(idx + 1).padStart(3, '0')}`,
  name: tuple[0],
  nationality: tuple[1],
  isOverseas: tuple[1] !== 'India',
  role: tuple[2],
  detailedCategory: tuple[3],
  sourceType: tuple[10],
  verificationStatus: tuple[11],
  verifiedAge: null,
  cappedStatus: tuple[4],
  battingStyle: tuple[5],
  bowlingStyle: tuple[6],
  basePriceLakhs: tuple[7],
  auctionSet: tuple[8],
  previousTeam: tuple[9],
  imageUrl: null,
}));

export const ALL_REAL_PLAYERS: SeedPlayer[] = [
  ...IPL_2027_SHORTLIST,
  ...EXPANDED_REAL_PLAYERS,
];
