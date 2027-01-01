---
name: review-pr
description: Review a pull request, branch, or local diff against standards/review-rubric.md. Use when asked to review code or a PR.
---

# Review a pull request

The reviewer is never the author, so this runs in a fresh context: the `reviewer` subagent in Claude Code, a new session elsewhere.

1. Read the change, what was already said about it, and the issue behind it: `gh pr view <number> --comments` and `gh pr diff <number>`, or `git diff main...HEAD`.
2. Read `standards/review-rubric.md` and the standards AGENTS.md lists for the areas the diff touches. Check every blocker, then the majors.
3. Print the report in the rubric's format. Never post it on GitHub.
