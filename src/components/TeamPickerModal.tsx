import React from 'react';
import { Award, Check, Shuffle, Sparkles, X } from 'lucide-react';
import type { LeagueMember, MatchData, PlayerInfo } from '../types/match';
import { autoPickUserTeam } from '../lib/league';

interface TeamPickerModalProps {
  open: boolean;
  match: MatchData;
  currentTeam: LeagueMember;
  isLocked: boolean;
  onClose: () => void;
  onSaveTeam: (updated: LeagueMember, lockImmediately?: boolean) => void;
}

export const TeamPickerModal: React.FC<TeamPickerModalProps> = ({
  open,
  match,
  currentTeam,
  isLocked,
  onClose,
  onSaveTeam,
}) => {
  const [selected, setSelected] = React.useState<string[]>(currentTeam.players);
  const [captain, setCaptain] = React.useState<string>(currentTeam.captain);
  const [viceCaptain, setViceCaptain] = React.useState<string>(currentTeam.viceCaptain);
  const [teamFilter, setTeamFilter] = React.useState<'ALL' | string>('ALL');

  React.useEffect(() => {
    if (open) {
      setSelected(currentTeam.players);
      setCaptain(currentTeam.captain);
      setViceCaptain(currentTeam.viceCaptain);
    }
  }, [open, currentTeam]);

  if (!open) return null;

  const teamNames = match.inningsOrder;
  const allPlayers: Array<PlayerInfo & { team: string; teamShort: string; teamColor: string }> = [];
  for (const tName of teamNames) {
    const tInfo = match.teams[tName];
    if (!tInfo) continue;
    for (const p of tInfo.players) {
      allPlayers.push({
        ...p,
        team: tName,
        teamShort: tInfo.short,
        teamColor: tInfo.color,
      });
    }
  }

  const visiblePlayers =
    teamFilter === 'ALL' ? allPlayers : allPlayers.filter((p) => p.team === teamFilter);

  const togglePlayer = (name: string) => {
    if (isLocked) return;
    if (selected.includes(name)) {
      const next = selected.filter((p) => p !== name);
      setSelected(next);
      if (captain === name) setCaptain(next[0] ?? '');
      if (viceCaptain === name) setViceCaptain(next.find((p) => p !== captain) ?? next[1] ?? '');
    } else if (selected.length < 11) {
      const next = [...selected, name];
      setSelected(next);
      if (!captain) setCaptain(name);
      else if (!viceCaptain && name !== captain) setViceCaptain(name);
    }
  };

  const handleAutoPick = () => {
    if (isLocked) return;
    const picked = autoPickUserTeam(match, Math.floor(Math.random() * 10000));
    setSelected(picked.players);
    setCaptain(picked.captain);
    setViceCaptain(picked.viceCaptain);
  };

  const isValid =
    selected.length === 11 &&
    selected.includes(captain) &&
    selected.includes(viceCaptain) &&
    captain !== viceCaptain;

  const handleSave = (lockNow: boolean) => {
    if (!isValid || isLocked) return;
    onSaveTeam(
      {
        ...currentTeam,
        players: selected,
        captain,
        viceCaptain,
      },
      lockNow,
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="team-picker-title"
    >
      <div className="surface-card w-full max-w-2xl max-h-[90vh] rounded-t-2xl sm:rounded-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-color)]">
          <div>
            <div className="flex items-center gap-2">
              <h2 id="team-picker-title" className="font-display text-lg font-bold">
                Pick Your XI
              </h2>
              <span className="replay-badge text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">
                REPLAY - not live
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Choose 11 players from both squads, plus 1 Captain (2x) and 1 Vice-Captain (1.5x). Virtual points only.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close team picker"
            className="p-2 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 py-2.5 bg-[var(--bg-elevated)] border-b border-[var(--border-color)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTeamFilter('ALL')}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                teamFilter === 'ALL'
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-color)]'
              }`}
            >
              All ({allPlayers.length})
            </button>
            {teamNames.map((tName) => {
              const tInfo = match.teams[tName];
              return (
                <button
                  key={tName}
                  type="button"
                  onClick={() => setTeamFilter(tName)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                    teamFilter === tName
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-color)]'
                  }`}
                >
                  {tInfo?.short ?? tName}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono-num text-xs font-bold px-2.5 py-1 rounded-md bg-[var(--bg-surface)] border border-[var(--border-color)]">
              {selected.length}/11 XI
            </span>
            {!isLocked && (
              <button
                type="button"
                onClick={handleAutoPick}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--info-soft)] text-[var(--info)] hover:opacity-90"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Auto-Pick
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
          {visiblePlayers.map((p) => {
            const isPicked = selected.includes(p.name);
            const isC = captain === p.name;
            const isVC = viceCaptain === p.name;

            return (
              <div
                key={p.id}
                className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-colors ${
                  isPicked
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-color)] bg-[var(--bg-surface)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => togglePlayer(p.name)}
                  disabled={isLocked || (!isPicked && selected.length >= 11)}
                  className="flex-1 flex items-center gap-3 text-left disabled:opacity-50"
                >
                  <span
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-bold text-white shrink-0"
                    style={{ backgroundColor: p.teamColor }}
                  >
                    {p.teamShort}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-sm truncate flex items-center gap-1.5">
                      {p.name}
                      {isPicked && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {p.role} • {p.team}
                    </div>
                  </div>
                </button>

                {isPicked && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => {
                        if (viceCaptain === p.name) setViceCaptain(captain);
                        setCaptain(p.name);
                      }}
                      aria-label={`Make ${p.name} Captain`}
                      className={`w-9 h-8 rounded-lg text-xs font-bold border transition-colors ${
                        isC
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-color)]'
                      }`}
                    >
                      C
                    </button>
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => {
                        if (captain === p.name) setCaptain(viceCaptain);
                        setViceCaptain(p.name);
                      }}
                      aria-label={`Make ${p.name} Vice-Captain`}
                      className={`w-9 h-8 rounded-lg text-xs font-bold border transition-colors ${
                        isVC
                          ? 'bg-sky-500 text-white border-sky-400'
                          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-color)]'
                      }`}
                    >
                      VC
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="p-4 border-t border-[var(--border-color)] bg-[var(--bg-surface)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
          <div className="text-xs text-[var(--text-secondary)] flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              C: <strong>{captain || 'Pick C'}</strong> (2x) • VC:{' '}
              <strong>{viceCaptain || 'Pick VC'}</strong> (1.5x)
            </span>
          </div>

          {!isLocked ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!isValid}
                onClick={() => handleSave(false)}
                className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-sm font-semibold border border-[var(--border-color)] hover:bg-[var(--bg-elevated)] disabled:opacity-40"
              >
                Save XI
              </button>
              <button
                type="button"
                disabled={!isValid}
                onClick={() => handleSave(true)}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold bg-[var(--accent)] text-[var(--accent-contrast)] disabled:opacity-40"
              >
                <Sparkles className="w-4 h-4" />
                Lock & Start Replay
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-bold bg-[var(--bg-elevated)]"
            >
              Team Locked for Replay
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
