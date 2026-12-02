import { localDate } from "@/domain/dates";

import { listEntries } from "./entries-repository";
import { MIGRATIONS, migrate, schemaVersion } from "./migrations";
import { pendingRows } from "./sync-repository";
import { openTestDatabase, type TestDatabase } from "./testing/node-database";
import { listWeeklyGoalEntries } from "./weekly-goals-repository";

let db: TestDatabase;

beforeEach(() => {
  db = openTestDatabase();
});

afterEach(() => {
  db.close();
});

async function tables(): Promise<string[]> {
  const rows = await db.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
  );
  return rows.map((row) => row.name);
}

describe("schemaVersion", () => {
  test("a new database is at version 0", async () => {
    expect(await schemaVersion(db)).toBe(0);
  });
});

describe("migrate", () => {
  test("creates the tables of the model on a new database", async () => {
    await migrate(db);

    expect(await tables()).toEqual([
      "entries",
      "habit_versions",
      "habits",
      "long_term_goal_entries",
      "long_term_goals",
      "reminders",
      "sync_account",
      "sync_cursors",
      "weekly_goal_entries",
      "weekly_goal_versions",
      "weekly_goals",
    ]);
    expect(await schemaVersion(db)).toBe(MIGRATIONS.length);
  });

  test("a database of the previous version keeps its data and gains the weekly goals", async () => {
    await migrate(db, MIGRATIONS.slice(0, 3));
    await db.run(
      "INSERT INTO habits (id, name, type, created_on) VALUES ('h', 'Read', 'boolean', '2026-11-01')",
    );

    await migrate(db);

    expect(await db.all("SELECT id FROM habits")).toEqual([{ id: "h" }]);
    expect(await db.all("SELECT id FROM weekly_goals")).toEqual([]);
    expect(await schemaVersion(db)).toBe(MIGRATIONS.length);
  });

  test("a database of the previous version keeps its data and gains the query indexes", async () => {
    await migrate(db, MIGRATIONS.slice(0, 4));
    await db.run(
      "INSERT INTO habits (id, name, type, created_on) VALUES ('h', 'Read', 'boolean', '2026-11-01')",
    );
    await db.run(
      "INSERT INTO entries (id, habit_id, date, value) VALUES ('e', 'h', '2026-11-02', 1)",
    );

    await migrate(db);

    expect(await db.all("SELECT id FROM entries")).toEqual([{ id: "e" }]);
    expect(await schemaVersion(db)).toBe(MIGRATIONS.length);
  });

  test("a database of the previous version keeps its data and gains the long-term goals", async () => {
    await migrate(db, MIGRATIONS.slice(0, 5));
    await db.run(
      "INSERT INTO habits (id, name, type, created_on) VALUES ('h', 'Read', 'boolean', '2026-11-01')",
    );

    await migrate(db);

    expect(await db.all("SELECT id FROM habits")).toEqual([{ id: "h" }]);
    expect(await db.all("SELECT id FROM long_term_goals")).toEqual([]);
    expect(await schemaVersion(db)).toBe(MIGRATIONS.length);
  });

  test("the habits of the previous version keep everything when their table is rebuilt for the limit habits (ADR-0028)", async () => {
    await migrate(db, MIGRATIONS.slice(0, 6));
    await db.execute(`
      INSERT INTO habits (id, name, type, created_on, archived_on, color, updated_at, pending_sync)
        VALUES ('h1', 'Water', 'quantitative', '2026-11-01', NULL, 'blue', '2026-11-02T10:00:00Z', 0),
               ('h2', 'Read', 'boolean', '2026-11-01', '2026-11-20', NULL, NULL, 1);
      INSERT INTO habit_versions (id, habit_id, effective_from, scheduled_days, target, unit, increment)
        VALUES ('v1', 'h1', '2026-11-01', 127, 2, 'L', 0.25),
               ('v2', 'h2', '2026-11-01', 31, NULL, NULL, NULL);
      INSERT INTO entries (id, habit_id, date, value)
        VALUES ('e1', 'h1', '2026-11-02', 1.5), ('e2', 'h2', '2026-11-02', 1);
      INSERT INTO reminders (id, habit_id, time) VALUES ('r1', 'h1', '08:00');
    `);
    const tablesOfHabits = ["habits", "habit_versions", "entries", "reminders"];
    const contents = () =>
      Promise.all(
        tablesOfHabits.map((table) =>
          db.all(`SELECT * FROM ${table} ORDER BY id`),
        ),
      );
    const before = await contents();

    await migrate(db, MIGRATIONS.slice(0, 7));

    expect(await contents()).toEqual(before);
    expect(await schemaVersion(db)).toBe(7);
    await expect(
      db.run(
        "INSERT INTO habits (id, name, type, created_on) VALUES ('h3', 'Sweets', 'limit', '2026-11-30')",
      ),
    ).resolves.toEqual({ changes: 1 });
    // The other tables still refer to the habits, and the foreign keys are on again.
    expect(await db.all("PRAGMA foreign_keys")).toEqual([{ foreign_keys: 1 }]);
    await expect(
      db.run(
        "INSERT INTO reminders (id, habit_id, time) VALUES ('r2', 'missing', '09:00')",
      ),
    ).rejects.toThrow();
    await db.run("DELETE FROM habits WHERE id = 'h1'");
    expect(await db.all("SELECT id FROM entries")).toEqual([{ id: "e2" }]);
    expect(await db.all("SELECT id FROM reminders")).toEqual([]);
  });

  test("the weekly goals and long-term goals of the previous version keep everything when their tables are rebuilt for the limit ones (ADR-0029)", async () => {
    await migrate(db, MIGRATIONS.slice(0, 7));
    await db.execute(`
      INSERT INTO weekly_goals (id, name, type, color, recurring, first_week, archived_week, updated_at, pending_sync)
        VALUES ('w1', 'Projects', 'quantitative', 'blue', 1, '2026-11-02', '2026-11-16', '2026-11-03T10:00:00Z', 0),
               ('w2', 'Call home', 'boolean', NULL, 0, '2026-11-09', NULL, NULL, 1);
      INSERT INTO weekly_goal_versions (id, weekly_goal_id, effective_from, target, unit, increment)
        VALUES ('wv1', 'w1', '2026-11-02', 5, 'h', 0.5),
               ('wv2', 'w2', '2026-11-09', NULL, NULL, NULL);
      INSERT INTO weekly_goal_entries (id, weekly_goal_id, week, value)
        VALUES ('we1', 'w1', '2026-11-02', 2.5), ('we2', 'w2', '2026-11-09', 1);
      INSERT INTO long_term_goals (id, name, type, color, target, unit, increment, first_day, deadline, updated_at, deleted, pending_sync)
        VALUES ('l1', 'Books', 'quantitative', 'green', 24, 'libros', 1, '2026-11-01', '2026-12-31', '2026-11-02T10:00:00Z', 0, 0),
               ('l2', '', 'boolean', NULL, NULL, NULL, NULL, '1970-01-05', '1970-01-06', NULL, 1, 1);
      INSERT INTO long_term_goal_entries (id, long_term_goal_id, value) VALUES ('le1', 'l1', 8);
    `);
    const tablesOfGoals = [
      "weekly_goals",
      "weekly_goal_versions",
      "weekly_goal_entries",
      "long_term_goals",
      "long_term_goal_entries",
    ];
    const contents = () =>
      Promise.all(
        tablesOfGoals.map((table) =>
          db.all(`SELECT * FROM ${table} ORDER BY id`),
        ),
      );
    const before = await contents();

    await migrate(db);

    expect(await contents()).toEqual(before);
    expect(await schemaVersion(db)).toBe(MIGRATIONS.length);
    await expect(
      db.run(
        "INSERT INTO weekly_goals (id, name, type, recurring, first_week) VALUES ('w3', 'Dinners out', 'limit', 1, '2026-11-30')",
      ),
    ).resolves.toEqual({ changes: 1 });
    await expect(
      db.run(
        "INSERT INTO long_term_goals (id, name, type, first_day, deadline) VALUES ('l3', 'Clothes', 'limit', '2026-12-01', '2027-12-31')",
      ),
    ).resolves.toEqual({ changes: 1 });
    // The other tables still refer to the goals, and the foreign keys are on again.
    expect(await db.all("PRAGMA foreign_keys")).toEqual([{ foreign_keys: 1 }]);
    await expect(
      db.run(
        "INSERT INTO weekly_goal_entries (id, weekly_goal_id, week, value) VALUES ('we3', 'missing', '2026-11-30', 1)",
      ),
    ).rejects.toThrow();
    await db.run("DELETE FROM weekly_goals WHERE id = 'w1'");
    await db.run("DELETE FROM long_term_goals WHERE id = 'l1'");
    expect(await db.all("SELECT id FROM weekly_goal_versions")).toEqual([
      { id: "wv2" },
    ]);
    expect(await db.all("SELECT id FROM weekly_goal_entries")).toEqual([
      { id: "we2" },
    ]);
    expect(await db.all("SELECT id FROM long_term_goal_entries")).toEqual([]);
  });

  test("a rebuild runs with the foreign keys off, so dropping the old table deletes nothing in cascade", async () => {
    const schema =
      "CREATE TABLE p (id TEXT PRIMARY KEY); CREATE TABLE c (id TEXT, p_id TEXT REFERENCES p (id) ON DELETE CASCADE); INSERT INTO p VALUES ('a'); INSERT INTO c VALUES ('x', 'a');";
    const rebuild = {
      rebuild:
        "CREATE TABLE p2 (id TEXT PRIMARY KEY, n INTEGER); INSERT INTO p2 (id) SELECT id FROM p; DROP TABLE p; ALTER TABLE p2 RENAME TO p;",
    };

    await migrate(db, [schema, rebuild]);

    expect(await db.all("SELECT id, p_id FROM c")).toEqual([
      { id: "x", p_id: "a" },
    ]);
  });

  test("a rebuild that breaks a reference changes nothing and leaves the foreign keys as they were", async () => {
    const schema =
      "CREATE TABLE p (id TEXT PRIMARY KEY); CREATE TABLE c (id TEXT, p_id TEXT REFERENCES p (id)); INSERT INTO p VALUES ('a'); INSERT INTO c VALUES ('x', 'a');";
    const losingRows = {
      rebuild:
        "CREATE TABLE p2 (id TEXT PRIMARY KEY); DROP TABLE p; ALTER TABLE p2 RENAME TO p;",
    };
    await migrate(db, [schema]);

    await expect(migrate(db, [schema, losingRows])).rejects.toThrow(
      "broke 1 references",
    );

    expect(await db.all("SELECT id FROM p")).toEqual([{ id: "a" }]);
    expect(await schemaVersion(db)).toBe(1);
    expect(await db.all("PRAGMA foreign_keys")).toEqual([{ foreign_keys: 1 }]);
  });

  test.each([
    [
      "reading the entries of a day",
      () => listEntries(db, localDate("2026-11-02"), localDate("2026-11-02")),
      "entries_date",
    ],
    [
      "reading the entries of a week of goals",
      () => listWeeklyGoalEntries(db, localDate("2026-11-02")),
      "weekly_goal_entries_week",
    ],
    [
      "reading the entries to upload",
      () => pendingRows(db, "entries", false, "", 100),
      "entries_pending_sync",
    ],
  ])("%s uses its index", async (_name, read, index) => {
    await migrate(db);
    // The query the repository really runs, so that this test follows it if it changes.
    const all = jest.spyOn(db, "all");
    await read();
    const [query, params] = all.mock.calls[0];
    all.mockRestore();

    const plan = await db.all<{ detail: string }>(
      `EXPLAIN QUERY PLAN ${query}`,
      params,
    );

    expect(plan.map((step) => step.detail).join("\n")).toContain(index);
  });

  test("does nothing on a database that is already up to date", async () => {
    await migrate(db);
    await db.run(
      "INSERT INTO habits (id, name, type, created_on) VALUES ('h', 'Read', 'boolean', '2026-11-01')",
    );

    await migrate(db);

    expect(await db.all("SELECT id FROM habits")).toEqual([{ id: "h" }]);
    expect(await schemaVersion(db)).toBe(MIGRATIONS.length);
  });

  test("applies only the migrations that are missing, in order", async () => {
    const first = "CREATE TABLE a (x INTEGER); INSERT INTO a VALUES (1);";
    const second =
      "ALTER TABLE a ADD COLUMN y INTEGER; UPDATE a SET y = x + 1;";
    await migrate(db, [first]);

    await migrate(db, [first, second]);

    expect(await db.all("SELECT x, y FROM a")).toEqual([{ x: 1, y: 2 }]);
    expect(await schemaVersion(db)).toBe(2);
  });

  test("gives a color column to the habits of the first schema, which stay without one (ADR-0014)", async () => {
    await migrate(db, MIGRATIONS.slice(0, 1));
    await db.run(
      "INSERT INTO habits (id, name, type, created_on) VALUES ('h', 'Read', 'boolean', '2026-11-01')",
    );

    await migrate(db);

    expect(await db.all("SELECT id, color FROM habits")).toEqual([
      { id: "h", color: null },
    ]);
    expect(await schemaVersion(db)).toBe(MIGRATIONS.length);
  });

  test("the habits of the previous version repeat every week (ADR-0030)", async () => {
    await migrate(db, MIGRATIONS.slice(0, -1));
    await db.run(
      "INSERT INTO habits (id, name, type, created_on) VALUES ('h', 'Read', 'boolean', '2026-11-01')",
    );

    await migrate(db);

    expect(await db.all("SELECT id, recurring FROM habits")).toEqual([
      { id: "h", recurring: 1 },
    ]);
  });

  test("a failed migration changes nothing and keeps the previous version", async () => {
    const first = "CREATE TABLE a (x INTEGER);";
    const broken =
      "CREATE TABLE b (x INTEGER); INSERT INTO missing VALUES (1);";
    await migrate(db, [first]);

    await expect(migrate(db, [first, broken])).rejects.toThrow();

    expect(await tables()).toEqual(["a"]);
    expect(await schemaVersion(db)).toBe(1);
  });

  test("refuses a database created by a newer version of the app", async () => {
    await db.execute("PRAGMA user_version = 99");

    await expect(migrate(db)).rejects.toThrow("newer than this app");
  });
});

describe("schema", () => {
  beforeEach(async () => {
    await migrate(db);
    await db.run(
      "INSERT INTO habits (id, name, type, created_on) VALUES ('h', 'Read', 'boolean', '2026-11-01')",
    );
  });

  test("admits the three types of habit (ADR-0028)", async () => {
    for (const type of ["quantitative", "limit"]) {
      await expect(
        db.run(
          "INSERT INTO habits (id, name, type, created_on) VALUES (?, 'X', ?, '2026-11-01')",
          [type, type],
        ),
      ).resolves.toEqual({ changes: 1 });
    }
  });

  test("a new row is pending synchronization, not deleted and without server date", async () => {
    expect(
      await db.first("SELECT updated_at, deleted, pending_sync FROM habits"),
    ).toEqual({ updated_at: null, deleted: 0, pending_sync: 1 });
  });

  test.each([
    [
      "a habit of an unknown type",
      "INSERT INTO habits (id, name, type, created_on) VALUES ('x', 'X', 'weekly', '2026-11-01')",
    ],
    [
      "a version with no scheduled days",
      "INSERT INTO habit_versions (id, habit_id, effective_from, scheduled_days) VALUES ('v', 'h', '2026-11-01', 0)",
    ],
    [
      "a negative entry",
      "INSERT INTO entries (id, habit_id, date, value) VALUES ('e', 'h', '2026-11-01', -1)",
    ],
    [
      "a row of a habit that does not exist",
      "INSERT INTO reminders (id, habit_id, time) VALUES ('r', 'missing', '08:00')",
    ],
    [
      "a value of the wrong type",
      "INSERT INTO entries (id, habit_id, date, value) VALUES ('e', 'h', '2026-11-01', 'many')",
    ],
  ])("rejects %s", async (_case, sql) => {
    await expect(db.run(sql)).rejects.toThrow();
  });

  test("rejects two live rows with the same natural key, but not after deleting one", async () => {
    const insert = (id: string) =>
      db.run(
        "INSERT INTO reminders (id, habit_id, time) VALUES (?, 'h', '08:00')",
        [id],
      );
    await insert("r1");

    await expect(insert("r2")).rejects.toThrow();

    await db.run("UPDATE reminders SET deleted = 1 WHERE id = 'r1'");
    await expect(insert("r2")).resolves.toEqual({ changes: 1 });
  });
});
