import React from 'react';
import { Clock, Eye, History, Sparkles } from 'lucide-react';
import type {
  LeaderboardEntry,
  MatchData,
  ReplayState,
  RewindLevel,
} from '../types/match';
import { buildRewindCards, tryOptionalAIRewrite } from '../lib/narrate';

interface RewindProps {
  match: MatchData;
  state: ReplayState;
  leaderboard: LeaderboardEntry[];
  level: RewindLevel;
  onChangeLevel: (lvl: RewindLevel) => void;
}

const LEVELS: Array<{ value: RewindLevel; desc: string }> = [
  { value: 'Newcomer', desc: 'Plain English, zero jargon' },
  { value: 'Regular', desc: 'Classic IPL fan pace' },
  { value: 'Hardcore', desc: 'Tactical telemetry & WPA' },
];

export const Rewind: React.FC<RewindProps> = ({
  match,
  state,
  leaderboard,
  level,
  onChangeLevel,
}) => {
  const cards = React.useMemo(
    () => buildRewindCards(match, state, leaderboard, level),
    [match, state, leaderboard, level],
  );

  const [aiRewrites, setAiRewrites] = React.useState<Record<string, string>>({});
  const [aiBusy, setAiBusy] = React.useState(false);
  const [aiStatusNote, setAiStatusNote] = React.useState<string | null>(null);

  React.useEffect(() => {
    setAiRewrites({});
    setAiStatusNote(null);
  }, [state.ballIndex, level, match.id]);

  const handleOptionalAIPolish = async () => {
    setAiBusy(true);
    setAiStatusNote(null);
    const next: Record<string, string> = {};
    let anyChanged = false;

    for (const c of cards) {
      const rewritten = await tryOptionalAIRewrite(c.body, c.facts, level);
      next[c.id] = rewritten;
      if (rewritten !== c.body) anyChanged = true;
    }

    setAiRewrites(next);
    setAiStatusNote(
      anyChanged
        ? 'Optional AI rewrite applied (all numbers verified via validate.ts).'
        : 'Using grounded templates (optional AI server/ANTHROPIC_API_KEY not active).',
    );
    setAiBusy(false);
  };

  const icons = {
    'how-we-got-here': <History className="w-4 h-4 text-amber-500" />,
    'right-now': <Clock className="w-4 h-4 text-[var(--accent)]" />,
    'watch-next': <Eye className="w-4 h-4 text-[var(--info)]" />,
  };

  return (
    <div className="space-y-4">
      {/* Header & Level Selector */}
      <section className="surface-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-lg font-bold">Rewind 30 — Catch-up Cards</h2>
            <span className="replay-badge text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">
              REPLAY - not live
            </span>
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            30-second catch-up synced to ball {Math.max(0, state.ballIndex + 1)}. Every number comes strictly from match facts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 select-none">
          <div
            className="inline-flex p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-color)]"
            role="tablist"
            aria-label="Rewind detail level"
          >
            {LEVELS.map((lvl) => (
              <button
                key={lvl.value}
                type="button"
                role="tab"
                aria-selected={level === lvl.value}
                onClick={() => onChangeLevel(lvl.value)}
                title={lvl.desc}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  level === lvl.value
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {lvl.value}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleOptionalAIPolish}
            disabled={aiBusy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-[var(--border-color)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] disabled:opacity-50"
            title="Optional: calls local AI rewrite endpoint if running with ANTHROPIC_API_KEY"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--info)]" />
            {aiBusy ? 'Polishing...' : 'AI Polish (Optional)'}
          </button>
        </div>
      </section>

      {aiStatusNote && (
        <div className="elevated-card rounded-xl px-3.5 py-2 text-xs text-[var(--text-secondary)]">
          {aiStatusNote}
        </div>
      )}

      {/* Three Catch-Up Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {cards.map((card) => {
          const bodyText = aiRewrites[card.id] ?? card.body;
          return (
            <article
              key={card.id}
              className="surface-card rounded-2xl p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    {icons[card.id]}
                    <h3 className="font-display text-base font-bold">{card.title}</h3>
                  </div>
                  <span className="font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                    {card.subtitle}
                  </span>
                </div>

                <p className="text-sm leading-relaxed text-[var(--text-primary)]">
                  {bodyText}
                </p>

                {card.bullets.length > 0 && (
                  <ul className="mt-3 space-y-1.5 border-t border-[var(--border-color)] pt-3">
                    {card.bullets.map((b, i) => (
                      <li
                        key={i}
                        className="text-xs text-[var(--text-secondary)] flex items-start gap-2"
                      >
                        <span className="text-[var(--accent)] font-bold">•</span>
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] font-semibold pt-2 border-t border-[var(--border-color)]">
                Level: {level} • Fact-validated
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
