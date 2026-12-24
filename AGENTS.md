# Project rules

- Verify with `pnpm ci:check` on Node 26. The packed consumer test needs registry access or cached dependencies. It does not run GitHub Actions or publish to npm.
- PR titles use Conventional Commits, because release-please reads the squash commit subject.
- Before adding a rule, check native Oxlint capabilities. Add valid alternatives and false-positive cases through the RuleTester integration, a probe in `test/dist.test.mjs`, and a row in the README rule catalog (a test checks it).
- Pilot a new policy alone in a consumer and run that consumer's checks before wider adoption.
- Before adding a script file or a package script that runs one, use an existing tool's flag or config, a maintained plugin, a one-line native command, or a test in the existing runner. A custom script is the last resort: its first comment names the native option it couldn't use and why, it has a test, and the PR quotes that comment.
- Prefer a well-maintained library, starting with existing dependencies, over hand-written general-purpose code. A PR says why it adds a dependency, or names the library it passed over and why.
- A new test needs a specific behavior, a credible mistake it catches, and an independently justified expected result. Test contracts, not internal structure, and don't repeat implementation logic in assertions or mocks. Never delete or weaken a failing test to make the suite pass.
