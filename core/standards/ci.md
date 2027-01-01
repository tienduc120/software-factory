# CI

## One full check per change

`main` accepts changes only through a pull request that passes the required check `ci-passed` (`ci.yml`). It proves that the gate from `standards/stack.md` passes, that the title, which becomes the squash commit, is a Conventional Commit, and that agent skills are in sync.

| When                      | What runs                                                          |
| ------------------------- | ------------------------------------------------------------------ |
| While working             | the tests your change touches (`standards/stack.md`)               |
| Commit                    | format and lint of the staged files, and the commit message        |
| Push                      | only the guard that refuses a push to `main`                       |
| Draft pull request        | nothing                                                            |
| Pull request marked ready | the full gate, once, and again only when new commits are pushed    |
| After the merge           | nothing: GitHub checks the pull request already merged with `main` |

- Work in a draft and mark the pull request ready when it is finished. Each push to a ready pull request pays for the full gate again.
- When the check fails, reproduce that one failure locally, then push once with every fix in it.
- After changing the title, rerun the job; it reads the current title. After changing the base branch, close and reopen the pull request; the change alone starts no run.
- Two pull requests can each pass and still break `main` together. Before you merge one that is far behind, update its branch, which runs the check again.
- A project without a CI budget runs the gate locally once, before the merge, and pastes its output under Evidence.
- Keep the check in one job. GitHub bills every job by the started minute and sets each one up from nothing.
- The ruleset and repository settings come from the factory's `setup-github` script, not from clicks in the settings page.

## Review

An agent reviews a change once, before it is marked ready: the `review-pr` skill in a fresh context, so the reviewer is never the author. Fix the blockers, then mark it ready. A human merges.

## Writing workflows

- Every workflow and job sets `permissions:` to the minimum it needs. The workflow default is `{}` or `contents: read`.
- Every job sets `timeout-minutes`.
- Third-party actions are pinned to a full commit SHA with the version in a comment. Dependabot keeps the pins current.
- `actions/checkout` uses `persist-credentials: false` unless a later step must push.
- Untrusted text (PR titles, bodies, comments, branch names) reaches scripts only through `env:`, never as `${{ }}` inside `run:`.
- Never use `pull_request_target` with a checkout of the pull request's code.
- A job triggered by `workflow_run` works on the exact commit that ran (`workflow_run.head_sha`) and stops if the branch has moved on.
- No `paths:` filters on workflows that produce required checks: a check that never starts blocks the pull request forever. Filter inside the job instead.
- Concurrency groups cancel superseded runs for the same pull request, except runs that may be pushing.
