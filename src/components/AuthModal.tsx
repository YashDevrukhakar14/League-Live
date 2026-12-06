import React from 'react';
import { LogIn, ShieldCheck, UserPlus, Users, X } from 'lucide-react';
import type { PublicDirectoryUser, UserAccount } from '../types/match';
import { loginUser, signUpUser } from '../lib/storeClient';

interface AuthModalProps {
  open: boolean;
  canClose: boolean;
  existingUsers: PublicDirectoryUser[];
  onClose: () => void;
  onAuthenticated: (user: UserAccount) => void;
  onContinueSolo?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  canClose,
  existingUsers,
  onClose,
  onAuthenticated,
  onContinueSolo,
}) => {
  const [mode, setMode] = React.useState<'signup' | 'login'>(
    existingUsers.length > 0 ? 'login' : 'signup',
  );
  const [username, setUsername] = React.useState('');
  const [displayName, setDisplayName] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setError(null);
    }
  }, [open, mode]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const user =
        mode === 'signup'
          ? await signUpUser(username, displayName, password)
          : await loginUser(username, password);
      onAuthenticated(user);
      setUsername('');
      setDisplayName('');
      setPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="surface-card w-full max-w-md rounded-t-2xl sm:rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-color)] flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 id="auth-modal-title" className="font-display text-lg font-bold">
                {mode === 'signup' ? 'Create Account' : 'Log In to League Live'}
              </h2>
              <span className="replay-badge text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">
                REPLAY - not live
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Sign up or log in with a unique <code className="font-mono-num">@username</code> to
              create leagues and invite friends.
            </p>
          </div>
          {canClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close auth dialog"
              className="p-2 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Mode Tabs */}
        <div className="px-5 pt-3">
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-color)]">
            <button
              type="button"
              onClick={() => setMode('signup')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-colors ${
                mode === 'signup'
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Sign Up
            </button>
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-colors ${
                mode === 'login'
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              Log In
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3">
          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Display Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={32}
                placeholder="e.g. Arjun Mehta"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl text-sm bg-[var(--bg-elevated)] border border-[var(--border-color)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Username
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[var(--text-muted)] font-mono-num">
                @
              </span>
              <input
                type="text"
                required
                minLength={3}
                maxLength={20}
                placeholder="arjun_xi"
                value={username}
                onChange={(e) => setUsername(e.target.value.replace(/^@+/, '').toLowerCase())}
                className="w-full pl-7 pr-3 py-2.5 rounded-xl text-sm font-mono-num bg-[var(--bg-elevated)] border border-[var(--border-color)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            {mode === 'signup' && (
              <p className="text-[11px] text-[var(--text-muted)] mt-1">
                3–20 lowercase letters, numbers, or underscores. Friends use this to invite you.
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Password
            </label>
            <input
              type="password"
              required
              minLength={4}
              placeholder="At least 4 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl text-sm bg-[var(--bg-elevated)] border border-[var(--border-color)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          {error && (
            <div className="rounded-xl px-3 py-2 text-xs font-medium bg-[var(--danger-soft)] text-[var(--danger)] border border-[var(--danger)]/30">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-xl text-sm font-bold bg-[var(--accent)] text-[var(--accent-contrast)] hover:opacity-95 disabled:opacity-50"
          >
            {busy
              ? 'Please wait...'
              : mode === 'signup'
                ? 'Create Account & Enter'
                : 'Log In'}
          </button>

          {existingUsers.length > 0 && (
            <div className="pt-2 border-t border-[var(--border-color)]">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-muted)] mb-1.5">
                <Users className="w-3.5 h-3.5" />
                Registered local users ({existingUsers.length}):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {existingUsers.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setUsername(u.username);
                    }}
                    className="font-mono-num text-[11px] px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-color)] hover:border-[var(--accent)]"
                  >
                    @{u.username}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] pt-1">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              Virtual points only • Local prototype accounts
            </span>
            {onContinueSolo && (
              <button
                type="button"
                onClick={onContinueSolo}
                className="underline font-semibold hover:text-[var(--text-primary)] shrink-0"
              >
                Solo demo
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
