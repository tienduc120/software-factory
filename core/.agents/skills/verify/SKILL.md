---
name: verify
description: Check a change and fix what fails without weakening any check. Use before committing, before marking a PR ready, and when CI fails.
---

# Verify

1. Run the tests your change touches, with the command in `standards/stack.md` (`pnpm test --changed main` in the TypeScript stack). The full gate runs once, in CI, when the PR is marked ready; run it locally only to reproduce a CI failure, or when the project has no CI.
2. When something fails, read the first error and fix its cause in the code or the test.
   - Never edit lint, compiler, test, or coverage config, `eslint-rules/`, `standards/`, CI workflows, or agent config to get green. Never add suppression comments.
   - Coverage below the gate means behavior without a test. Add a test that fails if that behavior breaks, never a test that only raises the number.
   - A test that passes and fails without code changes is flaky. Report it; don't rerun until it passes.
3. Run the same command again until it passes. Keep the command and the last lines of its output as evidence.
4. For a failing CI run: `gh pr checks <number>` to find it, `gh run view <run-id> --log-failed` to read it, then reproduce that one failure locally before changing code. Push once, with every fix in it: each push to a ready PR runs the full gate again.
