import React from 'react';
import { Calculator, Target, TrendingUp, X } from 'lucide-react';
import type { LeagueMember } from '../types/match';
import type { WhatDoINeedResult } from '../lib/scenario';

interface WhatDoINeedSheetProps {
  open: boolean;
  rival: LeagueMember | null;
  result: WhatDoINeedResult | null;
  onClose: () => void;
}

export const WhatDoINeedSheet: React.FC<WhatDoINeedSheetProps> = ({
  open,
  rival,
  result,
  onClose,
}) => {
  if (!open || !rival || !result) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="what-need-title"
    >
      <div className="surface-card w-full max-w-lg max-h-[88vh] rounded-t-2xl sm:rounded-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[var(--border-color)]">
          <div>
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-[var(--accent)]" />
              <h2 id="what-need-title" className="font-display text-base font-bold">
                What do I need vs {rival.name}?
              </h2>
              {rival.isSimulated && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-color)]">
                  Simulated friend
                </span>
              )}
            </div>
            <span className="replay-badge inline-block mt-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">
              REPLAY - not live
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scenario sheet"
            className="p-2 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {/* Points Gap Banner */}
          <div className="elevated-card rounded-xl p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs uppercase tracking-wider text-[var(--text-muted)] font-semibold">
                {result.isAhead ? 'Your Lead' : result.isTied ? 'Deadlocked' : 'Points Gap'}
              </div>
              <div className="font-display text-2xl font-bold mt-0.5">
                {result.isAhead ? (
                  <span className="text-[var(--accent)]">+{Math.abs(result.pointsGap)} pts</span>
                ) : result.isTied ? (
                  <span>0 pts</span>
                ) : (
                  <span className="text-[var(--danger)]">-{result.pointsGap} pts</span>
                )}
              </div>
            </div>
            <div className="text-right font-mono-num text-xs space-y-1">
              <div>
                You: <strong className="text-sm">{result.myPoints}</strong> pts
              </div>
              <div className="text-[var(--text-muted)]">
                {rival.name}: <strong className="text-sm text-[var(--text-primary)]">{result.rivalPoints}</strong> pts
              </div>
            </div>
          </div>

          {/* Primary Plain-Language Path */}
          <div className="rounded-xl p-4 border border-[var(--accent)] bg-[var(--accent-soft)]">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] mb-1">
              Direct Path
            </div>
            <p className="text-sm font-semibold leading-snug">{result.headline}</p>
            <p className="text-sm text-[var(--text-secondary)] mt-1.5 leading-relaxed">
              {result.summary}
            </p>
          </div>

          {/* Optional Monte Carlo Overtake Estimate */}
          {result.overtakeEstimate && (
            <div className="elevated-card rounded-xl p-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[var(--info)] shrink-0" />
                <div>
                  <div className="text-xs font-semibold">Overtake chance (Monte Carlo)</div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Phase-sampled ball outcomes • virtual points only
                  </div>
                </div>
              </div>
              <span className="font-mono-num text-xs font-bold px-2.5 py-1 rounded-lg bg-[var(--info-soft)] text-[var(--info)] shrink-0">
                {result.overtakeEstimate.label}
              </span>
            </div>
          )}

          {/* Alternative Paths */}
          {result.alternativePaths.length > 0 && (
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                Other Remaining Routes
              </div>
              <div className="space-y-2">
                {result.alternativePaths.map((alt, i) => (
                  <div
                    key={`${alt.player}-${alt.actionType}-${i}`}
                    className="elevated-card rounded-xl p-3 text-sm leading-snug"
                  >
                    {alt.description}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Active Differential Players */}
          {result.activeDifferentials.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                <Calculator className="w-3.5 h-3.5" />
                Your Active Advantage Players
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {result.activeDifferentials.slice(0, 6).map((d) => (
                  <div
                    key={d.player}
                    className="elevated-card rounded-lg px-3 py-2 flex items-center justify-between text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">
                        {d.player}{' '}
                        {d.isAtCrease && (
                          <span className="text-[var(--accent)] font-bold">• batting</span>
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {[d.canBat && 'To bat', d.canBowl && 'Can bowl'].filter(Boolean).join(' • ')}
                      </div>
                    </div>
                    <span className="font-mono-num font-bold text-[var(--accent)] shrink-0 ml-2">
                      +{d.netMultiplier}x net
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
