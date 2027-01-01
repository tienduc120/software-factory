// Only checks reported by GitHub Actions can satisfy the ruleset, so no other app can fake them.
export const GITHUB_ACTIONS_APP_ID = 15368;
export const REPOSITORY_ADMIN_ROLE_ID = 5;
export const RULESET_NAME = 'protect-main';
export const REQUIRED_CHECK = 'ci-passed';

const REPO_FORMAT = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;

export function parseRepo(repo) {
  if (!REPO_FORMAT.test(repo ?? '')) {
    throw new Error(`Invalid repository "${repo}". Use owner/name, e.g. octocat/my-service.`);
  }
  return repo;
}

/**
 * With no second reviewer, approvals stay at 0: GitHub never lets authors approve their own
 * pull request, and the required check still gates every merge.
 */
export function buildRuleset({ approvals = 0 } = {}) {
  const hasReviewers = approvals > 0;
  return {
    name: RULESET_NAME,
    target: 'branch',
    enforcement: 'active',
    conditions: { ref_name: { include: ['~DEFAULT_BRANCH'], exclude: [] } },
    // Admins can merge a PR whose checks can't run (a GitHub outage, say); direct pushes stay blocked.
    bypass_actors: [
      {
        actor_id: REPOSITORY_ADMIN_ROLE_ID,
        actor_type: 'RepositoryRole',
        bypass_mode: 'pull_request',
      },
    ],
    rules: [
      { type: 'deletion' },
      { type: 'non_fast_forward' },
      { type: 'required_linear_history' },
      {
        type: 'pull_request',
        parameters: {
          required_approving_review_count: approvals,
          dismiss_stale_reviews_on_push: true,
          require_code_owner_review: hasReviewers,
          require_last_push_approval: hasReviewers,
          required_review_thread_resolution: true,
          allowed_merge_methods: ['squash'],
        },
      },
      {
        type: 'required_status_checks',
        parameters: {
          // Not strict: requiring an up-to-date branch would rerun CI on every open PR after each
          // merge. Two PRs that only break together show up in the next PR's run.
          strict_required_status_checks_policy: false,
          do_not_enforce_on_create: false,
          required_status_checks: [
            { context: REQUIRED_CHECK, integration_id: GITHUB_ACTIONS_APP_ID },
          ],
        },
      },
    ],
  };
}

export function buildSettingsSteps(repo) {
  return [
    {
      description: 'Allow squash merges only, and delete merged branches',
      args: [
        'repo',
        'edit',
        repo,
        '--enable-squash-merge',
        '--enable-merge-commit=false',
        '--enable-rebase-merge=false',
        '--delete-branch-on-merge',
      ],
    },
    {
      description: 'Use the PR title and body as the squash commit message',
      args: [
        'api',
        '-X',
        'PATCH',
        `repos/${repo}`,
        '-f',
        'squash_merge_commit_title=PR_TITLE',
        '-f',
        'squash_merge_commit_message=PR_BODY',
      ],
    },
  ];
}

/** Updates the ruleset in place when it exists, so running setup twice never duplicates it. */
export function buildRulesetStep(repo, existingId) {
  return existingId === undefined
    ? {
        description: `Create ruleset ${RULESET_NAME}`,
        args: ['api', '-X', 'POST', `repos/${repo}/rulesets`, '--input', '-'],
      }
    : {
        description: `Update ruleset ${RULESET_NAME} (id ${existingId})`,
        args: ['api', '-X', 'PUT', `repos/${repo}/rulesets/${existingId}`, '--input', '-'],
      };
}
