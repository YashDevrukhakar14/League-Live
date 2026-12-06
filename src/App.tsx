import React from 'react';
import {
  Activity,
  AlertTriangle,
  Info,
  LogIn,
  LogOut,
  Moon,
  Rewind as RewindIcon,
  Sun,
  Trophy,
  UserCircle2,
} from 'lucide-react';
import type {
  CustomLeague,
  EntryReceipt,
  LeaderboardEntry,
  LeagueMember,
  MatchData,
  MatchesIndex,
  PlayerScoreBreakdown,
  RewindLevel,
  ScoringConfig,
  StoreSnapshot,
  UserAccount,
} from './types/match';
import {
  DEFAULT_SCORING_CONFIG,
  computePlayerPointsAtBall,
} from './lib/scoring';
import { getReplayStateAtBall } from './lib/replay';
import { pathToFirst, whatDoINeed } from './lib/scenario';
import {
  autoPickUserTeam,
  buildCustomLeagueMembers,
  computeLeaderboard,
  createSimulatedFriends,
  generateEntryReceipt,
} from './lib/league';
import { buildLeagueRecap, buildSimulatedBanter } from './lib/narrate';
import {
  fetchStoreSnapshot,
  getSavedSessionUser,
  postLeagueChat,
  requestToJoinLeague,
  respondToInvite,
  respondToJoinRequest,
  saveLeagueTeam,
  saveSessionUser,
  sendLeagueInvite,
} from './lib/storeClient';
import { ReplayBar } from './components/ReplayBar';
import { TeamPickerModal } from './components/TeamPickerModal';
import { WhatDoINeedSheet } from './components/WhatDoINeedSheet';
import { MemberBreakdownModal } from './components/MemberBreakdownModal';
import { AuthModal } from './components/AuthModal';
import { CreateLeagueModal } from './components/CreateLeagueModal';
import { League } from './pages/League';
import { Pulse } from './pages/Pulse';
import { Rewind } from './pages/Rewind';
import { About } from './pages/About';

type TabId = 'league' | 'pulse' | 'rewind' | 'about';

export function App() {
  const [theme, setTheme] = React.useState<'dark' | 'light'>(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: light)').matches
    ) {
      return 'light';
    }
    return 'dark';
  });

  React.useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const [tab, setTab] = React.useState<TabId>('league');
  const [indexData, setIndexData] = React.useState<MatchesIndex | null>(null);
  const [selectedMatchId, setSelectedMatchId] = React.useState<string>('');
  const [match, setMatch] = React.useState<MatchData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Auth & multi-user league store state
  const [currentUser, setCurrentUser] = React.useState<UserAccount | null>(() =>
    getSavedSessionUser(),
  );
  const [storeSnapshot, setStoreSnapshot] = React.useState<StoreSnapshot>({
    users: [],
    leagues: [],
    invites: [],
    joinRequests: [],
  });
  const [activeLeagueId, setActiveLeagueId] = React.useState<string | 'solo'>('solo');
  const [authModalOpen, setAuthModalOpen] = React.useState<boolean>(() => !getSavedSessionUser());
  const [createLeagueOpen, setCreateLeagueOpen] = React.useState<boolean>(false);

  // Replay playback state
  const [ballIndex, setBallIndex] = React.useState<number>(-1);
  const [isPlaying, setIsPlaying] = React.useState<boolean>(false);
  const [speed, setSpeed] = React.useState<1 | 2 | 4>(1);

  // League & user XI state
  const [scoringConfig, setScoringConfig] = React.useState<ScoringConfig>(DEFAULT_SCORING_CONFIG);
  const [friends, setFriends] = React.useState<LeagueMember[]>([]);
  const [userTeam, setUserTeam] = React.useState<LeagueMember | null>(null);
  const [isTeamLocked, setIsTeamLocked] = React.useState<boolean>(false);
  const [entryReceipt, setEntryReceipt] = React.useState<EntryReceipt | null>(null);

  // Modals / Sheets / Preferences
  const [teamPickerOpen, setTeamPickerOpen] = React.useState<boolean>(false);
  const [whatNeedRival, setWhatNeedRival] = React.useState<LeagueMember | null>(null);
  const [breakdownEntry, setBreakdownEntry] = React.useState<LeaderboardEntry | null>(null);
  const [banterEnabled, setBanterEnabled] = React.useState<boolean>(true);
  const [rewindLevel, setRewindLevel] = React.useState<RewindLevel>('Regular');

  const refreshStore = React.useCallback(async () => {
    try {
      const snap = await fetchStoreSnapshot();
      setStoreSnapshot(snap);
    } catch {
      // ignore transient poll failures
    }
  }, []);

  React.useEffect(() => {
    refreshStore();
    const id = window.setInterval(refreshStore, 2500);
    return () => window.clearInterval(id);
  }, [refreshStore]);

  // Load match index on mount
  React.useEffect(() => {
    let cancelled = false;
    async function loadIndex() {
      try {
        setLoading(true);
        setError(null);
        const res = await fetch('/data/matches.json');
        if (!res.ok) throw new Error(`Failed to load matches.json (${res.status})`);
        const data = (await res.json()) as MatchesIndex;
        if (cancelled) return;
        setIndexData(data);
        if (data.matches.length > 0) {
          setSelectedMatchId(data.matches[0].id);
        } else {
          setError('No matches found in /public/data/matches.json.');
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load match index.');
          setLoading(false);
        }
      }
    }
    loadIndex();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load selected match file
  React.useEffect(() => {
    if (!selectedMatchId || !indexData) return;
    const entry = indexData.matches.find((m) => m.id === selectedMatchId);
    if (!entry) return;

    let cancelled = false;
    async function loadMatch() {
      try {
        setLoading(true);
        setError(null);
        setIsPlaying(false);
        const res = await fetch(`/data/${entry!.file}`);
        if (!res.ok) throw new Error(`Failed to load ${entry!.file} (${res.status})`);
        const data = (await res.json()) as MatchData;
        if (cancelled) return;

        setMatch(data);
        setBallIndex(-1);
        setFriends(createSimulatedFriends(data));
        setUserTeam(autoPickUserTeam(data));
        setIsTeamLocked(false);
        setEntryReceipt(null);
        setWhatNeedRival(null);
        setBreakdownEntry(null);
        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load match data.');
          setLoading(false);
        }
      }
    }
    loadMatch();
    return () => {
      cancelled = true;
    };
  }, [selectedMatchId, indexData]);

  // Derived custom leagues for logged-in user
  const myLeagues = React.useMemo(() => {
    if (!currentUser) return [];
    return storeSnapshot.leagues.filter((lg) => lg.memberUserIds.includes(currentUser.id));
  }, [storeSnapshot.leagues, currentUser]);

  const activeLeague: CustomLeague | null = React.useMemo(() => {
    if (activeLeagueId === 'solo' || !currentUser) return null;
    return myLeagues.find((l) => l.id === activeLeagueId) ?? null;
  }, [activeLeagueId, myLeagues, currentUser]);

  // Sync lock & saved XI when switching into a custom league
  React.useEffect(() => {
    if (!match) return;
    if (activeLeague && currentUser) {
      const saved = activeLeague.teamsByUser[currentUser.id];
      if (saved) {
        setUserTeam({
          id: currentUser.id,
          name: `${currentUser.displayName} (You)`,
          handle: `@${currentUser.username}`,
          isUser: true,
          isSimulated: false,
          strategy: 'Your XI',
          avatarColor: currentUser.avatarColor,
          players: saved.players,
          captain: saved.captain,
          viceCaptain: saved.viceCaptain,
        });
        setIsTeamLocked(saved.locked);
        if (saved.locked && saved.receiptHash && saved.lockedAt) {
          setEntryReceipt({
            receiptHash: saved.receiptHash,
            lockedAt: saved.lockedAt,
            matchId: match.id,
            captain: saved.captain,
            viceCaptain: saved.viceCaptain,
            playerCount: saved.players.length,
          });
        } else {
          setEntryReceipt(null);
        }
      } else {
        const seed = currentUser.id.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
        setUserTeam(autoPickUserTeam(match, seed));
        setIsTeamLocked(false);
        setEntryReceipt(null);
      }
    }
  }, [activeLeague?.id, currentUser?.id, match?.id]);

  const pendingInvitesForMe = React.useMemo(() => {
    if (!currentUser) return [];
    return storeSnapshot.invites.filter(
      (i) => i.toUserId === currentUser.id && i.status === 'pending',
    );
  }, [storeSnapshot.invites, currentUser]);

  const allInvitesForActiveLeague = React.useMemo(() => {
    if (!activeLeague) return [];
    return storeSnapshot.invites.filter((i) => i.leagueId === activeLeague.id);
  }, [storeSnapshot.invites, activeLeague]);

  const discoverableLeagues = React.useMemo(() => {
    return storeSnapshot.leagues.filter(
      (lg) => !currentUser || !lg.memberUserIds.includes(currentUser.id),
    );
  }, [storeSnapshot.leagues, currentUser]);

  const pendingJoinRequestsForHost = React.useMemo(() => {
    if (!currentUser) return [];
    const hostedLeagueIds = new Set(
      storeSnapshot.leagues
        .filter((lg) => lg.ownerUserId === currentUser.id)
        .map((lg) => lg.id),
    );
    return storeSnapshot.joinRequests.filter(
      (r) => hostedLeagueIds.has(r.leagueId) && r.status === 'pending',
    );
  }, [storeSnapshot.leagues, storeSnapshot.joinRequests, currentUser]);

  const myJoinRequests = React.useMemo(() => {
    if (!currentUser) return [];
    return storeSnapshot.joinRequests.filter((r) => r.requesterUserId === currentUser.id);
  }, [storeSnapshot.joinRequests, currentUser]);

  // Lock team automatically when replay starts advancing
  const lockTeamIfNeeded = React.useCallback(
    (teamToLock: LeagueMember | null, matchId: string) => {
      if (!isTeamLocked && teamToLock) {
        const receipt = generateEntryReceipt(matchId, teamToLock);
        setIsTeamLocked(true);
        setEntryReceipt(receipt);

        if (activeLeague && currentUser) {
          saveLeagueTeam({
            leagueId: activeLeague.id,
            userId: currentUser.id,
            team: {
              userId: currentUser.id,
              matchId,
              players: teamToLock.players,
              captain: teamToLock.captain,
              viceCaptain: teamToLock.viceCaptain,
              locked: true,
              receiptHash: receipt.receiptHash,
              lockedAt: receipt.lockedAt,
            },
          })
            .then(() => refreshStore())
            .catch(() => {});
        }
      }
    },
    [isTeamLocked, activeLeague, currentUser, refreshStore],
  );

  // Playback timer
  React.useEffect(() => {
    if (!isPlaying || !match) return;
    const maxIdx = match.balls.length - 1;
    if (ballIndex >= maxIdx) {
      setIsPlaying(false);
      return;
    }

    const intervalMs = speed === 4 ? 140 : speed === 2 ? 320 : 650;
    const timer = window.setInterval(() => {
      setBallIndex((prev) => {
        if (prev >= maxIdx) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [isPlaying, speed, match, ballIndex]);

  const handleTogglePlay = () => {
    if (!match) return;
    if (ballIndex >= match.balls.length - 1) {
      lockTeamIfNeeded(userTeam, match.id);
      setBallIndex(0);
      setIsPlaying(true);
      return;
    }
    if (!isPlaying) {
      lockTeamIfNeeded(userTeam, match.id);
      if (ballIndex < 0) setBallIndex(0);
    }
    setIsPlaying((p) => !p);
  };

  const handleScrub = (nextIdx: number) => {
    if (!match) return;
    if (nextIdx >= 0) {
      lockTeamIfNeeded(userTeam, match.id);
    }
    setBallIndex(nextIdx);
  };

  const handleResetReplay = () => {
    setIsPlaying(false);
    setBallIndex(-1);
    setIsTeamLocked(false);
    setEntryReceipt(null);
    if (activeLeague && currentUser && userTeam && match) {
      saveLeagueTeam({
        leagueId: activeLeague.id,
        userId: currentUser.id,
        team: {
          userId: currentUser.id,
          matchId: match.id,
          players: userTeam.players,
          captain: userTeam.captain,
          viceCaptain: userTeam.viceCaptain,
          locked: false,
        },
      })
        .then(() => refreshStore())
        .catch(() => {});
    }
  };

  const members = React.useMemo(() => {
    if (activeLeague && currentUser && match) {
      return buildCustomLeagueMembers(
        activeLeague,
        currentUser,
        storeSnapshot.users,
        match,
        userTeam,
      );
    }
    if (!userTeam) return friends;
    return [...friends, userTeam];
  }, [activeLeague, currentUser, match, storeSnapshot.users, userTeam, friends]);

  const activeMeMember = React.useMemo(
    () => members.find((m) => m.isUser) ?? userTeam,
    [members, userTeam],
  );

  const replayState = React.useMemo(
    () => (match ? getReplayStateAtBall(match, ballIndex) : null),
    [match, ballIndex],
  );

  const breakdownsCache = React.useMemo(() => {
    if (!match) return (_idx: number): Record<string, PlayerScoreBreakdown> => ({});
    return (idx: number) => computePlayerPointsAtBall(match.balls, idx, scoringConfig);
  }, [match, scoringConfig]);

  const currentBreakdowns = React.useMemo(
    () => breakdownsCache(ballIndex),
    [breakdownsCache, ballIndex],
  );

  const prevBreakdowns = React.useMemo(
    () => (ballIndex > 0 ? breakdownsCache(ballIndex - 1) : undefined),
    [breakdownsCache, ballIndex],
  );

  const leaderboard = React.useMemo(
    () => computeLeaderboard(members, currentBreakdowns, prevBreakdowns, scoringConfig),
    [members, currentBreakdowns, prevBreakdowns, scoringConfig],
  );

  const pathsToFirst = React.useMemo(() => {
    if (!activeMeMember || !replayState || !match) return [];
    return pathToFirst(
      activeMeMember,
      leaderboard,
      replayState,
      match,
      currentBreakdowns,
      scoringConfig,
    );
  }, [activeMeMember, leaderboard, replayState, match, currentBreakdowns, scoringConfig]);

  const whatNeedResult = React.useMemo(() => {
    if (!activeMeMember || !whatNeedRival || !replayState || !match) return null;
    return whatDoINeed(
      activeMeMember,
      whatNeedRival,
      replayState,
      match,
      currentBreakdowns,
      scoringConfig,
    );
  }, [activeMeMember, whatNeedRival, replayState, match, currentBreakdowns, scoringConfig]);

  const banterItems = React.useMemo(() => {
    if (!match || !banterEnabled) return [];
    return buildSimulatedBanter(match, members, ballIndex, breakdownsCache);
  }, [match, members, ballIndex, banterEnabled, breakdownsCache]);

  const recap = React.useMemo(() => {
    if (!match || !replayState?.isMatchOver) return null;
    const midIdx = match.balls.findIndex((b) => b.innings === 2) - 1;
    const midBd = breakdownsCache(midIdx >= 0 ? midIdx : Math.floor(match.balls.length / 2));
    return buildLeagueRecap(match, members, leaderboard, midBd, currentBreakdowns);
  }, [match, replayState, members, leaderboard, breakdownsCache, currentBreakdowns]);

  const handleLogout = () => {
    saveSessionUser(null);
    setCurrentUser(null);
    setActiveLeagueId('solo');
    setAuthModalOpen(true);
  };

  const navItems: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
    { id: 'league', label: 'League', icon: <Trophy className="w-4 h-4" /> },
    { id: 'pulse', label: 'Pulse', icon: <Activity className="w-4 h-4" /> },
    { id: 'rewind', label: 'Rewind 30', icon: <RewindIcon className="w-4 h-4" /> },
    { id: 'about', label: 'About / Data', icon: <Info className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col pb-20 sm:pb-6">
      {/* Persistent Top Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-color)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] flex items-center justify-center font-display font-bold text-sm">
                LL
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-base sm:text-lg font-bold tracking-tight">
                    League Live
                  </h1>
                  <span className="replay-badge text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">
                    REPLAY - not live
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] hidden sm:block">
                  Free virtual-points IPL replay companion • Create leagues & invite friends
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {indexData && indexData.matches.length > 0 && (
                <select
                  aria-label="Select match to replay"
                  value={selectedMatchId}
                  onChange={(e) => {
                    setSelectedMatchId(e.target.value);
                    setActiveLeagueId('solo');
                  }}
                  className="text-xs font-semibold px-2.5 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-color)] max-w-[170px] sm:max-w-xs truncate"
                >
                  {indexData.matches.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.shortTeams.join(' vs ')} ({m.source})
                    </option>
                  ))}
                </select>
              )}

              {currentUser ? (
                <div className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-color)]">
                  <UserCircle2 className="w-4 h-4 text-[var(--accent)]" />
                  <span className="font-mono-num text-xs font-bold">@{currentUser.username}</span>
                  {(pendingInvitesForMe.length + pendingJoinRequestsForHost.length) > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[var(--info)] text-white">
                      {pendingInvitesForMe.length + pendingJoinRequestsForHost.length}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(true)}
                    className="text-[11px] px-2 py-0.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                    title="Switch account"
                  >
                    Switch
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    aria-label="Log out"
                    title="Log out"
                    className="p-1 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[var(--accent)] text-[var(--accent-contrast)]"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Log In / Sign Up
                </button>
              )}

              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
                className="p-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)]"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Live Match Scoreboard Strip + Desktop Tab Bar */}
          {match && replayState && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-color)]">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm">
                <span className="font-display font-bold">
                  {match.teams[replayState.battingTeam]?.short ?? replayState.battingTeam}{' '}
                  <span className="font-mono-num text-[var(--accent)]">
                    {replayState.runs}/{replayState.wickets}
                  </span>{' '}
                  <span className="font-mono-num text-[var(--text-muted)] text-xs">
                    ({replayState.oversDisplay})
                  </span>
                </span>
                {replayState.innings === 2 && (
                  <span className="text-xs text-[var(--text-secondary)] font-mono-num">
                    {replayState.firstInningsSummary} •{' '}
                    {replayState.isMatchOver
                      ? match.resultText
                      : `Need ${replayState.runsNeeded} off ${replayState.ballsLeft}b`}
                  </span>
                )}
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                  {match.source}
                </span>
              </div>

              <nav className="hidden sm:flex items-center gap-1" aria-label="Primary navigation">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                      tab === item.id
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                ))}
              </nav>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 py-4 space-y-4">
        {loading && (
          <div className="surface-card rounded-2xl p-8 text-center space-y-2">
            <div className="font-display font-bold text-base">Loading match replay...</div>
            <p className="text-xs text-[var(--text-muted)]">
              Fetching ball-by-ball timeline and win probabilities
            </p>
          </div>
        )}

        {error && !loading && (
          <div className="surface-card rounded-2xl p-6 text-center space-y-2 border border-[var(--danger)]">
            <AlertTriangle className="w-6 h-6 text-[var(--danger)] mx-auto" />
            <div className="font-display font-bold text-base">Unable to load match data</div>
            <p className="text-xs text-[var(--text-secondary)]">{error}</p>
          </div>
        )}

        {!loading && !error && match && replayState && (
          <>
            {tab !== 'about' && (
              <ReplayBar
                match={match}
                state={replayState}
                isPlaying={isPlaying}
                speed={speed}
                onTogglePlay={handleTogglePlay}
                onChangeSpeed={setSpeed}
                onScrub={handleScrub}
                onReset={handleResetReplay}
              />
            )}

            {tab === 'league' && (
              <League
                match={match}
                matchesIndex={indexData?.matches ?? []}
                state={replayState}
                currentUser={currentUser}
                myLeagues={myLeagues}
                discoverableLeagues={discoverableLeagues}
                activeLeague={activeLeague}
                pendingInvitesForMe={pendingInvitesForMe}
                pendingJoinRequestsForHost={pendingJoinRequestsForHost}
                myJoinRequests={myJoinRequests}
                allInvitesForActiveLeague={allInvitesForActiveLeague}
                directoryUsers={storeSnapshot.users}
                leaderboard={leaderboard}
                pathsToFirst={pathsToFirst}
                banterItems={banterItems}
                banterEnabled={banterEnabled}
                onToggleBanter={() => setBanterEnabled((b) => !b)}
                recap={recap}
                entryReceipt={entryReceipt}
                isTeamLocked={isTeamLocked}
                onSelectLeague={(id) => {
                  if (id !== 'solo') {
                    const target = storeSnapshot.leagues.find((l) => l.id === id);
                    if (target && target.matchId !== selectedMatchId) {
                      setSelectedMatchId(target.matchId);
                    }
                  }
                  setActiveLeagueId(id);
                }}
                onOpenCreateLeague={() => setCreateLeagueOpen(true)}
                onOpenAuth={() => setAuthModalOpen(true)}
                onSendInvite={async (username) => {
                  if (!activeLeague || !currentUser) return;
                  await sendLeagueInvite({
                    leagueId: activeLeague.id,
                    fromUserId: currentUser.id,
                    toUsername: username,
                  });
                  await refreshStore();
                }}
                onRespondInvite={async (inviteId, action) => {
                  if (!currentUser) return;
                  const { invite } = await respondToInvite({
                    inviteId,
                    userId: currentUser.id,
                    action,
                  });
                  await refreshStore();
                  if (action === 'accept') {
                    if (invite.matchId && invite.matchId !== selectedMatchId) {
                      setSelectedMatchId(invite.matchId);
                    }
                    setActiveLeagueId(invite.leagueId);
                  }
                }}
                onRequestJoinLeague={async (leagueId) => {
                  if (!currentUser) return;
                  await requestToJoinLeague({
                    leagueId,
                    requesterUserId: currentUser.id,
                  });
                  await refreshStore();
                }}
                onRespondJoinRequest={async (requestId, action) => {
                  if (!currentUser) return;
                  await respondToJoinRequest({
                    requestId,
                    ownerUserId: currentUser.id,
                    action,
                  });
                  await refreshStore();
                }}
                onPostChat={async (text) => {
                  if (!activeLeague || !currentUser) return;
                  await postLeagueChat({
                    leagueId: activeLeague.id,
                    userId: currentUser.id,
                    text,
                    overLabel: replayState.lastBall?.overLabel,
                  });
                  await refreshStore();
                }}
                onOpenTeamPicker={() => setTeamPickerOpen(true)}
                onOpenWhatDoINeed={(rival) => setWhatNeedRival(rival)}
                onOpenMemberBreakdown={(entry) => setBreakdownEntry(entry)}
                onResetReplay={handleResetReplay}
              />
            )}

            {tab === 'pulse' && (
              <Pulse match={match} state={replayState} onScrub={handleScrub} />
            )}

            {tab === 'rewind' && (
              <Rewind
                match={match}
                state={replayState}
                leaderboard={leaderboard}
                level={rewindLevel}
                onChangeLevel={setRewindLevel}
              />
            )}

            {tab === 'about' && (
              <About
                match={match}
                modelMetrics={indexData?.modelMetrics}
                scoringConfig={scoringConfig}
                onUpdateScoringConfig={setScoringConfig}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="sm:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border-color)] bg-[var(--bg-surface)]/95 backdrop-blur-md grid grid-cols-4"
        aria-label="Mobile bottom navigation"
      >
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`flex flex-col items-center justify-center py-2.5 gap-1 text-[11px] font-bold ${
              tab === item.id ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Modals & Bottom Sheets */}
      <AuthModal
        open={authModalOpen}
        canClose={true}
        existingUsers={storeSnapshot.users}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(user) => {
          setCurrentUser(user);
          setActiveLeagueId('solo');
          refreshStore();
        }}
        onContinueSolo={() => setAuthModalOpen(false)}
      />

      {currentUser && indexData && (
        <CreateLeagueModal
          open={createLeagueOpen}
          currentUser={currentUser}
          matches={indexData.matches}
          activeMatchId={selectedMatchId}
          directoryUsers={storeSnapshot.users}
          onClose={() => setCreateLeagueOpen(false)}
          onCreated={(league) => {
            if (league.matchId !== selectedMatchId) {
              setSelectedMatchId(league.matchId);
            }
            setActiveLeagueId(league.id);
            refreshStore();
          }}
        />
      )}

      {match && userTeam && (
        <TeamPickerModal
          open={teamPickerOpen}
          match={match}
          currentTeam={userTeam}
          isLocked={isTeamLocked}
          onClose={() => setTeamPickerOpen(false)}
          onSaveTeam={(updated, lockNow) => {
            setUserTeam(updated);
            if (activeLeague && currentUser && !lockNow) {
              saveLeagueTeam({
                leagueId: activeLeague.id,
                userId: currentUser.id,
                team: {
                  userId: currentUser.id,
                  matchId: match.id,
                  players: updated.players,
                  captain: updated.captain,
                  viceCaptain: updated.viceCaptain,
                  locked: false,
                },
              })
                .then(() => refreshStore())
                .catch(() => {});
            }
            if (lockNow) {
              lockTeamIfNeeded(updated, match.id);
              if (ballIndex < 0) setBallIndex(0);
              setIsPlaying(true);
            }
          }}
        />
      )}

      <WhatDoINeedSheet
        open={Boolean(whatNeedRival && whatNeedResult)}
        rival={whatNeedRival}
        result={whatNeedResult}
        onClose={() => setWhatNeedRival(null)}
      />

      <MemberBreakdownModal
        open={Boolean(breakdownEntry)}
        entry={breakdownEntry}
        onClose={() => setBreakdownEntry(null)}
      />
    </div>
  );
}

export default App;
