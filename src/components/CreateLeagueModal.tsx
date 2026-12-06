import React from 'react';
import { Plus, Trophy, UserPlus, X } from 'lucide-react';
import type {
  CustomLeague,
  MatchIndexEntry,
  PublicDirectoryUser,
  UserAccount,
} from '../types/match';
import { createCustomLeague } from '../lib/storeClient';

interface CreateLeagueModalProps {
  open: boolean;
  currentUser: UserAccount;
  matches: MatchIndexEntry[];
  activeMatchId: string;
  directoryUsers: PublicDirectoryUser[];
  onClose: () => void;
  onCreated: (league: CustomLeague) => void;
}

export const CreateLeagueModal: React.FC<CreateLeagueModalProps> = ({
  open,
  currentUser,
  matches,
  activeMatchId,
  directoryUsers,
  onClose,
  onCreated,
}) => {
  const [name, setName] = React.useState('');
  const [matchId, setMatchId] = React.useState(activeMatchId);
  const [includeSimulated, setIncludeSimulated] = React.useState(false);
  const [inviteInput, setInviteInput] = React.useState('');
  const [inviteList, setInviteList] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setMatchId(activeMatchId);
      setError(null);
    }
  }, [open, activeMatchId]);

  if (!open) return null;

  const otherUsers = directoryUsers.filter((u) => u.id !== currentUser.id);

  const addInviteUsername = (raw: string) => {
    const clean = raw.trim().toLowerCase().replace(/^@+/, '');
    if (!clean || clean === currentUser.username) return;
    const exists = otherUsers.find((u) => u.username === clean);
    if (!exists) {
      setError(`No registered user @${clean} yet. They can sign up first!`);
      return;
    }
    if (!inviteList.includes(clean)) {
      setInviteList((prev) => [...prev, clean]);
    }
    setInviteInput('');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const { league } = await createCustomLeague({
        name,
        matchId,
        ownerUserId: currentUser.id,
        includeSimulatedFriends: includeSimulated,
        inviteUsernames: inviteList,
      });
      setName('');
      setInviteList([]);
      setInviteInput('');
      onCreated(league);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create league.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-league-title"
    >
      <div className="surface-card w-full max-w-lg rounded-t-2xl sm:rounded-2xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-[var(--border-color)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[var(--accent)]" />
            <h2 id="create-league-title" className="font-display text-base font-bold">
              Create Private Replay League
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create league"
            className="p-2 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              League Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={40}
              placeholder="e.g. Hostel IPL Squad"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl text-sm bg-[var(--bg-elevated)] border border-[var(--border-color)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Match Replay
            </label>
            <select
              value={matchId}
              onChange={(e) => setMatchId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl text-sm bg-[var(--bg-elevated)] border border-[var(--border-color)]"
            >
              {matches.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title} ({m.source})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Invite Registered Friends by Username (optional — you can invite later too)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="@friend_username"
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addInviteUsername(inviteInput);
                  }
                }}
                className="flex-1 px-3 py-2 rounded-xl text-sm font-mono-num bg-[var(--bg-elevated)] border border-[var(--border-color)]"
              />
              <button
                type="button"
                onClick={() => addInviteUsername(inviteInput)}
                className="px-3 py-2 rounded-xl text-xs font-bold bg-[var(--bg-elevated)] border border-[var(--border-color)] hover:bg-[var(--bg-subtle)]"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {otherUsers.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {otherUsers.map((u) => {
                  const picked = inviteList.includes(u.username);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() =>
                        picked
                          ? setInviteList((prev) => prev.filter((x) => x !== u.username))
                          : addInviteUsername(u.username)
                      }
                      className={`inline-flex items-center gap-1 text-[11px] font-mono-num px-2.5 py-1 rounded-full border ${
                        picked
                          ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)] font-bold'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-color)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <UserPlus className="w-3 h-3" />@{u.username}
                    </button>
                  );
                })}
              </div>
            )}

            {inviteList.length > 0 && (
              <div className="text-xs text-[var(--accent)] mt-1.5">
                Will invite: {inviteList.map((u) => `@${u}`).join(', ')}
              </div>
            )}
          </div>

          <label className="flex items-start gap-2.5 elevated-card rounded-xl p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={includeSimulated}
              onChange={(e) => setIncludeSimulated(e.target.checked)}
              className="mt-0.5 accent-[var(--accent)]"
            />
            <div className="text-xs">
              <div className="font-semibold">Also include 6 simulated friends</div>
              <div className="text-[var(--text-muted)]">
                Keep unchecked for a 100% real-users-only league; check to test against bots too.
              </div>
            </div>
          </label>

          {error && (
            <div className="rounded-xl px-3 py-2 text-xs font-medium bg-[var(--danger-soft)] text-[var(--danger)]">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold border border-[var(--border-color)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-[var(--accent)] text-[var(--accent-contrast)] disabled:opacity-50"
            >
              {busy ? 'Creating...' : 'Create League'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
