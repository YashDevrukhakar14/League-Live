import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bot,
  Check,
  CheckCircle2,
  Compass,
  Edit3,
  Lock,
  Mail,
  MessageSquare,
  Minus,
  Plus,
  Send,
  ShieldCheck,
  Target,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  CustomLeague,
  EntryReceipt,
  LeaderboardEntry,
  LeagueInvite,
  LeagueJoinRequest,
  LeagueMember,
  MatchData,
  MatchIndexEntry,
  PublicDirectoryUser,
  ReplayState,
  UserAccount,
} from '../types/match';
import type { PathToFirstOption } from '../lib/scenario';
import type { ChatBanterItem, LeagueRecap } from '../lib/narrate';

interface LeagueProps {
  match: MatchData;
  matchesIndex: MatchIndexEntry[];
  state: ReplayState;
  currentUser: UserAccount | null;
  myLeagues: CustomLeague[];
  discoverableLeagues: CustomLeague[];
  activeLeague: CustomLeague | null;
  pendingInvitesForMe: LeagueInvite[];
  pendingJoinRequestsForHost: LeagueJoinRequest[];
  myJoinRequests: LeagueJoinRequest[];
  allInvitesForActiveLeague: LeagueInvite[];
  directoryUsers: PublicDirectoryUser[];
  leaderboard: LeaderboardEntry[];
  pathsToFirst: PathToFirstOption[];
  banterItems: ChatBanterItem[];
  banterEnabled: boolean;
  onToggleBanter: () => void;
  recap: LeagueRecap | null;
  entryReceipt: EntryReceipt | null;
  isTeamLocked: boolean;
  onSelectLeague: (leagueId: string | 'solo') => void;
  onOpenCreateLeague: () => void;
  onOpenAuth: () => void;
  onSendInvite: (username: string) => Promise<void>;
  onRespondInvite: (inviteId: string, action: 'accept' | 'decline') => Promise<void>;
  onRequestJoinLeague: (leagueId: string) => Promise<void>;
  onRespondJoinRequest: (requestId: string, action: 'approve' | 'decline') => Promise<void>;
  onPostChat: (text: string) => Promise<void>;
  onOpenTeamPicker: () => void;
  onOpenWhatDoINeed: (rival: LeagueMember) => void;
  onOpenMemberBreakdown: (entry: LeaderboardEntry) => void;
  onResetReplay: () => void;
}

export const League: React.FC<LeagueProps> = ({
  match,
  matchesIndex,
  state,
  currentUser,
  myLeagues,
  discoverableLeagues,
  activeLeague,
  pendingInvitesForMe,
  pendingJoinRequestsForHost,
  myJoinRequests,
  allInvitesForActiveLeague,
  directoryUsers,
  leaderboard,
  pathsToFirst,
  banterItems,
  banterEnabled,
  onToggleBanter,
  recap,
  entryReceipt,
  isTeamLocked,
  onSelectLeague,
  onOpenCreateLeague,
  onOpenAuth,
  onSendInvite,
  onRespondInvite,
  onRequestJoinLeague,
  onRespondJoinRequest,
  onPostChat,
  onOpenTeamPicker,
  onOpenWhatDoINeed,
  onOpenMemberBreakdown,
  onResetReplay,
}) => {
  const userEntry = leaderboard.find((e) => e.member.isUser);
  const hasSimulatedUsers = leaderboard.some((e) => e.member.isSimulated);

  const [inviteUsername, setInviteUsername] = React.useState('');
  const [inviteStatus, setInviteStatus] = React.useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [inviteBusy, setInviteBusy] = React.useState(false);

  const [chatText, setChatText] = React.useState('');
  const [chatBusy, setChatBusy] = React.useState(false);
  const [joinBusyId, setJoinBusyId] = React.useState<string | null>(null);
  const [joinError, setJoinError] = React.useState<string | null>(null);

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteUsername.trim()) return;
    setInviteBusy(true);
    setInviteStatus(null);
    try {
      await onSendInvite(inviteUsername);
      setInviteStatus({
        type: 'ok',
        text: `Invite sent to @${inviteUsername.trim().replace(/^@+/, '').toLowerCase()}!`,
      });
      setInviteUsername('');
    } catch (err) {
      setInviteStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to send invite.',
      });
    } finally {
      setInviteBusy(false);
    }
  };

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim() || !activeLeague) return;
    setChatBusy(true);
    try {
      await onPostChat(chatText.trim());
      setChatText('');
    } finally {
      setChatBusy(false);
    }
  };

  // Registered users not yet in activeLeague and not yet pending
  const invitableUsers = React.useMemo(() => {
    if (!activeLeague) return [];
    const pendingIds = new Set(
      allInvitesForActiveLeague
        .filter((i) => i.status === 'pending')
        .map((i) => i.toUserId),
    );
    return directoryUsers.filter(
      (u) => !activeLeague.memberUserIds.includes(u.id) && !pendingIds.has(u.id),
    );
  }, [activeLeague, allInvitesForActiveLeague, directoryUsers]);

  return (
    <div className="space-y-4">
      {/* Pending Invites Inbox */}
      {currentUser && pendingInvitesForMe.length > 0 && (
        <section className="surface-card rounded-2xl p-3.5 border-2 border-[var(--info)] space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--info)]">
            <Mail className="w-4 h-4" />
            League Invites ({pendingInvitesForMe.length})
          </div>
          <div className="space-y-2">
            {pendingInvitesForMe.map((inv) => (
              <div
                key={inv.id}
                className="elevated-card rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="text-xs">
                  <span className="font-mono-num font-bold text-[var(--info)]">
                    @{inv.fromUsername}
                  </span>{' '}
                  invited you to join{' '}
                  <strong className="text-[var(--text-primary)]">{inv.leagueName}</strong>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onRespondInvite(inv.id, 'accept')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-[var(--accent)] text-[var(--accent-contrast)]"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => onRespondInvite(inv.id, 'decline')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border-color)] text-[var(--text-secondary)]"
                  >
                    <X className="w-3.5 h-3.5" />
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Pending Join Requests for Host Approval */}
      {currentUser && pendingJoinRequestsForHost.length > 0 && (
        <section className="surface-card rounded-2xl p-3.5 border-2 border-[var(--accent)] space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
            <UserPlus className="w-4 h-4" />
            Join Requests for Your Leagues ({pendingJoinRequestsForHost.length})
          </div>
          <div className="space-y-2">
            {pendingJoinRequestsForHost.map((req) => (
              <div
                key={req.id}
                className="elevated-card rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="text-xs">
                  <strong>{req.requesterDisplayName}</strong>{' '}
                  <span className="font-mono-num font-bold text-[var(--info)]">
                    @{req.requesterUsername}
                  </span>{' '}
                  requested to join <strong>{req.leagueName}</strong>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onRespondJoinRequest(req.id, 'approve')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-[var(--accent)] text-[var(--accent-contrast)]"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => onRespondJoinRequest(req.id, 'decline')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border-color)] text-[var(--text-secondary)]"
                  >
                    <X className="w-3.5 h-3.5" />
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Discover & Request to Join Existing Leagues */}
      {discoverableLeagues.length > 0 && (
        <section className="surface-card rounded-2xl p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-[var(--info)]" />
              <h2 className="font-display text-sm font-bold">
                Open Leagues You Can Join ({discoverableLeagues.length})
              </h2>
            </div>
            <span className="text-[11px] text-[var(--text-muted)]">
              Send a request to join and play with your XI
            </span>
          </div>

          {joinError && (
            <div className="rounded-xl px-3 py-2 text-xs font-medium bg-[var(--danger-soft)] text-[var(--danger)]">
              {joinError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {discoverableLeagues.map((lg) => {
              const matchInfo = matchesIndex.find((m) => m.id === lg.matchId);
              const pendingInvite = pendingInvitesForMe.find((i) => i.leagueId === lg.id);
              const myReq = myJoinRequests.find(
                (r) => r.leagueId === lg.id && r.status === 'pending',
              );
              const wasDeclined = myJoinRequests.some(
                (r) => r.leagueId === lg.id && r.status === 'declined',
              );

              return (
                <div
                  key={lg.id}
                  className="elevated-card rounded-xl p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-sm truncate">{lg.name}</div>
                    <div className="text-[11px] text-[var(--text-muted)] truncate">
                      Host <span className="font-mono-num">@{lg.ownerUsername}</span> •{' '}
                      {lg.memberUserIds.length} member{lg.memberUserIds.length === 1 ? '' : 's'}
                      {matchInfo ? ` • ${matchInfo.shortTeams.join(' vs ')}` : ''}
                    </div>
                  </div>

                  {!currentUser ? (
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[var(--accent)] text-[var(--accent-contrast)] shrink-0"
                    >
                      Sign up to Join
                    </button>
                  ) : pendingInvite ? (
                    <button
                      type="button"
                      onClick={() => onRespondInvite(pendingInvite.id, 'accept')}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[var(--accent)] text-[var(--accent-contrast)] shrink-0"
                    >
                      Accept Invite
                    </button>
                  ) : myReq ? (
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[var(--info-soft)] text-[var(--info)] shrink-0">
                      Request Pending
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={joinBusyId === lg.id}
                      onClick={async () => {
                        setJoinBusyId(lg.id);
                        setJoinError(null);
                        try {
                          await onRequestJoinLeague(lg.id);
                        } catch (err) {
                          setJoinError(
                            err instanceof Error ? err.message : 'Could not send join request.',
                          );
                        } finally {
                          setJoinBusyId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-[var(--info-soft)] text-[var(--info)] hover:opacity-90 disabled:opacity-50 shrink-0"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      {joinBusyId === lg.id
                        ? 'Sending...'
                        : wasDeclined
                          ? 'Request Again'
                          : 'Request to Join'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* League Selector Bar */}
      <section className="surface-card rounded-2xl p-3 sm:p-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSelectLeague('solo')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
              !activeLeague
                ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)]'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-color)]'
            }`}
          >
            Solo Practice (Sim)
          </button>

          {myLeagues.map((lg) => (
            <button
              key={lg.id}
              type="button"
              onClick={() => onSelectLeague(lg.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                activeLeague?.id === lg.id
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)]'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-color)]'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              {lg.name}
              <span className="font-mono-num opacity-80">({lg.memberUserIds.length})</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {currentUser ? (
            <button
              type="button"
              onClick={onOpenCreateLeague}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[var(--info-soft)] text-[var(--info)] hover:opacity-90"
            >
              <Plus className="w-3.5 h-3.5" />
              Create League
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[var(--accent)] text-[var(--accent-contrast)]"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Sign Up / Log In to Create League
            </button>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left/Primary Column: Team Card, Invite Panel, Leaderboard */}
        <div className="lg:col-span-7 space-y-4">
          {/* Entry Receipt / Team Lock Card */}
          <section className="surface-card rounded-2xl p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  {isTeamLocked ? (
                    <Lock className="w-4 h-4 text-[var(--accent)]" />
                  ) : (
                    <Edit3 className="w-4 h-4 text-[var(--info)]" />
                  )}
                  <h2 className="font-display text-base font-bold">
                    {isTeamLocked
                      ? 'Entry Receipt — XI Locked'
                      : currentUser
                        ? `${currentUser.displayName}'s XI (@${currentUser.username})`
                        : 'Your Replay XI (Player 7)'}
                  </h2>
                </div>
                {userEntry && (
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    Captain: <strong>{userEntry.member.captain}</strong> (2x) • Vice-Captain:{' '}
                    <strong>{userEntry.member.viceCaptain}</strong> (1.5x)
                  </p>
                )}
              </div>

              {!isTeamLocked ? (
                <button
                  type="button"
                  onClick={onOpenTeamPicker}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[var(--accent)] text-[var(--accent-contrast)] hover:opacity-95"
                >
                  Pick / Edit XI
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onResetReplay}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--border-color)] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                >
                  Reset to Edit XI
                </button>
              )}
            </div>

            {entryReceipt && isTeamLocked && (
              <div className="mt-3 elevated-card rounded-xl px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>
                    Receipt{' '}
                    <code className="font-mono-num font-bold text-[var(--text-primary)]">
                      {entryReceipt.receiptHash}
                    </code>{' '}
                    • Locked at {entryReceipt.lockedAt}
                  </span>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {entryReceipt.playerCount} players • Free virtual points
                </span>
              </div>
            )}
          </section>

          {/* Invite Friends by Username (shown inside any Custom League) */}
          {activeLeague && currentUser && (
            <section className="surface-card rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[var(--info)]" />
                  <h2 className="font-display text-base font-bold">
                    Invite Friends to {activeLeague.name}
                  </h2>
                </div>
                <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                  Host: @{activeLeague.ownerUsername}
                </span>
              </div>

              <form onSubmit={handleInviteSubmit} className="flex gap-2">
                <div className="relative flex-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono-num text-[var(--text-muted)]">
                    @
                  </span>
                  <input
                    type="text"
                    placeholder="Enter friend's username (e.g. riya)"
                    value={inviteUsername}
                    onChange={(e) =>
                      setInviteUsername(e.target.value.replace(/^@+/, '').toLowerCase())
                    }
                    className="w-full pl-7 pr-3 py-2 rounded-xl text-xs font-mono-num bg-[var(--bg-elevated)] border border-[var(--border-color)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={inviteBusy || !inviteUsername.trim()}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[var(--accent)] text-[var(--accent-contrast)] disabled:opacity-45"
                >
                  {inviteBusy ? 'Sending...' : 'Invite'}
                </button>
              </form>

              {invitableUsers.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[var(--text-muted)] mr-1">
                    Quick invite:
                  </span>
                  {invitableUsers.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setInviteUsername(u.username)}
                      className="font-mono-num text-[11px] px-2.5 py-0.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-color)] hover:border-[var(--accent)]"
                    >
                      @{u.username}
                    </button>
                  ))}
                </div>
              )}

              {inviteStatus && (
                <div
                  className={`rounded-xl px-3 py-2 text-xs font-medium ${
                    inviteStatus.type === 'ok'
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                  }`}
                >
                  {inviteStatus.text}
                </div>
              )}

              {allInvitesForActiveLeague.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[var(--border-color)]">
                  {allInvitesForActiveLeague.map((inv) => (
                    <span
                      key={inv.id}
                      className="text-[11px] font-mono-num px-2 py-0.5 rounded-md bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-color)]"
                    >
                      @{inv.toUsername} • {inv.status}
                    </span>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Post-Match League Recap Card */}
          {state.isMatchOver && recap && (
            <section className="surface-card rounded-2xl p-4 border-2 border-[var(--accent)]">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-500" />
                  <h2 className="font-display text-lg font-bold">League Recap</h2>
                </div>
                <span className="replay-badge text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">
                  REPLAY - not live
                </span>
              </div>

              <p className="text-sm text-[var(--text-secondary)] leading-relaxed mb-3">
                {recap.summaryText}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="elevated-card rounded-xl p-3">
                  <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold">
                    Biggest Mover
                  </div>
                  <div className="font-display font-bold text-sm mt-0.5">
                    {recap.biggestMover.name}
                  </div>
                  <div className="text-xs text-[var(--accent)] font-mono-num">
                    {recap.biggestMover.climb > 0
                      ? `+${recap.biggestMover.climb} spots (#${recap.biggestMover.fromRank} → #${recap.biggestMover.toRank})`
                      : `Held #${recap.biggestMover.toRank}`}
                  </div>
                </div>

                <div className="elevated-card rounded-xl p-3">
                  <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold">
                    Luckiest Captain
                  </div>
                  <div className="font-display font-bold text-sm mt-0.5">
                    {recap.luckiestCaptain.captain}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] font-mono-num">
                    {recap.luckiestCaptain.memberName} • {recap.luckiestCaptain.captainPoints} pts
                  </div>
                </div>

                <div className="elevated-card rounded-xl p-3">
                  <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold">
                    Best Differential
                  </div>
                  <div className="font-display font-bold text-sm mt-0.5">
                    {recap.bestDifferential.player}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] font-mono-num">
                    {recap.bestDifferential.basePoints} base pts (
                    {recap.bestDifferential.owners.join(', ')})
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Live Replay Leaderboard */}
          <section className="surface-card rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-color)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[var(--accent)]" />
                <h2 className="font-display text-base font-bold">
                  {activeLeague ? `${activeLeague.name} Standings` : 'Friends League Standings'}
                </h2>
              </div>
              <div className="flex items-center gap-1.5">
                {activeLeague && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
                    <UserCheck className="w-3 h-3" />
                    {activeLeague.memberUserIds.length} real user
                    {activeLeague.memberUserIds.length === 1 ? '' : 's'}
                  </span>
                )}
                {hasSimulatedUsers && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-color)]">
                    <Bot className="w-3 h-3" />
                    Friends are simulated
                  </span>
                )}
              </div>
            </div>

            <div className="divide-y divide-[var(--border-color)]">
              {leaderboard.map((entry) => {
                const { member } = entry;
                return (
                  <div
                    key={member.id}
                    className={`rank-row-transition px-3.5 sm:px-4 py-3 flex items-center justify-between gap-2 ${
                      member.isUser ? 'bg-[var(--accent-soft)]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 shrink-0 flex flex-col items-center">
                        <span className="font-mono-num text-sm font-bold">#{entry.rank}</span>
                        {entry.rankDelta > 0 ? (
                          <span className="inline-flex items-center text-[10px] font-bold text-[var(--accent)]">
                            <ArrowUp className="w-3 h-3" />
                            {entry.rankDelta}
                          </span>
                        ) : entry.rankDelta < 0 ? (
                          <span className="inline-flex items-center text-[10px] font-bold text-[var(--danger)]">
                            <ArrowDown className="w-3 h-3" />
                            {Math.abs(entry.rankDelta)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-[10px] text-[var(--text-muted)]">
                            <Minus className="w-3 h-3" />
                          </span>
                        )}
                      </div>

                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
                        style={{ backgroundColor: member.avatarColor }}
                      >
                        {member.name.slice(0, 2).toUpperCase()}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-sm truncate">{member.name}</span>
                          {member.isUser ? (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--accent)] text-[var(--accent-contrast)]">
                              YOU
                            </span>
                          ) : member.isSimulated ? (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                              Sim
                            </span>
                          ) : (
                            <span className="font-mono-num text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--info-soft)] text-[var(--info)]">
                              {member.handle}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                          <span className="truncate">{member.strategy}</span>
                          <button
                            type="button"
                            onClick={() => onOpenMemberBreakdown(entry)}
                            className="underline hover:text-[var(--text-primary)] font-medium"
                          >
                            How points calculated
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="text-right font-mono-num">
                        <div className="text-base font-bold leading-tight">{entry.totalPoints}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {entry.rank === 1 ? 'Leader' : `-${entry.pointsBehindLeader} pts`}
                        </div>
                      </div>

                      {!member.isUser && (
                        <button
                          type="button"
                          onClick={() => onOpenWhatDoINeed(member)}
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] border border-[var(--border-color)] text-[var(--text-primary)]"
                          title={`What do I need to pass ${member.name}?`}
                        >
                          <Target className="w-3.5 h-3.5 text-[var(--accent)]" />
                          <span className="hidden sm:inline">What do I need?</span>
                          <span className="sm:hidden">Need?</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Column on Desktop: Path to #1 + League Chat */}
        <div className="lg:col-span-5 space-y-4">
          <section className="surface-card rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-[var(--accent)]" />
                <h2 className="font-display text-base font-bold">Path to #1</h2>
              </div>
              <span className="text-[11px] text-[var(--text-muted)]">
                {match.inningsOrder.join(' vs ')}
              </span>
            </div>

            <div className="space-y-2.5">
              {pathsToFirst.map((opt) => {
                const badgeColor =
                  opt.feasibility === 'High'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : opt.feasibility === 'Medium'
                      ? 'bg-[var(--info-soft)] text-[var(--info)]'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]';

                return (
                  <div key={opt.id} className="elevated-card rounded-xl p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm">{opt.title}</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${badgeColor}`}
                      >
                        {opt.feasibility}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {opt.detail}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* League Chat Panel (Real User Messages + Optional Simulated Banter) */}
          <section className="surface-card rounded-2xl overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-[var(--border-color)] flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[var(--info)]" />
                  <h2 className="font-display text-base font-bold">League Chat</h2>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {activeLeague
                    ? hasSimulatedUsers
                      ? 'Real league members + simulated banter'
                      : 'Real league chat between joined members'
                    : 'Friends are simulated • event-triggered banter'}
                </p>
              </div>
              {hasSimulatedUsers && (
                <button
                  type="button"
                  onClick={onToggleBanter}
                  aria-pressed={banterEnabled}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                    banterEnabled
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] border-[var(--border-color)]'
                  }`}
                >
                  Sim Banter: {banterEnabled ? 'ON' : 'OFF'}
                </button>
              )}
            </div>

            {activeLeague && currentUser && (
              <form
                onSubmit={handleChatSubmit}
                className="p-3 border-b border-[var(--border-color)] flex gap-2 bg-[var(--bg-elevated)]"
              >
                <input
                  type="text"
                  maxLength={280}
                  placeholder={`Message ${activeLeague.name} as @${currentUser.username}...`}
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl text-xs bg-[var(--bg-surface)] border border-[var(--border-color)] focus:outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="submit"
                  disabled={chatBusy || !chatText.trim()}
                  aria-label="Send league message"
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-[var(--accent)] text-[var(--accent-contrast)] disabled:opacity-45"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            )}

            <div className="p-3.5 space-y-2.5 max-h-[360px] overflow-y-auto">
              {/* Real messages from joined friends */}
              {activeLeague &&
                activeLeague.chatMessages
                  .slice()
                  .reverse()
                  .map((m) => (
                    <div
                      key={m.id}
                      className="elevated-card rounded-xl p-3 flex items-start gap-2.5 border-l-2 border-l-[var(--accent)]"
                    >
                      <div
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0 mt-0.5"
                        style={{ backgroundColor: m.avatarColor }}
                      >
                        {m.displayName.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold">
                            {m.displayName}{' '}
                            <span className="font-mono-num font-normal text-[var(--info)]">
                              @{m.username}
                            </span>
                          </span>
                          {m.overLabel && (
                            <span className="font-mono-num text-[10px] text-[var(--text-muted)]">
                              Ov {m.overLabel}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                          {m.text}
                        </p>
                      </div>
                    </div>
                  ))}

              {/* Simulated banter when enabled */}
              {hasSimulatedUsers &&
                banterEnabled &&
                banterItems.map((item) => (
                  <div
                    key={item.id}
                    className="elevated-card rounded-xl p-3 flex items-start gap-2.5"
                  >
                    <div
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0 mt-0.5"
                      style={{ backgroundColor: item.avatarColor }}
                    >
                      {item.senderName.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold">
                          {item.senderName}{' '}
                          <span className="font-normal text-[var(--text-muted)]">(simulated)</span>
                        </span>
                        <span className="font-mono-num text-[10px] text-[var(--text-muted)]">
                          Ov {item.overLabel}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                        {item.text}
                      </p>
                    </div>
                  </div>
                ))}

              {(!activeLeague || activeLeague.chatMessages.length === 0) &&
                (!hasSimulatedUsers || !banterEnabled || banterItems.length === 0) && (
                  <div className="text-center py-6 text-xs text-[var(--text-muted)]">
                    {activeLeague
                      ? 'No messages yet. Say hello to your league or press Play!'
                      : 'Press Play or scrub forward — simulated friends will react to big sixes, captain wickets, and overtakes.'}
                  </div>
                )}
            </div>

            <div className="px-4 py-2.5 border-t border-[var(--border-color)] bg-[var(--bg-elevated)] flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
              <span>Virtual points only. No money, odds, or betting.</span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
