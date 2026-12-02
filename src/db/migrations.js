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
  ['v004_decision_occurrences', 'ALTER TABLE decision ADD COLUMN IF NOT EXISTS occurrences INT NOT NULL DEFAULT 1'],
  ['v005_decision_related_keys', 'ALTER TABLE decision ADD COLUMN IF NOT EXISTS related_keys TEXT'],
  // Owning team (Teamwork Graph) and the decision maker's account, for the people check.
  ['v006_decision_owner_account', 'ALTER TABLE decision ADD COLUMN IF NOT EXISTS owner_account_id VARCHAR(128)'],
  ['v007_decision_team_ari', 'ALTER TABLE decision ADD COLUMN IF NOT EXISTS team_ari VARCHAR(255)'],
  ['v008_decision_team_name', 'ALTER TABLE decision ADD COLUMN IF NOT EXISTS team_name VARCHAR(255)'],
  // Free-text evidence for non-numeric assumptions (e.g. "X is no longer in Legal").
  ['v009_assumption_evidence', 'ALTER TABLE assumption ADD COLUMN IF NOT EXISTS evidence TEXT'],
  // No-op on every existing install: proves the IF NOT EXISTS form is accepted
  // (on sites where v001–v009 already ran, those statements are never re-executed).
  ['v010_verify_idempotent_ddl', 'ALTER TABLE decision ADD COLUMN IF NOT EXISTS team_name VARCHAR(255)'],
  // Where the reason came from: comment | link | inferred | asked | manual | meeting-notes
  ['v011_decision_rationale_source', 'ALTER TABLE decision ADD COLUMN IF NOT EXISTS rationale_source VARCHAR(20)'],
  // "Ask why": a question posted on the original issue, answered by the next useful reply.
  [
    'v012_ask_request',
    `CREATE TABLE IF NOT EXISTS ask_request (
      id                VARCHAR(36)  PRIMARY KEY,
      decision_id       VARCHAR(36)  NOT NULL,
      source_issue_key  VARCHAR(50)  NOT NULL,
      asked_from_key    VARCHAR(50),
      asked_account_id  VARCHAR(128),
      comment_id        VARCHAR(50),
      status            VARCHAR(20)  NOT NULL DEFAULT 'open',
      created_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  ],
  // Target of date / milestone assumptions (ISO date or issue key).
  ['v013_assumption_target', 'ALTER TABLE assumption ADD COLUMN IF NOT EXISTS target VARCHAR(255)'],
  // "Still valid": a reviewed decision isn't re-flagged for a while.
  ['v014_decision_reviewed_at', 'ALTER TABLE decision ADD COLUMN IF NOT EXISTS reviewed_at DATETIME'],
];

let ready = null;
const RETRY_DELAY_MS = 1500;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function runMigrations() {
  let runner = migrationRunner;
  for (const [name, ddl] of MIGRATIONS) runner = runner.enqueue(name, ddl);
  return runner.run();
}

/**
 * Idempotent: call at the start of every function that touches SQL.
 * On a brand-new install several functions start at once and race to apply the
 * same migrations. Every statement is safe to repeat (IF NOT EXISTS), and a
 * failed run is retried once after the other invocation has finished.
 */
export function ensureSchema() {
  if (!ready) {
    ready = runMigrations()
      .catch(async (err) => {
        console.warn('Migration attempt failed, retrying', err.migrationName, err.cause?.context?.debug?.sqlMessage ?? err.message);
        await sleep(RETRY_DELAY_MS);
        return runMigrations();
      })
      .catch((err) => {
        ready = null; // let the next call try again
        console.error('Migration failed', err.migrationName, JSON.stringify(err.cause?.context?.debug ?? err.cause?.message));
        throw err;
      });
  }
  return ready;
}
