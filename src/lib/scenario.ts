import type {
  LeaderboardEntry,
  LeagueMember,
  MatchData,
  PlayerInfo,
  PlayerScoreBreakdown,
  ReplayState,
  ScoringConfig,
} from '../types/match';
import {
  DEFAULT_SCORING_CONFIG,
  computeTeamTotal,
  getPlayerMultiplier,
} from './scoring';

export interface PlayerAvailability {
  player: string;
  team: string;
  role: string;
  canBat: boolean;
  canBowl: boolean;
  ballsBowledInInnings: number;
  isAtCrease: boolean;
  isDismissed: boolean;
  myMultiplier: number;
  rivalMultiplier: number;
  netMultiplier: number;
}

export interface ScenarioAction {
  player: string;
  actionType: 'runs' | 'wicket' | 'boundary';
  amount: number;
  netMultiplier: number;
  pointsGained: number;
  description: string;
}

export interface OvertakeEstimate {
  lowPct: number;
  highPct: number;
  label: string; // always explicitly marked "estimate"
}

export interface WhatDoINeedResult {
  myPoints: number;
  rivalPoints: number;
  pointsGap: number; // positive = I am behind; <= 0 = I am ahead or tied
  isAhead: boolean;
  isTied: boolean;
  headline: string;
  summary: string;
  primaryPath: ScenarioAction | null;
  alternativePaths: ScenarioAction[];
  activeDifferentials: PlayerAvailability[];
  overtakeEstimate: OvertakeEstimate | null;
}

export interface PathToFirstOption {
  id: string;
  title: string;
  detail: string;
  feasibility: 'High' | 'Medium' | 'Long Shot';
  pointsNeeded: number;
}

function getAllPlayersMap(match: MatchData): Record<string, PlayerInfo & { team: string }> {
  const map: Record<string, PlayerInfo & { team: string }> = {};
  for (const [teamName, teamInfo] of Object.entries(match.teams)) {
    for (const p of teamInfo.players) {
      map[p.name] = { ...p, team: teamName };
    }
  }
  return map;
}

export function getPlayerAvailabilityMap(
  match: MatchData,
  state: ReplayState,
  me: LeagueMember,
  rival: LeagueMember | null,
  config: ScoringConfig = DEFAULT_SCORING_CONFIG,
): Record<string, PlayerAvailability> {
  const allPlayers = getAllPlayersMap(match);
  const dismissed = new Set<string>();
  const bowlerBallsInn1: Record<string, number> = {};
  const bowlerBallsInn2: Record<string, number> = {};
  const everBowled = new Set<string>();

  const end = Math.min(state.ballIndex, match.balls.length - 1);
  for (let i = 0; i <= end; i++) {
    const b = match.balls[i];
    if (b.wicket) {
      dismissed.add(b.wicket.playerOut);
    }
    if (b.isLegal) {
      everBowled.add(b.bowler);
      if (b.innings === 1) {
        bowlerBallsInn1[b.bowler] = (bowlerBallsInn1[b.bowler] ?? 0) + 1;
      } else {
        bowlerBallsInn2[b.bowler] = (bowlerBallsInn2[b.bowler] ?? 0) + 1;
      }
    }
  }

  const team1 = match.inningsOrder[0];
  const team2 = match.inningsOrder[1];
  const lastBall = state.lastBall;
  const activeBatters = new Set<string>();
  if (lastBall && !state.isMatchOver) {
    activeBatters.add(lastBall.batter);
    activeBatters.add(lastBall.nonStriker);
  }

  const out: Record<string, PlayerAvailability> = {};
  for (const pName of me.players) {
    const info = allPlayers[pName];
    const team = info?.team ?? team1;
    const role = info?.role ?? 'BAT';
    const isDismissed = dismissed.has(pName);

    let canBat = false;
    if (!state.isMatchOver && !isDismissed) {
      if (state.innings === 1) {
        // Team 1 can bat in inn 1; Team 2 still has their entire inn 2 to bat
        canBat = true;
      } else {
        // Innings 2: only Team 2 can bat
        canBat = team === team2;
      }
    }

    let ballsBowled = 0;
    let canBowl = false;
    if (!state.isMatchOver) {
      if (state.innings === 1) {
        if (team === team2) {
          ballsBowled = bowlerBallsInn1[pName] ?? 0;
          canBowl =
            ballsBowled < 24 &&
            (role === 'BOWL' || role === 'AR' || everBowled.has(pName));
        } else {
          // Team 1 still has entire 2nd innings to bowl
          ballsBowled = 0;
          canBowl = role === 'BOWL' || role === 'AR' || everBowled.has(pName);
        }
      } else {
        // Innings 2: only Team 1 is bowling
        if (team === team1) {
          ballsBowled = bowlerBallsInn2[pName] ?? 0;
          canBowl =
            ballsBowled < 24 &&
            (role === 'BOWL' || role === 'AR' || everBowled.has(pName));
        }
      }
    }

    const myMult = getPlayerMultiplier(pName, me.captain, me.viceCaptain, config);
    const rivalMult =
      rival && rival.players.includes(pName)
        ? getPlayerMultiplier(pName, rival.captain, rival.viceCaptain, config)
        : 0;

    out[pName] = {
      player: pName,
      team,
      role,
      canBat,
      canBowl,
      ballsBowledInInnings: ballsBowled,
      isAtCrease: activeBatters.has(pName),
      isDismissed,
      myMultiplier: myMult,
      rivalMultiplier: rivalMult,
      netMultiplier: Math.round((myMult - rivalMult) * 10) / 10,
    };
  }

  return out;
}

function formatRolePrefix(avail: PlayerAvailability): string {
  if (avail.myMultiplier >= 2) return 'Captain ';
  if (avail.myMultiplier >= 1.5) return 'VC ';
  return '';
}

/**
 * Estimate overtake probability via lightweight Monte Carlo rollouts
 * using empirical ball-outcome distributions by match phase.
 * Always returned as a range labeled "estimate".
 */
export function estimateOvertakeProbability(
  me: LeagueMember,
  rival: LeagueMember,
  state: ReplayState,
  match: MatchData,
  myPoints: number,
  rivalPoints: number,
  config: ScoringConfig = DEFAULT_SCORING_CONFIG,
  simulations = 120,
): OvertakeEstimate | null {
  if (state.isMatchOver) return null;
  const remainingBalls = match.balls.slice(state.ballIndex + 1);
  if (remainingBalls.length === 0) return null;

  const avail = getPlayerAvailabilityMap(match, state, me, rival, config);
  const myBatters = Object.values(avail).filter((a) => a.canBat && a.netMultiplier !== 0);
  const myBowlers = Object.values(avail).filter((a) => a.canBowl && a.netMultiplier !== 0);
  const rivalOnlyAvail = getPlayerAvailabilityMap(match, state, rival, me, config);
  const rivalBatters = Object.values(rivalOnlyAvail).filter((a) => a.canBat && a.netMultiplier > 0);
  const rivalBowlers = Object.values(rivalOnlyAvail).filter((a) => a.canBowl && a.netMultiplier > 0);

  // Empirical phase distributions from balls seen so far (fallback to T20 priors)
  const seen = match.balls.slice(0, Math.max(1, state.ballIndex + 1));
  const phaseSamples: Record<'pp' | 'mid' | 'death', Array<{ runs: number; four: boolean; six: boolean; wkt: boolean }>> = {
    pp: [],
    mid: [],
    death: [],
  };
  for (const b of seen) {
    const phase = b.over < 6 ? 'pp' : b.over >= 15 ? 'death' : 'mid';
    phaseSamples[phase].push({
      runs: b.runsBatter,
      four: b.runsBatter === 4,
      six: b.runsBatter === 6,
      wkt: Boolean(b.wicket),
    });
  }
  const fallback = [
    { runs: 0, four: false, six: false, wkt: false },
    { runs: 1, four: false, six: false, wkt: false },
    { runs: 1, four: false, six: false, wkt: false },
    { runs: 4, four: true, six: false, wkt: false },
    { runs: 6, four: false, six: true, wkt: false },
    { runs: 0, four: false, six: false, wkt: true },
  ];

  // Deterministic LCG seeded by current ballIndex + gap so UI doesn't flicker on re-render
  let seed = (state.ballIndex + 17) * 2654435761;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  let wins = 0;
  const ballsLeftTotal = remainingBalls.length;

  for (let s = 0; s < simulations; s++) {
    let myDelta = 0;
    let rivalDelta = 0;

    // Sample remaining deliveries across active differential contributors
    const steps = Math.min(ballsLeftTotal, 60);
    for (let k = 0; k < steps; k++) {
      const sampleBall = remainingBalls[Math.floor((k / steps) * ballsLeftTotal)];
      const phase = sampleBall.over < 6 ? 'pp' : sampleBall.over >= 15 ? 'death' : 'mid';
      const pool = phaseSamples[phase].length >= 6 ? phaseSamples[phase] : fallback;
      const outcome = pool[Math.floor(nextRand() * pool.length)];

      if (myBatters.length > 0 && nextRand() < 0.35) {
        const b = myBatters[Math.floor(nextRand() * myBatters.length)];
        const pts =
          outcome.runs * config.run +
          (outcome.four ? config.fourBonus : 0) +
          (outcome.six ? config.sixBonus : 0);
        myDelta += pts * b.netMultiplier;
      } else if (rivalBatters.length > 0 && nextRand() < 0.35) {
        const b = rivalBatters[Math.floor(nextRand() * rivalBatters.length)];
        const pts =
          outcome.runs * config.run +
          (outcome.four ? config.fourBonus : 0) +
          (outcome.six ? config.sixBonus : 0);
        rivalDelta += pts * b.netMultiplier;
      }

      if (outcome.wkt) {
        if (myBowlers.length > 0 && nextRand() < 0.45) {
          const bw = myBowlers[Math.floor(nextRand() * myBowlers.length)];
          myDelta += config.wicket * bw.netMultiplier;
        } else if (rivalBowlers.length > 0 && nextRand() < 0.45) {
          const bw = rivalBowlers[Math.floor(nextRand() * rivalBowlers.length)];
          rivalDelta += config.wicket * bw.netMultiplier;
        }
      }
    }

    if (myPoints + myDelta > rivalPoints + rivalDelta) {
      wins += 1;
    }
  }

  const pct = Math.round((wins / simulations) * 100);
  const lowPct = Math.max(1, pct - 7);
  const highPct = Math.min(99, pct + 7);
  return {
    lowPct,
    highPct,
    label: `${lowPct}%–${highPct}% (estimate)`,
  };
}

/**
 * Compute exact points gap vs a rival and a plain-language path using
 * remaining players on `me`'s team.
 */
export function whatDoINeed(
  me: LeagueMember,
  rival: LeagueMember,
  state: ReplayState,
  match: MatchData,
  breakdowns: Record<string, PlayerScoreBreakdown>,
  config: ScoringConfig = DEFAULT_SCORING_CONFIG,
): WhatDoINeedResult {
  const myPoints = computeTeamTotal(me.players, me.captain, me.viceCaptain, breakdowns, config);
  const rivalPoints = computeTeamTotal(
    rival.players,
    rival.captain,
    rival.viceCaptain,
    breakdowns,
    config,
  );
  const pointsGap = Math.round((rivalPoints - myPoints) * 10) / 10;
  const isAhead = pointsGap < 0;
  const isTied = pointsGap === 0;

  const availMap = getPlayerAvailabilityMap(match, state, me, rival, config);
  const differentials = Object.values(availMap)
    .filter((a) => a.netMultiplier > 0 && (a.canBat || a.canBowl))
    .sort((a, b) => {
      // Prioritize players currently at crease or with highest net multiplier
      const aScore = (a.isAtCrease ? 10 : 0) + a.netMultiplier * 3 + (a.canBat ? 2 : 0);
      const bScore = (b.isAtCrease ? 10 : 0) + b.netMultiplier * 3 + (b.canBat ? 2 : 0);
      return bScore - aScore;
    });

  if (isAhead) {
    const lead = Math.abs(pointsGap);
    return {
      myPoints,
      rivalPoints,
      pointsGap,
      isAhead: true,
      isTied: false,
      headline: `You lead ${rival.name} by ${lead} pts.`,
      summary: state.isMatchOver
        ? `Match finished — you finished ${lead} pts ahead of ${rival.name}.`
        : `Protect your ${lead}-pt cushion over ${rival.name} across the remaining ${state.innings === 1 ? 'overs' : `${state.ballsLeft} balls`}.`,
      primaryPath: null,
      alternativePaths: [],
      activeDifferentials: differentials,
      overtakeEstimate: estimateOvertakeProbability(
        me,
        rival,
        state,
        match,
        myPoints,
        rivalPoints,
        config,
      ),
    };
  }

  if (state.isMatchOver) {
    const gapLabel = isTied ? 'tied on points' : `${pointsGap} pts behind`;
    return {
      myPoints,
      rivalPoints,
      pointsGap,
      isAhead: false,
      isTied,
      headline: isTied
        ? `You finished tied with ${rival.name} at ${myPoints} pts.`
        : `You finished ${pointsGap} pts behind ${rival.name}.`,
      summary: `No deliveries remain in this replay — you ended ${gapLabel} (${myPoints} vs ${rivalPoints} pts).`,
      primaryPath: null,
      alternativePaths: [],
      activeDifferentials: [],
      overtakeEstimate: null,
    };
  }

  // Need to strictly surpass rivalPoints
  const targetGain = isTied ? 0.5 : pointsGap;
  const actions: ScenarioAction[] = [];

  for (const diff of differentials) {
    const prefix = formatRolePrefix(diff);
    if (diff.canBat) {
      // Pure runs needed (1 pt per run * netMultiplier, ignoring boundary bonuses for conservative path)
      const runsNeeded = Math.floor(targetGain / (config.run * diff.netMultiplier)) + 1;
      const pts = Math.round(runsNeeded * config.run * diff.netMultiplier * 10) / 10;
      const sharedNote =
        diff.rivalMultiplier > 0
          ? ` (net +${diff.netMultiplier}x vs ${rival.name}'s ${diff.rivalMultiplier}x)`
          : diff.netMultiplier > 1
            ? ` (${diff.netMultiplier}x)`
            : '';
      actions.push({
        player: diff.player,
        actionType: 'runs',
        amount: runsNeeded,
        netMultiplier: diff.netMultiplier,
        pointsGained: pts,
        description: `${prefix}${diff.player} needs ${runsNeeded} more run${runsNeeded === 1 ? '' : 's'}${sharedNote} to pass ${rival.name}, assuming nothing else changes.`,
      });
    }
    if (diff.canBowl) {
      const ptsPerWicket = config.wicket * diff.netMultiplier;
      const wicketsNeeded = Math.floor(targetGain / ptsPerWicket) + 1;
      const pts = Math.round(wicketsNeeded * ptsPerWicket * 10) / 10;
      actions.push({
        player: diff.player,
        actionType: 'wicket',
        amount: wicketsNeeded,
        netMultiplier: diff.netMultiplier,
        pointsGained: pts,
        description: `${prefix}${diff.player} taking ${wicketsNeeded} wicket${wicketsNeeded === 1 ? '' : 's'} (+${pts} pts) puts you ahead of ${rival.name}, assuming nothing else changes.`,
      });
    }
  }

  // Sort realistic actions first: small run targets or 1-2 wickets
  actions.sort((a, b) => {
    const aEffort = a.actionType === 'runs' ? a.amount : a.amount * 16;
    const bEffort = b.actionType === 'runs' ? b.amount : b.amount * 16;
    return aEffort - bEffort;
  });

  const primaryPath = actions[0] ?? null;
  const alternativePaths = actions.slice(1, 4);

  let headline = isTied
    ? `You are tied with ${rival.name} at ${myPoints} pts — any positive point puts you ahead.`
    : `You trail ${rival.name} by ${pointsGap} pts.`;

  let summary = '';
  if (primaryPath) {
    summary = primaryPath.description;
  } else {
    summary = `All your remaining active players are matched by ${rival.name} at the same multipliers — you need a captain/VC edge or fielding points to pass ${rival.name}.`;
  }

  return {
    myPoints,
    rivalPoints,
    pointsGap,
    isAhead: false,
    isTied,
    headline,
    summary,
    primaryPath,
    alternativePaths,
    activeDifferentials: differentials,
    overtakeEstimate: estimateOvertakeProbability(
      me,
      rival,
      state,
      match,
      myPoints,
      rivalPoints,
      config,
    ),
  };
}

/**
 * Identify the 2 or 3 most realistic ways for `me` to reach Rank #1.
 */
export function pathToFirst(
  me: LeagueMember,
  leaderboard: LeaderboardEntry[],
  state: ReplayState,
  match: MatchData,
  breakdowns: Record<string, PlayerScoreBreakdown>,
  config: ScoringConfig = DEFAULT_SCORING_CONFIG,
): PathToFirstOption[] {
  const leaderEntry = leaderboard[0];
  const myEntry = leaderboard.find((e) => e.member.id === me.id);
  if (!leaderEntry || !myEntry) return [];

  if (myEntry.rank === 1) {
    const second = leaderboard[1];
    const leadMargin = second ? Math.round((myEntry.totalPoints - second.totalPoints) * 10) / 10 : 0;
    return [
      {
        id: 'hold-first',
        title: 'You are #1 right now',
        detail: second
          ? `You lead ${second.member.name} by ${leadMargin} pts. Every run or wicket from your active differentials extends the lead.`
          : 'You hold the top spot on the leaderboard.',
        feasibility: 'High',
        pointsNeeded: 0,
      },
    ];
  }

  const gapToFirst = Math.round((leaderEntry.totalPoints - myEntry.totalPoints) * 10) / 10;
  const scenario = whatDoINeed(me, leaderEntry.member, state, match, breakdowns, config);

  if (state.isMatchOver) {
    return [
      {
        id: 'final-gap',
        title: `Finished #${myEntry.rank} (${gapToFirst} pts behind #1)`,
        detail: `${leaderEntry.member.name} closed at ${leaderEntry.totalPoints} pts vs your ${myEntry.totalPoints} pts. Try a different Captain or differential lineup on a new replay.`,
        feasibility: 'Long Shot',
        pointsNeeded: gapToFirst,
      },
    ];
  }

  const options: PathToFirstOption[] = [];

  // Option 1: Best single-player path from scenario
  if (scenario.primaryPath) {
    const act = scenario.primaryPath;
    const feas: PathToFirstOption['feasibility'] =
      act.actionType === 'runs'
        ? act.amount <= 20
          ? 'High'
          : act.amount <= 45
            ? 'Medium'
            : 'Long Shot'
        : act.amount === 1
          ? 'High'
          : act.amount === 2
            ? 'Medium'
            : 'Long Shot';
    options.push({
      id: 'primary-single',
      title: `Single-player surge: ${act.player}`,
      detail: act.description,
      feasibility: feas,
      pointsNeeded: gapToFirst,
    });
  }

  // Option 2: Second distinct active differential
  const altDiff = scenario.alternativePaths.find(
    (p) => !scenario.primaryPath || p.player !== scenario.primaryPath.player,
  );
  if (altDiff) {
    const feas: PathToFirstOption['feasibility'] =
      altDiff.actionType === 'runs'
        ? altDiff.amount <= 25
          ? 'High'
          : altDiff.amount <= 50
            ? 'Medium'
            : 'Long Shot'
        : altDiff.amount <= 2
          ? 'Medium'
          : 'Long Shot';
    options.push({
      id: 'alt-single',
      title: `Alternative route: ${altDiff.player}`,
      detail: altDiff.description,
      feasibility: feas,
      pointsNeeded: gapToFirst,
    });
  }

  // Option 3: Combined batter + bowler combo path
  const batDiff = scenario.activeDifferentials.find((d) => d.canBat);
  const bowlDiff = scenario.activeDifferentials.find(
    (d) => d.canBowl && d.player !== batDiff?.player,
  );
  if (batDiff && bowlDiff) {
    const wicketPts = Math.round(config.wicket * bowlDiff.netMultiplier * 10) / 10;
    const remaining = Math.max(0, gapToFirst - wicketPts);
    const extraRuns =
      remaining > 0 ? Math.floor(remaining / (config.run * batDiff.netMultiplier)) + 1 : 0;

    options.push({
      id: 'combo-path',
      title: `Two-player combo: ${bowlDiff.player} + ${batDiff.player}`,
      detail:
        extraRuns > 0
          ? `1 wicket from ${formatRolePrefix(bowlDiff)}${bowlDiff.player} (+${wicketPts} pts) plus ${extraRuns} runs from ${formatRolePrefix(batDiff)}${batDiff.player} overtakes ${leaderEntry.member.name}.`
          : `Just 1 wicket from ${formatRolePrefix(bowlDiff)}${bowlDiff.player} (+${wicketPts} pts) is enough to jump ${leaderEntry.member.name} into #1.`,
      feasibility: extraRuns <= 20 ? 'High' : 'Medium',
      pointsNeeded: gapToFirst,
    });
  }

  if (options.length === 0) {
    options.push({
      id: 'shared-lineup',
      title: `Close a ${gapToFirst}-pt gap via fielding or captaincy`,
      detail: `Your remaining active players overlap heavily with ${leaderEntry.member.name}. Look for catch/run-out bonuses (+${config.catch}/+${config.runOut} pts) or hope ${leaderEntry.member.name}'s batters fall cheaply.`,
      feasibility: 'Long Shot',
      pointsNeeded: gapToFirst,
    });
  }

  return options.slice(0, 3);
}
