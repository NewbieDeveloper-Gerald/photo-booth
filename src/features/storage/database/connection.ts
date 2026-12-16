import Database from 'better-sqlite3';
import path from 'node:path';

export const DATABASE_FILE_NAME = 'photobooth.sqlite';

/**
 * Every connection enables foreign keys and a 5 s busy wait so concurrent readers/writers share
 * the WAL cleanly.
 * shortcut: opens and closes per call so Windows test cleanup and shutdown never hold file locks;
 * upgrade to a pooled handle with explicit close() if query rate exceeds ~100/s.
 */
export function openDatabase(userDataPath: string): Database.Database {
  const database = new Database(path.join(userDataPath, DATABASE_FILE_NAME));
  database.pragma('busy_timeout = 5000');
  database.pragma('foreign_keys = ON');
  return database;
}

/** The share server never writes; a missing file must fail rather than create an empty database. */
export function openReadOnlyDatabase(databasePath: string): Database.Database {
  const database = new Database(databasePath, { readonly: true, fileMustExist: true });
  database.pragma('busy_timeout = 5000');
  return database;
}

/** Opens, runs `work`, and always closes — the pattern every repository repeats. */
export function withDatabase<T>(userDataPath: string, work: (database: Database.Database) => T): T {
  const database = openDatabase(userDataPath);
  try {
    return work(database);
  } finally {
    database.close();
  }
}
