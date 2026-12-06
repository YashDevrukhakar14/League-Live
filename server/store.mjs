import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), '.local-data');
const STORE_FILE = path.join(DATA_DIR, 'league-store.json');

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

function normalizeUsername(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '');
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  const [salt, keyHex] = String(stored || '').split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(keyHex, 'hex'), Buffer.from(derived, 'hex'));
}

function defaultStore() {
  return {
    users: [],
    leagues: [],
    invites: [],
    joinRequests: [],
  };
}

export function readStore(storePath = STORE_FILE) {
  try {
    if (!fs.existsSync(storePath)) return defaultStore();
    const raw = fs.readFileSync(storePath, 'utf-8');
    const parsed = JSON.parse(raw);
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      leagues: Array.isArray(parsed.leagues) ? parsed.leagues : [],
      invites: Array.isArray(parsed.invites) ? parsed.invites : [],
      joinRequests: Array.isArray(parsed.joinRequests) ? parsed.joinRequests : [],
    };
  } catch {
    return defaultStore();
  }
}

export function writeStore(data, storePath = STORE_FILE) {
  const dir = path.dirname(storePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(storePath, JSON.stringify(data, null, 2), 'utf-8');
}

function toPublicUser(u) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    avatarColor: u.avatarColor,
    createdAt: u.createdAt,
  };
}

export function handleStoreRequest(method, urlPath, body, storePath = STORE_FILE) {
  const store = readStore(storePath);

  if (method === 'GET' && urlPath === '/snapshot') {
    return {
      status: 200,
      body: {
        users: store.users.map((u) => ({
          id: u.id,
          username: u.username,
          displayName: u.displayName,
          avatarColor: u.avatarColor,
        })),
        leagues: store.leagues,
        invites: store.invites,
        joinRequests: store.joinRequests,
      },
    };
  }

  if (method === 'POST' && urlPath === '/signup') {
    const username = normalizeUsername(body?.username);
    const displayName = String(body?.displayName || '').trim();
    const password = String(body?.password || '');

    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
      return {
        status: 400,
        body: { error: 'Username must be 3-20 characters (letters, numbers, or underscore).' },
      };
    }
    if (displayName.length < 2 || displayName.length > 32) {
      return {
        status: 400,
        body: { error: 'Display name must be 2-32 characters.' },
      };
    }
    if (password.length < 4) {
      return {
        status: 400,
        body: { error: 'Password must be at least 4 characters.' },
      };
    }
    if (store.users.some((u) => u.username === username)) {
      return {
        status: 409,
        body: { error: `Username @${username} is already taken. Try logging in instead.` },
      };
    }

    const user = {
      id: `usr_${crypto.randomUUID().slice(0, 8)}`,
      username,
      displayName,
      passwordHash: hashPassword(password),
      avatarColor: AVATAR_COLORS[store.users.length % AVATAR_COLORS.length],
      createdAt: new Date().toISOString(),
    };
    store.users.push(user);
    writeStore(store, storePath);
    return { status: 201, body: { user: toPublicUser(user) } };
  }

  if (method === 'POST' && urlPath === '/login') {
    const username = normalizeUsername(body?.username);
    const password = String(body?.password || '');
    const user = store.users.find((u) => u.username === username);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return {
        status: 401,
        body: { error: 'Invalid username or password.' },
      };
    }
    return { status: 200, body: { user: toPublicUser(user) } };
  }

  if (method === 'POST' && urlPath === '/leagues') {
    const name = String(body?.name || '').trim();
    const matchId = String(body?.matchId || '').trim();
    const ownerUserId = String(body?.ownerUserId || '').trim();
    const includeSimulatedFriends = Boolean(body?.includeSimulatedFriends);
    const inviteUsernames = Array.isArray(body?.inviteUsernames) ? body.inviteUsernames : [];

    const owner = store.users.find((u) => u.id === ownerUserId);
    if (!owner) {
      return { status: 404, body: { error: 'Owner account not found.' } };
    }
    if (name.length < 2 || name.length > 40) {
      return { status: 400, body: { error: 'League name must be 2-40 characters.' } };
    }
    if (!matchId) {
      return { status: 400, body: { error: 'Match ID is required.' } };
    }

    const league = {
      id: `lg_${crypto.randomUUID().slice(0, 8)}`,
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

    const createdInvites = [];
    for (const rawTarget of inviteUsernames) {
      const targetName = normalizeUsername(rawTarget);
      if (!targetName || targetName === owner.username) continue;
      const targetUser = store.users.find((u) => u.username === targetName);
      if (!targetUser) continue;
      const inv = {
        id: `inv_${crypto.randomUUID().slice(0, 8)}`,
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
      createdInvites.push(inv);
    }

    writeStore(store, storePath);
    return { status: 201, body: { league, invites: createdInvites } };
  }

  if (method === 'POST' && urlPath === '/invites') {
    const leagueId = String(body?.leagueId || '').trim();
    const fromUserId = String(body?.fromUserId || '').trim();
    const toUsername = normalizeUsername(body?.toUsername);

    const league = store.leagues.find((l) => l.id === leagueId);
    if (!league) {
      return { status: 404, body: { error: 'League not found.' } };
    }
    const sender = store.users.find((u) => u.id === fromUserId);
    if (!sender || !league.memberUserIds.includes(sender.id)) {
      return { status: 403, body: { error: 'Only league members can send invites.' } };
    }
    if (!toUsername) {
      return { status: 400, body: { error: 'Enter a friend username to invite.' } };
    }
    const target = store.users.find((u) => u.username === toUsername);
    if (!target) {
      return {
        status: 404,
        body: {
          error: `No registered user found for @${toUsername}. Ask your friend to sign up first!`,
        },
      };
    }
    if (league.memberUserIds.includes(target.id)) {
      return {
        status: 409,
        body: { error: `@${target.username} is already in ${league.name}.` },
      };
    }
    const alreadyPending = store.invites.find(
      (i) => i.leagueId === league.id && i.toUserId === target.id && i.status === 'pending',
    );
    if (alreadyPending) {
      return {
        status: 409,
        body: { error: `An invite to @${target.username} is already pending.` },
      };
    }

    const invite = {
      id: `inv_${crypto.randomUUID().slice(0, 8)}`,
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
    writeStore(store, storePath);
    return { status: 201, body: { invite } };
  }

  if (method === 'POST' && urlPath === '/invites/respond') {
    const inviteId = String(body?.inviteId || '').trim();
    const userId = String(body?.userId || '').trim();
    const action = body?.action === 'accept' ? 'accepted' : 'declined';

    const invite = store.invites.find((i) => i.id === inviteId);
    if (!invite) {
      return { status: 404, body: { error: 'Invite not found.' } };
    }
    if (invite.toUserId !== userId) {
      return { status: 403, body: { error: 'This invite belongs to another user.' } };
    }

    invite.status = action;
    if (action === 'accepted') {
      const league = store.leagues.find((l) => l.id === invite.leagueId);
      if (league && !league.memberUserIds.includes(userId)) {
        league.memberUserIds.push(userId);
      }
    }
    writeStore(store, storePath);
    return { status: 200, body: { invite } };
  }

  if (method === 'POST' && urlPath === '/leagues/team') {
    const leagueId = String(body?.leagueId || '').trim();
    const userId = String(body?.userId || '').trim();
    const team = body?.team;

    const league = store.leagues.find((l) => l.id === leagueId);
    if (!league) {
      return { status: 404, body: { error: 'League not found.' } };
    }
    if (!league.memberUserIds.includes(userId)) {
      return { status: 403, body: { error: 'Join the league before saving a team.' } };
    }
    if (!team || !Array.isArray(team.players) || team.players.length !== 11) {
      return { status: 400, body: { error: 'Team must contain 11 players.' } };
    }

    league.teamsByUser[userId] = {
      userId,
      matchId: league.matchId,
      players: team.players,
      captain: team.captain,
      viceCaptain: team.viceCaptain,
      locked: Boolean(team.locked),
      receiptHash: team.receiptHash,
      lockedAt: team.lockedAt,
    };
    writeStore(store, storePath);
    return { status: 200, body: { league } };
  }

  if (method === 'POST' && urlPath === '/leagues/chat') {
    const leagueId = String(body?.leagueId || '').trim();
    const userId = String(body?.userId || '').trim();
    const text = String(body?.text || '').trim();
    const overLabel = body?.overLabel ? String(body.overLabel) : undefined;

    const league = store.leagues.find((l) => l.id === leagueId);
    if (!league) {
      return { status: 404, body: { error: 'League not found.' } };
    }
    const sender = store.users.find((u) => u.id === userId);
    if (!sender || !league.memberUserIds.includes(userId)) {
      return { status: 403, body: { error: 'Only league members can chat.' } };
    }
    if (!text || text.length > 280) {
      return { status: 400, body: { error: 'Message must be 1-280 characters.' } };
    }

    const msg = {
      id: `msg_${crypto.randomUUID().slice(0, 8)}`,
      userId: sender.id,
      username: sender.username,
      displayName: sender.displayName,
      avatarColor: sender.avatarColor,
      text,
      overLabel,
      createdAt: new Date().toISOString(),
    };
    league.chatMessages.push(msg);
    if (league.chatMessages.length > 80) {
      league.chatMessages = league.chatMessages.slice(-80);
    }
    writeStore(store, storePath);
    return { status: 201, body: { message: msg } };
  }

  if (method === 'POST' && urlPath === '/join-requests') {
    const leagueId = String(body?.leagueId || '').trim();
    const requesterUserId = String(body?.requesterUserId || '').trim();

    const league = store.leagues.find((l) => l.id === leagueId);
    if (!league) {
      return { status: 404, body: { error: 'League not found.' } };
    }
    const requester = store.users.find((u) => u.id === requesterUserId);
    if (!requester) {
      return { status: 404, body: { error: 'User account not found.' } };
    }
    if (league.memberUserIds.includes(requester.id)) {
      return { status: 409, body: { error: `You are already a member of ${league.name}.` } };
    }
    const existingPending = store.joinRequests.find(
      (r) =>
        r.leagueId === league.id &&
        r.requesterUserId === requester.id &&
        r.status === 'pending',
    );
    if (existingPending) {
      return { status: 409, body: { error: 'You already have a pending join request for this league.' } };
    }

    const request = {
      id: `req_${crypto.randomUUID().slice(0, 8)}`,
      leagueId: league.id,
      leagueName: league.name,
      matchId: league.matchId,
      requesterUserId: requester.id,
      requesterUsername: requester.username,
      requesterDisplayName: requester.displayName,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    store.joinRequests.push(request);
    writeStore(store, storePath);
    return { status: 201, body: { joinRequest: request } };
  }

  if (method === 'POST' && urlPath === '/join-requests/respond') {
    const requestId = String(body?.requestId || '').trim();
    const ownerUserId = String(body?.ownerUserId || '').trim();
    const action = body?.action === 'approve' ? 'approved' : 'declined';

    const joinRequest = store.joinRequests.find((r) => r.id === requestId);
    if (!joinRequest) {
      return { status: 404, body: { error: 'Join request not found.' } };
    }
    const league = store.leagues.find((l) => l.id === joinRequest.leagueId);
    if (!league) {
      return { status: 404, body: { error: 'League not found.' } };
    }
    if (league.ownerUserId !== ownerUserId) {
      return { status: 403, body: { error: 'Only the league host can approve or decline join requests.' } };
    }

    joinRequest.status = action;
    if (action === 'approved') {
      if (!league.memberUserIds.includes(joinRequest.requesterUserId)) {
        league.memberUserIds.push(joinRequest.requesterUserId);
      }
      // Also mark any pending invite for this user+league as accepted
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
    writeStore(store, storePath);
    return { status: 200, body: { joinRequest, league } };
  }

  return { status: 404, body: { error: 'Unknown store endpoint' } };
}

export function createViteStorePlugin() {
  return {
    name: 'league-live-local-store',
    configureServer(server) {
      server.middlewares.use('/api/store', (req, res, next) => {
        const reqUrl = (req.url || '/').split('?')[0];
        const method = (req.method || 'GET').toUpperCase();

        if (method === 'GET') {
          const out = handleStoreRequest('GET', reqUrl, null);
          res.statusCode = out.status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(out.body));
          return;
        }

        if (method === 'POST') {
          let raw = '';
          req.on('data', (chunk) => {
            raw += chunk;
          });
          req.on('end', () => {
            let parsed = {};
            try {
              parsed = raw ? JSON.parse(raw) : {};
            } catch {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'Invalid JSON body.' }));
              return;
            }
            const out = handleStoreRequest('POST', reqUrl, parsed);
            res.statusCode = out.status;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(out.body));
          });
          return;
        }

        next();
      });
    },
  };
}
