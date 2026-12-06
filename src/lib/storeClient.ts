import type {
  CustomLeague,
  LeagueChatMessage,
  LeagueInvite,
  LeagueJoinRequest,
  LeagueTeamEntry,
  StoreSnapshot,
  UserAccount,
} from '../types/match';

const SESSION_KEY = 'league_live_session_user_v1';
const LOCAL_STORE_KEY = 'league_live_fallback_store_v1';

const AVATAR_COLORS = [
  '#0EA5E9',
  '#8B5CF6',
  '#F59E0B',
  '#10B981',
  '#EC4899',
  '#6366F1',
  '#14B8A6',
  '#EA580C',
];

interface LocalStoreRecord {
  users: Array<UserAccount & { passwordHash: string }>;
  leagues: CustomLeague[];
  invites: LeagueInvite[];
  joinRequests: LeagueJoinRequest[];
}

export function getSavedSessionUser(): UserAccount | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as UserAccount) : null;
  } catch {
    return null;
  }
}

export function saveSessionUser(user: UserAccount | null): void {
  try {
    if (user) {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(user));
    } else {
      sessionStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function normalizeUsername(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '');
}

function simpleLocalHash(password: string): string {
  let h = 2166136261;
  for (let i = 0; i < password.length; i++) {
    h ^= password.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `local:${(h >>> 0).toString(16)}`;
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function readLocalStore(): LocalStoreRecord {
  try {
    const raw = localStorage.getItem(LOCAL_STORE_KEY);
    if (!raw) return { users: [], leagues: [], invites: [], joinRequests: [] };
    const parsed = JSON.parse(raw) as Partial<LocalStoreRecord>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      leagues: Array.isArray(parsed.leagues) ? parsed.leagues : [],
      invites: Array.isArray(parsed.invites) ? parsed.invites : [],
      joinRequests: Array.isArray(parsed.joinRequests) ? parsed.joinRequests : [],
    };
  } catch {
    return { users: [], leagues: [], invites: [], joinRequests: [] };
  }
}

function writeLocalStore(data: LocalStoreRecord): void {
  try {
    localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}

function handleLocalFallback<T>(
  method: 'GET' | 'POST',
  path: string,
  body: Record<string, unknown>,
): T {
  const store = readLocalStore();

  if (method === 'GET' && path === '/snapshot') {
    return {
      users: store.users.map((u) => ({
        id: u.id,
        username: u.username,
        displayName: u.displayName,
        avatarColor: u.avatarColor,
      })),
      leagues: store.leagues,
      invites: store.invites,
      joinRequests: store.joinRequests,
    } as unknown as T;
  }

  if (method === 'POST' && path === '/signup') {
    const username = normalizeUsername(body.username);
    const displayName = String(body.displayName ?? '').trim();
    const password = String(body.password ?? '');

    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
      throw new Error('Username must be 3-20 characters (letters, numbers, or underscore).');
    }
    if (displayName.length < 2 || displayName.length > 32) {
      throw new Error('Display name must be 2-32 characters.');
    }
    if (password.length < 4) {
      throw new Error('Password must be at least 4 characters.');
    }
    if (store.users.some((u) => u.username === username)) {
      throw new Error(`Username @${username} is already taken. Try logging in instead.`);
    }

    const user: UserAccount & { passwordHash: string } = {
      id: makeId('usr'),
      username,
      displayName,
      passwordHash: simpleLocalHash(password),
      avatarColor: AVATAR_COLORS[store.users.length % AVATAR_COLORS.length],
      createdAt: new Date().toISOString(),
    };
    store.users.push(user);
    writeLocalStore(store);
    const { passwordHash: _omit, ...pub } = user;
    void _omit;
    return { user: pub } as unknown as T;
  }

  if (method === 'POST' && path === '/login') {
    const username = normalizeUsername(body.username);
    const password = String(body.password ?? '');
    const found = store.users.find((u) => u.username === username);
    if (!found || found.passwordHash !== simpleLocalHash(password)) {
      throw new Error('Invalid username or password.');
    }
    const { passwordHash: _omit, ...pub } = found;
    void _omit;
    return { user: pub } as unknown as T;
  }

  if (method === 'POST' && path === '/leagues') {
    const name = String(body.name ?? '').trim();
    const matchId = String(body.matchId ?? '').trim();
    const ownerUserId = String(body.ownerUserId ?? '').trim();
    const includeSimulatedFriends = Boolean(body.includeSimulatedFriends);
    const inviteUsernames = Array.isArray(body.inviteUsernames) ? body.inviteUsernames : [];

    const owner = store.users.find((u) => u.id === ownerUserId);
    if (!owner) throw new Error('Owner account not found.');
    if (name.length < 2 || name.length > 40) {
      throw new Error('League name must be 2-40 characters.');
    }

    const league: CustomLeague = {
      id: makeId('lg'),
      name,
      matchId,
      ownerUserId: owner.id,
      ownerUsername: owner.username,
      memberUserIds: [owner.id],
      includeSimulatedFriends,
      teamsByUser: {},
      chatMessages: [],
      createdAt: new Date().toISOString(),
    };
    store.leagues.push(league);

    const invites: LeagueInvite[] = [];
    for (const rawTarget of inviteUsernames) {
      const targetName = normalizeUsername(rawTarget);
      if (!targetName || targetName === owner.username) continue;
      const targetUser = store.users.find((u) => u.username === targetName);
      if (!targetUser) continue;
      const inv: LeagueInvite = {
        id: makeId('inv'),
        leagueId: league.id,
        leagueName: league.name,
        matchId: league.matchId,
        fromUserId: owner.id,
        fromUsername: owner.username,
        toUserId: targetUser.id,
        toUsername: targetUser.username,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      store.invites.push(inv);
      invites.push(inv);
    }

    writeLocalStore(store);
    return { league, invites } as unknown as T;
  }

  if (method === 'POST' && path === '/invites') {
    const leagueId = String(body.leagueId ?? '').trim();
    const fromUserId = String(body.fromUserId ?? '').trim();
    const toUsername = normalizeUsername(body.toUsername);

    const league = store.leagues.find((l) => l.id === leagueId);
    if (!league) throw new Error('League not found.');
    const sender = store.users.find((u) => u.id === fromUserId);
    if (!sender || !league.memberUserIds.includes(sender.id)) {
      throw new Error('Only league members can send invites.');
    }
    const target = store.users.find((u) => u.username === toUsername);
    if (!target) {
      throw new Error(
        `No registered user found for @${toUsername}. Ask your friend to sign up first!`,
      );
    }
    if (league.memberUserIds.includes(target.id)) {
      throw new Error(`@${target.username} is already in ${league.name}.`);
    }
    if (
      store.invites.some(
        (i) => i.leagueId === league.id && i.toUserId === target.id && i.status === 'pending',
      )
    ) {
      throw new Error(`An invite to @${target.username} is already pending.`);
    }

    const invite: LeagueInvite = {
      id: makeId('inv'),
      leagueId: league.id,
      leagueName: league.name,
      matchId: league.matchId,
      fromUserId: sender.id,
      fromUsername: sender.username,
      toUserId: target.id,
      toUsername: target.username,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    store.invites.push(invite);
    writeLocalStore(store);
    return { invite } as unknown as T;
  }

  if (method === 'POST' && path === '/invites/respond') {
    const inviteId = String(body.inviteId ?? '').trim();
    const userId = String(body.userId ?? '').trim();
    const action = body.action === 'accept' ? 'accepted' : 'declined';

    const invite = store.invites.find((i) => i.id === inviteId);
    if (!invite) throw new Error('Invite not found.');
    if (invite.toUserId !== userId) throw new Error('This invite belongs to another user.');

    invite.status = action;
    if (action === 'accepted') {
      const league = store.leagues.find((l) => l.id === invite.leagueId);
      if (league && !league.memberUserIds.includes(userId)) {
        league.memberUserIds.push(userId);
      }
    }
    writeLocalStore(store);
    return { invite } as unknown as T;
  }

  if (method === 'POST' && path === '/leagues/team') {
    const leagueId = String(body.leagueId ?? '').trim();
    const userId = String(body.userId ?? '').trim();
    const team = body.team as LeagueTeamEntry | undefined;

    const league = store.leagues.find((l) => l.id === leagueId);
    if (!league) throw new Error('League not found.');
    if (!league.memberUserIds.includes(userId)) {
      throw new Error('Join the league before saving a team.');
    }
    if (!team || !Array.isArray(team.players) || team.players.length !== 11) {
      throw new Error('Team must contain 11 players.');
    }

    league.teamsByUser[userId] = { ...team, userId, matchId: league.matchId };
    writeLocalStore(store);
    return { league } as unknown as T;
  }

  if (method === 'POST' && path === '/leagues/chat') {
    const leagueId = String(body.leagueId ?? '').trim();
    const userId = String(body.userId ?? '').trim();
    const text = String(body.text ?? '').trim();
    const overLabel = body.overLabel ? String(body.overLabel) : undefined;

    const league = store.leagues.find((l) => l.id === leagueId);
    if (!league) throw new Error('League not found.');
    const sender = store.users.find((u) => u.id === userId);
    if (!sender || !league.memberUserIds.includes(userId)) {
      throw new Error('Only league members can chat.');
    }
    if (!text || text.length > 280) {
      throw new Error('Message must be 1-280 characters.');
    }

    const message: LeagueChatMessage = {
      id: makeId('msg'),
      userId: sender.id,
      username: sender.username,
      displayName: sender.displayName,
      avatarColor: sender.avatarColor,
      text,
      overLabel,
      createdAt: new Date().toISOString(),
    };
    league.chatMessages.push(message);
    if (league.chatMessages.length > 80) {
      league.chatMessages = league.chatMessages.slice(-80);
    }
    writeLocalStore(store);
    return { message } as unknown as T;
  }

  if (method === 'POST' && path === '/join-requests') {
    const leagueId = String(body.leagueId ?? '').trim();
    const requesterUserId = String(body.requesterUserId ?? '').trim();

    const league = store.leagues.find((l) => l.id === leagueId);
    if (!league) throw new Error('League not found.');
    const requester = store.users.find((u) => u.id === requesterUserId);
    if (!requester) throw new Error('User account not found.');
    if (league.memberUserIds.includes(requester.id)) {
      throw new Error(`You are already a member of ${league.name}.`);
    }
    if (
      store.joinRequests.some(
        (r) =>
          r.leagueId === league.id &&
          r.requesterUserId === requester.id &&
          r.status === 'pending',
      )
    ) {
      throw new Error('You already have a pending join request for this league.');
    }

    const joinRequest: LeagueJoinRequest = {
      id: makeId('req'),
      leagueId: league.id,
      leagueName: league.name,
      matchId: league.matchId,
      requesterUserId: requester.id,
      requesterUsername: requester.username,
      requesterDisplayName: requester.displayName,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    store.joinRequests.push(joinRequest);
    writeLocalStore(store);
    return { joinRequest } as unknown as T;
  }

  if (method === 'POST' && path === '/join-requests/respond') {
    const requestId = String(body.requestId ?? '').trim();
    const ownerUserId = String(body.ownerUserId ?? '').trim();
    const action = body.action === 'approve' ? 'approved' : 'declined';

    const joinRequest = store.joinRequests.find((r) => r.id === requestId);
    if (!joinRequest) throw new Error('Join request not found.');
    const league = store.leagues.find((l) => l.id === joinRequest.leagueId);
    if (!league) throw new Error('League not found.');
    if (league.ownerUserId !== ownerUserId) {
      throw new Error('Only the league host can approve or decline join requests.');
    }

    joinRequest.status = action;
    if (action === 'approved') {
      if (!league.memberUserIds.includes(joinRequest.requesterUserId)) {
        league.memberUserIds.push(joinRequest.requesterUserId);
      }
      for (const inv of store.invites) {
        if (
          inv.leagueId === league.id &&
          inv.toUserId === joinRequest.requesterUserId &&
          inv.status === 'pending'
        ) {
          inv.status = 'accepted';
        }
      }
    }
    writeLocalStore(store);
    return { joinRequest, league } as unknown as T;
  }

  throw new Error('Unknown store endpoint');
}

async function postStore<T>(path: string, payload: Record<string, unknown>): Promise<T> {
  try {
    const res = await fetch(`/api/store${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const contentType = res.headers.get('content-type') ?? '';
    if (res.status === 404 || !contentType.includes('application/json')) {
      return handleLocalFallback<T>('POST', path, payload);
    }
    const data = (await res.json()) as T & { error?: string };
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  } catch (err) {
    // Only fall back on network errors; rethrow validation errors returned by server
    if (err instanceof TypeError) {
      return handleLocalFallback<T>('POST', path, payload);
    }
    throw err;
  }
}

export async function fetchStoreSnapshot(): Promise<StoreSnapshot> {
  try {
    const res = await fetch('/api/store/snapshot');
    const contentType = res.headers.get('content-type') ?? '';
    if (!res.ok || !contentType.includes('application/json')) {
      return handleLocalFallback<StoreSnapshot>('GET', '/snapshot', {});
    }
    return (await res.json()) as StoreSnapshot;
  } catch {
    return handleLocalFallback<StoreSnapshot>('GET', '/snapshot', {});
  }
}

export async function signUpUser(
  username: string,
  displayName: string,
  password: string,
): Promise<UserAccount> {
  const data = await postStore<{ user: UserAccount }>('/signup', {
    username,
    displayName,
    password,
  });
  saveSessionUser(data.user);
  return data.user;
}

export async function loginUser(username: string, password: string): Promise<UserAccount> {
  const data = await postStore<{ user: UserAccount }>('/login', {
    username,
    password,
  });
  saveSessionUser(data.user);
  return data.user;
}

export async function createCustomLeague(params: {
  name: string;
  matchId: string;
  ownerUserId: string;
  includeSimulatedFriends: boolean;
  inviteUsernames: string[];
}): Promise<{ league: CustomLeague; invites: LeagueInvite[] }> {
  return postStore<{ league: CustomLeague; invites: LeagueInvite[] }>('/leagues', params);
}

export async function sendLeagueInvite(params: {
  leagueId: string;
  fromUserId: string;
  toUsername: string;
}): Promise<{ invite: LeagueInvite }> {
  return postStore<{ invite: LeagueInvite }>('/invites', params);
}

export async function respondToInvite(params: {
  inviteId: string;
  userId: string;
  action: 'accept' | 'decline';
}): Promise<{ invite: LeagueInvite }> {
  return postStore<{ invite: LeagueInvite }>('/invites/respond', params);
}

export async function saveLeagueTeam(params: {
  leagueId: string;
  userId: string;
  team: LeagueTeamEntry;
}): Promise<{ league: CustomLeague }> {
  return postStore<{ league: CustomLeague }>('/leagues/team', params);
}

export async function postLeagueChat(params: {
  leagueId: string;
  userId: string;
  text: string;
  overLabel?: string;
}): Promise<{ message: LeagueChatMessage }> {
  return postStore<{ message: LeagueChatMessage }>('/leagues/chat', params);
}

export async function requestToJoinLeague(params: {
  leagueId: string;
  requesterUserId: string;
}): Promise<{ joinRequest: LeagueJoinRequest }> {
  return postStore<{ joinRequest: LeagueJoinRequest }>('/join-requests', params);
}

export async function respondToJoinRequest(params: {
  requestId: string;
  ownerUserId: string;
  action: 'approve' | 'decline';
}): Promise<{ joinRequest: LeagueJoinRequest; league: CustomLeague }> {
  return postStore<{ joinRequest: LeagueJoinRequest; league: CustomLeague }>(
    '/join-requests/respond',
    params,
  );
}
