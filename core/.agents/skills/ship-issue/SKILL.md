---
name: ship-issue
description: Take a GitHub issue to a reviewed pull request with evidence. Use when asked to implement, fix, or ship an issue by number or link.
---

# Ship an issue

1. Read the issue and its comments. If it has no acceptance criteria, write them as EARS sentences (`standards/workflow.md`) at the top of the PR description. If it is ambiguous in a way that changes the design, stop and ask.
2. Pick the path in `standards/workflow.md`. A spec or an ADR goes up as its own draft PR, and you stop until a human approves it.
3. Branch from an up-to-date `main`: `agent/<issue>-<short-slug>`.
4. For each acceptance criterion, write a test that fails, then the code that makes it pass.
5. Open a draft PR (`standards/git.md`) with the evidence for each criterion.
6. Have it reviewed once in a fresh context with the `review-pr` skill, and fix the blockers.
7. Mark it ready when the definition of done in AGENTS.md is met. That starts CI.
8. Done when `ci-passed` is green. Report the PR link, the decisions you made, and what you left out. A human merges.
