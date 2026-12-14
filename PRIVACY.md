# Déjà Decided: Privacy Policy

_Last updated: December 14, 2026_

Déjà Decided is a Forge app for Jira, built for Codegeist 2026 by Guduri Amulya.

## What the app stores

The app stores only the decisions your team logs: the title, what was decided, the reasons, rejected options, "revisit if" conditions, tags, a free-text owner (such as "Platform team"), the date and an optional link. This is exactly what users type when they log a decision, or the sample decisions loaded from the app.

The app does **not** store Atlassian account IDs, email addresses or any other information about who logged a decision.

## Where it is stored

Decisions are kept in Forge SQL, Atlassian's storage for Forge apps, separately for each site where the app is installed. The app runs on Atlassian's platform ("Runs on Atlassian") and does not send data to any outside server.

To show the Déjà check on a Jira issue, the app reads that issue's summary, labels and description with the viewing user's permissions. It compares them with the stored decisions in memory and does not save them.

## Who can see it

Decisions are visible to users of the site where the app is installed, through the Rovo agent, the Jira issue panel and the decision ledger page. If a site admin turns on MCP access, signed-in users can also read and log decisions from MCP clients that they connect and authorize themselves.

## Removing data

Uninstalling the app removes its access to your site. Data stored by the app is handled under Atlassian's Forge data retention rules.

## Contact

Questions: open an issue at https://github.com/GuduriAmulya/deja-decided/issues
