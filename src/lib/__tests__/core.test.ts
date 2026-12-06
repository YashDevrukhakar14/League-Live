import { describe, expect, it } from 'vitest';
import type { BallEvent, LeagueMember, MatchData } from '../../types/match';
import {
  DEFAULT_SCORING_CONFIG,
  computePlayerPointsAtBall,
  computeTeamTotal,
  getPlayerMultiplier,
} from '../scoring';
import {
  computeLeverageAtBall,
  getBiggestSwings,
  getReplayStateAtBall,
  getTopPlayersByImpact,
} from '../replay';
import { pathToFirst, whatDoINeed } from '../scenario';
import { computeLeaderboard } from '../league';
import { buildLeagueRecap, buildRewindCards } from '../narrate';
import { validateOrFallback, validateSentenceNumbers } from '../validate';

function makeMockMatch(): MatchData {
  const balls: BallEvent[] = [
    {
      index: 0,
      innings: 1,
      battingTeam: 'Team A',
      bowlingTeam: 'Team B',
      over: 0,
      ball: 1,
      overLabel: '0.1',
      batter: 'A1',
      nonStriker: 'A2',
      bowler: 'B1',
      runsBatter: 4,
      runsExtras: 0,
      runsTotal: 4,
      extraType: null,
      isLegal: true,
      wicket: null,
      winProbBatting: 0.52,
      winProbTeam1: 0.52,
    },
    {
      index: 1,
      innings: 1,
      battingTeam: 'Team A',
      bowlingTeam: 'Team B',
      over: 0,
      ball: 2,
      overLabel: '0.2',
      batter: 'A1',
      nonStriker: 'A2',
      bowler: 'B1',
      runsBatter: 6,
      runsExtras: 0,
      runsTotal: 6,
      extraType: null,
      isLegal: true,
      wicket: null,
      winProbBatting: 0.58,
      winProbTeam1: 0.58,
    },
    {
      index: 2,
      innings: 1,
      battingTeam: 'Team A',
      bowlingTeam: 'Team B',
      over: 0,
      ball: 3,
      overLabel: '0.3',
      batter: 'A1',
      nonStriker: 'A2',
      bowler: 'B1',
      runsBatter: 0,
      runsExtras: 0,
      runsTotal: 0,
      extraType: null,
      isLegal: true,
      wicket: { kind: 'bowled', playerOut: 'A1', fielders: [] },
      winProbBatting: 0.44,
      winProbTeam1: 0.44,
    },
    {
      index: 3,
      innings: 1,
      battingTeam: 'Team A',
      bowlingTeam: 'Team B',
      over: 0,
      ball: 4,
      overLabel: '0.4',
      batter: 'A3',
      nonStriker: 'A2',
      bowler: 'B1',
      runsBatter: 0,
      runsExtras: 0,
      runsTotal: 0,
      extraType: null,
      isLegal: true,
      wicket: { kind: 'caught', playerOut: 'A3', fielders: ['B2'] },
      winProbBatting: 0.35,
      winProbTeam1: 0.35,
    },
    {
      index: 4,
      innings: 2,
      battingTeam: 'Team B',
      bowlingTeam: 'Team A',
      over: 0,
      ball: 1,
      overLabel: '0.1',
      batter: 'B2',
      nonStriker: 'B3',
      bowler: 'A4',
      runsBatter: 0,
      runsExtras: 1,
      runsTotal: 1,
      extraType: 'wides',
      isLegal: false,
      wicket: null,
      winProbBatting: 0.65,
      winProbTeam1: 0.35,
    },
    {
      index: 5,
      innings: 2,
      battingTeam: 'Team B',
      bowlingTeam: 'Team A',
      over: 0,
      ball: 1,
      overLabel: '0.1',
      batter: 'B2',
      nonStriker: 'B3',
      bowler: 'A4',
      runsBatter: 1,
      runsExtras: 0,
      runsTotal: 1,
      extraType: null,
      isLegal: true,
      wicket: { kind: 'run out', playerOut: 'B3', fielders: ['A2'] },
      winProbBatting: 0.55,
      winProbTeam1: 0.45,
    },
  ];

  return {
    id: 'mock_01',
    source: 'synthetic sample',
    title: 'Team A vs Team B',
    venue: 'Test Ground',
    date: '2026-05-01',
    teams: {
      'Team A': {
        short: 'TA',
        color: '#0284C7',
        players: [
          { id: 'a1', name: 'A1', role: 'BAT' },
          { id: 'a2', name: 'A2', role: 'BAT' },
          { id: 'a3', name: 'A3', role: 'BAT' },
          { id: 'a4', name: 'A4', role: 'BOWL' },
          { id: 'a5', name: 'A5', role: 'BOWL' },
        ],
      },
      'Team B': {
        short: 'TB',
        color: '#E11D48',
        players: [
          { id: 'b1', name: 'B1', role: 'BOWL' },
          { id: 'b2', name: 'B2', role: 'BAT' },
          { id: 'b3', name: 'B3', role: 'BAT' },
          { id: 'b4', name: 'B4', role: 'AR' },
          { id: 'b5', name: 'B5', role: 'BOWL' },
          { id: 'b6', name: 'B6', role: 'WK' },
        ],
      },
    },
    inningsOrder: ['Team A', 'Team B'],
    firstInningsScore: '10/2',
    secondInningsScore: '2/1',
    target: 11,
    winner: 'Team A',
    resultText: 'Team A won by 8 runs',
    balls,
  };
}

describe('scoring.ts', () => {
  it('computes runs, boundary bonuses, ducks, wickets, catches, and run-outs accurately', () => {
    const match = makeMockMatch();
    const bd = computePlayerPointsAtBall(match.balls, 5, DEFAULT_SCORING_CONFIG);

    // A1: 4 + 6 = 10 runs (10 pts) + 1 four (1 pt) + 1 six (2 pts) = 13 pts
    expect(bd['A1'].runs).toBe(10);
    expect(bd['A1'].fours).toBe(1);
    expect(bd['A1'].sixes).toBe(1);
    expect(bd['A1'].basePoints).toBe(13);

    // A3: dismissed for 0 -> duck penalty -2
    expect(bd['A3'].isDuck).toBe(true);
    expect(bd['A3'].basePoints).toBe(-2);

    // B1: 2 wickets (1 bowled + 1 caught) = 2*25 + 8 bowled bonus = 58
    expect(bd['B1'].wickets).toBe(2);
    expect(bd['B1'].bowledLbwWickets).toBe(1);
    expect(bd['B1'].basePoints).toBe(58);

    // B2: 1 catch (8) + 1 run (1) = 9, and wide did NOT count as ball faced
    expect(bd['B2'].catches).toBe(1);
    expect(bd['B2'].ballsFaced).toBe(1);
    expect(bd['B2'].basePoints).toBe(9);

    // A2: 1 run out = 10 pts
    expect(bd['A2'].runOuts).toBe(1);
    expect(bd['A2'].basePoints).toBe(10);

    // B3: run out on 0 without facing -> duck penalty -2
    expect(bd['B3'].isDuck).toBe(true);
    expect(bd['B3'].basePoints).toBe(-2);
  });

  it('applies captain 2x and vice-captain 1.5x multipliers properly', () => {
    const match = makeMockMatch();
    const bd = computePlayerPointsAtBall(match.balls, 5);

    expect(getPlayerMultiplier('A1', 'A1', 'B1')).toBe(2);
    expect(getPlayerMultiplier('B1', 'A1', 'B1')).toBe(1.5);
    expect(getPlayerMultiplier('A2', 'A1', 'B1')).toBe(1);

    // A1 (13*2=26) + B1 (58*1.5=87) + A2 (10*1=10) = 123
    const total = computeTeamTotal(['A1', 'B1', 'A2'], 'A1', 'B1', bd);
    expect(total).toBe(123);
  });
});

describe('replay.ts', () => {
  it('computes match state, overs, RRR, leverage, and swings at ball N', () => {
    const match = makeMockMatch();
    const state = getReplayStateAtBall(match, 4);

    expect(state.innings).toBe(2);
    expect(state.runs).toBe(1);
    expect(state.wickets).toBe(0);
    expect(state.legalBalls).toBe(0); // wide wasn't legal
    expect(state.oversDisplay).toBe('0.0');
    expect(state.target).toBe(11);
    expect(state.runsNeeded).toBe(10);
    expect(state.firstInningsSummary).toBe('Team A 10/2');

    const lev = computeLeverageAtBall(match.balls, 3);
    expect(lev).toBeGreaterThan(0);
    expect(lev).toBeLessThanOrEqual(100);

    const swings = getBiggestSwings(match.balls, 2);
    expect(swings.length).toBeGreaterThan(0);

    const impact = getTopPlayersByImpact(match.balls, 5, 3);
    expect(impact.length).toBeGreaterThan(0);
    expect(impact[0].impactScore).toBeGreaterThan(0);
  });
});

describe('scenario.ts', () => {
  const me: LeagueMember = {
    id: 'me',
    name: 'You',
    handle: '@you',
    isUser: true,
    isSimulated: false,
    strategy: 'Your XI',
    avatarColor: '#14B8A6',
    players: ['A1', 'A2', 'A4', 'B2', 'B4'],
    captain: 'B2', // still at crease in inn 2 (2x)
    viceCaptain: 'A4', // bowling in inn 2 (1.5x)
  };

  const rival: LeagueMember = {
    id: 'rahul',
    name: 'Rahul',
    handle: '@rahul',
    isUser: false,
    isSimulated: true,
    strategy: 'Bowler',
    avatarColor: '#0EA5E9',
    players: ['A1', 'B1', 'B3', 'B5', 'A5'],
    captain: 'B1', // 58*2 = 116
    viceCaptain: 'A1', // 13*1.5 = 19.5
  };

  it('whatDoINeed computes exact gap and captain multiplier path', () => {
    const match = makeMockMatch();
    const bd = computePlayerPointsAtBall(match.balls, 4);
    const state = getReplayStateAtBall(match, 4); // Inn 2, B2 at crease, not finished

    const res = whatDoINeed(me, rival, state, match, bd);
    // me at ball 4: A1(13) + A2(0) + A4(0) + B2(8*2=16) = 29
    // rival at ball 4: A1(13*1.5=19.5) + B1(58*2=116) = 135.5
    expect(res.myPoints).toBe(29);
    expect(res.rivalPoints).toBe(135.5);
    expect(res.pointsGap).toBe(106.5);
    expect(res.isAhead).toBe(false);
    expect(res.primaryPath).not.toBeNull();
    // B2 has 2x captain multiplier -> floor(106.5 / 2) + 1 = 54 runs
    const b2RunPath = [res.primaryPath, ...res.alternativePaths].find(
      (p) => p?.player === 'B2' && p.actionType === 'runs',
    );
    expect(b2RunPath?.amount).toBe(54);
    expect(res.headline).toContain('106.5');
    expect(res.overtakeEstimate?.label).toContain('estimate');
  });

  it('pathToFirst returns actionable paths when trailing and lead status when #1', () => {
    const match = makeMockMatch();
    const bd = computePlayerPointsAtBall(match.balls, 4);
    const state = getReplayStateAtBall(match, 4);
    const lb = computeLeaderboard([me, rival], bd);

    const trailingPaths = pathToFirst(me, lb, state, match, bd);
    expect(trailingPaths.length).toBeGreaterThanOrEqual(2);
    expect(trailingPaths.length).toBeLessThanOrEqual(3);

    const leaderPaths = pathToFirst(rival, lb, state, match, bd);
    expect(leaderPaths[0].title).toContain('#1');
  });
});

describe('validate.ts and narrate.ts', () => {
  it('accepts sentences with grounded numbers and rejects hallucinated numbers', () => {
    const facts = { runs: 42, balls: 18, player: 'Virat Kapoor' };

    expect(
      validateSentenceNumbers('Virat Kapoor scored 42 runs off 18 balls.', facts).valid,
    ).toBe(true);

    const bad = validateSentenceNumbers('Virat Kapoor scored 99 runs off 18 balls.', facts);
    expect(bad.valid).toBe(false);
    expect(bad.unexpectedNumbers).toEqual(['99']);

    const fallback = 'Virat Kapoor made 42 runs.';
    expect(validateOrFallback('Virat scored 75 runs!', facts, fallback)).toBe(fallback);
  });

  it('builds grounded Rewind 30 cards across all three levels and a grounded League Recap', () => {
    const match = makeMockMatch();
    const bdMid = computePlayerPointsAtBall(match.balls, 3);
    const bdFinal = computePlayerPointsAtBall(match.balls, 5);
    const state = getReplayStateAtBall(match, 4);

    const m1: LeagueMember = {
      id: 'me',
      name: 'You',
      handle: '@you',
      isUser: true,
      isSimulated: false,
      strategy: 'Balanced',
      avatarColor: '#14B8A6',
      players: ['A1', 'A2', 'A4', 'B2', 'B4'],
      captain: 'A2',
      viceCaptain: 'B2',
    };
    const m2: LeagueMember = {
      id: 'rahul',
      name: 'Rahul',
      handle: '@rahul',
      isUser: false,
      isSimulated: true,
      strategy: 'Bowler',
      avatarColor: '#0EA5E9',
      players: ['A1', 'B1', 'B3', 'B5', 'A5'],
      captain: 'B1',
      viceCaptain: 'A1',
    };

    const lb = computeLeaderboard([m1, m2], bdMid);
    for (const level of ['Newcomer', 'Regular', 'Hardcore'] as const) {
      const cards = buildRewindCards(match, state, lb, level);
      expect(cards).toHaveLength(3);
      for (const card of cards) {
        expect(validateSentenceNumbers(card.body, card.facts).valid).toBe(true);
      }
    }

    const finalLb = computeLeaderboard([m1, m2], bdFinal, bdMid);
    const recap = buildLeagueRecap(match, [m1, m2], finalLb, bdMid, bdFinal);
    expect(validateSentenceNumbers(recap.summaryText, recap.facts).valid).toBe(true);
  });
});
