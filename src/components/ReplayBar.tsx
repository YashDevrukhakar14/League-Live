import React from 'react';
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react';
import type { MatchData, ReplayState } from '../types/match';

interface ReplayBarProps {
  match: MatchData;
  state: ReplayState;
  isPlaying: boolean;
  speed: 1 | 2 | 4;
  onTogglePlay: () => void;
  onChangeSpeed: (s: 1 | 2 | 4) => void;
  onScrub: (ballIndex: number) => void;
  onReset: () => void;
}

export const ReplayBar: React.FC<ReplayBarProps> = ({
  match,
  state,
  isPlaying,
  speed,
  onTogglePlay,
  onChangeSpeed,
  onScrub,
  onReset,
}) => {
  const totalBalls = match.balls.length;
  const maxIndex = totalBalls - 1;
  const lastBall = state.lastBall;

  let ballSummary = 'Pre-match • Press Play to start ball-by-ball replay';
  if (lastBall) {
    if (lastBall.wicket) {
      ballSummary = `Ov ${lastBall.overLabel} (Inn ${lastBall.innings}): WICKET! ${lastBall.wicket.playerOut} (${lastBall.wicket.kind}) off ${lastBall.bowler}`;
    } else if (lastBall.runsBatter === 6) {
      ballSummary = `Ov ${lastBall.overLabel} (Inn ${lastBall.innings}): SIX! ${lastBall.batter} hits ${lastBall.bowler} for 6`;
    } else if (lastBall.runsBatter === 4) {
      ballSummary = `Ov ${lastBall.overLabel} (Inn ${lastBall.innings}): FOUR! ${lastBall.batter} drives ${lastBall.bowler}`;
    } else {
      ballSummary = `Ov ${lastBall.overLabel} (Inn ${lastBall.innings}): ${lastBall.batter} ${lastBall.runsTotal} run${lastBall.runsTotal === 1 ? '' : 's'} off ${lastBall.bowler}`;
    }
  }

  return (
    <div className="surface-card rounded-2xl p-3 sm:p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause replay' : 'Play replay'}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold text-sm bg-[var(--accent)] text-[var(--accent-contrast)] hover:opacity-95 active:scale-[0.98] transition-transform"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {isPlaying ? 'Pause' : state.isMatchOver ? 'Replay' : 'Play'}
          </button>

          <button
            type="button"
            onClick={() => onScrub(Math.max(-1, state.ballIndex - 1))}
            aria-label="Previous ball"
            disabled={state.ballIndex <= -1}
            className="p-2 rounded-xl border border-[var(--border-color)] hover:bg-[var(--bg-elevated)] disabled:opacity-35"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onScrub(Math.min(maxIndex, state.ballIndex + 1))}
            aria-label="Next ball"
            disabled={state.ballIndex >= maxIndex}
            className="p-2 rounded-xl border border-[var(--border-color)] hover:bg-[var(--bg-elevated)] disabled:opacity-35"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onReset}
            aria-label="Reset replay to start"
            className="p-2 rounded-xl border border-[var(--border-color)] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
            title="Reset replay"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5" role="group" aria-label="Replay speed">
          {([1, 2, 4] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onChangeSpeed(s)}
              className={`font-mono-num px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                speed === s
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)]'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-color)]'
              }`}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <span className="font-mono-num text-[11px] font-semibold text-[var(--text-muted)] shrink-0">
          {Math.max(0, state.ballIndex + 1)}/{totalBalls}
        </span>
        <input
          type="range"
          min={-1}
          max={maxIndex}
          value={state.ballIndex}
          onChange={(e) => onScrub(Number(e.target.value))}
          aria-label="Replay ball scrubber"
          className="replay-scrubber flex-1"
        />
      </div>

      <div className="text-xs font-medium text-[var(--text-secondary)] truncate">
        {ballSummary}
      </div>
    </div>
  );
};
