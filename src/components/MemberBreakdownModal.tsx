import React from 'react';
import { X } from 'lucide-react';
import type { LeaderboardEntry } from '../types/match';

interface MemberBreakdownModalProps {
  open: boolean;
  entry: LeaderboardEntry | null;
  onClose: () => void;
}

export const MemberBreakdownModal: React.FC<MemberBreakdownModalProps> = ({
  open,
  entry,
  onClose,
}) => {
  if (!open || !entry) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="breakdown-title"
    >
      <div className="surface-card w-full max-w-xl max-h-[88vh] rounded-t-2xl sm:rounded-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[var(--border-color)]">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white"
                style={{ backgroundColor: entry.member.avatarColor }}
              >
                {entry.member.name.slice(0, 2).toUpperCase()}
              </span>
              <h2 id="breakdown-title" className="font-display text-base font-bold">
                {entry.member.name} — {entry.totalPoints} pts
              </h2>
              {entry.member.isSimulated && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-color)]">
                  Simulated
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              How these points were calculated (simplified replay scoring table).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close points breakdown"
            className="p-2 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 overflow-y-auto space-y-2">
          {entry.playerContributions.map((c) => {
            const b = c.breakdown;
            const details: string[] = [];
            if (b.runs > 0 || b.ballsFaced > 0) {
              details.push(`${b.runs}(${b.ballsFaced}) • ${b.fours}×4, ${b.sixes}×6`);
            }
            if (b.isDuck) details.push('Duck (-2)');
            if (b.wickets > 0) {
              details.push(
                `${b.wickets} wkt${b.wickets > 1 ? 's' : ''}${b.bowledLbwWickets > 0 ? ` (${b.bowledLbwWickets} b/lbw)` : ''}`,
              );
            }
            if (b.catches > 0) details.push(`${b.catches} ct/st`);
            if (b.runOuts > 0) details.push(`${b.runOuts} RO`);

            return (
              <div
                key={c.player}
                className="elevated-card rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-semibold">
                    <span className="truncate">{c.player}</span>
                    {c.roleTag === 'C' && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500 text-slate-950">
                        C • 2x
                      </span>
                    )}
                    {c.roleTag === 'VC' && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-500 text-white">
                        VC • 1.5x
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] mt-0.5">
                    {details.length > 0 ? details.join(' | ') : 'No scoring events yet'}
                  </div>
                </div>
                <div className="text-right shrink-0 font-mono-num">
                  <div className="text-sm font-bold text-[var(--accent)]">
                    {c.effectivePoints} pts
                  </div>
                  {c.multiplier > 1 && (
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {c.basePoints} × {c.multiplier}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
