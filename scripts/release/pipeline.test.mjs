/**
 * End-to-end simulation of release.yml: the real job graph, `needs` and `if:` expressions are
 * evaluated with GitHub's semantics, and the real action output names are derived the way
 * release-please-action sets them. Nothing is published.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { classifyOutcome, isFullyReleased, releaseExpected } from './stages.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const { jobs } = parse(read('.github/workflows/release.yml'));
const [PACKAGE_PATH] = Object.keys(JSON.parse(read('release-please-config.json')).packages);

const SHA = 'a'.repeat(40);

/** Mirrors `outputReleases` / `setPathOutput` of googleapis/release-please-action. */
function actionOutputs({ released }) {
  const outputs = { releases_created: String(released) };
  if (!released) return outputs;
  const set = (key, value) =>
    (outputs[PACKAGE_PATH === '.' ? key : `${PACKAGE_PATH}--${key}`] = value);
  set('release_created', 'true');
  set('tag_name', 'v1.7.0');
  set('sha', SHA);
  return outputs;
}

/** Evaluates the subset of the GitHub expression language this workflow uses. */
function evaluate(expression, context) {
  const js = expression
    .replace(/^\$\{\{|\}\}$/g, '')
    .replaceAll("steps.rp.outputs['", "steps.rp.outputs?.['")
    .replace(/==/g, '===')
    .replace(/!===/g, '!==');
  const names = Object.keys(context);
  return new Function(...names, `return (${js});`)(...names.map((n) => context[n]));
}

const ancestors = (name, seen = new Set()) => {
  for (const need of [jobs[name].needs ?? []].flat()) {
    seen.add(need);
    ancestors(need, seen);
  }
  return seen;
};

/**
 * @param {{event?: 'push'|'workflow_dispatch', released?: boolean, fail?: Record<string, boolean>,
 *   publishStatus?: string}} scenario
 */
function simulate({ event = 'push', released = false, fail = {}, publishStatus } = {}) {
  const results = {};
  const github = {
    event_name: event,
    repository: 'Andersseen/angular-movement',
    ref: 'refs/heads/main',
  };
  const rp = actionOutputs({ released });
  // Declaration order is a topological order in this workflow.
  for (const [name, job] of Object.entries(jobs)) {
    if (name === 'report') continue;
    const needs = Object.fromEntries([job.needs ?? []].flat().map((n) => [n, results[n]]));
    const condition = job.if?.trim();
    const hasStatusFunction = /\b(always|cancelled|success|failure)\(\)/.test(condition ?? '');
    // Without a status function GitHub requires every ancestor to have succeeded.
    const implicit =
      hasStatusFunction || [...ancestors(name)].every((a) => results[a].result === 'success');
    const runs =
      implicit &&
      (condition === undefined ||
        evaluate(condition, { github, needs, always: () => true, cancelled: () => false }));
    const outputs = {};
    if (runs) {
      for (const [key, expr] of Object.entries(job.outputs ?? {})) {
        if (name !== 'prepare') continue;
        outputs[key] = evaluate(expr, { steps: { rp: { outputs: rp } } }) ?? '';
      }
      if (name === 'publish') outputs.status = publishStatus ?? 'published';
    }
    const result = !runs ? 'skipped' : fail[name] ? 'failure' : 'success';
    results[name] = { result, outputs };
  }
  return results;
}

const RELEASE_CHAIN = [
  'resolve',
  'package',
  'quality',
  'consumer',
  'consumer-runtime',
  'publish',
  'registry-acceptance',
  'finalize',
];
const outcomeOf = (needs, eventName, commitMessage = '') =>
  classifyOutcome(needs, { expected: releaseExpected({ eventName, commitMessage, needs }) });
const MERGED =
  'Merge pull request #116 from Andersseen/release-please--branches--main--components--angular-movement';

describe('release pipeline simulation', () => {
  it('reads release-please outputs under the package path prefix', () => {
    const needs = simulate({ released: true });
    assert.equal(needs.prepare.outputs.release_created, 'true');
    assert.equal(needs.prepare.outputs.tag_name, 'v1.7.0');
    assert.equal(needs.prepare.outputs.sha, SHA);
  });

  it('ordinary push or new Release PR: prepare only, no publish, and that is fine', () => {
    const needs = simulate();
    assert.equal(needs.prepare.result, 'success');
    for (const job of RELEASE_CHAIN) assert.equal(needs[job].result, 'skipped', job);
    assert.equal(outcomeOf(needs, 'push', 'feat: something'), null);
  });

  it('merged Release PR: the whole chain runs to completion', () => {
    const needs = simulate({ released: true });
    for (const job of RELEASE_CHAIN) assert.equal(needs[job].result, 'success', job);
    assert.equal(outcomeOf(needs, 'push', MERGED), 'complete');
  });

  it('workflow_dispatch recovery: runs although prepare is skipped', () => {
    const needs = simulate({ event: 'workflow_dispatch' });
    assert.equal(needs.prepare.result, 'skipped');
    for (const job of RELEASE_CHAIN) assert.equal(needs[job].result, 'success', job);
    assert.equal(outcomeOf(needs, 'workflow_dispatch'), 'complete');
  });

  it('a prepare-only run of a merged Release PR is reported incomplete, never green', () => {
    // The historical failure (existing tag and draft, or the wrong output name).
    const needs = simulate({ released: false });
    assert.equal(outcomeOf(needs, 'push', MERGED), 'incomplete');
    assert.equal(outcomeOf(needs, 'push', 'chore(release): angular-movement v1.7.0'), 'incomplete');
  });

  it('a duplicate Release PR merged after its release is reported as already released', () => {
    const needs = simulate({ released: false });
    const expected = releaseExpected({ eventName: 'push', commitMessage: MERGED, needs });
    assert.equal(classifyOutcome(needs, { expected, alreadyReleased: true }), 'released');
    // Never when release-please says it created a release, or when a job of the chain failed.
    const created = simulate();
    created.prepare.outputs.releases_created = 'true';
    assert.equal(classifyOutcome(created, { expected: true, alreadyReleased: true }), 'incomplete');
    const blocked = simulate({ released: true, fail: { publish: true } });
    assert.notEqual(
      classifyOutcome(blocked, { expected: true, alreadyReleased: true }),
      'released',
    );
  });

  it('already released means npm latest and a published GitHub Release, both', () => {
    const npm = { versionExists: true, latest: '1.7.0' };
    const release = { isDraft: false, isPrerelease: false, tagName: 'v1.7.0' };
    assert.equal(isFullyReleased({ version: '1.7.0', npm, release }), true);
    assert.equal(isFullyReleased({ version: '1.7.0', npm, release: null }), false);
    assert.equal(
      isFullyReleased({ version: '1.7.0', npm, release: { ...release, isDraft: true } }),
      false,
    );
    assert.equal(
      isFullyReleased({ version: '1.7.0', npm: { versionExists: true, latest: '1.2.0' }, release }),
      false,
    );
    assert.equal(isFullyReleased({ version: '1.7.0', npm: null, release }), false);
  });

  it('a release created but not recognised is also incomplete', () => {
    const needs = simulate();
    needs.prepare.outputs.releases_created = 'true';
    assert.equal(outcomeOf(needs, 'push', 'anything'), 'incomplete');
  });

  for (const [job, outcome] of [
    ['quality', 'validation'],
    ['consumer-runtime', 'validation'],
    ['registry-acceptance', 'registry'],
    ['finalize', 'finalization'],
  ]) {
    it(`a failed ${job} stops the chain and reports "${outcome}"`, () => {
      const needs = simulate({ released: true, fail: { [job]: true } });
      assert.equal(outcomeOf(needs, 'push', MERGED), outcome);
      if (job !== 'finalize') assert.equal(needs.finalize.result, 'skipped');
      if (job === 'quality') assert.equal(needs.publish.result, 'skipped');
    });
  }

  it('missing npm authorization is its own outcome and nothing is finalized', () => {
    const needs = simulate({
      released: true,
      fail: { publish: true },
      publishStatus: 'auth-blocked',
    });
    assert.equal(outcomeOf(needs, 'push', MERGED), 'auth');
    assert.equal(needs.finalize.result, 'skipped');
  });

  it('an already published version still goes through registry acceptance', () => {
    const needs = simulate({ event: 'workflow_dispatch', publishStatus: 'already-published' });
    assert.equal(needs['registry-acceptance'].result, 'success');
    assert.equal(needs.finalize.result, 'success');
  });

  it('report always runs', () => {
    assert.match(jobs.report.if, /^always\(\)/);
    assert.deepEqual(
      [...jobs.report.needs].sort(),
      Object.keys(jobs)
        .filter((j) => j !== 'report')
        .sort(),
    );
  });
});
