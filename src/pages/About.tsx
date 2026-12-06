import React from 'react';
import { Database, RotateCcw, Scale, ShieldAlert } from 'lucide-react';
import type { MatchData, ModelMetrics, ScoringConfig } from '../types/match';
import { DEFAULT_SCORING_CONFIG } from '../lib/scoring';

interface AboutProps {
  match: MatchData;
  modelMetrics?: ModelMetrics;
  scoringConfig: ScoringConfig;
  onUpdateScoringConfig: (next: ScoringConfig) => void;
}

const SCORING_ROWS: Array<{ key: keyof Omit<ScoringConfig, 'note'>; label: string }> = [
  { key: 'run', label: 'Per Run' },
  { key: 'fourBonus', label: 'Four Bonus' },
  { key: 'sixBonus', label: 'Six Bonus' },
  { key: 'duckPenalty', label: 'Duck Penalty' },
  { key: 'wicket', label: 'Wicket' },
  { key: 'bowledLbwBonus', label: 'Bowled / LBW Bonus' },
  { key: 'catch', label: 'Catch / Stumping' },
  { key: 'runOut', label: 'Run-Out' },
  { key: 'captainMultiplier', label: 'Captain Multiplier' },
  { key: 'viceCaptainMultiplier', label: 'Vice-Captain Multiplier' },
];

export const About: React.FC<AboutProps> = ({
  match,
  modelMetrics,
  scoringConfig,
  onUpdateScoringConfig,
}) => {
  const handleNumberChange = (key: keyof Omit<ScoringConfig, 'note'>, raw: string) => {
    const val = Number(raw);
    if (!Number.isFinite(val)) return;
    onUpdateScoringConfig({
      ...scoringConfig,
      [key]: val,
    });
  };

  return (
    <div className="space-y-4">
      {/* Safety / Non-Gambling & Replay Statement */}
      <section className="surface-card rounded-2xl p-4 border-l-4 border-l-amber-500">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-bold">
                Virtual Points Only — Replay Companion
              </h2>
              <span className="replay-badge text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">
                REPLAY - not live
              </span>
            </div>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              League Live is a free, offline-first fantasy replay companion. There is{' '}
              <strong>no real money, no payouts, no prizes, no odds, no betting, and no payment UI</strong>{' '}
              anywhere in this app. All 6 other league members are simulated friends with
              deterministic seeded lineups.
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Data Source & Model Metrics */}
        <section className="surface-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[var(--info)]" />
            <h2 className="font-display text-base font-bold">Data Source & Win-Prob Model</h2>
          </div>

          <div className="elevated-card rounded-xl p-3 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Active match:</span>
              <span className="font-semibold">{match.title}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Source:</span>
              <span className="font-mono-num font-bold">{match.source}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Venue:</span>
              <span>{match.venue}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Deliveries:</span>
              <span className="font-mono-num">{match.balls.length}</span>
            </div>
          </div>

          {modelMetrics ? (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--text-secondary)]">
                Cricsheet Win-Probability Model Metrics (trained on {modelMetrics.trainDeliveries.toLocaleString()} deliveries):
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-color)] text-left text-[var(--text-muted)]">
                      <th className="py-1.5 pr-2">Split</th>
                      <th className="py-1.5 pr-2">LogLoss (Base / HGB)</th>
                      <th className="py-1.5">Brier (Base / HGB)</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono-num">
                    {Object.entries(modelMetrics.splits).map(([split, m]) => (
                      <tr key={split} className="border-b border-[var(--border-color)]">
                        <td className="py-1.5 pr-2 font-sans font-semibold">{split}</td>
                        <td className="py-1.5 pr-2">
                          {m.baselineLogLoss} / <strong>{m.hgbLogLoss}</strong>
                        </td>
                        <td className="py-1.5">
                          {m.baselineBrier} / <strong>{m.hgbBrier}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="elevated-card rounded-xl p-3 text-xs text-[var(--text-secondary)] space-y-1">
              <div className="font-semibold">Using zero-setup synthetic sample match</div>
              <p className="text-[var(--text-muted)] leading-relaxed">
                Win probabilities for the bundled sample match use a deterministic T20 run-rate +
                wickets heuristic. To upgrade with real Cricsheet IPL matches and train the
                HistGradientBoostingClassifier, run{' '}
                <code className="font-mono-num px-1 py-0.5 rounded bg-[var(--bg-surface)]">
                  python scripts/prepare_data.py
                </code>
                .
              </p>
            </div>
          )}

          <div className="text-xs text-[var(--text-muted)] space-y-1 pt-2 border-t border-[var(--border-color)]">
            <div className="font-semibold text-[var(--text-secondary)]">Known Limitations</div>
            <ul className="list-disc pl-4 space-y-1">
              <li>Win probability uses match-state features only (does not model individual batter/bowler skill ratings).</li>
              <li>&ldquo;What do I need?&rdquo; assumes other players hold steady while computing exact differential paths.</li>
              <li>Monte Carlo overtake chance is an empirical phase-sampled estimate, not a guarantee.</li>
            </ul>
          </div>
        </section>

        {/* Configurable Simplified Scoring Table */}
        <section className="surface-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-[var(--accent)]" />
              <h2 className="font-display text-base font-bold">Simplified Scoring Table</h2>
            </div>
            <button
              type="button"
              onClick={() => onUpdateScoringConfig(DEFAULT_SCORING_CONFIG)}
              className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg border border-[var(--border-color)] hover:bg-[var(--bg-elevated)]"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Defaults
            </button>
          </div>

          <p className="text-xs text-[var(--text-muted)]">
            {scoringConfig.note} Adjust any weight below to immediately recalculate the replay leaderboard.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {SCORING_ROWS.map((row) => (
              <label
                key={row.key}
                className="elevated-card rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <span className="font-medium text-[var(--text-secondary)]">{row.label}</span>
                <input
                  type="number"
                  step={row.key.includes('Multiplier') ? '0.5' : '1'}
                  value={scoringConfig[row.key]}
                  onChange={(e) => handleNumberChange(row.key, e.target.value)}
                  className="font-mono-num w-20 text-right px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] font-bold"
                />
              </label>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
