import { compareVersions, parseVersion } from './semver.mjs';

const TITLE = /^chore\(release\): angular-movement v(\d+\.\d+\.\d+)$/;

/**
 * Decides whether the open Release PR may be prepared (changelog folded, metadata pushed).
 *
 * A Release PR must propose a version above the one main already records as released. One that
 * does not is a duplicate left behind by a race: a release-please run started by an earlier push
 * was still rewriting the release branch when the Release PR it was updating got merged, could not
 * reopen it, and published the branch as a new PR (#132 proposed 1.7.0 after 1.7.0 was released).
 * Preparing or merging such a PR releases nothing and makes the run look like a failed release.
 *
 * @param {{ title: string, releasedVersion: string }} input
 * @returns {{ ok: true, version: string } | { ok: false, version: string | null, reason: string }}
 */
export function checkReleasePr({ title, releasedVersion }) {
  const match = TITLE.exec((title ?? '').trim());
  if (!match) {
    return {
      ok: false,
      version: null,
      reason: `"${title}" is not a Release PR title (chore(release): angular-movement vX.Y.Z).`,
    };
  }
  const version = match[1];
  if (!parseVersion(releasedVersion ?? '')) {
    return {
      ok: false,
      version,
      reason: `Main records no valid released version ("${releasedVersion}").`,
    };
  }
  if (compareVersions(version, releasedVersion) <= 0) {
    return {
      ok: false,
      version,
      reason:
        `The open Release PR proposes v${version}, but main already released v${releasedVersion}. ` +
        'It is a stale duplicate: close it without merging and delete its branch ' +
        '(docs/RELEASING.md, "Stale duplicate Release PR"). The next push recreates a correct one.',
    };
  }
  return { ok: true, version };
}
