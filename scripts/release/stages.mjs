/**
 * Failure vocabulary for the release pipeline. Every thrown `ReleaseError` carries the stage it
 * belongs to so the final report can say *what* failed instead of a bare "release failed".
 */
export const STAGES = Object.freeze({
  preparation: 'Release preparation failed',
  validation: 'Release validation failed',
  auth: 'Authentication/setup blocked',
  publish: 'npm publication failed',
  registry: 'Published package failed registry acceptance — maintainer intervention required',
  finalization: 'npm publication succeeded but GitHub Release finalization failed',
  incomplete: 'Release incomplete — nothing may be assumed published',
  complete: 'Release fully completed',
});

export class ReleaseError extends Error {
  /** @param {keyof typeof STAGES} stage */
  constructor(stage, message) {
    super(message);
    this.name = 'ReleaseError';
    this.stage = stage;
  }
}

const RELEASE_COMMIT = /^chore\(release\): angular-movement v\d+\.\d+\.\d+/;
const RELEASE_MERGE = /release-please--branches--main--components--angular-movement/;

/**
 * Was this run supposed to publish? Decided independently of the job results, so a pipeline that
 * skipped everything cannot look like one that had nothing to do.
 */
export function releaseExpected({ eventName, commitMessage = '', needs = {} }) {
  if (eventName === 'workflow_dispatch') return true;
  if (needs.prepare?.outputs?.releases_created === 'true') return true;
  const subject = commitMessage.split('\n')[0];
  return RELEASE_COMMIT.test(subject) || RELEASE_MERGE.test(subject);
}

/**
 * Collapses the `needs` results of the release workflow into one outcome.
 * @param {Record<string, {result: string, outputs?: Record<string, string>}>} needs
 */
export function classifyOutcome(needs, { expected = false } = {}) {
  const result = (job) => needs[job]?.result ?? 'skipped';
  const failed = (job) => ['failure', 'cancelled'].includes(result(job));
  const publishStatus = needs.publish?.outputs?.status ?? '';

  if (failed('prepare') || failed('resolve')) return 'preparation';
  if (['package', 'quality', 'consumer', 'consumer-runtime'].some(failed)) return 'validation';
  if (failed('publish')) return publishStatus === 'auth-blocked' ? 'auth' : 'publish';
  if (failed('registry-acceptance')) return 'registry';
  if (failed('finalize')) return 'finalization';
  if (result('finalize') === 'success') return 'complete';
  // Nothing failed and nothing finished: fine for an ordinary push, never for a release.
  return expected || result('resolve') === 'success' ? 'incomplete' : null;
}

export function renderReport(needs, options) {
  const outcome = classifyOutcome(needs, options);
  const lines = ['## Release pipeline', '', '| Job | Result |', '| --- | --- |'];
  for (const [job, value] of Object.entries(needs)) lines.push(`| ${job} | ${value.result} |`);
  lines.push('');
  if (outcome === null) lines.push('No release was attempted in this run.');
  else lines.push(`**${STAGES[outcome]}.**`);
  if (outcome === 'incomplete') {
    lines.push(
      '',
      'Recover with `gh workflow run release.yml --ref main -f tag=vX.Y.Z` after reading docs/RELEASING.md.',
    );
  }
  return { outcome, markdown: lines.join('\n') };
}
