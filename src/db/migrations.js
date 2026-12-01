import { migrationRunner } from '@forge/sql';

// Forge SQL (MySQL-compatible). Migrations run once per installation, in order.
const MIGRATIONS = [
  [
    'v001_decision',
    `CREATE TABLE IF NOT EXISTS decision (
      id            VARCHAR(36)  PRIMARY KEY,
      dkey          VARCHAR(20)  NOT NULL,
      title         VARCHAR(255) NOT NULL,
      statement     TEXT,
      rationale     TEXT,
      type          VARCHAR(20)  NOT NULL DEFAULT 'product',
      kind          VARCHAR(20)  NOT NULL DEFAULT 'decision',
      status        VARCHAR(20)  NOT NULL DEFAULT 'active',
      owner_name    VARCHAR(255),
      decided_at    DATETIME,
      source_type   VARCHAR(30)  NOT NULL,
      source_id     VARCHAR(255),
      source_url    VARCHAR(1024),
      scope_project VARCHAR(50),
      keywords      TEXT,
      superseded_by VARCHAR(36),
      created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_source (source_type, source_id)
    )`,
  ],
  [
    'v002_assumption',
    `CREATE TABLE IF NOT EXISTS assumption (
      id           VARCHAR(36)  PRIMARY KEY,
      decision_id  VARCHAR(36)  NOT NULL,
      kind         VARCHAR(30)  NOT NULL DEFAULT 'jql_threshold',
      description  VARCHAR(512),
      jql          TEXT,
      threshold    INT,
      observed_value   INT,
      last_checked DATETIME,
      broken       BOOLEAN      NOT NULL DEFAULT FALSE
    )`,
  ],
  [
    'v003_match_event',
    `CREATE TABLE IF NOT EXISTS match_event (
      id          VARCHAR(36) PRIMARY KEY,
      issue_key   VARCHAR(50) NOT NULL,
      decision_id VARCHAR(36) NOT NULL,
      confidence  INT         NOT NULL,
      verdict     VARCHAR(20) NOT NULL DEFAULT 'shown',
      created_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_issue_decision (issue_key, decision_id)
    )`,
  ],
  // Repeated rejections are grouped into one row ("rejected 99 times").
  ['v004_decision_occurrences', 'ALTER TABLE decision ADD COLUMN occurrences INT NOT NULL DEFAULT 1'],
  ['v005_decision_related_keys', 'ALTER TABLE decision ADD COLUMN related_keys TEXT'],
  // Owning team (Teamwork Graph) and the decision maker's account, for the people check.
  ['v006_decision_owner_account', 'ALTER TABLE decision ADD COLUMN owner_account_id VARCHAR(128)'],
  ['v007_decision_team_ari', 'ALTER TABLE decision ADD COLUMN team_ari VARCHAR(255)'],
  ['v008_decision_team_name', 'ALTER TABLE decision ADD COLUMN team_name VARCHAR(255)'],
  // Free-text evidence for non-numeric assumptions (e.g. "X is no longer in Legal").
  ['v009_assumption_evidence', 'ALTER TABLE assumption ADD COLUMN evidence TEXT'],
];

let ready = null;

/** Idempotent: call at the start of every function that touches SQL. */
export function ensureSchema() {
  if (!ready) {
    let runner = migrationRunner;
    for (const [name, ddl] of MIGRATIONS) runner = runner.enqueue(name, ddl);
    ready = runner.run().catch((err) => {
      ready = null; // retry on next call
      console.error('Migration failed', err.migrationName, JSON.stringify(err.cause?.context?.debug ?? err.cause?.message));
      throw err;
    });
  }
  return ready;
}
