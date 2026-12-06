import defaultScoringConfig from '../config/scoring.json';
import type { BallEvent, PlayerScoreBreakdown, ScoringConfig } from '../types/match';

export const DEFAULT_SCORING_CONFIG: ScoringConfig = defaultScoringConfig as ScoringConfig;

interface BatterTracker {
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  dismissed: boolean;
}

function emptyBreakdown(player: string): PlayerScoreBreakdown {
  return {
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
}

/**
 * Compute simplified fantasy points per player up to `ballIndex` (inclusive).
 * Pass `ballIndex = -1` for pre-match (0 points for all players).
 * Note: This is a simplified approximation defined in `src/config/scoring.json`,
 * NOT Dream11's official scoring table.
 */
export function computePlayerPointsAtBall(
  balls: BallEvent[],
  ballIndex: number,
  config: ScoringConfig = DEFAULT_SCORING_CONFIG,
): Record<string, PlayerScoreBreakdown> {
  const result: Record<string, PlayerScoreBreakdown> = {};
  const batterStats: Record<string, BatterTracker> = {};

  const ensurePlayer = (name: string): PlayerScoreBreakdown => {
    if (!result[name]) {
      result[name] = emptyBreakdown(name);
    }
    return result[name];
  };

  const ensureBatter = (name: string): BatterTracker => {
    if (!batterStats[name]) {
      batterStats[name] = {
        runs: 0,
        ballsFaced: 0,
        fours: 0,
        sixes: 0,
        dismissed: false,
      };
    }
    return batterStats[name];
  };

  if (ballIndex < 0 || balls.length === 0) {
    return result;
  }

  const end = Math.min(ballIndex, balls.length - 1);

  for (let i = 0; i <= end; i++) {
    const b = balls[i];
    const batter = ensurePlayer(b.batter);
    const bt = ensureBatter(b.batter);
    const bowler = ensurePlayer(b.bowler);

    // Wides do not count as balls faced by batter
    if (b.extraType !== 'wides') {
      bt.ballsFaced += 1;
      batter.ballsFaced += 1;
    }

    if (b.runsBatter > 0) {
      bt.runs += b.runsBatter;
      batter.runs += b.runsBatter;
      if (b.runsBatter === 4) {
        bt.fours += 1;
        batter.fours += 1;
      } else if (b.runsBatter === 6) {
        bt.sixes += 1;
        batter.sixes += 1;
      }
    }

    if (b.wicket) {
      const { kind, playerOut, fielders } = b.wicket;
      const outPlayer = ensurePlayer(playerOut);
      const outTracker = ensureBatter(playerOut);
      outTracker.dismissed = true;

      const normalizedKind = kind.toLowerCase();
      const isRunOut = normalizedKind === 'run out' || normalizedKind === 'run_out';

      if (!isRunOut) {
        bowler.wickets += 1;
        if (normalizedKind === 'bowled' || normalizedKind === 'lbw') {
          bowler.bowledLbwWickets += 1;
        }
      }

      if (normalizedKind === 'caught' && fielders.length > 0) {
        const catcher = ensurePlayer(fielders[0]);
        catcher.catches += 1;
      } else if (normalizedKind === 'stumped' && fielders.length > 0) {
        const keeper = ensurePlayer(fielders[0]);
        keeper.catches += 1; // stumping credited at catch-equivalent in simplified table
      } else if (isRunOut) {
        if (fielders.length > 0) {
          const fielder = ensurePlayer(fielders[0]);
          fielder.runOuts += 1;
        } else {
          bowler.runOuts += 1;
        }
      }

      // Ensure outPlayer is registered even if dismissed on diamond duck
      void outPlayer;
    }
  }

  // Finalize points per player
  for (const [name, p] of Object.entries(result)) {
    const bt = batterStats[name];
    const isDuck = Boolean(bt && bt.dismissed && bt.runs === 0);
    p.isDuck = isDuck;

    p.battingPoints =
      p.runs * config.run +
      p.fours * config.fourBonus +
      p.sixes * config.sixBonus +
      (isDuck ? config.duckPenalty : 0);

    p.bowlingPoints =
      p.wickets * config.wicket + p.bowledLbwWickets * config.bowledLbwBonus;

    p.fieldingPoints = p.catches * config.catch + p.runOuts * config.runOut;

    p.basePoints = p.battingPoints + p.bowlingPoints + p.fieldingPoints;
  }

  return result;
}

export function getPlayerMultiplier(
  playerName: string,
  captain: string,
  viceCaptain: string,
  config: ScoringConfig = DEFAULT_SCORING_CONFIG,
): number {
  if (playerName === captain) return config.captainMultiplier;
  if (playerName === viceCaptain) return config.viceCaptainMultiplier;
  return 1;
}

export function computeTeamTotal(
  players: string[],
  captain: string,
  viceCaptain: string,
  breakdowns: Record<string, PlayerScoreBreakdown>,
  config: ScoringConfig = DEFAULT_SCORING_CONFIG,
): number {
  let total = 0;
  for (const name of players) {
    const base = breakdowns[name]?.basePoints ?? 0;
    const mult = getPlayerMultiplier(name, captain, viceCaptain, config);
    total += base * mult;
  }
  return Math.round(total * 10) / 10;
}
