# Déjà Decided — Codegeist 2026

> "Didn't we already decide this?" — answered before the meeting starts.

**Deadline:** Dec 22, 2026, 12:00 pm PST (Dec 23, 1:30 am IST)
**Category:** Apps for Software Teams
**Bonus target:** Best Agents (Rovo). A submission wins at most one Grand + one Bonus prize, so Rovo is the main bonus target; the MCP server reuses the same actions for free and strengthens the story.

## The problem

Teams re-argue settled questions. Someone opens "Should we move to Postgres?" in Jira, three people spend an hour on it, and nobody remembers it was decided eight months ago on a Confluence page — with reasons, rejected options, and the conditions under which it should be revisited. The knowledge exists; it just isn't in front of anyone at the moment it matters.

## What it does

1. **Decision Ledger.** A structured record of every team decision:
   `title · decision · why · options rejected · owner · date · source link · status (active / superseded) · revisit-if`.
   Filled from:
   - Confluence pages using the Decision template / decision labels
   - Jira issues labelled `decision` when they're resolved
   - Anyone telling the Rovo agent "log this decision"
2. **Déjà check (the wow moment).** When a Jira issue or Confluence page is created or edited, the app compares it against the ledger. On a match, a panel appears on the issue/page:
   > 🔁 **Déjà decided** — On Mar 3, @Priya decided *"Stay on MySQL"* because of the replication setup. Rejected: Postgres, CockroachDB. Revisit if: write volume > 10k/s.
   > [Open decision] [This is different] [Reopen it]
3. **Rovo agent "Déjà Decided".** Ask in plain English: *"Have we decided anything about feature flags?"*, *"Why did we pick Redis?"*, *"Log this decision."* *"What decisions does this epic contradict?"*
4. **MCP server.** The same actions exposed through `rovo:mcp`, so Claude Code / Cursor can check past decisions before writing code ("we decided not to add ORMs — see DEC-12").
5. **Supersede, don't forget.** Reopening a decision links old → new, so the history stays readable.

## Architecture (Forge, no external servers)

```
Jira / Confluence events ──► trigger functions ──► extract decision ──► Forge SQL (ledger)
                                                   (template fields,          │
                                                    labels, agent input)      │
Issue/page opened ──► panel (UI Kit) ──► match(query) ◄──────────────────────┘
Rovo agent ──► actions: findDecisions · getDecision · logDecision · supersedeDecision · checkConflicts
rovo:mcp  ──► same actions exposed as tools
```

- **Storage:** Forge SQL (decisions + links table).
- **Matching:** BM25 keyword ranking + synonyms over title/decision/why, computed in the function. No external AI calls needed for retrieval; Rovo does the language understanding.
- **Modules:** `jira:issuePanel`, `confluence:contentBylineItem` (or page panel), `trigger` (issue/page events), `rovo:agent`, `action` ×5, `rovo:mcp`, `jira:globalPage` (ledger browser).
- **App compatibility:** one app across Jira + Confluence so the agent sees both.

## Judging fit

| Criterion (20% each) | How we score |
|---|---|
| Technological implementation | Real triggers, SQL ledger, ranking, agent + MCP from one action layer |
| Design | One clear moment: the Déjà panel on an issue. Clean ledger page. |
| Potential impact | Every team re-litigates decisions; measurable: "meetings avoided" |
| Innovation | Decisions as first-class, revisitable memory; warns *before* the debate |
| Presentation | 3-min video: new issue → instant Déjà panel → ask agent → Claude Code via MCP |

## 11-day plan

| Day | Date | Work |
|---|---|---|
| 1 | Dec 11–12 | Accounts, dev site, Node upgrade, `forge login`, hello-world deployed |
| 2 | Dec 13 | Manifest skeleton: SQL schema, `logDecision`, `findDecisions` actions |
| 3 | Dec 14 | Rovo agent + prompt; test in Rovo chat |
| 4 | Dec 15 | Jira issue panel + match on open; Jira `decision` label trigger |
| 5 | Dec 16 | Confluence trigger + page panel; supersede flow |
| 6 | Dec 17 | `rovo:mcp` server; connect Claude Code; `checkConflicts` |
| 7 | Dec 18 | Ledger browser page; seed realistic demo data |
| 8 | Dec 19 | Polish, empty/error states, tests |
| 9 | Dec 20 | Distribution install link; test on a second clean site |
| 10 | Dec 21 | Video (≤5 min, YouTube public), Devpost write-up |
| 11 | Dec 22 | Buffer; submit by morning IST Dec 22 |

## Submission checklist (from the rules)

- [ ] Forge manifest with ≥1 module, built after Oct 27
- [ ] Demo video < 5 min, public on YouTube, no copyrighted music
- [ ] Installation link for judges + setup instructions
- [ ] Text description + how it meets the tech requirement
- [ ] Category + bonus prize write-up (Rovo agent)
