# PR Compass

[**Open PR Compass**](https://oj9o.github.io/pr-compass/) · [Mouza AlDarmaki](https://github.com/oj9o)

شو باقي عليّ؟ شو واقف عند فريق المشروع؟ وشو اندمج؟ اسألي بالإماراتي أو بالإنجليزي، وافتحي تفاصيل كل طلب عشان تشوفين الدليل على GitHub.

PR Compass reads public GitHub pull requests and separates work a contributor can act on from checks waiting on the project. Ask a short question in Emirati Arabic or English. The classifier runs in the browser and selects a filter. The GitHub data determines the result.

## Try it

Visit [the live app](https://oj9o.github.io/pr-compass/) or open `index.html` in a modern browser. The sample includes five dated public snapshots. No sign-in, package installation or API key is needed. Use **Refresh open** for the four open contributions or refresh a single card. The page also accepts a public GitHub pull request URL or `owner/repo#123`. New cards last until you reload the page.

| Question | Filter |
| --- | --- |
| شو باقي عليّ؟ | My action |
| شو واقف عندهم؟ | Workflows requiring action |
| شو اندمج؟ | Confirmed merges |
| Which checks passed? | All visible checks passed |
| شو تغيّر؟ | Updates since the previous reading |
| Show everything | All contributions |

For the included snapshot the second question returns three PRs with six workflow runs requiring action. The third question returns the merged IBM Granite contribution. Microsoft has a successful license check and remains open.

## Follow one change

1. Select **English** or keep the Arabic interface. Choose a project on the compass, or enter a repository name or a PR number like `#566`.
2. Refresh a request. **What changed?** compares the latest reading with the previous one in this tab. It checks the head commit, review signals, comments and check results. The first refresh compares against the dated example where available.
3. Try **شو اندمج؟** with the included data. Open the personal contribution card and follow the PR and commit links. A PNG is available only when a merged request has an author, merge timestamp and commit SHA. An open PR can have a test merge SHA. That alone never qualifies.

## How it works

The app uses five GitHub REST GET requests per pull request. It reads the [pull request](https://docs.github.com/en/rest/pulls/pulls#get-a-pull-request), [checks](https://docs.github.com/en/rest/checks/runs#list-check-runs-for-a-git-reference), [combined status](https://docs.github.com/en/rest/commits/statuses#get-the-combined-status-for-a-specific-reference), [workflow runs](https://docs.github.com/en/rest/actions/workflow-runs#list-workflow-runs-for-a-repository), and [formal reviews](https://docs.github.com/en/rest/pulls/reviews#list-reviews-for-a-pull-request). It matches the head SHA, preserves older change requests as a separate signal and ignores unrelated workflow events. It reads at most 100 entries per feed. Results reaching this boundary are flagged. The app makes read-only requests without credentials and uses no analytics or remote model.

A multinomial Naive Bayes classifier learns six intents from short labelled examples in `core.js`. It uses word counts, additive smoothing and a minimum score margin. Unsupported questions can fall back to manual filters. This is a small vocabulary interface. There is no claim of general language understanding. The included smoke tests measure expected behavior of representative queries, not independent model accuracy.

## Limits

- The app is a triage tool. It cannot infer all required checks, branch protections, resolved threads, the meaning of a review comment, or who caused a failing test. Check GitHub before acting.
- Workflow runs marked `action_required` are shown as requiring permission. Inspect the run on GitHub for the precise reason. A successful check count includes jobs and commit status contexts. Successful workflows are not counted again. An individual PR can qualify for several filters.
- Each snapshot reflects the read time on the card. Refreshing or adding a request sends its repository and PR number to the GitHub API. Search text stays in the browser. A browser may restrict outbound requests from local files. Serving the directory over localhost also works.
- GitHub limits anonymous requests by IP. Refresh a single card when practical. When a primary request fails the last card is retained. Partial feeds are flagged. See [GitHub limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api).

## Rebuild and verify

With Node.js 20 or newer, run these in the project directory.

```sh
node --test test.js
node build.js
```

The output HTML bundles the application, example data, styles and classifier. The source and tests have no third-party runtime dependencies. For a local preview, run `python3 -m http.server 8080 --bind 127.0.0.1` and open [the app](http://127.0.0.1:8080/index.html).

