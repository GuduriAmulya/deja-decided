/**
 * Sample decisions for demos and first-time installs. Loaded from the
 * decision list page ("Load sample decisions"); titles already in the ledger
 * are skipped, so loading twice is harmless.
 *
 * `supersedes` names the title of an older sample this one replaces.
 */
export const SAMPLE_DECISIONS = [
  {
    title: 'CI system',
    decision: 'Run all builds and deploys on Jenkins.',
    rationale: 'Self-hosted Jenkins was already running for the monolith and the team knew it.',
    rejected: 'CircleCI, GitLab CI',
    revisitIf: 'Jenkins maintenance takes more than a day a month.',
    tags: 'ci, pipeline, jenkins, build',
    owner: 'Platform team',
    decidedOn: '2025-02-18',
  },
  {
    title: 'CI system: move to GitHub Actions',
    decision: 'Move all CI pipelines from Jenkins to GitHub Actions.',
    rationale: 'Jenkins upkeep grew to several days a month, and Actions keeps pipelines next to the code with no servers to patch.',
    rejected: 'Staying on Jenkins, Buildkite',
    revisitIf: 'Actions minutes cost more than $2k per month.',
    tags: 'ci, pipeline, github-actions, build',
    owner: 'Platform team',
    decidedOn: '2026-03-04',
    supersedes: 'CI system',
  },
  {
    title: 'Feature flag service',
    decision: 'Use LaunchDarkly for all feature flags and gradual rollouts.',
    rationale: 'Percentage rollouts and targeting rules out of the box; building our own would take a quarter.',
    rejected: 'Unleash (self-hosted), homegrown config-file flags',
    revisitIf: 'The yearly bill passes $30k or we need flags in an offline environment.',
    tags: 'feature-flags, toggles, rollout, release',
    owner: 'Web team',
    decidedOn: '2025-06-11',
  },
  {
    title: 'Customer login provider',
    decision: 'Customer sign-in goes through Auth0, including social login and MFA.',
    rationale: 'Passing a security review with our own password storage was the biggest risk; Auth0 covers MFA and breached-password checks.',
    rejected: 'AWS Cognito, building our own auth',
    revisitIf: 'Monthly active users pass 50k, where Auth0 pricing jumps.',
    tags: 'auth, authentication, login, sso, mfa, security',
    owner: 'Security guild',
    decidedOn: '2025-04-02',
  },
  {
    title: 'Public API versioning',
    decision: 'Version the public REST API in the URL path (/v1/, /v2/) and support each version for 12 months.',
    rationale: 'Easiest for customers to see and test in a browser; caches and logs show the version without parsing headers.',
    rejected: 'Version in an Accept header, moving the public API to GraphQL',
    revisitIf: 'We need more than two live versions at once.',
    tags: 'api, rest, versioning, public-api',
    owner: 'API guild',
    decidedOn: '2025-09-23',
  },
  {
    title: 'Frontend server state',
    decision: 'Use TanStack Query for server data in the web app; no new Redux code.',
    rationale: 'Most of our Redux code was caching API responses by hand. TanStack Query handles caching, retries and refetching.',
    rejected: 'Redux Toolkit with RTK Query, Apollo Client',
    revisitIf: 'We adopt GraphQL for the web app.',
    tags: 'frontend, react, state-management, redux, javascript',
    owner: 'Web team',
    decidedOn: '2025-11-05',
  },
  {
    title: 'Repository layout',
    decision: 'Keep all services and the web app in one monorepo using pnpm workspaces and Turborepo.',
    rationale: 'Cross-service changes land in one pull request, and shared packages stop drifting apart.',
    rejected: 'One repository per service, Nx',
    revisitIf: 'CI for the monorepo takes more than 20 minutes.',
    tags: 'monorepo, repository, pnpm, turborepo, build',
    owner: 'Platform team',
    decidedOn: '2025-07-15',
  },
  {
    title: 'Observability stack',
    decision: 'Instrument services with OpenTelemetry and send traces, metrics and logs to Grafana Cloud.',
    rationale: 'OpenTelemetry keeps us vendor-neutral, and Grafana Cloud was a third of the cost of the alternatives for our volume.',
    rejected: 'Datadog, New Relic',
    revisitIf: 'Log volume passes 5 TB per month.',
    tags: 'observability, monitoring, tracing, logging, metrics, grafana',
    owner: 'SRE team',
    decidedOn: '2026-01-20',
  },
  {
    title: 'Mobile app framework',
    decision: 'Build the iOS and Android apps with React Native from one codebase.',
    rationale: 'The web team already writes React, and one codebase halves the work for every feature.',
    rejected: 'Separate native apps in Swift and Kotlin, Flutter',
    revisitIf: 'Low-end Android devices fall below 50 fps on the main screens.',
    tags: 'mobile, ios, android, react-native',
    owner: 'Mobile team',
    decidedOn: '2025-05-08',
  },
  {
    title: 'Background job queue',
    decision: 'Run background jobs and service-to-service events through AWS SQS.',
    rationale: 'Managed, cheap at our volume, and nobody has to run brokers.',
    rejected: 'Kafka, RabbitMQ',
    revisitIf: 'We need event replay or more than 5k messages per second.',
    tags: 'queue, messaging, sqs, kafka, events, async',
    owner: 'Platform team',
    decidedOn: '2025-10-14',
  },
  {
    title: 'Mobile release cadence',
    decision: 'Ship the mobile apps on a weekly release train every Tuesday.',
    rationale: 'App store review makes continuous delivery impossible; a fixed day gives QA and support a rhythm.',
    rejected: 'Continuous releases, every two weeks',
    revisitIf: 'Hotfixes are needed more than twice a month.',
    tags: 'release, mobile, cadence, app-store',
    owner: 'Mobile team',
    decidedOn: '2026-02-10',
  },
  {
    title: 'Personal data in logs',
    decision: 'Never write email addresses, names or IP addresses to logs; log hashed user ids instead.',
    rationale: 'Logs are kept for 90 days and widely readable, which made every log line a GDPR risk.',
    rejected: 'Masking at the log collector only',
    revisitIf: 'Never; changes need a security review.',
    tags: 'logging, privacy, gdpr, pii, security',
    owner: 'Security guild',
    decidedOn: '2025-08-27',
  },
];

/**
 * Inserts every sample whose title is not in the ledger yet, then links
 * superseded pairs. `db` is injected so this can be tested without Forge.
 * Returns how many were added.
 */
export const loadSamples = async (db, samples = SAMPLE_DECISIONS) => {
  const existing = await db.listAll();
  const byTitle = new Map(existing.map((d) => [d.title.trim().toLowerCase(), d]));
  let added = 0;
  for (const { supersedes, ...sample } of samples) {
    const key = sample.title.toLowerCase();
    if (byTitle.has(key)) continue;
    const saved = await db.insert(sample);
    byTitle.set(key, saved);
    added += 1;
    const previous = supersedes && byTitle.get(supersedes.toLowerCase());
    if (previous && previous.status !== 'superseded') {
      await db.supersede(previous.id, saved.id);
      previous.status = 'superseded';
    }
  }
  return added;
};
