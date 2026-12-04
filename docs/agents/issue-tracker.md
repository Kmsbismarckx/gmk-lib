# GitHub Issues

Use the `gh` CLI with `--repo Kmsbismarckx/gmk-lib` to work with issues and specs.

## Issue operations

- Read a ticket with `gh issue view <number> --json number,title,body,labels,comments`.
- List open tickets with `gh issue list --state open`. Filter by label as needed.
- Publish a ticket with `gh issue create --title "<title>" --body-file <file>`.
- Comment with `gh issue comment <number> --body-file <file>`.
- Update labels with `gh issue edit <number> --add-label "<label>"` or `--remove-label "<label>"`.
- To close a ticket, post the resolution as a comment, then run `gh issue close <number>`.

## Sub-issues and dependencies

Use GitHub sub-issues to link implementation tickets to a parent. Use GitHub issue dependencies to record blockers. Where the relevant CLI flags are available, use `gh issue edit <parent> --add-sub-issue <child>` and `gh issue edit <child> --add-blocked-by <blocker>`.

With older CLI versions, use `gh api`. To link a child, POST to `repos/Kmsbismarckx/gmk-lib/issues/<parent>/sub_issues` with `-F sub_issue_id=<child-db-id>`. To add a blocker, POST to `repos/Kmsbismarckx/gmk-lib/issues/<child>/dependencies/blocked_by` with `-F issue_id=<blocker-db-id>`. Get numeric database IDs with `gh api repos/Kmsbismarckx/gmk-lib/issues/<number> --jq .id`.

If native links are unavailable, record `Part of #<parent>` or `Blocked by: #<number>` in the child body. A ticket is unblocked when every blocker is closed.

## Pull requests as a triage surface

**PRs as a request surface: no.**

## Wayfinding

- Use an issue labeled `wayfinder:map` for Notes, Decisions so far, and Fog.
- Link tickets as sub-issues and label them `wayfinder:research`, `wayfinder:prototype`, `wayfinder:grilling`, or `wayfinder:task`. If native links are unavailable, list the tickets in the map body.
- Take the first open, unassigned ticket in map order whose blockers are closed. Claim it with `gh issue edit <number> --add-assignee @me` before starting work.
- Post the answer as a comment, close the ticket, and add a summary and link to Decisions so far.
