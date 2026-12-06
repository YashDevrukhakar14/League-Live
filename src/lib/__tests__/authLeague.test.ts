import { describe, expect, it } from 'vitest';
import { buildCustomLeagueMembers } from '../league';
import type { CustomLeague, MatchData, PublicDirectoryUser, UserAccount } from '../../types/match';

describe('buildCustomLeagueMembers', () => {
  it('builds real members with their saved XIs and excludes simulated bots when disabled', () => {
    const players11 = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'P9', 'P10', 'P11'];
    const arjun: UserAccount = {
      id: 'u1',
      username: 'arjun',
      displayName: 'Arjun',
      avatarColor: '#0EA5E9',
      createdAt: '2026-12-06T00:00:00Z',
    };
    const directory: PublicDirectoryUser[] = [
      { id: 'u1', username: 'arjun', displayName: 'Arjun', avatarColor: '#0EA5E9' },
      { id: 'u2', username: 'riya', displayName: 'Riya', avatarColor: '#EC4899' },
    ];
    const league: CustomLeague = {
      id: 'lg_1',
      name: 'Hostel IPL Crew',
      matchId: 'sample_01',
      ownerUserId: 'u1',
      ownerUsername: 'arjun',
      memberUserIds: ['u1', 'u2'],
      includeSimulatedFriends: false,
      teamsByUser: {
        u2: {
          userId: 'u2',
          matchId: 'sample_01',
          players: players11,
          captain: 'P1',
          viceCaptain: 'P2',
          locked: true,
        },
      },
      chatMessages: [],
      createdAt: '2026-12-06T00:00:00Z',
    };
    const mockMatch: MatchData = {
      id: 'sample_01',
      source: 'synthetic sample',
      title: 'A vs B',
      venue: 'Wankhede',
      date: '2026-04-12',
      inningsOrder: ['Team A', 'Team B'],
      firstInningsScore: '180/5',
      secondInningsScore: '181/4',
      target: 181,
      winner: 'Team B',
      resultText: 'Team B won',
      balls: [],
      teams: {
        'Team A': {
          short: 'TA',
          color: '#0284C7',
          players: players11.slice(0, 6).map((n, i) => ({ id: `a${i}`, name: n, role: 'BAT' })),
        },
        'Team B': {
          short: 'TB',
          color: '#E11D48',
          players: players11.slice(6).map((n, i) => ({ id: `b${i}`, name: n, role: 'BOWL' })),
        },
      },
    };

    const members = buildCustomLeagueMembers(league, arjun, directory, mockMatch);
    expect(members).toHaveLength(2);
    expect(members.every((m) => !m.isSimulated)).toBe(true);
    expect(members.find((m) => m.id === 'u2')?.captain).toBe('P1');

    const withBots = buildCustomLeagueMembers(
      { ...league, includeSimulatedFriends: true },
      arjun,
      directory,
      mockMatch,
    );
    expect(withBots).toHaveLength(8);
    expect(withBots.filter((m) => m.isSimulated)).toHaveLength(6);
  });
});
