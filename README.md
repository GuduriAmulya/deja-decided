# Déjà Decided

**Your team's memory for decisions.** Déjà Decided is a Forge app for Jira with a Rovo agent that remembers what your team already decided, why, what was rejected, and when to revisit it. It speaks up on its own when someone starts re-arguing a settled question, when a decision's "revisit if" condition looks met, and when a decision is made in a comment but never written down.

Built for [Codegeist 2026](https://codegeist2026.devpost.com/).

## The problem

Teams re-debate questions they settled months ago: *"Should we move to Postgres?"*, *"Why aren't we using Kafka?"* The decision was made in a meeting or a long comment thread, nobody remembers the reasons, and the same argument starts again. Search finds every ticket that mentions Postgres, but not which one was the decision, whether it still stands, or what would make it worth reopening.

## What it does

| Where | What you get |
|---|---|
| **Rovo agent** (Rovo Chat → *Déjà Decided*) | Ask "have we already decided this?" in plain words. It answers with the decision, owner, date, reasons, rejected options and the "revisit if" condition, and asks whether that condition is now met. Log new decisions just by describing them, or say *"find decisions in PLAT-123"*: it reads the issue and its comments, proposes the decisions it finds, and logs the ones you confirm. |
| **Watcher** (automatic Jira comments) | Nobody has to ask. When an issue is created or commented on, Déjà Decided leaves one short comment if: the issue **re-opens an active decision** (🔁), it suggests a decision's **revisit condition is met**, for example "MAU hit 62k" against "revisit if MAU pass 50k" (⏰), or a comment **states a decision that was never logged**, like "We decided to use Redis instead of Memcached because…" (💡). Label an issue `no-deja` to skip it. |
| **Déjà check** (Jira issue → Apps) | Every issue is checked against past decisions. The badge reads **Decided · DEC-1**, **Revisit? · DEC-5** or **Unlogged decision**. Decisions spotted in comments come pre-filled (decision, reason, rejected option): add a title and log them in one click, linked back to the issue. |
| **Decision ledger** (Jira → Apps → *Déjà Decided ledger*) | All decisions in one place, searchable by question ("should we use Kafka?"), with history: replaced decisions show **Superseded by DEC-n**. |
| **MCP server** | Coding agents such as Claude Code and Cursor can check past decisions before they write code. |

## Try it (judges)

1. **Install** with the installation link from the Devpost submission, choosing your Jira site. The app needs Rovo enabled on the site for the agent.
2. **Load sample data:** in Jira, open **Apps → Déjà Decided ledger** and click **Load sample decisions**. This adds 12 realistic decisions, including one superseded pair (Jenkins → GitHub Actions).
3. **Ask the agent:** open **Rovo Chat**, open the agent picker and search for **Déjà Decided**. Try:
   - *Should we switch to Kafka for events?*
   - *Can we use Cognito instead of Auth0?*
   - *Have we decided which code formatter to use?* (nothing logged: it says so instead of guessing)
   - *Log a decision: we use Playwright for end-to-end tests because it runs all browsers in CI; we rejected Cypress. Revisit if test runs pass 15 minutes.*
4. **Watch it speak up:** create these Jira issues and wait a few seconds for Déjà Decided's comment:
   - *"Move background jobs from SQS to Kafka"*: re-opens the background job queue decision (🔁).
   - *"Auth0 bill spike"* with the description *"Monthly active users on Auth0 hit 62k after the launch."*: the login provider's revisit condition (50k) is met (⏰).
   - Any issue, then comment *"We decided to use Redis for sessions instead of Memcached because it supports persistence."*: an unlogged decision (💡). Expand **Apps → Déjà check** on the issue, add a title and click **Log this decision**.
5. **Optional, MCP:** a site admin enables **Expose tools to MCP-compatible apps** under admin.atlassian.com → Apps → Sites → your site → Connected apps → deja-decided. Then, for example in Claude Code:
   ```
   claude mcp add --transport http deja-decided https://mcp.atlassian.com/forge/6846887f-9f2d-4ff2-bce6-48fc1ff3d4e3
   ```
   Run `/mcp` in Claude Code, authenticate with your Atlassian account, and ask "have we decided anything about our database?"

## How it works

- **Forge app, Runs on Atlassian.** Everything runs on Atlassian's platform, and the app makes no calls to outside services. If a site admin turns on MCP, people can connect tools such as Claude Code, which can then read and log decisions.
- **Forge SQL** stores the decision ledger: one row per decision with status (`active` / `superseded`) and a link to the decision that replaced it.
- **Matching:** an in-app BM25 ranker with synonyms (Postgres = PostgreSQL = pg, k8s = Kubernetes, toggles = flags…) and light stemming. Jira issues are matched on summary and labels, and on each description sentence separately, so one sentence like "replace MySQL with Postgres" in a long description is enough.
- **Revisit conditions:** a sentence must share at least two topic words with a decision's "revisit if" condition; when both mention numbers (with k/m suffixes), the issue's number must actually be past the threshold, so "MAU reached 20k" does not trigger a 50k condition. Lower bounds ("falls below 50 fps") work too.
- **Spotting decisions:** decision phrases ("we decided", "we're going with", "Decision:", "let's go with"…) in descriptions and comments, with the reason ("because…") and rejected option ("instead of…") pulled out. Questions and "not decided yet" are ignored, and decisions already in the ledger are recognised.
- **Watcher:** a Forge trigger on `avi:jira:created:issue` and `avi:jira:commented:issue` posts at most one comment per event, and ignores its own comments.
- **Rovo agent** (`rovo:agent`) with four actions: *find past decisions*, *get a decision*, *log a decision*, *read a Jira issue*. The agent is instructed to always search before answering, never to invent decisions, and never to log without the user's confirmation.
- **MCP** (`rovo:mcp`) exposes the same four actions as tools.
- **Jira UI** built with UI Kit: an issue context panel with a status badge (`jira:issueContext` + dynamic properties) and a global page.
- **No personal data:** the app stores only what users type into a decision. It does not store Atlassian account IDs.

```
app/
  manifest.yml            modules, actions, SQL, permissions
  resources/agent/        agent instructions (prompt.md)
  src/actions.js          Rovo / MCP actions
  src/db.js               Forge SQL schema, migrations and queries
  src/rank.js             BM25 + synonym ranking
  src/match-issue.js      issue-to-decision matching
  src/signals.js          revisit conditions and spotting unlogged decisions
  src/comment.js          the watcher's Jira comments
  src/watch.js            issue created / commented trigger
  src/issue.js            Déjà check resolver and badge
  src/ledger.js           ledger page resolver
  src/samples.js          sample decisions
  src/frontend/           UI Kit panel and page
  test/                   node:test unit tests
```

## Develop

Requires Node.js 22 or 24 and the [Forge CLI](https://developer.atlassian.com/platform/forge/getting-started/).

```
cd app
npm install
npm test
forge register        # once, to create your own copy of the app
forge deploy
forge install --product jira --site <your-site>.atlassian.net
```

## Support

Open an issue in this repository.
