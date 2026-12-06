export type PlayerRole = 'WK' | 'BAT' | 'AR' | 'BOWL';

export interface PlayerInfo {
  id: string;
  name: string;
  role: PlayerRole;
  team?: string;
}

export interface TeamInfo {
  short: string;
  color: string;
  players: PlayerInfo[];
}

export interface WicketEvent {
  kind: string;
  playerOut: string;
  fielders: string[];
}

export interface BallEvent {
  index: number;
  innings: 1 | 2;
  battingTeam: string;
  bowlingTeam: string;
  over: number;
  ball: number;
  overLabel: string;
  batter: string;
  nonStriker: string;
  bowler: string;
  runsBatter: number;
  runsExtras: number;
  runsTotal: number;
  extraType: string | null;
  isLegal: boolean;
  wicket: WicketEvent | null;
  winProbBatting: number;
  winProbTeam1: number;
}

export interface MatchData {
  id: string;
  source: 'synthetic sample' | 'Cricsheet' | string;
  title: string;
  venue: string;
  date: string;
  teams: Record<string, TeamInfo>;
  inningsOrder: [string, string];
  firstInningsScore: string;
  secondInningsScore: string;
  target: number;
  winner: string;
  resultText: string;
  balls: BallEvent[];
}

export interface MatchIndexEntry {
  id: string;
  title: string;
  teams: [string, string];
  shortTeams: [string, string];
  venue: string;
  date: string;
  source: string;
  file: string;
  summary: string;
  totalBalls: number;
  winner: string;
}

export interface ModelMetrics {
  features: string[];
  trainDeliveries: number;
  splits: Record<
    string,
    {
      deliveries: number;
      baselineLogLoss: number;
      baselineBrier: number;
      hgbLogLoss: number;
      hgbBrier: number;
    }
  >;
}

export interface MatchesIndex {
  matches: MatchIndexEntry[];
  modelMetrics?: ModelMetrics;
}

export interface ScoringConfig {
  note: string;
  run: number;
  fourBonus: number;
  sixBonus: number;
  duckPenalty: number;
  wicket: number;
  bowledLbwBonus: number;
  catch: number;
  runOut: number;
  captainMultiplier: number;
  viceCaptainMultiplier: number;
}

export interface PlayerScoreBreakdown {
  player: string;
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  isDuck: boolean;
  wickets: number;
  bowledLbwWickets: number;
  catches: number;
  runOuts: number;
  battingPoints: number;
  bowlingPoints: number;
  fieldingPoints: number;
  basePoints: number;
}

export interface ReplayState {
  ballIndex: number;
  innings: 1 | 2;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  oversDisplay: string;
  target: number;
  runsNeeded: number;
  ballsLeft: number;
  currentRunRate: number;
  requiredRunRate: number;
  winProbTeam1: number;
  winProbBatting: number;
  leverage: number; // 0-100
  pressureLabel: 'Calm' | 'Simmering' | 'Tense' | 'Edge of Seat';
  firstInningsSummary: string;
  isMatchOver: boolean;
  lastBall: BallEvent | null;
}

export interface LeagueMember {
  id: string;
  name: string;
  handle: string;
  isUser: boolean;
  isSimulated: boolean;
  strategy: string;
  avatarColor: string;
  players: string[]; // 11 player names
  captain: string;
  viceCaptain: string;
}

export interface LeaderboardEntry {
  member: LeagueMember;
  totalPoints: number;
  rank: number;
  prevRank: number;
  rankDelta: number; // positive = moved up
  pointsBehindLeader: number;
  playerContributions: Array<{
    player: string;
    roleTag: 'C' | 'VC' | null;
    multiplier: number;
    basePoints: number;
    effectivePoints: number;
    breakdown: PlayerScoreBreakdown;
  }>;
}

export interface EntryReceipt {
  receiptHash: string;
  lockedAt: string;
  matchId: string;
  captain: string;
  viceCaptain: string;
  playerCount: number;
}

export type RewindLevel = 'Newcomer' | 'Regular' | 'Hardcore';

export interface UserAccount {
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
  createdAt: string;
}

export interface LeagueTeamEntry {
  userId: string;
  matchId: string;
  players: string[];
  captain: string;
  viceCaptain: string;
  locked: boolean;
  receiptHash?: string;
  lockedAt?: string;
}

export interface LeagueChatMessage {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatarColor: string;
  text: string;
  overLabel?: string;
  createdAt: string;
}

export interface CustomLeague {
  id: string;
  name: string;
  matchId: string;
  ownerUserId: string;
  ownerUsername: string;
  memberUserIds: string[];
  includeSimulatedFriends: boolean;
  teamsByUser: Record<string, LeagueTeamEntry>;
  chatMessages: LeagueChatMessage[];
  createdAt: string;
}

export interface LeagueInvite {
  id: string;
  leagueId: string;
  leagueName: string;
  matchId: string;
  fromUserId: string;
  fromUsername: string;
  toUserId: string;
  toUsername: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
}

export interface LeagueJoinRequest {
  id: string;
  leagueId: string;
  leagueName: string;
  matchId: string;
  requesterUserId: string;
  requesterUsername: string;
  requesterDisplayName: string;
  status: 'pending' | 'approved' | 'declined';
  createdAt: string;
}

export interface PublicDirectoryUser {
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
}

export interface StoreSnapshot {
  users: PublicDirectoryUser[];
  leagues: CustomLeague[];
  invites: LeagueInvite[];
  joinRequests: LeagueJoinRequest[];
}
