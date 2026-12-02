import { describe, expect, it } from 'vitest';
import { infosVersion } from './version.mjs';

describe('infosVersion', () => {
  it('préfère le commit Vercel', () =>
    expect(infosVersion({ env: { VERCEL_GIT_COMMIT_SHA: 'abc1234def' }, gitHead: () => 'zzz', maintenant: new Date('2026-12-02T10:00:00Z') })).toEqual({
      commit: 'abc1234def',
      construitLe: '2026-12-02T10:00:00.000Z',
    }));
  it('sinon git', () => expect(infosVersion({ env: {}, gitHead: () => 'f00ba12\n', maintenant: new Date(0) }).commit).toBe('f00ba12'));
  it('sinon inconnu', () =>
    expect(
      infosVersion({
        env: {},
        gitHead: () => {
          throw new Error('pas de git');
        },
        maintenant: new Date(0),
      }).commit,
    ).toBe('inconnu'));
});
