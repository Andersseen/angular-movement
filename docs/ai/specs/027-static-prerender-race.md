# Spec 027 — Static prerender race

**Status**: in progress

## Problem

The post-merge CI run for #134 produced a malformed prerender of `/demos/orchestration`. Its
production artifact failed the existing HTML gate. The previous PR built the same source tree
successfully. Analog 2.9.1 shares compiler output across concurrent client and SSR builds, and
its Angular Vite plugin clears that output when either build ends.

## Scope

Raise the site build's Analog platform minimum to a patch that waits for both environments before
clearing the compilation. Run the existing HTML checks before every production build can be
deployed. Keep the browser checks and the library version.

## Acceptance criteria

- [x] The resolved Angular Vite plugin contains the concurrent build cleanup fix (2.9.8).
- [ ] The production build passes the static HTML checks, including the orchestration route.
- [ ] GitHub CI passes on the fix PR.

## Implementation plan

1. Update `package.json` and regenerate `pnpm-lock.yaml` for the Analog platform dependency.
2. Run `scripts/check-static-site.mjs` after site finalization in `build:prod`.
3. Run the existing PR checks and record the result in `docs/ai/STATE.md`.
