import type { BallEvent, MatchData, ReplayState } from '../types/match';

export interface SwingMoment {
  ballIndex: number;
  innings: 1 | 2;
  overLabel: string;
  deltaTeam1: number; // signed change in winProbTeam1
  absDelta: number;
  winProbTeam1After: number;
  headline: string;
  batter: string;
  bowler: string;
  runsTotal: number;
  wicketKind: string | null;
}

export interface PlayerImpact {
  player: string;
  team: string;
  impactScore: number; // cumulative positive win-prob contribution (percentage points)
  battingImpact: number;
  bowlingImpact: number;
}

/**
 * Compute leverage on a 0-100 scale as the rolling average of absolute
 * win-probability change over the last 6 balls.
 * A 6-ball average delta of 0.12 (12% per ball) maps to 100.
 */
export function computeLeverageAtBall(balls: BallEvent[], ballIndex: number): number {
  if (ballIndex <= 0 || balls.length === 0) return 15;
  const end = Math.min(ballIndex, balls.length - 1);
  const start = Math.max(1, end - 5);

  let sumAbsDelta = 0;
  let count = 0;
  for (let i = start; i <= end; i++) {
    if (balls[i].innings !== balls[i - 1].innings) continue;
    const prev = balls[i - 1].winProbTeam1;
    const curr = balls[i].winProbTeam1;
    sumAbsDelta += Math.abs(curr - prev);
    count += 1;
  }
  if (count === 0) return 15;
  const avgDelta = sumAbsDelta / count;
  // Normalize: ~0.08 avg swing per ball = 100
  const normalized = Math.round(Math.min(100, Math.max(0, (avgDelta / 0.08) * 100)));
  return normalized;
}

export function pressureLabelFromLeverage(
  leverage: number,
  innings: 1 | 2,
  ballsLeft: number,
  runsNeeded: number,
): ReplayState['pressureLabel'] {
  const clutchChase = innings === 2 && ballsLeft <= 24 && runsNeeded > 0 && runsNeeded <= ballsLeft * 2.2;
  const boost = clutchChase ? 18 : 0;
  const score = Math.min(100, leverage + boost);
  if (score >= 72) return 'Edge of Seat';
  if (score >= 48) return 'Tense';
  if (score >= 25) return 'Simmering';
  return 'Calm';
}

export function getReplayStateAtBall(match: MatchData, ballIndex: number): ReplayState {
  const balls = match.balls;
  const team1 = match.inningsOrder[0];
  const team2 = match.inningsOrder[1];

  if (ballIndex < 0 || balls.length === 0) {
    return {
      ballIndex: -1,
      innings: 1,
      battingTeam: team1,
      bowlingTeam: team2,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      oversDisplay: '0.0',
      target: 0,
      runsNeeded: 0,
      ballsLeft: 120,
      currentRunRate: 0,
      requiredRunRate: 0,
      winProbTeam1: 0.5,
      winProbBatting: 0.5,
      leverage: 15,
      pressureLabel: 'Calm',
      firstInningsSummary: '',
      isMatchOver: false,
      lastBall: null,
    };
  }

  const end = Math.min(ballIndex, balls.length - 1);
  const currentBall = balls[end];
  const currentInnings = currentBall.innings;

  let inn1Runs = 0;
  let inn1Wickets = 0;
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;

  for (let i = 0; i <= end; i++) {
    const b = balls[i];
    if (b.innings === 1) {
      inn1Runs += b.runsTotal;
      if (b.wicket) inn1Wickets += 1;
    }
    if (b.innings === currentInnings) {
      runs += b.runsTotal;
      if (b.wicket) wickets += 1;
      if (b.isLegal) legalBalls += 1;
    }
  }

  const oversCompleted = Math.floor(legalBalls / 6);
  const ballsInOver = legalBalls % 6;
  const oversDisplay = `${oversCompleted}.${ballsInOver}`;
  const ballsLeft = Math.max(0, 120 - legalBalls);
  const target = currentInnings === 2 ? inn1Runs + 1 : 0;
  const runsNeeded = currentInnings === 2 ? Math.max(0, target - runs) : 0;
  const currentRunRate = legalBalls > 0 ? Math.round((runs * 600) / legalBalls) / 100 : 0;
  const requiredRunRate =
    currentInnings === 2 && ballsLeft > 0
      ? Math.round((runsNeeded * 600) / ballsLeft) / 100
      : 0;

  const leverage = computeLeverageAtBall(balls, end);
  const pressureLabel = pressureLabelFromLeverage(
    leverage,
    currentInnings,
    ballsLeft,
    runsNeeded,
  );

  return {
    ballIndex: end,
    innings: currentInnings,
    battingTeam: currentBall.battingTeam,
    bowlingTeam: currentBall.bowlingTeam,
    runs,
    wickets,
    legalBalls,
    oversDisplay,
    target,
    runsNeeded,
    ballsLeft,
    currentRunRate,
    requiredRunRate,
    winProbTeam1: currentBall.winProbTeam1,
    winProbBatting: currentBall.winProbBatting,
    leverage,
    pressureLabel,
    firstInningsSummary: currentInnings === 2 ? `${team1} ${inn1Runs}/${inn1Wickets}` : '',
    isMatchOver: end === balls.length - 1,
    lastBall: currentBall,
  };
}

/**
 * Find the top K biggest win-probability swing moments up to `upToIndex` (defaults to full match).
 */
export function getBiggestSwings(
  balls: BallEvent[],
  count = 5,
  upToIndex?: number,
): SwingMoment[] {
  const limit = upToIndex === undefined ? balls.length - 1 : Math.min(upToIndex, balls.length - 1);
  if (limit <= 0) return [];

  const candidates: SwingMoment[] = [];
  for (let i = 1; i <= limit; i++) {
    const prev = balls[i - 1];
    const curr = balls[i];
    if (curr.innings !== prev.innings) continue;
    const deltaTeam1 = curr.winProbTeam1 - prev.winProbTeam1;
    const absDelta = Math.abs(deltaTeam1);

    let headline = `${curr.batter} ${curr.runsTotal} run${curr.runsTotal === 1 ? '' : 's'}`;
    if (curr.wicket) {
      headline = `WICKET! ${curr.wicket.playerOut} (${curr.wicket.kind}) off ${curr.bowler}`;
    } else if (curr.runsBatter === 6) {
      headline = `SIX by ${curr.batter} off ${curr.bowler}`;
    } else if (curr.runsBatter === 4) {
      headline = `FOUR by ${curr.batter} off ${curr.bowler}`;
    }

    candidates.push({
      ballIndex: i,
      innings: curr.innings,
      overLabel: curr.overLabel,
      deltaTeam1,
      absDelta,
      winProbTeam1After: curr.winProbTeam1,
      headline,
      batter: curr.batter,
      bowler: curr.bowler,
      runsTotal: curr.runsTotal,
      wicketKind: curr.wicket?.kind ?? null,
    });
  }

  candidates.sort((a, b) => b.absDelta - a.absDelta);

  // Pick top swings spaced at least 3 balls apart so markers don't pile on one spot
  const selected: SwingMoment[] = [];
  for (const c of candidates) {
    if (selected.every((s) => Math.abs(s.ballIndex - c.ballIndex) >= 4)) {
      selected.push(c);
      if (selected.length >= count) break;
    }
  }
  return selected.sort((a, b) => a.ballIndex - b.ballIndex);
}

/**
 * Credit win-probability change on each ball to the batter (if positive for batting team)
 * or bowler (if positive for bowling team), expressed in percentage points.
 */
export function getTopPlayersByImpact(
  balls: BallEvent[],
  ballIndex: number,
  limit = 6,
): PlayerImpact[] {
  if (ballIndex < 0 || balls.length === 0) return [];
  const end = Math.min(ballIndex, balls.length - 1);
  const map: Record<string, PlayerImpact> = {};

  const ensure = (player: string, team: string): PlayerImpact => {
    if (!map[player]) {
      map[player] = {
        player,
        team,
        impactScore: 0,
        battingImpact: 0,
        bowlingImpact: 0,
      };
    }
    return map[player];
  };

  for (let i = 0; i <= end; i++) {
    const b = balls[i];
    const prevWpBat =
      i === 0 || balls[i - 1].innings !== b.innings
        ? b.innings === 1
          ? 0.5
          : 1 - balls[i - 1].winProbTeam1
        : balls[i - 1].winProbBatting;

    const deltaBatPct = (b.winProbBatting - prevWpBat) * 100;
    const batEntry = ensure(b.batter, b.battingTeam);
    const bowlEntry = ensure(b.bowler, b.bowlingTeam);

    if (deltaBatPct >= 0) {
      batEntry.battingImpact += deltaBatPct;
      batEntry.impactScore += deltaBatPct;
    } else {
      const bowlGain = Math.abs(deltaBatPct);
      bowlEntry.bowlingImpact += bowlGain;
      bowlEntry.impactScore += bowlGain;
    }
  }

  return Object.values(map)
    .map((item) => ({
      ...item,
      impactScore: Math.round(item.impactScore * 10) / 10,
      battingImpact: Math.round(item.battingImpact * 10) / 10,
      bowlingImpact: Math.round(item.bowlingImpact * 10) / 10,
    }))
    .sort((a, b) => b.impactScore - a.impactScore)
    .slice(0, limit);
}
