import type {
  LeaderboardEntry,
  LeagueMember,
  MatchData,
  PlayerScoreBreakdown,
  ReplayState,
  RewindLevel,
} from '../types/match';
import { getBiggestSwings, type SwingMoment } from './replay';
import { computeTeamTotal } from './scoring';
import { validateOrFallback } from './validate';

export interface RewindCard {
  id: 'how-we-got-here' | 'right-now' | 'watch-next';
  title: string;
  subtitle: string;
  body: string;
  bullets: string[];
  facts: Record<string, unknown>;
}

export interface ChatBanterItem {
  id: string;
  ballIndex: number;
  overLabel: string;
  senderName: string;
  senderHandle: string;
  avatarColor: string;
  eventTag: 'Overtake' | 'Captain Wicket' | 'Big Six' | 'Innings Turn';
  text: string;
}

export interface LeagueRecap {
  champion: { name: string; points: number; isUser: boolean };
  biggestMover: { name: string; climb: number; fromRank: number; toRank: number };
  luckiestCaptain: { memberName: string; captain: string; captainPoints: number };
  bestDifferential: { player: string; basePoints: number; owners: string[] };
  summaryText: string;
  facts: Record<string, unknown>;
}

export function buildRewindCards(
  match: MatchData,
  state: ReplayState,
  leaderboard: LeaderboardEntry[],
  level: RewindLevel,
): RewindCard[] {
  const team1 = match.inningsOrder[0];
  const team2 = match.inningsOrder[1];
  const t1ProbPct = Math.round(state.winProbTeam1 * 100);
  const t2ProbPct = 100 - t1ProbPct;
  const userEntry = leaderboard.find((e) => e.member.isUser);
  const leader = leaderboard[0];
  const swings: SwingMoment[] = getBiggestSwings(match.balls, 3, state.ballIndex);

  // Card 1: How we got here
  const howFacts = {
    ballIndex: state.ballIndex,
    innings: state.innings,
    oversDisplay: state.oversDisplay,
    swingsCount: swings.length,
    team1,
    team2,
    swings: swings.map((s) => ({
      over: s.overLabel,
      headline: s.headline,
      deltaPct: Math.round(s.absDelta * 100),
      team1Pct: Math.round(s.winProbTeam1After * 100),
    })),
  };

  let howBody = '';
  const howBullets: string[] = [];

  if (state.ballIndex < 0) {
    howBody =
      level === 'Newcomer'
        ? `The replay has not started yet. Press Play to watch ${team1} and ${team2} ball by ball.`
        : level === 'Regular'
          ? `Pre-match at ${match.venue}. ${team1} and ${team2} start even at ${t1ProbPct}%-${t2ProbPct}%.`
          : `Ball 0 baseline: ${team1} win prob ${t1ProbPct}% | ${team2} ${t2ProbPct}%.`;
  } else if (swings.length === 0) {
    howBody = `Early overs in Innings ${state.innings} (${state.oversDisplay} ov) — no major win-probability swings yet.`;
  } else {
    const top = swings[swings.length - 1];
    const topDelta = Math.round(top.absDelta * 100);
    if (level === 'Newcomer') {
      howBody = `So far, ${swings.length} big moments shifted who is favoured to win. The biggest swing came at over ${top.overLabel} (${top.headline}), moving the win chance by ${topDelta} percentage points.`;
    } else if (level === 'Regular') {
      howBody = `Through ${state.oversDisplay} overs in Innings ${state.innings}, ${swings.length} key turns shaped the game—led by ${top.headline} at ${top.overLabel} (${topDelta}% swing).`;
    } else {
      howBody = `Top ${swings.length} WPA swings up to ${state.oversDisplay} ov: peak delta ${topDelta}pp at ${top.overLabel} (${top.headline}).`;
    }
    for (const s of swings) {
      const d = Math.round(s.absDelta * 100);
      const wpAfter = Math.round(s.winProbTeam1After * 100);
      howBullets.push(
        `Ov ${s.overLabel} (Inn ${s.innings}): ${s.headline} (${d}% swing → ${team1} ${wpAfter}%)`,
      );
    }
  }

  // Card 2: Right now
  const myRank = userEntry?.rank ?? 1;
  const gap = userEntry?.pointsBehindLeader ?? 0;
  const myPts = userEntry?.totalPoints ?? 0;
  const leaderPts = leader?.totalPoints ?? 0;

  const nowFacts = {
    innings: state.innings,
    battingTeam: state.battingTeam,
    bowlingTeam: state.bowlingTeam,
    runs: state.runs,
    wickets: state.wickets,
    oversDisplay: state.oversDisplay,
    target: state.target,
    runsNeeded: state.runsNeeded,
    ballsLeft: state.ballsLeft,
    crr: state.currentRunRate,
    rrr: state.requiredRunRate,
    t1ProbPct,
    t2ProbPct,
    leverage: state.leverage,
    maxLeverage: 100,
    pressureLabel: state.pressureLabel,
    myRank,
    myPts,
    gap,
    leaderName: leader?.member.name ?? 'Leader',
    leaderPts,
  };

  let nowBody = '';
  const nowBullets: string[] = [];

  if (state.isMatchOver) {
    nowBody = `${match.resultText}. You finished #${myRank} with ${myPts} pts${gap > 0 ? ` (${gap} pts behind ${leader?.member.name})` : ' (League Champion)'}.`;
  } else if (state.innings === 1) {
    if (level === 'Newcomer') {
      nowBody = `${state.battingTeam} have scored ${state.runs} runs for ${state.wickets} wickets in ${state.oversDisplay} overs. Win odds sit at ${team1} ${t1ProbPct}% vs ${team2} ${t2ProbPct}%, and you are #${myRank} in the league.`;
    } else if (level === 'Regular') {
      nowBody = `${state.battingTeam} are ${state.runs}/${state.wickets} (${state.oversDisplay} ov, CRR ${state.currentRunRate}). Pressure is ${state.pressureLabel} (${state.leverage}/100). You sit #${myRank} with ${myPts} pts${gap > 0 ? `, ${gap} behind ${leader?.member.name}` : ''}.`;
    } else {
      nowBody = `Inn 1 | ${state.runs}/${state.wickets} @ ${state.currentRunRate} RPO (${state.oversDisplay} ov) | Win%: ${team1} ${t1ProbPct}% / ${team2} ${t2ProbPct}% | Leverage ${state.leverage}/100 | Fantasy #${myRank} (${myPts} pts, -${gap}).`;
    }
  } else {
    if (level === 'Newcomer') {
      nowBody = `${state.battingTeam} need ${state.runsNeeded} more runs from ${state.ballsLeft} balls to win (score: ${state.runs}/${state.wickets}). The pressure meter is "${state.pressureLabel}". You are #${myRank} with ${myPts} pts.`;
    } else if (level === 'Regular') {
      nowBody = `Chase: ${state.battingTeam} ${state.runs}/${state.wickets} (${state.oversDisplay} ov), needing ${state.runsNeeded} off ${state.ballsLeft} balls (RRR ${state.requiredRunRate}). ${team2} win prob ${t2ProbPct}%. You are #${myRank} (${myPts} pts, ${gap} behind ${leader?.member.name}).`;
    } else {
      nowBody = `Inn 2 | ${state.runs}/${state.wickets} | Need ${state.runsNeeded}/${state.ballsLeft}b | CRR ${state.currentRunRate} vs RRR ${state.requiredRunRate} | ${team2} ${t2ProbPct}% | Lev ${state.leverage}/100 | Rank #${myRank} (-${gap} pts).`;
    }
  }

  nowBullets.push(`Match win prob: ${team1} ${t1ProbPct}% • ${team2} ${t2ProbPct}%`);
  nowBullets.push(`Pressure index: ${state.leverage}/100 (${state.pressureLabel})`);
  nowBullets.push(
    gap === 0
      ? `Fantasy rank: #${myRank} (${myPts} pts — leading the league)`
      : `Fantasy rank: #${myRank} (${myPts} pts, ${gap} pts behind ${leader?.member.name})`,
  );

  // Card 3: Watch next
  const lastBall = state.lastBall;
  const striker = lastBall?.batter ?? match.teams[team1]?.players[0]?.name ?? 'Openers';
  const nonStriker = lastBall?.nonStriker ?? match.teams[team1]?.players[1]?.name ?? '';
  const bowler = lastBall?.bowler ?? match.teams[team2]?.players[0]?.name ?? 'Opening bowler';

  const nextFacts = {
    innings: state.innings,
    striker,
    nonStriker,
    bowler,
    ballsLeft: state.ballsLeft,
    runsNeeded: state.runsNeeded,
    gap,
    myCaptain: userEntry?.member.captain ?? '',
    leaderName: leader?.member.name ?? 'Leader',
    isMatchOver: state.isMatchOver,
    firstRank: 1,
    captainMultiplier: 2,
    runPoint: 1,
    fourRuns: 4,
    sixRuns: 6,
    wicketPoints: 25,
  };

  let nextBody = '';
  const nextBullets: string[] = [];

  if (state.isMatchOver) {
    nextBody = `Final whistle! Open the League Recap card to see the biggest mover, luckiest captain, and best differential.`;
    nextBullets.push(`Switch matches in the header to replay another game.`);
  } else {
    if (level === 'Newcomer') {
      nextBody = `Keep an eye on ${striker} facing ${bowler}. Every run is 1 fantasy point (plus bonus points for 4s and 6s), and a wicket is worth 25 points for the bowler.`;
    } else if (level === 'Regular') {
      nextBody = `${striker} (with ${nonStriker}) faces ${bowler}. ${state.innings === 2 ? `${state.ballsLeft} balls left for ${state.runsNeeded} runs.` : `${state.ballsLeft} balls left in Innings 1.`}${userEntry ? ` Your Captain is ${userEntry.member.captain} (2x).` : ''}`;
    } else {
      nextBody = `Crease matchup: ${striker} vs ${bowler} (${state.ballsLeft}b remaining). ${gap > 0 ? `Need +${gap} pts to catch ${leader?.member.name};` : 'Defending #1;'} Captain ${userEntry?.member.captain ?? ''} carries 2x leverage.`;
    }
    nextBullets.push(`At the crease: ${striker}${nonStriker ? ` & ${nonStriker}` : ''}`);
    nextBullets.push(`Current bowler: ${bowler}`);
    if (userEntry) {
      nextBullets.push(`Your 2x Captain: ${userEntry.member.captain}`);
    }
  }

  return [
    {
      id: 'how-we-got-here',
      title: 'How we got here',
      subtitle: swings.length > 0 ? `${swings.length} key swings` : 'Opening phase',
      body: validateOrFallback(howBody, howFacts, howBody),
      bullets: howBullets,
      facts: howFacts,
    },
    {
      id: 'right-now',
      title: 'Right now',
      subtitle: `${state.pressureLabel} • ${state.leverage}/100`,
      body: validateOrFallback(nowBody, nowFacts, nowBody),
      bullets: nowBullets,
      facts: nowFacts,
    },
    {
      id: 'watch-next',
      title: 'Watch next',
      subtitle: state.isMatchOver ? 'Match complete' : `${state.ballsLeft} balls left`,
      body: validateOrFallback(nextBody, nextFacts, nextBody),
      bullets: nextBullets,
      facts: nextFacts,
    },
  ];
}

/**
 * Deterministically derive playful simulated friend chat banter from match events
 * up to `upToBallIndex`. Never personal or offensive.
 */
export function buildSimulatedBanter(
  match: MatchData,
  members: LeagueMember[],
  upToBallIndex: number,
  computeBreakdownsAt: (idx: number) => Record<string, PlayerScoreBreakdown>,
): ChatBanterItem[] {
  if (upToBallIndex < 0 || match.balls.length === 0) return [];
  const friends = members.filter((m) => m.isSimulated);
  if (friends.length === 0) return [];

  const end = Math.min(upToBallIndex, match.balls.length - 1);
  const items: ChatBanterItem[] = [];
  let lastLeaderId: string | null = null;
  let lastOvertakeBall = -99;
  let lastSixBall = -99;

  for (let i = 0; i <= end; i++) {
    const b = match.balls[i];

    // Check innings turn
    if (i > 0 && b.innings === 2 && match.balls[i - 1].innings === 1) {
      const f = friends[0];
      const facts = { target: match.target, innings: 2 };
      const tmpl = `Innings break! Target is ${match.target}. Second-half chase captains are about to decide this league.`;
      items.push({
        id: `banter-inn-${i}`,
        ballIndex: i,
        overLabel: b.overLabel,
        senderName: f.name,
        senderHandle: f.handle,
        avatarColor: f.avatarColor,
        eventTag: 'Innings Turn',
        text: validateOrFallback(tmpl, facts, tmpl),
      });
    }

    // Check wicket of someone's captain
    if (b.wicket) {
      const victimFriend = friends.find((f) => f.captain === b.wicket?.playerOut);
      const luckyFriend = friends.find((f) => f.captain === b.bowler);
      if (victimFriend) {
        const facts = {
          playerOut: b.wicket.playerOut,
          over: b.overLabel,
          bowler: b.bowler,
        };
        const tmpl = `Ouch — my captain ${b.wicket.playerOut} departs at ${b.overLabel} off ${b.bowler}. That hurts my 2x slot!`;
        items.push({
          id: `banter-cwkt-${i}`,
          ballIndex: i,
          overLabel: b.overLabel,
          senderName: victimFriend.name,
          senderHandle: victimFriend.handle,
          avatarColor: victimFriend.avatarColor,
          eventTag: 'Captain Wicket',
          text: validateOrFallback(tmpl, facts, tmpl),
        });
      } else if (luckyFriend) {
        const facts = { bowler: b.bowler, playerOut: b.wicket.playerOut, pts: 50 };
        const tmpl = `Captain ${b.bowler} strikes! Removing ${b.wicket.playerOut} adds 50 pts with the 2x boost.`;
        items.push({
          id: `banter-bwkt-${i}`,
          ballIndex: i,
          overLabel: b.overLabel,
          senderName: luckyFriend.name,
          senderHandle: luckyFriend.handle,
          avatarColor: luckyFriend.avatarColor,
          eventTag: 'Captain Wicket',
          text: validateOrFallback(tmpl, facts, tmpl),
        });
      }
    }

    // Big six reaction (spaced at least 18 balls apart so chat stays readable)
    if (b.runsBatter === 6 && i - lastSixBall >= 18) {
      const owner = friends.find((f) => f.players.includes(b.batter));
      if (owner) {
        lastSixBall = i;
        const mult = owner.captain === b.batter ? 2 : owner.viceCaptain === b.batter ? 1.5 : 1;
        const gained = Math.round(8 * mult);
        const facts = { batter: b.batter, over: b.overLabel, gained };
        const tmpl = `Boom! ${b.batter} launches one over the ropes at ${b.overLabel} — +${gained} fantasy pts right there.`;
        items.push({
          id: `banter-six-${i}`,
          ballIndex: i,
          overLabel: b.overLabel,
          senderName: owner.name,
          senderHandle: owner.handle,
          avatarColor: owner.avatarColor,
          eventTag: 'Big Six',
          text: validateOrFallback(tmpl, facts, tmpl),
        });
      }
    }

    // Leader overtake check every 6 balls or on wickets
    if (i % 6 === 5 || b.wicket) {
      const bd = computeBreakdownsAt(i);
      let topMember = members[0];
      let topScore = -Infinity;
      for (const m of members) {
        const s = computeTeamTotal(m.players, m.captain, m.viceCaptain, bd);
        if (s > topScore) {
          topScore = s;
          topMember = m;
        }
      }
      if (lastLeaderId && topMember.id !== lastLeaderId && i - lastOvertakeBall >= 12) {
        lastOvertakeBall = i;
        const speaker = topMember.isSimulated ? topMember : friends[(i + 1) % friends.length];
        const facts = { leader: topMember.name, pts: topScore, over: b.overLabel };
        const tmpl = topMember.isUser
          ? `Look out everyone — You just moved into #1 at ${topScore} pts at ${b.overLabel}!`
          : `New #1 on the board: ${topMember.name} takes top spot with ${topScore} pts at ${b.overLabel}.`;
        items.push({
          id: `banter-lead-${i}`,
          ballIndex: i,
          overLabel: b.overLabel,
          senderName: speaker.name,
          senderHandle: speaker.handle,
          avatarColor: speaker.avatarColor,
          eventTag: 'Overtake',
          text: validateOrFallback(tmpl, facts, tmpl),
        });
      }
      lastLeaderId = topMember.id;
    }
  }

  return items.slice(-24).reverse();
}

export function buildLeagueRecap(
  match: MatchData,
  members: LeagueMember[],
  finalLeaderboard: LeaderboardEntry[],
  midBreakdowns: Record<string, PlayerScoreBreakdown>,
  finalBreakdowns: Record<string, PlayerScoreBreakdown>,
): LeagueRecap {
  const championEntry = finalLeaderboard[0];
  const champion = {
    name: championEntry.member.name,
    points: championEntry.totalPoints,
    isUser: championEntry.member.isUser,
  };

  // Midpoint ranks (end of innings 1)
  const midScored = members
    .map((m) => ({
      id: m.id,
      pts: computeTeamTotal(m.players, m.captain, m.viceCaptain, midBreakdowns),
    }))
    .sort((a, b) => b.pts - a.pts || a.id.localeCompare(b.id));
  const midRankMap: Record<string, number> = {};
  midScored.forEach((item, idx) => {
    midRankMap[item.id] = idx + 1;
  });

  let biggestMover = {
    name: championEntry.member.name,
    climb: 0,
    fromRank: midRankMap[championEntry.member.id] ?? championEntry.rank,
    toRank: championEntry.rank,
  };
  for (const entry of finalLeaderboard) {
    const fromRank = midRankMap[entry.member.id] ?? entry.rank;
    const climb = fromRank - entry.rank;
    if (climb > biggestMover.climb) {
      biggestMover = {
        name: entry.member.name,
        climb,
        fromRank,
        toRank: entry.rank,
      };
    }
  }

  // Luckiest captain
  let luckiestCaptain = {
    memberName: championEntry.member.name,
    captain: championEntry.member.captain,
    captainPoints: 0,
  };
  for (const entry of finalLeaderboard) {
    const capContrib = entry.playerContributions.find((c) => c.roleTag === 'C');
    const pts = capContrib?.effectivePoints ?? 0;
    if (pts > luckiestCaptain.captainPoints) {
      luckiestCaptain = {
        memberName: entry.member.name,
        captain: entry.member.captain,
        captainPoints: pts,
      };
    }
  }

  // Best differential (owned by <= 2 members, highest base points)
  const ownership: Record<string, string[]> = {};
  for (const m of members) {
    for (const p of m.players) {
      if (!ownership[p]) ownership[p] = [];
      ownership[p].push(m.name);
    }
  }
  let bestDifferential = {
    player: 'None',
    basePoints: 0,
    owners: [] as string[],
  };
  for (const [player, bd] of Object.entries(finalBreakdowns)) {
    const owners = ownership[player] ?? [];
    if (owners.length >= 1 && owners.length <= 2 && bd.basePoints > bestDifferential.basePoints) {
      bestDifferential = {
        player,
        basePoints: bd.basePoints,
        owners,
      };
    }
  }
  // Fallback if all top scorers had >2 owners
  if (bestDifferential.player === 'None') {
    const topBd = Object.values(finalBreakdowns).sort((a, b) => b.basePoints - a.basePoints)[0];
    if (topBd) {
      bestDifferential = {
        player: topBd.player,
        basePoints: topBd.basePoints,
        owners: ownership[topBd.player] ?? [],
      };
    }
  }

  const facts = {
    innings2: 2,
    championName: champion.name,
    championPoints: champion.points,
    moverName: biggestMover.name,
    moverClimb: biggestMover.climb,
    moverFrom: biggestMover.fromRank,
    moverTo: biggestMover.toRank,
    capMember: luckiestCaptain.memberName,
    capPlayer: luckiestCaptain.captain,
    capPoints: luckiestCaptain.captainPoints,
    diffPlayer: bestDifferential.player,
    diffPoints: bestDifferential.basePoints,
    resultText: match.resultText,
  };

  const moverLine =
    biggestMover.climb > 0
      ? `${biggestMover.name} made the biggest 2nd-innings surge (+${biggestMover.climb} spots, #${biggestMover.fromRank} to #${biggestMover.toRank}).`
      : `Standings held firm through the 2nd innings.`;

  const rawSummary = `${champion.name} won the league with ${champion.points} pts as ${match.resultText}. ${moverLine} ${luckiestCaptain.memberName}'s captain ${luckiestCaptain.captain} hauled ${luckiestCaptain.captainPoints} pts, while ${bestDifferential.player} (${bestDifferential.basePoints} base pts) was the standout differential.`;

  return {
    champion,
    biggestMover,
    luckiestCaptain,
    bestDifferential,
    summaryText: validateOrFallback(rawSummary, facts, rawSummary),
    facts,
  };
}

/**
 * Optional AI rewrite helper: calls local `/api/ai/rewrite` endpoint if running
 * with ANTHROPIC_API_KEY configured, then validates every number against `facts`
 * via `validateOrFallback` so hallucinated numbers are always rejected.
 */
export async function tryOptionalAIRewrite(
  templateText: string,
  facts: Record<string, unknown>,
  level: RewindLevel,
  signal?: AbortSignal,
): Promise<string> {
  try {
    const res = await fetch('/api/ai/rewrite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ templateText, facts, level }),
      signal,
    });
    if (!res.ok) return templateText;
    const data = (await res.json()) as { rewritten?: string; available?: boolean };
    if (!data.available || !data.rewritten) return templateText;
    return validateOrFallback(data.rewritten, facts, templateText);
  } catch {
    return templateText;
  }
}
