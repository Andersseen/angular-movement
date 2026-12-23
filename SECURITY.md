# Security Policy

angular-movement is a client-side Angular animation library. Security reports are still welcome,
especially for issues that could affect package integrity, supply chain safety, or unsafe DOM
behavior.

## Supported versions

| Version of `angular-movement`                  | Security fixes |
| ---------------------------------------------- | -------------- |
| The latest published minor of the latest major | Yes            |
| Anything older                                 | No, upgrade    |

The latest version is the one npm serves by default:

```bash
npm view angular-movement version
```

Fixes ship as a new release on that line and are not backported. Within a major version, upgrading to
the latest minor is backwards compatible (see
[API stability](README.md#-api-stability)). This table names no version on purpose, so it cannot go out
of date.

## Reporting a vulnerability

Please do not open a public issue for a suspected vulnerability.

Use GitHub Security Advisories if enabled for the repository. If that is not available, contact the
maintainer through the email or private contact method listed on the GitHub repository.

Include:

- A clear description of the issue.
- Steps to reproduce.
- A minimal example if possible.
- The affected version.
- Any known workaround.

## Response expectations

The maintainer will try to acknowledge valid reports within 7 days and coordinate a fix or
disclosure timeline depending on severity.
