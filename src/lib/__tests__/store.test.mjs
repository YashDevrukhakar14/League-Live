import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { handleStoreRequest } from '../../../server/store.mjs';

const tempDirs = [];

function makeTempStorePath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'll-store-'));
  tempDirs.push(dir);
  return path.join(dir, 'store.json');
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe('multi-user auth, league creation, and username invites (server store)', () => {
  it('supports signup, login, creating a league, inviting by username, accepting, saving XI, and chatting', () => {
    const storeFile = makeTempStorePath();

    const u1Res = handleStoreRequest(
      'POST',
      '/signup',
      { username: 'arjun', displayName: 'Arjun', password: 'secret' },
      storeFile,
    );
    expect(u1Res.status).toBe(201);
    const arjun = u1Res.body.user;

    const u2Res = handleStoreRequest(
      'POST',
      '/signup',
      { username: 'riya', displayName: 'Riya', password: 'secret2' },
      storeFile,
    );
    expect(u2Res.status).toBe(201);
    const riya = u2Res.body.user;

    const dupRes = handleStoreRequest(
      'POST',
      '/signup',
      { username: 'Arjun', displayName: 'Arjun 2', password: 'pass' },
      storeFile,
    );
    expect(dupRes.status).toBe(409);

    expect(
      handleStoreRequest('POST', '/login', { username: 'riya', password: 'wrong' }, storeFile)
        .status,
    ).toBe(401);
    expect(
      handleStoreRequest('POST', '/login', { username: 'riya', password: 'secret2' }, storeFile)
        .status,
    ).toBe(200);

    const lgRes = handleStoreRequest(
      'POST',
      '/leagues',
      {
        name: 'Hostel IPL Crew',
        matchId: 'sample_01',
        ownerUserId: arjun.id,
        includeSimulatedFriends: false,
        inviteUsernames: [],
      },
      storeFile,
    );
    expect(lgRes.status).toBe(201);
    const league = lgRes.body.league;
    expect(league.memberUserIds).toEqual([arjun.id]);

    const badInv = handleStoreRequest(
      'POST',
      '/invites',
      { leagueId: league.id, fromUserId: arjun.id, toUsername: 'nobody' },
      storeFile,
    );
    expect(badInv.status).toBe(404);

    const invRes = handleStoreRequest(
      'POST',
      '/invites',
      { leagueId: league.id, fromUserId: arjun.id, toUsername: '@riya' },
      storeFile,
    );
    expect(invRes.status).toBe(201);
    const invite = invRes.body.invite;
    expect(invite.toUserId).toBe(riya.id);

    const accRes = handleStoreRequest(
      'POST',
      '/invites/respond',
      { inviteId: invite.id, userId: riya.id, action: 'accept' },
      storeFile,
    );
    expect(accRes.status).toBe(200);

    const players11 = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'P9', 'P10', 'P11'];
    const teamRes = handleStoreRequest(
      'POST',
      '/leagues/team',
      {
        leagueId: league.id,
        userId: riya.id,
        team: {
          players: players11,
          captain: 'P1',
          viceCaptain: 'P2',
          locked: true,
          receiptHash: 'LL-TEST1234',
          lockedAt: '17:10:00',
        },
      },
      storeFile,
    );
    expect(teamRes.status).toBe(200);

    const chatRes = handleStoreRequest(
      'POST',
      '/leagues/chat',
      { leagueId: league.id, userId: arjun.id, text: 'Welcome @riya!' },
      storeFile,
    );
    expect(chatRes.status).toBe(201);

    const snap = handleStoreRequest('GET', '/snapshot', null, storeFile);
    expect(snap.status).toBe(200);
    const updatedLeague = snap.body.leagues[0];
    expect(updatedLeague.memberUserIds).toEqual([arjun.id, riya.id]);
    expect(updatedLeague.chatMessages).toHaveLength(1);
    expect(updatedLeague.teamsByUser[riya.id].captain).toBe('P1');

    // 6. A brand new user (@neha) discovers the league and sends a join request
    const u3Res = handleStoreRequest(
      'POST',
      '/signup',
      { username: 'neha', displayName: 'Neha', password: 'secret3' },
      storeFile,
    );
    expect(u3Res.status).toBe(201);
    const neha = u3Res.body.user;

    const jrRes = handleStoreRequest(
      'POST',
      '/join-requests',
      { leagueId: league.id, requesterUserId: neha.id },
      storeFile,
    );
    expect(jrRes.status).toBe(201);
    const joinReq = jrRes.body.joinRequest;
    expect(joinReq.status).toBe('pending');

    // Non-host cannot approve
    const forbiddenApprove = handleStoreRequest(
      'POST',
      '/join-requests/respond',
      { requestId: joinReq.id, ownerUserId: riya.id, action: 'approve' },
      storeFile,
    );
    expect(forbiddenApprove.status).toBe(403);

    // Host (@arjun) approves @neha
    const approveRes = handleStoreRequest(
      'POST',
      '/join-requests/respond',
      { requestId: joinReq.id, ownerUserId: arjun.id, action: 'approve' },
      storeFile,
    );
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.joinRequest.status).toBe('approved');
    expect(approveRes.body.league.memberUserIds).toEqual([arjun.id, riya.id, neha.id]);
  });
});
