import React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Flame, Gauge, Zap } from 'lucide-react';
import type { MatchData, ReplayState } from '../types/match';
import { getBiggestSwings, getTopPlayersByImpact } from '../lib/replay';

interface PulseProps {
  match: MatchData;
  state: ReplayState;
  onScrub: (ballIndex: number) => void;
}

export const Pulse: React.FC<PulseProps> = ({ match, state, onScrub }) => {
  const team1 = match.inningsOrder[0];
  const team2 = match.inningsOrder[1];
  const t1Color = match.teams[team1]?.color ?? '#0284C7';
  const t2Color = match.teams[team2]?.color ?? '#E11D48';

  const chartData = React.useMemo(
    () =>
      match.balls.map((b) => ({
        index: b.index,
        label: `Inn ${b.innings} • ${b.overLabel}`,
        t1Pct: Math.round(b.winProbTeam1 * 1000) / 10,
        t2Pct: Math.round((1 - b.winProbTeam1) * 1000) / 10,
        event: b.wicket
          ? `Wicket: ${b.wicket.playerOut}`
          : b.runsBatter >= 4
            ? `${b.runsBatter} by ${b.batter}`
            : `${b.runsTotal} run${b.runsTotal === 1 ? '' : 's'}`,
      })),
    [match],
  );

  const topSwings = React.useMemo(() => getBiggestSwings(match.balls, 5), [match]);
  const topImpactPlayers = React.useMemo(
    () => getTopPlayersByImpact(match.balls, state.ballIndex, 6),
    [match, state.ballIndex],
  );

  const t1ProbPct = Math.round(state.winProbTeam1 * 100);
  const t2ProbPct = 100 - t1ProbPct;

  const pressureColor =
    state.pressureLabel === 'Edge of Seat'
      ? 'text-[var(--danger)]'
      : state.pressureLabel === 'Tense'
        ? 'text-amber-500'
        : state.pressureLabel === 'Simmering'
          ? 'text-[var(--info)]'
          : 'text-[var(--accent)]';

  return (
    <div className="space-y-4">
      {/* Top Row: Win Probability Split + Pressure Meter */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 surface-card rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="font-display text-base font-bold">Win Probability Curve</h2>
              <p className="text-xs text-[var(--text-muted)]">
                5 biggest momentum swings marked in gold — tap any marker or chip to jump
              </p>
            </div>
            <div className="flex items-center gap-3 font-mono-num text-xs font-bold">
              <span style={{ color: t1Color }}>
                {match.teams[team1]?.short ?? team1} {t1ProbPct}%
              </span>
              <span className="text-[var(--text-muted)]">/</span>
              <span style={{ color: t2Color }}>
                {match.teams[team2]?.short ?? team2} {t2ProbPct}%
              </span>
            </div>
          </div>

          {/* Probability Split Bar */}
          <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-[var(--bg-elevated)] mb-4">
            <div
              className="h-full transition-all duration-200"
              style={{ width: `${t1ProbPct}%`, backgroundColor: t1Color }}
            />
            <div
              className="h-full transition-all duration-200"
              style={{ width: `${t2ProbPct}%`, backgroundColor: t2Color }}
            />
          </div>

          {/* Recharts Chart */}
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                onClick={(ev) => {
                  const activeIdx = ev?.activeTooltipIndex;
                  if (typeof activeIdx === 'number' && activeIdx >= 0) {
                    onScrub(activeIdx);
                  }
                }}
              >
                <defs>
                  <linearGradient id="wpFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={t1Color} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={t1Color} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis
                  dataKey="index"
                  tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                  tickFormatter={(v) => `B${v + 1}`}
                  minTickGap={28}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                  formatter={(value: number) => [`${value}%`, `${team1} win prob`]}
                  labelFormatter={(idx) => {
                    const row = chartData[Number(idx)];
                    return row ? `${row.label} • ${row.event}` : `Ball ${idx}`;
                  }}
                />
                <ReferenceLine y={50} stroke="var(--text-muted)" strokeDasharray="4 4" />
                {state.ballIndex >= 0 && (
                  <ReferenceLine
                    x={state.ballIndex}
                    stroke="var(--accent)"
                    strokeWidth={2}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="t1Pct"
                  stroke={t1Color}
                  strokeWidth={2.5}
                  fill="url(#wpFill)"
                  isAnimationActive={false}
                />
                {topSwings.map((sw) => (
                  <ReferenceDot
                    key={sw.ballIndex}
                    x={sw.ballIndex}
                    y={Math.round(sw.winProbTeam1After * 1000) / 10}
                    r={6}
                    fill="#F59E0B"
                    stroke="#FFFFFF"
                    strokeWidth={2}
                    onClick={() => onScrub(sw.ballIndex)}
                    style={{ cursor: 'pointer' }}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* 5 Swing Jump Chips */}
          <div className="mt-3 flex flex-wrap gap-2">
            {topSwings.map((sw, idx) => {
              const isSelected = Math.abs(state.ballIndex - sw.ballIndex) <= 1;
              return (
                <button
                  key={sw.ballIndex}
                  type="button"
                  onClick={() => onScrub(sw.ballIndex)}
                  className={`text-left px-2.5 py-1.5 rounded-xl text-xs border transition-colors ${
                    isSelected
                      ? 'border-amber-500 bg-amber-500/15 font-semibold'
                      : 'border-[var(--border-color)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <span className="font-mono-num font-bold text-amber-500 mr-1.5">
                    #{idx + 1} Ov {sw.overLabel}
                  </span>
                  <span className="text-[var(--text-secondary)]">
                    {sw.headline} ({Math.round(sw.absDelta * 100)}% swing)
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Pressure Meter Card */}
        <div className="lg:col-span-4 surface-card rounded-2xl p-4 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Gauge className="w-4 h-4 text-[var(--accent)]" />
                <h2 className="font-display text-base font-bold">Pressure Meter</h2>
              </div>
              <span className="replay-badge text-[10px] font-bold uppercase px-2 py-0.5 rounded-full">
                REPLAY - not live
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              6-ball rolling win-probability leverage normalized to 0–100.
            </p>
          </div>

          <div className="elevated-card rounded-2xl p-4 text-center space-y-2">
            <div className={`font-display text-2xl font-bold ${pressureColor}`}>
              {state.pressureLabel}
            </div>
            <div className="font-mono-num text-4xl font-bold">{state.leverage}</div>
            <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              Leverage Index / 100
            </div>

            <div className="h-3 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden mt-2">
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{
                  width: `${state.leverage}%`,
                  background:
                    'linear-gradient(90deg, #10b981 0%, #38bdf8 40%, #f59e0b 70%, #e11d48 100%)',
                }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-[var(--text-muted)] font-semibold">
              <span>Calm</span>
              <span>Simmering</span>
              <span>Tense</span>
              <span>Edge of Seat</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="elevated-card rounded-xl p-2.5">
              <div className="text-[var(--text-muted)]">Current RR</div>
              <div className="font-mono-num font-bold text-base mt-0.5">
                {state.currentRunRate.toFixed(2)}
              </div>
            </div>
            <div className="elevated-card rounded-xl p-2.5">
              <div className="text-[var(--text-muted)]">
                {state.innings === 2 ? 'Required RR' : 'Target'}
              </div>
              <div className="font-mono-num font-bold text-base mt-0.5">
                {state.innings === 2 ? state.requiredRunRate.toFixed(2) : '1st Inn'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Top Players by Win-Probability Impact Strip */}
      <section className="surface-card rounded-2xl p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-500" />
            <h2 className="font-display text-base font-bold">Top Players by Impact</h2>
          </div>
          <span className="text-xs text-[var(--text-muted)]">
            Cumulative win-prob % gained (batter + bowler) up to current ball
          </span>
        </div>

        {topImpactPlayers.length === 0 ? (
          <div className="text-xs text-[var(--text-muted)] py-4 text-center">
            Start or scrub the replay forward to see player win-probability impact.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {topImpactPlayers.map((p, idx) => (
              <div
                key={p.player}
                className="elevated-card rounded-xl p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-num text-xs font-bold text-[var(--text-muted)]">
                      #{idx + 1}
                    </span>
                    <span className="font-semibold text-sm truncate">{p.player}</span>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
                    {p.team} • Bat +{p.battingImpact}pp / Bowl +{p.bowlingImpact}pp
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 font-mono-num text-xs font-bold px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] shrink-0">
                  <Flame className="w-3.5 h-3.5" />+{p.impactScore}pp
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
