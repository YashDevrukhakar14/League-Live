import type {
  CustomLeague,
  EntryReceipt,
  LeaderboardEntry,
  LeagueMember,
  MatchData,
  PlayerInfo,
  PlayerScoreBreakdown,
  PublicDirectoryUser,
  ScoringConfig,
  UserAccount,
} from '../types/match';
import {
  DEFAULT_SCORING_CONFIG,
  computeTeamTotal,
  getPlayerMultiplier,
} from './scoring';

const FRIEND_PROFILES = [
  {
    id: 'friend_rahul',
    name: 'Rahul',
    handle: '@rahul_xi',
    strategy: 'Star-heavy top order',
    avatarColor: '#0EA5E9',
    seed: 101,
  },
  {
    id: 'friend_ananya',
    name: 'Ananya',
    handle: '@ananya_spins',
    strategy: 'Bowler-heavy death attack',
    avatarColor: '#8B5CF6',
    seed: 202,
  },
  {
    id: 'friend_kabir',
    name: 'Kabir',
    handle: '@kabir_diff',
    strategy: 'Differential hunter',
    avatarColor: '#F59E0B',
    seed: 303,
  },
  {
    id: 'friend_meera',
    name: 'Meera',
    handle: '@meera_ar',
    strategy: 'All-rounder core',
    avatarColor: '#10B981',
    seed: 404,
  },
  {
    id: 'friend_dev',
    name: 'Dev',
    handle: '@dev_pp',
    strategy: 'Powerplay aggressors',
    avatarColor: '#EC4899',
    seed: 505,
  },
  {
    id: 'friend_zara',
    name: 'Zara',
    handle: '@zara_bal',
    strategy: 'Balanced 6-5 split',
    avatarColor: '#6366F1',
    seed: 606,
  },
];

function seededShuffle<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let s = seed >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function poolPlayers(match: MatchData): PlayerInfo[] {
  const out: PlayerInfo[] = [];
  for (const [teamName, info] of Object.entries(match.teams)) {
    for (const p of info.players) {
      out.push({ ...p, team: teamName });
    }
  }
  return out;
}

function buildStrategyTeam(
  allPlayers: PlayerInfo[],
  strategy: string,
  seed: number,
): { players: string[]; captain: string; viceCaptain: string } {
  const bats = allPlayers.filter((p) => p.role === 'BAT' || p.role === 'WK');
  const ars = allPlayers.filter((p) => p.role === 'AR');
  const bowls = allPlayers.filter((p) => p.role === 'BOWL');

  let ordered: PlayerInfo[] = [];
  if (strategy.includes('Star-heavy')) {
    ordered = [...bats.slice(0, 6), ...ars.slice(0, 2), ...bowls.slice(0, 3), ...allPlayers];
  } else if (strategy.includes('Bowler-heavy')) {
    ordered = [...bowls, ...ars, ...bats];
  } else if (strategy.includes('All-rounder')) {
    ordered = [...ars, ...seededShuffle(bats, seed), ...seededShuffle(bowls, seed + 1)];
  } else if (strategy.includes('Differential')) {
    ordered = seededShuffle([...allPlayers].reverse(), seed);
  } else {
    ordered = seededShuffle(allPlayers, seed);
  }

  const picked: PlayerInfo[] = [];
  const seen = new Set<string>();
  for (const p of ordered) {
    if (!seen.has(p.name)) {
      seen.add(p.name);
      picked.push(p);
      if (picked.length === 11) break;
    }
  }

  const names = picked.map((p) => p.name);
  const captainIdx = seed % 3;
  const vcIdx = (captainIdx + 2) % names.length;
  return {
    players: names,
    captain: names[captainIdx],
    viceCaptain: names[vcIdx],
  };
}

export function createSimulatedFriends(match: MatchData): LeagueMember[] {
  const all = poolPlayers(match);
  // Deterministic match-specific seed offset from match id
  const matchHash = match.id
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  return FRIEND_PROFILES.map((fp) => {
    const team = buildStrategyTeam(all, fp.strategy, fp.seed + matchHash);
    return {
      id: fp.id,
      name: fp.name,
      handle: fp.handle,
      isUser: false,
      isSimulated: true,
      strategy: fp.strategy,
      avatarColor: fp.avatarColor,
      players: team.players,
      captain: team.captain,
      viceCaptain: team.viceCaptain,
    };
  });
}

export function autoPickUserTeam(match: MatchData, seed = 777): LeagueMember {
  const all = poolPlayers(match);
  const team = buildStrategyTeam(all, 'Balanced', seed);
  return {
    id: 'user_you',
    name: 'You',
    handle: '@you',
    isUser: true,
    isSimulated: false,
    strategy: 'Your XI',
    avatarColor: '#14B8A6',
    players: team.players,
    captain: team.captain,
    viceCaptain: team.viceCaptain,
  };
}

export function computeLeaderboard(
  members: LeagueMember[],
  breakdowns: Record<string, PlayerScoreBreakdown>,
  prevBreakdowns?: Record<string, PlayerScoreBreakdown>,
  config: ScoringConfig = DEFAULT_SCORING_CONFIG,
): LeaderboardEntry[] {
  const prevRanks: Record<string, number> = {};
  if (prevBreakdowns) {
    const prevScored = members
      .map((m) => ({
        id: m.id,
        pts: computeTeamTotal(m.players, m.captain, m.viceCaptain, prevBreakdowns, config),
      }))
      .sort((a, b) => b.pts - a.pts || a.id.localeCompare(b.id));
    prevScored.forEach((item, idx) => {
      prevRanks[item.id] = idx + 1;
    });
  }

  const scored = members.map((member) => {
    const playerContributions = member.players
      .map((player) => {
        const bd = breakdowns[player] ?? {
          player,
          runs: 0,
          ballsFaced: 0,
          fours: 0,
          sixes: 0,
          isDuck: false,
          wickets: 0,
          bowledLbwWickets: 0,
          catches: 0,
          runOuts: 0,
          battingPoints: 0,
          bowlingPoints: 0,
          fieldingPoints: 0,
          basePoints: 0,
        };
        const mult = getPlayerMultiplier(
          player,
          member.captain,
          member.viceCaptain,
          config,
        );
        const roleTag: 'C' | 'VC' | null =
          player === member.captain
            ? 'C'
            : player === member.viceCaptain
              ? 'VC'
              : null;
        return {
          player,
          roleTag,
          multiplier: mult,
          basePoints: bd.basePoints,
          effectivePoints: Math.round(bd.basePoints * mult * 10) / 10,
          breakdown: bd,
        };
      })
      .sort((a, b) => b.effectivePoints - a.effectivePoints);

    const totalPoints =
      Math.round(
        playerContributions.reduce((sum, c) => sum + c.effectivePoints, 0) * 10,
      ) / 10;

    return {
      member,
      totalPoints,
      playerContributions,
    };
  });

  scored.sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (a.member.isUser !== b.member.isUser) return a.member.isUser ? -1 : 1;
    return a.member.name.localeCompare(b.member.name);
  });

  const leaderPts = scored[0]?.totalPoints ?? 0;

  return scored.map((item, idx) => {
    const rank = idx + 1;
    const prevRank = prevRanks[item.member.id] ?? rank;
    return {
      member: item.member,
      totalPoints: item.totalPoints,
      rank,
      prevRank,
      rankDelta: prevRank - rank, // positive = climbed up
      pointsBehindLeader: Math.round((leaderPts - item.totalPoints) * 10) / 10,
      playerContributions: item.playerContributions,
    };
  });
}

export function generateEntryReceipt(
  matchId: string,
  user: LeagueMember,
): EntryReceipt {
  const payload = `${matchId}|${user.players.slice().sort().join(',')}|C:${user.captain}|VC:${user.viceCaptain}`;
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
  return {
    receiptHash: `LL-${hex}`,
    lockedAt: new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    matchId,
    captain: user.captain,
    viceCaptain: user.viceCaptain,
    playerCount: user.players.length,
  };
}

/**
 * Assemble leaderboard members for a user-created league:
 * includes every legitimate joined user (using their saved/locked XI or a
 * deterministic starter XI until they pick) plus optional simulated friends.
 */
export function buildCustomLeagueMembers(
  league: CustomLeague,
  currentUser: UserAccount,
  directory: PublicDirectoryUser[],
  match: MatchData,
  localUserDraft?: LeagueMember | null,
): LeagueMember[] {
  const realMembers: LeagueMember[] = [];
  const dirMap = new Map(directory.map((u) => [u.id, u]));

  for (const uid of league.memberUserIds) {
    const isMe = uid === currentUser.id;
    const profile = dirMap.get(uid);
    const savedTeam = league.teamsByUser[uid];
    const seedNum = uid.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
    const fallbackXI = autoPickUserTeam(match, seedNum);

    const useDraft = isMe && localUserDraft && (!savedTeam || !savedTeam.locked);
    const players = useDraft
      ? localUserDraft.players
      : savedTeam?.players ?? fallbackXI.players;
    const captain = useDraft
      ? localUserDraft.captain
      : savedTeam?.captain ?? fallbackXI.captain;
    const viceCaptain = useDraft
      ? localUserDraft.viceCaptain
      : savedTeam?.viceCaptain ?? fallbackXI.viceCaptain;

    const statusLabel = savedTeam?.locked
      ? 'XI Locked'
      : savedTeam
        ? 'XI Saved'
        : 'Starter XI';

    realMembers.push({
      id: uid,
      name: isMe
        ? `${currentUser.displayName} (You)`
        : profile?.displayName ?? `@${uid}`,
      handle: `@${isMe ? currentUser.username : profile?.username ?? uid}`,
      isUser: isMe,
      isSimulated: false,
      strategy: `${league.ownerUserId === uid ? 'Host • ' : ''}${statusLabel}`,
      avatarColor: isMe
        ? currentUser.avatarColor
        : profile?.avatarColor ?? '#0EA5E9',
      players,
      captain,
      viceCaptain,
    });
  }

  if (!league.includeSimulatedFriends) {
    return realMembers;
  }

  const simFriends = createSimulatedFriends(match);
  return [...realMembers, ...simFriends];
}
