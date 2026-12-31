# Roadmap

What comes next. What has shipped is in the [changelog](CHANGELOG.md), and why it was built that way is
in the [specs](docs/ai/specs). Nothing here has a date or is a promise: an item starts when its spec is
approved, and it can be dropped if the evidence does not support it.

The public API is frozen for `1.x`. New work goes first into making the current directives predictable,
and only then into new ones.

## Next

- **Checks that need people and hardware:** VoiceOver and NVDA sessions, iOS and Android devices.

## Experimental APIs

`moveLayout`, `moveDrag`, `moveSmoothScroll`, `moveTarget`, `moveTrigger` and `injectMotionScope` stay
experimental until real applications confirm their shape. Each will be promoted, changed or removed
with its reasons in the changelog.

## Ideas, not started

- Route transitions with Angular's Router and View Transitions, starting with recipes.
- Visual regression tests for selected demos.
- More examples of complete screens: dashboards, SaaS applications, mobile.

## 2.0

There is no plan for one. It happens only if a breaking change is worth its migration cost; the
criteria are in the [2.0 study](docs/v2/README.md).
