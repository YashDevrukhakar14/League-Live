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

async function postStore<T>(path: string, payload: Record<string, unknown>): Promise<T> {
  const res = await fetch(`/api/store${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchStoreSnapshot(): Promise<StoreSnapshot> {
  const res = await fetch('/api/store/snapshot');
  if (!res.ok) {
    throw new Error(`Failed to fetch store snapshot (${res.status})`);
  }
  return (await res.json()) as StoreSnapshot;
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
