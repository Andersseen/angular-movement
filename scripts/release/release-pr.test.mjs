import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkReleasePr } from './release-pr.mjs';

describe('checkReleasePr', () => {
  it('accepts a Release PR above the released version', () => {
    assert.deepEqual(
      checkReleasePr({
        title: 'chore(release): angular-movement v1.8.0',
        releasedVersion: '1.7.0',
      }),
      { ok: true, version: '1.8.0' },
    );
    assert.equal(
      checkReleasePr({ title: 'chore(release): angular-movement v1.7.1', releasedVersion: '1.7.0' })
        .ok,
      true,
    );
  });

  it('rejects the duplicate left by the #121/#132 race (same version as released)', () => {
    const result = checkReleasePr({
      title: 'chore(release): angular-movement v1.7.0',
      releasedVersion: '1.7.0',
    });
    assert.equal(result.ok, false);
    assert.equal(result.version, '1.7.0');
    assert.match(result.reason, /stale duplicate/);
    assert.match(result.reason, /close it without merging/);
  });

  it('rejects a Release PR below the released version', () => {
    assert.equal(
      checkReleasePr({ title: 'chore(release): angular-movement v1.6.2', releasedVersion: '1.7.0' })
        .ok,
      false,
    );
  });

  it('fails closed on an unrecognised title or manifest', () => {
    assert.equal(
      checkReleasePr({ title: 'chore(main): release 1.8.0', releasedVersion: '1.7.0' }).ok,
      false,
    );
    assert.equal(checkReleasePr({ title: undefined, releasedVersion: '1.7.0' }).ok, false);
    assert.equal(
      checkReleasePr({ title: 'chore(release): angular-movement v1.8.0', releasedVersion: '' }).ok,
      false,
    );
  });
});
