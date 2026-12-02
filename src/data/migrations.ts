// Schema of the local database and its migrations (ADR-0004, ADR-0009).
// The database stores its schema version in `PRAGMA user_version`. A migration is never
// edited once it has been released: a change to the schema is a new migration at the end.

import type { Database } from "./database";

// Columns shared by every table, for the synchronization (ADR-0004):
// - updated_at: assigned by the server; null until the row has been uploaded.
// - deleted: logical deletion, to propagate it to the server.
// - pending_sync: local only; 1 while the row has changes that have not been uploaded.
const SYNC_COLUMNS = `
  updated_at TEXT,
  deleted INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1)),
  pending_sync INTEGER NOT NULL DEFAULT 1 CHECK (pending_sync IN (0, 1))
`;

// The unique indexes leave out deleted rows, so that what was deleted can be created again.
const INITIAL_SCHEMA = `
  CREATE TABLE habits (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('boolean', 'quantitative')),
    created_on TEXT NOT NULL,
    archived_on TEXT,
    ${SYNC_COLUMNS}
  ) STRICT;

  CREATE TABLE habit_versions (
    id TEXT PRIMARY KEY NOT NULL,
    habit_id TEXT NOT NULL REFERENCES habits (id) ON DELETE CASCADE,
    effective_from TEXT NOT NULL,
    scheduled_days INTEGER NOT NULL CHECK (scheduled_days BETWEEN 1 AND 127),
    target REAL,
    unit TEXT,
    increment REAL,
    ${SYNC_COLUMNS}
  ) STRICT;

  CREATE UNIQUE INDEX habit_versions_habit_effective_from
    ON habit_versions (habit_id, effective_from) WHERE deleted = 0;

  CREATE TABLE entries (
    id TEXT PRIMARY KEY NOT NULL,
    habit_id TEXT NOT NULL REFERENCES habits (id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    value REAL NOT NULL CHECK (value >= 0),
    ${SYNC_COLUMNS}
  ) STRICT;

  CREATE UNIQUE INDEX entries_habit_date
    ON entries (habit_id, date) WHERE deleted = 0;

  CREATE TABLE reminders (
    id TEXT PRIMARY KEY NOT NULL,
    habit_id TEXT NOT NULL REFERENCES habits (id) ON DELETE CASCADE,
    time TEXT NOT NULL,
    ${SYNC_COLUMNS}
  ) STRICT;

  CREATE UNIQUE INDEX reminders_habit_time
    ON reminders (habit_id, time) WHERE deleted = 0;
`;

// The color of a habit: the key of a color of the palette, or null (ADR-0014). The keys are
// not restricted here, so that the palette can change without a migration.
const HABIT_COLOR = `ALTER TABLE habits ADD COLUMN color TEXT;`;

// The state of the synchronization, only on the device (ADR-0018):
// - sync_cursors: for each table, the last row downloaded, in order of (updated_at, id).
// - sync_account: the account the data on the device belong to, once it has synchronized.
const SYNC_STATE = `
  CREATE TABLE sync_cursors (
    table_name TEXT PRIMARY KEY NOT NULL,
    updated_at TEXT NOT NULL,
    id TEXT NOT NULL
  ) STRICT;

  CREATE TABLE sync_account (
    id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
    user_id TEXT NOT NULL
  ) STRICT;
`;

// A week is stored as its Monday. `IS` and not `=`: a text that is not a date gives null, which
// a CHECK would let through.
const isMonday = (column: string) => `strftime('%w', ${column}) IS '1'`;

// Weekly goals (ADR-0022): the same shape as habits, with a single total per goal and week.
const WEEKLY_GOALS = `
  CREATE TABLE weekly_goals (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('boolean', 'quantitative')),
    color TEXT,
    recurring INTEGER NOT NULL CHECK (recurring IN (0, 1)),
    first_week TEXT NOT NULL CHECK (${isMonday("first_week")}),
    archived_week TEXT CHECK (archived_week IS NULL OR ${isMonday("archived_week")}),
    ${SYNC_COLUMNS},
    CHECK (recurring = 1 OR archived_week IS NULL)
  ) STRICT;

  CREATE TABLE weekly_goal_versions (
    id TEXT PRIMARY KEY NOT NULL,
    weekly_goal_id TEXT NOT NULL REFERENCES weekly_goals (id) ON DELETE CASCADE,
    effective_from TEXT NOT NULL CHECK (${isMonday("effective_from")}),
    target REAL,
    unit TEXT,
    increment REAL,
    ${SYNC_COLUMNS}
  ) STRICT;

  CREATE UNIQUE INDEX weekly_goal_versions_goal_effective_from
    ON weekly_goal_versions (weekly_goal_id, effective_from) WHERE deleted = 0;

  CREATE TABLE weekly_goal_entries (
    id TEXT PRIMARY KEY NOT NULL,
    weekly_goal_id TEXT NOT NULL REFERENCES weekly_goals (id) ON DELETE CASCADE,
    week TEXT NOT NULL CHECK (${isMonday("week")}),
    value REAL NOT NULL CHECK (value >= 0),
    ${SYNC_COLUMNS}
  ) STRICT;

  CREATE UNIQUE INDEX weekly_goal_entries_goal_week
    ON weekly_goal_entries (weekly_goal_id, week) WHERE deleted = 0;
`;

// The indexes of the frequent queries: reading a day or a week, and the rows to upload of the
// table that grows the most. The last one is on `deleted` and not filtered by it because the
// query receives it as a parameter, and a partial index cannot match a parameter.
const QUERY_INDEXES = `
  CREATE INDEX entries_date ON entries (date) WHERE deleted = 0;

  CREATE INDEX weekly_goal_entries_week
    ON weekly_goal_entries (week) WHERE deleted = 0;

  CREATE INDEX entries_pending_sync
    ON entries (deleted, id) WHERE pending_sync = 1;
`;

// Long-term goals (ADR-0027): the configuration, without versions, and a single total per goal.
// The deadline is always after the first day, also in an emptied row (ADR-0023).
const LONG_TERM_GOALS = `
  CREATE TABLE long_term_goals (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('boolean', 'quantitative')),
    color TEXT,
    target REAL,
    unit TEXT,
    increment REAL,
    first_day TEXT NOT NULL,
    deadline TEXT NOT NULL,
    ${SYNC_COLUMNS},
    CHECK (deadline > first_day)
  ) STRICT;

  CREATE TABLE long_term_goal_entries (
    id TEXT PRIMARY KEY NOT NULL,
    long_term_goal_id TEXT NOT NULL REFERENCES long_term_goals (id) ON DELETE CASCADE,
    value REAL NOT NULL CHECK (value >= 0),
    ${SYNC_COLUMNS}
  ) STRICT;

  CREATE UNIQUE INDEX long_term_goal_entries_goal
    ON long_term_goal_entries (long_term_goal_id) WHERE deleted = 0;
`;

// Limit habits (ADR-0028): a third type of habit. SQLite cannot change a CHECK, so the table is
// created again with the same columns and every row copied, in the order of the steps that
// SQLite documents for it. The other tables refer to it by name, so they follow the new one.
const LIMIT_HABITS: Rebuild = {
  rebuild: `
    CREATE TABLE habits_rebuilt (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('boolean', 'quantitative', 'limit')),
      created_on TEXT NOT NULL,
      archived_on TEXT,
      ${SYNC_COLUMNS},
      color TEXT
    ) STRICT;

    INSERT INTO habits_rebuilt
      (id, name, type, created_on, archived_on, updated_at, deleted, pending_sync, color)
    SELECT id, name, type, created_on, archived_on, updated_at, deleted, pending_sync, color
    FROM habits;

    DROP TABLE habits;

    ALTER TABLE habits_rebuilt RENAME TO habits;
  `,
};

// Limit weekly goals and long-term goals (ADR-0029): the third type reaches them too. Their
// tables are rebuilt like the habits one, with the same columns in the same order.
const LIMIT_GOALS: Rebuild = {
  rebuild: `
    CREATE TABLE weekly_goals_rebuilt (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('boolean', 'quantitative', 'limit')),
      color TEXT,
      recurring INTEGER NOT NULL CHECK (recurring IN (0, 1)),
      first_week TEXT NOT NULL CHECK (${isMonday("first_week")}),
      archived_week TEXT CHECK (archived_week IS NULL OR ${isMonday("archived_week")}),
      ${SYNC_COLUMNS},
      CHECK (recurring = 1 OR archived_week IS NULL)
    ) STRICT;

    INSERT INTO weekly_goals_rebuilt
      (id, name, type, color, recurring, first_week, archived_week, updated_at, deleted,
       pending_sync)
    SELECT id, name, type, color, recurring, first_week, archived_week, updated_at, deleted,
      pending_sync
    FROM weekly_goals;

    DROP TABLE weekly_goals;

    ALTER TABLE weekly_goals_rebuilt RENAME TO weekly_goals;

    CREATE TABLE long_term_goals_rebuilt (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('boolean', 'quantitative', 'limit')),
      color TEXT,
      target REAL,
      unit TEXT,
      increment REAL,
      first_day TEXT NOT NULL,
      deadline TEXT NOT NULL,
      ${SYNC_COLUMNS},
      CHECK (deadline > first_day)
    ) STRICT;

    INSERT INTO long_term_goals_rebuilt
      (id, name, type, color, target, unit, increment, first_day, deadline, updated_at, deleted,
       pending_sync)
    SELECT id, name, type, color, target, unit, increment, first_day, deadline, updated_at,
      deleted, pending_sync
    FROM long_term_goals;

    DROP TABLE long_term_goals;

    ALTER TABLE long_term_goals_rebuilt RENAME TO long_term_goals;
  `,
};

// One-off habits (ADR-0030): a habit that is due on the day it starts only. Every habit that
// already exists repeats every week. Nothing checks here that a one-off habit is not archived,
// unlike weekly goals: a version of the app that does not know one-off habits could archive one.
const ONE_OFF_HABITS = `
  ALTER TABLE habits
    ADD COLUMN recurring INTEGER NOT NULL DEFAULT 1 CHECK (recurring IN (0, 1));
`;

/**
 * A migration that drops a table other tables refer to and creates it again (see `migrate`).
 * Every other migration is just its SQL.
 */
interface Rebuild {
  readonly rebuild: string;
}

type Migration = string | Rebuild;

/** Every migration, in order. The version of the schema is the position, starting at 1. */
export const MIGRATIONS: readonly Migration[] = [
  INITIAL_SCHEMA,
  HABIT_COLOR,
  SYNC_STATE,
  WEEKLY_GOALS,
  QUERY_INDEXES,
  LONG_TERM_GOALS,
  LIMIT_HABITS,
  LIMIT_GOALS,
  ONE_OFF_HABITS,
];

/** The version of the schema of `db`: 0 for a new database. */
export async function schemaVersion(db: Database): Promise<number> {
  // This pragma always returns exactly one row.
  const [row] = await db.all<{ user_version: number }>("PRAGMA user_version");
  return row.user_version;
}

/**
 * Brings the schema of `db` up to date, applying the migrations it is missing. Each one runs
 * in its own transaction together with its version number, so a failed migration leaves the
 * database as it was before it.
 */
export async function migrate(
  db: Database,
  migrations: readonly Migration[] = MIGRATIONS,
): Promise<void> {
  const current = await schemaVersion(db);
  if (current > migrations.length) {
    throw new Error(
      `The database has schema version ${current}, newer than this app (${migrations.length}).`,
    );
  }

  for (let version = current + 1; version <= migrations.length; version++) {
    const migration = migrations[version - 1];
    if (typeof migration === "string") {
      await apply(db, migration, version);
    } else {
      await withoutForeignKeys(db, () =>
        apply(db, migration.rebuild, version, true),
      );
    }
  }
}

async function apply(
  db: Database,
  sql: string,
  version: number,
  checkReferences = false,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql);
    // With the foreign keys off nothing checks the references while the tables change, so
    // they are checked at the end: a rebuild that broke one is undone entirely.
    if (checkReferences) {
      const broken = await tx.all("PRAGMA foreign_key_check");
      if (broken.length > 0) {
        throw new Error(
          `The migration to schema version ${version} broke ${broken.length} references.`,
        );
      }
    }
    await tx.execute(`PRAGMA user_version = ${version}`);
  });
}

/**
 * Runs `task` with the foreign keys off, as SQLite requires to rebuild a table others refer to:
 * with them on, dropping the old table would delete in cascade every row that refers to it,
 * such as the whole history of the habits. SQLite ignores this pragma inside a transaction, so
 * it goes around it. The foreign keys are left as they were, also if the task fails.
 */
async function withoutForeignKeys(
  db: Database,
  task: () => Promise<void>,
): Promise<void> {
  // This pragma always returns exactly one row.
  const [{ foreign_keys: before }] = await db.all<{ foreign_keys: number }>(
    "PRAGMA foreign_keys",
  );
  await db.execute("PRAGMA foreign_keys = OFF");
  try {
    await task();
  } finally {
    await db.execute(`PRAGMA foreign_keys = ${before}`);
  }
}
